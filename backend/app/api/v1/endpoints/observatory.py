from __future__ import annotations

import math
from datetime import date, datetime, timezone

import httpx
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.services.geospatial import (
    EARTH_RADIUS_KM,
    calculate_bounding_box,
    calculate_distance,
)

router = APIRouter()

OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"
OPEN_METEO_AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

OBSERVATORY_STATIONS = [
    {"id": "BOM", "name": "Mumbai Observatory", "country": "India", "region": "South Asia", "climate": "Tropical Monsoon", "lat": 19.076, "lon": 72.8777},
    {"id": "DEL", "name": "New Delhi Station", "country": "India", "region": "South Asia", "climate": "Humid Subtropical", "lat": 28.6139, "lon": 77.209},
    {"id": "BLR", "name": "Bengaluru Central", "country": "India", "region": "South Asia", "climate": "Tropical Savanna", "lat": 12.9716, "lon": 77.5946},
    {"id": "MAA", "name": "Chennai Coastal", "country": "India", "region": "South Asia", "climate": "Tropical Wet-Dry", "lat": 13.0827, "lon": 80.2707},
    {"id": "CCU", "name": "Kolkata Bay Station", "country": "India", "region": "South Asia", "climate": "Tropical Monsoon", "lat": 22.5726, "lon": 88.3639},
    {"id": "DXB", "name": "Dubai Arid Lab", "country": "UAE", "region": "Middle East", "climate": "Hot Desert", "lat": 25.2048, "lon": 55.2708},
    {"id": "SIN", "name": "Singapore Equatorial", "country": "Singapore", "region": "Southeast Asia", "climate": "Tropical Rainforest", "lat": 1.3521, "lon": 103.8198},
    {"id": "TYO", "name": "Tokyo Bay Met", "country": "Japan", "region": "East Asia", "climate": "Humid Subtropical", "lat": 35.6762, "lon": 139.6503},
    {"id": "BJS", "name": "Beijing Atmospheric", "country": "China", "region": "East Asia", "climate": "Monsoon Continental", "lat": 39.9042, "lon": 116.4074},
    {"id": "LHR", "name": "London Greenwich", "country": "United Kingdom", "region": "Europe", "climate": "Temperate Oceanic", "lat": 51.5072, "lon": -0.1276},
    {"id": "RKV", "name": "Reykjavik Subpolar", "country": "Iceland", "region": "North Atlantic", "climate": "Subpolar Oceanic", "lat": 64.1466, "lon": -21.9426},
    {"id": "BER", "name": "Berlin Central", "country": "Germany", "region": "Europe", "climate": "Temperate Oceanic", "lat": 52.52, "lon": 13.405},
    {"id": "CAI", "name": "Cairo Nile Station", "country": "Egypt", "region": "North Africa", "climate": "Hot Desert", "lat": 30.0444, "lon": 31.2357},
    {"id": "NBO", "name": "Nairobi Highland", "country": "Kenya", "region": "East Africa", "climate": "Subtropical Highland", "lat": -1.2921, "lon": 36.8219},
    {"id": "CPT", "name": "Cape Town Maritime", "country": "South Africa", "region": "Southern Africa", "climate": "Mediterranean", "lat": -33.9249, "lon": 18.4241},
    {"id": "NYC", "name": "New York Coastal", "country": "USA", "region": "North America", "climate": "Humid Subtropical", "lat": 40.7128, "lon": -74.006},
    {"id": "MIA", "name": "Miami Hurricane Lab", "country": "USA", "region": "North America", "climate": "Tropical Monsoon", "lat": 25.7617, "lon": -80.1918},
    {"id": "ORD", "name": "Chicago Great Lakes", "country": "USA", "region": "North America", "climate": "Humid Continental", "lat": 41.8781, "lon": -87.6298},
    {"id": "SFO", "name": "San Francisco Bay", "country": "USA", "region": "North America", "climate": "Warm Mediterranean", "lat": 37.7749, "lon": -122.4194},
    {"id": "MEX", "name": "Mexico City Plateau", "country": "Mexico", "region": "Central America", "climate": "Subtropical Highland", "lat": 19.4326, "lon": -99.1332},
    {"id": "MAO", "name": "Manaus Amazon Flux", "country": "Brazil", "region": "South America", "climate": "Tropical Rainforest", "lat": -3.119, "lon": -60.0217},
    {"id": "GRU", "name": "São Paulo South", "country": "Brazil", "region": "South America", "climate": "Humid Subtropical", "lat": -23.5505, "lon": -46.6333},
    {"id": "SYD", "name": "Sydney Harbour Met", "country": "Australia", "region": "Oceania", "climate": "Humid Subtropical", "lat": -33.8688, "lon": 151.2093},
    {"id": "AKL", "name": "Auckland Tasman", "country": "New Zealand", "region": "Oceania", "climate": "Temperate Oceanic", "lat": -36.8509, "lon": 174.7645},
]


class ObservatoryCoordinate(BaseModel):
    latitude: float = Field(ge=-85, le=85)
    longitude: float = Field(ge=-180, le=180)


class ObservatoryGridRequest(BaseModel):
    points: list[ObservatoryCoordinate] = Field(min_length=1, max_length=100)
    include_air_quality: bool = False


class CycloneSimulationRequest(BaseModel):
    name: str = Field(default="SIM-TC01", min_length=1, max_length=60)
    latitude: float = Field(default=17.5, ge=-60, le=60)
    longitude: float = Field(default=86.0, ge=-180, le=180)
    central_pressure_hpa: float = Field(default=935, ge=860, le=1012)
    ambient_pressure_hpa: float = Field(default=1012, ge=990, le=1035)
    max_wind_kt: float = Field(default=125, ge=25, le=200)
    rmw_km: float = Field(default=32, ge=8, le=120)
    forward_speed_kmh: float = Field(default=18, ge=0, le=75)
    heading_degrees: float = Field(default=315, ge=0, le=360)
    sst_c: float = Field(default=30.0, ge=18, le=34)
    wind_shear_kt: float = Field(default=10, ge=0, le=55)
    humidity_percent: float = Field(default=82, ge=20, le=100)


def _safe_mean(values: list[float | int | None]) -> float | None:
    clean = [float(v) for v in values if v is not None and math.isfinite(float(v))]
    return round(sum(clean) / len(clean), 2) if clean else None


def _interpolate_great_circle(
    lat1: float, lon1: float, lat2: float, lon2: float, samples: int
) -> list[tuple[float, float]]:
    phi1, lam1 = math.radians(lat1), math.radians(lon1)
    phi2, lam2 = math.radians(lat2), math.radians(lon2)

    d_phi = phi2 - phi1
    d_lam = lam2 - lam1
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    delta = 2 * math.atan2(math.sqrt(min(1.0, max(0.0, a))), math.sqrt(max(0.0, 1.0 - a)))

    if delta < 1e-9 or samples <= 1:
        return [(lat1, lon1)]

    points: list[tuple[float, float]] = []
    sin_delta = math.sin(delta)
    for i in range(samples):
        f = i / (samples - 1)
        aa = math.sin((1 - f) * delta) / sin_delta
        bb = math.sin(f * delta) / sin_delta
        x = aa * math.cos(phi1) * math.cos(lam1) + bb * math.cos(phi2) * math.cos(lam2)
        y = aa * math.cos(phi1) * math.sin(lam1) + bb * math.cos(phi2) * math.sin(lam2)
        z = aa * math.sin(phi1) + bb * math.sin(phi2)
        lat = math.degrees(math.atan2(z, math.sqrt(x * x + y * y)))
        lon = math.degrees(math.atan2(y, x))
        points.append((round(lat, 5), round(lon, 5)))
    return points


@router.get("/observatory/stations")
async def get_observatory_stations():
    """Return the global STORMX benchmark observatory station network."""
    return {
        "status": "success",
        "platform": "STORMX",
        "count": len(OBSERVATORY_STATIONS),
        "stations": OBSERVATORY_STATIONS,
    }


@router.post("/weather/observatory-grid")
async def get_observatory_grid(request: ObservatoryGridRequest):
    """
    Return multi-variable atmospheric and topographic grid observations
    for up to 100 coordinates to drive all Geographical Observatory heatmaps.
    """
    lats = ",".join(str(p.latitude) for p in request.points)
    lons = ",".join(str(p.longitude) for p in request.points)

    weather_params = {
        "latitude": lats,
        "longitude": lons,
        "current": (
            "temperature_2m,apparent_temperature,relative_humidity_2m,"
            "precipitation,cloud_cover,pressure_msl,surface_pressure,"
            "wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code"
        ),
        "hourly": "uv_index,shortwave_radiation",
        "forecast_days": 1,
        "timezone": "UTC",
        "temperature_unit": "celsius",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm",
    }

    try:
        timeout = httpx.Timeout(25.0, connect=10.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            weather_resp = await client.get(OPEN_METEO_FORECAST_URL, params=weather_params)
            weather_resp.raise_for_status()
            weather_payload = weather_resp.json()

            aq_records: list[dict] = []
            if request.include_air_quality:
                try:
                    aq_resp = await client.get(
                        OPEN_METEO_AIR_QUALITY_URL,
                        params={
                            "latitude": lats,
                            "longitude": lons,
                            "current": "us_aqi,pm2_5,pm10",
                            "timezone": "UTC",
                        },
                    )
                    if aq_resp.status_code == 200:
                        aq_raw = aq_resp.json()
                        aq_records = aq_raw if isinstance(aq_raw, list) else [aq_raw]
                except httpx.RequestError:
                    aq_records = []

        records = weather_payload if isinstance(weather_payload, list) else [weather_payload]
        if len(records) != len(request.points):
            raise HTTPException(
                status_code=502,
                detail="Weather provider returned an incomplete observatory grid.",
            )

        now_utc_hour = datetime.now(timezone.utc).hour
        grid_points = []
        for idx, (requested, rec) in enumerate(zip(request.points, records)):
            cur = rec.get("current") or {}
            hourly = rec.get("hourly") or {}
            uv_list = hourly.get("uv_index") or []
            rad_list = hourly.get("shortwave_radiation") or []
            uv_val = uv_list[now_utc_hour] if now_utc_hour < len(uv_list) else (uv_list[0] if uv_list else None)
            rad_val = rad_list[now_utc_hour] if now_utc_hour < len(rad_list) else (rad_list[0] if rad_list else None)

            aq_cur = (aq_records[idx].get("current") or {}) if idx < len(aq_records) else {}

            grid_points.append(
                {
                    "latitude": rec.get("latitude", requested.latitude),
                    "longitude": rec.get("longitude", requested.longitude),
                    "elevation": rec.get("elevation", 0),
                    "temperature": cur.get("temperature_2m"),
                    "apparent_temperature": cur.get("apparent_temperature"),
                    "humidity": cur.get("relative_humidity_2m"),
                    "precipitation": cur.get("precipitation"),
                    "cloud_cover": cur.get("cloud_cover"),
                    "pressure_msl": cur.get("pressure_msl"),
                    "surface_pressure": cur.get("surface_pressure"),
                    "wind_speed": cur.get("wind_speed_10m"),
                    "wind_direction": cur.get("wind_direction_10m"),
                    "wind_gusts": cur.get("wind_gusts_10m"),
                    "weather_code": cur.get("weather_code"),
                    "uv_index": uv_val,
                    "solar_radiation": rad_val,
                    "aqi": aq_cur.get("us_aqi"),
                    "pm25": aq_cur.get("pm2_5"),
                    "pm10": aq_cur.get("pm10"),
                }
            )

        return {
            "status": "success",
            "platform": "STORMX",
            "data": {
                "source": "Open-Meteo",
                "fetched_at": datetime.now(timezone.utc).isoformat(),
                "count": len(grid_points),
                "points": grid_points,
            },
        }
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Observatory grid request timed out.")
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Weather provider returned an error for observatory grid.")
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Unable to connect to weather provider.")


@router.get("/weather/archive")
async def get_weather_archive(
    latitude: float = Query(..., ge=-85, le=85),
    longitude: float = Query(..., ge=-180, le=180),
    start_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    timezone_name: str = Query("auto", alias="timezone", min_length=1, max_length=64),
):
    """
    Proxy Open-Meteo Historical Archive (reanalysis) daily series and compute summary metrics.
    Works even when PostgreSQL is not configured.
    """
    try:
        start_d = date.fromisoformat(start_date)
        end_d = date.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD.")

    if start_d > end_d:
        raise HTTPException(status_code=400, detail="start_date must be on or before end_date.")

    if (end_d - start_d).days > 370:
        raise HTTPException(status_code=400, detail="Archive window cannot exceed 370 days.")

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "start_date": start_date,
        "end_date": end_date,
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,"
            "precipitation_sum,rain_sum,wind_speed_10m_max,wind_gusts_10m_max,"
            "wind_direction_10m_dominant,shortwave_radiation_sum,"
            "relative_humidity_2m_mean,surface_pressure_mean"
        ),
        "timezone": timezone_name,
        "temperature_unit": "celsius",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm",
    }

    try:
        timeout = httpx.Timeout(25.0, connect=10.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(OPEN_METEO_ARCHIVE_URL, params=params)
            response.raise_for_status()
            payload = response.json()

        daily = payload.get("daily") or {}
        dates = daily.get("time") or []

        def col(name: str, idx: int):
            arr = daily.get(name) or []
            return arr[idx] if idx < len(arr) else None

        records = []
        for i, d in enumerate(dates):
            records.append(
                {
                    "date": d,
                    "weather_code": col("weather_code", i),
                    "temp_max": col("temperature_2m_max", i),
                    "temp_min": col("temperature_2m_min", i),
                    "temp_mean": col("temperature_2m_mean", i),
                    "precipitation": col("precipitation_sum", i),
                    "rain": col("rain_sum", i),
                    "wind_max": col("wind_speed_10m_max", i),
                    "wind_gust_max": col("wind_gusts_10m_max", i),
                    "wind_direction": col("wind_direction_10m_dominant", i),
                    "solar_radiation": col("shortwave_radiation_sum", i),
                    "humidity_mean": col("relative_humidity_2m_mean", i),
                    "pressure_mean": col("surface_pressure_mean", i),
                }
            )

        temps_max = [r["temp_max"] for r in records if r["temp_max"] is not None]
        temps_min = [r["temp_min"] for r in records if r["temp_min"] is not None]
        precips = [r["precipitation"] for r in records if r["precipitation"] is not None]
        winds = [r["wind_max"] for r in records if r["wind_max"] is not None]
        gusts = [r["wind_gust_max"] for r in records if r["wind_gust_max"] is not None]

        warmest = max((r for r in records if r["temp_max"] is not None), key=lambda r: r["temp_max"], default=None)
        coldest = min((r for r in records if r["temp_min"] is not None), key=lambda r: r["temp_min"], default=None)
        wettest = max((r for r in records if r["precipitation"] is not None), key=lambda r: r["precipitation"], default=None)
        windiest = max((r for r in records if r["wind_max"] is not None), key=lambda r: r["wind_max"], default=None)

        return {
            "status": "success",
            "platform": "STORMX",
            "source": "Open-Meteo Historical Reanalysis",
            "coordinates": {
                "latitude": payload.get("latitude", latitude),
                "longitude": payload.get("longitude", longitude),
                "elevation": payload.get("elevation"),
            },
            "timezone": payload.get("timezone", timezone_name),
            "period": {"start_date": start_date, "end_date": end_date, "days": len(records)},
            "summary": {
                "mean_temperature_c": _safe_mean([r["temp_mean"] for r in records]),
                "max_temperature_c": round(max(temps_max), 2) if temps_max else None,
                "min_temperature_c": round(min(temps_min), 2) if temps_min else None,
                "total_precipitation_mm": round(sum(precips), 2) if precips else 0.0,
                "rainy_days": sum(1 for p in precips if p >= 1.0),
                "mean_wind_max_kmh": _safe_mean(winds),
                "peak_gust_kmh": round(max(gusts), 2) if gusts else None,
                "mean_humidity_percent": _safe_mean([r["humidity_mean"] for r in records]),
                "mean_pressure_hpa": _safe_mean([r["pressure_mean"] for r in records]),
                "mean_solar_radiation_mj": _safe_mean([r["solar_radiation"] for r in records]),
                "warmest_day": {"date": warmest["date"], "value": warmest["temp_max"]} if warmest else None,
                "coldest_day": {"date": coldest["date"], "value": coldest["temp_min"]} if coldest else None,
                "wettest_day": {"date": wettest["date"], "value": wettest["precipitation"]} if wettest else None,
                "windiest_day": {"date": windiest["date"], "value": windiest["wind_max"]} if windiest else None,
            },
            "records": records,
        }
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Historical archive request timed out.")
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Archive provider returned an error response.")
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Unable to connect to historical archive provider.")


@router.get("/geospatial/elevation-profile")
async def get_elevation_profile(
    latitude_1: float = Query(..., ge=-90, le=90),
    longitude_1: float = Query(..., ge=-180, le=180),
    latitude_2: float = Query(..., ge=-90, le=90),
    longitude_2: float = Query(..., ge=-180, le=180),
    samples: int = Query(20, ge=5, le=40),
):
    """Sample elevation along a great-circle transect between two coordinates."""
    pts = _interpolate_great_circle(latitude_1, longitude_1, latitude_2, longitude_2, samples)
    total_info = calculate_distance(latitude_1, longitude_1, latitude_2, longitude_2)
    total_km = total_info["distance_km"]

    try:
        timeout = httpx.Timeout(20.0, connect=10.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(
                OPEN_METEO_ELEVATION_URL,
                params={
                    "latitude": ",".join(str(p[0]) for p in pts),
                    "longitude": ",".join(str(p[1]) for p in pts),
                },
            )
            resp.raise_for_status()
            elevations = resp.json().get("elevation") or []
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Elevation profile request timed out.")
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Elevation provider returned an error.")
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Unable to connect to elevation provider.")

    profile = []
    ascent = 0.0
    descent = 0.0
    max_slope = 0.0
    for i, ((lat, lon), elev) in enumerate(zip(pts, elevations)):
        dist_km = round((total_km * i) / max(1, len(pts) - 1), 3)
        ev = round(float(elev), 1)
        if i > 0:
            prev_ev = profile[-1]["elevation_m"]
            delta_e = ev - prev_ev
            if delta_e > 0:
                ascent += delta_e
            else:
                descent += abs(delta_e)
            step_m = max(1.0, (dist_km - profile[-1]["distance_km"]) * 1000.0)
            slope = abs(delta_e) / step_m * 100.0
            if slope > max_slope:
                max_slope = slope
        profile.append(
            {
                "index": i,
                "latitude": lat,
                "longitude": lon,
                "distance_km": dist_km,
                "elevation_m": ev,
            }
        )

    ev_values = [p["elevation_m"] for p in profile]
    return {
        "status": "success",
        "platform": "STORMX",
        "operation": "elevation_profile",
        "distance": total_info,
        "stats": {
            "min_elevation_m": min(ev_values) if ev_values else 0,
            "max_elevation_m": max(ev_values) if ev_values else 0,
            "mean_elevation_m": round(sum(ev_values) / len(ev_values), 1) if ev_values else 0,
            "total_ascent_m": round(ascent, 1),
            "total_descent_m": round(descent, 1),
            "max_slope_percent": round(max_slope, 2),
        },
        "profile": profile,
    }


@router.get("/geospatial/area-summary")
async def get_area_summary(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(100, gt=0, le=15000),
):
    """Compute spherical-cap area, perimeter, bounding box, and cardinal points."""
    bbox = calculate_bounding_box(latitude, longitude, radius_km)
    central_angle = min(math.pi, radius_km / EARTH_RADIUS_KM)
    area_km2 = 2 * math.pi * (EARTH_RADIUS_KM ** 2) * (1 - math.cos(central_angle))
    circumference_km = 2 * math.pi * EARTH_RADIUS_KM * math.sin(central_angle)

    return {
        "status": "success",
        "platform": "STORMX",
        "operation": "area_summary",
        "center": {"latitude": latitude, "longitude": longitude},
        "radius_km": radius_km,
        "area_km2": round(area_km2, 2),
        "circumference_km": round(circumference_km, 2),
        "bounding_box": bbox,
        "cardinal_extents": {
            "north": {"latitude": bbox["max_latitude"], "longitude": longitude},
            "south": {"latitude": bbox["min_latitude"], "longitude": longitude},
            "east": {"latitude": latitude, "longitude": bbox["max_longitude"]},
            "west": {"latitude": latitude, "longitude": bbox["min_longitude"]},
        },
    }


def _classify_cyclone(wind_kt: float) -> tuple[str, int]:
    if wind_kt < 34:
        return "Tropical Depression", 0
    if wind_kt < 64:
        return "Tropical Storm", 0
    if wind_kt < 83:
        return "Category 1 Hurricane / Cyclone", 1
    if wind_kt < 96:
        return "Category 2 Hurricane / Cyclone", 2
    if wind_kt < 113:
        return "Category 3 Major Cyclone", 3
    if wind_kt < 137:
        return "Category 4 Super Cyclone", 4
    return "Category 5 Extreme Cyclone", 5


@router.post("/simulation/cyclone")
async def simulate_cyclone(req: CycloneSimulationRequest):
    """
    Run an analytical Holland-profile cyclone simulation.
    Output is explicitly marked as MODELLED / SIMULATION data.
    """
    delta_p = max(1.0, req.ambient_pressure_hpa - req.central_pressure_hpa)
    v_ms = req.max_wind_kt * 0.514444
    rho_air = 1.15
    holland_b = round(min(2.5, max(0.8, (rho_air * math.e * v_ms * v_ms) / (delta_p * 100.0))), 3)

    category_label, scale_num = _classify_cyclone(req.max_wind_kt)
    storm_surge_m = round(
        max(0.2, 0.011 * delta_p * 1.1 + 0.00018 * (req.max_wind_kt ** 2) * (req.rmw_km / 35.0) ** 0.25),
        2,
    )
    peak_rain_mm_hr = round(
        max(5.0, (req.humidity_percent / 100.0) * (18 + 0.72 * req.max_wind_kt) * max(0.7, (req.sst_c - 22) / 7)),
        1,
    )
    pdi_index = round((v_ms ** 3) / 1000.0, 1)
    ri_score = round(
        min(
            100.0,
            max(
                0.0,
                (req.sst_c - 25.5) * 14.0
                + (req.humidity_percent - 55.0) * 0.9
                - req.wind_shear_kt * 1.8
                + (12.0 if abs(req.latitude) >= 8 and abs(req.latitude) <= 26 else 0.0),
            ),
        ),
        1,
    )

    radial_profile = []
    for r in [0, 5, 10, 15, 20, 25, 32, 40, 50, 65, 80, 100, 130, 160, 200, 250, 300, 350]:
        if r == 0:
            p_r = req.central_pressure_hpa
            w_kt = 8.0
        else:
            ratio = (req.rmw_km / r) ** holland_b
            exp_term = math.exp(-ratio)
            p_r = req.central_pressure_hpa + delta_p * exp_term
            grad = math.sqrt(max(0.0, (req.rmw_km / r) ** holland_b * holland_b * (delta_p * 100.0) * exp_term / rho_air))
            w_kt = min(req.max_wind_kt * 1.05, grad / 0.514444)
        radial_profile.append(
            {
                "radius_km": r,
                "wind_kt": round(w_kt, 1),
                "pressure_hpa": round(p_r, 1),
            }
        )

    track = []
    cur_lat = req.latitude
    cur_lon = req.longitude
    cur_wind = req.max_wind_kt
    cur_p = req.central_pressure_hpa
    heading = req.heading_degrees
    for hour in range(0, 73, 6):
        if hour > 0:
            step_km = req.forward_speed_kmh * 6.0
            rad_h = math.radians(heading)
            cur_lat += (step_km * math.cos(rad_h)) / 111.32
            cos_lat = max(0.2, math.cos(math.radians(cur_lat)))
            cur_lon += (step_km * math.sin(rad_h)) / (111.32 * cos_lat)
            heading += 2.2 if cur_lat >= 0 else -2.2
            intensify_factor = (ri_score - 45.0) * 0.09
            cur_wind = min(195.0, max(25.0, cur_wind + intensify_factor - (0.3 if abs(cur_lat) > 28 else 0)))
            cur_p = min(1010.0, max(865.0, req.ambient_pressure_hpa - ((cur_wind / max(1.0, req.max_wind_kt)) ** 1.7) * delta_p))
        cone_km = round(18 + hour * 2.8, 1)
        track.append(
            {
                "hour": hour,
                "latitude": round(max(-80.0, min(80.0, cur_lat)), 3),
                "longitude": round(((cur_lon + 180) % 360) - 180, 3),
                "wind_kt": round(cur_wind, 1),
                "pressure_hpa": round(cur_p, 1),
                "cone_radius_km": cone_km,
            }
        )

    return {
        "status": "success",
        "platform": "STORMX",
        "data_mode": "SIMULATION",
        "scenario": req.name,
        "diagnostics": {
            "category": category_label,
            "saffir_simpson": scale_num,
            "pressure_deficit_hpa": round(delta_p, 1),
            "holland_b": holland_b,
            "estimated_storm_surge_m": storm_surge_m,
            "peak_rainfall_mm_hr": peak_rain_mm_hr,
            "power_dissipation_index": pdi_index,
            "rapid_intensification_probability": ri_score,
            "gale_radius_km": round(req.rmw_km * 4.8, 1),
        },
        "radial_profile": radial_profile,
        "forecast_track": track,
    }
