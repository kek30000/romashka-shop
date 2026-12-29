"""Core domain services: pricing, bouquet builder, state machine, refunds, notifications, Excel reports."""

from __future__ import annotations

import io
import json
import re
import secrets
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException, status
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import (
    Notification,
    NotificationPreference,
    Order,
    OrderEvent,
    OrderItem,
    Payment,
    Product,
    RestockRequest,
    Review,
    User,
)
from backend.app.schemas import BuilderPriceLine, BuilderPriceOut, CustomBouquetConfig
from backend.app.security import ensure_utc, utcnow

TWO_PLACES = Decimal("0.01")

ALLOWED_ORDER_TRANSITIONS: dict[str, set[str]] = {
    "new": {"in_progress", "cancelled"},
    "in_progress": {"ready", "cancelled"},
    "ready": {"completed", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}

ACTIVE_ORDER_STATUSES = ("new", "in_progress", "ready")

ALL_NOTIFICATION_TYPES = (
    "order_status",
    "new_order",
    "low_stock",
    "restock_request",
    "complaint_update",
    "review_reminder",
    "promo_news",
)

ORDER_STATUS_LABELS: dict[str, str] = {
    "new": "Новый",
    "in_progress": "В работе",
    "ready": "Собран / Готов",
    "completed": "Получен",
    "cancelled": "Отменён",
}


def q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def api_error(http_status: int, message: str, error_code: str) -> HTTPException:
    return HTTPException(
        status_code=http_status,
        detail={"detail": message, "error_code": error_code},
    )


def slugify(text: str) -> str:
    translit = {
        "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh",
        "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o",
        "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "h", "ц": "ts",
        "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    }
    raw = "".join(translit.get(ch, ch) for ch in text.lower())
    cleaned = re.sub(r"[^a-z0-9]+", "-", raw).strip("-")
    return cleaned[:180] or f"item-{secrets.token_hex(4)}"


def calculate_delivery_fee(delivery_type: str, subtotal: Decimal) -> Decimal:
    settings = get_settings()
    if delivery_type == "pickup":
        return Decimal("0.00")
    if subtotal >= settings.free_delivery_threshold:
        return Decimal("0.00")
    return q2(settings.delivery_fee)


def calculate_min_prepayment(total_amount: Decimal) -> Decimal:
    settings = get_settings()
    return q2(total_amount * settings.min_prepayment_ratio)


def validate_order_transition(from_status: str, to_status: str) -> None:
    if to_status not in ALLOWED_ORDER_TRANSITIONS.get(from_status, set()):
        raise api_error(
            status.HTTP_409_CONFLICT,
            f"Недопустимый переход статуса заказа: {ORDER_STATUS_LABELS.get(from_status, from_status)} → {ORDER_STATUS_LABELS.get(to_status, to_status)}",
            "INVALID_STATUS_TRANSITION",
        )


def calculate_cancellation_settlement(
    order_status: str,
    paid_amount: Decimal,
    cancelled_by_staff: bool,
) -> tuple[Decimal, Decimal, str]:
    """Return (refund_amount, retained_amount, new_payment_status) per BR-04.2 / FR-07."""
    paid = q2(Decimal(paid_amount))
    if paid <= Decimal("0.00"):
        return Decimal("0.00"), Decimal("0.00"), "unpaid"
    if cancelled_by_staff or order_status == "new":
        return paid, Decimal("0.00"), "refunded"
    # Customer cancels after assembly started (in_progress): prepayment is retained
    return Decimal("0.00"), paid, "partially_retained"


def price_custom_bouquet(db: Session, config: CustomBouquetConfig) -> tuple[BuilderPriceOut, dict[int, int]]:
    """Validate builder components stock and compute exact Decimal total price + required stock map."""
    required_qty: dict[int, int] = {}
    for item in config.flowers:
        required_qty[item.product_id] = required_qty.get(item.product_id, 0) + item.quantity
    if config.wrap_product_id is not None:
        required_qty[config.wrap_product_id] = required_qty.get(config.wrap_product_id, 0) + 1
    for acc in config.accessories:
        required_qty[acc.product_id] = required_qty.get(acc.product_id, 0) + acc.quantity

    products = db.scalars(
        select(Product).where(Product.id.in_(list(required_qty.keys())), Product.status == "published")
    ).all()
    prod_map = {p.id: p for p in products}

    lines: list[BuilderPriceLine] = []
    total = Decimal("0.00")

    def _add_component(pid: int, qty: int, expected_type: str) -> None:
        nonlocal total
        prod = prod_map.get(pid)
        if not prod or prod.product_type != expected_type:
            raise api_error(
                status.HTTP_404_NOT_FOUND,
                f"Компонент конструктора (id={pid}) недоступен",
                "PRODUCT_UNAVAILABLE",
            )
        if prod.stock_qty < required_qty[pid]:
            raise api_error(
                status.HTTP_409_CONFLICT,
                f"Недостаточно остатка для «{prod.title}» (доступно: {prod.stock_qty} шт.)",
                "INSUFFICIENT_STOCK",
            )
        unit = q2(prod.effective_price)
        line_total = q2(unit * qty)
        total = q2(total + line_total)
        lines.append(
            BuilderPriceLine(
                product_id=prod.id,
                title=prod.title,
                product_type=prod.product_type,
                unit_price=float(unit),
                quantity=qty,
                line_total=float(line_total),
            )
        )

    flower_names: list[str] = []
    for f in config.flowers:
        _add_component(f.product_id, f.quantity, "single")
        flower_names.append(f"{prod_map[f.product_id].title} ×{f.quantity}")
    if config.wrap_product_id is not None:
        _add_component(config.wrap_product_id, 1, "wrap")
    for acc in config.accessories:
        _add_component(acc.product_id, acc.quantity, "accessory")

    summary_title = "Авторский букет: " + ", ".join(flower_names[:3])
    if len(flower_names) > 3:
        summary_title += f" и ещё {len(flower_names) - 3}"

    return (
        BuilderPriceOut(
            title=summary_title[:200],
            lines=lines,
            gift_note=config.gift_note.strip() if config.gift_note else None,
            total_price=float(total),
        ),
        required_qty,
    )


def deduct_stock_atomic(db: Session, stock_requirements: dict[int, int]) -> list[Product]:
    """Atomically deduct stock_qty for all required product IDs; raise 409 on any shortage."""
    updated_products: list[Product] = []
    for product_id in sorted(stock_requirements.keys()):
        qty = stock_requirements[product_id]
        result = db.execute(
            update(Product)
            .where(
                Product.id == product_id,
                Product.status == "published",
                Product.stock_qty >= qty,
            )
            .values(stock_qty=Product.stock_qty - qty, updated_at=utcnow())
        )
        if result.rowcount == 0:
            prod = db.get(Product, product_id)
            if not prod or prod.status != "published":
                raise api_error(
                    status.HTTP_404_NOT_FOUND,
                    "Товар больше не доступен для заказа",
                    "PRODUCT_UNAVAILABLE",
                )
            raise api_error(
                status.HTTP_409_CONFLICT,
                f"Недостаточно товара «{prod.title}» на складе (доступно: {prod.stock_qty} шт.)",
                "INSUFFICIENT_STOCK",
            )
        prod = db.get(Product, product_id)
        if prod:
            db.refresh(prod)
            updated_products.append(prod)
    return updated_products


def restore_order_stock(db: Session, order: Order) -> None:
    """Return reserved quantities back to products.stock_qty when an order is cancelled."""
    restore_map: dict[int, int] = {}
    for item in order.items:
        if item.item_type == "product" and item.product_id:
            restore_map[item.product_id] = restore_map.get(item.product_id, 0) + item.quantity
        elif item.item_type == "custom_bouquet" and item.custom_config_json:
            cfg = json.loads(item.custom_config_json)
            for pid_str, qty in cfg.get("component_stock", {}).items():
                pid = int(pid_str)
                restore_map[pid] = restore_map.get(pid, 0) + int(qty) * item.quantity

    for pid, qty in restore_map.items():
        db.execute(
            update(Product)
            .where(Product.id == pid)
            .values(stock_qty=Product.stock_qty + qty, updated_at=utcnow())
        )


def is_notification_enabled(db: Session, user_id: int, notification_type: str) -> bool:
    pref = db.scalar(
        select(NotificationPreference).where(
            NotificationPreference.user_id == user_id,
            NotificationPreference.notification_type == notification_type,
        )
    )
    return True if pref is None else bool(pref.enabled)


def create_notification(
    db: Session,
    *,
    user_id: int,
    notification_type: str,
    title: str,
    message: str,
    related_entity_type: str | None = None,
    related_entity_id: int | None = None,
    dedupe_unread: bool = False,
) -> Notification | None:
    if not is_notification_enabled(db, user_id, notification_type):
        return None
    if dedupe_unread and related_entity_id is not None:
        existing = db.scalar(
            select(Notification).where(
                Notification.user_id == user_id,
                Notification.notification_type == notification_type,
                Notification.related_entity_type == related_entity_type,
                Notification.related_entity_id == related_entity_id,
                Notification.is_read.is_(False),
            )
        )
        if existing:
            existing.message = message
            return existing
    notif = Notification(
        user_id=user_id,
        notification_type=notification_type,
        title=title,
        message=message,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
        created_at=utcnow(),
    )
    db.add(notif)
    return notif


def notify_staff_roles(
    db: Session,
    *,
    roles: tuple[str, ...],
    notification_type: str,
    title: str,
    message: str,
    related_entity_type: str | None = None,
    related_entity_id: int | None = None,
    dedupe_unread: bool = False,
) -> None:
    staff = db.scalars(
        select(User).where(User.role.in_(roles), User.is_active.is_(True))
    ).all()
    for member in staff:
        create_notification(
            db,
            user_id=member.id,
            notification_type=notification_type,
            title=title,
            message=message,
            related_entity_type=related_entity_type,
            related_entity_id=related_entity_id,
            dedupe_unread=dedupe_unread,
        )


def check_and_notify_low_stock(db: Session, products: list[Product]) -> None:
    threshold = get_settings().low_stock_threshold
    for prod in products:
        if prod.status == "published" and prod.stock_qty <= threshold:
            notify_staff_roles(
                db,
                roles=("florist", "manager"),
                notification_type="low_stock",
                title=f"Малый остаток: {prod.title}",
                message=f"«{prod.title}» осталось {prod.stock_qty} шт., пополните ассортимент.",
                related_entity_type="product",
                related_entity_id=prod.id,
                dedupe_unread=True,
            )


def get_store_rating_stats(db: Session) -> tuple[float, int]:
    avg_val, count_val = db.execute(
        select(func.avg(Review.rating), func.count(Review.id))
    ).one()
    return (round(float(avg_val), 2) if avg_val is not None else 0.0, int(count_val or 0))


def build_stock_report_data(db: Session) -> dict:
    threshold = get_settings().low_stock_threshold
    products = db.scalars(
        select(Product).where(Product.status != "deleted").order_by(Product.stock_qty.asc(), Product.title.asc())
    ).all()
    pending_counts = dict(
        db.execute(
            select(RestockRequest.product_id, func.sum(RestockRequest.quantity))
            .where(RestockRequest.status == "pending")
            .group_by(RestockRequest.product_id)
        ).all()
    )
    rows = []
    total_units = 0
    low_stock_count = 0
    inventory_value = Decimal("0.00")

    for p in products:
        eff = q2(p.effective_price)
        val = q2(eff * p.stock_qty)
        total_units += p.stock_qty
        inventory_value = q2(inventory_value + val)
        is_low = p.stock_qty <= threshold
        if is_low:
            low_stock_count += 1
        rows.append(
            {
                "product_id": p.id,
                "title": p.title,
                "product_type": p.product_type,
                "status": p.status,
                "stock_qty": p.stock_qty,
                "is_low_stock": is_low,
                "effective_price": float(eff),
                "inventory_value": float(val),
                "pending_restock_qty": int(pending_counts.get(p.id, 0) or 0),
            }
        )

    return {
        "generated_at": utcnow().isoformat(),
        "low_stock_threshold": threshold,
        "summary": {
            "total_sku": len(rows),
            "total_units": total_units,
            "low_stock_sku": low_stock_count,
            "inventory_value": float(inventory_value),
        },
        "items": rows,
    }


def build_finance_report_data(
    db: Session,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> dict:
    orders_stmt = select(Order).order_by(Order.created_at.desc())
    restock_stmt = select(RestockRequest).where(RestockRequest.status == "approved")

    if date_from:
        df = ensure_utc(date_from)
        orders_stmt = orders_stmt.where(Order.created_at >= df)
        restock_stmt = restock_stmt.where(RestockRequest.updated_at >= df)
    if date_to:
        dt = ensure_utc(date_to)
        orders_stmt = orders_stmt.where(Order.created_at <= dt)
        restock_stmt = restock_stmt.where(RestockRequest.updated_at <= dt)

    orders = db.scalars(orders_stmt).all()
    approved_restocks = db.scalars(restock_stmt).all()

    by_status: dict[str, int] = {k: 0 for k in ORDER_STATUS_LABELS}
    gross_orders_amount = Decimal("0.00")
    total_paid = Decimal("0.00")
    total_refunded = Decimal("0.00")
    total_retained = Decimal("0.00")
    order_rows = []

    for o in orders:
        by_status[o.status] = by_status.get(o.status, 0) + 1
        if o.status != "cancelled":
            gross_orders_amount = q2(gross_orders_amount + Decimal(o.total_amount))
        total_paid = q2(total_paid + Decimal(o.paid_amount))
        total_refunded = q2(total_refunded + Decimal(o.refund_amount))
        total_retained = q2(total_retained + Decimal(o.retained_amount))
        order_rows.append(
            {
                "order_number": o.order_number,
                "created_at": ensure_utc(o.created_at).isoformat(),
                "customer_name": o.customer_name,
                "status": o.status,
                "payment_status": o.payment_status,
                "total_amount": float(o.total_amount),
                "paid_amount": float(o.paid_amount),
                "refund_amount": float(o.refund_amount),
                "retained_amount": float(o.retained_amount),
            }
        )

    restock_expenses = q2(sum((Decimal(r.total_cost) for r in approved_restocks), Decimal("0.00")))
    net_cashflow = q2(total_paid - total_refunded - restock_expenses)

    return {
        "generated_at": utcnow().isoformat(),
        "date_from": ensure_utc(date_from).isoformat() if date_from else None,
        "date_to": ensure_utc(date_to).isoformat() if date_to else None,
        "summary": {
            "orders_total": len(orders),
            "orders_by_status": by_status,
            "gross_orders_amount": float(gross_orders_amount),
            "total_paid": float(total_paid),
            "total_refunded": float(total_refunded),
            "total_retained": float(total_retained),
            "restock_expenses": float(restock_expenses),
            "net_cashflow": float(net_cashflow),
        },
        "orders": order_rows,
    }


def export_stock_report_xlsx(report: dict) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Остатки"
    header_fill = PatternFill(start_color="E8F0E5", end_color="E8F0E5", fill_type="solid")
    bold = Font(bold=True)

    headers = [
        "ID",
        "Наименование",
        "Категория",
        "Статус",
        "Остаток (шт.)",
        "Дефицит (≤3)",
        "Цена (₽)",
        "Оценка остатка (₽)",
        "В заявках (шт.)",
    ]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = bold
        cell.fill = header_fill

    for row in report["items"]:
        ws.append(
            [
                row["product_id"],
                row["title"],
                row["product_type"],
                row["status"],
                row["stock_qty"],
                "Да" if row["is_low_stock"] else "Нет",
                row["effective_price"],
                row["inventory_value"],
                row["pending_restock_qty"],
            ]
        )

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def export_finance_report_xlsx(report: dict) -> bytes:
    wb = Workbook()
    ws_sum = wb.active
    ws_sum.title = "Сводка"
    header_fill = PatternFill(start_color="E8F0E5", end_color="E8F0E5", fill_type="solid")
    bold = Font(bold=True)

    ws_sum.append(["Показатель", "Значение"])
    for cell in ws_sum[1]:
        cell.font = bold
        cell.fill = header_fill

    s = report["summary"]
    ws_sum.append(["Всего заказов", s["orders_total"]])
    ws_sum.append(["Сумма активных и завершённых заказов (₽)", s["gross_orders_amount"]])
    ws_sum.append(["Поступило оплат (₽)", s["total_paid"]])
    ws_sum.append(["Возвраты клиентам (₽)", s["total_refunded"]])
    ws_sum.append(["Удержанные предоплаты (₽)", s["total_retained"]])
    ws_sum.append(["Закупки пополнения (₽)", s["restock_expenses"]])
    ws_sum.append(["Чистый денежный итог (₽)", s["net_cashflow"]])

    ws_orders = wb.create_sheet("Заказы")
    order_headers = [
        "Номер заказа",
        "Дата создания",
        "Покупатель",
        "Статус",
        "Статус оплаты",
        "Итого (₽)",
        "Оплачено (₽)",
        "Возврат (₽)",
        "Удержано (₽)",
    ]
    ws_orders.append(order_headers)
    for cell in ws_orders[1]:
        cell.font = bold
        cell.fill = header_fill

    for o in report["orders"]:
        ws_orders.append(
            [
                o["order_number"],
                o["created_at"],
                o["customer_name"],
                o["status"],
                o["payment_status"],
                o["total_amount"],
                o["paid_amount"],
                o["refund_amount"],
                o["retained_amount"],
            ]
        )

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
