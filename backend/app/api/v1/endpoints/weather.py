from fastapi import Depends
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.database import get_db
from app.services.persistence import save_weather_observation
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

@router.get("/weather/save")
async def save_current_weather(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    forecast_days: int = Query(7, ge=1, le=16),
    timezone: str = Query("auto", min_length=1, max_length=64),
    db: Session = Depends(get_db),
):
    try:
        weather_data = await fetch_weather(
            latitude=latitude,
            longitude=longitude,
            forecast_days=forecast_days,
            timezone=timezone,
        )

        observation = await run_in_threadpool(
            save_weather_observation,
            db,
            latitude,
            longitude,
            weather_data,
        )

        return {
            "status": "success",
            "message": "Weather observation saved to STORMX database.",
            "observation_id": observation.id,
            "location_id": observation.location_id,
            "observed_at": observation.observed_at,
            "provider": observation.provider,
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

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to save weather observation to the database.",
        )
