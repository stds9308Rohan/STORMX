
"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import "./mission-control.css";

const WeatherMap = dynamic(
  () => import("./components/WeatherMap"),
  { ssr: false }
);

const Globe3D = dynamic(
  () => import("./components/Globe3D"),
  { ssr: false }
);

const StormObservatory = dynamic(
  () => import("./components/StormObservatory"),
  { ssr: false }
);

const GISLayerManager = dynamic(
  () => import("./components/GISLayerManager"),
  { ssr: false }
);
const RadarSatellite = dynamic(
  () => import("./components/RadarSatellite"),
  { ssr: false }
);

const TornadoTracking = dynamic(
  () => import("./components/TornadoTracking"),
  { ssr: false }
);

const GeographicalAnalysis = dynamic(
  () => import("./components/GeographicalAnalysis"),
  { ssr: false }
);

const HistoricalArchive = dynamic(
  () => import("./components/HistoricalArchive"),
  { ssr: false }
);

const SimulationLab = dynamic(
  () => import("./components/SimulationLab"),
  { ssr: false }
);

const StormxAssistant = dynamic(
  () => import("./components/StormxAssistant"),
  { ssr: false }
);
const navigation = [
  ["01", "GLOBAL EXPLORER"],
  ["02", "2D WEATHER MAP"],
  ["03", "CYCLONE TRACKING"],
  ["04", "TORNADO TRACKING"],
  ["05", "STORM OBSERVATORY"],
  ["06", "RADAR & SATELLITE"],
  ["07", "GEOGRAPHICAL ANALYSIS"],
  ["08", "HISTORICAL ARCHIVE"],
  ["09", "SIMULATION LAB"],
  ["10", "GIS LAYER MANAGER"],
];

const modules = [
  {
    code: "01",
    name: "GLOBAL EXPLORER",
    description: "Interactive 3D Earth and global geographical visualization.",
    status: "AVAILABLE",
    available: true,
    target: "GLOBAL EXPLORER",
  },
  {
    code: "02",
    name: "2D WEATHER MAP",
    description: "Geographical weather monitoring and atmospheric layers.",
    status: "AVAILABLE",
    available: true,
    target: "2D WEATHER MAP",
  },
  {
    code: "03",
    name: "CYCLONE TRACKING",
    description: "Live tropical cyclones, storm tracks, isobars and pressure centers.",
    status: "LIVE FEED",
    available: true,
    target: "CYCLONE TRACKING",
  },
  {
    code: "04",
    name: "TORNADO TRACKING",
    description: "Severe tornado alerts, CAPE, wind shear and convective monitoring.",
    status: "LIVE FEED",
    available: true,
    target: "TORNADO TRACKING",
  },
  {
    code: "05",
    name: "STORM OBSERVATORY",
    description: "Dedicated 3D atmospheric and storm visualization.",
    status: "AVAILABLE",
    available: true,
    target: "STORM OBSERVATORY",
  },
  {
    code: "06",
    name: "RADAR & SATELLITE",
    description: "Weather radar playback, satellite imagery and live heatmaps.",
    status: "LIVE FEED",
    available: true,
    target: "RADAR & SATELLITE",
  },
  {
    code: "07",
    name: "GEOGRAPHICAL ANALYSIS",
    description: "10-layer heatmap observatory, wind vectors, elevation transects & buffers.",
    status: "LIVE FEED",
    available: true,
    target: "GEOGRAPHICAL ANALYSIS",
  },
  {
    code: "08",
    name: "HISTORICAL ARCHIVE",
    description: "Long-term reanalysis records, climate heatmap matrix & CSV/JSON export.",
    status: "AVAILABLE",
    available: true,
    target: "HISTORICAL ARCHIVE",
  },
  {
    code: "09",
    name: "SIMULATION LAB",
    description: "Interactive Holland-profile vortex simulator & SST warming scenarios.",
    status: "SIMULATION",
    available: true,
    target: "SIMULATION LAB",
  },
  {
    code: "10",
    name: "GIS LAYER MANAGER",
    description: "Spatial datasets, live GeoJSON layers, heatmaps and measure tools.",
    status: "AVAILABLE",
    available: true,
    target: "GIS LAYER MANAGER",
  },
];
type CurrentWeather = {
  time?: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  precipitation: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  surface_pressure: number;
  weather_code: number;
};
function MissionControl({
  onNavigate,
}: {
  onNavigate: (target: string) => void;
}) {  const [weather, setWeather] = useState<CurrentWeather | null>(null);
  const [weatherStatus, setWeatherStatus] = useState("CONNECTING");
  const [dbStatus, setDbStatus] = useState("CHECKING");

  useEffect(() => {
    let active = true;

    const fetchWeather = async () => {
      try {
        const apiBase = (
          process.env.NEXT_PUBLIC_STORMX_API_URL ||
          "http://127.0.0.1:8000/api/v1"
        ).replace(/\/$/, "");

        try {
          const hRes = await fetch(`${apiBase}/health`, { cache: "no-store" });
          if (hRes.ok && active) {
            const hj = await hRes.json();
            setDbStatus(
              hj.database === "connected"
                ? "CONNECTED"
                : hj.database === "not_configured"
                ? "OPTIONAL"
                : "DISCONNECTED"
            );
          } else if (active) {
            setDbStatus("OFFLINE");
          }
        } catch {
          if (active) setDbStatus("OFFLINE");
        }

        const response = await fetch(
          `${apiBase}/weather?latitude=19.2183&longitude=73.0868&forecast_days=1&timezone=Asia%2FKolkata`,
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Weather API request failed");
        }

        const payload = await response.json();

        if (payload.status !== "success" || !payload.data?.current) {
          throw new Error("Invalid weather response");
        }

        if (active) {
          setWeather(payload.data.current);
          setWeatherStatus("LIVE");
        }
      } catch {
        if (active) {
          setWeatherStatus("OFFLINE");
        }
      }
    };

    fetchWeather();

    const refreshInterval = window.setInterval(fetchWeather, 300000);

    return () => {
      active = false;
      window.clearInterval(refreshInterval);
    };
  }, []);
  return (
    <main className="mc-shell">
      <div className="mc-topline" />

      <header className="mc-header">
        <div className="mc-brand">
          <div className="mc-brand-mark">
            <img
              src="/stormx-logo.png"
              alt="STORMX Logo"
              className="mc-brand-logo"
            />
          </div>

          <div>
            <h1 className="mc-brand-name">STORMX</h1>
            <div className="mc-brand-subtitle">
              GEOSPATIAL WEATHER INTELLIGENCE PLATFORM
            </div>
          </div>
        </div>

        <div className="mc-header-right">
          <div className="mc-status">
            <span className="mc-status-dot" />
            WORKSTATION ONLINE
          </div>

          <div className="mc-header-tag">MISSION CONTROL / 01</div>
          <div className="mc-header-tag">
  DATA MODE: {weatherStatus === "LIVE" ? "LIVE FEED" : "CONNECTING"}
</div>
        </div>
      </header>

      <div className="mc-layout">
        <aside className="mc-sidebar">
          <div className="mc-side-label">COMMAND INTERFACE</div>

          <div className="mc-nav">
            <button
              className="mc-nav-item active"
              onClick={() => onNavigate("MISSION CONTROL")}
            >
              <span className="mc-nav-code">00</span>
              MISSION CONTROL
            </button>

            {navigation.map(([number, label]) => (
              <button
                key={number}
                className="mc-nav-item"
                onClick={() => onNavigate(label)}
              >
                <span className="mc-nav-code">{number}</span>
                {label}
              </button>
            ))}
          </div>

          <div className="mc-sidebar-card">
            <div className="mc-sidebar-card-title">
              SYSTEM DIAGNOSTICS
            </div>

            <div className="mc-system-row">
  <span>INTERFACE</span>
  <strong>ONLINE</strong>
</div>

<div className="mc-system-row">
  <span>3D ENGINE</span>
  <strong>READY</strong>
</div>

<div className="mc-system-row">
  <span>WEATHER API</span>
  <strong style={{ color: weatherStatus === "LIVE" ? "var(--mc-green)" : "var(--mc-orange)" }}>
    {weatherStatus}
  </strong>
</div>

<div className="mc-system-row">
  <span>ML BACKEND</span>
  <strong>NOT DEPLOYED</strong>
</div>

<div className="mc-system-row">
  <span>DATABASE</span>
  <strong
    style={{
      color:
        dbStatus === "CONNECTED"
          ? "var(--mc-green)"
          : dbStatus === "OPTIONAL"
          ? "var(--mc-cyan)"
          : "var(--mc-orange)",
    }}
  >
    {dbStatus}
  </strong>
</div>
          </div>
        </aside>

        <section className="mc-main">
          <div className="mc-page-heading">
            <div>
              <div className="mc-eyebrow">
                STORMX / CENTRAL OPERATIONS
              </div>

              <h2 className="mc-title">
                MISSION CONTROL
              </h2>

              <p className="mc-description">
                Geospatial intelligence, atmospheric analytics
                and predictive research workstation.
              </p>
            </div>

            <div className="mc-clock">
              SYSTEM / READY
            </div>
          </div>

          <div className="mc-metrics">
  <div className="mc-metric">
    <div className="mc-metric-label">ACTIVE CYCLONES</div>
    <div className="mc-metric-value">--</div>
    <div className="mc-metric-foot">Official tracking feed pending</div>
  </div>

  <div className="mc-metric">
    <div className="mc-metric-label">CURRENT TEMPERATURE</div>
    <div className="mc-metric-value">
      {weather ? `${weather.temperature_2m}°C` : "--"}
    </div>
    <div className="mc-metric-foot">
      {weather ? "Live observation / STORMX API" : "Waiting for weather feed"}
    </div>
  </div>

  <div className="mc-metric">
    <div className="mc-metric-label">ML MODEL STATUS</div>
    <div className="mc-metric-value">OFF</div>
    <div className="mc-metric-foot">No trained model connected</div>
  </div>

  <div className="mc-metric">
    <div className="mc-metric-label">WEATHER API</div>
    <div className="mc-metric-value">{weatherStatus}</div>
    <div className="mc-metric-foot">
      {weather ? `Last observation: ${weather.time ?? "Available"}` : "Backend connection"}
    </div>
  </div>
</div>

          <div className="mc-content-grid">
            <section className="mc-panel">
              <div className="mc-panel-header">
                <div className="mc-panel-title">
                  INTELLIGENCE MODULES
                </div>

                <span className="mc-panel-tag">
                  WORKSPACE DIRECTORY
                </span>
              </div>

              <div className="mc-panel-body">
                <div className="mc-module-grid">
                  {modules.map((module) => (
                    <button
                      key={module.code}
                      type="button"
                      className="mc-module"
                      onClick={() => {
                        if (module.available || module.target) {
                          onNavigate(module.target);
                        }
                      }}
                      disabled={!module.available && !module.target}
                      style={{
                        textAlign: "left",
                        color: "inherit",
                        font: "inherit",
                        cursor:
                          module.available || module.target
                            ? "pointer"
                            : "default",
                      }}
                    >
                      <div className="mc-module-code">
                        MODULE / {module.code}
                      </div>

                      <div className="mc-module-name">
                        {module.name}
                      </div>

                      <div className="mc-module-description">
                        {module.description}
                      </div>

                      <span
                        className="mc-module-status"
                        style={{
                          color: module.available
                            ? "var(--mc-green)"
                            : "var(--mc-orange)",
                        }}
                      >
                        {module.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <div>
              <section className="mc-panel">
                <div className="mc-panel-header">
                  <div className="mc-panel-title">
                    SYSTEM ACTIVITY
                  </div>

                  <span className="mc-panel-tag">
                    INITIALIZATION LOG
                  </span>
                </div>

                <div className="mc-panel-body">
                  <div className="mc-feed">
                    <div className="mc-feed-item">
                      <span className="mc-feed-dot" />
                      <div className="mc-feed-text">
                        STORMX Mission Control initialized.
                        <span className="mc-feed-time">
                          SYSTEM / ONLINE
                        </span>
                      </div>
                    </div>

                    <div className="mc-feed-item">
                      <span className="mc-feed-dot" />
                      <div className="mc-feed-text">
                        Central workstation interface loaded.
                        <span className="mc-feed-time">
                          INTERFACE / READY
                        </span>
                      </div>
                    </div>

                    <div className="mc-feed-item">
                      <span className="mc-feed-dot" />
                      <div className="mc-feed-text">
                        Existing observatory modules registered.
                        <span className="mc-feed-time">
                          CESIUM / LEAFLET / THREE.JS
                        </span>
                      </div>
                    </div>

                    <div className="mc-feed-item">
                      <span className="mc-feed-dot" />
                      <div className="mc-feed-text">
                        Live weather feed connected through STORMX backend.
                        <span className="mc-feed-time">
                          WEATHER API / LIVE
                        </span>
                      </div>
                    </div>

                    <div className="mc-feed-item">
                      <span className="mc-feed-dot" />
                      <div className="mc-feed-text">
                        Machine learning models not yet deployed.
                        <span className="mc-feed-time">
                          ML ENGINE / NOT CONNECTED
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="mc-panel" style={{ marginTop: 15 }}>
                <div className="mc-panel-header">
                  <div className="mc-panel-title">
                    PLATFORM ARCHITECTURE
                  </div>
                </div>

                <div className="mc-panel-body">
                  {[
                    ["DATA INGESTION", "ACTIVE"],
                    ["HEATMAP ENGINE", "LIVE (10 LAYERS)"],
                    ["SPATIAL ANALYTICS", "ACTIVE"],
                    ["ARCHIVE REANALYSIS", "ACTIVE"],
                    ["VORTEX SIMULATION", "READY"],
                  ].map(([name, status]) => (
                    <div className="mc-system-row" key={name}>
                      <span>{name}</span>
                      <strong style={{ color: "var(--mc-green)" }}>
                        {status}
                      </strong>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>

          <div className="mc-bottom-grid">
            <section className="mc-panel">
              <div className="mc-panel-header">
                <div className="mc-panel-title">
                  RESEARCH DOMAINS
                </div>
                <span className="mc-panel-tag">STORMX CORE</span>
              </div>

              <div className="mc-panel-body">
                <div className="mc-progress-row">
                  <div className="mc-progress-heading">
                    <span>DATA SCIENCE</span>
                    <span>WORKSTREAM</span>
                  </div>
                  <div className="mc-progress-track">
                    <div className="mc-progress-fill" style={{ width: "100%" }} />
                  </div>
                </div>

                <div className="mc-progress-row">
                  <div className="mc-progress-heading">
                    <span>MACHINE LEARNING</span>
                    <span>WORKSTREAM</span>
                  </div>
                  <div className="mc-progress-track">
                    <div className="mc-progress-fill" style={{ width: "100%" }} />
                  </div>
                </div>

                <div className="mc-progress-row">
                  <div className="mc-progress-heading">
                    <span>GEOSPATIAL ANALYTICS</span>
                    <span>WORKSTREAM</span>
                  </div>
                  <div className="mc-progress-track">
                    <div className="mc-progress-fill" style={{ width: "100%" }} />
                  </div>
                </div>

                <div className="mc-description">
                  Research domains define the platform's intended
                  technical scope. They do not indicate completed
                  implementation.
                </div>
              </div>
            </section>

            <section className="mc-panel">
              <div className="mc-panel-header">
                <div className="mc-panel-title">
                  DATA INTEGRITY
                </div>
                <span className="mc-panel-tag">TRANSPARENCY</span>
              </div>

              <div className="mc-panel-body">
                <div className="mc-system-row">
                  <span>EXISTING MAP GEOMETRY</span>
                  <strong style={{ color: "var(--mc-orange)" }}>
                    DEMO
                  </strong>
                </div>

                <div className="mc-system-row">
                  <span>3D STORM VISUALIZATION</span>
                  <strong style={{ color: "var(--mc-orange)" }}>
                    SIMULATION
                  </strong>
                </div>

                <div className="mc-system-row">
                  <span>TRAINED ML PREDICTIONS</span>
                  <strong style={{ color: "var(--mc-muted)" }}>
                    NONE
                  </strong>
                </div>

                <div className="mc-system-row">
                  <span>BACKEND DATA PIPELINE</span>
                  <strong style={{ color: "var(--mc-muted)" }}>
                    PENDING
                  </strong>
                </div>
              </div>
            </section>
          </div>

          <footer className="mc-footer">
            <span>STORMX / METEOROLOGICAL INTELLIGENCE</span>
            <span>MISSION CONTROL WORKSTATION</span>
            <span>VERSION 0.3.0</span>
          </footer>
        </section>
      </div>
    </main>
  );
}

export default function Home() {
  const [active, setActive] = useState("MISSION CONTROL");
  const [liveWeather, setLiveWeather] = useState<CurrentWeather | null>(null);
  const [liveStatus, setLiveStatus] = useState("CONNECTING");

  useEffect(() => {
    let activeFlag = true;
    const apiBase = (
      process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1"
    ).replace(/\/$/, "");

    const load = async () => {
      try {
        const res = await fetch(
          `${apiBase}/weather?latitude=19.2183&longitude=73.0868&forecast_days=1&timezone=Asia%2FKolkata`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("offline");
        const j = await res.json();
        if (activeFlag && j?.data?.current) {
          setLiveWeather(j.data.current);
          setLiveStatus("LIVE FEED");
          return;
        }
      } catch {
        if (activeFlag) setLiveStatus("STANDBY");
      }
    };
    void load();
    const id = window.setInterval(load, 300000);
    return () => {
      activeFlag = false;
      window.clearInterval(id);
    };
  }, []);

  const isMissionControl = active === "MISSION CONTROL";
  const isGlobeView = active === "GLOBAL EXPLORER";
  const isMapView = active === "2D WEATHER MAP";
  const isCycloneView = active === "CYCLONE TRACKING";
  const isTornadoView = active === "TORNADO TRACKING";
  const isStormView = active === "STORM OBSERVATORY";
  const isGISView = active === "GIS LAYER MANAGER";
  const isRadarView = active === "RADAR & SATELLITE";
  const isGeoAnalysisView = active === "GEOGRAPHICAL ANALYSIS";
  const isArchiveView = active === "HISTORICAL ARCHIVE";
  const isSimulationView = active === "SIMULATION LAB";
  if (isMissionControl) {
    return (
      <>
        <MissionControl onNavigate={setActive} />
        <StormxAssistant />
      </>
    );
  }
if (isGISView) {
  return (
    <>
      <GISLayerManager
        onBack={() => setActive("MISSION CONTROL")}
      />
      <StormxAssistant />
    </>
  );
}
 
  return (
    <main className="station">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <img
              src="/stormx-logo.png"
              alt="STORMX Logo"
              className="brand-logo-img"
            />
          </div>
          <div>
            <div className="brand-name">STORMX</div>
            <div className="brand-sub">
              METEOROLOGICAL OPERATIONS
            </div>
          </div>
        </div>

        <div className="top-center">
          GLOBAL WEATHER MONITORING SYSTEM
        </div>

        <div className="system-status">
          <span className="status-dot" />
          SYSTEM ONLINE
          <span className="status-divider">|</span>
          <span className={liveStatus === "LIVE FEED" ? "" : "offline"} style={liveStatus === "LIVE FEED" ? { color: "#56e6ad" } : undefined}>
            {isSimulationView || isStormView ? "SIMULATION MODE" : liveStatus}
          </span>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="side-heading">OPERATIONS</div>

          <button
            className="nav-item"
            onClick={() => setActive("MISSION CONTROL")}
          >
            <span className="nav-number">00</span>
            <span>MISSION CONTROL</span>
          </button>

          {navigation.map(([number, label]) => (
            <button
              key={number}
              className={`nav-item ${
                active === label ? "selected" : ""
              }`}
              onClick={() => setActive(label)}
            >
              <span className="nav-number">{number}</span>
              <span>{label}</span>
            </button>
          ))}

          <div className="side-bottom">
            <div className="side-heading">
              SYSTEM INFORMATION
            </div>

            <div className="side-info">
              <span>PLATFORM</span>
              <strong>STORMX 1.0</strong>
            </div>

            <div className="side-info">
              <span>RENDER ENGINE</span>
              <strong>
                {isStormView
                  ? "THREE.JS / WEBGPU"
                  : isGlobeView
                  ? "CESIUM"
                  : isSimulationView
                  ? "CANVAS PHYSICS"
                  : isArchiveView
                  ? "SVG ANALYTICS"
                  : "LEAFLET GIS"}
              </strong>
            </div>

            <div className="side-info">
              <span>DATA MODE</span>
              <strong className={liveStatus === "LIVE FEED" && !isSimulationView && !isStormView ? "" : "amber"} style={liveStatus === "LIVE FEED" && !isSimulationView && !isStormView ? { color: "#56e6ad" } : undefined}>
                {isSimulationView || isStormView ? "SIMULATION" : liveStatus}
              </strong>
            </div>
          </div>
        </aside>

        <section className="main-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                WEATHER INTELLIGENCE / OPERATIONS CENTRE
              </div>

              <h1>{active}</h1>

              <p>
                Atmospheric monitoring and geographical intelligence
              </p>
            </div>

            <div className="date-panel">
              <span>MONITORING MODE</span>
              <strong>
                {isStormView
                  ? "ATMOSPHERIC LAB"
                  : isGlobeView
                  ? "GLOBAL / EARTH"
                  : isMapView
                  ? "GEOSPATIAL MONITORING"
                  : isGeoAnalysisView
                  ? "10-LAYER OBSERVATORY"
                  : isArchiveView
                  ? "CLIMATE REANALYSIS"
                  : isSimulationView
                  ? "VORTEX SIMULATOR"
                  : isCycloneView
                  ? "CYCLONE OPERATIONS"
                  : isTornadoView
                  ? "SEVERE WEATHER OPS"
                  : "MODULE WORKSPACE"}
              </strong>
              <span className={liveStatus === "LIVE FEED" && !isSimulationView && !isStormView ? "" : "amber"} style={liveStatus === "LIVE FEED" && !isSimulationView && !isStormView ? { color: "#56e6ad" } : undefined}>
                {isSimulationView || isStormView ? "DATA MODE: SIMULATION" : `DATA FEED: ${liveStatus}`}
              </span>
            </div>
          </div>

          <div className="overview-grid">
            <div className="metric">
              <span>CURRENT TEMP</span>
              <strong>{liveWeather ? `${liveWeather.temperature_2m} °C` : "--"}</strong>
              <small>{liveWeather ? `Feels ${liveWeather.apparent_temperature}°C` : "Awaiting data"}</small>
            </div>

            <div className="metric">
              <span>WIND VELOCITY</span>
              <strong>{liveWeather ? `${liveWeather.wind_speed_10m} km/h` : "--"}</strong>
              <small>{liveWeather ? `Bearing ${liveWeather.wind_direction_10m}°` : "Awaiting data"}</small>
            </div>

            <div className="metric">
              <span>SURFACE PRESSURE</span>
              <strong>{liveWeather ? `${liveWeather.surface_pressure}` : "--"} <i>hPa</i></strong>
              <small>{liveWeather ? `Humidity ${liveWeather.relative_humidity_2m}%` : "No observation loaded"}</small>
            </div>

            <div className="metric">
              <span>PRECIPITATION</span>
              <strong>{liveWeather ? `${liveWeather.precipitation}` : "--"} <i>mm</i></strong>
              <small>{liveStatus === "LIVE FEED" ? "STORMX API connected" : "Backend standby"}</small>
            </div>
          </div>

          {isRadarView ? (
            <section className="storm-workspace">
              <RadarSatellite />
            </section>
          ) : isCycloneView ? (
            <section className="storm-workspace">
              <TornadoTracking key="cyclones-tab" initialTab="cyclones" />
            </section>
          ) : isTornadoView ? (
            <section className="storm-workspace">
              <TornadoTracking key="tornado-tab" initialTab="tornado" />
            </section>
          ) : isGeoAnalysisView ? (
            <section className="storm-workspace">
              <GeographicalAnalysis />
            </section>
          ) : isArchiveView ? (
            <section className="storm-workspace">
              <HistoricalArchive />
            </section>
          ) : isSimulationView ? (
            <section className="storm-workspace">
              <SimulationLab />
            </section>
          ) : isStormView ? (
            <>
              <section className="storm-workspace">
                <StormObservatory />
              </section>

              <div className="map-footer">
                <span>
                  <i className="legend-dot blue-dot" />
                  THREE.JS STORM SIMULATION
                </span>
                <span>PROCEDURAL ATMOSPHERIC VISUALIZATION</span>
                <span>DATA TYPE: SIMULATED</span>
              </div>
            </>
          ) : isGlobeView || isMapView ? (
            <>
              <div className="content-grid">
                <section className="panel map-panel">
                  <div className="panel-header">
                    <div>
                      <span className="panel-index">
                        01 / PRIMARY DISPLAY
                      </span>

                      <h2>
                        {isGlobeView
                          ? "GLOBAL 3D EARTH OBSERVATORY"
                          : "GLOBAL STORM MONITOR"}
                      </h2>
                    </div>

                    <span className="panel-tag">
                      {isGlobeView
                        ? "CESIUM 3D ENGINE"
                        : "GEOGRAPHICAL BASEMAP"}
                    </span>
                  </div>

                  {isGlobeView ? <Globe3D /> : <WeatherMap />}

                  <div className="map-footer">
                    {isGlobeView ? (
                      <>
                        <span>
                          <i className="legend-dot blue-dot" />
                          CESIUM GLOBE
                        </span>
                        <span>GLOBAL GEOGRAPHICAL VIEW</span>
                        <span>COORDINATE SYSTEM: WGS84</span>
                      </>
                    ) : (
                      <>
                        <span>
                          <i className="legend-dot blue-dot" />
                          OPENSTREETMAP
                        </span>
                        <span>GEOGRAPHICAL REFERENCE</span>
                        <span>PROJECTION: WEB MERCATOR</span>
                      </>
                    )}
                  </div>
                </section>

                <div className="right-column">
                  <section className="panel">
                    <div className="panel-header">
                      <div>
                        <span className="panel-index">
                          02 / ATMOSPHERE
                        </span>
                        <h2>ENVIRONMENTAL DATA</h2>
                      </div>
                    </div>

                    <div className="data-row">
                      <span>Wind velocity</span>
                      <strong>{liveWeather ? `${liveWeather.wind_speed_10m} km/h` : "-- km/h"}</strong>
                    </div>
                    <div className="data-row">
                      <span>Wind direction</span>
                      <strong>{liveWeather ? `${liveWeather.wind_direction_10m}°` : "--"}</strong>
                    </div>
                    <div className="data-row">
                      <span>Air pressure</span>
                      <strong>{liveWeather ? `${liveWeather.surface_pressure} hPa` : "-- hPa"}</strong>
                    </div>
                    <div className="data-row">
                      <span>Temperature</span>
                      <strong>{liveWeather ? `${liveWeather.temperature_2m} °C` : "-- °C"}</strong>
                    </div>
                    <div className="data-row">
                      <span>Precipitation</span>
                      <strong>{liveWeather ? `${liveWeather.precipitation} mm` : "-- mm"}</strong>
                    </div>
                  </section>

                  <section className="panel">
                    <div className="panel-header">
                      <div>
                        <span className="panel-index">
                          03 / SYSTEM LOG
                        </span>
                        <h2>OBSERVATION STATUS</h2>
                      </div>
                    </div>

                    <div className="log-entry">
                      <span className="log-time">SYSTEM</span>
                      <p>STORMX workstation initialized.</p>
                    </div>
                    <div className="log-entry">
                      <span className="log-time">RENDER</span>
                      <p>Primary display loaded successfully.</p>
                    </div>
                    <div className="log-entry">
                      <span className="log-time">MAP</span>
                      <p>Geographical mapping component loaded.</p>
                    </div>
                    <div className="log-entry">
                      <span className="log-time" style={{ color: liveStatus === "LIVE FEED" ? "#56e6ad" : undefined }}>DATA</span>
                      <p>
                        {liveStatus === "LIVE FEED"
                          ? "STORMX live weather feed connected via FastAPI."
                          : "Awaiting local backend connection."}
                      </p>
                    </div>
                  </section>
                </div>
              </div>

              <section className="panel timeline-panel">
                <div className="panel-header">
                  <div>
                    <span className="panel-index">
                      04 / TEMPORAL ANALYSIS
                    </span>
                    <h2>STORM OBSERVATION TIMELINE</h2>
                  </div>

                  <span className="panel-tag">
                    AWAITING OBSERVATIONS
                  </span>
                </div>

                <div className="timeline">
                  {["00:00", "06:00", "12:00", "18:00", "24:00"].map(
                    (time) => (
                      <div className="timeline-point" key={time}>
                        <span />
                        <small>{time}</small>
                      </div>
                    )
                  )}
                </div>

                <div className="timeline-caption">
                  Historical replay and forecast comparison will be
                  available when storm data integration is added.
                </div>
              </section>
            </>
          ) : (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <span className="panel-index">
                    MODULE / UNDER DEVELOPMENT
                  </span>
                  <h2>{active}</h2>
                </div>

                <span className="panel-tag">NOT CONNECTED</span>
              </div>

              <div style={{ padding: "35px 20px", textAlign: "center" }}>
                <h2 style={{ marginBottom: 12 }}>
                  MODULE NOT YET IMPLEMENTED
                </h2>

                <p>
                  This workspace is reserved for a future STORMX
                  capability. No live analysis or prediction is
                  currently being generated here.
                </p>

                <p style={{ marginTop: 12 }}>
                  Return to Mission Control to access the available
                  observatories.
                </p>

                <button
                  className="nav-item selected"
                  style={{ margin: "22px auto 0", width: "fit-content" }}
                  onClick={() => setActive("MISSION CONTROL")}
                >
                  RETURN TO MISSION CONTROL
                </button>
              </div>
            </section>
          )}

          <footer className="footer">
            <span>STORMX METEOROLOGICAL SYSTEMS</span>
            <span>
              SCIENTIFIC MONITORING / ANALYSIS / SIMULATION
            </span>
            <span>VERSION 1.0.0</span>
          </footer>
        </section>
      </div>
      <StormxAssistant />
    </main>
  );
}
