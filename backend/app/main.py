
import os
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.services.ingestion import weather_ingestion_loop

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    ingestion_task = asyncio.create_task(weather_ingestion_loop())
    logger.info("STORMX automated weather ingestion started.")

    try:
        yield
    finally:
        ingestion_task.cancel()
        try:
            await ingestion_task
        except asyncio.CancelledError:
            pass
        logger.info("STORMX weather ingestion stopped.")


app = FastAPI(
    title="STORMX",
    description=(
        "Geospatial Weather Intelligence Platform "
        "API for meteorological data, GIS and weather analytics."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "STORMX_CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/", tags=["System"])
async def root():
    return {
        "platform": "STORMX",
        "description": "Geospatial Weather Intelligence Platform",
        "backend": "FastAPI",
        "version": "0.1.0",
        "status": "online",
    }
