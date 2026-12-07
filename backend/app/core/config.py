from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "AST Format Detector"
    APP_ENV: str = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api"

    SECRET_KEY: str = "dev-secret-change-in-production"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://localhost:8080"

    MAX_CODE_SIZE_BYTES: int = 524288  # 512 KB
    FORMATTER_TIMEOUT_SECONDS: int = 5
    ANALYSIS_TIMEOUT_SECONDS: int = 10
    FORMATTER_MAX_MEMORY_MB: int = 256

    DATABASE_URL: str = Field(
        default="sqlite:///./ast_diff_local.db",
        description="PostgreSQL URL in production/Docker, SQLite fallback in local dev without Postgres",
    )
    REDIS_URL: str = "redis://localhost:6379/0"
    ENABLE_ASYNC_TASKS: bool = False

    TARGET_DATASET_SIZE: int = 1000

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_postgres(self) -> bool:
        return self.DATABASE_URL.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    return Settings()

