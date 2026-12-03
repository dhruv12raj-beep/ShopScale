from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    ENVIRONMENT: str = "local"
    DATABASE_URL: str
    SECRET_KEY: str
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    pending_order_expiry_minutes: int = 30
    reaper_interval_seconds: int = 60

    model_config = {"env_file": ".env"}

    @property
    def sqlalchemy_url(self) -> str:
        """Convert the Neon URL into the format SQLAlchemy + asyncpg needs."""
        url = self.DATABASE_URL.split("?")[0]  # drop the ?sslmode=require part
        url = url.replace("postgres://", "postgresql+asyncpg://")
        url = url.replace("postgresql://", "postgresql+asyncpg://")
        return url


settings = Settings()