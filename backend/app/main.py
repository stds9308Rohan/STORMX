
from fastapi import FastAPI
from app.api.v1.router import api_router

app = FastAPI(
    title="STORMX",
    description=(
        "Geospatial Weather Intelligence Platform "
        "API for meteorological data, GIS and weather analytics."
    ),
    version="0.1.0"
)

app.include_router(
    api_router,
    prefix="/api/v1"
)


@app.get("/", tags=["System"])
async def root():
    return {
        "platform": "STORMX",
        "description": "Geospatial Weather Intelligence Platform",
        "backend": "FastAPI",
        "version": "0.1.0",
        "status": "online"
    }
