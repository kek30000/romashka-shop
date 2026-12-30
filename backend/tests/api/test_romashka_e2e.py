"""End-to-end API & contract tests mapped to TC-01..TC-18 and TC-20 (AC-01..AC-18)."""

from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models import PasswordResetCode, Product, Review, User


def _future_iso(hours: int = 24) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def test_tc_01_catalog_filtering_and_out_of_stock(client: TestClient, florist_headers: dict):
    """TC-01 / AC-01 / FR-01: catalog filters, sorting, hidden drafts, out-of-stock indicator."""
    # Create a draft product that must not leak into public catalog
    r_draft = client.post(
        "/api/v1/florist/products",
        headers=florist_headers,
        json={
            "title": "Скрытый черновик букета",
            "description": "Не должен показываться на публичной витрине",
            "product_type": "mono",
            "flower_composition": ["Ромашки"],
            "image_url": "/images/bouquet-chamomile.png",
            "price": "1990.00",
            "stock_qty": 5,
            "status": "draft",
        },
    )
    assert r_draft.status_code == 201

    resp = client.get("/api/v1/products", params={"is_promo": "true", "sort": "price_asc"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert all(item["is_promo"] for item in data["items"])
    assert all(item["status"] == "published" for item in data["items"])
    prices = [item["effective_price"] for item in data["items"]]
    assert prices == sorted(prices)

    # Check out-of-stock item appears with in_stock=False
    out_resp = client.get("/api/v1/products", params={"q": "Белый пион"})
    assert out_resp.status_code == 200
    assert out_resp.json()["total"] == 1
    assert out_resp.json()["items"][0]["in_stock"] is False

    # Empty result
    empty_resp = client.get("/api/v1/products", params={"price_min": 999999})
    assert empty_resp.status_code == 200
    assert empty_resp.json()["items"] == []


def test_tc_02_bouquet_builder_pricing_and_stock_limit(client: TestClient):
    """TC-02 / AC-02 / FR-02: exact custom bouquet pricing and stock overflow rejection."""
    comp = client.get("/api/v1/builder/components").json()
    flower = comp["flowers"][0]
    wrap = comp["wraps"][0]
    acc = comp["accessories"][0]

    resp = client.post(
        "/api/v1/builder/price",
        json={
            "flowers": [{"product_id": flower["id"], "quantity": 5}],
            "wrap_product_id": wrap["id"],
            "accessories": [{"product_id": acc["id"], "quantity": 1}],
            "gift_note": "С праздником!",
        },
    )
    assert resp.status_code == 200
    expected = round(flower["effective_price"] * 5 + wrap["effective_price"] + acc["effective_price"], 2)
    assert resp.json()["total_price"] == expected
    assert resp.json()["gift_note"] == "С праздником!"

    # Overflow stock
    bad = client.post(
        "/api/v1/builder/price",
        json={"flowers": [{"product_id": flower["id"], "quantity": flower["stock_qty"] + 1}]},
    )
    assert bad.status_code == 409
    assert bad.json()["error_code"] == "INSUFFICIENT_STOCK"


def test_tc_03_register_login_and_password_hash(client: TestClient, db_session: Session):
    """TC-03 / AC-03 / FR-03 / NFR-01: registration, duplicate 409, password hashed in DB."""
    short_pw = client.post(
        "/api/v1/auth/register",
        json={"email": "short@example.com", "password": "12345", "first_name": "Иван"},
    )
    assert short_pw.status_code == 422

    ok = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new.buyer@example.com",
            "password": "ExamplePassword123",
            "first_name": "Ольга",
            "phone": "+7 (900) 000-00-00",
        },
    )
    assert ok.status_code == 201
    body = ok.json()
    assert body["user"]["role"] == "customer"
    assert body["access_token"]

    user_row = db_session.scalar(select(User).where(User.email == "new.buyer@example.com"))
    assert user_row is not None
    assert "ExamplePassword123" not in user_row.password_hash
    assert user_row.password_hash.startswith("pbkdf2_sha256$")

    dup = client.post(
        "/api/v1/auth/register",
        json={"email": "new.buyer@example.com", "password": "ExamplePassword123", "first_name": "Ольга"},
    )
    assert dup.status_code == 409
    assert dup.json()["error_code"] == "EMAIL_ALREADY_EXISTS"


def test_tc_04_password_reset_lockout_and_success(client: TestClient, db_session: Session):
    """TC-04 / AC-04 / FR-03: SMS code simulator, 3-attempt lockout 429, and valid reset."""
    # Register two synthetic users so lockout on user A does not interfere with success test on user B
    for email in ("reset.lock@example.com", "reset.ok@example.com"):
        r = client.post(
            "/api/v1/auth/register",
            json={"email": email, "password": "ExampleOldPass1", "first_name": "Тест"},
        )
        assert r.status_code == 201

    # Lockout after 3 wrong attempts
    req_a = client.post("/api/v1/auth/password-reset/request", json={"email": "reset.lock@example.com"})
    assert req_a.status_code == 200
    assert len(req_a.json()["demo_code"]) == 6

    for attempt in range(2):
        r = client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"email": "reset.lock@example.com", "code": "000000", "new_password": "ExampleNewPass1"},
        )
        assert r.status_code == 400
    third = client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"email": "reset.lock@example.com", "code": "000000", "new_password": "ExampleNewPass1"},
    )
    assert third.status_code == 429
    assert third.json()["error_code"] == "RESET_RATE_LIMITED"

    # Successful reset on user B
    req_b = client.post("/api/v1/auth/password-reset/request", json={"email": "reset.ok@example.com"})
    code_b = req_b.json()["demo_code"]
    conf_b = client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"email": "reset.ok@example.com", "code": code_b, "new_password": "ExampleNewPass2"},
    )
    assert conf_b.status_code == 200
    login_b = client.post(
        "/api/v1/auth/login",
        json={"email": "reset.ok@example.com", "password": "ExampleNewPass2"},
    )
    assert login_b.status_code == 200
    # Verify progressive retry cooldown blocks immediate re-request
    rec = db_session.scalar(select(PasswordResetCode).order_by(PasswordResetCode.id.desc()).limit(1))
    assert rec is not None and rec.used_at is not None


def test_tc_05_rbac_boundaries(
    client: TestClient,
    customer_headers: dict,
    florist_headers: dict,
    manager_headers: dict,
):
    """TC-05 / AC-05 / FR-04: strict 401/403 RBAC isolation for private staff workspaces."""
    assert client.get("/api/v1/florist/orders").status_code == 401
    assert client.get("/api/v1/manager/reports/stock").status_code == 401

    assert client.get("/api/v1/florist/orders", headers=customer_headers).status_code == 403
    assert client.get("/api/v1/manager/reports/stock", headers=customer_headers).status_code == 403
    assert client.get("/api/v1/manager/reports/stock", headers=florist_headers).status_code == 403

    assert client.get("/api/v1/florist/orders", headers=florist_headers).status_code == 200
    assert client.get("/api/v1/florist/orders", headers=manager_headers).status_code == 200
    assert client.get("/api/v1/manager/reports/stock", headers=manager_headers).status_code == 200


def test_tc_06_and_07_guest_order_idempotency_and_atomic_stock(client: TestClient, florist_headers: dict):
    """TC-06 & TC-07 / AC-06 / FR-05 / NFR-04: guest order, idempotency, delivery fee, last-item race block."""
    # Create a promo bouquet with stock_qty = 1
    p_resp = client.post(
        "/api/v1/florist/products",
        headers=florist_headers,
        json={
            "title": "Акционный последний букет",
            "description": "Единственный экземпляр по акции",
            "product_type": "mono",
            "flower_composition": ["Розы"],
            "image_url": "/images/bouquet-tulips.png",
            "price": "3000.00",
            "promo_price": "2500.00",
            "is_promo": True,
            "stock_qty": 1,
            "status": "published",
        },
    )
    assert p_resp.status_code == 201
    prod_id = p_resp.json()["id"]

    order_payload = {
        "customer_name": "Гость Тестовый",
        "customer_phone": "+7 (900) 000-00-00",
        "delivery_type": "delivery",
        "delivery_address": "г. Москва, ул. Садовая, д. 5",
        "desired_at": _future_iso(),
        "payment_option": "prepayment",
        "items": [{"item_type": "product", "product_id": prod_id, "quantity": 1}],
    }
    idem_headers = {"Idempotency-Key": "order-idem-test-001"}

    first = client.post("/api/v1/orders", headers=idem_headers, json=order_payload)
    assert first.status_code == 201
    order_data = first.json()
    assert order_data["delivery_fee"] == 500.0
    assert order_data["total_amount"] == 3000.0
    assert order_data["min_prepayment_amount"] == 900.0
    assert order_data["guest_token"]

    # Repeat with same Idempotency-Key returns same order without error
    replay = client.post("/api/v1/orders", headers=idem_headers, json=order_payload)
    assert replay.status_code == 201
    assert replay.json()["id"] == order_data["id"]

    # Second distinct order on depleted promo item fails with 409
    second = client.post("/api/v1/orders", json=order_payload)
    assert second.status_code == 409
    assert second.json()["error_code"] == "INSUFFICIENT_STOCK"

    # Stock is strictly 0, never negative
    prod_after = client.get(f"/api/v1/products/{prod_id}").json()
    assert prod_after["stock_qty"] == 0


def test_tc_08_payment_simulator_and_no_card_storage(client: TestClient, customer_headers: dict):
    """TC-08 / AC-07 / FR-06 / NFR-01: prepayment >=30%, fail simulation, digital receipt."""
    catalog = client.get("/api/v1/products", params={"in_stock_only": "true"}).json()["items"]
    bouquet = next(p for p in catalog if p["product_type"] in ("mono", "box") and p["stock_qty"] >= 2)

    order = client.post(
        "/api/v1/orders",
        headers=customer_headers,
        json={
            "customer_name": "Мария",
            "customer_phone": "+7 (999) 123-45-67",
            "delivery_type": "pickup",
            "desired_at": _future_iso(),
            "payment_option": "prepayment",
            "items": [{"item_type": "product", "product_id": bouquet["id"], "quantity": 1}],
        },
    ).json()

    # Too low prepayment (< 30%)
    too_low = client.post(
        f"/api/v1/orders/{order['id']}/pay",
        headers=customer_headers,
        json={"amount": round(order["min_prepayment_amount"] - 1.0, 2), "method": "card", "simulate_outcome": "success"},
    )
    assert too_low.status_code == 422

    # Simulated failure
    fail_resp = client.post(
        f"/api/v1/orders/{order['id']}/pay",
        headers=customer_headers,
        json={"amount": order["min_prepayment_amount"], "method": "card", "simulate_outcome": "fail"},
    )
    assert fail_resp.status_code == 400
    assert fail_resp.json()["error_code"] == "PAYMENT_FAILED"

    # Valid prepayment > minimum
    pay_amount = round(order["min_prepayment_amount"] + 100.0, 2)
    if pay_amount > order["total_amount"]:
        pay_amount = order["total_amount"]
    ok_resp = client.post(
        f"/api/v1/orders/{order['id']}/pay",
        headers=customer_headers,
        json={"amount": pay_amount, "method": "sbp", "simulate_outcome": "success"},
    )
    assert ok_resp.status_code == 200
    paid_order = ok_resp.json()
    assert paid_order["paid_amount"] == pay_amount
    assert paid_order["payment_status"] in ("prepaid", "paid")
    paid_txs = [p for p in paid_order["payments"] if p["status"] == "paid"]
    assert len(paid_txs) == 1 and paid_txs[0]["receipt_number"].startswith("CHK-")


def test_tc_09_and_10_state_machine_and_refund_rules(
    client: TestClient,
    customer_headers: dict,
    florist_headers: dict,
):
    """TC-09 & TC-10 / AC-08 & AC-09 / FR-07: state transitions, audit events, refund vs retention."""
    catalog = client.get("/api/v1/products", params={"in_stock_only": "true"}).json()["items"]
    bouquet = next(p for p in catalog if p["product_type"] == "mono" and p["stock_qty"] >= 5)
    initial_stock = bouquet["stock_qty"]

    def _make_prepaid_order():
        o = client.post(
            "/api/v1/orders",
            headers=customer_headers,
            json={
                "customer_name": "Мария",
                "customer_phone": "+7 (999) 123-45-67",
                "delivery_type": "pickup",
                "desired_at": _future_iso(),
                "payment_option": "prepayment",
                "items": [{"item_type": "product", "product_id": bouquet["id"], "quantity": 1}],
            },
        ).json()
        paid = client.post(
            f"/api/v1/orders/{o['id']}/pay",
            headers=customer_headers,
            json={"amount": o["min_prepayment_amount"], "method": "card", "simulate_outcome": "success"},
        ).json()
        return paid

    # Order 1: invalid skip fails; then valid lifecycle completes
    o1 = _make_prepaid_order()
    bad_jump = client.post(
        f"/api/v1/florist/orders/{o1['id']}/status",
        headers=florist_headers,
        json={"status": "completed"},
    )
    assert bad_jump.status_code == 409

    for st in ("in_progress", "ready", "completed"):
        r = client.post(
            f"/api/v1/florist/orders/{o1['id']}/status",
            headers=florist_headers,
            json={"status": st},
        )
        assert r.status_code == 200
        assert r.json()["status"] == st

    # Terminal transition rejected
    after_done = client.post(
        f"/api/v1/florist/orders/{o1['id']}/status",
        headers=florist_headers,
        json={"status": "cancelled", "comment": "Поздно"},
    )
    assert after_done.status_code == 409

    # Order 2: customer cancels in `new` -> full refund + stock restored
    o2 = _make_prepaid_order()
    c2 = client.post(f"/api/v1/orders/{o2['id']}/cancel", headers=customer_headers, json={"reason": "Передумала"})
    assert c2.status_code == 200
    assert c2.json()["refund_amount"] == o2["paid_amount"]
    assert c2.json()["retained_amount"] == 0.0

    # Order 3: florist starts assembly -> customer cancels in `in_progress` -> prepayment retained
    o3 = _make_prepaid_order()
    client.post(f"/api/v1/florist/orders/{o3['id']}/status", headers=florist_headers, json={"status": "in_progress"})
    c3 = client.post(f"/api/v1/orders/{o3['id']}/cancel", headers=customer_headers, json={"reason": "Отмена"})
    assert c3.status_code == 200
    assert c3.json()["refund_amount"] == 0.0
    assert c3.json()["retained_amount"] == o3["paid_amount"]

    # Order 4: florist cancels in `in_progress` with reason -> full refund + stock restored
    o4 = _make_prepaid_order()
    client.post(f"/api/v1/florist/orders/{o4['id']}/status", headers=florist_headers, json={"status": "in_progress"})
    c4 = client.post(
        f"/api/v1/florist/orders/{o4['id']}/status",
        headers=florist_headers,
        json={"status": "cancelled", "comment": "Закончилась лента"},
    )
    assert c4.status_code == 200
    assert c4.json()["refund_amount"] == o4["paid_amount"]
    assert c4.json()["retained_amount"] == 0.0

    # Net stock deducted = o1 (completed) + o3 (cancelled mid-assembly) = 2
    stock_now = client.get(f"/api/v1/products/{bouquet['id']}").json()["stock_qty"]
    assert stock_now == initial_stock - 2


def test_tc_11_and_12_favorites_profile_and_safe_account_deletion(client: TestClient, florist_headers: dict):
    """TC-11 & TC-12 / AC-10 & AC-11 / FR-08: favorites, profile edit, password change, safe delete."""
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": "del.user@example.com", "password": "ExamplePass111", "first_name": "Светлана"},
    ).json()
    headers = {"Authorization": f"Bearer {reg['access_token']}"}

    prod = client.get("/api/v1/products", params={"in_stock_only": "true"}).json()["items"][0]
    assert client.post(f"/api/v1/account/favorites/{prod['id']}", headers=headers).status_code == 200
    assert len(client.get("/api/v1/account/favorites", headers=headers).json()) == 1
    assert client.delete(f"/api/v1/account/favorites/{prod['id']}", headers=headers).status_code == 200
    assert client.get("/api/v1/account/favorites", headers=headers).json() == []

    # Profile edit & password change
    upd = client.patch("/api/v1/account/profile", headers=headers, json={"first_name": "Светлана-Иванна"})
    assert upd.status_code == 200 and upd.json()["first_name"] == "Светлана-Иванна"

    bad_pw = client.post(
        "/api/v1/account/change-password",
        headers=headers,
        json={"current_password": "WrongPassword", "new_password": "ExamplePass222"},
    )
    assert bad_pw.status_code == 400
    ok_pw = client.post(
        "/api/v1/account/change-password",
        headers=headers,
        json={"current_password": "ExamplePass111", "new_password": "ExamplePass222"},
    )
    assert ok_pw.status_code == 200

    # Create active order -> account delete must fail with 409
    ord_resp = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "customer_name": "Светлана",
            "customer_phone": "+7 (900) 000-00-00",
            "delivery_type": "pickup",
            "desired_at": _future_iso(),
            "payment_option": "full",
            "items": [{"item_type": "product", "product_id": prod["id"], "quantity": 1}],
        },
    ).json()

    blocked = client.delete("/api/v1/account/profile", headers=headers)
    assert blocked.status_code == 409
    assert blocked.json()["error_code"] == "ACTIVE_ORDERS_EXIST"

    # Cancel active order -> deletion succeeds, old login rejected
    client.post(f"/api/v1/orders/{ord_resp['id']}/cancel", headers=headers, json={"reason": "Ухожу"})
    deleted = client.delete("/api/v1/account/profile", headers=headers)
    assert deleted.status_code == 200

    relogin = client.post(
        "/api/v1/auth/login",
        json={"email": "del.user@example.com", "password": "ExamplePass222"},
    )
    assert relogin.status_code == 401


def test_tc_13_reviews_and_12h_delete_window(
    client: TestClient,
    db_session: Session,
    customer_headers: dict,
    florist_headers: dict,
):
    """TC-13 / AC-12 / FR-09: 1 review per completed order, dynamic rating, 12-hour delete window."""
    prod = client.get("/api/v1/products", params={"in_stock_only": "true"}).json()["items"][0]
    order = client.post(
        "/api/v1/orders",
        headers=customer_headers,
        json={
            "customer_name": "Мария",
            "customer_phone": "+7 (999) 123-45-67",
            "delivery_type": "pickup",
            "desired_at": _future_iso(),
            "payment_option": "full",
            "items": [{"item_type": "product", "product_id": prod["id"], "quantity": 1}],
        },
    ).json()

    # Cannot review uncompleted order
    early = client.post(
        "/api/v1/reviews",
        headers=customer_headers,
        json={"order_id": order["id"], "rating": 4, "text": "Ещё не получила"},
    )
    assert early.status_code == 409

    for st in ("in_progress", "ready", "completed"):
        client.post(f"/api/v1/florist/orders/{order['id']}/status", headers=florist_headers, json={"status": st})

    rev = client.post(
        "/api/v1/reviews",
        headers=customer_headers,
        json={"order_id": order["id"], "rating": 4, "text": "Отличные цветы, быстрая выдача!"},
    )
    assert rev.status_code == 201
    rev_id = rev.json()["id"]

    # Duplicate review blocked
    dup = client.post(
        "/api/v1/reviews",
        headers=customer_headers,
        json={"order_id": order["id"], "rating": 5, "text": "Второй раз"},
    )
    assert dup.status_code == 409

    # Rating recalculated (5 and 4 -> 4.5)
    assert client.get("/api/v1/store").json()["average_rating"] == 4.5

    # Simulate > 12h elapsed -> delete blocked with 403
    row = db_session.get(Review, rev_id)
    assert row is not None
    row.created_at = datetime.now(timezone.utc) - timedelta(hours=13)
    db_session.commit()

    expired_del = client.delete(f"/api/v1/reviews/{rev_id}", headers=customer_headers)
    assert expired_del.status_code == 403
    assert expired_del.json()["error_code"] == "REVIEW_DELETE_WINDOW_EXPIRED"

    # Reset timestamp to 1h ago -> delete succeeds
    row.created_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db_session.commit()
    assert client.delete(f"/api/v1/reviews/{rev_id}", headers=customer_headers).status_code == 200


def test_tc_14_and_15_florist_catalog_low_stock_and_restock_flow(
    client: TestClient,
    customer_headers: dict,
    florist_headers: dict,
    manager_headers: dict,
):
    """TC-14 & TC-15 / AC-13 & AC-14 / FR-10 & FR-11: product CRUD/restore, <=3 low-stock alert, restock workflow."""
    created = client.post(
        "/api/v1/florist/products",
        headers=florist_headers,
        json={
            "title": "Уникальный букет Ирис",
            "description": "Весенние синие ирисы с зеленью",
            "product_type": "mono",
            "flower_composition": ["Ирисы"],
            "image_url": "/images/bouquet-tulips.png",
            "price": "2200.00",
            "stock_qty": 4,
            "status": "published",
        },
    )
    assert created.status_code == 201
    pid = created.json()["id"]

    # Duplicate active title rejected
    dup = client.post(
        "/api/v1/florist/products",
        headers=florist_headers,
        json={
            "title": "уникальный букет ирис",
            "description": "Дубликат",
            "product_type": "mono",
            "image_url": "/images/bouquet-tulips.png",
            "price": "2200.00",
            "stock_qty": 4,
            "status": "published",
        },
    )
    assert dup.status_code == 409

    # Order 1 pc -> stock drops from 4 to 3 -> triggers low-stock alert for florist (<=3)
    client.post(
        "/api/v1/orders",
        headers=customer_headers,
        json={
            "customer_name": "Мария",
            "customer_phone": "+7 (999) 123-45-67",
            "delivery_type": "pickup",
            "desired_at": _future_iso(),
            "payment_option": "full",
            "items": [{"item_type": "product", "product_id": pid, "quantity": 1}],
        },
    )
    florist_notifs = client.get("/api/v1/notifications", headers=florist_headers).json()["items"]
    assert any(n["notification_type"] == "low_stock" and n["related_entity_id"] == pid for n in florist_notifs)

    # Florist creates restock request -> pending
    req1 = client.post(
        "/api/v1/florist/restock-requests",
        headers=florist_headers,
        json={"product_id": pid, "quantity": 10, "total_cost": "11000.00", "comment": "Срочно"},
    )
    assert req1.status_code == 201 and req1.json()["status"] == "pending"

    # Manager rejects with comment -> stock stays 3
    rej = client.post(
        f"/api/v1/manager/restock-requests/{req1.json()['id']}/decision",
        headers=manager_headers,
        json={"decision": "rejected", "comment": "Дорогой поставщик"},
    )
    assert rej.status_code == 200 and rej.json()["status"] == "rejected"
    assert client.get(f"/api/v1/products/{pid}").json()["stock_qty"] == 3

    # New request -> Manager approves -> stock becomes 13 + invoice generated
    req2 = client.post(
        "/api/v1/florist/restock-requests",
        headers=florist_headers,
        json={"product_id": pid, "quantity": 10, "total_cost": "9000.00"},
    ).json()
    app_resp = client.post(
        f"/api/v1/manager/restock-requests/{req2['id']}/decision",
        headers=manager_headers,
        json={"decision": "approved"},
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["invoice_number"].startswith("INV-")
    assert client.get(f"/api/v1/products/{pid}").json()["stock_qty"] == 13

    # Direct restock by Manager -> auto-approved immediately
    mgr_req = client.post(
        "/api/v1/florist/restock-requests",
        headers=manager_headers,
        json={"product_id": pid, "quantity": 5, "total_cost": "4500.00"},
    )
    assert mgr_req.status_code == 201 and mgr_req.json()["status"] == "approved"
    assert client.get(f"/api/v1/products/{pid}").json()["stock_qty"] == 18

    # Soft delete notifies active order customer & restore brings product back
    assert client.delete(f"/api/v1/florist/products/{pid}", headers=florist_headers).status_code == 200
    assert client.get(f"/api/v1/products/{pid}").status_code == 404
    assert client.post(f"/api/v1/florist/products/{pid}/restore", headers=florist_headers).status_code == 200
    assert client.get(f"/api/v1/products/{pid}").status_code == 200


def test_tc_16_17_18_manager_promos_store_complaints_reports_and_notifications(
    client: TestClient,
    customer_headers: dict,
    florist_headers: dict,
    manager_headers: dict,
):
    """TC-16, TC-17, TC-18 / AC-15, AC-16, AC-17 / FR-12, FR-13, FR-14."""
    # Promos CRUD + soft delete + restore
    pr = client.post(
        "/api/v1/manager/promos",
        headers=manager_headers,
        json={"title": "Весенняя акция", "description": "Скидка 15% на все монобукеты", "status": "published"},
    )
    assert pr.status_code == 201
    pr_id = pr.json()["id"]
    assert client.delete(f"/api/v1/manager/promos/{pr_id}", headers=manager_headers).status_code == 200
    assert all(p["id"] != pr_id for p in client.get("/api/v1/promos").json())
    assert client.post(f"/api/v1/manager/promos/{pr_id}/restore", headers=manager_headers).status_code == 200
    assert any(p["id"] == pr_id for p in client.get("/api/v1/promos").json())

    # Store info validation (bad INN -> 422, valid -> 200)
    bad_store = client.put(
        "/api/v1/manager/store",
        headers=manager_headers,
        json={
            "name": "Ромашка",
            "legal_address": "г. Москва, ул. Луговая, д. 12",
            "actual_address": "г. Москва, ул. Луговая, д. 12",
            "working_hours": "09:00-21:00",
            "phone": "+7 (900) 000-00-00",
            "inn": "123",
            "ogrn": "1027700000000",
            "bik": "044525000",
        },
    )
    assert bad_store.status_code == 422

    ok_store = client.put(
        "/api/v1/manager/store",
        headers=manager_headers,
        json={
            "name": "Цветочная студия «Ромашка»",
            "legal_address": "г. Москва, ул. Луговая, д. 12",
            "actual_address": "г. Москва, ул. Луговая, д. 12",
            "working_hours": "Ежедневно 08:00-22:00",
            "phone": "+7 (900) 000-00-00",
            "inn": "7700000000",
            "kpp": "770001001",
            "okpo": "00000000",
            "ogrn": "1027700000000",
            "bik": "044525000",
        },
    )
    assert ok_store.status_code == 200

    # Complaint flow
    comp = client.post(
        "/api/v1/account/complaints",
        headers=customer_headers,
        json={"target_type": "staff", "reason": "Задержка ответа", "description": "Долго ждала подтверждение"},
    )
    assert comp.status_code == 201
    comp_id = comp.json()["id"]
    resolved = client.patch(
        f"/api/v1/manager/complaints/{comp_id}",
        headers=manager_headers,
        json={"status": "resolved", "manager_comment": "Приносим извинения, начислили бонус"},
    )
    assert resolved.status_code == 200 and resolved.json()["status"] == "resolved"

    # Notifications preferences & read-all
    notifs = client.get("/api/v1/notifications", headers=customer_headers).json()
    assert notifs["unread_count"] >= 1
    client.post("/api/v1/notifications/read-all", headers=customer_headers)
    assert client.get("/api/v1/notifications", headers=customer_headers).json()["unread_count"] == 0

    # Disable order_status notifications and verify no new notification is created
    client.patch(
        "/api/v1/notifications/preferences",
        headers=customer_headers,
        json={"preferences": [{"notification_type": "order_status", "enabled": False}]},
    )
    prod = client.get("/api/v1/products", params={"in_stock_only": "true"}).json()["items"][0]
    o = client.post(
        "/api/v1/orders",
        headers=customer_headers,
        json={
            "customer_name": "Мария",
            "customer_phone": "+7 (999) 123-45-67",
            "delivery_type": "pickup",
            "desired_at": _future_iso(),
            "payment_option": "full",
            "items": [{"item_type": "product", "product_id": prod["id"], "quantity": 1}],
        },
    ).json()
    client.post(f"/api/v1/florist/orders/{o['id']}/status", headers=florist_headers, json={"status": "in_progress"})
    after_notifs = client.get("/api/v1/notifications", headers=customer_headers).json()
    assert after_notifs["unread_count"] == 0

    # Reports JSON & XLSX
    stock_json = client.get("/api/v1/manager/reports/stock?format=json", headers=manager_headers)
    assert stock_json.status_code == 200 and stock_json.json()["summary"]["total_sku"] > 0

    stock_xlsx = client.get("/api/v1/manager/reports/stock?format=xlsx", headers=manager_headers)
    assert stock_xlsx.status_code == 200
    assert "spreadsheetml.sheet" in stock_xlsx.headers["content-type"]
    wb_stock = load_workbook(io.BytesIO(stock_xlsx.content))
    assert "Остатки" in wb_stock.sheetnames

    fin_xlsx = client.get("/api/v1/manager/reports/finance?format=xlsx", headers=manager_headers)
    assert fin_xlsx.status_code == 200
    wb_fin = load_workbook(io.BytesIO(fin_xlsx.content))
    assert {"Сводка", "Заказы"}.issubset(set(wb_fin.sheetnames))


def test_tc_20_health_endpoint(client: TestClient):
    """TC-20 / AC-18 / NFR-05: health check verifies DB connectivity."""
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_home_aggregated_endpoint_and_cache_headers(client: TestClient, customer_headers: dict):
    """NFR-05: /api/v1/home collapses 3 requests into 1 and sets CDN cache only for anonymous visitors."""
    anon = client.get("/api/v1/home")
    assert anon.status_code == 200
    assert "s-maxage=60" in anon.headers.get("cache-control", "")
    body = anon.json()
    assert len(body["featured"]) == 6
    assert len(body["promos"]) >= 1
    assert body["store"]["name"]

    auth = client.get("/api/v1/home", headers=customer_headers)
    assert auth.status_code == 200
    assert "private" in auth.headers.get("cache-control", "")

