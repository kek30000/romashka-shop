"""Private staff routers: Florist workspace & Manager workspace (strict RBAC)."""

from __future__ import annotations

import json
import secrets
from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.database import get_db
from backend.app.models import (
    Complaint,
    Order,
    OrderEvent,
    OrderItem,
    Payment,
    Product,
    Promo,
    RestockRequest,
    StoreSettings,
    User,
)
from backend.app.routers.serializers import (
    serialize_complaint,
    serialize_order,
    serialize_product,
    serialize_restock,
)
from backend.app.schemas import (
    ComplaintOut,
    ComplaintUpdateIn,
    FloristStatusIn,
    OrderOut,
    ProductCreateIn,
    ProductOut,
    ProductUpdateIn,
    PromoCreateIn,
    PromoOut,
    PromoUpdateIn,
    RestockCreateIn,
    RestockDecisionIn,
    RestockOut,
    StoreOut,
    StoreUpdateIn,
)
from backend.app.security import ensure_utc, require_roles, utcnow
from backend.app.services import (
    ACTIVE_ORDER_STATUSES,
    ORDER_STATUS_LABELS,
    api_error,
    build_finance_report_data,
    build_stock_report_data,
    calculate_cancellation_settlement,
    check_and_notify_low_stock,
    create_notification,
    export_finance_report_xlsx,
    export_stock_report_xlsx,
    get_store_rating_stats,
    notify_staff_roles,
    q2,
    restore_order_stock,
    slugify,
    validate_order_transition,
)

router = APIRouter(prefix="/api/v1", tags=["Staff (Florist & Manager)"])

florist_guard = require_roles("florist", "manager")
manager_guard = require_roles("manager")


# ==================== FLORIST: ORDERS QUEUE ====================


@router.get("/florist/orders", response_model=list[OrderOut])
def florist_list_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    # Per F03-03: oldest orders first by priority
    stmt = (
        select(Order)
        .options(
            selectinload(Order.items),
            selectinload(Order.events),
            selectinload(Order.payments),
        )
        .order_by(Order.created_at.asc())
    )
    if status_filter:
        stmt = stmt.where(Order.status == status_filter)
    orders = db.scalars(stmt).all()
    return [serialize_order(o, db) for o in orders]


@router.post("/florist/orders/{order_id}/status", response_model=OrderOut)
def florist_update_order_status(
    order_id: int,
    payload: FloristStatusIn,
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(
            selectinload(Order.items),
            selectinload(Order.events),
            selectinload(Order.payments),
        )
        .where(Order.id == order_id)
    )
    if not order:
        raise api_error(status.HTTP_404_NOT_FOUND, "Заказ не найден", "NOT_FOUND")

    prev_status = order.status
    validate_order_transition(prev_status, payload.status)

    now = utcnow()
    order.status = payload.status
    order.updated_at = now
    note = payload.comment.strip() if payload.comment else f"Статус изменён на «{ORDER_STATUS_LABELS[payload.status]}»"

    if payload.status == "cancelled":
        refund_amt, retained_amt, new_pay_status = calculate_cancellation_settlement(
            order_status=prev_status,
            paid_amount=Decimal(order.paid_amount),
            cancelled_by_staff=True,
        )
        order.payment_status = new_pay_status
        order.refund_amount = refund_amt
        order.retained_amount = retained_amt
        order.cancel_reason = note
        restore_order_stock(db, order)
        if refund_amt > Decimal("0.00"):
            db.add(
                Payment(
                    order_id=order.id,
                    amount=refund_amt,
                    method="card",
                    status="refunded",
                    receipt_number=f"RFD-{now:%Y%m%d}-{order.id:04d}-{secrets.token_hex(2).upper()}",
                    note=f"Полный возврат при отмене сотрудником: {note}",
                    created_at=now,
                )
            )

    db.add(
        OrderEvent(
            order_id=order.id,
            actor_user_id=staff.id,
            actor_role=staff.role,
            from_status=prev_status,
            to_status=payload.status,
            note=note,
            created_at=now,
        )
    )

    if order.user_id:
        if payload.status == "ready":
            msg = f"Ваш заказ {order.order_number} собран и готов!"
        elif payload.status == "completed":
            msg = f"Заказ {order.order_number} завершён. Спасибо за покупку!"
        elif payload.status == "cancelled":
            msg = f"Заказ {order.order_number} отменён магазином. Причина: {note}."
        else:
            msg = f"Заказ {order.order_number} переведён в статус «{ORDER_STATUS_LABELS[payload.status]}»."

        create_notification(
            db,
            user_id=order.user_id,
            notification_type="order_status",
            title=f"Статус заказа {order.order_number}",
            message=msg,
            related_entity_type="order",
            related_entity_id=order.id,
        )
        if payload.status == "completed":
            create_notification(
                db,
                user_id=order.user_id,
                notification_type="review_reminder",
                title=f"Оцените заказ {order.order_number}",
                message="Поделитесь впечатлением и поставьте оценку магазину в личном кабинете.",
                related_entity_type="order",
                related_entity_id=order.id,
            )

    db.commit()
    loaded = db.scalar(
        select(Order)
        .options(
            selectinload(Order.items),
            selectinload(Order.events),
            selectinload(Order.payments),
        )
        .where(Order.id == order.id)
        .execution_options(populate_existing=True)
    )
    assert loaded is not None
    return serialize_order(loaded, db)


# ==================== FLORIST: CATALOG MANAGEMENT ====================


@router.get("/florist/products", response_model=list[ProductOut])
def florist_list_products(
    status_filter: str | None = Query(default=None, alias="status"),
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    stmt = select(Product).order_by(Product.created_at.desc())
    if status_filter:
        stmt = stmt.where(Product.status == status_filter)
    rows = db.scalars(stmt).all()
    return [serialize_product(p) for p in rows]


@router.post("/florist/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def florist_create_product(
    payload: ProductCreateIn,
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    title_clean = payload.title.strip()
    active_titles = db.scalars(select(Product.title).where(Product.status != "deleted")).all()
    if any(t.lower() == title_clean.lower() for t in active_titles):
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Объявление с данными характеристиками уже существует",
            "DUPLICATE_PRODUCT",
        )

    base_slug = slugify(title_clean)
    slug = base_slug
    if db.scalar(select(Product.id).where(Product.slug == slug)):
        slug = f"{base_slug}-{secrets.token_hex(3)}"

    now = utcnow()
    prod = Product(
        title=title_clean,
        slug=slug,
        description=payload.description.strip(),
        product_type=payload.product_type,
        flower_composition=json.dumps([x.strip() for x in payload.flower_composition if x.strip()], ensure_ascii=False),
        image_url=payload.image_url.strip(),
        price=q2(payload.price),
        promo_price=q2(payload.promo_price) if payload.promo_price is not None else None,
        is_promo=payload.is_promo,
        is_ready=payload.is_ready,
        is_builder_component=payload.is_builder_component,
        stock_qty=payload.stock_qty,
        status=payload.status,
        created_by=staff.id,
        created_at=now,
        updated_at=now,
    )
    db.add(prod)
    db.flush()
    check_and_notify_low_stock(db, [prod])
    db.commit()
    db.refresh(prod)
    return serialize_product(prod)


@router.patch("/florist/products/{product_id}", response_model=ProductOut)
def florist_update_product(
    product_id: int,
    payload: ProductUpdateIn,
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    prod = db.get(Product, product_id)
    if not prod:
        raise api_error(status.HTTP_404_NOT_FOUND, "Объявление не найдено", "NOT_FOUND")

    if payload.title is not None:
        title_clean = payload.title.strip()
        active_titles = db.scalars(
            select(Product.title).where(Product.status != "deleted", Product.id != prod.id)
        ).all()
        if any(t.lower() == title_clean.lower() for t in active_titles):
            raise api_error(
                status.HTTP_409_CONFLICT,
                "Объявление с данными характеристиками уже существует",
                "DUPLICATE_PRODUCT",
            )
        prod.title = title_clean

    if payload.description is not None:
        prod.description = payload.description.strip()
    if payload.product_type is not None:
        prod.product_type = payload.product_type
    if payload.flower_composition is not None:
        prod.flower_composition = json.dumps(
            [x.strip() for x in payload.flower_composition if x.strip()],
            ensure_ascii=False,
        )
    if payload.image_url is not None:
        prod.image_url = payload.image_url.strip()
    if payload.price is not None:
        prod.price = q2(payload.price)
    if "promo_price" in payload.model_fields_set:
        prod.promo_price = q2(payload.promo_price) if payload.promo_price is not None else None
    if payload.is_promo is not None:
        prod.is_promo = payload.is_promo
    if payload.is_ready is not None:
        prod.is_ready = payload.is_ready
    if payload.is_builder_component is not None:
        prod.is_builder_component = payload.is_builder_component
    if payload.stock_qty is not None:
        prod.stock_qty = payload.stock_qty
    if payload.status is not None:
        prod.status = payload.status
        prod.deleted_at = None

    if prod.is_promo and prod.promo_price is not None and Decimal(prod.promo_price) > Decimal(prod.price):
        raise api_error(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Акционная цена не может превышать обычную цену",
            "VALIDATION_ERROR",
        )

    prod.updated_at = utcnow()
    check_and_notify_low_stock(db, [prod])
    db.commit()
    db.refresh(prod)
    return serialize_product(prod)


@router.delete("/florist/products/{product_id}")
def florist_delete_product(
    product_id: int,
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    prod = db.get(Product, product_id)
    if not prod:
        raise api_error(status.HTTP_404_NOT_FOUND, "Объявление не найдено", "NOT_FOUND")

    now = utcnow()
    prod.status = "deleted"
    prod.deleted_at = now
    prod.updated_at = now

    # BR-2.1.4 / FR-10: notify customers who have active orders referencing this product
    affected_orders = db.scalars(
        select(Order)
        .join(OrderItem, OrderItem.order_id == Order.id)
        .where(
            OrderItem.product_id == prod.id,
            Order.status.in_(ACTIVE_ORDER_STATUSES),
            Order.user_id.is_not(None),
        )
        .distinct()
    ).all()
    for order in affected_orders:
        if order.user_id:
            create_notification(
                db,
                user_id=order.user_id,
                notification_type="order_status",
                title=f"Изменение по товару «{prod.title}»",
                message=f"Позиция «{prod.title}» снята с публикации. Флорист свяжется с вами по активному заказу {order.order_number}.",
                related_entity_type="order",
                related_entity_id=order.id,
            )

    db.commit()
    return {"id": prod.id, "status": "deleted", "message": "Объявление удалено"}


@router.post("/florist/products/{product_id}/restore", response_model=ProductOut)
def florist_restore_product(
    product_id: int,
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    prod = db.get(Product, product_id)
    if not prod:
        raise api_error(status.HTTP_404_NOT_FOUND, "Объявление не найдено", "NOT_FOUND")
    prod.status = "published"
    prod.deleted_at = None
    prod.updated_at = utcnow()
    db.commit()
    db.refresh(prod)
    return serialize_product(prod)


# ==================== FLORIST & MANAGER: STOCK & RESTOCK ====================


@router.get("/florist/stock", response_model=list[ProductOut])
def florist_list_stock(
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    # Per F03-04: sorted from lowest stock to highest
    rows = db.scalars(
        select(Product)
        .where(Product.status != "deleted")
        .order_by(Product.stock_qty.asc(), Product.title.asc())
    ).all()
    return [serialize_product(p) for p in rows]


@router.get("/florist/restock-requests", response_model=list[RestockOut])
def list_restock_requests(
    status_filter: str | None = Query(default=None, alias="status"),
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    stmt = select(RestockRequest).order_by(RestockRequest.created_at.desc())
    if status_filter:
        stmt = stmt.where(RestockRequest.status == status_filter)
    rows = db.scalars(stmt).all()
    return [serialize_restock(r, db) for r in rows]


@router.post("/florist/restock-requests", response_model=RestockOut, status_code=status.HTTP_201_CREATED)
def create_restock_request(
    payload: RestockCreateIn,
    staff: User = Depends(florist_guard),
    db: Session = Depends(get_db),
):
    prod = db.get(Product, payload.product_id)
    if not prod or prod.status == "deleted":
        raise api_error(status.HTTP_404_NOT_FOUND, "Товар не найден", "NOT_FOUND")

    now = utcnow()
    is_manager = staff.role == "manager"

    req = RestockRequest(
        product_id=prod.id,
        requested_by=staff.id,
        approved_by=staff.id if is_manager else None,
        quantity=payload.quantity,
        total_cost=q2(payload.total_cost),
        comment=payload.comment.strip() if payload.comment else None,
        status="approved" if is_manager else "pending",
        decision_comment="Прямое пополнение управляющим" if is_manager else None,
        invoice_number=f"INV-{now:%Y%m%d}-{secrets.token_hex(3).upper()}" if is_manager else None,
        created_at=now,
        updated_at=now,
    )
    db.add(req)
    db.flush()

    if is_manager:
        prod.stock_qty += payload.quantity
        prod.updated_at = now
    else:
        notify_staff_roles(
            db,
            roles=("manager",),
            notification_type="restock_request",
            title="Новая заявка на пополнение",
            message=f"Вам поступила заявка на согласование: «{prod.title}», {payload.quantity} шт., сумма {q2(payload.total_cost)} ₽.",
            related_entity_type="restock",
            related_entity_id=req.id,
        )

    db.commit()
    db.refresh(req)
    return serialize_restock(req, db)


@router.post("/manager/restock-requests/{request_id}/decision", response_model=RestockOut)
def decide_restock_request(
    request_id: int,
    payload: RestockDecisionIn,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    req = db.get(RestockRequest, request_id)
    if not req:
        raise api_error(status.HTTP_404_NOT_FOUND, "Заявка не найдена", "NOT_FOUND")
    if req.status != "pending":
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Решение уже принято по этой заявке",
            "INVALID_STATUS_TRANSITION",
        )

    now = utcnow()
    req.status = payload.decision
    req.approved_by = manager.id
    req.decision_comment = payload.comment.strip() if payload.comment else None
    req.updated_at = now

    prod = db.get(Product, req.product_id)
    if payload.decision == "approved":
        req.invoice_number = f"INV-{now:%Y%m%d}-{req.id:04d}-{secrets.token_hex(2).upper()}"
        if prod:
            prod.stock_qty += req.quantity
            prod.updated_at = now
        msg = f"Заявка #{req.id} («{prod.title if prod else req.product_id}», +{req.quantity} шт.) согласована. Накладная {req.invoice_number}."
    elif payload.decision == "needs_revision":
        msg = f"Заявка #{req.id} возвращена на доработку: {req.decision_comment}."
    else:
        msg = f"Заявка #{req.id} отклонена: {req.decision_comment}."

    create_notification(
        db,
        user_id=req.requested_by,
        notification_type="restock_request",
        title=f"Решение по заявке на пополнение #{req.id}",
        message=msg,
        related_entity_type="restock",
        related_entity_id=req.id,
    )
    db.commit()
    db.refresh(req)
    return serialize_restock(req, db)


# ==================== MANAGER: PROMOS ====================


@router.get("/manager/promos", response_model=list[PromoOut])
def manager_list_promos(
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(Promo).order_by(Promo.created_at.desc())).all()
    return [PromoOut.model_validate(r) for r in rows]


@router.post("/manager/promos", response_model=PromoOut, status_code=status.HTTP_201_CREATED)
def manager_create_promo(
    payload: PromoCreateIn,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    now = utcnow()
    promo = Promo(
        title=payload.title.strip(),
        description=payload.description.strip(),
        image_url=payload.image_url.strip() if payload.image_url else None,
        badge_text=payload.badge_text.strip() if payload.badge_text else None,
        status=payload.status,
        created_by=manager.id,
        created_at=now,
        updated_at=now,
    )
    db.add(promo)
    db.commit()
    db.refresh(promo)
    return PromoOut.model_validate(promo)


@router.patch("/manager/promos/{promo_id}", response_model=PromoOut)
def manager_update_promo(
    promo_id: int,
    payload: PromoUpdateIn,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    promo = db.get(Promo, promo_id)
    if not promo:
        raise api_error(status.HTTP_404_NOT_FOUND, "Публикация не найдена", "NOT_FOUND")

    if payload.title is not None:
        promo.title = payload.title.strip()
    if payload.description is not None:
        promo.description = payload.description.strip()
    if "image_url" in payload.model_fields_set:
        promo.image_url = payload.image_url.strip() if payload.image_url else None
    if "badge_text" in payload.model_fields_set:
        promo.badge_text = payload.badge_text.strip() if payload.badge_text else None
    if payload.status is not None:
        promo.status = payload.status
        promo.deleted_at = None

    promo.updated_at = utcnow()
    db.commit()
    db.refresh(promo)
    return PromoOut.model_validate(promo)


@router.delete("/manager/promos/{promo_id}")
def manager_delete_promo(
    promo_id: int,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    promo = db.get(Promo, promo_id)
    if not promo:
        raise api_error(status.HTTP_404_NOT_FOUND, "Публикация не найдена", "NOT_FOUND")
    now = utcnow()
    promo.status = "deleted"
    promo.deleted_at = now
    promo.updated_at = now
    db.commit()
    return {"id": promo.id, "status": "deleted", "message": "Публикация удалена"}


@router.post("/manager/promos/{promo_id}/restore", response_model=PromoOut)
def manager_restore_promo(
    promo_id: int,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    promo = db.get(Promo, promo_id)
    if not promo:
        raise api_error(status.HTTP_404_NOT_FOUND, "Публикация не найдена", "NOT_FOUND")
    promo.status = "published"
    promo.deleted_at = None
    promo.updated_at = utcnow()
    db.commit()
    db.refresh(promo)
    return PromoOut.model_validate(promo)


# ==================== MANAGER: STORE INFO ====================


@router.put("/manager/store", response_model=StoreOut)
def manager_update_store(
    payload: StoreUpdateIn,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    store = db.get(StoreSettings, 1)
    now = utcnow()
    if store is None:
        store = StoreSettings(id=1, updated_at=now, **payload.model_dump())
        db.add(store)
    else:
        for k, v in payload.model_dump().items():
            setattr(store, k, v)
        store.updated_at = now
    db.commit()
    db.refresh(store)
    avg_rating, reviews_count = get_store_rating_stats(db)
    return StoreOut(
        name=store.name,
        legal_address=store.legal_address,
        actual_address=store.actual_address,
        working_hours=store.working_hours,
        phone=store.phone,
        inn=store.inn,
        kpp=store.kpp,
        okpo=store.okpo,
        ogrn=store.ogrn,
        bik=store.bik,
        average_rating=avg_rating,
        reviews_count=reviews_count,
        updated_at=ensure_utc(store.updated_at),
    )


# ==================== MANAGER: COMPLAINTS ====================


@router.get("/manager/complaints", response_model=list[ComplaintOut])
def manager_list_complaints(
    status_filter: str | None = Query(default=None, alias="status"),
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    stmt = select(Complaint).order_by(Complaint.created_at.desc())
    if status_filter:
        stmt = stmt.where(Complaint.status == status_filter)
    rows = db.scalars(stmt).all()
    return [serialize_complaint(c, db) for c in rows]


@router.patch("/manager/complaints/{complaint_id}", response_model=ComplaintOut)
def manager_handle_complaint(
    complaint_id: int,
    payload: ComplaintUpdateIn,
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    complaint = db.get(Complaint, complaint_id)
    if not complaint:
        raise api_error(status.HTTP_404_NOT_FOUND, "Обращение не найдено", "NOT_FOUND")

    complaint.status = payload.status
    complaint.handled_by = manager.id
    if payload.manager_comment is not None:
        complaint.manager_comment = payload.manager_comment.strip() or None
    complaint.updated_at = utcnow()

    status_label = "В работе" if payload.status == "in_progress" else "Закрыто"
    create_notification(
        db,
        user_id=complaint.user_id,
        notification_type="complaint_update",
        title=f"Обновление по обращению #{complaint.id}",
        message=f"Статус обращения: {status_label}. {complaint.manager_comment or ''}".strip(),
        related_entity_type="complaint",
        related_entity_id=complaint.id,
    )
    db.commit()
    db.refresh(complaint)
    return serialize_complaint(complaint, db)


# ==================== MANAGER: REPORTS (JSON & XLSX) ====================


@router.get("/manager/reports/stock")
def manager_stock_report(
    report_format: Literal["json", "xlsx"] = Query(default="json", alias="format"),
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    data = build_stock_report_data(db)
    if report_format == "xlsx":
        content = export_stock_report_xlsx(data)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": 'attachment; filename="romashka_stock_report.xlsx"'},
        )
    return data


@router.get("/manager/reports/finance")
def manager_finance_report(
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    report_format: Literal["json", "xlsx"] = Query(default="json", alias="format"),
    manager: User = Depends(manager_guard),
    db: Session = Depends(get_db),
):
    data = build_finance_report_data(db, date_from=date_from, date_to=date_to)
    if report_format == "xlsx":
        content = export_finance_report_xlsx(data)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": 'attachment; filename="romashka_finance_report.xlsx"'},
        )
    return data
