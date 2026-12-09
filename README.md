# STORMX — Geospatial Weather Intelligence Platform

<p align="center">
  <strong>A geospatial command environment for exploring weather, atmospheric systems, and severe-storm activity.</strong>
</p>

<p align="center">
  <em>Interactive mapping · 3D visualization · Meteorological data · Geospatial analytics</em>
</p>

---

## Overview

STORMX is an advanced global meteorological intelligence and geospatial analysis platform designed to monitor, visualize and investigate atmospheric phenomena across the world. It combines the analytical depth and operational interface philosophy of classic meteorological and military command workstations with modern interactive mapping, high-performance 3D graphics and scientific data visualization. From detailed geographical intelligence views, storm tracking and atmospheric analysis to historical weather data and predictive modelling, STORMX aims to transform complex meteorological information into an immersive, highly detailed operational environment.

The project is developed as a modular platform: the frontend provides the mission-control experience, while the FastAPI backend provides live weather-data services and the foundation for persistence and future analytical capabilities.

## Platform modules

The application is organized around the following workspaces:

| Workspace | Purpose |
|---|---|
| Mission Control | Central operational dashboard |
| Global Explorer | 3D globe and global geographic exploration |
| 2D Weather Map | Interactive map-based weather exploration |
| Cyclone Tracking | Workspace for tropical cyclone monitoring |
| Tornado Tracking | Workspace for tornado-related monitoring |
| Storm Observatory | Immersive 3D atmospheric visualization |
| Radar & Satellite | Weather-imagery workspace |
| Geographical Analysis | Geographic and spatial analysis |
| Historical Archive | Historical weather-data workspace |
| Simulation Lab | Experimental modelling and simulation workspace |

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

Live current conditions are available through `GET /api/v1/weather`; the map heatmap uses `POST /api/v1/weather/grid` for coordinate batches.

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

## Configuration and security

- Keep database credentials and other secrets in local environment files.
- Do not commit `.env` files, access passwords, API keys, or private tokens.
- Configure production secrets through the deployment platform's environment-variable settings.
- The frontend and backend are separate services and must both be configured for the full-stack development environment.

## Current development status

STORMX is under active development. The 2D Weather Map and Radar & Satellite current-weather/heatmap requests are routed through the FastAPI backend to Open-Meteo. The database remains optional for live weather display; persistence, historical archives, additional provider integrations and ML workflows will be added incrementally.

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
