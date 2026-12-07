from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.logging_config import logger
from app.services.analysis_service import get_or_create_user

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Starting %s in %s mode...", settings.APP_NAME, settings.APP_ENV)
    # Ensure tables exist (Alembic handles production migrations; create_all guarantees local/test readiness)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        get_or_create_user(db, "researcher")
        db.commit()
    finally:
        db.close()
    yield
    logger.info("Shutting down %s.", settings.APP_NAME)


app = FastAPI(
    title="AST Pure-Formatting Change Detector API",
    description=(
        "REST API phát hiện thay đổi thuần định dạng trong mã nguồn bằng so sánh cây cú pháp (AST) "
        "và băm SHA-256 cho 5 ngôn ngữ: C, C++, Java, JavaScript, Python."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix=settings.API_V1_PREFIX)


@app.get("/", tags=["System"])
def root():
    return {
        "service": settings.APP_NAME,
        "docs": "/docs",
        "health": f"{settings.API_V1_PREFIX}/health",
    }

