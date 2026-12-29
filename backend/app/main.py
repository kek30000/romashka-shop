"""FastAPI application factory for Romashka flower shop."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.config import get_settings
from backend.app.routers import auth_account, catalog_orders, staff
from backend.app.seed import init_db_and_seed


_db_bootstrapped = False


def _ensure_bootstrapped() -> None:
    global _db_bootstrapped
    if _db_bootstrapped:
        return
    settings = get_settings()
    if settings.auto_init_db:
        init_db_and_seed()
    _db_bootstrapped = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _ensure_bootstrapped()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def ensure_db_ready(request: Request, call_next):
        _ensure_bootstrapped()
        return await call_next(request)

    @application.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict) and "detail" in exc.detail:
            payload = {
                "detail": str(exc.detail["detail"]),
                "error_code": str(exc.detail.get("error_code", "HTTP_ERROR")),
            }
        else:
            payload = {"detail": str(exc.detail), "error_code": "HTTP_ERROR"}
        return JSONResponse(status_code=exc.status_code, content=payload)

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request: Request, exc: RequestValidationError):
        errors = exc.errors()
        first_msg = "Некорректно введены данные"
        if errors:
            msg = errors[0].get("msg", "")
            loc = ".".join(str(p) for p in errors[0].get("loc", []) if p != "body")
            first_msg = f"{loc}: {msg}" if loc else msg
        return JSONResponse(
            status_code=422,
            content={"detail": first_msg, "error_code": "VALIDATION_ERROR"},
        )

    application.include_router(catalog_orders.router)
    application.include_router(auth_account.router)
    application.include_router(staff.router)

    return application


app = create_app()
