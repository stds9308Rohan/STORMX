
from datetime import datetime, timezone

from geoalchemy2 import Geography
from geoalchemy2.shape import from_shape
from shapely.geometry import Point
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Location, WeatherObservation


def save_weather_observation(
    db: Session,
    latitude: float,
    longitude: float,
    weather_data: dict,
) -> WeatherObservation:
    current = weather_data.get("current", {})
    timezone_name = weather_data.get("timezone", {}).get("name")

    observed_at_value = current.get("time")

    if observed_at_value:
        observed_at = datetime.fromisoformat(
            observed_at_value.replace("Z", "+00:00")
        )
        if observed_at.tzinfo is None:
            observed_at = observed_at.replace(tzinfo=timezone.utc)
    else:
        observed_at = datetime.now(timezone.utc)

    point = from_shape(
        Point(longitude, latitude),
        srid=4326,
    )

    location = db.execute(
        select(Location).where(
            Location.name == f"{latitude:.4f}, {longitude:.4f}"
        )
    ).scalar_one_or_none()

    if location is None:
        location = Location(
            name=f"{latitude:.4f}, {longitude:.4f}",
            timezone=timezone_name,
            coordinates=point,
        )
        db.add(location)
        db.flush()

    observation = db.execute(
        select(WeatherObservation).where(
            WeatherObservation.location_id == location.id,
            WeatherObservation.observed_at == observed_at,
        )
    ).scalar_one_or_none()

    values = {
        "temperature_c": current.get("temperature_2m"),
        "feels_like_c": current.get("apparent_temperature"),
        "humidity_percent": current.get("relative_humidity_2m"),
        "pressure_hpa": current.get("pressure_msl"),
        "wind_speed_kmh": current.get("wind_speed_10m"),
        "wind_direction_degrees": current.get("wind_direction_10m"),
        "precipitation_mm": current.get("precipitation"),
        "weather_code": current.get("weather_code"),
        "provider": weather_data.get("source", "Open-Meteo"),
        "raw_data": weather_data,
    }

    if observation is None:
        observation = WeatherObservation(
            location_id=location.id,
            observed_at=observed_at,
            **values,
        )
        db.add(observation)
    else:
        for key, value in values.items():
            setattr(observation, key, value)

    try:
        db.commit()
        db.refresh(observation)
        return observation
    except Exception:
        db.rollback()
        raise
