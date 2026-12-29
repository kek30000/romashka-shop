"""Authentication, customer profile, favorites, reviews, complaints, and notifications routers."""

from __future__ import annotations

import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import get_db
from backend.app.models import (
    Complaint,
    Favorite,
    Notification,
    NotificationPreference,
    Order,
    PasswordResetCode,
    Product,
    Review,
    User,
)
from backend.app.routers.serializers import (
    serialize_complaint,
    serialize_product,
    serialize_review,
)
from backend.app.schemas import (
    AuthResponse,
    ChangePasswordIn,
    ComplaintCreateIn,
    ComplaintOut,
    LoginRequest,
    NotificationListOut,
    NotificationOut,
    NotificationPrefItem,
    NotificationPrefsUpdateIn,
    PasswordResetConfirmIn,
    PasswordResetRequestIn,
    PasswordResetRequestOut,
    ProductOut,
    ProfileUpdateIn,
    RegisterRequest,
    ReviewCreateIn,
    ReviewOut,
    UserOut,
)
from backend.app.security import (
    create_access_token,
    ensure_utc,
    get_current_user,
    get_optional_user,
    hash_password,
    utcnow,
    verify_password,
)
from backend.app.services import (
    ACTIVE_ORDER_STATUSES,
    ALL_NOTIFICATION_TYPES,
    api_error,
    create_notification,
    get_store_rating_stats,
    notify_staff_roles,
)

router = APIRouter(prefix="/api/v1", tags=["Auth & Account"])


# ==================== AUTH ====================


@router.post("/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email_norm = payload.email.strip().lower()
    existing = db.scalar(select(User).where(func.lower(User.email) == email_norm))
    if existing:
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Данный пользователь уже зарегистрирован",
            "EMAIL_ALREADY_EXISTS",
        )

    now = utcnow()
    next_num = (db.scalar(select(func.max(User.id))) or 0) + 1
    user = User(
        profile_number=f"USR-{next_num:04d}-{secrets.token_hex(2).upper()}",
        email=email_norm,
        password_hash=hash_password(payload.password),
        role="customer",  # Self-registration is strictly customer only (BR-03.1)
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip() if payload.last_name else None,
        phone=payload.phone.strip() if payload.phone else None,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    db.add(user)
    db.flush()

    create_notification(
        db,
        user_id=user.id,
        notification_type="promo_news",
        title="Добро пожаловать в «Ромашку»!",
        message="Вы успешно зарегистрированы. Теперь вам доступны «Избранное» и история заказов.",
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email_norm = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email_norm))
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise api_error(
            status.HTTP_401_UNAUTHORIZED,
            "Неверный email или пароль",
            "INVALID_CREDENTIALS",
        )
    token = create_access_token(user)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.post("/auth/password-reset/request", response_model=PasswordResetRequestOut)
def request_password_reset(payload: PasswordResetRequestIn, db: Session = Depends(get_db)):
    settings = get_settings()
    now = utcnow()
    email_norm = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email_norm, User.is_active.is_(True)))

    if not user:
        # Do not leak account existence, still return structured simulator message
        return PasswordResetRequestOut(
            message="Если учётная запись существует, код подтверждения сформирован.",
            retry_after_seconds=60,
            demo_code=None,
        )

    latest = db.scalar(
        select(PasswordResetCode)
        .where(PasswordResetCode.user_id == user.id)
        .order_by(PasswordResetCode.created_at.desc())
        .limit(1)
    )

    if latest and latest.locked_until and ensure_utc(latest.locked_until) > now:
        wait_sec = int((ensure_utc(latest.locked_until) - now).total_seconds())
        raise api_error(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Превышено число попыток восстановления. Повторите через {max(wait_sec, 1)} сек.",
            "RESET_RATE_LIMITED",
        )

    if latest and latest.used_at is None and latest.next_allowed_at and ensure_utc(latest.next_allowed_at) > now:
        wait_sec = int((ensure_utc(latest.next_allowed_at) - now).total_seconds())
        raise api_error(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Повторный запрос кода возможен через {max(wait_sec, 1)} сек.",
            "RESET_RATE_LIMITED",
        )

    req_count = (latest.request_count + 1) if (latest and latest.used_at is None and ensure_utc(latest.expires_at) > now) else 1
    retry_after = req_count * 60
    code = f"{secrets.randbelow(1_000_000):06d}"

    rec = PasswordResetCode(
        user_id=user.id,
        code=code,
        attempts=0,
        request_count=req_count,
        next_allowed_at=now + timedelta(seconds=retry_after),
        expires_at=now + timedelta(minutes=15),
        created_at=now,
    )
    db.add(rec)
    db.commit()

    return PasswordResetRequestOut(
        message="Код восстановления сформирован (демо-симулятор SMS).",
        retry_after_seconds=retry_after,
        demo_code=code if settings.demo_show_reset_code else None,
    )


@router.post("/auth/password-reset/confirm")
def confirm_password_reset(payload: PasswordResetConfirmIn, db: Session = Depends(get_db)):
    settings = get_settings()
    now = utcnow()
    email_norm = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email_norm, User.is_active.is_(True)))
    if not user:
        raise api_error(status.HTTP_400_BAD_REQUEST, "Неверный код подтверждения", "INVALID_RESET_CODE")

    rec = db.scalar(
        select(PasswordResetCode)
        .where(PasswordResetCode.user_id == user.id, PasswordResetCode.used_at.is_(None))
        .order_by(PasswordResetCode.created_at.desc())
        .limit(1)
    )
    if not rec:
        raise api_error(status.HTTP_400_BAD_REQUEST, "Активный код восстановления не найден", "INVALID_RESET_CODE")

    if rec.locked_until and ensure_utc(rec.locked_until) > now:
        raise api_error(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Превышено количество попыток. Повторная попытка временно заблокирована.",
            "RESET_RATE_LIMITED",
        )

    if ensure_utc(rec.expires_at) < now:
        raise api_error(status.HTTP_400_BAD_REQUEST, "Срок действия кода истёк, запросите новый", "RESET_CODE_EXPIRED")

    if rec.code != payload.code.strip():
        rec.attempts += 1
        if rec.attempts >= settings.reset_code_max_attempts:
            rec.locked_until = now + timedelta(minutes=settings.reset_lockout_minutes)
            db.commit()
            raise api_error(
                status.HTTP_429_TOO_MANY_REQUESTS,
                f"Превышен лимит попыток ({settings.reset_code_max_attempts}). Восстановление заблокировано на {settings.reset_lockout_minutes} мин.",
                "RESET_RATE_LIMITED",
            )
        db.commit()
        left = settings.reset_code_max_attempts - rec.attempts
        raise api_error(
            status.HTTP_400_BAD_REQUEST,
            f"Неверный код подтверждения. Осталось попыток: {left}.",
            "INVALID_RESET_CODE",
        )

    user.password_hash = hash_password(payload.new_password)
    user.updated_at = now
    rec.used_at = now
    db.commit()
    return {"message": "Пароль успешно обновлён"}


# ==================== PROFILE ====================


@router.get("/account/profile", response_model=UserOut)
def get_profile(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.patch("/account/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.email is not None:
        email_norm = payload.email.strip().lower()
        if email_norm != current_user.email.lower():
            taken = db.scalar(
                select(User.id).where(func.lower(User.email) == email_norm, User.id != current_user.id)
            )
            if taken:
                raise api_error(
                    status.HTTP_409_CONFLICT,
                    "Этот email уже используется другим пользователем",
                    "EMAIL_ALREADY_EXISTS",
                )
            current_user.email = email_norm

    if payload.first_name is not None:
        current_user.first_name = payload.first_name.strip()
    if payload.last_name is not None:
        current_user.last_name = payload.last_name.strip() or None
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None

    current_user.updated_at = utcnow()
    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.post("/account/change-password")
def change_password(
    payload: ChangePasswordIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise api_error(
            status.HTTP_400_BAD_REQUEST,
            "Текущий пароль указан неверно",
            "WRONG_CURRENT_PASSWORD",
        )
    current_user.password_hash = hash_password(payload.new_password)
    current_user.updated_at = utcnow()
    create_notification(
        db,
        user_id=current_user.id,
        notification_type="order_status",
        title="Пароль изменён",
        message="Пароль вашей учётной записи был успешно обновлён.",
    )
    db.commit()
    return {"message": "Пароль успешно изменён"}


@router.delete("/account/profile")
def delete_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role in ("florist", "manager"):
        raise api_error(
            status.HTTP_403_FORBIDDEN,
            "Служебную учётную запись сотрудника нельзя удалить самостоятельно",
            "FORBIDDEN",
        )

    active_order = db.scalar(
        select(Order.id)
        .where(Order.user_id == current_user.id, Order.status.in_(ACTIVE_ORDER_STATUSES))
        .limit(1)
    )
    if active_order is not None:
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Невозможно удалить аккаунт: у вас есть незавершённые заказы. Дождитесь завершения или отмените их.",
            "ACTIVE_ORDERS_EXIST",
        )

    now = utcnow()
    current_user.is_active = False
    current_user.deleted_at = now
    current_user.email = f"deleted_{current_user.id}_{secrets.token_hex(4)}@anonymized.local"
    current_user.first_name = "Удалённый пользователь"
    current_user.last_name = None
    current_user.phone = None
    current_user.password_hash = hash_password(secrets.token_urlsafe(24))
    current_user.updated_at = now
    db.commit()
    return {"message": "Учётная запись деактивирована, персональные данные удалены"}


# ==================== FAVORITES ====================


@router.get("/account/favorites", response_model=list[ProductOut])
def list_favorites(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    products = db.scalars(
        select(Product)
        .join(Favorite, Favorite.product_id == Product.id)
        .where(Favorite.user_id == current_user.id, Product.status == "published")
        .order_by(Favorite.created_at.desc())
    ).all()
    fav_ids = {p.id for p in products}
    return [serialize_product(p, fav_ids) for p in products]


@router.post("/account/favorites/{product_id}", status_code=status.HTTP_200_OK)
def add_favorite(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prod = db.get(Product, product_id)
    if not prod or prod.status != "published":
        raise api_error(
            status.HTTP_404_NOT_FOUND,
            "Объявление больше не доступно",
            "PRODUCT_UNAVAILABLE",
        )
    existing = db.scalar(
        select(Favorite).where(Favorite.user_id == current_user.id, Favorite.product_id == product_id)
    )
    if not existing:
        db.add(Favorite(user_id=current_user.id, product_id=product_id, created_at=utcnow()))
        db.commit()
    return {"product_id": product_id, "is_favorite": True}


@router.delete("/account/favorites/{product_id}", status_code=status.HTTP_200_OK)
def remove_favorite(
    product_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(Favorite).where(Favorite.user_id == current_user.id, Favorite.product_id == product_id)
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"product_id": product_id, "is_favorite": False}


# ==================== REVIEWS ====================


@router.get("/reviews")
def list_reviews(
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    reviews = db.scalars(select(Review).order_by(Review.created_at.desc())).all()
    avg_rating, total_count = get_store_rating_stats(db)
    return {
        "average_rating": avg_rating,
        "reviews_count": total_count,
        "items": [serialize_review(r, db, current_user) for r in reviews],
    }


@router.post("/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def create_review(
    payload: ReviewCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.get(Order, payload.order_id)
    if not order or order.user_id != current_user.id:
        raise api_error(status.HTTP_404_NOT_FOUND, "Заказ не найден", "NOT_FOUND")
    if order.status != "completed":
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Оставить отзыв можно только после завершения заказа",
            "ORDER_NOT_COMPLETED",
        )
    existing = db.scalar(select(Review.id).where(Review.order_id == order.id))
    if existing:
        raise api_error(
            status.HTTP_409_CONFLICT,
            "Отзыв по этому заказу уже оставлен",
            "REVIEW_ALREADY_EXISTS",
        )

    review = Review(
        order_id=order.id,
        user_id=current_user.id,
        rating=payload.rating,
        text=payload.text.strip(),
        photo_url=payload.photo_url.strip() if payload.photo_url else None,
        created_at=utcnow(),
    )
    db.add(review)
    notify_staff_roles(
        db,
        roles=("manager",),
        notification_type="review_reminder",
        title=f"Новый отзыв ({payload.rating}★)",
        message=f"Покупатель {current_user.first_name} оставил отзыв по заказу {order.order_number}.",
        related_entity_type="order",
        related_entity_id=order.id,
    )
    db.commit()
    db.refresh(review)
    return serialize_review(review, db, current_user)


@router.delete("/reviews/{review_id}")
def delete_review(
    review_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    review = db.get(Review, review_id)
    if not review:
        raise api_error(status.HTTP_404_NOT_FOUND, "Отзыв не найден", "NOT_FOUND")
    if review.user_id != current_user.id:
        raise api_error(status.HTTP_403_FORBIDDEN, "Можно удалить только собственный отзыв", "FORBIDDEN")

    window = timedelta(hours=get_settings().review_delete_window_hours)
    if utcnow() - ensure_utc(review.created_at) > window:
        raise api_error(
            status.HTTP_403_FORBIDDEN,
            "Удаление отзыва доступно только в течение 12 часов после публикации",
            "REVIEW_DELETE_WINDOW_EXPIRED",
        )

    db.delete(review)
    db.commit()
    return {"message": "Отзыв удалён"}


# ==================== CUSTOMER COMPLAINTS ====================


@router.get("/account/complaints", response_model=list[ComplaintOut])
def list_my_complaints(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Complaint)
        .where(Complaint.user_id == current_user.id)
        .order_by(Complaint.created_at.desc())
    ).all()
    return [serialize_complaint(c, db) for c in rows]


@router.post("/account/complaints", response_model=ComplaintOut, status_code=status.HTTP_201_CREATED)
def create_complaint(
    payload: ComplaintCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.target_type == "product" and payload.product_id is not None:
        if db.get(Product, payload.product_id) is None:
            raise api_error(status.HTTP_404_NOT_FOUND, "Указанное объявление не найдено", "NOT_FOUND")

    now = utcnow()
    complaint = Complaint(
        user_id=current_user.id,
        target_type=payload.target_type,
        product_id=payload.product_id if payload.target_type == "product" else None,
        reason=payload.reason.strip(),
        description=payload.description.strip(),
        photo_url=payload.photo_url.strip() if payload.photo_url else None,
        status="new",
        created_at=now,
        updated_at=now,
    )
    db.add(complaint)
    db.flush()

    notify_staff_roles(
        db,
        roles=("manager",),
        notification_type="complaint_update",
        title="Новое обращение / жалоба",
        message=f"Покупатель {current_user.first_name} подал обращение: {complaint.reason}.",
        related_entity_type="complaint",
        related_entity_id=complaint.id,
    )
    db.commit()
    db.refresh(complaint)
    return serialize_complaint(complaint, db)


# ==================== NOTIFICATIONS ====================


@router.get("/notifications", response_model=NotificationListOut)
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
    ).all()
    unread = sum(1 for n in items if not n.is_read)
    return NotificationListOut(
        unread_count=unread,
        items=[NotificationOut.model_validate(n) for n in items],
    )


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.get(Notification, notification_id)
    if not notif or notif.user_id != current_user.id:
        raise api_error(status.HTTP_404_NOT_FOUND, "Уведомление не найдено", "NOT_FOUND")
    notif.is_read = True
    db.commit()
    return {"id": notif.id, "is_read": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification).where(Notification.user_id == current_user.id, Notification.is_read.is_(False))
    ).all()
    for n in items:
        n.is_read = True
    db.commit()
    return {"marked_count": len(items)}


@router.get("/notifications/preferences", response_model=list[NotificationPrefItem])
def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stored = {
        p.notification_type: p.enabled
        for p in db.scalars(
            select(NotificationPreference).where(NotificationPreference.user_id == current_user.id)
        ).all()
    }
    return [
        NotificationPrefItem(notification_type=t, enabled=stored.get(t, True))  # type: ignore[arg-type]
        for t in ALL_NOTIFICATION_TYPES
    ]


@router.patch("/notifications/preferences", response_model=list[NotificationPrefItem])
def update_notification_preferences(
    payload: NotificationPrefsUpdateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    for item in payload.preferences:
        pref = db.scalar(
            select(NotificationPreference).where(
                NotificationPreference.user_id == current_user.id,
                NotificationPreference.notification_type == item.notification_type,
            )
        )
        if pref:
            pref.enabled = item.enabled
        else:
            db.add(
                NotificationPreference(
                    user_id=current_user.id,
                    notification_type=item.notification_type,
                    enabled=item.enabled,
                )
            )
    db.commit()
    return get_notification_preferences(current_user=current_user, db=db)
