
"use client";

import { useEffect, useRef, useState } from "react";
import "../gis-manager.css";

const STORAGE_KEY = "stormx-gis-configuration";

const initialLayers = [
  { id: "base", name: "Geographical Base Layer", type: "BASEMAP", enabled: true, source: "DEMO" },
  { id: "temperature", name: "Temperature Distribution", type: "ATMOSPHERIC", enabled: true, source: "DEMO" },
  { id: "pressure", name: "Pressure Systems", type: "ATMOSPHERIC", enabled: false, source: "DEMO" },
  { id: "wind", name: "Wind Flow Vectors", type: "ATMOSPHERIC", enabled: true, source: "DEMO" },
  { id: "rainfall", name: "Rainfall Intensity", type: "WEATHER", enabled: false, source: "DEMO" },
  { id: "cyclone", name: "Cyclone Risk Zones", type: "HAZARD", enabled: false, source: "SIMULATION" },
  { id: "satellite", name: "Satellite Overlay", type: "IMAGERY", enabled: false, source: "NOT CONNECTED" },
];

type Props = {
  onBack: () => void;
};

export default function GISLayerManager({ onBack }: Props) {
  const [layers, setLayers] = useState(initialLayers);
  const [opacity, setOpacity] = useState(75);
  const [heatmap, setHeatmap] = useState(false);
  const [heatIntensity, setHeatIntensity] = useState(60);
  const [geojson, setGeojson] = useState<any>(null);
  const [geojsonName, setGeojsonName] = useState("");
  const [geojsonError, setGeojsonError] = useState("");
  const [activeTool, setActiveTool] = useState("PAN");
  const [saveMessage, setSaveMessage] = useState("");
  const [loaded, setLoaded] = useState(false);

  const fileInput = useRef<HTMLInputElement>(null);

  // Restore previously saved configuration.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) {
        const config = JSON.parse(saved);

        if (Array.isArray(config.layers)) {
          setLayers(
            initialLayers.map((layer) => {
              const savedLayer = config.layers.find(
                (item: { id: string; enabled: boolean }) =>
                  item.id === layer.id
              );

              return savedLayer
                ? { ...layer, enabled: Boolean(savedLayer.enabled) }
                : layer;
            })
          );
        }

        if (typeof config.opacity === "number") {
          setOpacity(Math.min(100, Math.max(0, config.opacity)));
        }

        if (typeof config.heatmap === "boolean") {
          setHeatmap(config.heatmap);
        }

        if (typeof config.heatIntensity === "number") {
          setHeatIntensity(
            Math.min(100, Math.max(0, config.heatIntensity))
          );
        }
      }
    } catch {
      setSaveMessage("Could not load saved configuration.");
    }

    setLoaded(true);
  }, []);

  const toggleLayer = (id: string) => {
    setLayers((previous) =>
      previous.map((layer) =>
        layer.id === id
          ? { ...layer, enabled: !layer.enabled }
          : layer
      )
    );
    setSaveMessage("");
  };

  const saveConfiguration = () => {
    try {
      const configuration = {
        layers: layers.map(({ id, enabled }) => ({ id, enabled })),
        opacity,
        heatmap,
        heatIntensity,
        savedAt: new Date().toISOString(),
      };

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(configuration)
      );

      setSaveMessage("CONFIGURATION SAVED SUCCESSFULLY");
    } catch {
      setSaveMessage("SAVE FAILED — BROWSER STORAGE UNAVAILABLE");
    }
  };

  const handleGeoJSON = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setGeojsonError("");
    setGeojson(null);
    setGeojsonName("");

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      if (
        ![
          "FeatureCollection",
          "Feature",
          "Point",
          "MultiPoint",
          "LineString",
          "MultiLineString",
          "Polygon",
          "MultiPolygon",
          "GeometryCollection",
        ].includes(parsed.type)
      ) {
        throw new Error("Unsupported GeoJSON structure.");
      }

      if (
        parsed.type === "FeatureCollection" &&
        !Array.isArray(parsed.features)
      ) {
        throw new Error(
          "FeatureCollection must contain a features array."
        );
      }

      setGeojson(parsed);
      setGeojsonName(file.name);
    } catch (error) {
      setGeojsonError(
        error instanceof Error
          ? error.message
          : "Unable to read this file."
      );
    }

    event.target.value = "";
  };

  const featureCount =
    geojson?.type === "FeatureCollection"
      ? geojson.features.length
      : geojson
      ? 1
      : 0;

  const enabledCount = layers.filter(
    (layer) => layer.enabled
  ).length;

  return (
    <main className="gis-shell">
      <header className="gis-heading">
        <div className="gis-heading-main">
          <div className="gis-eyebrow">
            STORMX / GEOSPATIAL INTELLIGENCE
          </div>

          <h1>GIS LAYER MANAGER</h1>

          <p>
            Spatial data configuration, geographical overlays and
            geospatial dataset inspection.
          </p>
        </div>

        <div className="gis-header-actions">
          <button
            type="button"
            className="gis-back-button"
            onClick={onBack}
          >
            ← BACK TO MISSION CONTROL
          </button>

          <div className="gis-status">
            <span className="gis-status-dot" />
            GIS WORKSPACE ONLINE
          </div>
        </div>
      </header>

      <div className="gis-save-bar">
        <div className="gis-save-information">
          <span className="gis-save-label">
            CONFIGURATION CONTROL
          </span>
          <span className="gis-save-description">
            Save your current layer and visualization settings.
          </span>
          {saveMessage && (
            <span
              className={
                saveMessage.includes("SUCCESSFULLY")
                  ? "gis-save-success"
                  : "gis-save-error"
              }
            >
              {saveMessage}
            </span>
          )}
        </div>

        <button
          type="button"
          className="gis-save-button"
          onClick={saveConfiguration}
          disabled={!loaded}
        >
          <span>▣</span> SAVE CONFIGURATION
        </button>
      </div>

      <div className="gis-summary">
        <div className="gis-stat">
          <span>AVAILABLE LAYERS</span>
          <strong>{layers.length}</strong>
        </div>

        <div className="gis-stat">
          <span>ACTIVE LAYERS</span>
          <strong>{enabledCount}</strong>
        </div>

        <div className="gis-stat">
          <span>IMPORTED DATASETS</span>
          <strong>{geojson ? 1 : 0}</strong>
        </div>

        <div className="gis-stat">
          <span>SPATIAL ENGINE</span>
          <strong>UI ONLY</strong>
        </div>
      </div>

      <div className="gis-layout">
        <section className="gis-panel gis-layer-panel">
          <div className="gis-panel-heading">
            <div>
              <span>01 / SPATIAL CONFIGURATION</span>
              <h2>LAYER DIRECTORY</h2>
            </div>
            <span className="gis-count">{enabledCount} ACTIVE</span>
          </div>

          <div className="gis-layer-list">
            {layers.map((layer) => (
              <div className="gis-layer-row" key={layer.id}>
                <div className="gis-layer-info">
                  <span className="gis-layer-name">
                    {layer.name}
                  </span>
                  <span className="gis-layer-meta">
                    {layer.type} / {layer.source}
                  </span>
                </div>

                <label className="gis-switch">
                  <input
                    type="checkbox"
                    checked={layer.enabled}
                    onChange={() => toggleLayer(layer.id)}
                    aria-label={`Toggle ${layer.name}`}
                  />
                  <span />
                </label>
              </div>
            ))}
          </div>

          <div className="gis-control-block">
            <div className="gis-control-heading">
              <span>GLOBAL LAYER OPACITY</span>
              <strong>{opacity}%</strong>
            </div>

            <input
              type="range"
              min="0"
              max="100"
              value={opacity}
              onChange={(event) => {
                setOpacity(Number(event.target.value));
                setSaveMessage("");
              }}
            />
          </div>

          <div className="gis-control-block">
            <div className="gis-control-heading">
              <span>HEATMAP VISUALIZATION</span>

              <label className="gis-switch">
                <input
                  type="checkbox"
                  checked={heatmap}
                  onChange={(event) => {
                    setHeatmap(event.target.checked);
                    setSaveMessage("");
                  }}
                />
                <span />
              </label>
            </div>

            <div className="gis-heat-status">
              <span>HEATMAP STATUS</span>
              <strong className={heatmap ? "is-on" : "is-off"}>
                {heatmap ? "ENABLED / UI PREVIEW" : "DISABLED"}
              </strong>
            </div>

            <div className="gis-control-heading">
              <span>HEAT INTENSITY</span>
              <strong>{heatIntensity}%</strong>
            </div>

            <input
              type="range"
              min="0"
              max="100"
              value={heatIntensity}
              disabled={!heatmap}
              onChange={(event) => {
                setHeatIntensity(Number(event.target.value));
                setSaveMessage("");
              }}
            />
          </div>
        </section>

        <section className="gis-panel gis-map-panel">
          <div className="gis-panel-heading">
            <div>
              <span>02 / GEOSPATIAL VIEWPORT</span>
              <h2>SPATIAL PREVIEW</h2>
            </div>
            <span className="gis-demo-tag">DEMO INTERFACE</span>
          </div>

          <div className="gis-preview">
            <div className="gis-grid-background" />

            <div className="gis-coordinate gis-coordinate-top">
              LATITUDE: -- / LONGITUDE: --
            </div>

            <div className="gis-map-placeholder">
              <div className="gis-crosshair">+</div>
              <div className="gis-globe-symbol">◎</div>

              <h3>GEOSPATIAL VIEWPORT</h3>

              <p>
                Map rendering will be connected in a later
                integration step.
              </p>

              <span>NO SPATIAL ENGINE CONNECTED</span>

              {heatmap && (
                <div className="gis-preview-heat-status">
                  HEATMAP CONFIGURATION ACTIVE — RENDERING PENDING
                </div>
              )}
            </div>

            <div className="gis-coordinate gis-coordinate-bottom">
              ACTIVE LAYERS: {enabledCount} / {layers.length}
              <span>OPACITY: {opacity}%</span>
              <span>HEATMAP: {heatmap ? "ON" : "OFF"}</span>
            </div>
          </div>

          <div className="gis-toolbox">
            <span>MAP INTERACTION TOOLS</span>

            <div className="gis-tool-buttons">
              {["PAN", "ZOOM", "DISTANCE", "AREA"].map((tool) => (
                <button
                  type="button"
                  key={tool}
                  className={activeTool === tool ? "active" : ""}
                  onClick={() => setActiveTool(tool)}
                >
                  {tool}
                </button>
              ))}
            </div>

            <p>
              Selected tool: {activeTool}. Map interaction is not yet
              connected to a spatial engine.
            </p>
          </div>
        </section>

        <section className="gis-panel gis-import-panel">
          <div className="gis-panel-heading">
            <div>
              <span>03 / EXTERNAL SPATIAL DATA</span>
              <h2>GEOJSON IMPORT</h2>
            </div>
            <span className="gis-count">LOCAL FILE</span>
          </div>

          <div className="gis-import-body">
            <div className="gis-upload-area">
              <div className="gis-upload-symbol">＋</div>

              <h3>IMPORT GEOJSON DATASET</h3>

              <p>
                Select a local .geojson or .json file for validation.
              </p>

              <button
                type="button"
                className="gis-action-button"
                onClick={() => fileInput.current?.click()}
              >
                SELECT DATASET
              </button>

              <input
                ref={fileInput}
                type="file"
                accept=".geojson,.json,application/geo+json,application/json"
                hidden
                onChange={handleGeoJSON}
              />
            </div>

            {geojsonError && (
              <div className="gis-error">
                IMPORT ERROR: {geojsonError}
              </div>
            )}

            {geojson && (
              <div className="gis-import-result">
                <strong>DATASET VALIDATED</strong>
                <span>{geojsonName}</span>
                <span>TYPE: {geojson.type}</span>
                <span>FEATURES: {featureCount}</span>
                <span>SOURCE: IMPORTED</span>
              </div>
            )}

            <div className="gis-info-note">
              Imported data is currently validated and inspected
              locally. It is not yet rendered on a map or uploaded
              to a server.
            </div>
          </div>
        </section>

        <section className="gis-panel gis-analysis-panel">
          <div className="gis-panel-heading">
            <div>
              <span>04 / SPATIAL ANALYTICS</span>
              <h2>ANALYSIS STATUS</h2>
            </div>
          </div>

          <div className="gis-analysis-list">
            {[
              ["Coordinate reference system", "PENDING"],
              ["Spatial intersection", "PENDING"],
              ["Buffer analysis", "PENDING"],
              ["Area calculation", "PENDING"],
              ["Distance calculation", "PENDING"],
              ["Raster processing", "PENDING"],
            ].map(([name, status]) => (
              <div className="gis-analysis-row" key={name}>
                <span>{name}</span>
                <strong>{status}</strong>
              </div>
            ))}
          </div>

          <div className="gis-info-note">
            Analysis operations will be enabled after connecting a
            geospatial processing engine.
          </div>
        </section>
      </div>

      <footer className="gis-footer">
        <span>STORMX / GIS INTELLIGENCE</span>
        <span>DATA STATUS: DEMONSTRATION + LOCAL IMPORT</span>
        <span>GEOSPATIAL MODULE / 01</span>
      </footer>
    </main>
  );
}
