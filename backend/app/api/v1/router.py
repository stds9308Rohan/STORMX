
from fastapi import APIRouter

from app.api.v1.endpoints import health, weather, geospatial, observatory, assistant, satellites

api_router = APIRouter()

api_router.include_router(
    health.router,
    tags=["System"],
)

api_router.include_router(
    weather.router,
    tags=["Weather"],
)

api_router.include_router(
    geospatial.router,
    tags=["Geospatial"],
)

api_router.include_router(
    observatory.router,
    tags=["Observatory"],
)

api_router.include_router(
    assistant.router,
    tags=["AI Assistant"],
)

api_router.include_router(
    satellites.router,
    tags=["Satellite Tracking"],
)

