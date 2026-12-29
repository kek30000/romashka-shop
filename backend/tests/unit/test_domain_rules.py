"""Unit tests for Romashka domain rules (TC-02, TC-08, TC-09, TC-10)."""

from __future__ import annotations

from decimal import Decimal

import pytest
from fastapi import HTTPException

from backend.app.services import (
    calculate_cancellation_settlement,
    calculate_delivery_fee,
    calculate_min_prepayment,
    validate_order_transition,
)


@pytest.mark.parametrize(
    ("delivery_type", "subtotal", "expected_fee"),
    [
        ("pickup", Decimal("1000.00"), Decimal("0.00")),
        ("pickup", Decimal("6000.00"), Decimal("0.00")),
        ("delivery", Decimal("4999.99"), Decimal("500.00")),
        ("delivery", Decimal("5000.00"), Decimal("0.00")),
        ("delivery", Decimal("7500.00"), Decimal("0.00")),
    ],
)
def test_delivery_fee_rules(delivery_type: str, subtotal: Decimal, expected_fee: Decimal):
    """FR-05 / AC-06: delivery fee boundary check."""
    assert calculate_delivery_fee(delivery_type, subtotal) == expected_fee


@pytest.mark.parametrize(
    ("total", "expected_min"),
    [
        (Decimal("1000.00"), Decimal("300.00")),
        (Decimal("2790.00"), Decimal("837.00")),
        (Decimal("3333.33"), Decimal("1000.00")),
    ],
)
def test_min_prepayment_30_percent(total: Decimal, expected_min: Decimal):
    """BR-04.1 / FR-06 / AC-07: minimum prepayment is 30%."""
    assert calculate_min_prepayment(total) == expected_min


@pytest.mark.parametrize(
    ("src", "dst", "allowed"),
    [
        ("new", "in_progress", True),
        ("new", "cancelled", True),
        ("in_progress", "ready", True),
        ("in_progress", "cancelled", True),
        ("ready", "completed", True),
        ("ready", "cancelled", True),
        ("new", "ready", False),
        ("new", "completed", False),
        ("in_progress", "completed", False),
        ("completed", "cancelled", False),
        ("cancelled", "in_progress", False),
    ],
)
def test_order_state_machine_transitions(src: str, dst: str, allowed: bool):
    """FR-07 / AC-08: strict order transition validation."""
    if allowed:
        validate_order_transition(src, dst)
    else:
        with pytest.raises(HTTPException) as exc:
            validate_order_transition(src, dst)
        assert exc.value.status_code == 409


@pytest.mark.parametrize(
    ("order_status", "paid", "by_staff", "expected_refund", "expected_retained", "expected_pay_status"),
    [
        ("new", Decimal("1500.00"), False, Decimal("1500.00"), Decimal("0.00"), "refunded"),
        ("in_progress", Decimal("1500.00"), False, Decimal("0.00"), Decimal("1500.00"), "partially_retained"),
        ("in_progress", Decimal("1500.00"), True, Decimal("1500.00"), Decimal("0.00"), "refunded"),
        ("ready", Decimal("4000.00"), True, Decimal("4000.00"), Decimal("0.00"), "refunded"),
        ("new", Decimal("0.00"), False, Decimal("0.00"), Decimal("0.00"), "unpaid"),
    ],
)
def test_cancellation_settlement_rules(
    order_status: str,
    paid: Decimal,
    by_staff: bool,
    expected_refund: Decimal,
    expected_retained: Decimal,
    expected_pay_status: str,
):
    """BR-04.2 / FR-07 / AC-09: refund vs retention policy."""
    refund, retained, pay_status = calculate_cancellation_settlement(order_status, paid, by_staff)
    assert refund == expected_refund
    assert retained == expected_retained
    assert pay_status == expected_pay_status
