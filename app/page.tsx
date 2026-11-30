
"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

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
];

export default function Home() {
  const [active, setActive] = useState("GLOBAL EXPLORER");

  const isGlobeView = active === "GLOBAL EXPLORER";
  const isStormView = active === "STORM OBSERVATORY";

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
              <strong>STORMX 0.2</strong>
            </div>

            <div className="side-info">
              <span>RENDER ENGINE</span>
              <strong>
                {isStormView
                  ? "THREE.JS / WEBGPU"
                  : "CESIUM / LEAFLET"}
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
                  : "GEOSPATIAL ANALYSIS"}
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
              {/* Dedicated storm workspace.
                  StormObservatory owns its own viewport and controls. */}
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
          ) : (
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
          )}

          <footer className="footer">
            <span>STORMX METEOROLOGICAL SYSTEMS</span>
            <span>
              SCIENTIFIC MONITORING / ANALYSIS / SIMULATION
            </span>
            <span>VERSION 0.2.0</span>
          </footer>
        </section>
      </div>
    </main>
  );
}
