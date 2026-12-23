from datetime import datetime, timezone

from fastapi import Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.database import get_db
from app.services.persistence import save_weather_observation
import httpx
from app.services.normalizer import normalize_weather
from fastapi import APIRouter, HTTPException, Query

from app.services.open_meteo import fetch_weather


class GridCoordinate(BaseModel):
    latitude: float = Field(ge=-85, le=85)
    longitude: float = Field(ge=-180, le=180)


class WeatherGridRequest(BaseModel):
    points: list[GridCoordinate] = Field(min_length=1, max_length=100)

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

@router.post("/weather/grid")
async def get_weather_grid(request: WeatherGridRequest):
    """
    Return current modelled weather for up to 100 coordinates.

    The frontend submits coordinate batches; Open-Meteo remains the live
    upstream provider while STORMX owns the browser-facing API contract.
    """
    params = {
        "latitude": ",".join(str(point.latitude) for point in request.points),
        "longitude": ",".join(str(point.longitude) for point in request.points),
        "current": "temperature_2m,precipitation,wind_speed_10m",
        "timezone": "auto",
        "temperature_unit": "celsius",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm",
    }

    try:
        timeout = httpx.Timeout(20.0, connect=10.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params=params,
            )
            response.raise_for_status()
            payload = response.json()

        records = payload if isinstance(payload, list) else [payload]
        if len(records) != len(request.points):
            raise HTTPException(
                status_code=502,
                detail="Weather provider returned an incomplete grid.",
            )

        grid_points = []
        for requested_point, record in zip(request.points, records):
            current = record.get("current") or {}
            temperature = current.get("temperature_2m")
            precipitation = current.get("precipitation")
            wind = current.get("wind_speed_10m")

            if temperature is None or precipitation is None or wind is None:
                raise HTTPException(
                    status_code=502,
                    detail="Weather provider returned incomplete current conditions.",
                )

            grid_points.append(
                {
                    "latitude": record.get("latitude", requested_point.latitude),
                    "longitude": record.get("longitude", requested_point.longitude),
                    "temperature": temperature,
                    "precipitation": precipitation,
                    "wind": wind,
                }
            )

        return {
            "status": "success",
            "platform": "STORMX",
            "data": {
                "source": "Open-Meteo",
                "fetched_at": datetime.now(timezone.utc).isoformat(),
                "points": grid_points,
            },
        }

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Weather grid request timed out.",
        )
    except httpx.HTTPStatusError:
        raise HTTPException(
            status_code=502,
            detail="Weather provider returned an unsuccessful grid response.",
        )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to the weather provider.",
        )


from app.models import Location, WeatherObservation


@router.get("/weather/history")
def get_weather_history(
    latitude: float = Query(..., ge=-85, le=85),
    longitude: float = Query(..., ge=-180, le=180),
    start: datetime = Query(...),
    end: datetime = Query(...),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """Retrieve previously stored weather observations for a location."""

    if start.tzinfo is None or end.tzinfo is None:
        raise HTTPException(
            status_code=400,
            detail="Start and end must include timezone information.",
        )

    if start > end:
        raise HTTPException(
            status_code=400,
            detail="Start time must be before end time.",
        )

    location_name = f"{latitude:.4f}, {longitude:.4f}"

    location = (
        db.query(Location)
        .filter(Location.name == location_name)
        .first()
    )

    if location is None:
        return {
            "status": "success",
            "platform": "STORMX",
            "count": 0,
            "data": [],
        }

    observations = (
        db.query(WeatherObservation)
        .filter(
            WeatherObservation.location_id == location.id,
            WeatherObservation.observed_at >= start,
            WeatherObservation.observed_at <= end,
        )
        .order_by(WeatherObservation.observed_at.desc())
        .limit(limit)
        .all()
    )

    return {
        "status": "success",
        "platform": "STORMX",
        "location": {
            "id": location.id,
            "name": location.name,
            "timezone": location.timezone,
        },
        "count": len(observations),
        "data": [
            {
                "id": item.id,
                "observed_at": item.observed_at.isoformat(),
                "temperature_c": item.temperature_c,
                "feels_like_c": item.feels_like_c,
                "humidity_percent": item.humidity_percent,
                "pressure_hpa": item.pressure_hpa,
                "wind_speed_kmh": item.wind_speed_kmh,
                "wind_direction_degrees": item.wind_direction_degrees,
                "precipitation_mm": item.precipitation_mm,
                "weather_code": item.weather_code,
                "provider": item.provider,
            }
            for item in observations
        ],
    }
