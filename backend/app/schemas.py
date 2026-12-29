"""Pydantic v2 request and response schemas strictly matching docs/sdd/06-api.md."""

from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

ProductType = Literal["mono", "box", "basket", "single", "wrap", "accessory"]
ProductStatus = Literal["draft", "published", "deleted"]
DeliveryType = Literal["pickup", "delivery"]
OrderStatus = Literal["new", "in_progress", "ready", "completed", "cancelled"]
PaymentOption = Literal["prepayment", "full"]
PaymentMethod = Literal["card", "sbp", "sberpay", "tpay"]
PaymentOutcome = Literal["success", "fail"]
RestockDecision = Literal["approved", "needs_revision", "rejected"]
PromoStatus = Literal["draft", "published", "deleted"]
ComplaintTarget = Literal["product", "staff"]
ComplaintStatus = Literal["new", "in_progress", "resolved"]
NotificationType = Literal[
    "order_status",
    "new_order",
    "low_stock",
    "restock_request",
    "complaint_update",
    "review_reminder",
    "promo_news",
]


# --- Auth & User ---
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    first_name: str = Field(min_length=2, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=32)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    profile_number: str
    email: str
    role: str
    first_name: str
    last_name: str | None
    phone: str | None
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PasswordResetRequestIn(BaseModel):
    email: EmailStr


class PasswordResetRequestOut(BaseModel):
    message: str
    retry_after_seconds: int
    demo_code: str | None = None


class PasswordResetConfirmIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=6, max_length=128)


class ProfileUpdateIn(BaseModel):
    first_name: str | None = Field(default=None, min_length=2, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


# --- Store ---
class StoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    legal_address: str
    actual_address: str
    working_hours: str
    phone: str
    inn: str
    kpp: str | None
    okpo: str | None
    ogrn: str
    bik: str
    average_rating: float = 0.0
    reviews_count: int = 0
    updated_at: datetime


class StoreUpdateIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    legal_address: str = Field(min_length=5, max_length=300)
    actual_address: str = Field(min_length=5, max_length=300)
    working_hours: str = Field(min_length=3, max_length=200)
    phone: str = Field(min_length=7, max_length=32)
    inn: str
    kpp: str | None = None
    okpo: str | None = None
    ogrn: str
    bik: str

    @field_validator("inn")
    @classmethod
    def _val_inn(cls, v: str) -> str:
        s = v.strip()
        if not re.fullmatch(r"\d{10}|\d{12}", s):
            raise ValueError("ИНН должен содержать 10 или 12 цифр")
        return s

    @field_validator("kpp")
    @classmethod
    def _val_kpp(cls, v: str | None) -> str | None:
        if v is None or v.strip() == "":
            return None
        s = v.strip()
        if not re.fullmatch(r"\d{9}", s):
            raise ValueError("КПП должен содержать 9 цифр")
        return s

    @field_validator("okpo")
    @classmethod
    def _val_okpo(cls, v: str | None) -> str | None:
        if v is None or v.strip() == "":
            return None
        s = v.strip()
        if not re.fullmatch(r"\d{8}|\d{10}", s):
            raise ValueError("ОКПО должен содержать 8 или 10 цифр")
        return s

    @field_validator("ogrn")
    @classmethod
    def _val_ogrn(cls, v: str) -> str:
        s = v.strip()
        if not re.fullmatch(r"\d{13}|\d{15}", s):
            raise ValueError("ОГРН должен содержать 13 или 15 цифр")
        return s

    @field_validator("bik")
    @classmethod
    def _val_bik(cls, v: str) -> str:
        s = v.strip()
        if not re.fullmatch(r"\d{9}", s):
            raise ValueError("БИК должен содержать 9 цифр")
        return s


# --- Products & Catalog ---
class ProductOut(BaseModel):
    id: int
    title: str
    slug: str
    description: str
    product_type: str
    flower_composition: list[str]
    image_url: str
    price: float
    promo_price: float | None
    effective_price: float
    is_promo: bool
    is_ready: bool
    is_builder_component: bool
    stock_qty: int
    in_stock: bool
    is_low_stock: bool
    status: str
    is_favorite: bool = False
    created_at: datetime
    updated_at: datetime


class ProductCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5, max_length=2000)
    product_type: ProductType
    flower_composition: list[str] = Field(default_factory=list)
    image_url: str = Field(min_length=1, max_length=500)
    price: Decimal = Field(ge=Decimal("0.00"))
    promo_price: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    is_promo: bool = False
    is_ready: bool = True
    is_builder_component: bool = False
    stock_qty: int = Field(ge=0, default=0)
    status: Literal["draft", "published"] = "published"

    @model_validator(mode="after")
    def _check_promo(self) -> "ProductCreateIn":
        if self.is_promo and self.promo_price is not None and self.promo_price > self.price:
            raise ValueError("Акционная цена не может превышать обычную цену")
        return self


class ProductUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, min_length=5, max_length=2000)
    product_type: ProductType | None = None
    flower_composition: list[str] | None = None
    image_url: str | None = Field(default=None, min_length=1, max_length=500)
    price: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    promo_price: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    is_promo: bool | None = None
    is_ready: bool | None = None
    is_builder_component: bool | None = None
    stock_qty: int | None = Field(default=None, ge=0)
    status: Literal["draft", "published"] | None = None


# --- Bouquet Builder ---
class BuilderItemQty(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=201)


class CustomBouquetConfig(BaseModel):
    flowers: list[BuilderItemQty] = Field(min_length=1)
    wrap_product_id: int | None = None
    accessories: list[BuilderItemQty] = Field(default_factory=list)
    gift_note: str | None = Field(default=None, max_length=300)


class BuilderPriceLine(BaseModel):
    product_id: int
    title: str
    product_type: str
    unit_price: float
    quantity: int
    line_total: float


class BuilderPriceOut(BaseModel):
    title: str
    lines: list[BuilderPriceLine]
    gift_note: str | None
    total_price: float


class BuilderComponentsOut(BaseModel):
    flowers: list[ProductOut]
    wraps: list[ProductOut]
    accessories: list[ProductOut]


# --- Orders & Payments ---
class OrderItemIn(BaseModel):
    item_type: Literal["product", "custom_bouquet"]
    product_id: int | None = None
    quantity: int = Field(ge=1, le=100, default=1)
    custom_bouquet: CustomBouquetConfig | None = None

    @model_validator(mode="after")
    def _validate_choice(self) -> "OrderItemIn":
        if self.item_type == "product" and self.product_id is None:
            raise ValueError("Для готового товара необходимо указать product_id")
        if self.item_type == "custom_bouquet" and self.custom_bouquet is None:
            raise ValueError("Для авторского букета необходимо указать custom_bouquet")
        return self


class OrderCreateIn(BaseModel):
    customer_name: str = Field(min_length=2, max_length=100)
    customer_phone: str = Field(min_length=7, max_length=32)
    customer_email: EmailStr | None = None
    delivery_type: DeliveryType
    delivery_address: str | None = Field(default=None, max_length=300)
    desired_at: datetime
    payment_option: PaymentOption
    comment: str | None = Field(default=None, max_length=500)
    items: list[OrderItemIn] = Field(min_length=1)

    @model_validator(mode="after")
    def _validate_delivery(self) -> "OrderCreateIn":
        if self.delivery_type == "delivery":
            if not self.delivery_address or len(self.delivery_address.strip()) < 5:
                raise ValueError("Для доставки необходимо указать адрес (не менее 5 символов)")
        return self


class PaymentIn(BaseModel):
    amount: Decimal = Field(gt=Decimal("0.00"))
    method: PaymentMethod
    simulate_outcome: PaymentOutcome = "success"
    guest_token: str | None = None


class OrderCancelIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)
    guest_token: str | None = None


class FloristStatusIn(BaseModel):
    status: Literal["in_progress", "ready", "completed", "cancelled"]
    comment: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _validate_cancel_reason(self) -> "FloristStatusIn":
        if self.status == "cancelled" and (not self.comment or len(self.comment.strip()) < 3):
            raise ValueError("При отмене заказа сотрудником необходимо указать причину (от 3 символов)")
        return self


class OrderItemOut(BaseModel):
    id: int
    item_type: str
    product_id: int | None
    title_snapshot: str
    image_snapshot: str | None
    unit_price: float
    quantity: int
    line_total: float
    custom_config: dict | None = None


class OrderEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_role: str
    from_status: str | None
    to_status: str
    note: str | None
    created_at: datetime


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    amount: float
    method: str
    status: str
    receipt_number: str | None
    note: str | None
    created_at: datetime


class OrderOut(BaseModel):
    id: int
    order_number: str
    user_id: int | None
    guest_token: str | None = None
    customer_name: str
    customer_phone: str
    customer_email: str | None
    delivery_type: str
    delivery_address: str | None
    desired_at: datetime
    comment: str | None
    status: str
    payment_option: str
    payment_status: str
    subtotal_amount: float
    delivery_fee: float
    total_amount: float
    min_prepayment_amount: float
    paid_amount: float
    refund_amount: float
    retained_amount: float
    cancel_reason: str | None
    has_review: bool = False
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut] = Field(default_factory=list)
    events: list[OrderEventOut] = Field(default_factory=list)
    payments: list[PaymentOut] = Field(default_factory=list)


# --- Reviews & Complaints ---
class ReviewCreateIn(BaseModel):
    order_id: int
    rating: int = Field(ge=1, le=5)
    text: str = Field(min_length=3, max_length=1500)
    photo_url: str | None = Field(default=None, max_length=500)


class ReviewOut(BaseModel):
    id: int
    order_id: int
    user_id: int
    author_name: str
    rating: int
    text: str
    photo_url: str | None
    can_delete: bool = False
    created_at: datetime


class ComplaintCreateIn(BaseModel):
    target_type: ComplaintTarget
    product_id: int | None = None
    reason: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=5, max_length=2000)
    photo_url: str | None = Field(default=None, max_length=500)


class ComplaintUpdateIn(BaseModel):
    status: Literal["in_progress", "resolved"]
    manager_comment: str | None = Field(default=None, max_length=1500)


class ComplaintOut(BaseModel):
    id: int
    user_id: int
    author_name: str
    target_type: str
    product_id: int | None
    product_title: str | None = None
    reason: str
    description: str
    photo_url: str | None
    status: str
    manager_comment: str | None
    created_at: datetime
    updated_at: datetime


# --- Restock & Promos ---
class RestockCreateIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=10000)
    total_cost: Decimal = Field(ge=Decimal("0.00"))
    comment: str | None = Field(default=None, max_length=500)


class RestockDecisionIn(BaseModel):
    decision: RestockDecision
    comment: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _require_comment_on_reject(self) -> "RestockDecisionIn":
        if self.decision in ("needs_revision", "rejected"):
            if not self.comment or len(self.comment.strip()) < 3:
                raise ValueError("При возврате на доработку или отклонении укажите комментарий (от 3 символов)")
        return self


class RestockOut(BaseModel):
    id: int
    product_id: int
    product_title: str
    current_stock_qty: int
    requested_by: int
    requested_by_name: str
    approved_by: int | None
    quantity: int
    total_cost: float
    comment: str | None
    status: str
    decision_comment: str | None
    invoice_number: str | None
    created_at: datetime
    updated_at: datetime


class PromoCreateIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=2000)
    image_url: str | None = Field(default=None, max_length=500)
    badge_text: str | None = Field(default=None, max_length=60)
    status: Literal["draft", "published"] = "published"


class PromoUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=5, max_length=2000)
    image_url: str | None = Field(default=None, max_length=500)
    badge_text: str | None = Field(default=None, max_length=60)
    status: Literal["draft", "published"] | None = None


class PromoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    image_url: str | None
    badge_text: str | None
    status: str
    created_at: datetime
    updated_at: datetime


# --- Notifications ---
class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    notification_type: str
    title: str
    message: str
    is_read: bool
    related_entity_type: str | None
    related_entity_id: int | None
    created_at: datetime


class NotificationListOut(BaseModel):
    unread_count: int
    items: list[NotificationOut]


class NotificationPrefItem(BaseModel):
    notification_type: NotificationType
    enabled: bool


class NotificationPrefsUpdateIn(BaseModel):
    preferences: list[NotificationPrefItem]
