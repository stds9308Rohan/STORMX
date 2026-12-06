"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

type Layer = "radar" | "satellite" | "temperature";

type Weather = {
  temperature: number;
  humidity: number;
  wind: number;
  pressure: number;
  precipitation: number;
};

function MapController({ location }: { location: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(location, 5, { duration: 1.2 });
  }, [location, map]);

  return null;
}

export default function RadarSatellite() {
  const [layer, setLayer] = useState<Layer>("radar");
  const [opacity, setOpacity] = useState(75);
  const [location, setLocation] = useState<[number, number]>([20, 78]);
  const [search, setSearch] = useState("Mumbai");
  const [weather, setWeather] = useState<Weather | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [radarTime, setRadarTime] = useState<number | null>(null);
  const [radarFrames, setRadarFrames] = useState<number[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadRadar() {
      try {
        const response = await fetch(
          "https://api.rainviewer.com/public/weather-maps.json"
        );

        if (!response.ok) throw new Error("Radar feed unavailable");

        const data = await response.json();

        if (cancelled) return;

        const frames = (data.radar?.past ?? []).map(
          (frame: { time: number }) => frame.time
        );

        setRadarFrames(frames);

        if (frames.length) {
          setRadarTime(frames[frames.length - 1]);
          setFrameIndex(frames.length - 1);
        }
      } catch {
        if (!cancelled) setError("Radar feed unavailable");
      }
    }

    loadRadar();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!playing || radarFrames.length === 0) return;

    const timer = window.setInterval(() => {
      setFrameIndex((current) => (current + 1) % radarFrames.length);
    }, 900);

    return () => window.clearInterval(timer);
  }, [playing, radarFrames]);

  useEffect(() => {
    if (radarFrames.length) {
      setRadarTime(radarFrames[frameIndex]);
    }
  }, [frameIndex, radarFrames]);

  async function loadWeather(lat: number, lon: number) {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        current:
          "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,surface_pressure",
        timezone: "auto",
      });

      const response = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params}`
      );

      if (!response.ok) throw new Error("Weather request failed");

      const data = await response.json();
      const current = data.current;

      setWeather({
        temperature: current.temperature_2m,
        humidity: current.relative_humidity_2m,
        wind: current.wind_speed_10m,
        pressure: current.surface_pressure,
        precipitation: current.precipitation,
      });
    } catch {
      setWeather(null);
      setError("Weather data unavailable");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWeather(location[0], location[1]);
  }, [location]);

  async function searchLocation() {
    if (!search.trim()) return;

    try {
      const params = new URLSearchParams({
        name: search,
        count: "1",
        language: "en",
        format: "json",
      });

      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?${params}`
      );

      const data = await response.json();

      if (!data.results?.length) {
        setError("Location not found");
        return;
      }

      setLocation([
        data.results[0].latitude,
        data.results[0].longitude,
      ]);
    } catch {
      setError("Location search failed");
    }
  }

  const radarUrl =
    radarTime !== null
      ? `https://tilecache.rainviewer.com/v2/radar/${radarTime}/256/{z}/{x}/{y}/2/1_1.png`
      : "";

  return (
    <div className="rs-workstation">
      <style jsx>{`

        .rs-workstation {
          --rs-cyan: #00dfff;
          --rs-muted: #6f9caf;
          color: #d8f5ff;
          display: grid;
          gap: 14px;
          padding: 5px;
          font-family: "Segoe UI", Arial, sans-serif;
          background:
            radial-gradient(ellipse at 50% 0%, #10354a 0%, transparent 55%),
            #030a12;
        }

        .rs-toolbar, .rs-panel {
          position: relative;
          background: linear-gradient(135deg, #0b1c2b, #06111d);
          border: 1px solid #15516a;
          border-radius: 4px;
          padding: 16px;
          box-shadow: 0 0 18px #00cfff12, inset 0 0 18px #00cfff08;
        }

        .rs-toolbar::before, .rs-panel::before {
          content: "";
          position: absolute;
          top: -1px;
          left: 12px;
          width: 68px;
          height: 2px;
          background: var(--rs-cyan);
          box-shadow: 0 0 10px var(--rs-cyan);
        }

        .rs-toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
        }

        .rs-label {
          color: #00c9ed;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 2.5px;
          margin-bottom: 8px;
        }

        .rs-title {
          color: #e5faff;
          font-size: 18px;
          font-weight: 800;
          letter-spacing: 1.7px;
          text-shadow: 0 0 12px #00cfff55;
        }

        .rs-controls { display: flex; flex-wrap: wrap; gap: 8px; }

        .rs-button {
          background: #0a2030;
          border: 1px solid #20536a;
          border-radius: 3px;
          color: #a8d9e8;
          cursor: pointer;
          padding: 10px 13px;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1px;
          transition: .2s ease;
        }

        .rs-button:hover {
          border-color: var(--rs-cyan);
          color: #00eaff;
          box-shadow: 0 0 12px #00dfff35;
        }

        .rs-button.active {
          background: #06374a;
          border-color: var(--rs-cyan);
          color: #00f0ff;
          box-shadow: inset 0 0 12px #00cfff22, 0 0 12px #00cfff30;
        }

        .rs-search { display: flex; gap: 7px; }

        .rs-search input {
          background: #030d17;
          border: 1px solid #20536a;
          border-radius: 3px;
          color: #e5faff;
          padding: 10px;
          min-width: 120px;
          width: 170px;
          outline: none;
        }

        .rs-search input:focus {
          border-color: var(--rs-cyan);
          box-shadow: 0 0 10px #00dfff35;
        }

        .rs-map {
          height: 540px;
          width: 100%;
          border: 1px solid #087b9c;
          border-radius: 3px;
          overflow: hidden;
          position: relative;
          isolation: isolate;
          background: #061522;
          box-shadow: 0 0 22px #00cfff18, inset 0 0 20px #00cfff10;
        }

        .rs-map::after {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 450;
          pointer-events: none;
          background:
            linear-gradient(#00cfff0a 1px, transparent 1px),
            linear-gradient(90deg, #00cfff0a 1px, transparent 1px);
          background-size: 48px 48px;
          box-shadow: inset 0 0 70px #00101c99;
        }

        /* Darken only the street-map tiles. Radar and satellite imagery remain untouched. */
        .rs-map :global(.rs-dark-base) {
          filter: brightness(.58) invert(.88) hue-rotate(180deg) saturate(.65) contrast(1.08);
        }

        .rs-map-overlay {
          position: absolute;
          z-index: 500;
          top: 14px;
          left: 14px;
          background: #04121eed;
          border: 1px solid #00a9ce;
          border-left: 3px solid var(--rs-cyan);
          border-radius: 2px;
          padding: 12px 15px;
          pointer-events: none;
          box-shadow: 0 0 18px #00cfff20;
          backdrop-filter: blur(8px);
        }

        .rs-live {
          color: #48f5b0;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1.8px;
          text-shadow: 0 0 8px #48f5b080;
        }

        .rs-metrics {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 10px;
        }

        .rs-metric {
          background: linear-gradient(145deg, #0b2030, #06111d);
          border: 1px solid #17445b;
          border-radius: 3px;
          padding: 15px;
          min-width: 0;
          box-shadow: inset 0 0 16px #00cfff08;
          transition: .2s ease;
        }

        .rs-metric:hover {
          border-color: #00cfff;
          box-shadow: 0 0 14px #00cfff20;
        }

        .rs-metric strong {
          display: block;
          color: #00e5ff;
          font-size: 25px;
          margin-top: 10px;
          text-shadow: 0 0 12px #00cfff55;
        }

        .rs-metric small {
          color: #70a9bd;
          font-size: 10px;
          letter-spacing: .7px;
        }

        .rs-timeline {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          color: #9bd5e5;
        }

        .rs-timeline input, .rs-opacity input {
          accent-color: var(--rs-cyan);
          cursor: pointer;
        }

        .rs-timeline input { flex: 1; min-width: 130px; }

        .rs-opacity {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #9bd5e5;
        }

        .rs-footer {
          color: #52899e;
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          font-size: 10px;
          letter-spacing: 1px;
          border-top: 1px solid #17445b;
          padding: 12px 3px;
        }

        .rs-status-error {
          color: #ff8d8d;
          font-size: 12px;
          border-left: 2px solid #ff5757;
          padding: 7px 10px;
          background: #ff30300d;
        }

        .rs-map :global(.leaflet-control-zoom a) {
          background: #061927;
          color: #00dfff;
          border-color: #17617b;
        }

        .rs-map :global(.leaflet-control-zoom a:hover) {
          background: #10364a;
          color: #fff;
        }

        .rs-map :global(.leaflet-control-attribution) {
          background: #061522dd;
          color: #75a9b9;
        }

        .rs-map :global(.leaflet-control-attribution a) { color: #00cfff; }

        @media (max-width: 750px) {
          .rs-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .rs-map { height: 420px; }
          .rs-title { font-size: 15px; }
        }
      `}</style>

      <div className="rs-toolbar">
        <div>
          <div className="rs-label">STORMX / ATMOSPHERIC INTELLIGENCE</div>
          <div className="rs-title">RADAR & SATELLITE OBSERVATORY</div>
        </div>

        <div className="rs-live">● SYSTEM ONLINE</div>
      </div>

      <div className="rs-toolbar">
        <div className="rs-controls">
          <button
            className={`rs-button ${layer === "radar" ? "active" : ""}`}
            onClick={() => setLayer("radar")}
          >
            PRECIPITATION RADAR
          </button>

          <button
            className={`rs-button ${layer === "satellite" ? "active" : ""}`}
            onClick={() => setLayer("satellite")}
          >
            SATELLITE
          </button>

          <button
            className={`rs-button ${layer === "temperature" ? "active" : ""}`}
            onClick={() => setLayer("temperature")}
          >
            TEMPERATURE
          </button>
        </div>

        <div className="rs-search">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") searchLocation();
            }}
            placeholder="Search location"
          />

          <button className="rs-button active" onClick={searchLocation}>
            LOCATE
          </button>
        </div>
      </div>

      <div className="rs-map">
        <MapContainer
          center={location}
          zoom={4}
          minZoom={2}
          maxZoom={12}
          style={{ height: "100%", width: "100%", background: "#061522" }}
        >
          <MapController location={location} />

          {layer === "satellite" ? (
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="Tiles © Esri"
              opacity={opacity / 100}
            />
          ) : (
            <TileLayer
              className="rs-dark-base"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="© OpenStreetMap contributors"
            />
          )}

        {layer === "radar" && radarUrl && (
            <TileLayer
              key={radarUrl}
              url={radarUrl}
              opacity={opacity / 100}
              attribution="Radar © RainViewer"
            />
          )}

          {layer === "temperature" && (
            <TileLayer
              url="https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png"
              opacity={opacity / 100}
              attribution="Weather layer © OpenWeatherMap"
            />
          )}
        </MapContainer>

        <div className="rs-map-overlay">
          <div className="rs-live">● GEOSPATIAL DISPLAY</div>
          <div style={{ fontSize: 12, marginTop: 7 }}>
            {layer.toUpperCase()} / GLOBAL VIEW
          </div>
          <div style={{ fontSize: 10, color: "#8aafc3", marginTop: 5 }}>
            {layer === "radar"
              ? "RAINVIEWER RADAR FEED"
              : layer === "satellite"
              ? "ESRI SATELLITE IMAGERY"
              : "EXTERNAL TEMPERATURE TILE"}
          </div>
        </div>
      </div>

      <div className="rs-toolbar">
        <div className="rs-opacity">
          <span className="rs-label">LAYER OPACITY</span>
          <input
            type="range"
            min="10"
            max="100"
            value={opacity}
            onChange={(event) => setOpacity(Number(event.target.value))}
          />
          <span>{opacity}%</span>
        </div>

        {layer === "radar" && (
          <div className="rs-controls">
            <button
              className="rs-button"
              onClick={() => setPlaying(!playing)}
            >
              {playing ? "PAUSE" : "PLAY"} RADAR
            </button>

            <button
              className="rs-button"
              onClick={() =>
                setFrameIndex((current) =>
                  Math.max(0, current - 1)
                )
              }
            >
              PREVIOUS
            </button>

            <button
              className="rs-button"
              onClick={() =>
                setFrameIndex((current) =>
                  Math.min(radarFrames.length - 1, current + 1)
                )
              }
            >
              NEXT
            </button>
          </div>
        )}
      </div>

      <div className="rs-panel">
        <div className="rs-label">LIVE ATMOSPHERIC TELEMETRY</div>

        <div className="rs-metrics">
          <div className="rs-metric">
            <small>TEMPERATURE</small>
            <strong>{weather ? `${weather.temperature}°` : "--"}</strong>
            <small>°C / MODEL DATA</small>
          </div>

          <div className="rs-metric">
            <small>HUMIDITY</small>
            <strong>{weather ? `${weather.humidity}%` : "--"}</strong>
            <small>RELATIVE</small>
          </div>

          <div className="rs-metric">
            <small>WIND SPEED</small>
            <strong>{weather ? weather.wind : "--"}</strong>
            <small>KM/H</small>
          </div>

          <div className="rs-metric">
            <small>PRESSURE</small>
            <strong>{weather ? weather.pressure : "--"}</strong>
            <small>HPA</small>
          </div>

          <div className="rs-metric">
            <small>PRECIPITATION</small>
            <strong>{weather ? weather.precipitation : "--"}</strong>
            <small>MM</small>
          </div>
        </div>

        {loading && <p>Loading atmospheric data...</p>}
        {error && <p className="rs-status-error">{error}</p>}
      </div>

      <div className="rs-panel">
        <div className="rs-label">RADAR TEMPORAL CONTROL</div>

        <div className="rs-timeline">
          <span>PAST</span>
          <input
            type="range"
            min="0"
            max={Math.max(0, radarFrames.length - 1)}
            value={frameIndex}
            onChange={(event) => {
              setPlaying(false);
              setFrameIndex(Number(event.target.value));
            }}
            disabled={!radarFrames.length}
          />
          <span>NOW</span>
          <strong>
            {radarTime
              ? new Date(radarTime * 1000).toLocaleTimeString()
              : "--:--"}
          </strong>
        </div>
      </div>

      <div className="rs-footer">
        <span>RADAR: RAINVIEWER</span>
        <span>SATELLITE: ESRI</span>
        <span>WEATHER: OPEN-METEO / MODEL DATA</span>
      </div>
    </div>
  );
}