"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  apparentTemperature: number;
  cloudCover: number;
  windDirection: number;
  visibility: number | null;
  time: string;
  weatherCode: number;
};

type HourlyPoint = {
  time: string;
  temperature: number;
  precipitationProbability: number;
  wind: number;
};

type DailyPoint = {
  date: string;
  max: number;
  min: number;
  precipitationProbability: number;
  code: number;
};

type AirQuality = {
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
};

function MapController({ location }: { location: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(location, 5, { duration: 1.2 });
  }, [location, map]);

  return null;
}

function weatherDescription(code: number) {
  if (code === 0) return "Clear sky";
  if ([1, 2].includes(code)) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Conditions unavailable";
}

function compass(degrees: number) {
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
    Math.round(degrees / 45) % 8
  ];
}

function formatHour(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    hour12: false,
  });
}

function Metric({
  label,
  value,
  unit,
  detail,
}: {
  label: string;
  value: string | number;
  unit?: string;
  detail?: string;
}) {
  return (
    <div className="metric-card">
      <span className="eyebrow">{label}</span>
      <div className="metric-value">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {detail && <span className="metric-detail">{detail}</span>}
    </div>
  );
}

export default function RadarSatellite() {
  const [layer, setLayer] = useState<Layer>("radar");
  const [opacity, setOpacity] = useState(75);
  const [location, setLocation] = useState<[number, number]>([19.076, 72.8777]);
  const [search, setSearch] = useState("Mumbai");
  const [placeName, setPlaceName] = useState("Mumbai, India");
  const [weather, setWeather] = useState<Weather | null>(null);
  const [hourly, setHourly] = useState<HourlyPoint[]>([]);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [airQuality, setAirQuality] = useState<AirQuality | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [radarError, setRadarError] = useState("");
  const [radarTime, setRadarTime] = useState<number | null>(null);
  const [radarFrames, setRadarFrames] = useState<number[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [activeSection, setActiveSection] = useState("DASHBOARD");
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState(
    "Select a location to inspect current atmospheric conditions. Forecast summaries are generated from the weather feed."
  );

  const loadWeather = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        current:
          "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m",
        hourly:
          "temperature_2m,precipitation_probability,wind_speed_10m",
        daily:
          "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
        forecast_days: "7",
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
        pressure: current.pressure_msl ?? current.surface_pressure,
        precipitation: current.precipitation,
        apparentTemperature: current.apparent_temperature,
        cloudCover: current.cloud_cover,
        windDirection: current.wind_direction_10m,
        visibility: null,
        time: current.time,
        weatherCode: current.weather_code,
      });

      const hours: HourlyPoint[] = (data.hourly?.time ?? [])
        .slice(0, 24)
        .map((time: string, index: number) => ({
          time,
          temperature: data.hourly.temperature_2m[index],
          precipitationProbability:
            data.hourly.precipitation_probability[index] ?? 0,
          wind: data.hourly.wind_speed_10m[index] ?? 0,
        }));
      setHourly(hours);

      const days: DailyPoint[] = (data.daily?.time ?? []).map(
        (date: string, index: number) => ({
          date,
          max: data.daily.temperature_2m_max[index],
          min: data.daily.temperature_2m_min[index],
          precipitationProbability:
            data.daily.precipitation_probability_max[index] ?? 0,
          code: data.daily.weather_code[index] ?? -1,
        })
      );
      setDaily(days);

      try {
        const airParams = new URLSearchParams({
          latitude: String(lat),
          longitude: String(lon),
          current: "us_aqi,pm2_5,pm10",
          timezone: "auto",
        });
        const airResponse = await fetch(
          `https://air-quality-api.open-meteo.com/v1/air-quality?${airParams}`
        );
        if (airResponse.ok) {
          const airData = await airResponse.json();
          setAirQuality({
            aqi: airData.current?.us_aqi ?? null,
            pm25: airData.current?.pm2_5 ?? null,
            pm10: airData.current?.pm10 ?? null,
          });
        } else {
          setAirQuality(null);
        }
      } catch {
        setAirQuality(null);
      }
    } catch {
      setWeather(null);
      setHourly([]);
      setDaily([]);
      setAirQuality(null);
      setError("Weather data unavailable. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, []);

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
        } else {
          setRadarError("No recent radar frames were returned.");
        }
      } catch {
        if (!cancelled) setRadarError("Radar feed unavailable");
      }
    }

    loadRadar();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    loadWeather(location[0], location[1]);
  }, [location, loadWeather]);

  useEffect(() => {
    if (!playing || radarFrames.length === 0) return;
    const timer = window.setInterval(() => {
      setFrameIndex((current) => (current + 1) % radarFrames.length);
    }, 900);
    return () => window.clearInterval(timer);
  }, [playing, radarFrames]);

  useEffect(() => {
    if (radarFrames.length) setRadarTime(radarFrames[frameIndex]);
  }, [frameIndex, radarFrames]);

  async function searchLocation() {
    if (!search.trim()) return;
    setError("");

    try {
      const params = new URLSearchParams({
        name: search.trim(),
        count: "1",
        language: "en",
        format: "json",
      });
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?${params}`
      );
      if (!response.ok) throw new Error("Location search failed");
      const data = await response.json();

      if (!data.results?.length) {
        setError("Location not found. Try another city or region.");
        return;
      }

      const result = data.results[0];
      setPlaceName(
        [result.name, result.admin1, result.country].filter(Boolean).join(", ")
      );
      setLocation([result.latitude, result.longitude]);
    } catch {
      setError("Location search failed. Please try again.");
    }
  }

  const radarUrl =
    radarTime !== null
      ? `https://tilecache.rainviewer.com/v2/radar/${radarTime}/256/{z}/{x}/{y}/2/1_1.png`
      : "";

  const currentCondition = useMemo(() => {
    if (!weather) return "Awaiting weather feed";
    if (weather.precipitation > 0) return "Precipitation detected";
    if (weather.wind >= 40) return "Elevated wind conditions";
    if (weather.cloudCover >= 75) return "High cloud coverage";
    return "No major threshold triggered";
  }, [weather]);

  const advisory = useMemo(() => {
    if (!weather) return "No advisory available until weather data loads.";
    if (weather.precipitation >= 5)
      return "Elevated precipitation at the selected point. Monitor radar movement.";
    if (weather.wind >= 50)
      return "Strong surface winds detected. Review local official advisories.";
    if (weather.temperature >= 38)
      return "High temperature detected. Review local heat guidance.";
    return "No threshold-based weather advisory triggered at this location.";
  }, [weather]);

  function askAssistant() {
    const question = assistantQuestion.trim();
    if (!question) return;
    setAssistantAnswer(
      `Current operational summary for ${placeName}: ${weather ? `${weather.temperature}°C, ${weather.humidity}% relative humidity, wind ${weather.wind} km/h from ${compass(weather.windDirection)}, and ${weather.precipitation} mm current precipitation.` : "Weather observations are not currently available."} This assistant panel is a dashboard interface; connect an AI service to enable conversational analysis.`
    );
    setAssistantQuestion("");
  }

  return (
    <div className="rs-command">
      <style jsx>{`
        .rs-command {
          --cyan: #35dfff;
          --blue: #4b9fff;
          --purple: #bd76ff;
          --green: #4ce6b0;
          --muted: #86a9bd;
          color: #e5f5ff;
          background:
            radial-gradient(ellipse at 54% 0%, #12354d 0%, transparent 45%),
            radial-gradient(ellipse at 90% 100%, #062b36 0%, transparent 35%),
            #030a13;
          padding: 12px;
          display: grid;
          gap: 10px;
          font-family: "Segoe UI", Arial, sans-serif;
          min-width: 0;
        }
        .topbar, .panel, .side-panel, .map-shell {
          background: linear-gradient(145deg, #0b1b2a, #06111d 75%);
          border: 1px solid #17435a;
          border-radius: 7px;
          box-shadow: inset 0 0 22px #00cfff08, 0 0 18px #00cfff08;
          min-width: 0;
        }
        .topbar {
          padding: 13px 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
        .brand { display: flex; align-items: center; gap: 11px; }
        .brand-mark {
          width: 35px; height: 35px; border: 1px solid var(--cyan);
          border-radius: 50%; display: grid; place-items: center;
          color: var(--cyan); font-size: 17px; text-shadow: 0 0 12px var(--cyan);
          box-shadow: 0 0 14px #00dfff24;
        }
        .brand-name { font-size: 15px; font-weight: 800; letter-spacing: 2px; }
        .brand-sub { color: var(--muted); font-size: 9px; letter-spacing: 2.2px; margin-top: 3px; }
        .top-status { display: flex; align-items: center; gap: 15px; color: var(--muted); font-size: 10px; }
        .live-dot { color: var(--green); letter-spacing: 1.4px; font-weight: 800; }
        .workspace {
          display: grid;
          grid-template-columns: 150px minmax(0, 1fr) 245px;
          gap: 10px;
          align-items: stretch;
          min-width: 0;
        }
        .sidebar { padding: 12px 9px; display: flex; flex-direction: column; gap: 6px; }
        .section-label, .eyebrow {
          color: #58cde9; font-size: 9px; letter-spacing: 1.6px; font-weight: 800;
        }
        .nav-button {
          border: 1px solid transparent; background: transparent; color: #91b0c2;
          text-align: left; border-radius: 4px; padding: 9px 8px; cursor: pointer;
          font-size: 10px; letter-spacing: .5px; transition: .2s;
        }
        .nav-button:hover, .nav-button.active {
          color: #e4faff; border-color: #17627b; background: #0b3043;
          box-shadow: inset 2px 0 var(--cyan), 0 0 12px #00cfff12;
        }
        .sidebar-note {
          margin-top: auto; padding: 9px 7px; border-top: 1px solid #17435a;
          color: #7295a9; font-size: 9px; line-height: 1.6;
        }
        .center-column { display: grid; grid-template-rows: auto minmax(430px, 1fr) auto; gap: 10px; min-width: 0; }
        .map-toolbar {
          padding: 10px 12px; display: flex; justify-content: space-between;
          align-items: center; flex-wrap: wrap; gap: 9px;
        }
        .map-heading { font-size: 13px; font-weight: 800; letter-spacing: 1px; }
        .map-sub { color: var(--muted); font-size: 9px; margin-top: 4px; }
        .search { display: flex; gap: 5px; }
        .search input, .assistant-input {
          background: #030d17; border: 1px solid #20536a; color: #e5faff;
          border-radius: 4px; padding: 8px 10px; outline: none; min-width: 0;
        }
        .search input { width: 145px; font-size: 10px; }
        .search input:focus, .assistant-input:focus { border-color: var(--cyan); }
        .action-button, .layer-button {
          background: #0a2638; color: #a9d8e8; border: 1px solid #20536a;
          border-radius: 4px; padding: 8px 10px; font-size: 9px; font-weight: 800;
          letter-spacing: .7px; cursor: pointer; transition: .2s;
        }
        .action-button:hover, .layer-button:hover, .layer-button.active {
          color: #fff; border-color: var(--cyan); background: #0a3b50;
          box-shadow: 0 0 12px #00cfff25;
        }
        .map-shell { position: relative; overflow: hidden; min-height: 430px; }
        .map {
          position: absolute; inset: 0; height: 100%; width: 100%;
          background: #061522; isolation: isolate;
        }
        .map :global(.leaflet-control-zoom a) {
          background: #061927; color: var(--cyan); border-color: #17617b;
        }
        .map :global(.leaflet-control-attribution) { background: #061522dd; color: #75a9b9; }
        .map :global(.leaflet-control-attribution a) { color: var(--cyan); }
        .map-grid {
          pointer-events: none; position: absolute; z-index: 450; inset: 0;
          background: linear-gradient(#00cfff09 1px, transparent 1px),
            linear-gradient(90deg, #00cfff09 1px, transparent 1px);
          background-size: 55px 55px; box-shadow: inset 0 0 80px #00101c99;
        }
        .map-hud {
          pointer-events: none; position: absolute; z-index: 500; top: 58px; left: 12px;
          padding: 10px 12px; background: #04121ee8; border: 1px solid #1682a0;
          border-left: 3px solid var(--cyan); border-radius: 4px; backdrop-filter: blur(8px);
        }
        .map-hud strong { display: block; font-size: 10px; letter-spacing: 1px; }
        .map-hud span { display: block; color: var(--muted); font-size: 9px; margin-top: 5px; }
        .map-legend {
          position: absolute; z-index: 500; bottom: 12px; left: 12px;
          background: #04121ee8; border: 1px solid #20536a; border-radius: 4px;
          padding: 8px 10px; color: #a8c9d8; font-size: 9px;
        }
        .map-legend i {
          display: inline-block; width: 70px; height: 5px; margin-left: 8px;
          background: linear-gradient(90deg, #35b5ed, #37e58c, #ffe34d, #ff7b37, #e83cbd);
          vertical-align: middle;
        }
        .map-bottom {
          display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px;
        }
        .metric-card { background: linear-gradient(145deg, #0c2232, #06111c); border: 1px solid #17445b; border-radius: 5px; padding: 10px; min-width: 0; }
        .metric-value { color: var(--cyan); font-size: 22px; font-weight: 800; margin-top: 7px; text-shadow: 0 0 12px #00cfff44; white-space: nowrap; }
        .metric-value small { color: #8bb7c9; font-size: 10px; margin-left: 3px; }
        .metric-detail { display: block; color: #7295a9; font-size: 9px; margin-top: 4px; }
        .right-column { display: grid; grid-template-rows: auto auto auto 1fr; gap: 10px; min-width: 0; }
        .side-panel { padding: 12px; }
        .condition-main { display: flex; justify-content: space-between; align-items: center; margin: 10px 0; }
        .temperature { font-size: 32px; font-weight: 700; }
        .condition-text { color: #9dbbcb; font-size: 10px; }
        .detail-list { display: grid; grid-template-columns: 1fr 1fr; gap: 9px 6px; margin-top: 12px; }
        .detail-item span { display: block; color: #7699ad; font-size: 9px; }
        .detail-item strong { display: block; color: #d9f5ff; font-size: 11px; margin-top: 3px; }
        .forecast-row { display: grid; grid-template-columns: 38px 1fr 42px; align-items: center; gap: 6px; padding: 7px 0; border-bottom: 1px solid #153447; font-size: 9px; }
        .forecast-row:last-child { border-bottom: 0; }
        .forecast-date { color: #9bb7c7; }
        .forecast-bar { height: 4px; border-radius: 5px; background: linear-gradient(90deg, #39aef5, #49e3c0, #f0d65b); }
        .forecast-temp { text-align: right; color: #dff8ff; }
        .alert-line { color: #a9c5d3; font-size: 9px; line-height: 1.55; margin-top: 9px; padding: 8px; background: #081b29; border-left: 2px solid var(--green); }
        .alert-line.warning { border-left-color: #ffbd55; }
        .lower-grid { display: grid; grid-template-columns: 1fr 1.35fr 1fr; gap: 10px; min-width: 0; }
        .panel { padding: 12px; min-width: 0; }
        .panel-heading { display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 12px; }
        .panel-title { font-size: 10px; letter-spacing: 1.2px; font-weight: 800; }
        .panel-caption { color: #7899ad; font-size: 9px; }
        .layer-list { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .layer-button { text-align: left; padding: 9px 7px; }
        .timeline-controls { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
        .timeline-range { width: 100%; accent-color: var(--cyan); margin: 13px 0 7px; }
        .timeline-meta { display: flex; justify-content: space-between; color: #7899ad; font-size: 9px; }
        .hour-chart { height: 95px; display: flex; align-items: end; gap: 5px; padding-top: 10px; border-bottom: 1px solid #21465a; }
        .hour-column { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: end; gap: 4px; height: 100%; }
        .hour-bar { width: 100%; max-width: 18px; min-height: 4px; border-radius: 3px 3px 0 0; background: linear-gradient(180deg, #40dfff, #2869b6); }
        .hour-column span { color: #779bad; font-size: 8px; }
        .hour-column small { color: #b5d9e7; font-size: 8px; }
        .air-row { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid #153447; font-size: 9px; color: #91b1c2; }
        .air-row strong { color: #dff8ff; }
        .assistant-copy { color: #9db9c8; font-size: 10px; line-height: 1.6; min-height: 68px; margin: 10px 0; }
        .assistant-input { width: 100%; font-size: 10px; }
        .assistant-foot { color: #6e91a5; font-size: 8px; margin-top: 8px; line-height: 1.5; }
        .timeline-panel { display: grid; grid-template-columns: 1fr auto; gap: 10px; align-items: center; }
        .opacity-control { display: flex; align-items: center; gap: 7px; color: #89aabd; font-size: 9px; }
        .opacity-control input { width: 85px; accent-color: var(--cyan); }
        .footer {
          border: 1px solid #17435a; background: #071521; border-radius: 5px;
          padding: 11px 14px; display: flex; flex-wrap: wrap; justify-content: space-around;
          gap: 10px; color: #83a9bc; font-size: 9px; letter-spacing: .5px;
        }
        .footer strong { color: #d9f5ff; font-size: 12px; display: block; margin-bottom: 3px; }
        .error { color: #ff9999; font-size: 10px; margin-top: 7px; }
        @media (max-width: 900px) {
          .workspace { grid-template-columns: 125px minmax(0, 1fr); }
          .right-column { grid-column: 1 / -1; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto auto; }
          .center-column { grid-column: 2; grid-row: 1; }
          .sidebar { grid-column: 1; grid-row: 1; }
          .lower-grid { grid-template-columns: 1fr 1fr; }
        }
        @media (max-width: 760px) {
          .rs-command { padding: 6px; }
          .workspace { display: flex; flex-direction: column; }
          .sidebar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .sidebar-note { grid-column: 1 / -1; }
          .center-column { display: contents; }
          .map-toolbar { order: 1; }
          .map-shell { order: 2; min-height: 390px; }
          .map-bottom { order: 3; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .right-column { order: 4; display: grid; grid-template-columns: 1fr; }
          .lower-grid { grid-template-columns: 1fr; }
          .timeline-panel { grid-template-columns: 1fr; }
          .top-status { width: 100%; justify-content: space-between; }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">✧</div>
          <div>
            <div className="brand-name">STORMX</div>
            <div className="brand-sub">GEOSPATIAL WEATHER INTELLIGENCE</div>
          </div>
        </div>
        <div className="top-status">
          <span className="live-dot">● LIVE DATA FEED</span>
          <span>GLOBAL OPERATIONS</span>
          <span>{new Date().toLocaleDateString()}</span>
          <span>{loading ? "SYNCING..." : "SYSTEM READY"}</span>
        </div>
      </header>

      <div className="workspace">
        <aside className="side-panel sidebar">
          <div className="section-label">OPERATIONS</div>
          {[
            ["DASHBOARD", "▦"],
            ["LIVE WEATHER", "◉"],
            ["RADAR", "⌁"],
            ["WIND", "≋"],
            ["RAINFALL", "⌖"],
            ["TEMPERATURE", "♨"],
            ["SATELLITE", "◎"],
            ["AIR QUALITY", "◇"],
            ["ANALYTICS", "▥"],
            ["ALERTS", "△"],
          ].map(([label, symbol]) => (
            <button
              key={label}
              className={`nav-button ${activeSection === label ? "active" : ""}`}
              onClick={() => {
                setActiveSection(label);
                if (label === "SATELLITE") setLayer("satellite");
                if (label === "RADAR" || label === "RAINFALL") setLayer("radar");
                if (label === "TEMPERATURE") setLayer("temperature");
              }}
            >
              {symbol} &nbsp; {label}
            </button>
          ))}
          <div className="sidebar-note">
            STORMX ATMOSPHERIC MONITORING
            <br />
            Data: Open-Meteo / RainViewer
            <br />
            Map: Leaflet / Esri
          </div>
        </aside>

        <main className="center-column">
          <div className="topbar map-toolbar">
            <div>
              <div className="map-heading">INTERACTIVE WEATHER MAP</div>
              <div className="map-sub">{placeName} · {location[0].toFixed(3)}° / {location[1].toFixed(3)}°</div>
            </div>
            <div className="search">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") searchLocation();
                }}
                placeholder="Search city or region"
              />
              <button className="action-button" onClick={searchLocation}>LOCATE</button>
            </div>
          </div>

          <section className="map-shell">
            <MapContainer
              center={location}
              zoom={4}
              minZoom={2}
              maxZoom={12}
              className="map"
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
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
                  attribution="Tiles © Esri — Sources: Esri, HERE, Garmin, OpenStreetMap contributors"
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
            <div className="map-grid" />
            <div className="map-hud">
              <strong>● GEOSPATIAL DISPLAY / {layer.toUpperCase()}</strong>
              <span>{layer === "radar" ? "RAINVIEWER RADAR COMPOSITE" : layer === "satellite" ? "ESRI WORLD IMAGERY" : "EXTERNAL TEMPERATURE TILE"}</span>
              <span>POSITION LOCK: {location[0].toFixed(2)}, {location[1].toFixed(2)}</span>
            </div>
            <div className="map-legend">PRECIPITATION INTENSITY <i /></div>
          </section>

          <div className="map-bottom">
            <Metric label="WIND SPEED" value={weather ? weather.wind : "--"} unit="km/h" detail={weather ? compass(weather.windDirection) + " direction" : "Awaiting feed"} />
            <Metric label="PRECIPITATION" value={weather ? weather.precipitation : "--"} unit="mm" detail="Current observation" />
            <Metric label="PRESSURE" value={weather ? Math.round(weather.pressure) : "--"} unit="hPa" detail="Mean sea-level" />
            <Metric label="HUMIDITY" value={weather ? weather.humidity : "--"} unit="%" detail="Relative humidity" />
            <Metric label="CLOUD COVER" value={weather ? weather.cloudCover : "--"} unit="%" detail="Total cloud fraction" />
          </div>
        </main>

        <aside className="right-column">
          <section className="side-panel">
            <div className="section-label">CURRENT CONDITIONS</div>
            <div className="condition-main">
              <div>
                <div className="temperature">{weather ? `${Math.round(weather.temperature)}°` : "--°"}<span style={{ fontSize: 14 }}>C</span></div>
                <div className="condition-text">{weather ? weatherDescription(weather.weatherCode) : "Loading observations"}</div>
              </div>
              <div style={{ color: "#53dfff", fontSize: 27 }}>◌</div>
            </div>
            <div className="condition-text">{placeName}</div>
            <div className="detail-list">
              <div className="detail-item"><span>Feels like</span><strong>{weather ? `${weather.apparentTemperature}°C` : "--"}</strong></div>
              <div className="detail-item"><span>Humidity</span><strong>{weather ? `${weather.humidity}%` : "--"}</strong></div>
              <div className="detail-item"><span>Wind</span><strong>{weather ? `${weather.wind} km/h` : "--"}</strong></div>
              <div className="detail-item"><span>Pressure</span><strong>{weather ? `${Math.round(weather.pressure)} hPa` : "--"}</strong></div>
            </div>
            {loading && <div className="panel-caption" style={{ marginTop: 10 }}>Refreshing weather observations…</div>}
            {error && <div className="error">{error}</div>}
          </section>

          <section className="side-panel">
            <div className="panel-heading">
              <span className="section-label">7-DAY FORECAST</span>
              <span className="panel-caption">OPEN-METEO</span>
            </div>
            {daily.slice(0, 7).map((day) => (
              <div className="forecast-row" key={day.date}>
                <span className="forecast-date">{new Date(day.date + "T12:00:00").toLocaleDateString([], { weekday: "short" })}</span>
                <div>
                  <div className="forecast-bar" style={{ width: `${Math.max(8, Math.min(100, day.precipitationProbability))}%` }} />
                  <span className="panel-caption">{weatherDescription(day.code)} · {day.precipitationProbability}% rain</span>
                </div>
                <span className="forecast-temp">{Math.round(day.max)}° / {Math.round(day.min)}°</span>
              </div>
            ))}
            {!daily.length && <div className="panel-caption">Forecast data loading…</div>}
          </section>

          <section className="side-panel">
            <div className="section-label">OPERATIONAL WEATHER STATUS</div>
            <div className={`alert-line ${weather && (weather.wind >= 40 || weather.precipitation >= 5) ? "warning" : ""}`}>
              {currentCondition}
            </div>
            <div className="alert-line">{advisory}</div>
          </section>

          <section className="side-panel">
            <div className="section-label">AI CLIMATE ASSISTANT</div>
            <div className="assistant-copy">{assistantAnswer}</div>
            <input
              className="assistant-input"
              value={assistantQuestion}
              onChange={(event) => setAssistantQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") askAssistant();
              }}
              placeholder="Ask about current weather…"
            />
            <button className="action-button" style={{ width: "100%", marginTop: 7 }} onClick={askAssistant}>ANALYZE CONDITIONS</button>
            <div className="assistant-foot">ASSISTANT UI PREVIEW · AI BACKEND NOT CONNECTED</div>
          </section>
        </aside>
      </div>

      <section className="lower-grid">
        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">INTERACTIVE WEATHER LAYERS</span>
            <span className="panel-caption">MAP OVERLAYS</span>
          </div>
          <div className="layer-list">
            <button className={`layer-button ${layer === "radar" ? "active" : ""}`} onClick={() => { setLayer("radar"); setActiveSection("RADAR"); }}>◉ Radar</button>
            <button className={`layer-button ${layer === "satellite" ? "active" : ""}`} onClick={() => { setLayer("satellite"); setActiveSection("SATELLITE"); }}>◎ Satellite</button>
            <button className={`layer-button ${layer === "temperature" ? "active" : ""}`} onClick={() => { setLayer("temperature"); setActiveSection("TEMPERATURE"); }}>♨ Temperature</button>
            <button className="layer-button" onClick={() => setOpacity(75)}>↻ Reset opacity</button>
          </div>
          <div className="opacity-control" style={{ marginTop: 14 }}>
            <span>OPACITY</span>
            <input type="range" min="10" max="100" value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} />
            <strong>{opacity}%</strong>
          </div>
          <div className="panel-caption" style={{ marginTop: 9 }}>Temperature tiles may require a valid provider subscription/key.</div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">TIMELINE PLAYBACK CONTROLS</span>
            <span className="panel-caption">RADAR HISTORY</span>
          </div>
          <div className="timeline-panel">
            <div className="timeline-controls">
              <button className="action-button" onClick={() => { setPlaying(false); setFrameIndex(0); }}>FIRST</button>
              <button className="action-button" onClick={() => setPlaying(!playing)}>{playing ? "PAUSE" : "PLAY"}</button>
              <button className="action-button" onClick={() => { setPlaying(false); setFrameIndex(Math.max(0, frameIndex - 1)); }}>PREV</button>
              <button className="action-button" onClick={() => { setPlaying(false); setFrameIndex(Math.min(radarFrames.length - 1, frameIndex + 1)); }}>NEXT</button>
            </div>
            <span className="panel-caption">{radarFrames.length ? `${frameIndex + 1} / ${radarFrames.length} FRAMES` : "NO FRAMES"}</span>
          </div>
          <input
            className="timeline-range"
            type="range"
            min="0"
            max={Math.max(0, radarFrames.length - 1)}
            value={frameIndex}
            onChange={(event) => { setPlaying(false); setFrameIndex(Number(event.target.value)); }}
            disabled={!radarFrames.length}
          />
          <div className="timeline-meta">
            <span>PAST RADAR</span>
            <strong>{radarTime ? new Date(radarTime * 1000).toLocaleString() : radarError || "Awaiting radar feed"}</strong>
            <span>LATEST</span>
          </div>
          {radarError && <div className="error">{radarError}</div>}
        </div>

        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">AIR QUALITY INDEX</span>
            <span className="panel-caption">OPEN-METEO</span>
          </div>
          <div className="metric-value" style={{ color: airQuality?.aqi !== null && airQuality?.aqi !== undefined && airQuality.aqi > 100 ? "#ffbd55" : "#4ce6b0" }}>
            {airQuality?.aqi ?? "--"} <small>US AQI</small>
          </div>
          <div className="air-row"><span>PM2.5</span><strong>{airQuality?.pm25 ?? "--"} µg/m³</strong></div>
          <div className="air-row"><span>PM10</span><strong>{airQuality?.pm10 ?? "--"} µg/m³</strong></div>
          <div className="panel-caption" style={{ marginTop: 9 }}>Air quality readings are separate from the weather forecast feed.</div>
        </div>
      </section>

      <section className="lower-grid">
        <div className="panel" style={{ gridColumn: "span 2" }}>
          <div className="panel-heading">
            <span className="panel-title">24-HOUR TEMPERATURE & PRECIPITATION OUTLOOK</span>
            <span className="panel-caption">HOURLY MODEL FORECAST</span>
          </div>
          <div className="hour-chart">
            {hourly.filter((_, index) => index % 2 === 0).slice(0, 12).map((point) => {
              const height = Math.max(8, Math.min(100, ((point.temperature + 10) / 60) * 100));
              return (
                <div className="hour-column" key={point.time}>
                  <small>{Math.round(point.temperature)}°</small>
                  <div className="hour-bar" style={{ height: `${height}%`, opacity: 0.55 + point.precipitationProbability / 220 }} />
                  <span>{formatHour(point.time)}</span>
                </div>
              );
            })}
            {!hourly.length && <span className="panel-caption">Hourly forecast loading…</span>}
          </div>
        </div>
        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">WIND & ATMOSPHERIC ANALYSIS</span>
            <span className="panel-caption">CURRENT</span>
          </div>
          <Metric label="WIND DIRECTION" value={weather ? compass(weather.windDirection) : "--"} detail={weather ? `${weather.windDirection}° bearing` : "Awaiting feed"} />
          <div style={{ height: 7 }} />
          <Metric label="APPARENT TEMPERATURE" value={weather ? weather.apparentTemperature : "--"} unit="°C" detail="Feels-like temperature" />
        </div>
      </section>

      <footer className="footer">
        <span><strong>RAINVIEWER</strong>Radar imagery</span>
        <span><strong>OPEN-METEO</strong>Weather & forecast</span>
        <span><strong>ESRI</strong>Satellite basemap</span>
        <span><strong>{radarFrames.length || "--"}</strong>Radar frames loaded</span>
        <span><strong>{loading ? "SYNCING" : "ONLINE"}</strong>Weather feed status</span>
      </footer>
    </div>
  );
}
