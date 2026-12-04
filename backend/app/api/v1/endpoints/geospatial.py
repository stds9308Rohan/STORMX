
from fastapi import APIRouter, Query

from app.services.geospatial import (
    calculate_distance,
    calculate_bounding_box,
)

router = APIRouter()


@router.get("/geospatial/distance")
async def get_geospatial_distance(
    latitude_1: float = Query(..., ge=-90, le=90),
    longitude_1: float = Query(..., ge=-180, le=180),
    latitude_2: float = Query(..., ge=-90, le=90),
    longitude_2: float = Query(..., ge=-180, le=180),
):
    result = calculate_distance(
        latitude_1,
        longitude_1,
        latitude_2,
        longitude_2,
    )

    return {
        "status": "success",
        "platform": "STORMX",
        "operation": "geodesic_distance",
        "coordinates": {
            "origin": {
                "latitude": latitude_1,
                "longitude": longitude_1,
            },
            "destination": {
                "latitude": latitude_2,
                "longitude": longitude_2,
            },
        },
        "result": result,
    }


@router.get("/geospatial/bounding-box")
async def get_geospatial_bounding_box(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(50, gt=0, le=20000),
):
    result = calculate_bounding_box(
        latitude,
        longitude,
        radius_km,
    )

    return {
        "status": "success",
        "platform": "STORMX",
        "operation": "geographic_bounding_box",
        "center": {
            "latitude": latitude,
            "longitude": longitude,
        },
        "result": result,
    }
