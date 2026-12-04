
import httpx
from app.services.normalizer import normalize_weather
from fastapi import APIRouter, HTTPException, Query

from app.services.open_meteo import fetch_weather

router = APIRouter()


@router.get("/weather")
async def get_weather(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    forecast_days: int = Query(7, ge=1, le=16),
    timezone: str = Query("auto", min_length=1, max_length=64),
):
    try:
        weather_data = await fetch_weather(
            latitude=latitude,
            longitude=longitude,
            forecast_days=forecast_days,
            timezone=timezone,
        )

        return {
            "status": "success",
            "platform": "STORMX",
            "data": weather_data,
        }

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Weather provider request timed out.",
        )

    except httpx.HTTPStatusError:
        raise HTTPException(
            status_code=502,
            detail="Weather provider returned an unsuccessful response.",
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to the weather provider.",
        )
@router.get("/weather/normalized")
async def get_normalized_weather(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    forecast_days: int = Query(7, ge=1, le=16),
    timezone: str = Query("auto", min_length=1, max_length=64),
):
    try:
        raw_data = await fetch_weather(
            latitude=latitude,
            longitude=longitude,
            forecast_days=forecast_days,
            timezone=timezone,
        )

        normalized_data = normalize_weather(raw_data)

        return {
            "status": "success",
            "platform": "STORMX",
            "data": normalized_data,
        }

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Weather provider request timed out.",
        )

    except httpx.HTTPStatusError:
        raise HTTPException(
            status_code=502,
            detail="Weather provider returned an unsuccessful response.",
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to the weather provider.",
        )