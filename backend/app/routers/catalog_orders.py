"""Public storefront, bouquet builder, orders, and payment simulator routers."""

from __future__ import annotations

import json
import secrets
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Header, Query, Response, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from backend.app.database import get_db
from backend.app.models import Favorite, Order, OrderEvent, OrderItem, Payment, Product, Promo, StoreSettings, User
from backend.app.routers.serializers import serialize_order, serialize_product
from backend.app.schemas import (
    BuilderComponentsOut,
    BuilderPriceOut,
    CustomBouquetConfig,
    OrderCancelIn,
    OrderCreateIn,
    OrderOut,
    PaymentIn,
    ProductOut,
    PromoOut,
    StoreOut,
)
from backend.app.security import ensure_utc, get_current_user, get_optional_user, utcnow
from backend.app.services import (
    api_error,
    calculate_cancellation_settlement,
    calculate_delivery_fee,
    calculate_min_prepayment,
    check_and_notify_low_stock,
    create_notification,
    deduct_stock_atomic,
    get_store_rating_stats,
    notify_staff_roles,
    price_custom_bouquet,
    q2,
    restore_order_stock,
)

router = APIRouter(prefix="/api/v1", tags=["Storefront & Orders"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "service": "romashka-api", "timestamp": utcnow().isoformat()}


def _set_public_cache(response: Response, *, is_authenticated: bool) -> None:
    if is_authenticated:
        response.headers["Cache-Control"] = "private, no-store"
    else:
        response.headers["Cache-Control"] = "public, s-maxage=60, stale-while-revalidate=300"


@router.get("/home")
def get_home_bundle(
    response: Response,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Single aggregated storefront payload for HomePage (reduces 3 roundtrips to 1)."""
    _set_public_cache(response, is_authenticated=current_user is not None)

    products = db.scalars(
        select(Product).where(
            Product.status == "published",
            Product.is_builder_component.is_(False),
        )
    ).all()
    products.sort(key=lambda p: (not p.is_promo, -ensure_utc(p.created_at).timestamp()))
    featured = products[:6]

    fav_ids: set[int] = set()
    if current_user and featured:
        fav_ids = set(
            db.scalars(
                select(Favorite.product_id).where(
                    Favorite.user_id == current_user.id,
                    Favorite.product_id.in_([p.id for p in featured]),
                )
            ).all()
        )

    promos = db.scalars(
        select(Promo).where(Promo.status == "published").order_by(Promo.created_at.desc()).limit(3)
    ).all()

    store = db.get(StoreSettings, 1)
    store_out = None
    if store:
        avg_rating, reviews_count = get_store_rating_stats(db)
        store_out = StoreOut(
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

    return {
        "featured": [serialize_product(p, fav_ids) for p in featured],
        "promos": [PromoOut.model_validate(r) for r in promos],
        "store": store_out,
    }


@router.get("/store", response_model=StoreOut)
def get_store_info(response: Response, db: Session = Depends(get_db)):
    _set_public_cache(response, is_authenticated=False)
    store = db.get(StoreSettings, 1)
    if not store:
        raise api_error(status.HTTP_404_NOT_FOUND, "Информация о магазине не заполнена", "NOT_FOUND")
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


@router.get("/promos", response_model=list[PromoOut])
def list_public_promos(response: Response, db: Session = Depends(get_db)):
    _set_public_cache(response, is_authenticated=False)
    rows = db.scalars(
        select(Promo).where(Promo.status == "published").order_by(Promo.created_at.desc())
    ).all()
    return [PromoOut.model_validate(r) for r in rows]


# ==================== CATALOG ====================


@router.get("/products")
def list_catalog_products(
    q: str | None = None,
    product_type: str | None = None,
    price_min: float | None = Query(default=None, ge=0),
    price_max: float | None = Query(default=None, ge=0),
    flower_tag: str | None = None,
    is_promo: bool | None = None,
    in_stock_only: bool = False,
    ready_only: bool = False,
    sort: Literal["newest", "price_asc", "price_desc", "promo_first", "title_asc"] = "newest",
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    stmt = select(Product).where(Product.status == "published")
    if product_type:
        stmt = stmt.where(Product.product_type == product_type)
    if is_promo is True:
        stmt = stmt.where(Product.is_promo.is_(True))
    if in_stock_only:
        stmt = stmt.where(Product.stock_qty > 0)
    if ready_only:
        stmt = stmt.where(Product.is_ready.is_(True))

    products = db.scalars(stmt).all()

    # In-Python case-insensitive filtering for Unicode (Cyrillic) compatibility across SQLite & Postgres
    if q and q.strip():
        needle = q.strip().lower()
        products = [
            p
            for p in products
            if needle in p.title.lower()
            or needle in p.description.lower()
            or needle in (p.flower_composition or "").lower()
        ]

    if flower_tag and flower_tag.strip():
        fneedle = flower_tag.strip().lower()
        filtered = []
        for p in products:
            try:
                comp = [str(c).lower() for c in json.loads(p.flower_composition or "[]")]
            except json.JSONDecodeError:
                comp = []
            if any(fneedle in c for c in comp):
                filtered.append(p)
        products = filtered

    if price_min is not None:
        products = [p for p in products if float(p.effective_price) >= price_min]
    if price_max is not None:
        products = [p for p in products if float(p.effective_price) <= price_max]

    if sort == "price_asc":
        products.sort(key=lambda p: (float(p.effective_price), p.id))
    elif sort == "price_desc":
        products.sort(key=lambda p: (-float(p.effective_price), p.id))
    elif sort == "promo_first":
        products.sort(key=lambda p: (not p.is_promo, -ensure_utc(p.created_at).timestamp()))
    elif sort == "title_asc":
        products.sort(key=lambda p: p.title.lower())
    else:
        products.sort(key=lambda p: -ensure_utc(p.created_at).timestamp())

    fav_ids: set[int] = set()
    if current_user:
        fav_ids = set(
            db.scalars(select(Favorite.product_id).where(Favorite.user_id == current_user.id)).all()
        )

    # Collect available flower tags for filter chips
    all_pub = db.scalars(select(Product.flower_composition).where(Product.status == "published")).all()
    tag_set: set[str] = set()
    for raw in all_pub:
        try:
            for t in json.loads(raw or "[]"):
                if str(t).strip():
                    tag_set.add(str(t).strip())
        except json.JSONDecodeError:
            pass

    return {
        "total": len(products),
        "available_flower_tags": sorted(tag_set),
        "items": [serialize_product(p, fav_ids) for p in products],
    }


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product_detail(
    product_id: int,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    prod = db.get(Product, product_id)
    if not prod or prod.status != "published":
        raise api_error(status.HTTP_404_NOT_FOUND, "Объявление больше не доступно", "PRODUCT_UNAVAILABLE")

    fav_ids: set[int] = set()
    if current_user:
        fav = db.scalar(
            select(Favorite.product_id).where(
                Favorite.user_id == current_user.id,
                Favorite.product_id == product_id,
            )
        )
        if fav:
            fav_ids.add(product_id)
    return serialize_product(prod, fav_ids)


# ==================== BOUQUET BUILDER ====================


@router.get("/builder/components", response_model=BuilderComponentsOut)
def get_builder_components(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Product)
        .where(
            Product.status == "published",
            Product.product_type.in_(("single", "wrap", "accessory")),
            Product.stock_qty > 0,
        )
        .order_by(Product.price.asc(), Product.title.asc())
    ).all()
    return BuilderComponentsOut(
        flowers=[serialize_product(p) for p in rows if p.product_type == "single"],
        wraps=[serialize_product(p) for p in rows if p.product_type == "wrap"],
        accessories=[serialize_product(p) for p in rows if p.product_type == "accessory"],
    )


@router.post("/builder/price", response_model=BuilderPriceOut)
def calculate_builder_price(payload: CustomBouquetConfig, db: Session = Depends(get_db)):
    priced, _ = price_custom_bouquet(db, payload)
    return priced


# ==================== ORDERS & PAYMENT SIMULATOR ====================


def _load_order(db: Session, order_id: int) -> Order | None:
    return db.scalar(
        select(Order)
        .options(
            selectinload(Order.items),
            selectinload(Order.events),
            selectinload(Order.payments),
        )
        .where(Order.id == order_id)
        .execution_options(populate_existing=True)
    )


def _authorize_order_access(order: Order, current_user: User | None, guest_token: str | None) -> bool:
    if current_user:
        if current_user.role in ("florist", "manager"):
            return True
        if order.user_id == current_user.id:
            return True
    if guest_token and order.guest_token and secrets.compare_digest(guest_token, order.guest_token):
        return True
    return False


@router.post("/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order(
    payload: OrderCreateIn,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    idem_key = idempotency_key.strip()[:64] if idempotency_key and idempotency_key.strip() else None
    if idem_key:
        existing = db.scalar(
            select(Order)
            .options(
                selectinload(Order.items),
                selectinload(Order.events),
                selectinload(Order.payments),
            )
            .where(Order.idempotency_key == idem_key)
        )
        if existing:
            return serialize_order(existing, db, include_guest_token=(existing.user_id is None))

    stock_requirements: dict[int, int] = {}
    prepared_items: list[dict] = []
    subtotal = Decimal("0.00")

    for req_item in payload.items:
        if req_item.item_type == "product":
            prod = db.get(Product, req_item.product_id)
            if not prod or prod.status != "published":
                raise api_error(
                    status.HTTP_404_NOT_FOUND,
                    "Один из выбранных товаров больше не доступен",
                    "PRODUCT_UNAVAILABLE",
                )
            stock_requirements[prod.id] = stock_requirements.get(prod.id, 0) + req_item.quantity
            unit_price = q2(prod.effective_price)
            line_total = q2(unit_price * req_item.quantity)
            subtotal = q2(subtotal + line_total)
            prepared_items.append(
                {
                    "item_type": "product",
                    "product_id": prod.id,
                    "title_snapshot": prod.title,
                    "image_snapshot": prod.image_url,
                    "unit_price": unit_price,
                    "quantity": req_item.quantity,
                    "line_total": line_total,
                    "custom_config_json": None,
                }
            )
        else:
            assert req_item.custom_bouquet is not None
            priced, comp_req = price_custom_bouquet(db, req_item.custom_bouquet)
            for pid, qty in comp_req.items():
                stock_requirements[pid] = stock_requirements.get(pid, 0) + qty * req_item.quantity
            unit_price = q2(Decimal(str(priced.total_price)))
            line_total = q2(unit_price * req_item.quantity)
            subtotal = q2(subtotal + line_total)
            cfg_payload = {
                "lines": [ln.model_dump() for ln in priced.lines],
                "gift_note": priced.gift_note,
                "component_stock": {str(k): v for k, v in comp_req.items()},
            }
            prepared_items.append(
                {
                    "item_type": "custom_bouquet",
                    "product_id": None,
                    "title_snapshot": priced.title,
                    "image_snapshot": "/images/bouquet-chamomile.jpg",
                    "unit_price": unit_price,
                    "quantity": req_item.quantity,
                    "line_total": line_total,
                    "custom_config_json": json.dumps(cfg_payload, ensure_ascii=False),
                }
            )

    # Atomic stock deduction (NFR-04 / BR-04.3)
    updated_products = deduct_stock_atomic(db, stock_requirements)

    delivery_fee = calculate_delivery_fee(payload.delivery_type, subtotal)
    total_amount = q2(subtotal + delivery_fee)
    min_prepayment = calculate_min_prepayment(total_amount)
    now = utcnow()
    guest_token = secrets.token_urlsafe(24) if current_user is None else None
    order_number = f"ROM-{now:%Y%m%d}-{secrets.token_hex(3).upper()}"

    order = Order(
        order_number=order_number,
        user_id=current_user.id if current_user else None,
        guest_token=guest_token,
        idempotency_key=idem_key,
        customer_name=payload.customer_name.strip(),
        customer_phone=payload.customer_phone.strip(),
        customer_email=payload.customer_email.strip().lower() if payload.customer_email else None,
        delivery_type=payload.delivery_type,
        delivery_address=payload.delivery_address.strip() if payload.delivery_address else None,
        desired_at=ensure_utc(payload.desired_at),
        comment=payload.comment.strip() if payload.comment else None,
        status="new",
        payment_option=payload.payment_option,
        payment_status="unpaid",
        subtotal_amount=subtotal,
        delivery_fee=delivery_fee,
        total_amount=total_amount,
        min_prepayment_amount=min_prepayment,
        paid_amount=Decimal("0.00"),
        refund_amount=Decimal("0.00"),
        retained_amount=Decimal("0.00"),
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    db.flush()

    for pi in prepared_items:
        db.add(OrderItem(order_id=order.id, **pi))

    db.add(
        OrderEvent(
            order_id=order.id,
            actor_user_id=current_user.id if current_user else None,
            actor_role=current_user.role if current_user else "guest",
            from_status=None,
            to_status="new",
            note="Заказ оформлен и ожидает оплаты/подтверждения",
            created_at=now,
        )
    )

    notify_staff_roles(
        db,
        roles=("florist", "manager"),
        notification_type="new_order",
        title=f"Новый заказ {order.order_number}",
        message=f"Покупатель {order.customer_name} оформил заказ на сумму {total_amount} ₽.",
        related_entity_type="order",
        related_entity_id=order.id,
    )
    check_and_notify_low_stock(db, updated_products)

    db.commit()
    loaded = _load_order(db, order.id)
    assert loaded is not None
    return serialize_order(loaded, db, include_guest_token=(current_user is None))


@router.get("/orders/{order_id}", response_model=OrderOut)
def get_order_detail(
    order_id: int,
    guest_token: str | None = Query(default=None),
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    order = _load_order(db, order_id)
    if not order:
        raise api_error(status.HTTP_404_NOT_FOUND, "Заказ не найден", "NOT_FOUND")
    if not _authorize_order_access(order, current_user, guest_token):
        raise api_error(status.HTTP_403_FORBIDDEN, "Нет доступа к этому заказу", "FORBIDDEN")
    return serialize_order(order, db, include_guest_token=bool(guest_token))


@router.post("/orders/{order_id}/pay", response_model=OrderOut)
def pay_order(
    order_id: int,
    payload: PaymentIn,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    order = _load_order(db, order_id)
    if not order:
        raise api_error(status.HTTP_404_NOT_FOUND, "Заказ не найден", "NOT_FOUND")
    if not _authorize_order_access(order, current_user, payload.guest_token):
        raise api_error(status.HTTP_403_FORBIDDEN, "Нет доступа к оплате этого заказа", "FORBIDDEN")
    if order.status == "cancelled":
        raise api_error(status.HTTP_409_CONFLICT, "Нельзя оплатить отменённый заказ", "INVALID_STATUS_TRANSITION")

    remaining = q2(Decimal(order.total_amount) - Decimal(order.paid_amount))
    if remaining <= Decimal("0.00"):
        raise api_error(status.HTTP_409_CONFLICT, "Заказ уже полностью оплачен", "ALREADY_PAID")

    amount = q2(payload.amount)
    if amount > remaining:
        raise api_error(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Сумма оплаты ({amount} ₽) превышает остаток к оплате ({remaining} ₽)",
            "VALIDATION_ERROR",
        )

    if Decimal(order.paid_amount) == Decimal("0.00"):
        if order.payment_option == "prepayment" and amount < Decimal(order.min_prepayment_amount):
            raise api_error(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Минимальная предоплата составляет 30% ({order.min_prepayment_amount} ₽)",
                "VALIDATION_ERROR",
            )
        if order.payment_option == "full" and amount < remaining:
            raise api_error(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Для полной оплаты необходимо внести {remaining} ₽",
                "VALIDATION_ERROR",
            )

    now = utcnow()
    if payload.simulate_outcome == "fail":
        db.add(
            Payment(
                order_id=order.id,
                amount=amount,
                method=payload.method,
                status="failed",
                receipt_number=None,
                note="Симуляция отказа банка",
                created_at=now,
            )
        )
        db.commit()
        raise api_error(
            status.HTTP_400_BAD_REQUEST,
            "Оплата не прошла, попробуйте снова или обратитесь в банк",
            "PAYMENT_FAILED",
        )

    receipt_number = f"CHK-{now:%Y%m%d}-{order.id:04d}-{secrets.token_hex(2).upper()}"
    db.add(
        Payment(
            order_id=order.id,
            amount=amount,
            method=payload.method,
            status="paid",
            receipt_number=receipt_number,
            note="Оплата через платёжный симулятор (реквизиты карты не сохраняются)",
            created_at=now,
        )
    )
    order.paid_amount = q2(Decimal(order.paid_amount) + amount)
    order.payment_status = "paid" if order.paid_amount >= Decimal(order.total_amount) else "prepaid"
    order.updated_at = now

    db.add(
        OrderEvent(
            order_id=order.id,
            actor_user_id=current_user.id if current_user else None,
            actor_role=current_user.role if current_user else "guest",
            from_status=order.status,
            to_status=order.status,
            note=f"Оплата {amount} ₽ ({payload.method}), чек {receipt_number}",
            created_at=now,
        )
    )

    if order.user_id:
        create_notification(
            db,
            user_id=order.user_id,
            notification_type="order_status",
            title=f"Заказ {order.order_number} оплачен",
            message=f"Получена оплата {amount} ₽. Электронный чек: {receipt_number}.",
            related_entity_type="order",
            related_entity_id=order.id,
        )

    db.commit()
    loaded = _load_order(db, order.id)
    assert loaded is not None
    return serialize_order(loaded, db, include_guest_token=bool(payload.guest_token))


@router.post("/orders/{order_id}/cancel", response_model=OrderOut)
def cancel_order_by_customer(
    order_id: int,
    payload: OrderCancelIn,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    order = _load_order(db, order_id)
    if not order:
        raise api_error(status.HTTP_404_NOT_FOUND, "Заказ не найден", "NOT_FOUND")
    if not _authorize_order_access(order, current_user, payload.guest_token):
        raise api_error(status.HTTP_403_FORBIDDEN, "Нет доступа к отмене этого заказа", "FORBIDDEN")

    if order.status not in ("new", "in_progress"):
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Отменить заказ покупателем можно только до его готовности",
            "INVALID_STATUS_TRANSITION",
        )

    prev_status = order.status
    refund_amt, retained_amt, new_pay_status = calculate_cancellation_settlement(
        order_status=prev_status,
        paid_amount=Decimal(order.paid_amount),
        cancelled_by_staff=False,
    )
    now = utcnow()
    order.status = "cancelled"
    order.payment_status = new_pay_status
    order.refund_amount = refund_amt
    order.retained_amount = retained_amt
    order.cancel_reason = (payload.reason.strip() if payload.reason else "Отменено покупателем")
    order.updated_at = now

    if prev_status == "new":
        restore_order_stock(db, order)

    if refund_amt > Decimal("0.00"):
        db.add(
            Payment(
                order_id=order.id,
                amount=refund_amt,
                method="card",
                status="refunded",
                receipt_number=f"RFD-{now:%Y%m%d}-{order.id:04d}-{secrets.token_hex(2).upper()}",
                note="Автоматический возврат при отмене до начала сборки",
                created_at=now,
            )
        )

    settlement_note = (
        f"Возврат {refund_amt} ₽"
        if refund_amt > 0
        else (f"Предоплата {retained_amt} ₽ удержана (отмена после начала сборки)" if retained_amt > 0 else "Без оплаты")
    )
    db.add(
        OrderEvent(
            order_id=order.id,
            actor_user_id=current_user.id if current_user else None,
            actor_role=current_user.role if current_user else "guest",
            from_status=prev_status,
            to_status="cancelled",
            note=f"{order.cancel_reason}. {settlement_note}.",
            created_at=now,
        )
    )

    notify_staff_roles(
        db,
        roles=("florist", "manager"),
        notification_type="order_status",
        title=f"Отмена заказа {order.order_number}",
        message=f"Покупатель отменил заказ из статуса «{prev_status}». {settlement_note}.",
        related_entity_type="order",
        related_entity_id=order.id,
    )
    if order.user_id:
        create_notification(
            db,
            user_id=order.user_id,
            notification_type="order_status",
            title=f"Заказ {order.order_number} отменён",
            message=settlement_note,
            related_entity_type="order",
            related_entity_id=order.id,
        )

    db.commit()
    loaded = _load_order(db, order.id)
    assert loaded is not None
    return serialize_order(loaded, db, include_guest_token=bool(payload.guest_token))


@router.get("/account/orders", response_model=list[OrderOut])
def list_my_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(
            selectinload(Order.items),
            selectinload(Order.events),
            selectinload(Order.payments),
        )
        .where(Order.user_id == current_user.id)
        .order_by(Order.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Order.status == status_filter)
    orders = db.scalars(stmt).all()
    if q and q.strip():
        needle = q.strip().lower()
        orders = [
            o
            for o in orders
            if needle in o.order_number.lower()
            or any(needle in it.title_snapshot.lower() for it in o.items)
        ]
    return [serialize_order(o, db) for o in orders]
