from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

# Auto-load .env from backend root
_env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_env_path)

from pydantic import BaseModel, Field


class Settings(BaseModel):
    app_name: str = "AI Smart Farming Backend"
    app_version: str = "2.0.0"

    supabase_project_id: str = Field(default="pmvtlyscnubjqrbniogj")
    supabase_db_url: str = Field(default="sqlite:///./smart_farm.db")
    supabase_url: str | None = None
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    cerebras_api_key: str = ""
    cerebras_model: str = "llama-3.3-70b"

    google_api_key: str = ""

    irrigation_target_threshold_default: float = 45.0
    soil_conversion_factor: float = 1.8
    irrigation_flow_rate: float = 10.0
    sensor_fetch_interval_seconds: int = 60
    irrigation_decision_interval_seconds: int = 180
    rainfall_skip_threshold_mm: float = 3.0
    min_irrigation_interval_minutes: int = 120
    zone_ids: str = "node_1,node_2"

    default_farmer_id: int = 1
    default_farmer_name: str = "Default Farmer"

    openweather_api_key: str = ""
    openweather_city: str = "Pune"
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    livekit_token_ttl_minutes: int = 30
    voice_agent_name: str = "farm-voice-agent"
    sarvam_api_key: str = ""
    voice_language_code: str = "en-IN"

    @property
    def resolved_supabase_url(self) -> str:
        if self.supabase_url:
            return self.supabase_url
        return f"https://{self.supabase_project_id}.supabase.co"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    data = {
        "supabase_project_id": os.getenv("SUPABASE_PROJECT_ID", "pmvtlyscnubjqrbniogj"),
        "supabase_db_url": os.getenv("SUPABASE_DB_URL", "sqlite:///./smart_farm.db"),
        "supabase_url": os.getenv("SUPABASE_URL"),
        "supabase_anon_key": os.getenv("SUPABASE_ANON_KEY", ""),
        "supabase_service_role_key": os.getenv("SUPABASE_SERVICE_ROLE_KEY", ""),
        "cerebras_api_key": os.getenv("CEREBRAS_API_KEY", ""),
        "cerebras_model": os.getenv("CEREBRAS_MODEL", "llama-3.3-70b"),
        "google_api_key": os.getenv("GOOGLE_API_KEY", ""),
        "irrigation_target_threshold_default": float(
            os.getenv("IRRIGATION_TARGET_THRESHOLD_DEFAULT", "45.0")
        ),
        "soil_conversion_factor": float(os.getenv("SOIL_CONVERSION_FACTOR", "1.8")),
        "irrigation_flow_rate": float(os.getenv("IRRIGATION_FLOW_RATE", "10.0")),
        "sensor_fetch_interval_seconds": int(os.getenv("SENSOR_FETCH_INTERVAL_SECONDS", "60")),
        "irrigation_decision_interval_seconds": int(
            os.getenv("IRRIGATION_DECISION_INTERVAL_SECONDS", "180")
        ),
        "rainfall_skip_threshold_mm": float(os.getenv("RAINFALL_SKIP_THRESHOLD_MM", "3.0")),
        "min_irrigation_interval_minutes": int(os.getenv("MIN_IRRIGATION_INTERVAL_MINUTES", "120")),
        "zone_ids": os.getenv("ZONE_IDS", "node_1,node_2"),
        "default_farmer_id": int(os.getenv("DEFAULT_FARMER_ID", "1")),
        "default_farmer_name": os.getenv("DEFAULT_FARMER_NAME", "Default Farmer"),
        "openweather_api_key": os.getenv("OPENWEATHER_API_KEY", ""),
        "openweather_city": os.getenv("OPENWEATHER_CITY", "Pune"),
        "livekit_url": os.getenv("LIVEKIT_URL", ""),
        "livekit_api_key": os.getenv("LIVEKIT_API_KEY", ""),
        "livekit_api_secret": os.getenv("LIVEKIT_API_SECRET", ""),
        "livekit_token_ttl_minutes": int(os.getenv("LIVEKIT_TOKEN_TTL_MINUTES", "30")),
        "voice_agent_name": os.getenv("VOICE_AGENT_NAME", "farm-voice-agent"),
        "sarvam_api_key": os.getenv("SARVAM_API_KEY", ""),
        "voice_language_code": os.getenv("VOICE_LANGUAGE_CODE", "en-IN"),
    }
    return Settings(**data)
