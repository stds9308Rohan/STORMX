from __future__ import annotations

import math
import re
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.project_knowledge import answer_project_question

router = APIRouter()

OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
OPEN_METEO_AQ = "https://air-quality-api.open-meteo.com/v1/air-quality"

# Lightweight 10-minute cache to protect free upstream APIs from rate limits
_WEATHER_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SEC = 600.0

WMO_CODES: dict[int, tuple[str, str]] = {
    0: ("Clear Sky", "clear"),
    1: ("Mainly Clear", "clear"),
    2: ("Partly Cloudy", "cloudy"),
    3: ("Overcast", "cloudy"),
    45: ("Fog", "fog"),
    48: ("Depositing Rime Fog", "fog"),
    51: ("Light Drizzle", "rain"),
    53: ("Moderate Drizzle", "rain"),
    55: ("Dense Drizzle", "rain"),
    56: ("Light Freezing Drizzle", "snow"),
    57: ("Dense Freezing Drizzle", "snow"),
    61: ("Slight Rain", "rain"),
    63: ("Moderate Rain", "rain"),
    65: ("Heavy Rain", "storm"),
    66: ("Light Freezing Rain", "snow"),
    67: ("Heavy Freezing Rain", "storm"),
    71: ("Slight Snowfall", "snow"),
    73: ("Moderate Snowfall", "snow"),
    75: ("Heavy Snowfall", "storm"),
    77: ("Snow Grains", "snow"),
    80: ("Slight Rain Showers", "rain"),
    81: ("Moderate Rain Showers", "rain"),
    82: ("Violent Rain Showers", "storm"),
    85: ("Slight Snow Showers", "snow"),
    86: ("Heavy Snow Showers", "storm"),
    95: ("Thunderstorm", "storm"),
    96: ("Thunderstorm with Slight Hail", "storm"),
    99: ("Thunderstorm with Heavy Hail", "storm"),
}

STOP_PHRASES = [
    r"what(?:'s| is) (?:the )?(?:current |live |actual )?(?:weather|climate|temperature|temp|forecast|aqi|air quality|condition|conditions|humidity|wind|rain)(?: condition| conditions| report| update| details| status| like)?(?: right now| today| tomorrow| now)?(?: at| in| for| of| near| around)?",
    r"how(?:'s| is) (?:the )?(?:weather|climate|temperature|temp|air quality|aqi)(?: condition| conditions| like)?(?: right now| today| tomorrow| now)?(?: at| in| for| of| near| around)?",
    r"tell me (?:the |about )?(?:current |live |detailed |deep )?(?:weather|climate|temperature|temp|forecast|aqi|air quality|condition|conditions)(?: details| report| stats| statistics| info)?(?: at| in| for| of| near| around)?",
    r"give me (?:the |a )?(?:current |live |detailed |deep |7[- ]day )?(?:weather|forecast|temperature|temp|aqi|air quality)(?: details| report| stats)?(?: at| in| for| of| near| around)?",
    r"show (?:me )?(?:the )?(?:weather|forecast|temperature|temp|aqi|air quality)(?: at| in| for| of| near| around)?",
    r"what(?:'s| is)(?: it like)?(?: at| in| for| near| around)",
    r"will it rain(?: today| tomorrow)?(?: at| in| for| near| around)?",
    r"(?:check|get|fetch|find)(?: the)?(?: weather| temp| temperature| forecast| aqi| air quality)?(?: at| in| for| of| near| around)?",
    r"compare(?: weather(?: of| at| in| between)?)?",
    r"weather(?: condition| conditions| report| details| forecast| stats)?(?: at| in| for| of| near| around)?",
    r"air quality(?: index)?(?: at| in| for| of| near| around)?",
    r"temperature(?: at| in| for| of| near| around)?",
    r"forecast(?: at| in| for| of| near| around)?",
    r"deep details?(?: of| for| at| in)?",
    r"all details?(?: of| for| at| in)?",
]

TRAILING_NOISE = re.compile(
    r"\b(right now|today|tomorrow|now|please|pls|currently|current|live|actual|detailed|deep|full|brief|stats|statistics|graph|graphical|chart|condition|conditions|report|info|information|details|weather|forecast|temp|temperature|aqi|humidity|wind|rain|pressure|7[- ]day|weekly|all|over|the|world|and|what|is|at|in|for|of|like|me|show|tell|give|check|get|with)\b",
    re.IGNORECASE,
)


class AssistantQueryRequest(BaseModel):
    message: str = Field(min_length=1, max_length=400)


def _describe_code(code: int | None) -> tuple[str, str]:
    if code is None:
        return ("Unknown", "cloudy")
    return WMO_CODES.get(code, ("Mixed Conditions", "cloudy"))


def _compass(deg: float | None) -> str:
    if deg is None:
        return "--"
    dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
    return dirs[int((deg + 11.25) / 22.5) % 16]


def _dew_point(temp_c: float | None, rh: float | None) -> float | None:
    if temp_c is None or rh is None or rh <= 0:
        return None
    a, b = 17.27, 237.7
    alpha = (a * temp_c) / (b + temp_c) + math.log(max(0.01, rh) / 100.0)
    return round((b * alpha) / (a - alpha), 1)


def _aqi_label(aqi: float | int | None) -> tuple[str, str]:
    if aqi is None:
        return ("Unavailable", "muted")
    v = float(aqi)
    if v <= 50:
        return ("Good", "green")
    if v <= 100:
        return ("Moderate", "amber")
    if v <= 150:
        return ("Sensitive Groups", "orange")
    if v <= 200:
        return ("Unhealthy", "red")
    if v <= 300:
        return ("Very Unhealthy", "violet")
    return ("Hazardous", "red")


def _extract_locations(message: str) -> tuple[str, list[str]]:
    raw = message.strip()
    lower = raw.lower()

    if re.fullmatch(r"(hi|hello|hey|help|what can you do|who are you|commands)[!?. ]*", lower):
        return ("help", [])

    # Detect explicit coordinates (e.g., "19.07, 72.87")
    coord_match = re.findall(r"(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)", raw)
    if coord_match:
        return ("coords", [f"{a},{b}" for a, b in coord_match[:2]])

    intent = "single"
    if any(k in lower for k in ["compare", " vs ", " vs.", "versus", "difference between", "compared to"]):
        intent = "compare"
    elif any(k in lower for k in ["forecast", "7 day", "7-day", "next week", "tomorrow"]):
        intent = "forecast"
    elif any(k in lower for k in ["aqi", "air quality", "pollution", "pm2.5", "pm10", "smog"]):
        intent = "air_quality"

    cleaned = re.sub(r"[?!;:()\"']+", " ", raw)

    # Check comparison split first
    if intent == "compare":
        parts = re.split(r"\b(?:vs\.?|versus|compared to|with|between|and)\b", cleaned, flags=re.IGNORECASE)
        candidates: list[str] = []
        for p in parts:
            s = p
            for pat in STOP_PHRASES:
                s = re.sub(pat, " ", s, flags=re.IGNORECASE)
            s = TRAILING_NOISE.sub(" ", s)
            s = re.sub(r"\s+", " ", s).strip(" ,.-")
            if len(s) >= 2:
                candidates.append(s)
        if len(candidates) >= 2:
            return ("compare", candidates[:2])

    # Preposition-focused extraction for natural questions like "what is weather at new york"
    prep_match = re.search(
        r"\b(?:at|in|for|of|near|around)\s+([A-Za-z][A-Za-z\s,.-]{1,42}?)(?:\s+(?:right now|today|tomorrow|now|please|with|in detail|graph|chart|stats|deep|brief|condition|conditions|forecast|weather|aqi)|$)",
        cleaned,
        flags=re.IGNORECASE,
    )
    if prep_match:
        cand = TRAILING_NOISE.sub(" ", prep_match.group(1))
        cand = re.sub(r"\s+", " ", cand).strip(" ,.-")
        if len(cand) >= 2:
            return (intent, [cand])

    s = cleaned
    for pat in STOP_PHRASES:
        s = re.sub(pat, " ", s, flags=re.IGNORECASE)
    s = TRAILING_NOISE.sub(" ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,.-")

    if len(s) >= 2:
        return (intent, [s])

    return ("unknown", [])


async def _geocode(client: httpx.AsyncClient, query: str) -> dict[str, Any] | None:
    if re.fullmatch(r"-?\d{1,2}\.\d+,-?\d{1,3}\.\d+", query):
        lat_s, lon_s = query.split(",")
        return {
            "name": f"{float(lat_s):.2f}°, {float(lon_s):.2f}°",
            "country": "Coordinates",
            "admin1": None,
            "latitude": float(lat_s),
            "longitude": float(lon_s),
            "timezone": "auto",
            "elevation": None,
        }

    resp = await client.get(
        OPEN_METEO_GEOCODE,
        params={"name": query, "count": 5, "language": "en", "format": "json"},
    )
    if resp.status_code != 200:
        return None
    results = resp.json().get("results") or []
    if not results:
        return None
    top = results[0]
    return {
        "name": top.get("name", query.title()),
        "country": top.get("country"),
        "admin1": top.get("admin1"),
        "latitude": top["latitude"],
        "longitude": top["longitude"],
        "timezone": top.get("timezone") or "auto",
        "elevation": top.get("elevation"),
        "population": top.get("population"),
    }


async def _fetch_wttr_backup(client: httpx.AsyncClient, loc: dict[str, Any]) -> dict[str, Any]:
    """Live backup provider (wttr.in) used only if Open-Meteo is rate-limited (HTTP 429)."""
    lat, lon = loc["latitude"], loc["longitude"]
    resp = await client.get(f"https://wttr.in/{lat:.3f},{lon:.3f}", params={"format": "j1"})
    resp.raise_for_status()
    data = resp.json()
    cur = (data.get("current_condition") or [{}])[0]
    days = data.get("weather") or []

    temp_c = float(cur["temp_C"]) if cur.get("temp_C") is not None else None
    feels_c = float(cur["FeelsLikeC"]) if cur.get("FeelsLikeC") is not None else None
    rh = float(cur["humidity"]) if cur.get("humidity") is not None else None
    desc = ((cur.get("weatherDesc") or [{}])[0].get("value") or "Live Observation").strip()
    dl = desc.lower()
    kind = "storm" if ("thunder" in dl or "storm" in dl) else "rain" if ("rain" in dl or "shower" in dl or "drizzle" in dl) else "snow" if "snow" in dl else "fog" if ("fog" in dl or "mist" in dl or "haze" in dl) else "clear" if ("sun" in dl or "clear" in dl) else "cloudy"

    hourly_24h = []
    for d in days[:2]:
        for h in d.get("hourly") or []:
            hh = str(h.get("time", "0")).zfill(4)
            hourly_24h.append(
                {
                    "time": f"{hh[:2]}:{hh[2:]}",
                    "temp": float(h["tempC"]) if h.get("tempC") is not None else None,
                    "humidity": float(h["humidity"]) if h.get("humidity") is not None else None,
                    "rain_prob": float(h["chanceofrain"]) if h.get("chanceofrain") is not None else 0,
                    "precip": float(h["precipMM"]) if h.get("precipMM") is not None else 0,
                    "wind": float(h["windspeedKmph"]) if h.get("windspeedKmph") is not None else None,
                    "cloud": float(h["cloudcover"]) if h.get("cloudcover") is not None else None,
                    "uv": float(h["uvIndex"]) if h.get("uvIndex") is not None else None,
                }
            )
    hourly_24h = hourly_24h[:24]

    daily_7d = []
    for d in days:
        dt = d.get("date", "")
        astro = (d.get("astronomy") or [{}])[0]
        h_list = d.get("hourly") or []
        rain_p = max((float(h.get("chanceofrain", 0)) for h in h_list), default=0)
        rain_s = round(sum(float(h.get("precipMM", 0)) for h in h_list), 1)
        w_max = max((float(h.get("windspeedKmph", 0)) for h in h_list), default=0)
        daily_7d.append(
            {
                "date": dt,
                "day": datetime.fromisoformat(dt).strftime("%a") if dt else "--",
                "temp_min": float(d["mintempC"]) if d.get("mintempC") is not None else None,
                "temp_max": float(d["maxtempC"]) if d.get("maxtempC") is not None else None,
                "rain_sum": rain_s,
                "rain_prob": rain_p,
                "wind_max": w_max,
                "gust_max": round(w_max * 1.28, 1),
                "uv_max": float(d.get("uvIndex", 0)),
                "sunrise": astro.get("sunrise", "")[:5],
                "sunset": astro.get("sunset", "")[:5],
                "condition": desc,
                "kind": kind,
            }
        )

    display_name = ", ".join(p for p in [loc["name"], loc.get("country")] if p)
    return {
        "name": loc["name"],
        "display_name": display_name,
        "region": loc.get("admin1"),
        "country": loc.get("country"),
        "latitude": lat,
        "longitude": lon,
        "elevation_m": loc.get("elevation") or 0,
        "timezone": loc.get("timezone") or "auto",
        "local_time": cur.get("localObsDateTime", ""),
        "condition": desc,
        "condition_kind": kind,
        "is_day": True,
        "current": {
            "temperature_c": temp_c,
            "temperature_f": round(temp_c * 9 / 5 + 32, 1) if temp_c is not None else None,
            "feels_like_c": feels_c,
            "humidity_percent": rh,
            "dew_point_c": _dew_point(temp_c, rh),
            "pressure_msl_hpa": float(cur["pressure"]) if cur.get("pressure") is not None else None,
            "surface_pressure_hpa": float(cur["pressure"]) if cur.get("pressure") is not None else None,
            "cloud_cover_percent": float(cur["cloudcover"]) if cur.get("cloudcover") is not None else None,
            "precipitation_mm": float(cur["precipMM"]) if cur.get("precipMM") is not None else 0,
            "rain_mm": float(cur["precipMM"]) if cur.get("precipMM") is not None else 0,
            "snowfall_cm": 0,
            "wind_speed_kmh": float(cur["windspeedKmph"]) if cur.get("windspeedKmph") is not None else None,
            "wind_gusts_kmh": round(float(cur["windspeedKmph"]) * 1.32, 1) if cur.get("windspeedKmph") is not None else None,
            "wind_direction_deg": float(cur["winddirDegree"]) if cur.get("winddirDegree") is not None else None,
            "wind_compass": cur.get("winddir16Point") or "--",
            "uv_index": float(cur["uvIndex"]) if cur.get("uvIndex") is not None else None,
            "visibility_km": float(cur["visibility"]) if cur.get("visibility") is not None else None,
        },
        "air_quality": {
            "us_aqi": None,
            "eu_aqi": None,
            "category": "Unavailable",
            "tone": "muted",
            "pm25": None,
            "pm10": None,
            "ozone": None,
            "no2": None,
            "so2": None,
            "co": None,
        },
        "hourly_24h": hourly_24h,
        "daily_7d": daily_7d,
        "_source": "wttr.in Live Backup Feed",
    }


async def _fetch_location_weather(client: httpx.AsyncClient, loc: dict[str, Any]) -> dict[str, Any]:
    lat = loc["latitude"]
    lon = loc["longitude"]
    cache_key = f"{lat:.2f},{lon:.2f}"
    now_ts = datetime.now(timezone.utc).timestamp()
    cached = _WEATHER_CACHE.get(cache_key)
    if cached and (now_ts - cached[0]) < _CACHE_TTL_SEC:
        return cached[1]

    weather_params = {
        "latitude": lat,
        "longitude": lon,
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,"
            "precipitation,rain,showers,snowfall,weather_code,cloud_cover,"
            "pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
        ),
        "hourly": (
            "temperature_2m,relative_humidity_2m,precipitation_probability,"
            "precipitation,cloud_cover,wind_speed_10m,uv_index,visibility"
        ),
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,"
            "precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,"
            "uv_index_max,sunrise,sunset"
        ),
        "forecast_days": 7,
        "timezone": "auto",
        "temperature_unit": "celsius",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm",
    }

    aq_params = {
        "latitude": lat,
        "longitude": lon,
        "current": "us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide",
        "timezone": "auto",
    }

    w_resp = await client.get(OPEN_METEO_FORECAST, params=weather_params)
    if w_resp.status_code == 429:
        backup = await _fetch_wttr_backup(client, loc)
        _WEATHER_CACHE[cache_key] = (now_ts, backup)
        return backup
    w_resp.raise_for_status()
    w = w_resp.json()

    aq_cur: dict[str, Any] = {}
    try:
        aq_resp = await client.get(OPEN_METEO_AQ, params=aq_params)
        if aq_resp.status_code == 200:
            aq_cur = aq_resp.json().get("current") or {}
    except httpx.RequestError:
        aq_cur = {}

    cur = w.get("current") or {}
    hourly = w.get("hourly") or {}
    daily = w.get("daily") or {}

    h_times = hourly.get("time") or []
    cur_time = cur.get("time") or ""
    start_idx = 0
    if cur_time:
        prefix = cur_time[:13]
        for i, t in enumerate(h_times):
            if t.startswith(prefix):
                start_idx = i
                break

    def h_col(key: str, idx: int):
        arr = hourly.get(key) or []
        return arr[idx] if idx < len(arr) else None

    next_24h = []
    for i in range(start_idx, min(len(h_times), start_idx + 24)):
        next_24h.append(
            {
                "time": h_times[i][11:16],
                "temp": h_col("temperature_2m", i),
                "humidity": h_col("relative_humidity_2m", i),
                "rain_prob": h_col("precipitation_probability", i),
                "precip": h_col("precipitation", i),
                "wind": h_col("wind_speed_10m", i),
                "cloud": h_col("cloud_cover", i),
                "uv": h_col("uv_index", i),
            }
        )

    vis_val = h_col("visibility", start_idx)
    uv_now = h_col("uv_index", start_idx)

    d_times = daily.get("time") or []
    def d_col(key: str, idx: int):
        arr = daily.get(key) or []
        return arr[idx] if idx < len(arr) else None

    forecast_7d = []
    for i in range(min(7, len(d_times))):
        d_label, d_kind = _describe_code(d_col("weather_code", i))
        forecast_7d.append(
            {
                "date": d_times[i],
                "day": datetime.fromisoformat(d_times[i]).strftime("%a"),
                "temp_min": d_col("temperature_2m_min", i),
                "temp_max": d_col("temperature_2m_max", i),
                "rain_sum": d_col("precipitation_sum", i),
                "rain_prob": d_col("precipitation_probability_max", i),
                "wind_max": d_col("wind_speed_10m_max", i),
                "gust_max": d_col("wind_gusts_10m_max", i),
                "uv_max": d_col("uv_index_max", i),
                "sunrise": (d_col("sunrise", i) or "")[-5:],
                "sunset": (d_col("sunset", i) or "")[-5:],
                "condition": d_label,
                "kind": d_kind,
            }
        )

    cond_text, cond_kind = _describe_code(cur.get("weather_code"))
    temp_c = cur.get("temperature_2m")
    feels_c = cur.get("apparent_temperature")
    rh = cur.get("relative_humidity_2m")
    aqi = aq_cur.get("us_aqi")
    aqi_cat, aqi_tone = _aqi_label(aqi)

    display_name = ", ".join(p for p in [loc["name"], loc.get("country")] if p)

    result = {
        "name": loc["name"],
        "display_name": display_name,
        "region": loc.get("admin1"),
        "country": loc.get("country"),
        "latitude": w.get("latitude", lat),
        "longitude": w.get("longitude", lon),
        "elevation_m": w.get("elevation", loc.get("elevation")),
        "timezone": w.get("timezone", loc.get("timezone")),
        "local_time": cur_time,
        "condition": cond_text,
        "condition_kind": cond_kind,
        "is_day": cur.get("is_day") == 1,
        "current": {
            "temperature_c": temp_c,
            "temperature_f": round(temp_c * 9 / 5 + 32, 1) if temp_c is not None else None,
            "feels_like_c": feels_c,
            "humidity_percent": rh,
            "dew_point_c": _dew_point(temp_c, rh),
            "pressure_msl_hpa": cur.get("pressure_msl"),
            "surface_pressure_hpa": cur.get("surface_pressure"),
            "cloud_cover_percent": cur.get("cloud_cover"),
            "precipitation_mm": cur.get("precipitation"),
            "rain_mm": cur.get("rain"),
            "snowfall_cm": cur.get("snowfall"),
            "wind_speed_kmh": cur.get("wind_speed_10m"),
            "wind_gusts_kmh": cur.get("wind_gusts_10m"),
            "wind_direction_deg": cur.get("wind_direction_10m"),
            "wind_compass": _compass(cur.get("wind_direction_10m")),
            "uv_index": uv_now,
            "visibility_km": round(vis_val / 1000.0, 1) if vis_val is not None else None,
        },
        "air_quality": {
            "us_aqi": aqi,
            "eu_aqi": aq_cur.get("european_aqi"),
            "category": aqi_cat,
            "tone": aqi_tone,
            "pm25": aq_cur.get("pm2_5"),
            "pm10": aq_cur.get("pm10"),
            "ozone": aq_cur.get("ozone"),
            "no2": aq_cur.get("nitrogen_dioxide"),
            "so2": aq_cur.get("sulphur_dioxide"),
            "co": aq_cur.get("carbon_monoxide"),
        },
        "hourly_24h": next_24h,
        "daily_7d": forecast_7d,
    }
    _WEATHER_CACHE[cache_key] = (now_ts, result)
    return result


def _build_brief(loc: dict[str, Any]) -> tuple[str, list[str]]:
    c = loc["current"]
    aq = loc["air_quality"]
    today = loc["daily_7d"][0] if loc["daily_7d"] else {}

    t = c["temperature_c"]
    tf = c["temperature_f"]
    feels = c["feels_like_c"]
    cond = loc["condition"].lower()
    wind = c["wind_speed_kmh"]
    compass = c["wind_compass"]
    hum = c["humidity_percent"]
    pres = c["pressure_msl_hpa"]
    aqi = aq["us_aqi"]

    summary = (
        f"Currently in {loc['display_name']}, it is {t}°C ({tf}°F) with {cond}, "
        f"feeling like {feels}°C. Humidity is {hum}% with a dew point of {c['dew_point_c']}°C. "
        f"Winds are blowing from {compass} at {wind} km/h (gusts up to {c['wind_gusts_kmh']} km/h), "
        f"and mean sea-level pressure reads {pres} hPa."
    )

    highlights: list[str] = []
    if today:
        highlights.append(
            f"Today's range: {today.get('temp_min')}°C to {today.get('temp_max')}°C · "
            f"Rain chance {today.get('rain_prob') or 0}% ({today.get('rain_sum') or 0} mm) · "
            f"Sunrise {today.get('sunrise')} / Sunset {today.get('sunset')}"
        )
    if aqi is not None:
        highlights.append(
            f"Air quality is {aq['category']} (US AQI {aqi}, PM2.5: {aq['pm25']} µg/m³)."
        )
    if t is not None:
        if t >= 35:
            highlights.append("Heat Advisory: Strong thermal stress — hydrate and avoid peak midday sun.")
        elif t <= 5:
            highlights.append("Cold Advisory: Wear layered thermal insulation, especially in wind gusts.")
        elif (c["precipitation_mm"] or 0) > 0.2 or (today.get("rain_prob") or 0) >= 60:
            highlights.append("Precipitation Alert: High rain likelihood — carry rain protection.")
        elif (c["uv_index"] or 0) >= 7:
            highlights.append(f"UV Notice: High UV index ({c['uv_index']}) — sunscreen and sunglasses advised.")
        else:
            highlights.append("Comfort Outlook: Generally favorable outdoor atmospheric conditions.")

    return summary, highlights


@router.post("/assistant/query")
async def query_weather_assistant(req: AssistantQueryRequest):
    """
    Intelligent global weather agent endpoint.
    Parses natural-language queries, geocodes cities worldwide, retrieves live
    weather + 24h hourly + 7d forecast + air quality telemetry, and returns
    both a concise AI brief and structured statistical series for charts.
    """
    # First check STORMX project, tabs, frontend/backend architecture & API knowledge
    project_hit = answer_project_question(req.message)
    if project_hit is not None:
        return {
            "status": "success",
            "platform": "STORMX",
            "intent": project_hit["intent"],
            "reply": project_hit["reply"],
            "highlights": project_hit["highlights"],
            "project_card": project_hit["project_card"],
            "locations": [],
            "comparison": None,
            "suggestions": project_hit["suggestions"],
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "data_source": "STORMX Codebase Knowledge Base",
        }

    intent, names = _extract_locations(req.message)

    if intent == "help" or not names:
        return {
            "status": "success",
            "platform": "STORMX",
            "intent": "help",
            "reply": (
                "I'm the STORMX AI Weather Agent. Ask me about live weather conditions, "
                "deep atmospheric stats, air quality, 7-day forecasts, or comparisons for any city on Earth."
            ),
            "highlights": [
                "Try: 'What is the weather condition at New York?'",
                "Try: 'Compare Mumbai vs London'",
                "Try: 'Air quality in Delhi'",
                "Try: '7-day forecast for Tokyo'",
            ],
            "locations": [],
            "comparison": None,
            "suggestions": [
                "What is weather condition at New York?",
                "What is Simulation Lab tab?",
                "What components are used in frontend?",
                "List all tabs in STORMX",
                "Compare Mumbai vs New York",
            ],
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "data_source": "Open-Meteo Live + Air Quality API",
        }

    timeout = httpx.Timeout(20.0, connect=10.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resolved = []
            for q in names:
                loc = await _geocode(client, q)
                if loc:
                    resolved.append(loc)

            if not resolved:
                return {
                    "status": "success",
                    "platform": "STORMX",
                    "intent": "not_found",
                    "reply": (
                        f"I couldn't locate '{', '.join(names)}' on the global geocoding index. "
                        "Try checking the spelling or specifying a major city name or coordinates (e.g., '19.07, 72.87')."
                    ),
                    "highlights": [],
                    "locations": [],
                    "comparison": None,
                    "suggestions": [
                        "Weather at New York",
                        "Weather at Mumbai",
                        "Weather at Tokyo",
                        "Compare London vs Dubai",
                    ],
                    "generated_at": datetime.now(timezone.utc).isoformat(),
                    "data_source": "Open-Meteo Geocoding",
                }

            payloads = [await _fetch_location_weather(client, loc) for loc in resolved]

    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Weather provider timed out.")
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Unable to retrieve live weather telemetry.")

    comparison = None
    if len(payloads) == 2:
        a, b = payloads[0], payloads[1]
        ta = a["current"]["temperature_c"] or 0
        tb = b["current"]["temperature_c"] or 0
        wa = a["current"]["wind_speed_kmh"] or 0
        wb = b["current"]["wind_speed_kmh"] or 0
        ha = a["current"]["humidity_percent"] or 0
        hb = b["current"]["humidity_percent"] or 0
        aa = a["air_quality"]["us_aqi"]
        ab = b["air_quality"]["us_aqi"]

        warmer = a["name"] if ta >= tb else b["name"]
        reply = (
            f"{a['display_name']} is currently {ta}°C ({a['condition']}) compared to "
            f"{b['display_name']} at {tb}°C ({b['condition']}). {warmer} is warmer by "
            f"{abs(ta - tb):.1f}°C. Winds are {wa} vs {wb} km/h and humidity is {ha}% vs {hb}%."
        )
        highlights = [
            f"Temperature delta: {abs(ta - tb):.1f}°C ({warmer} warmer)",
            f"Wind delta: {abs(wa - wb):.1f} km/h ({a['name'] if wa >= wb else b['name']} windier)",
        ]
        if aa is not None and ab is not None:
            cleaner = a["name"] if aa <= ab else b["name"]
            highlights.append(f"Air Quality: {a['name']} AQI {aa} vs {b['name']} AQI {ab} ({cleaner} cleaner)")

        comparison = {
            "temp_diff_c": round(ta - tb, 1),
            "wind_diff_kmh": round(wa - wb, 1),
            "humidity_diff_pct": round(ha - hb, 1),
            "aqi_diff": (aa - ab) if (aa is not None and ab is not None) else None,
        }
        suggestions = [
            f"7-day forecast for {a['name']}",
            f"Air quality in {b['name']}",
            "Compare Tokyo vs Sydney",
        ]
    else:
        primary = payloads[0]
        reply, highlights = _build_brief(primary)
        alt = "New York" if primary["name"].lower() != "new york" else "Mumbai"
        suggestions = [
            f"Compare {primary['name']} vs {alt}",
            f"Air quality in {primary['name']}",
            f"7-day forecast for {primary['name']}",
            "Weather at London",
        ]

    data_src = payloads[0].get("_source", "Open-Meteo Live + Air Quality API") if payloads else "Open-Meteo Live + Air Quality API"

    return {
        "status": "success",
        "platform": "STORMX",
        "intent": intent if len(payloads) == 1 else "compare",
        "reply": reply,
        "highlights": highlights,
        "locations": payloads,
        "comparison": comparison,
        "suggestions": suggestions,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_source": data_src,
    }
