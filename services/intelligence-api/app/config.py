"""Configuration for the Bharat Response Grid FastAPI Intelligence Service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    service_name: str = "brg-intelligence-api"
    service_version: str = "2.0.0"
    environment: str = "development"

    database_url: str = "postgresql://brg:brg_dev_password@localhost:5432/brg"
    redis_url: str = "redis://localhost:6379/0"

    # External adapter network controls
    http_timeout_seconds: float = 8.0
    http_max_retries: int = 2
    cache_ttl_seconds: int = 300
    stale_after_seconds: int = 1800

    # Optional licensed / keyed official endpoints (never hardcoded or sent to frontend)
    nasa_firms_map_key: str = ""
    imd_api_key: str = ""
    bhuvan_token: str = ""
    osrm_base_url: str = "https://router.project-osrm.org"

    # CORS
    allowed_origins: str = "http://localhost:5173,http://localhost:4000"


settings = Settings()

