"""Idempotent synthetic database seeding for Romashka MVP."""

from __future__ import annotations

import json
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import Base, SessionLocal, engine
from backend.app.models import (
    Order,
    OrderEvent,
    OrderItem,
    Payment,
    Product,
    Promo,
    Review,
    StoreSettings,
    User,
)
from backend.app.security import hash_password, utcnow
from backend.app.services import slugify


def seed_database(db: Session) -> None:
    settings = get_settings()
    now = utcnow()

    # 1. Store settings (synthetic data only)
    if db.get(StoreSettings, 1) is None:
        db.add(
            StoreSettings(
                id=1,
                name="Цветочная мастерская «Ромашка»",
                legal_address="г. Москва, ул. Луговая, д. 12, пом. 1",
                actual_address="г. Москва, ул. Луговая, д. 12 (вход со стороны бульвара)",
                working_hours="Ежедневно с 08:00 до 22:00",
                phone="+7 (900) 000-00-00",
                inn="7700000000",
                kpp="770001001",
                okpo="00000000",
                ogrn="1027700000000",
                bik="044525000",
                updated_at=now,
            )
        )

    # 2. Private staff accounts (passwords configurable via env vars)
    def _ensure_user(email: str, password: str, role: str, first_name: str, profile_num: str, phone: str) -> User:
        user = db.scalar(select(User).where(User.email == email.lower()))
        if user is None:
            user = User(
                profile_number=profile_num,
                email=email.lower(),
                password_hash=hash_password(password),
                role=role,
                first_name=first_name,
                phone=phone,
                is_active=True,
                created_at=now,
                updated_at=now,
            )
            db.add(user)
            db.flush()
        return user

    florist = _ensure_user(
        settings.florist_email,
        settings.florist_password,
        "florist",
        "Елена (Флорист)",
        "USR-0001",
        "+7 (900) 000-00-01",
    )
    manager = _ensure_user(
        settings.manager_email,
        settings.manager_password,
        "manager",
        "Алексей (Управляющий)",
        "USR-0002",
        "+7 (900) 000-00-02",
    )
    demo_customer = _ensure_user(
        "demo.buyer@example.com",
        "CustomerExample123!",
        "customer",
        "Мария",
        "USR-0003",
        "+7 (999) 123-45-67",
    )

    # 3. Products & Bouquet Builder components (seed only if catalog is empty)
    if db.scalar(select(Product.id).limit(1)) is None:
        seed_products = [
            # Ready bouquets
            {
                "title": "Полевое утро с ромашками",
                "description": "Воздушный фирменный монобукет из свежих кустовых ромашек с веточками эвкалипта в крафтовой ленте.",
                "product_type": "mono",
                "flower_composition": ["Ромашки", "Эвкалипт"],
                "image_url": "/images/bouquet-chamomile.jpg",
                "price": Decimal("3200.00"),
                "promo_price": Decimal("2790.00"),
                "is_promo": True,
                "is_ready": True,
                "is_builder_component": False,
                "stock_qty": 9,
            },
            {
                "title": "Пионовидная нежность в шляпной коробке",
                "description": "Композиция из кремовых пионовидных роз, ранункулюсов и эустомы в бархатной коробке — удобно дарить без вазы.",
                "product_type": "box",
                "flower_composition": ["Пионовидные розы", "Ранункулюсы", "Эустома"],
                "image_url": "/images/bouquet-peony-box.jpg",
                "price": Decimal("5900.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": False,
                "stock_qty": 5,
            },
            {
                "title": "Плетёная корзина «Летний сад»",
                "description": "Пышная сезонная корзина с гортензией, кустовыми розами, ромашками и ароматной зеленью для особого повода.",
                "product_type": "basket",
                "flower_composition": ["Гортензия", "Розы", "Ромашки"],
                "image_url": "/images/bouquet-basket.jpg",
                "price": Decimal("7400.00"),
                "promo_price": Decimal("6500.00"),
                "is_promo": True,
                "is_ready": True,
                "is_builder_component": False,
                "stock_qty": 3,
            },
            {
                "title": "Весенние тюльпаны «Пастель»",
                "description": "25 отборных голландских тюльпанов нежно-розового и молочного оттенков в матовой плёнке.",
                "product_type": "mono",
                "flower_composition": ["Тюльпаны"],
                "image_url": "/images/bouquet-tulips.jpg",
                "price": Decimal("3900.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": False,
                "stock_qty": 7,
            },
            {
                "title": "Комплимент в коробке «Лаванда и роза»",
                "description": "Компактная коробка с ароматной лавандой, белой розой и гипсофилой — идеальный знак внимания.",
                "product_type": "box",
                "flower_composition": ["Лаванда", "Розы", "Гипсофила"],
                "image_url": "/images/bouquet-lavender-box.jpg",
                "price": Decimal("2950.00"),
                "promo_price": Decimal("2490.00"),
                "is_promo": True,
                "is_ready": True,
                "is_builder_component": False,
                "stock_qty": 2,
            },
            {
                "title": "Лимитированный букет «Белый пион»",
                "description": "Сезонный букет из пышных белых пионов. Временно разобран — ожидаем свежую поставку.",
                "product_type": "mono",
                "flower_composition": ["Пионы"],
                "image_url": "/images/bouquet-peonies-out.jpg",
                "price": Decimal("6800.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": False,
                "is_builder_component": False,
                "stock_qty": 0,
            },
            # Single flowers (also builder components)
            {
                "title": "Ромашка кустовая Танацетум",
                "description": "Свежая ветка кустовой ромашки с множеством белых соцветий.",
                "product_type": "single",
                "flower_composition": ["Ромашки"],
                "image_url": "/images/single-chamomile.svg",
                "price": Decimal("180.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 45,
            },
            {
                "title": "Роза пионовидная O'Hara (крем)",
                "description": "Ароматная садовая роза премиум-класса, высота 60 см.",
                "product_type": "single",
                "flower_composition": ["Пионовидные розы", "Розы"],
                "image_url": "/images/single-rose.svg",
                "price": Decimal("390.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 28,
            },
            {
                "title": "Тюльпан махровый розовый",
                "description": "Крупный махровый тюльпан с плотным бутоном.",
                "product_type": "single",
                "flower_composition": ["Тюльпаны"],
                "image_url": "/images/single-tulip.svg",
                "price": Decimal("160.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 36,
            },
            {
                "title": "Гортензия голубая",
                "description": "Объёмная шапка свежей гортензии — добавляет воздушность любому букету.",
                "product_type": "single",
                "flower_composition": ["Гортензия"],
                "image_url": "/images/single-hydrangea.svg",
                "price": Decimal("790.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 12,
            },
            {
                "title": "Ветка эвкалипта Цинерея",
                "description": "Серебристо-зелёная ароматная зелень для акцента и объёма.",
                "product_type": "single",
                "flower_composition": ["Эвкалипт"],
                "image_url": "/images/single-eucalyptus.svg",
                "price": Decimal("220.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 30,
            },
            # Wraps (builder components)
            {
                "title": "Дизайнерский крафт + хлопковая лента",
                "description": "Экологичная плотная крафт-бумага в оттенке льна и лента в тон.",
                "product_type": "wrap",
                "flower_composition": [],
                "image_url": "/images/wrap-kraft.svg",
                "price": Decimal("250.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 50,
            },
            {
                "title": "Матовая калька «Молочный шёлк» + атласная лента",
                "description": "Нежная полупрозрачная дизайнерская упаковка в светлых тонах.",
                "product_type": "wrap",
                "flower_composition": [],
                "image_url": "/images/wrap-silk.svg",
                "price": Decimal("350.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 40,
            },
            # Accessories (catalog + builder components)
            {
                "title": "Дизайнерская открытка «Ромашка»",
                "description": "Плотная акварельная открытка — напишем ваше пожелание от руки.",
                "product_type": "accessory",
                "flower_composition": [],
                "image_url": "/images/acc-card.svg",
                "price": Decimal("150.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 60,
            },
            {
                "title": "Деревянный топпер «С любовью»",
                "description": "Аккуратный резной топпер из натуральной берёзы для праздничного акцента.",
                "product_type": "accessory",
                "flower_composition": [],
                "image_url": "/images/acc-topper.svg",
                "price": Decimal("290.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 18,
            },
            {
                "title": "Подкормка для срезанных цветов Chrysal",
                "description": "Продлевает свежесть букета в вазе до двух раз дольше.",
                "product_type": "accessory",
                "flower_composition": [],
                "image_url": "/images/acc-care.svg",
                "price": Decimal("90.00"),
                "promo_price": None,
                "is_promo": False,
                "is_ready": True,
                "is_builder_component": True,
                "stock_qty": 80,
            },
        ]

        created_products: list[Product] = []
        for item in seed_products:
            prod = Product(
                title=item["title"],
                slug=slugify(item["title"]),
                description=item["description"],
                product_type=item["product_type"],
                flower_composition=json.dumps(item["flower_composition"], ensure_ascii=False),
                image_url=item["image_url"],
                price=item["price"],
                promo_price=item["promo_price"],
                is_promo=item["is_promo"],
                is_ready=item["is_ready"],
                is_builder_component=item["is_builder_component"],
                stock_qty=item["stock_qty"],
                status="published",
                created_by=florist.id,
                created_at=now,
                updated_at=now,
            )
            db.add(prod)
            created_products.append(prod)
        db.flush()

        # 4. Promos & News
        db.add_all(
            [
                Promo(
                    title="Бесплатная доставка при заказе от 5 000 ₽",
                    description="Оформите любой готовый букет или соберите авторскую композицию в конструкторе на сумму от 5 000 ₽ — доставим бережно в аквапаке бесплатно.",
                    image_url="/images/bouquet-peony-box.jpg",
                    badge_text="Доставка 0 ₽",
                    status="published",
                    created_by=manager.id,
                    created_at=now - timedelta(days=3),
                    updated_at=now - timedelta(days=3),
                ),
                Promo(
                    title="Скидка на фирменный букет «Полевое утро»",
                    description="Свежие кустовые ромашки с ароматным эвкалиптом по специальной цене 2 790 ₽ вместо 3 200 ₽ — количество букетов ограничено.",
                    image_url="/images/bouquet-chamomile.jpg",
                    badge_text="-13% хит недели",
                    status="published",
                    created_by=manager.id,
                    created_at=now - timedelta(days=1),
                    updated_at=now - timedelta(days=1),
                ),
                Promo(
                    title="Свежая поставка садовых пионовидных роз O'Hara",
                    description="В конструкторе букетов появились крупные ароматные розы кремового оттенка. Выбирайте точное количество стеблей и упаковку онлайн.",
                    image_url="/images/bouquet-basket.jpg",
                    badge_text="Новинка",
                    status="published",
                    created_by=manager.id,
                    created_at=now,
                    updated_at=now,
                ),
            ]
        )

        # 5. One synthetic completed order + public review so store rating & showcase look alive
        first_bouquet = created_products[0]
        sample_order = Order(
            order_number="ROM-20261225-0001",
            user_id=demo_customer.id,
            customer_name="Мария",
            customer_phone="+7 (999) 123-45-67",
            customer_email=demo_customer.email,
            delivery_type="pickup",
            desired_at=now - timedelta(days=2),
            comment="Подписать открытку «Спасибо за заботу»",
            status="completed",
            payment_option="full",
            payment_status="paid",
            subtotal_amount=Decimal("2790.00"),
            delivery_fee=Decimal("0.00"),
            total_amount=Decimal("2790.00"),
            min_prepayment_amount=Decimal("837.00"),
            paid_amount=Decimal("2790.00"),
            refund_amount=Decimal("0.00"),
            retained_amount=Decimal("0.00"),
            created_at=now - timedelta(days=3),
            updated_at=now - timedelta(days=2),
        )
        db.add(sample_order)
        db.flush()

        db.add(
            OrderItem(
                order_id=sample_order.id,
                item_type="product",
                product_id=first_bouquet.id,
                title_snapshot=first_bouquet.title,
                image_snapshot=first_bouquet.image_url,
                unit_price=Decimal("2790.00"),
                quantity=1,
                line_total=Decimal("2790.00"),
            )
        )
        db.add(
            Payment(
                order_id=sample_order.id,
                amount=Decimal("2790.00"),
                method="sbp",
                status="paid",
                receipt_number="CHK-20261225-0001",
                note="Демонстрационная оплата",
                created_at=now - timedelta(days=3),
            )
        )
        db.add(
            OrderEvent(
                order_id=sample_order.id,
                actor_user_id=florist.id,
                actor_role="florist",
                from_status="ready",
                to_status="completed",
                note="Заказ выдан покупателю",
                created_at=now - timedelta(days=2),
            )
        )
        db.add(
            Review(
                order_id=sample_order.id,
                user_id=demo_customer.id,
                rating=5,
                text="Ромашки простояли больше недели и пахли невероятно свежо! Очень понравился конструктор букетов и аккуратная упаковка.",
                created_at=now - timedelta(days=2),
            )
        )

    db.commit()


def init_db_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()


if __name__ == "__main__":
    init_db_and_seed()
    print("Romashka database initialized and seeded successfully.")
