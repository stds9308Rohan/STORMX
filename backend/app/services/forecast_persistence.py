
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import WeatherForecast


def save_weather_forecasts(
    db: Session,
    location_id: int,
    weather_data: dict,
) -> int:
    hourly = weather_data.get("hourly", {})
    times = hourly.get("time", [])

    if not times:
        return 0

    saved_count = 0

    try:
        for index, forecast_time in enumerate(times):
            forecast_for = datetime.fromisoformat(
                forecast_time.replace("Z", "+00:00")
            )

            if forecast_for.tzinfo is None:
                forecast_for = forecast_for.replace(tzinfo=timezone.utc)

            def get_value(key):
                values = hourly.get(key, [])
                return values[index] if index < len(values) else None

            values = {
                "temperature_c": get_value("temperature_2m"),
                "humidity_percent": get_value("relative_humidity_2m"),
                "precipitation_probability": get_value(
                    "precipitation_probability"
                ),
                "wind_speed_kmh": get_value("wind_speed_10m"),
                "weather_code": get_value("weather_code"),
                "provider": weather_data.get("source", "Open-Meteo"),
                "raw_data": {
                    key: get_value(key)
                    for key in (
                        "temperature_2m",
                        "relative_humidity_2m",
                        "precipitation_probability",
                        "precipitation",
                        "weather_code",
                        "cloud_cover",
                        "pressure_msl",
                        "wind_speed_10m",
                        "wind_direction_10m",
                        "wind_gusts_10m",
                    )
                },
            }

            forecast = db.execute(
                select(WeatherForecast)
                .where(
                    WeatherForecast.location_id == location_id,
                    WeatherForecast.forecast_for == forecast_for,
                )
                .order_by(
                    WeatherForecast.fetched_at.desc(),
                    WeatherForecast.id.desc(),
                )
                .limit(1)
            ).scalars().first()

            if forecast is None:
                forecast = WeatherForecast(
                    location_id=location_id,
                    forecast_for=forecast_for,
                    **values,
                )
                db.add(forecast)
            else:
                for key, value in values.items():
                    setattr(forecast, key, value)

            saved_count += 1

        db.commit()
        return saved_count

    except Exception:
        db.rollback()
        raise
