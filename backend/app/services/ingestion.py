
import asyncio
import logging

from sqlalchemy import text

from app.core.database import SessionLocal
from app.models import Location
from app.services.open_meteo import fetch_weather
from app.services.persistence import save_weather_observation
from app.services.forecast_persistence import save_weather_forecasts

logger = logging.getLogger(__name__)

INGESTION_INTERVAL_SECONDS = 300


def persist_weather_data(
    location_id: int,
    latitude: float,
    longitude: float,
    weather_data: dict,
):
    db = SessionLocal()

    try:
        observation = save_weather_observation(
            db,
            latitude,
            longitude,
            weather_data,
        )

        forecasts_saved = save_weather_forecasts(
            db,
            location_id,
            weather_data,
        )

        return {
            "observation_id": observation.id,
            "forecasts_saved": forecasts_saved,
        }
    finally:
        db.close()


async def run_weather_ingestion_once():
    if SessionLocal is None:
        logger.warning("Weather ingestion skipped: database not configured.")
        return {"status": "skipped", "saved": 0, "failed": 0}

    db = SessionLocal()

    try:
        locations = db.execute(
            text("""
                SELECT
                    id,
                    ST_Y(coordinates::geometry) AS latitude,
                    ST_X(coordinates::geometry) AS longitude
                FROM locations
            """)
        ).mappings().all()
    finally:
        db.close()

    saved = 0
    failed = 0
    forecasts_saved = 0

    for location in locations:
        latitude = float(location["latitude"])
        longitude = float(location["longitude"])
        location_id = location["id"]

        try:
            weather_data = await fetch_weather(
                latitude=latitude,
                longitude=longitude,
                forecast_days=7,
                timezone="auto",
            )

            result = await asyncio.to_thread(
                persist_weather_data,
                location_id,
                latitude,
                longitude,
                weather_data,
            )

            saved += 1
            forecasts_saved += result["forecasts_saved"]

            logger.info(
                "Ingested location %s: observation=%s forecasts=%s",
                location_id,
                result["observation_id"],
                result["forecasts_saved"],
            )

        except Exception:
            failed += 1
            logger.exception(
                "Weather ingestion failed for %s, %s",
                latitude,
                longitude,
            )

    logger.info(
        "Weather ingestion completed: locations=%s saved=%s forecasts=%s failed=%s",
        len(locations),
        saved,
        forecasts_saved,
        failed,
    )

    return {
        "status": "success",
        "locations_processed": len(locations),
        "saved": saved,
        "forecasts_saved": forecasts_saved,
        "failed": failed,
    }


async def weather_ingestion_loop():
    while True:
        try:
            await run_weather_ingestion_once()
        except Exception:
            logger.exception("Weather ingestion cycle failed.")

        await asyncio.sleep(INGESTION_INTERVAL_SECONDS)
