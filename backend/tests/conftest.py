"""Pytest fixtures for isolated Romashka backend tests."""

from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

# Ensure auto-init doesn't hit a local dev file during test import
os.environ["AUTO_INIT_DB"] = "false"
os.environ["DEMO_SHOW_RESET_CODE"] = "true"

from backend.app.database import Base, build_engine, get_db  # noqa: E402
from backend.app.main import create_app  # noqa: E402
from backend.app.seed import seed_database  # noqa: E402


@pytest.fixture()
def db_session(tmp_path: Path) -> Generator[Session, None, None]:
    db_file = tmp_path / "test_romashka.db"
    test_engine = build_engine(f"sqlite:///{db_file.as_posix()}")
    Base.metadata.create_all(bind=test_engine)
    TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)

    session = TestingSessionLocal()
    seed_database(session)
    try:
        yield session
    finally:
        session.close()
        test_engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def login_token(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.fixture()
def customer_headers(client: TestClient) -> dict[str, str]:
    token = login_token(client, "demo.buyer@example.com", "CustomerExample123!")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def florist_headers(client: TestClient) -> dict[str, str]:
    token = login_token(client, "florist@romashka.example", "FloristExample123!")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def manager_headers(client: TestClient) -> dict[str, str]:
    token = login_token(client, "manager@romashka.example", "ManagerExample123!")
    return {"Authorization": f"Bearer {token}"}
