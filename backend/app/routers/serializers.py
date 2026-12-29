"""ORM-to-DTO serialization helpers shared across routers."""

from __future__ import annotations

import json
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import Complaint, Order, Product, RestockRequest, Review, User
from backend.app.schemas import (
    ComplaintOut,
    OrderEventOut,
    OrderItemOut,
    OrderOut,
    PaymentOut,
    ProductOut,
    RestockOut,
    ReviewOut,
)
from backend.app.security import ensure_utc, utcnow


def serialize_product(product: Product, favorite_ids: set[int] | None = None) -> ProductOut:
    threshold = get_settings().low_stock_threshold
    try:
        composition = json.loads(product.flower_composition or "[]")
        if not isinstance(composition, list):
            composition = []
    except json.JSONDecodeError:
        composition = []

    return ProductOut(
        id=product.id,
        title=product.title,
        slug=product.slug,
        description=product.description,
        product_type=product.product_type,
        flower_composition=[str(x) for x in composition],
        image_url=product.image_url,
        price=float(product.price),
        promo_price=float(product.promo_price) if product.promo_price is not None else None,
        effective_price=float(product.effective_price),
        is_promo=product.is_promo,
        is_ready=product.is_ready,
        is_builder_component=product.is_builder_component,
        stock_qty=product.stock_qty,
        in_stock=product.stock_qty > 0,
        is_low_stock=product.stock_qty <= threshold,
        status=product.status,
        is_favorite=(product.id in favorite_ids) if favorite_ids else False,
        created_at=ensure_utc(product.created_at),
        updated_at=ensure_utc(product.updated_at),
    )


def serialize_order(
    order: Order,
    db: Session,
    *,
    include_guest_token: bool = False,
) -> OrderOut:
    has_review = (
        db.scalar(select(Review.id).where(Review.order_id == order.id).limit(1)) is not None
    )
    items_out = []
    for it in order.items:
        cfg = None
        if it.custom_config_json:
            try:
                cfg = json.loads(it.custom_config_json)
            except json.JSONDecodeError:
                cfg = None
        items_out.append(
            OrderItemOut(
                id=it.id,
                item_type=it.item_type,
                product_id=it.product_id,
                title_snapshot=it.title_snapshot,
                image_snapshot=it.image_snapshot,
                unit_price=float(it.unit_price),
                quantity=it.quantity,
                line_total=float(it.line_total),
                custom_config=cfg,
            )
        )

    events_out = [
        OrderEventOut(
            id=ev.id,
            actor_role=ev.actor_role,
            from_status=ev.from_status,
            to_status=ev.to_status,
            note=ev.note,
            created_at=ensure_utc(ev.created_at),
        )
        for ev in order.events
    ]
    payments_out = [
        PaymentOut(
            id=p.id,
            amount=float(p.amount),
            method=p.method,
            status=p.status,
            receipt_number=p.receipt_number,
            note=p.note,
            created_at=ensure_utc(p.created_at),
        )
        for p in order.payments
    ]

    return OrderOut(
        id=order.id,
        order_number=order.order_number,
        user_id=order.user_id,
        guest_token=order.guest_token if include_guest_token else None,
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        customer_email=order.customer_email,
        delivery_type=order.delivery_type,
        delivery_address=order.delivery_address,
        desired_at=ensure_utc(order.desired_at),
        comment=order.comment,
        status=order.status,
        payment_option=order.payment_option,
        payment_status=order.payment_status,
        subtotal_amount=float(order.subtotal_amount),
        delivery_fee=float(order.delivery_fee),
        total_amount=float(order.total_amount),
        min_prepayment_amount=float(order.min_prepayment_amount),
        paid_amount=float(order.paid_amount),
        refund_amount=float(order.refund_amount),
        retained_amount=float(order.retained_amount),
        cancel_reason=order.cancel_reason,
        has_review=has_review,
        created_at=ensure_utc(order.created_at),
        updated_at=ensure_utc(order.updated_at),
        items=items_out,
        events=events_out,
        payments=payments_out,
    )


def serialize_review(review: Review, db: Session, current_user: User | None = None) -> ReviewOut:
    author = db.get(User, review.user_id)
    author_name = author.first_name if author else "Покупатель"
    window = timedelta(hours=get_settings().review_delete_window_hours)
    can_delete = bool(
        current_user
        and current_user.id == review.user_id
        and (utcnow() - ensure_utc(review.created_at)) <= window
    )
    return ReviewOut(
        id=review.id,
        order_id=review.order_id,
        user_id=review.user_id,
        author_name=author_name,
        rating=review.rating,
        text=review.text,
        photo_url=review.photo_url,
        can_delete=can_delete,
        created_at=ensure_utc(review.created_at),
    )


def serialize_complaint(complaint: Complaint, db: Session) -> ComplaintOut:
    author = db.get(User, complaint.user_id)
    product = db.get(Product, complaint.product_id) if complaint.product_id else None
    return ComplaintOut(
        id=complaint.id,
        user_id=complaint.user_id,
        author_name=author.first_name if author else "Покупатель",
        target_type=complaint.target_type,
        product_id=complaint.product_id,
        product_title=product.title if product else None,
        reason=complaint.reason,
        description=complaint.description,
        photo_url=complaint.photo_url,
        status=complaint.status,
        manager_comment=complaint.manager_comment,
        created_at=ensure_utc(complaint.created_at),
        updated_at=ensure_utc(complaint.updated_at),
    )


def serialize_restock(req: RestockRequest, db: Session) -> RestockOut:
    prod = db.get(Product, req.product_id)
    requester = db.get(User, req.requested_by)
    return RestockOut(
        id=req.id,
        product_id=req.product_id,
        product_title=prod.title if prod else f"Товар #{req.product_id}",
        current_stock_qty=prod.stock_qty if prod else 0,
        requested_by=req.requested_by,
        requested_by_name=requester.first_name if requester else "Сотрудник",
        approved_by=req.approved_by,
        quantity=req.quantity,
        total_cost=float(req.total_cost),
        comment=req.comment,
        status=req.status,
        decision_comment=req.decision_comment,
        invoice_number=req.invoice_number,
        created_at=ensure_utc(req.created_at),
        updated_at=ensure_utc(req.updated_at),
    )
