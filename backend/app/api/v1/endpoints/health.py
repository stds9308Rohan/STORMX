
from fastapi import APIRouter
from sqlalchemy import text

from app.core.database import engine

router = APIRouter()


@router.get("/health")
async def health_check():
    database_status = "not_configured" if engine is None else "connected"

    if engine is not None:
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        except Exception:
            database_status = "disconnected"

    # The weather API remains operational when optional persistence is not configured.
    overall_status = "degraded" if database_status == "disconnected" else "operational"

    return {
        "status": overall_status,
        "service": "STORMX Backend",
        "version": "0.1.0",
        "database": database_status,
        "message": "Weather intelligence backend is running."
    }
@router.get("/system/info")
async def system_info():
    health = await health_check()

    return {
        "platform": "STORMX",
        "platform_type": "Geospatial Weather Intelligence Platform",
        "backend": {
            "framework": "FastAPI",
            "version": "0.1.0",
            "status": health["status"]
        },
        "database": {
            "engine": "PostgreSQL",
            "status": health["database"]
        },
        "api": {
            "version": "v1",
            "status": "operational"
        }
    }