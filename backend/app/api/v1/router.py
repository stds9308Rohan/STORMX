
from fastapi import APIRouter

from app.api.v1.endpoints import health, weather, geospatial, observatory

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
