"""
Real-time weather data service using OpenWeatherMap API.

Fetches current weather and forecast, caches for 10 minutes to avoid
excessive API calls on the free tier (60 calls/min limit).
"""

from __future__ import annotations

import logging
import time
from typing import Any

import httpx

from config.settings import get_settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# In-memory cache (10-minute TTL)
# ---------------------------------------------------------------------------
_cache: dict[str, Any] = {}
_cache_ts: float = 0.0
_CACHE_TTL_SECONDS = 600  # 10 minutes


def _is_cache_valid() -> bool:
    return bool(_cache) and (time.time() - _cache_ts) < _CACHE_TTL_SECONDS


# ---------------------------------------------------------------------------
# OpenWeatherMap API helpers
# ---------------------------------------------------------------------------
_OWM_CURRENT_URL = "https://api.openweathermap.org/data/2.5/weather"
_OWM_FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast"


async def _fetch_current(api_key: str, city: str) -> dict[str, Any]:
    """Fetch current weather for a city."""
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(
            _OWM_CURRENT_URL,
            params={"q": city, "appid": api_key, "units": "metric"},
        )
        resp.raise_for_status()
        return resp.json()


async def _fetch_forecast(api_key: str, city: str) -> dict[str, Any]:
    """Fetch 5-day / 3-hour forecast for a city."""
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(
            _OWM_FORECAST_URL,
            params={"q": city, "appid": api_key, "units": "metric", "cnt": 8},
        )
        resp.raise_for_status()
        return resp.json()


def _extract_rain_probability(forecast_data: dict) -> int:
    """Extract max rain probability (pop) from the forecast entries."""
    entries = forecast_data.get("list", [])
    if not entries:
        return 0
    max_pop = max(entry.get("pop", 0) for entry in entries)
    return round(max_pop * 100)


def _extract_temp_range(forecast_data: dict) -> dict[str, float]:
    """Get min / max temperature from the forecast window."""
    entries = forecast_data.get("list", [])
    if not entries:
        return {"min": 0, "max": 0}
    temps = [entry["main"]["temp"] for entry in entries]
    return {"min": round(min(temps), 1), "max": round(max(temps), 1)}


# ---------------------------------------------------------------------------
# Public function consumed by the endpoint
# ---------------------------------------------------------------------------

_FALLBACK = {
    "summary": "27°C, light breeze",
    "rainProbabilityPercent": 64,
    "temperatureForecastC": {"min": 25, "max": 30},
    "humidityPercent": 68,
    "windKmph": 14,
    "location": "Unknown",
    "icon": "01d",
    "description": "clear sky",
    "feelsLikeC": 27,
    "pressureHpa": 1013,
    "visibilityKm": 10,
    "source": "fallback",
}


async def get_realtime_weather() -> dict[str, Any]:
    """
    Return real-time weather data.  Uses a 10-minute cache
    so the dashboard's 10-second polling doesn't hammer the API.
    """
    global _cache, _cache_ts

    if _is_cache_valid():
        return _cache

    settings = get_settings()
    api_key = settings.openweather_api_key
    city = settings.openweather_city

    if not api_key:
        logger.warning("OPENWEATHER_API_KEY not set — returning fallback weather")
        return _FALLBACK

    try:
        current, forecast = await _fetch_current(api_key, city), None
        try:
            forecast = await _fetch_forecast(api_key, city)
        except Exception:
            logger.warning("Forecast fetch failed; using current data only")

        main = current.get("main", {})
        wind = current.get("wind", {})
        weather_info = (current.get("weather") or [{}])[0]
        visibility_m = current.get("visibility", 10000)

        temp_c = round(main.get("temp", 0), 1)
        feels_like = round(main.get("feels_like", 0), 1)
        humidity = round(main.get("humidity", 0))
        pressure = main.get("pressure", 1013)
        wind_speed_ms = wind.get("speed", 0)
        wind_kmph = round(wind_speed_ms * 3.6, 1)
        description = weather_info.get("description", "clear sky")
        icon = weather_info.get("icon", "01d")

        # Build summary
        summary = f"{temp_c}°C, {description}"

        # Rain probability & temp range from forecast (if available)
        rain_prob = 0
        temp_range = {"min": temp_c, "max": temp_c}
        if forecast:
            rain_prob = _extract_rain_probability(forecast)
            temp_range = _extract_temp_range(forecast)

        result = {
            "summary": summary,
            "rainProbabilityPercent": rain_prob,
            "temperatureForecastC": temp_range,
            "humidityPercent": humidity,
            "windKmph": wind_kmph,
            "location": current.get("name", city),
            "icon": icon,
            "description": description,
            "feelsLikeC": feels_like,
            "pressureHpa": pressure,
            "visibilityKm": round(visibility_m / 1000, 1),
            "source": "openweathermap",
        }

        _cache = result
        _cache_ts = time.time()
        logger.info("Weather data refreshed from OpenWeatherMap for %s", city)
        return result

    except Exception:
        logger.exception("Failed to fetch weather from OpenWeatherMap")
        if _cache:
            return _cache  # return stale cache rather than crash
        return _FALLBACK
