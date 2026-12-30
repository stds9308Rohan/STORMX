from __future__ import annotations

import httpx
from fastapi import APIRouter, HTTPException

from app.services.satellites import get_station_satellite_positions

router = APIRouter()


@router.get("/satellites/positions")
async def satellite_positions():
    """Return current propagated positions for CelesTrak's space-station group."""
    try:
        result = await get_station_satellite_positions()
        return {
            "status": "success",
            "platform": "STORMX",
            "data_mode": "LIVE_TLE_PROPAGATION",
            "data": result,
        }
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="CelesTrak satellite feed timed out.")
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"CelesTrak returned HTTP {exc.response.status_code}.")
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Unable to connect to the CelesTrak satellite feed.")
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
