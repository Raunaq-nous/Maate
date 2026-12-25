"""Voice Service configuration."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # "light" runs on an ordinary server. "studio" sounds much closer to the person and needs a graphics card.
    VOICE_ENGINE: str = "light"
    VOICE_MODELS: str = "/models"
    # Only for "studio": a folder with the VoxCPM2 files
    STUDIO_MODEL: str = "/models/voxcpm2"
    VOICE_THREADS: int = 4

    model_config = SettingsConfigDict(extra="ignore", env_file=".env")


settings = Settings()
