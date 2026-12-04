
"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import "./mission-control.css";
import "./components/mission-control-adv.css";
import ChronometricDisplay from "./components/ChronometricDisplay";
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
    name: "STORM OBSERVATORY",
    description: "Dedicated 3D atmospheric and storm visualization.",
    status: "AVAILABLE",
    available: true,
    target: "STORM OBSERVATORY",
  },
  {
    code: "04",
    name: "DATA ENGINEERING",
    description: "Data ingestion, validation, ETL and feature preparation.",
    status: "PLANNED",
    available: false,
    target: "",
  },
  {
    code: "05",
    name: "ML FORECASTING",
    description: "Weather prediction, model training and evaluation.",
    status: "PLANNED",
    available: false,
    target: "",
  },
  {
    code: "06",
    name: "GIS LAYER MANAGER",
    description: "Spatial datasets, GeoJSON layers and heatmap controls.",
    status: "AVAILABLE",
    available: true,
    target: "GIS LAYER MANAGER",
  },
  {
    code: "07",
    name: "SATELLITE ANALYTICS",
    description: "Satellite imagery analysis and atmospheric observation.",
    status: "PLANNED",
    available: false,
    target: "",
  },
  {
    code: "08",
    name: "HISTORICAL ARCHIVE",
    description: "Historical weather records and temporal analysis.",
    status: "PLANNED",
    available: false,
    target: "HISTORICAL ARCHIVE",
  },
  {
    code: "09",
    name: "SIMULATION LAB",
    description: "Experimental atmospheric and scenario simulations.",
    status: "PLANNED",
    available: false,
    target: "SIMULATION LAB",
  },
];

function MissionControl({
  onNavigate,
}: {
  onNavigate: (target: string) => void;
}) {
  const telemetry = [
    {
      code: "WX-01",
      label: "ACTIVE CYCLONES",
      value: "--",
      unit: "SYSTEM FEED",
      state: "AWAITING DATA",
      tone: "amber",
    },
    {
      code: "OBS-02",
      label: "WEATHER OBSERVATIONS",
      value: "--",
      unit: "RECORDS",
      state: "API INTEGRATION PENDING",
      tone: "muted",
    },
    {
      code: "ML-03",
      label: "ML INFERENCE ENGINE",
      value: "OFFLINE",
      unit: "MODEL STATUS",
      state: "NO MODEL DEPLOYED",
      tone: "red",
    },
    {
      code: "ETL-04",
      label: "DATA PIPELINE",
      value: "STANDBY",
      unit: "PROCESS STATE",
      state: "BACKEND NOT CONNECTED",
      tone: "amber",
    },
    {
      code: "GIS-05",
      label: "SPATIAL LAYERS",
      value: "READY",
      unit: "GIS WORKSPACE",
      state: "LAYER MANAGER AVAILABLE",
      tone: "cyan",
    },
  ];

  const activity = [
    ["20:48:12", "CORE", "Mission Control workstation initialized.", "cyan"],
    ["20:48:10", "UI", "Command interface and telemetry panels mounted.", "cyan"],
    ["20:47:56", "GIS", "GIS Layer Manager registered in module directory.", "cyan"],
    ["20:47:42", "WX API", "Weather data connector: partial integration.", "amber"],
    ["20:47:31", "ML OPS", "Inference endpoint unavailable; no predictions emitted.", "red"],
    ["20:47:18", "DB", "Persistent database connection not configured.", "amber"],
  ];

  const pipeline = [
    ["01", "SOURCE INGESTION", "API / SATELLITE / STATION DATA", "PENDING"],
    ["02", "VALIDATION & QUALITY", "SCHEMA / NULLS / OUTLIERS", "PENDING"],
    ["03", "ETL / FEATURE STORE", "CLEANING / TRANSFORM / FEATURES", "PENDING"],
    ["04", "SPATIAL PROCESSING", "GEOJSON / RASTER / POSTGIS", "PENDING"],
    ["05", "MODEL TRAINING", "TRAIN / VALIDATE / EVALUATE", "PLANNED"],
    ["06", "INFERENCE & DELIVERY", "FASTAPI / MONITORING / UI", "PLANNED"],
  ];

  const integrity = [
    ["2D WEATHER MAP", "LIVE API + DEMO OVERLAYS", "PARTIAL"],
    ["GLOBAL EXPLORER", "CESIUM 3D GLOBE", "AVAILABLE"],
    ["STORM OBSERVATORY", "PROCEDURAL VISUALIZATION", "SIMULATION"],
    ["ML FORECAST OUTPUT", "NO TRAINED MODEL CONNECTED", "NONE"],
    ["DATABASE / POSTGIS", "NO PERSISTENT STORE CONNECTED", "PENDING"],
  ];

  return (
    <main className="mcx-shell">
      <div className="mcx-scanline" />

      <header className="mcx-header">
        <div className="mcx-brand">
          <div className="mcx-brand-emblem"><span>S</span></div>
          <div className="mcx-brand-copy">
            <div className="mcx-brand-name">STORMX<span> / </span>OPS</div>
            <div className="mcx-brand-sub">GEOSPATIAL WEATHER INTELLIGENCE PLATFORM</div>
          </div>
        </div>

        <div className="mcx-header-center">
          <span className="mcx-live-indicator" />
          <span>COMMAND NETWORK</span>
          <i />
          <span>NODE: LOCAL-01</span>
          <i />
          <span>BUILD 0.3.0</span>
        </div>

        <div className="mcx-header-right">
          <span className="mcx-mode-tag">DATA MODE / DEMO</span>
          <span className="mcx-online"><b /> WORKSTATION ONLINE</span>
        </div>
      </header>

      <div className="mcx-body">
        <aside className="mcx-rail">
          <div className="mcx-rail-heading">COMMAND DECK</div>
          <button
            className="mcx-nav-item mcx-nav-active"
            onClick={() => onNavigate("MISSION CONTROL")}
          >
            <span className="mcx-nav-index">00</span>
            <span className="mcx-nav-label">MISSION CONTROL</span>
            <span className="mcx-nav-marker" />
          </button>

          {navigation.map(([number, label]) => (
            <button
              key={number}
              className="mcx-nav-item"
              onClick={() => onNavigate(label)}
            >
              <span className="mcx-nav-index">{number}</span>
              <span className="mcx-nav-label">{label}</span>
            </button>
          ))}

          <div className="mcx-rail-spacer" />

          <div className="mcx-node-card">
            <div className="mcx-section-kicker">NODE DIAGNOSTICS</div>
            {[
              ["INTERFACE", "ONLINE", "good"],
              ["3D RENDERER", "READY", "good"],
              ["WEATHER API", "PARTIAL", "warn"],
              ["ML BACKEND", "OFFLINE", "bad"],
              ["DATABASE", "DISCONNECTED", "bad"],
            ].map(([label, value, tone]) => (
              <div className="mcx-node-row" key={label}>
                <span>{label}</span>
                <strong className={`mcx-${tone}`}>{value}</strong>
              </div>
            ))}
          </div>
          <div className="mcx-rail-footer">STORMX // LOCAL INSTANCE</div>
        </aside>

        <section className="mcx-main">
          <div className="mcx-titlebar">
            <div>
              <div className="mcx-breadcrumb">STORMX <span>/</span> CENTRAL OPERATIONS <span>/</span> 00</div>
              <h1>MISSION CONTROL</h1>
              <p>Geospatial intelligence command deck · atmospheric data operations · predictive research</p>
            </div>
            <div className="mcx-title-status">
              <span className="mcx-status-square" />
              <div>
                <strong>OPERATIONAL SHELL ACTIVE</strong>
                <small>DATA SERVICES PARTIALLY CONNECTED</small>
              </div>
            </div>
          </div>

          <section className="mcx-clock-panel">
            <div className="mcx-clock-meta">
              <div className="mcx-section-kicker">CHRONOMETRIC REFERENCE</div>
              <h2>GLOBAL TIME SYNCHRONIZATION</h2>
              <p>LOCAL SYSTEM CLOCK · UTC REFERENCE · 24-HOUR FORMAT</p>
              <div className="mcx-clock-readouts">
                <span><b>TIME SOURCE</b> SYSTEM CLOCK</span>
                <span><b>SYNC MODE</b> LIVE / 1 SEC</span>
                <span><b>DISPLAY</b> UTC + IST</span>
              </div>
            </div>
            <div className="mcx-clock-display">
              <ChronometricDisplay />
            </div>
            <div className="mcx-clock-index">
              <span>CLK</span>
              <strong>01</strong>
              <small>UTC / IST</small>
            </div>
          </section>

          <div className="mcx-section-heading">
            <div>
              <span className="mcx-section-kicker">01 / SYSTEM TELEMETRY</span>
              <h2>OPERATIONAL SNAPSHOT</h2>
            </div>
            <span className="mcx-heading-note">UNPOPULATED VALUES ARE INTENTIONAL — NO SOURCE DATA FABRICATED</span>
          </div>

          <section className="mcx-telemetry-grid">
            {telemetry.map((item) => (
              <article className="mcx-telemetry-card" key={item.code}>
                <div className="mcx-telemetry-top">
                  <span>{item.code}</span>
                  <i className={`mcx-indicator mcx-indicator-${item.tone}`} />
                </div>
                <div className="mcx-telemetry-label">{item.label}</div>
                <div className={`mcx-telemetry-value mcx-value-${item.tone}`}>{item.value}</div>
                <div className="mcx-telemetry-unit">{item.unit}</div>
                <div className="mcx-telemetry-foot">{item.state}</div>
              </article>
            ))}
          </section>

          <div className="mcx-work-grid">
            <section className="mcx-panel mcx-module-panel">
              <div className="mcx-panel-head">
                <div>
                  <span className="mcx-section-kicker">02 / CAPABILITY REGISTRY</span>
                  <h2>INTELLIGENCE MODULES</h2>
                </div>
                <span className="mcx-panel-code">MODULE INDEX / 09</span>
              </div>
              <div className="mcx-module-list">
                {modules.map((module) => (
                  <button
                    type="button"
                    key={module.code}
                    className={`mcx-module-row ${module.available ? "mcx-module-ready" : "mcx-module-pending"}`}
                    onClick={() => {
                      if (module.available || module.target) onNavigate(module.target);
                    }}
                    disabled={!module.available && !module.target}
                  >
                    <span className="mcx-module-code">{module.code}</span>
                    <span className="mcx-module-copy">
                      <strong>{module.name}</strong>
                      <small>{module.description}</small>
                    </span>
                    <span className={`mcx-module-state ${module.available ? "mcx-good" : "mcx-warn"}`}>
                      {module.status}
                    </span>
                    <span className="mcx-module-arrow">↗</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="mcx-panel mcx-activity-panel">
              <div className="mcx-panel-head">
                <div>
                  <span className="mcx-section-kicker">03 / EVENT STREAM</span>
                  <h2>SYSTEM ACTIVITY</h2>
                </div>
                <span className="mcx-panel-code">LOCAL LOG</span>
              </div>
              <div className="mcx-activity-list">
                {activity.map(([time, source, message, tone], index) => (
                  <div className="mcx-activity-row" key={`${time}-${source}`}>
                    <span className="mcx-activity-seq">{String(index + 1).padStart(2, "0")}</span>
                    <span className="mcx-activity-time">{time}</span>
                    <span className={`mcx-activity-source mcx-${tone}`}>{source}</span>
                    <span className="mcx-activity-message">{message}</span>
                  </div>
                ))}
              </div>
              <div className="mcx-log-footer">
                <span className="mcx-live-indicator" /> STATIC INITIALIZATION LOG · NOT A LIVE EVENT BUS
              </div>
            </section>
          </div>

          <div className="mcx-work-grid mcx-work-grid-lower">
            <section className="mcx-panel">
              <div className="mcx-panel-head">
                <div>
                  <span className="mcx-section-kicker">04 / DATA ENGINEERING</span>
                  <h2>PIPELINE CONTROL MATRIX</h2>
                </div>
                <span className="mcx-panel-code">TARGET ARCHITECTURE</span>
              </div>
              <div className="mcx-pipeline">
                {pipeline.map(([number, name, detail, status]) => (
                  <div className="mcx-pipeline-row" key={number}>
                    <span className="mcx-pipeline-index">{number}</span>
                    <span className="mcx-pipeline-copy">
                      <strong>{name}</strong>
                      <small>{detail}</small>
                    </span>
                    <span className="mcx-pipeline-status">{status}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="mcx-panel">
              <div className="mcx-panel-head">
                <div>
                  <span className="mcx-section-kicker">05 / DATA PROVENANCE</span>
                  <h2>INTEGRITY & SOURCE STATUS</h2>
                </div>
                <span className="mcx-panel-code">TRANSPARENCY</span>
              </div>
              <div className="mcx-integrity-list">
                {integrity.map(([name, detail, status]) => (
                  <div className="mcx-integrity-row" key={name}>
                    <div>
                      <strong>{name}</strong>
                      <small>{detail}</small>
                    </div>
                    <span className={
                      status === "AVAILABLE" ? "mcx-good" :
                      status === "PARTIAL" || status === "SIMULATION" || status === "PENDING" ? "mcx-warn" :
                      "mcx-bad"
                    }>{status}</span>
                  </div>
                ))}
              </div>
              <div className="mcx-integrity-note">
                LIVE API observations, demonstration overlays, simulations and future ML outputs are tracked separately.
              </div>
            </section>
          </div>

          <section className="mcx-domain-strip">
            <div className="mcx-domain-title">
              <span className="mcx-section-kicker">06 / RESEARCH WORKSTREAMS</span>
              <strong>STORMX TECHNICAL DOMAINS</strong>
            </div>
            {[
              ["DATA SCIENCE", "EDA / STATISTICS / TIME SERIES"],
              ["MACHINE LEARNING", "TRAINING / VALIDATION / INFERENCE"],
              ["GEOSPATIAL", "GIS / RASTER / VECTOR ANALYTICS"],
              ["DATA ENGINEERING", "INGESTION / ETL / STORAGE"],
            ].map(([name, detail], index) => (
              <div className="mcx-domain-item" key={name}>
                <span>0{index + 1}</span>
                <strong>{name}</strong>
                <small>{detail}</small>
              </div>
            ))}
          </section>

          <footer className="mcx-footer">
            <span>STORMX / METEOROLOGICAL INTELLIGENCE SYSTEMS</span>
            <span>MISSION CONTROL WORKSTATION</span>
            <span>VERSION 0.3.0 <i /> LOCAL INSTANCE</span>
          </footer>
        </section>
      </div>
    </main>
  );
}

export default function Home() {
  const [active, setActive] = useState("MISSION CONTROL");

  const isMissionControl = active === "MISSION CONTROL";
  const isGlobeView = active === "GLOBAL EXPLORER";
  const isMapView = active === "2D WEATHER MAP";
  const isStormView = active === "STORM OBSERVATORY";
  const isGISView = active === "GIS LAYER MANAGER";

  if (isMissionControl) {
    return <MissionControl onNavigate={setActive} />;
  }
if (isGISView) {
  return (
    <GISLayerManager
      onBack={() => setActive("MISSION CONTROL")}
    />
  );
}
 
  return (
    <main className="station">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">S</div>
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
          <span className="offline">DEMO DATA</span>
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
              <strong>STORMX 0.3</strong>
            </div>

            <div className="side-info">
              <span>RENDER ENGINE</span>
              <strong>
                {isStormView
                  ? "THREE.JS / WEBGPU"
                  : isGlobeView
                  ? "CESIUM"
                  : isMapView
                  ? "LEAFLET"
                  : "NOT CONNECTED"}
              </strong>
            </div>

            <div className="side-info">
              <span>DATA MODE</span>
              <strong className="amber">DEMONSTRATION</strong>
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
                  : "MODULE WORKSPACE"}
              </strong>
              <span className="amber">
                DATA FEED: NOT CONNECTED
              </span>
            </div>
          </div>

          <div className="overview-grid">
            <div className="metric">
              <span>ACTIVE CYCLONES</span>
              <strong>--</strong>
              <small>Awaiting data connection</small>
            </div>

            <div className="metric">
              <span>TORNADO REPORTS</span>
              <strong>--</strong>
              <small>Awaiting data connection</small>
            </div>

            <div className="metric">
              <span>GLOBAL PRESSURE</span>
              <strong>-- <i>hPa</i></strong>
              <small>No observation loaded</small>
            </div>

            <div className="metric">
              <span>WEATHER ALERTS</span>
              <strong>--</strong>
              <small>Awaiting official feeds</small>
            </div>
          </div>

          {isStormView ? (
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
                      <strong>-- m/s</strong>
                    </div>
                    <div className="data-row">
                      <span>Wind direction</span>
                      <strong>--</strong>
                    </div>
                    <div className="data-row">
                      <span>Air pressure</span>
                      <strong>-- hPa</strong>
                    </div>
                    <div className="data-row">
                      <span>Temperature</span>
                      <strong>-- °C</strong>
                    </div>
                    <div className="data-row">
                      <span>Precipitation</span>
                      <strong>-- mm</strong>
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
                      <span className="log-time amber">DATA</span>
                      <p>External weather feeds not connected.</p>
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
            <span>VERSION 0.3.0</span>
          </footer>
        </section>
      </div>
    </main>
  );
}
