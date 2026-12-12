from pathlib import Path
from secrets import token_urlsafe

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]
DEMO_OWNER = "read-only-demo@jebickson.invalid"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(ROOT / ".env", ".env"), extra="ignore")

    environment: str = "development"
    database_url: str = "sqlite:///./jebickson.db"
    jwt_secret: str = ""
    token_minutes: int = Field(480, ge=5, le=1440)
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_upload_mb: int = Field(12, ge=1, le=50)
    max_rows: int = Field(100000, ge=1, le=250000)
    demo_enabled: bool = True

    def model_post_init(self, context):
        if self.environment == "production" and len(self.jwt_secret) < 32:
            raise ValueError("Set JWT_SECRET to a secret of at least 32 characters.")
        self.jwt_secret = self.jwt_secret or token_urlsafe(48)
        for prefix in ("postgresql://", "postgres://"):
            if self.database_url.startswith(prefix):
                self.database_url = self.database_url.replace(prefix, "postgresql+psycopg://", 1)
        if self.environment == "production" and not self.database_url.startswith("postgresql+psycopg://"):
            raise ValueError("Set DATABASE_URL to a PostgreSQL connection string in production.")


settings = Settings()
