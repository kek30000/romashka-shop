"""Application configuration via environment variables."""

from __future__ import annotations

import os
from decimal import Decimal
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Цветочный магазин «Ромашка» API"
    app_version: str = "1.0.0"

    database_url: str = "sqlite:///./romashka_dev.db"
    use_null_pool: bool = bool(os.getenv("VERCEL"))

    jwt_secret: str = "romashka-dev-jwt-secret-changeme"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 24

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    auto_init_db: bool = True
    demo_show_reset_code: bool = True

    florist_email: str = "florist@romashka.example"
    florist_password: str = "FloristExample123!"
    manager_email: str = "manager@romashka.example"
    manager_password: str = "ManagerExample123!"

    # Business constants locked by SDD specification
    low_stock_threshold: int = 3
    min_prepayment_ratio: Decimal = Decimal("0.30")
    delivery_fee: Decimal = Decimal("500.00")
    free_delivery_threshold: Decimal = Decimal("5000.00")
    review_delete_window_hours: int = 12
    reset_code_max_attempts: int = 3
    reset_lockout_minutes: int = 15

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
