
from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health_check():
    return {
        "status": "operational",
        "service": "STORMX Backend",
        "version": "0.1.0",
        "message": "Weather intelligence backend is running."
    }
