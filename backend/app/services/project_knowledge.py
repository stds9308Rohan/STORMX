from __future__ import annotations

import re
from typing import Any

# Grounded knowledge base for the STORMX repository — kept strictly accurate
# to the actual files, components, dependencies, and API routes in this project.

KNOWLEDGE_ENTRIES: list[dict[str, Any]] = [
    {
        "id": "overview",
        "title": "STORMX Platform Overview",
        "category": "PROJECT OVERVIEW",
        "keywords": [
            "what is stormx", "about stormx", "about project", "about this project",
            "project overview", "explain project", "what does this project do",
            "purpose of stormx", "who made", "who built", "author", "rohan", "github", "repo", "repository",
        ],
        "summary": (
            "STORMX is a full-stack Geospatial Weather Intelligence Platform built by Rohan Naik "
            "(github.com/stds9308Rohan/STORMX). It combines a mission-control workstation UI with "
            "interactive 2D/3D mapping, live meteorological feeds, severe-storm tracking, 10-layer "
            "geographical heatmaps, historical climate reanalysis, analytical vortex simulation, "
            "and an integrated AI Weather Agent."
        ),
        "highlights": [
            "11 operational views: Mission Control (00) + 10 specialized geospatial & atmospheric tabs (01–10).",
            "Live weather powered by FastAPI + Open-Meteo (with wttr.in backup), NASA EONET, NWS alerts, and RainViewer.",
            "PostgreSQL + PostGIS/GeoAlchemy2 optional persistence with automated 5-minute background ingestion.",
            "Transparent data labelling: live observations, historical reanalysis, and analytical simulations are explicitly badged.",
        ],
        "details": {
            "Platform Version": "1.0.0",
            "Author": "Rohan Naik (@stds9308Rohan)",
            "Repository": "https://github.com/stds9308Rohan/STORMX",
            "Primary Architecture": "Next.js 16 (React 19) + FastAPI + PostgreSQL/GeoAlchemy2",
        },
        "suggestions": [
            "List all tabs in STORMX",
            "What components are used in frontend?",
            "What API endpoints are in backend?",
            "What is Simulation Lab tab?",
        ],
    },
    {
        "id": "all_tabs",
        "title": "All STORMX Tabs & Workspaces (00–10)",
        "category": "NAVIGATION GUIDE",
        "keywords": [
            "all tabs", "list tabs", "what tabs", "how many tabs", "all modules",
            "all workspaces", "sidebar", "navigation", "pages", "sections", "features",
        ],
        "summary": (
            "STORMX provides 11 workspaces accessible from the left command sidebar: Mission Control "
            "plus modules 01 through 10 covering 3D Earth exploration, live maps, storm tracking, "
            "observatories, heatmaps, historical archive, vortex simulation, and GIS layer management."
        ),
        "highlights": [
            "00 Mission Control — Central operational dashboard with live weather, DB health & module launcher.",
            "01 Global Explorer — 3D Cesium Earth globe (WGS84) with live telemetry sidebar.",
            "02 2D Weather Map — Interactive Leaflet weather monitor with live API conditions & heatmap grid.",
            "03 Cyclone Tracking — Live tropical cyclones (NASA EONET), storm tracks, isobars & pressure centers.",
            "04 Tornado Tracking — Severe tornado warnings (US NWS), CAPE & wind shear convective analysis.",
            "05 Storm Observatory — Three.js WebGPU/WebGL 3D procedural cyclone visualization (Simulation).",
            "06 Radar & Satellite — RainViewer radar animation, satellite basemap, AQI & heatmaps.",
            "07 Geographical Analysis — 10-layer heatmap observatory, wind vectors, elevation transect & buffers.",
            "08 Historical Archive — ERA5 reanalysis daily series, climate heatmap matrix & CSV/JSON export.",
            "09 Simulation Lab — Holland-profile cyclone physics simulator & +2.5°C SST warming comparison.",
            "10 GIS Layer Manager — Live Leaflet GIS viewport, GeoJSON import/rendering & measure tools.",
        ],
        "details": {
            "Total Views": "11 (00–10)",
            "Always Available": "Floating STORMX AI Weather Agent (bottom-right)",
        },
        "suggestions": [
            "What is Simulation Lab tab?",
            "What is Geographical Analysis tab?",
            "What is Historical Archive tab?",
            "What is GIS Layer Manager tab?",
        ],
    },
    {
        "id": "tab_mission_control",
        "title": "00 · Mission Control",
        "category": "TAB GUIDE / 00",
        "keywords": ["mission control", "home tab", "main dashboard", "00 tab", "landing page", "dashboard overview"],
        "summary": (
            "Mission Control is the central command dashboard of STORMX. It monitors real-time weather "
            "from the FastAPI backend, probes database health via /api/v1/health, displays system "
            "diagnostics and architecture status, and acts as the quick-launch directory to all 10 modules."
        ),
        "highlights": [
            "Polls GET /api/v1/weather every 5 minutes for live temperature & API status.",
            "Calls GET /api/v1/health to show true PostgreSQL status (CONNECTED / OPTIONAL / DISCONNECTED).",
            "Displays interactive module directory cards for workspaces 01–10.",
            "Highlights data integrity status distinguishing live feeds, demos, and simulations.",
        ],
        "details": {
            "Component": "MissionControl inside frontend/app/page.tsx",
            "Stylesheet": "frontend/app/mission-control.css",
            "Data Mode": "LIVE FEED (via STORMX API)",
        },
        "suggestions": [
            "List all tabs in STORMX",
            "What components are used in frontend?",
            "Weather at Mumbai",
        ],
    },
    {
        "id": "tab_global_explorer",
        "title": "01 · Global Explorer (3D Globe)",
        "category": "TAB GUIDE / 01",
        "keywords": ["global explorer", "globe", "3d earth", "cesium", "01 tab", "world clock"],
        "summary": (
            "Global Explorer renders an interactive 3D Earth observatory powered by CesiumJS in WGS84 "
            "coordinates, paired with a live UTC/IST world clock and real-time environmental telemetry sidebar."
        ),
        "highlights": [
            "Uses Cesium 1.147.0 with local runtime assets served from frontend/public/cesium/.",
            "Includes synchronized dual-zone UTC and IST (Asia/Kolkata) live clocks.",
            "Displays live wind velocity, bearing, air pressure, temperature & precipitation from STORMX API.",
            "Requires NEXT_PUBLIC_CESIUM_ION_TOKEN for Cesium ion imagery assets.",
        ],
        "details": {
            "Component": "frontend/app/components/Globe3D.tsx",
            "Engine": "CesiumJS 1.147.0 (WGS84)",
            "Loaded Via": "next/dynamic with ssr: false",
        },
        "suggestions": [
            "What is 2D Weather Map tab?",
            "What is Storm Observatory tab?",
            "What components are used in frontend?",
        ],
    },
    {
        "id": "tab_weather_map",
        "title": "02 · 2D Weather Map",
        "category": "TAB GUIDE / 02",
        "keywords": ["2d weather map", "weather map", "leaflet map", "global storm monitor", "02 tab"],
        "summary": (
            "The 2D Weather Map is an interactive Leaflet / React-Leaflet geospatial monitor covering "
            "20 major world cities with live current conditions, heatmaps, periodic refresh, and "
            "overlay demonstration geometry (isobars, cold front, convergence line)."
        ),
        "highlights": [
            "Connects to STORMX FastAPI /api/v1/weather and /api/v1/weather/grid for live data.",
            "Refreshes city conditions periodically without reloading the page.",
            "Displays interactive CircleMarkers, Polylines, Tooltips, and live side-panel telemetry.",
            "Uses Web Mercator projection with OpenStreetMap / tile layers.",
        ],
        "details": {
            "Component": "frontend/app/components/WeatherMap.tsx",
            "Engine": "Leaflet 1.9.4 + React-Leaflet 5.0 + leaflet.heat",
            "Projection": "Web Mercator",
        },
        "suggestions": [
            "What is Geographical Analysis tab?",
            "What heatmaps are available?",
            "Weather at New York",
        ],
    },
    {
        "id": "tab_cyclone",
        "title": "03 · Cyclone Tracking",
        "category": "TAB GUIDE / 03",
        "keywords": ["cyclone tracking", "cyclone tab", "tropical cyclone", "hurricane tracking", "03 tab", "typhoon"],
        "summary": (
            "Cyclone Tracking monitors live tropical cyclones worldwide using NASA EONET storm feeds "
            "alongside mean sea-level pressure isobars, High/Low pressure centers, historical storm tracks, "
            "and convective environment overlays (CAPE & wind shear)."
        ),
        "highlights": [
            "Opens TornadoTracking.tsx pre-selected to the 'cyclones' operational tab.",
            "Pulls live tropical cyclones from NASA EONET (JTWC/GDACS-fed events).",
            "Computes marching-squares style isobar contours, pressure histograms & storm heading/speed.",
            "Supports switching between dark basemap and satellite imagery, plus an optional demo toggle.",
        ],
        "details": {
            "Component": "frontend/app/components/TornadoTracking.tsx (initialTab='cyclones')",
            "Live Feeds": "NASA EONET + Open-Meteo MSLP/CAPE/Shear",
            "Data Mode": "LIVE FEED (optional simulation toggle)",
        },
        "suggestions": [
            "What is Tornado Tracking tab?",
            "What is Simulation Lab tab?",
            "What is Storm Observatory tab?",
        ],
    },
    {
        "id": "tab_tornado",
        "title": "04 · Tornado Tracking",
        "category": "TAB GUIDE / 04",
        "keywords": ["tornado tracking", "tornado tab", "severe weather", "nws alerts", "04 tab", "cape", "wind shear"],
        "summary": (
            "Tornado Tracking is a severe convective weather command center displaying live US National "
            "Weather Service (NWS) tornado alerts, warning polygons, radar-indicated vs observed detection "
            "tags, and atmospheric instability metrics (CAPE + wind shear hotspots)."
        ),
        "highlights": [
            "Opens TornadoTracking.tsx pre-selected to the 'tornado' operational tab.",
            "Renders exact NWS warning polygons, emergency badges, damage threat & expiration clocks.",
            "Overlays live pressure fields (isobars + H/L centers) and convective energy grids.",
            "Clicking any storm or hotspot probes local pressure, wind, gust, temperature & wave data.",
        ],
        "details": {
            "Component": "frontend/app/components/TornadoTracking.tsx (initialTab='tornado')",
            "Live Feeds": "US NWS Alerts API + NASA EONET + Open-Meteo",
            "Code Size": "3,290+ lines of interactive meteorological UI",
        },
        "suggestions": [
            "What is Cyclone Tracking tab?",
            "What is Radar & Satellite tab?",
            "What components are used in frontend?",
        ],
    },
    {
        "id": "tab_storm_observatory",
        "title": "05 · Storm Observatory (3D Atmospheric Lab)",
        "category": "TAB GUIDE / 05",
        "keywords": ["storm observatory", "3d storm", "three.js", "threejs", "webgpu", "05 tab", "procedural storm"],
        "summary": (
            "Storm Observatory is an immersive 3D procedural cyclone visualization built with Three.js "
            "(WebGPU renderer with WebGL fallback) and OrbitControls. It lets you orbit, play/pause, "
            "and inspect storm eyewall structure, wind intensity, rainfall, shear, and timeline stages."
        ),
        "highlights": [
            "Automatically attempts Three.js WebGPURenderer and gracefully falls back to WebGLRenderer.",
            "Interactive OrbitControls camera with play/pause and rotation speed controls.",
            "Shows procedural storm telemetry: 165 kt wind, 915 hPa central pressure, 32 km eye diameter.",
            "Explicitly labeled as DATA TYPE: SIMULATED (procedural visualization, not a live observation).",
        ],
        "details": {
            "Component": "frontend/app/components/StormObservatory.tsx",
            "Engine": "Three.js 0.187.0 (WebGPU / WebGL)",
            "Data Mode": "SIMULATION",
        },
        "suggestions": [
            "What is Simulation Lab tab?",
            "What is Global Explorer tab?",
            "What tech stack is used?",
        ],
    },
    {
        "id": "tab_radar",
        "title": "06 · Radar & Satellite",
        "category": "TAB GUIDE / 06",
        "keywords": ["radar", "satellite", "rainviewer", "radar and satellite", "radar & satellite", "06 tab"],
        "summary": (
            "Radar & Satellite combines animated RainViewer precipitation radar frames, Esri satellite "
            "imagery, dark command basemaps, live current weather, hourly/daily forecasts, air quality "
            "(AQI/PM2.5/PM10), city geocoding search, and interpolated temperature/rainfall/wind heatmaps."
        ),
        "highlights": [
            "5 switchable layers: Radar, Satellite, Temperature, Rainfall, and Wind.",
            "Routes weather and grid heatmap requests through STORMX FastAPI backend.",
            "Includes live RainViewer animated radar timeline playback.",
            "Integrates Open-Meteo Geocoding and Air Quality APIs directly for rich station cards.",
        ],
        "details": {
            "Component": "frontend/app/components/RadarSatellite.tsx",
            "Feeds": "RainViewer + Esri Imagery + STORMX /api/v1/weather/grid",
            "Data Mode": "LIVE FEED",
        },
        "suggestions": [
            "What is Geographical Analysis tab?",
            "What heatmaps are available?",
            "Air quality in Delhi",
        ],
    },
    {
        "id": "tab_geo_analysis",
        "title": "07 · Geographical Analysis Observatory",
        "category": "TAB GUIDE / 07",
        "keywords": [
            "geographical analysis", "geospatial analysis", "observatory tab", "07 tab",
            "elevation profile", "transect", "wind rose", "bounding box", "radius tool",
        ],
        "summary": (
            "Geographical Analysis is STORMX's flagship 10-layer multi-variable heatmap observatory and "
            "spatial analytics suite. It renders smooth bilinear-interpolated heatmaps across Leaflet, "
            "plots wind direction vectors, tracks 24 global observatory stations, and runs geodesic "
            "transect, terrain elevation profiling, and radius/bounding-box calculations."
        ),
        "highlights": [
            "10 Live Heatmaps: Temperature, Heat Index, Rainfall, Wind, Humidity, Pressure, Cloud Cover, Topography/Elevation, UV/Solar, and US AQI.",
            "4 Switchable Basemaps: Dark Command, Satellite, Topographic, and OpenStreetMap.",
            "3 Spatial Tools: Inspect (point telemetry), Transect (great-circle arc + SVG terrain elevation profile), and Radius/BBox (spherical-cap area & enclosed stations).",
            "Includes regional Wind Rose compass SVG, live cursor value probe, city search, and CSV/GeoJSON export.",
        ],
        "details": {
            "Component": "frontend/app/components/GeographicalAnalysis.tsx",
            "Backend APIs": "/weather/observatory-grid, /observatory/stations, /geospatial/elevation-profile, /geospatial/area-summary",
            "Stylesheet": "frontend/app/components/observatory-modules.css",
        },
        "suggestions": [
            "What heatmaps are available?",
            "What is Historical Archive tab?",
            "What is GIS Layer Manager tab?",
        ],
    },
    {
        "id": "tab_archive",
        "title": "08 · Historical Archive & Climate Observatory",
        "category": "TAB GUIDE / 08",
        "keywords": [
            "historical archive", "archive tab", "history tab", "climate archive", "reanalysis", "08 tab", "era5",
        ],
        "summary": (
            "Historical Archive lets you investigate past daily weather and climate trends for any city "
            "or coordinate worldwide. It pairs Open-Meteo ERA5 Historical Reanalysis with STORMX's optional "
            "PostgreSQL stored observation vault (/api/v1/weather/history)."
        ),
        "highlights": [
            "Quick date windows: 7D, 30D, 90D, 180D, 1Y, or custom date range (up to 370 days per request).",
            "Interactive SVG charts: Daily Temperature Min/Mean/Max Envelope & Precipitation Bars + Wind Line.",
            "Switchable Daily Climate Heatmap Calendar Matrix (Temp, Rain, Wind, Humidity, Solar).",
            "Shows warmest/coldest/wettest/windiest record anomalies, searchable ledger table & CSV/JSON export.",
        ],
        "details": {
            "Component": "frontend/app/components/HistoricalArchive.tsx",
            "Backend APIs": "GET /api/v1/weather/archive & GET /api/v1/weather/history",
            "Data Mode": "REANALYSIS + OPTIONAL POSTGRESQL VAULT",
        },
        "suggestions": [
            "How does the database work?",
            "What is Simulation Lab tab?",
            "What API endpoints are in backend?",
        ],
    },
    {
        "id": "tab_simulation_lab",
        "title": "09 · Simulation Lab (Analytical Vortex Simulator)",
        "category": "TAB GUIDE / 09",
        "keywords": [
            "simulation lab", "simulation tab", "simulator", "cyclone simulator", "holland", "09 tab",
            "sst warming", "cone of uncertainty", "vortex simulation",
        ],
        "summary": (
            "Simulation Lab is an interactive, physics-driven tropical cyclone simulator using an "
            "analytical Holland wind/pressure vortex model. You can tweak atmospheric parameters in real "
            "time, watch animated canvas heatmaps and spiral rainbands update at 60 FPS, project a 72-hour "
            "track with cone of uncertainty, and compare baseline vs +2.5°C sea-surface temperature warming."
        ),
        "highlights": [
            "5 Animated Canvas Fields: Wind Velocity, Barometric Pressure, Spiral Rainbands, Storm Surge Energy & Thermal/SST Energy.",
            "8 Interactive Physics Sliders: Max Wind (kt), Central Pressure (hPa), RMW (km), SST (°C), Wind Shear (kt), Humidity (%), Forward Speed & Heading.",
            "5 Scenario Presets: Bay of Bengal Super Cyclone, Atlantic Cat-5 Hurricane, Arabian Sea Deep Cyclone, Western Pacific Typhoon & High-Shear Weakening Storm.",
            "Computes Holland B parameter, Saffir-Simpson category, storm surge height (m), peak rainfall (mm/hr), PDI index, Rapid Intensification % & 72h forecast track.",
            "Includes Dual-Scenario Climate Sensitivity table (+2.5°C SST delta), 'VERIFY VIA API' FastAPI check, and JSON snapshot export.",
        ],
        "details": {
            "Component": "frontend/app/components/SimulationLab.tsx",
            "Backend Endpoint": "POST /api/v1/simulation/cyclone",
            "Data Mode": "SIMULATION (analytical Holland-profile research model)",
        },
        "suggestions": [
            "Is simulation data real?",
            "What is Storm Observatory tab?",
            "What components are used in frontend?",
        ],
    },
    {
        "id": "tab_gis",
        "title": "10 · GIS Layer Manager",
        "category": "TAB GUIDE / 10",
        "keywords": [
            "gis layer manager", "gis tab", "gis manager", "geojson", "layer manager", "10 tab", "spatial preview",
        ],
        "summary": (
            "GIS Layer Manager is a spatial layer workspace with a live Leaflet viewport (GisLiveViewport). "
            "You can toggle geographical/atmospheric layers, control global opacity and heatmap intensity, "
            "import and render local GeoJSON datasets with auto-fit bounds and popups, measure geodesic "
            "distances on the map, and persist your layer configuration in localStorage."
        ),
        "highlights": [
            "Toggleable layers: Base Map, Temperature, Pressure, Wind Vectors, Rainfall, Cyclone Risk Zones & Satellite.",
            "Local GeoJSON uploader validates .geojson/.json files and renders vector features via L.geoJSON.",
            "Built-in interactive Pan, Zoom, Distance & Area measurement tools with live coordinate readout.",
            "Saves and restores configuration automatically in browser localStorage ('stormx-gis-configuration').",
        ],
        "details": {
            "Components": "GISLayerManager.tsx + GisLiveViewport.tsx",
            "Stylesheet": "frontend/app/gis-manager.css",
            "Storage Key": "stormx-gis-configuration (localStorage)",
        },
        "suggestions": [
            "What is Geographical Analysis tab?",
            "What components are used in frontend?",
            "List all tabs in STORMX",
        ],
    },
    {
        "id": "frontend_components",
        "title": "Frontend Components & Architecture",
        "category": "FRONTEND ARCHITECTURE",
        "keywords": [
            "components", "frontend components", "react components", "tsx files", "what files",
            "frontend architecture", "frontend structure", "ui components", "css files", "stylesheets",
        ],
        "summary": (
            "The STORMX frontend is a Next.js 16 (App Router + Turbopack) and React 19 TypeScript app. "
            "Heavy visualization components are dynamically imported with SSR disabled (next/dynamic) so "
            "Leaflet, CesiumJS, and Three.js only run in the browser."
        ),
        "highlights": [
            "page.tsx — Main shell, Mission Control dashboard, sidebar router & global live telemetry.",
            "layout.tsx — Root layout, metadata, site favicon (/stormx-logo.png) & SecureAccessGateway auth check.",
            "Globe3D.tsx — 3D CesiumJS Earth observatory with UTC/IST world clocks.",
            "WeatherMap.tsx — 2D Leaflet global weather map across 20 world cities.",
            "TornadoTracking.tsx — Live cyclones (NASA EONET), tornado warnings (NWS), isobars, CAPE & shear.",
            "StormObservatory.tsx — Three.js WebGPU/WebGL 3D procedural storm visualization.",
            "RadarSatellite.tsx — RainViewer animated radar, satellite imagery, AQI & heatmaps.",
            "GeographicalAnalysis.tsx — 10-layer heatmap observatory, wind rose, elevation transect & buffers.",
            "HistoricalArchive.tsx — ERA5 reanalysis time-series charts, heatmap matrix & DB vault sync.",
            "SimulationLab.tsx — Interactive Holland-profile vortex canvas & +2.5°C SST warming delta lab.",
            "GISLayerManager.tsx + GisLiveViewport.tsx — Layer toggles, live GeoJSON rendering & measure tools.",
            "StormxAssistant.tsx — Floating global AI Weather + Project Knowledge Agent with SVG charts.",
            "ChronometricDisplay.tsx & secureAccessGateway.tsx — UTC/IST clock UI & encrypted login gateway.",
        ],
        "details": {
            "Framework": "Next.js 16.4.6 + React 19.3.0 + TypeScript 5",
            "Styling": "Tailwind CSS 4 + mission-control.css + observatory-modules.css + stormx-assistant.css + gis-manager.css",
            "Branding": "Transparent 512×512 logo at frontend/public/stormx-logo.png",
        },
        "suggestions": [
            "What tech stack is used?",
            "What API endpoints are in backend?",
            "What is Geographical Analysis tab?",
        ],
    },
    {
        "id": "tech_stack",
        "title": "Full STORMX Technology Stack & Libraries",
        "category": "TECH STACK",
        "keywords": [
            "tech stack", "technologies", "libraries", "packages", "dependencies", "what framework",
            "what language", "tools used", "built with", "stack",
        ],
        "summary": (
            "STORMX uses a modern TypeScript + Python geospatial stack combining 2D/3D GPU rendering, "
            "REST API orchestration, relational/spatial storage, and open meteorological data feeds."
        ),
        "highlights": [
            "Frontend: Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS 4, ESLint 9.",
            "Mapping & 3D: Cesium 1.147.0, Leaflet 1.9.4, React-Leaflet 5.0, leaflet.heat 1.0.1, Three.js 0.187.0 (WebGPU/WebGL).",
            "Backend: Python 3.11, FastAPI 0.165, Uvicorn 0.55, HTTPX 0.29, Pydantic v2.",
            "Data & Geospatial DB: SQLAlchemy 2.1, GeoAlchemy2 0.21, Shapely 2.2, Alembic 1.20, PostgreSQL + Psycopg 3.",
        ],
        "details": {
            "API Style": "Versioned FastAPI REST (/api/v1/*)",
            "Charts": "Zero-bloat custom responsive SVG & HTML5 Canvas 2D",
            "Auth": "HTTP-only session cookie via /api/auth/login",
        },
        "suggestions": [
            "What components are used in frontend?",
            "What API endpoints are in backend?",
            "How does the database work?",
        ],
    },
    {
        "id": "backend_api",
        "title": "FastAPI Backend & API Endpoints (17 Routes)",
        "category": "BACKEND ARCHITECTURE",
        "keywords": [
            "backend", "api", "endpoints", "routes", "fastapi", "uvicorn", "swagger", "server",
            "backend architecture", "services", "python files",
        ],
        "summary": (
            "The FastAPI backend under backend/app/ owns all weather ingestion, normalization, "
            "geospatial math, historical archive proxying, analytical simulation, and the AI Weather "
            "Agent. Interactive Swagger docs are served at http://127.0.0.1:8000/docs."
        ),
        "highlights": [
            "System: GET / , GET /api/v1/health , GET /api/v1/system/info",
            "Weather: GET /api/v1/weather , /weather/normalized , /weather/save , /weather/history , POST /weather/grid",
            "Observatory: GET /observatory/stations , POST /weather/observatory-grid , GET /weather/archive",
            "Geospatial: GET /geospatial/distance , /bounding-box , /area-summary , /elevation-profile",
            "Simulation & AI: POST /api/v1/simulation/cyclone , POST /api/v1/assistant/query",
        ],
        "details": {
            "Endpoint Modules": "health.py, weather.py, geospatial.py, observatory.py, assistant.py",
            "Services": "open_meteo.py, normalizer.py, geospatial.py, persistence.py, forecast_persistence.py, ingestion.py, project_knowledge.py",
            "CORS": "Configured via STORMX_CORS_ORIGINS env var",
        },
        "suggestions": [
            "How does the database work?",
            "Where does weather data come from?",
            "How to run the project?",
        ],
    },
    {
        "id": "database",
        "title": "PostgreSQL Database, PostGIS & Ingestion Loop",
        "category": "DATA PERSISTENCE",
        "keywords": [
            "database", "postgres", "postgresql", "postgis", "sqlalchemy", "geoalchemy", "alembic",
            "models", "tables", "ingestion", "migrations", "db", "storage",
        ],
        "summary": (
            "STORMX uses PostgreSQL with GeoAlchemy2 Geography(POINT, srid=4326) and SQLAlchemy 2.1 ORM "
            "for optional observation and forecast persistence. Live weather, heatmaps, archive reanalysis, "
            "and AI queries all work even when PostgreSQL is not configured (DB_PASSWORD left blank)."
        ),
        "highlights": [
            "Location model — stores station name, country, timezone, and WGS84 POINT coordinates.",
            "WeatherObservation model — stores timestamped temp, feels like, humidity, pressure, wind, rain, WMO code & raw JSONB.",
            "WeatherForecast model — stores hourly forecasts with precipitation probability, wind, code & JSONB payload.",
            "Automated background loop (services/ingestion.py) runs every 300s on FastAPI lifespan startup.",
            "Alembic configured under backend/alembic/ with safe table filtering.",
        ],
        "details": {
            "Models File": "backend/app/models.py",
            "DB Config": "backend/app/core/database.py (env: DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD)",
            "Optional Mode": "Returns HTTP 503 only on DB routes if DB_PASSWORD is blank",
        },
        "suggestions": [
            "What API endpoints are in backend?",
            "How to run the project?",
            "What is Historical Archive tab?",
        ],
    },
    {
        "id": "heatmaps",
        "title": "All Heatmaps Available in STORMX (10+ Layers)",
        "category": "VISUALIZATION ENGINE",
        "keywords": [
            "heatmap", "heatmaps", "heat map", "layers", "what heatmaps", "types of heatmap",
            "color ramp", "interpolation", "overlay",
        ],
        "summary": (
            "STORMX renders real-time, smooth bilinear-interpolated HTML5 Canvas heatmaps directly over "
            "interactive Leaflet maps using scientific color ramps, adjustable opacity, and live pixel probing."
        ),
        "highlights": [
            "10 Observatory Heatmaps (Tab 07): Temperature (°C), Heat Index (°C), Rainfall (mm), Wind Speed (km/h), Humidity (%), MSLP Pressure (hPa), Cloud Cover (%), Topography/Elevation (m), UV/Solar Index, and Air Quality (US AQI).",
            "Radar & Satellite Heatmaps (Tab 06): Temperature, Rainfall, Wind + RainViewer live radar frames.",
            "Convective & Pressure Fields (Tabs 03/04): Isobar contours, MSLP band, CAPE & Wind Shear hotspots.",
            "Simulation Lab Canvas Fields (Tab 09): Wind Vortex, Pressure Depression, Spiral Rainbands, Storm Surge & SST Energy.",
            "Archive Calendar Matrix (Tab 08): Daily temporal heatmap across Temp, Rain, Wind, Humidity & Solar.",
        ],
        "details": {
            "Rendering Method": "Bilinear RGBA HTML5 Canvas → Leaflet ImageOverlay",
            "Grid Resolution": "63-point live sampling grid (7×9 viewport cells)",
            "Export Formats": "CSV and GeoJSON FeatureCollection",
        },
        "suggestions": [
            "What is Geographical Analysis tab?",
            "What is Simulation Lab tab?",
            "Where does weather data come from?",
        ],
    },
    {
        "id": "data_sources",
        "title": "Live Data Sources & Transparency Policy",
        "category": "DATA INTEGRITY",
        "keywords": [
            "data source", "data sources", "where does data come", "api provider", "open-meteo",
            "nasa eonet", "nws", "rainviewer", "wttr", "is data real", "is simulation data real", "real or fake",
        ],
        "summary": (
            "All live modules in STORMX use free, real-time public meteorological APIs with zero fake "
            "data disguised as observations. Simulated or analytical views are explicitly badged 'SIMULATION'."
        ),
        "highlights": [
            "Open-Meteo Forecast & Geocoding API — Live weather, grids, UV, solar, elevation & city lookup.",
            "Open-Meteo ERA5 Historical Archive API — Daily past climate reanalysis (Tab 08).",
            "Open-Meteo Air Quality API — Live US/EU AQI, PM2.5, PM10, O₃, NO₂, SO₂, CO.",
            "wttr.in JSON API — Automatic live backup feed inside AI Agent if Open-Meteo rate-limits (429).",
            "NASA EONET — Live tropical cyclones (Tab 03); US NWS Alerts — Live tornado warnings (Tab 04).",
            "RainViewer — Live animated precipitation radar tiles (Tab 06); Esri/OSM — Map basemaps.",
        ],
        "details": {
            "Live Modules": "Tabs 00, 01, 02, 03, 04, 06, 07, 08, 10 + AI Agent",
            "Simulated Modules": "Tab 05 (Storm Observatory 3D) & Tab 09 (Simulation Lab)",
        },
        "suggestions": [
            "What is Simulation Lab tab?",
            "How does the chatbot work?",
            "Weather at Mumbai",
        ],
    },
    {
        "id": "how_to_run",
        "title": "How to Run STORMX Locally",
        "category": "SETUP & OPERATIONS",
        "keywords": [
            "how to run", "start server", "install", "setup", "localhost", "port 3000", "port 8000",
            "run backend", "run frontend", "deploy", "build", "env",
        ],
        "summary": (
            "STORMX runs as two services: the FastAPI backend on port 8000 and the Next.js 16 frontend "
            "on port 3000. Copy .env.example files for both services; PostgreSQL is optional for live weather."
        ),
        "highlights": [
            "Backend: cd backend → activate venv → pip install -r requirements.txt → uvicorn app.main:app --reload",
            "Frontend: cd frontend → npm install → npm run dev → open http://localhost:3000",
            "API Swagger Docs: http://127.0.0.1:8000/docs",
            "Production build check: cd frontend → npm run build (Next.js Turbopack).",
        ],
        "details": {
            "Frontend Env": "NEXT_PUBLIC_STORMX_API_URL, NEXT_PUBLIC_CESIUM_ION_TOKEN",
            "Backend Env": "DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, STORMX_CORS_ORIGINS",
        },
        "suggestions": [
            "What API endpoints are in backend?",
            "How does the database work?",
            "What is STORMX?",
        ],
    },
    {
        "id": "security",
        "title": "Security Access Gateway & Auth",
        "category": "SECURITY",
        "keywords": [
            "security", "login", "auth", "authentication", "password", "gateway", "secure access", "cookie",
        ],
        "summary": (
            "Before loading the workstation, layout.tsx verifies an HTTP-only session cookie via "
            "lib/auth.ts. Unauthenticated visitors see the Secure Access Gateway login screen featuring "
            "the glowing STORMX logo and encrypted credential check against POST /api/auth/login."
        ),
        "highlights": [
            "Session verification happens server-side in frontend/app/layout.tsx.",
            "Login endpoint lives at frontend/app/api/auth/login/route.ts.",
            "Plays subtle Web Audio feedback on invalid credential attempt.",
            "All database credentials and secrets stay in local .env files excluded by .gitignore.",
        ],
        "details": {
            "Gateway Component": "frontend/app/components/secureAccessGateway.tsx",
            "Auth Helper": "frontend/lib/auth.ts",
            "Stylesheet": "frontend/app/components/secure-access-gateway.css",
        },
        "suggestions": [
            "What components are used in frontend?",
            "How to run the project?",
            "List all tabs in STORMX",
        ],
    },
    {
        "id": "chatbot_info",
        "title": "STORMX AI Weather & Project Agent",
        "category": "AI AGENT",
        "keywords": [
            "chatbot", "ai agent", "assistant", "how do you work", "what can you do",
            "your capabilities", "help", "who are you",
        ],
        "summary": (
            "I'm the STORMX AI Agent — a dual-mode assistant combining live global meteorological "
            "intelligence with deep built-in knowledge of the entire STORMX codebase, tabs, architecture, "
            "heatmaps, components, and APIs."
        ),
        "highlights": [
            "Ask about ANY city worldwide: 'What is weather condition at New York?' or 'Mumbai weather'.",
            "Compare two cities side by side: 'Compare Mumbai vs London'.",
            "Check air quality & forecasts: 'Air quality in Delhi' or '7-day forecast for Tokyo'.",
            "Ask ANY project question: 'What is Simulation Lab tab?', 'What components are used in frontend?', 'List all tabs', 'What heatmaps are available?', or 'What API endpoints exist?'.",
        ],
        "details": {
            "Frontend UI": "frontend/app/components/StormxAssistant.tsx",
            "Backend Engine": "backend/app/api/v1/endpoints/assistant.py + services/project_knowledge.py",
            "Weather Sources": "Open-Meteo Live + Air Quality (with wttr.in backup)",
        },
        "suggestions": [
            "List all tabs in STORMX",
            "What is Simulation Lab tab?",
            "What is weather condition at New York?",
            "Compare Mumbai vs London",
        ],
    },
]

# Extra guard phrases that strongly indicate a project/tab/code question rather than a city name
PROJECT_SIGNAL_WORDS = {
    "stormx", "tab", "tabs", "module", "modules", "workspace", "workspaces",
    "component", "components", "frontend", "backend", "api", "endpoint", "endpoints",
    "route", "routes", "database", "postgres", "postgresql", "postgis", "alembic",
    "sqlalchemy", "geoalchemy", "fastapi", "uvicorn", "nextjs", "next.js", "react",
    "typescript", "tailwind", "cesium", "leaflet", "threejs", "three.js", "webgpu",
    "heatmap", "heatmaps", "stack", "tech", "framework", "library", "libraries",
    "package", "packages", "dependency", "dependencies", "architecture", "file", "files",
    "css", "stylesheet", "simulation lab", "storm observatory", "geographical analysis",
    "historical archive", "gis layer", "mission control", "global explorer",
    "radar & satellite", "radar and satellite", "cyclone tracking", "tornado tracking",
    "weather map", "project", "github", "repo", "repository", "rohan", "author",
    "how to run", "setup", "install", "login", "gateway", "auth", "chatbot",
    "data source", "data sources", "open-meteo", "rainviewer", "eonet", "nws",
    "ingestion", "migration", "holland", "transect", "wind rose", "bounding box",
    "who are you", "what can you do", "help", "real or fake", "logo",
}


def answer_project_question(message: str) -> dict[str, Any] | None:
    """
    Match natural-language questions about the STORMX project, tabs, frontend
    components, backend APIs, heatmaps, database, or architecture.
    Returns None when the query appears to be about live weather for a place.
    """
    lower = message.lower().strip()
    lower = re.sub(r"[?!.,;:()\"']+", " ", lower)
    lower = re.sub(r"\s+", " ", lower)

    # Check if user explicitly asks live weather for a place (unless asking about a tab)
    has_tab_word = any(
        w in lower
        for w in [
            "tab", "module", "component", "frontend", "backend", "api", "endpoint",
            "stack", "database", "postgres", "alembic", "fastapi", "architecture",
            "project", "stormx", "run", "setup", "install", "github", "author",
            "heatmap", "source", "security", "login", "gateway", "all tabs",
            "how does", "explain ", "mission control", "global explorer",
            "simulation lab", "storm observatory", "geographical analysis",
            "historical archive", "gis layer", "cyclone tracking", "tornado tracking",
            "radar & satellite", "radar and satellite", "weather map", "2d weather",
        ]
    )

    if re.fullmatch(r"(hi|hello|hey|help|who are you|what can you do|commands|guide|menu)", lower):
        entry = next(e for e in KNOWLEDGE_ENTRIES if e["id"] == "chatbot_info")
        return {
            "intent": "project_info",
            "reply": entry["summary"],
            "highlights": entry["highlights"],
            "project_card": {
                "title": entry["title"],
                "category": entry["category"],
                "details": entry["details"],
            },
            "suggestions": entry["suggestions"],
        }

    # Score every knowledge entry
    best_entry: dict[str, Any] | None = None
    best_score = 0

    for entry in KNOWLEDGE_ENTRIES:
        score = 0
        for kw in entry["keywords"]:
            if kw in lower:
                # Longer exact phrase match gets stronger weight
                score += 10 + len(kw.split()) * 4
        if score > best_score:
            best_score = score
            best_entry = entry

    # Require a solid match OR strong project signal
    if best_entry and best_score >= 14:
        return {
            "intent": "project_info",
            "reply": best_entry["summary"],
            "highlights": best_entry["highlights"],
            "project_card": {
                "title": best_entry["title"],
                "category": best_entry["category"],
                "details": best_entry["details"],
            },
            "suggestions": best_entry["suggestions"],
        }

    # Fallback: if strong project signal word appears without specific match, give overview
    if has_tab_word and any(sig in lower for sig in PROJECT_SIGNAL_WORDS):
        overview = KNOWLEDGE_ENTRIES[0]
        return {
            "intent": "project_info",
            "reply": overview["summary"],
            "highlights": overview["highlights"],
            "project_card": {
                "title": overview["title"],
                "category": overview["category"],
                "details": overview["details"],
            },
            "suggestions": overview["suggestions"],
        }

    return None
