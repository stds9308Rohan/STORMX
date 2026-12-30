# STORMX — Geospatial Weather Intelligence Platform
STORMX Logo

<p align="center">
  <strong>A geospatial command environment for exploring weather, atmospheric systems, and severe-storm activity.</strong>
</p>

<p align="center">
  <em>Interactive mapping · 3D visualization · Meteorological data · Geospatial analytics</em>
</p>

## Live production deployment

| Service | Platform | Live URL |
|---|---|---|
| **Frontend (Next.js)** | Vercel | https://stormx-app.vercel.app |
| **Backend API (FastAPI)** | Render | https://stormx-backend.onrender.com |
| **API Health Check** | Render | https://stormx-backend.onrender.com/api/v1/health |
| **Interactive API Docs** | Render | https://stormx-backend.onrender.com/docs |
| **Database (PostgreSQL + PostGIS)** | Render Managed Postgres | Connected securely via `DATABASE_URL` |

---

## Overview

STORMX is an advanced global meteorological intelligence and geospatial analysis platform designed to monitor, visualize and investigate atmospheric phenomena across the world. It combines the analytical depth and operational interface philosophy of classic meteorological and military command workstations with modern interactive mapping, high-performance 3D graphics and scientific data visualization. From detailed geographical intelligence views, storm tracking and atmospheric analysis to historical weather data and predictive modelling, STORMX aims to transform complex meteorological information into an immersive, highly detailed operational environment.

The project is developed as a modular platform: the frontend provides the mission-control experience, while the FastAPI backend provides live weather-data services and the foundation for persistence and future analytical capabilities.

## Platform modules

The application is organized around the following workspaces:

| Workspace | Purpose | Status |
|---|---|---|
| Mission Control | Central operational dashboard with live weather & health telemetry | Live |
| Global Explorer | 3D Cesium Earth globe and global geographic exploration | Live |
| 2D Weather Map | Interactive Leaflet weather map with live observations & layers | Live |
| Cyclone Tracking | Live tropical cyclones (NASA EONET), storm tracks & isobars | Live |
| Tornado Tracking | Severe tornado alerts (NWS), CAPE, wind shear & pressure field | Live |
| Storm Observatory | Immersive Three.js WebGPU/WebGL 3D atmospheric visualization | Simulation |
| Radar & Satellite | RainViewer radar playback, satellite imagery & weather heatmaps | Live |
| Geographical Analysis | 10-layer heatmap observatory, wind vectors, elevation transect & buffers | Live |
| Historical Archive | Open-Meteo ERA5 reanalysis archive, climate matrix & DB vault sync | Live |
| Simulation Lab | Holland-profile vortex simulator, rainband canvas & SST warming delta | Simulation |
| GIS Layer Manager | Live Leaflet GIS viewport, GeoJSON import/rendering & measure tools | Live |

> **Development note:** The platform is actively under development. The availability and data depth of individual workspaces may vary; some screens and analytical capabilities are still being implemented.

## Technology stack

### Frontend
- **Next.js 16** — application framework
- **React 19** — user interface
- **TypeScript** — application logic and type safety
- **Tailwind CSS 4** — styling
- **Cesium** — 3D geospatial globe
- **Leaflet / React Leaflet** — interactive 2D maps
- **Three.js** — 3D graphics and visualization

### Backend
- **Python** — backend runtime
- **FastAPI** — REST API framework
- **Uvicorn** — ASGI development server
- **SQLAlchemy** — database toolkit and ORM
- **GeoAlchemy2** — geospatial database integration
- **Shapely** — geometric operations

### Database
- **PostgreSQL** — relational data storage
- **Psycopg 3** — PostgreSQL driver

## Architecture

```text
STORMX/
├── frontend/                 # Next.js application
│   ├── app/                  # Routes, pages and API handlers
│   ├── components/           # UI, maps and visualization components
│   ├── public/               # Static assets
│   └── package.json
│
├── backend/                  # FastAPI application
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/           # Versioned API routes
│   │   ├── core/             # Core configuration and database
│   │   └── main.py           # FastAPI entry point
│   ├── requirements.txt
│   └── .env                  # Local environment variables (not committed)
│
└── README.md
```

*Directory details may evolve as the project develops.*

## Getting started

### Prerequisites

Install the following before running STORMX:

- Node.js and npm
- Python 3.11 or a compatible version
- Git
- PostgreSQL (optional for live weather; required for persistence features)

### 1. Clone the repository

```bash
git clone https://github.com/stds9308Rohan/STORMX.git
cd STORMX
```

### 2. Configure the backend

Open a terminal in the repository root:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy the example environment file:

```powershell
Copy-Item .env.example .env
```

For live weather endpoints, PostgreSQL is optional: leave `DB_PASSWORD` blank. Database-backed endpoints will report unavailable until PostgreSQL is configured. To enable persistence, set the database credentials in `backend/.env` and create the configured database.

Start the API:

```powershell
uvicorn app.main:app --reload
```

The backend root endpoint is available at:

- http://127.0.0.1:8000/
- Health: http://127.0.0.1:8000/api/v1/health
- Interactive API documentation: http://127.0.0.1:8000/docs

Live current conditions are available through `GET /api/v1/weather`; the map heatmap uses `POST /api/v1/weather/grid` and the 10-layer observatory uses `POST /api/v1/weather/observatory-grid`. Additional observatory endpoints include:

- `GET /api/v1/observatory/stations` — global benchmark observatory stations
- `GET /api/v1/weather/archive` — Open-Meteo Historical Reanalysis archive & summary metrics
- `GET /api/v1/weather/history` — stored PostgreSQL observation history
- `GET /api/v1/geospatial/distance` — great-circle distance and bearing
- `GET /api/v1/geospatial/bounding-box` — geographic bounding box
- `GET /api/v1/geospatial/area-summary` — spherical cap area, perimeter, and cardinal bounds
- `GET /api/v1/geospatial/elevation-profile` — great-circle terrain elevation transect
- `POST /api/v1/simulation/cyclone` — analytical Holland-profile cyclone simulation

### 3. Configure the frontend

Open a second terminal:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

The example config points the browser to `http://127.0.0.1:8000/api/v1`. Change `NEXT_PUBLIC_STORMX_API_URL` in `frontend/.env.local` if your backend runs elsewhere. Restart Next.js after changing environment variables.

Open **http://localhost:3000** in your browser.

### Production build

From the `frontend/` directory:

```bash
npm run build
npm run start
```

## Production deployment guide (Render + Vercel)

### Backend & Database (Render Blueprint)

The repository includes [`render.yaml`](render.yaml) to provision:
- **`stormx-db`** — Managed PostgreSQL database (PostGIS enabled via Alembic migration `0001_initial_schema`)
- **`stormx-backend`** — FastAPI web service (`rootDir: backend`, Python `3.11.9`)

Start command runs migrations automatically before serving traffic:

```bash
alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

Required Render environment variables:
- `DATABASE_URL` — auto-injected from `stormx-db` (`postgres://` and `postgresql://` are normalized to `postgresql+psycopg://`)
- `STORMX_CORS_ORIGINS` — exact frontend origin(s), comma-separated, no trailing slash (e.g., `https://stormx-app.vercel.app`)
- `PYTHON_VERSION` — `3.11.9`

> **Note:** Render's free PostgreSQL tier expires after 30 days. Upgrade `stormx-db` to a paid plan for permanent database persistence. Render free web services may cold-start after inactivity.

### Frontend (Vercel)

Import the repository into Vercel with:
- **Root Directory:** `frontend`
- **Framework Preset:** `Next.js`

Required Vercel environment variables (Production):
- `NEXT_PUBLIC_STORMX_API_URL` (`Config`) — `https://stormx-backend.onrender.com/api/v1` (no trailing slash)
- `NEXT_PUBLIC_CESIUM_ION_TOKEN` (`Config`) — Cesium ion token for the 3D Global Explorer globe
- `STORMX_ACCESS_PASSWORD` (`Secret`) — password for the Secure Access Gateway
- `STORMX_SESSION_SECRET` (`Secret`) — random string of at least 32 characters

After changing `NEXT_PUBLIC_*` variables in Vercel, trigger a redeploy (without build cache) so the updated values are baked into the client bundle.

## Configuration and security

- Keep database credentials and other secrets in local environment files.
- Do not commit `.env` files, access passwords, API keys, or private tokens.
- Configure production secrets through the deployment platform's environment-variable settings.
- The frontend and backend are separate services and must both be configured for the full-stack development environment.

## Current development status

All 10 STORMX operational workspaces are implemented and wired into Mission Control. Live weather, radar/satellite, cyclone/tornado tracking, multi-layer geographical heatmaps, geodesic elevation profiling, and historical climate reanalysis run end-to-end through the FastAPI backend (with graceful direct-feed fallbacks when PostgreSQL or the local API server is not configured). The Storm Observatory 3D viewer and Simulation Lab are explicitly labelled as `SIMULATION` mode.

## Project direction

The longer-term direction is to develop STORMX into a unified geospatial weather intelligence environment, with capabilities such as:

- Live and historical meteorological data integration
- Geospatial weather layers and atmospheric visualization
- Cyclone and severe-weather monitoring
- Spatial analysis and data persistence
- Forecasting and machine-learning-assisted analysis
- Interactive simulations and operational dashboards

These are development goals, not a claim that every capability is currently available.

## Contributing

STORMX is currently a personal development project. Suggestions, bug reports, and constructive feedback are welcome through GitHub Issues.

## Author

**Rohan Naik**  
GitHub: [@stds9308Rohan](https://github.com/stds9308Rohan)

---

<p align="center">
  <strong>STORMX</strong><br/>
  <em>Observe the atmosphere. Explore the planet. Understand the storm.</em>
</p>
