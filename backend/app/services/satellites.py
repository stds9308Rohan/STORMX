from __future__ import annotations

import math
from datetime import datetime, timezone

import httpx
from sgp4.api import Satrec, jday

CELESTRAK_STATIONS_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle"
_CACHE: dict = {"expires_at": 0.0, "lines": [], "fetched_at": None}


def _gmst_from_julian_date(julian_date: float) -> float:
    """Return Greenwich mean sidereal time in radians (Vallado convention)."""
    centuries = (julian_date - 2451545.0) / 36525.0
    seconds = (
        67310.54841
        + (876600.0 * 3600.0 + 8640184.812866) * centuries
        + 0.093104 * centuries**2
        - 6.2e-6 * centuries**3
    )
    return math.radians((seconds % 86400.0) / 240.0)


def _teme_to_geodetic(position_km: tuple[float, float, float], gmst: float) -> tuple[float, float, float]:
    """Convert TEME position to approximate WGS-84 geodetic coordinates."""
    x, y, z = position_km
    cos_g, sin_g = math.cos(gmst), math.sin(gmst)
    x_ecef = x * cos_g + y * sin_g
    y_ecef = -x * sin_g + y * cos_g

    a = 6378.137
    eccentricity_sq = 6.69437999014e-3
    longitude = math.atan2(y_ecef, x_ecef)
    horizontal = math.hypot(x_ecef, y_ecef)
    latitude = math.atan2(z, horizontal * (1 - eccentricity_sq))

    for _ in range(7):
        sin_lat = math.sin(latitude)
        prime_vertical = a / math.sqrt(1 - eccentricity_sq * sin_lat * sin_lat)
        altitude = horizontal / max(1e-12, math.cos(latitude)) - prime_vertical
        latitude = math.atan2(z, horizontal * (1 - eccentricity_sq * prime_vertical / (prime_vertical + altitude)))

    sin_lat = math.sin(latitude)
    prime_vertical = a / math.sqrt(1 - eccentricity_sq * sin_lat * sin_lat)
    altitude = horizontal / max(1e-12, math.cos(latitude)) - prime_vertical
    return math.degrees(latitude), ((math.degrees(longitude) + 180) % 360) - 180, altitude


async def get_station_satellite_positions() -> dict:
    """Fetch and propagate current TLEs for the CelesTrak space-station group."""
    now = datetime.now(timezone.utc)
    epoch = now.timestamp()
    cache_hit = bool(_CACHE["lines"]) and epoch < _CACHE["expires_at"]
    if cache_hit:
        lines = _CACHE["lines"]
        fetched_at = _CACHE["fetched_at"]
    else:
        timeout = httpx.Timeout(18.0, connect=8.0)
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            response = await client.get(CELESTRAK_STATIONS_URL, headers={"User-Agent": "STORMX/1.0 satellite-observatory"})
            response.raise_for_status()
            lines = [line.strip() for line in response.text.splitlines() if line.strip()]
        fetched_at = now.isoformat()
        _CACHE.update({"expires_at": epoch + 300, "lines": lines, "fetched_at": fetched_at})

    satellites = []
    jd, fraction = jday(now.year, now.month, now.day, now.hour, now.minute, now.second + now.microsecond / 1_000_000)
    gmst = _gmst_from_julian_date(jd + fraction)
    for index in range(0, len(lines) - 2, 3):
        name, line1, line2 = lines[index:index + 3]
        if not line1.startswith("1 ") or not line2.startswith("2 "):
            continue
        try:
            satellite = Satrec.twoline2rv(line1, line2)
            error_code, position, velocity = satellite.sgp4(jd, fraction)
            if error_code != 0:
                continue
            latitude, longitude, altitude = _teme_to_geodetic(position, gmst)
            speed = math.sqrt(sum(component * component for component in velocity))
            satellites.append({
                "id": line1[2:7].strip(),
                "name": name[:64],
                "latitude": round(latitude, 5),
                "longitude": round(longitude, 5),
                "altitude_km": round(altitude, 2),
                "velocity_km_s": round(speed, 3),
                "orbit_model": "SGP4",
                "tle_epoch": f"{line1[18:20]}-{line1[20:32]}",
            })
        except (ValueError, OverflowError):
            continue

    if not satellites:
        raise ValueError("CelesTrak returned no valid station TLE records.")

    return {
        "source": "CelesTrak GP / SGP4",
        "fetched_at": fetched_at,
        "positions_at": now.isoformat(),
        "satellites": satellites,
        "cache": "hit" if cache_hit else "miss",
    }
