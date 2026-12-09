from __future__ import annotations

import importlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

ROUTERS = [
    "auth",
    "users",
    "projects",
    "dashboard",
    "ingest",
    "ocr",
    "beneficiaries",
    "review",
    "merge_requests",
    "suggestions",
    "messaging",
    "settings",
    "audit_log",
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker = None
    if get_settings().run_worker:
        from .worker import Worker

        worker = Worker()
        worker.start()
    yield
    if worker:
        worker.stop()


DEV_DEFAULTS = {"admin_password": "admin123"}


def create_app() -> FastAPI:
    s = get_settings()
    if s.admin_password in DEV_DEFAULTS.values() or "change-me" in s.secret_key or "dev" in s.secret_key.lower():
        logging.getLogger("security").warning("Running with development defaults for SECRET_KEY / ADMIN_PASSWORD; "
                                              "set them in .env before using real data.")
    app = FastAPI(title="Nirmaan One API", version="0.1.0", lifespan=lifespan)

    @app.middleware("http")
    async def security_headers(request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "no-referrer")
        if request.url.path.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")
        return resp

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in s.cors_origins.split(",") if o.strip()],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    for name in ROUTERS:
        try:
            mod = importlib.import_module(f".api.{name}", __package__)
        except ModuleNotFoundError as e:  # router not built yet
            if e.name and e.name.endswith(f"api.{name}"):
                continue
            raise
        app.include_router(mod.router)

    @app.get("/api/health", tags=["system"])
    def health():
        return {"ok": True}

    return app


app = create_app()
