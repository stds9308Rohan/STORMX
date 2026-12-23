"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

type Layer = "radar" | "satellite" | "temperature" | "rainfall" | "wind";

const STORMX_API_BASE = (process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");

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

type GeoResult = {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
};

type RadarFrame = {
  time: number;
  path: string;
};

/* A rectangular lat/lon box (what the user currently sees on the map). */
type Viewport = {
  south: number;
  west: number;
  north: number;
  east: number;
};

/*
  Regular lat/lon grid of weather values.
  Row 0 = southern edge, column 0 = western edge.
  index = row * cols + col

  A future backend only has to return this same shape
  (see fetchWeatherGrid below) and nothing else needs to change.
*/
type WeatherGrid = {
  latMin: number;
  lonMin: number;
  dLat: number;
  dLon: number;
  rows: number;
  cols: number;
  temperature: Float32Array;
  precipitation: Float32Array;
  wind: Float32Array;
  fetchedAt: number;
};

const AIR_QUALITY_BASE = "https://air-quality-api.open-meteo.com/v1/air-quality";
const GEOCODING_BASE = "https://geocoding-api.open-meteo.com/v1/search";
const RAINVIEWER_BASE = "https://api.rainviewer.com/public/weather-maps.json";

const DARK_BASEMAP =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";

const SATELLITE_BASEMAP =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

/* -------------------------------------------------------
   WEATHER GRID SETTINGS
   The grid always covers the visible map (plus a margin),
   so zoomed out = whole world, zoomed in = more detail.
   Every grid point counts as one Open-Meteo API call, so
   GRID_COLS * GRID_ROWS is the cost of one refresh.
------------------------------------------------------- */

const GRID_COLS = 20;
const GRID_ROWS = 12;
const GRID_CHUNK = 100; // locations per HTTP request
const GRID_PAD = 0.25; // extra margin around the visible map
const GRID_MAX_AGE = 15 * 60 * 1000; // refresh data after 15 minutes
const MAX_LAT = 85;

function MapController({ location }: { location: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(location, 5, { duration: 1.2 });
  }, [location, map]);

  return null;
}

/* Reports the visible map area whenever the user pans or zooms. */
function ViewportWatcher({ onChange }: { onChange: (viewport: Viewport) => void }) {
  const map = useMap();

  useEffect(() => {
    const report = () => {
      const bounds = map.getBounds();

      onChange({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
    };

    report();
    map.on("moveend", report);

    return () => {
      map.off("moveend", report);
    };
  }, [map, onChange]);

  return null;
}

/* -------------------------------------------------------
   WEATHER GRID LOADING
------------------------------------------------------- */

function gridBoundsFor(viewport: Viewport) {
  const padLat = (viewport.north - viewport.south) * GRID_PAD;
  const padLon = (viewport.east - viewport.west) * GRID_PAD;

  return {
    south: Math.max(-MAX_LAT, viewport.south - padLat),
    north: Math.min(MAX_LAT, viewport.north + padLat),
    west: Math.max(-180, viewport.west - padLon),
    east: Math.min(180, viewport.east + padLon),
  };
}

/* True when the grid we already have is still good enough for this view. */
function gridIsFresh(grid: WeatherGrid, viewport: Viewport) {
  if (Date.now() - grid.fetchedAt > GRID_MAX_AGE) return false;

  const tolerance = 0.01;
  const gridNorth = grid.latMin + (grid.rows - 1) * grid.dLat;
  const gridEast = grid.lonMin + (grid.cols - 1) * grid.dLon;

  const covers =
    Math.max(-MAX_LAT, viewport.south) >= grid.latMin - tolerance &&
    Math.min(MAX_LAT, viewport.north) <= gridNorth + tolerance &&
    Math.max(-180, viewport.west) >= grid.lonMin - tolerance &&
    Math.min(180, viewport.east) <= gridEast + tolerance;

  if (!covers) return false;

  // Zoomed in a lot since the last fetch -> grid is too coarse, load a finer one.
  const needed = gridBoundsFor(viewport);
  const neededDLon = (needed.east - needed.west) / (GRID_COLS - 1);

  return grid.dLon <= neededDLon * 1.6;
}

function fillGaps(values: Float32Array) {
  let sum = 0;
  let count = 0;

  for (const value of values) {
    if (Number.isFinite(value)) {
      sum += value;
      count++;
    }
  }

  const mean = count ? sum / count : 0;

  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) values[i] = mean;
  }
}

/*
  BACKEND SWAP POINT
  ------------------
  Today this calls Open-Meteo straight from the browser.
  When your backend is ready, replace the body of this function with
  a single fetch to your own endpoint that returns a WeatherGrid for
  the requested bounds. The map and colour code stay untouched.
*/
async function fetchWeatherGrid(
  viewport: Viewport,
  signal: AbortSignal
): Promise<WeatherGrid> {
  const bounds = gridBoundsFor(viewport);

  const dLat = (bounds.north - bounds.south) / (GRID_ROWS - 1);
  const dLon = (bounds.east - bounds.west) / (GRID_COLS - 1);

  const lats: number[] = [];
  const lons: number[] = [];

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      lats.push(Number((bounds.south + row * dLat).toFixed(2)));
      lons.push(Number((bounds.west + col * dLon).toFixed(2)));
    }
  }

  const total = lats.length;
  const starts: number[] = [];

  for (let i = 0; i < total; i += GRID_CHUNK) starts.push(i);

  const responses = await Promise.all(
    starts.map(async (start) => {
      const end = Math.min(total, start + GRID_CHUNK);
      const points = Array.from({ length: end - start }, (_, offset) => ({
        latitude: lats[start + offset],
        longitude: lons[start + offset],
      }));

      const response = await fetch(`${STORMX_API_BASE}/weather/grid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points }),
        signal,
      });

      if (!response.ok) throw new Error("STORMX weather grid unavailable");

      const payload = await response.json();
      if (payload.status !== "success" || !Array.isArray(payload.data?.points)) {
        throw new Error("STORMX returned an invalid weather grid");
      }

      return payload.data.points as {
        latitude: number;
        longitude: number;
        temperature: number;
        precipitation: number;
        wind: number;
      }[];
    })
  );

  const records = responses.flat();
  if (records.length !== total) throw new Error("Incomplete STORMX grid response");

  const temperature = new Float32Array(total);
  const precipitation = new Float32Array(total);
  const wind = new Float32Array(total);

  records.forEach((record, index) => {
    temperature[index] = Number(record.temperature);
    precipitation[index] = Number(record.precipitation);
    wind[index] = Number(record.wind);
  });

  fillGaps(temperature);
  fillGaps(precipitation);
  fillGaps(wind);

  return {
    latMin: bounds.south,
    lonMin: bounds.west,
    dLat,
    dLon,
    rows: GRID_ROWS,
    cols: GRID_COLS,
    temperature,
    precipitation,
    wind,
    fetchedAt: Date.now(),
  };
}

/* -------------------------------------------------------
   COLOUR BANDS
   Temperature runs -40°C (purple) to 50°C (dark red).
------------------------------------------------------- */

type HeatLayer = "temperature" | "rainfall" | "wind";

const COLOR_STOPS: Record<HeatLayer, { value: number; color: [number, number, number] }[]> = {
  temperature: [
    { value: -40, color: [76, 29, 149] }, // extreme cold: deep purple
    { value: -30, color: [124, 58, 237] }, // violet
    { value: -20, color: [79, 70, 229] }, // indigo
    { value: -10, color: [37, 99, 235] }, // blue
    { value: 0, color: [14, 165, 233] }, // sky blue
    { value: 8, color: [6, 182, 212] }, // cyan
    { value: 14, color: [34, 197, 94] }, // green
    { value: 20, color: [163, 230, 53] }, // lime
    { value: 25, color: [250, 204, 21] }, // yellow
    { value: 30, color: [249, 115, 22] }, // orange
    { value: 35, color: [239, 68, 68] }, // red
    { value: 40, color: [185, 28, 28] }, // strong red
    { value: 45, color: [127, 29, 29] }, // very hot
    { value: 50, color: [88, 10, 10] }, // extreme heat: dark red
  ],
  rainfall: [
    { value: 0, color: [35, 90, 210] },
    { value: 0.5, color: [0, 190, 255] },
    { value: 2, color: [0, 220, 165] },
    { value: 5, color: [90, 230, 55] },
    { value: 10, color: [245, 220, 30] },
    { value: 20, color: [255, 125, 25] },
    { value: 35, color: [240, 35, 55] },
    { value: 50, color: [190, 35, 210] },
  ],
  wind: [
    { value: 0, color: [35, 80, 210] },
    { value: 5, color: [0, 190, 255] },
    { value: 10, color: [0, 220, 175] },
    { value: 20, color: [80, 225, 65] },
    { value: 30, color: [225, 230, 35] },
    { value: 40, color: [255, 155, 25] },
    { value: 55, color: [245, 55, 45] },
    { value: 70, color: [195, 30, 180] },
  ],
};

const TEMP_MIN = COLOR_STOPS.temperature[0].value;
const TEMP_MAX = COLOR_STOPS.temperature[COLOR_STOPS.temperature.length - 1].value;
const TEMP_TICKS = [-40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

const TEMP_GRADIENT = `linear-gradient(90deg, ${COLOR_STOPS.temperature
  .map(
    (stop) =>
      `rgb(${stop.color.join(",")}) ${((stop.value - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * 100}%`
  )
  .join(", ")})`;

function interpolateColor(value: number, layer: HeatLayer): [number, number, number] {
  const stops = COLOR_STOPS[layer];

  if (value <= stops[0].value) return stops[0].color;

  if (value >= stops[stops.length - 1].value) {
    return stops[stops.length - 1].color;
  }

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];

    if (value >= a.value && value <= b.value) {
      const t = (value - a.value) / (b.value - a.value);

      return [
        Math.round(a.color[0] + (b.color[0] - a.color[0]) * t),
        Math.round(a.color[1] + (b.color[1] - a.color[1]) * t),
        Math.round(a.color[2] + (b.color[2] - a.color[2]) * t),
      ];
    }
  }

  return stops[0].color;
}

/* Pre-computed colour lookup table so drawing stays fast. */
const LUT_SIZE = 512;
const lutCache: Partial<Record<HeatLayer, Uint8ClampedArray>> = {};

function getLut(layer: HeatLayer) {
  const cached = lutCache[layer];

  if (cached) return cached;

  const stops = COLOR_STOPS[layer];
  const min = stops[0].value;
  const max = stops[stops.length - 1].value;
  const lut = new Uint8ClampedArray(LUT_SIZE * 3);

  for (let i = 0; i < LUT_SIZE; i++) {
    const value = min + (i / (LUT_SIZE - 1)) * (max - min);
    const [red, green, blue] = interpolateColor(value, layer);

    lut[i * 3] = red;
    lut[i * 3 + 1] = green;
    lut[i * 3 + 2] = blue;
  }

  lutCache[layer] = lut;

  return lut;
}

/* Smooth (Catmull-Rom) interpolation between four neighbouring grid values. */
function cubic(p0: number, p1: number, p2: number, p3: number, t: number) {
  return (
    p1 +
    0.5 *
      t *
      (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
  );
}

function clampIndex(index: number, max: number) {
  return index < 0 ? 0 : index > max ? max : index;
}

/* -------------------------------------------------------
   GRID HEATMAP
   Paints the weather grid over the whole visible map.
   Every screen pixel is interpolated from the grid, so the
   colours change smoothly across the map instead of showing
   one flat colour.
------------------------------------------------------- */

function GridHeatmap({
  grid,
  layer,
  opacity,
}: {
  grid: WeatherGrid | null;
  layer: HeatLayer;
  opacity: number;
}) {
  const map = useMap();

  useEffect(() => {
    const canvas = document.createElement("canvas");

    canvas.className = "stormx-continuous-heatmap";
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "450";

    map.getContainer().appendChild(canvas);

    let animationFrame = 0;

    const draw = () => {
      cancelAnimationFrame(animationFrame);

      animationFrame = requestAnimationFrame(() => {
        const width = Math.max(1, map.getSize().x);
        const height = Math.max(1, map.getSize().y);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        const context = canvas.getContext("2d");

        if (!context) return;

        context.clearRect(0, 0, canvas.width, canvas.height);

        if (!grid || grid.rows < 2 || grid.cols < 2) return;

        const values =
          layer === "temperature"
            ? grid.temperature
            : layer === "rainfall"
              ? grid.precipitation
              : grid.wind;

        const stops = COLOR_STOPS[layer];
        const minValue = stops[0].value;
        const maxValue = stops[stops.length - 1].value;
        const lut = getLut(layer);

        const rasterWidth = Math.max(160, Math.min(420, Math.round(width / 2)));
        const rasterHeight = Math.max(110, Math.min(300, Math.round(height / 2)));

        const raster = document.createElement("canvas");
        raster.width = rasterWidth;
        raster.height = rasterHeight;

        const rasterContext = raster.getContext("2d");

        if (!rasterContext) return;

        const image = rasterContext.createImageData(rasterWidth, rasterHeight);
        const pixels = image.data;

        const maxRow = grid.rows - 1;
        const maxCol = grid.cols - 1;

        // Which grid columns each screen column falls on (longitude).
        const colIndex = new Int32Array(rasterWidth * 4);
        const colT = new Float32Array(rasterWidth);
        const colOk = new Uint8Array(rasterWidth);

        for (let x = 0; x < rasterWidth; x++) {
          const lng = map.containerPointToLatLng([((x + 0.5) / rasterWidth) * width, 0]).lng;
          const gx = (lng - grid.lonMin) / grid.dLon;

          if (gx < -0.5 || gx > maxCol + 0.5) continue;

          const clamped = Math.min(maxCol, Math.max(0, gx));
          const base = Math.min(maxCol - 1, Math.floor(clamped));

          colOk[x] = 1;
          colT[x] = clamped - base;
          colIndex[x * 4] = clampIndex(base - 1, maxCol);
          colIndex[x * 4 + 1] = base;
          colIndex[x * 4 + 2] = base + 1;
          colIndex[x * 4 + 3] = clampIndex(base + 2, maxCol);
        }

        // Which grid rows each screen row falls on (latitude).
        const rowIndex = new Int32Array(rasterHeight * 4);
        const rowT = new Float32Array(rasterHeight);
        const rowOk = new Uint8Array(rasterHeight);

        for (let y = 0; y < rasterHeight; y++) {
          const lat = map.containerPointToLatLng([0, ((y + 0.5) / rasterHeight) * height]).lat;
          const gy = (lat - grid.latMin) / grid.dLat;

          if (gy < -0.5 || gy > maxRow + 0.5) continue;

          const clamped = Math.min(maxRow, Math.max(0, gy));
          const base = Math.min(maxRow - 1, Math.floor(clamped));

          rowOk[y] = 1;
          rowT[y] = clamped - base;
          rowIndex[y * 4] = clampIndex(base - 1, maxRow);
          rowIndex[y * 4 + 1] = base;
          rowIndex[y * 4 + 2] = base + 1;
          rowIndex[y * 4 + 3] = clampIndex(base + 2, maxRow);
        }

        const baseAlpha = (opacity / 100) * 205;
        const cols = grid.cols;

        for (let y = 0; y < rasterHeight; y++) {
          if (!rowOk[y]) continue;

          const ty = rowT[y];
          const o0 = rowIndex[y * 4] * cols;
          const o1 = rowIndex[y * 4 + 1] * cols;
          const o2 = rowIndex[y * 4 + 2] * cols;
          const o3 = rowIndex[y * 4 + 3] * cols;

          for (let x = 0; x < rasterWidth; x++) {
            if (!colOk[x]) continue;

            const k = x * 4;
            const tx = colT[x];
            const c0 = colIndex[k];
            const c1 = colIndex[k + 1];
            const c2 = colIndex[k + 2];
            const c3 = colIndex[k + 3];

            const v0 = cubic(values[o0 + c0], values[o0 + c1], values[o0 + c2], values[o0 + c3], tx);
            const v1 = cubic(values[o1 + c0], values[o1 + c1], values[o1 + c2], values[o1 + c3], tx);
            const v2 = cubic(values[o2 + c0], values[o2 + c1], values[o2 + c2], values[o2 + c3], tx);
            const v3 = cubic(values[o3 + c0], values[o3 + c1], values[o3 + c2], values[o3 + c3], tx);

            let value = cubic(v0, v1, v2, v3, ty);

            if (layer !== "temperature") value = Math.max(0, value);

            const position = Math.round(
              ((Math.min(maxValue, Math.max(minValue, value)) - minValue) /
                (maxValue - minValue)) *
                (LUT_SIZE - 1)
            );

            let alpha = baseAlpha;

            if (layer === "rainfall") {
              // Keep dry areas transparent so only real precipitation shows.
              alpha *= Math.max(0, Math.min(1, value / 1.2));
            }

            const index = (y * rasterWidth + x) * 4;

            pixels[index] = lut[position * 3];
            pixels[index + 1] = lut[position * 3 + 1];
            pixels[index + 2] = lut[position * 3 + 2];
            pixels[index + 3] = Math.round(Math.max(0, Math.min(225, alpha)));
          }
        }

        rasterContext.putImageData(image, 0, 0);

        context.save();
        context.scale(dpr, dpr);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.globalCompositeOperation = "source-over";
        context.drawImage(raster, 0, 0, width, height);
        context.restore();
      });
    };

    map.on("move", draw);
    map.on("zoom", draw);
    map.on("resize", draw);
    map.on("moveend", draw);
    map.on("zoomend", draw);

    draw();

    return () => {
      cancelAnimationFrame(animationFrame);
      map.off("move", draw);
      map.off("zoom", draw);
      map.off("resize", draw);
      map.off("moveend", draw);
      map.off("zoomend", draw);

      canvas.remove();
    };
  }, [map, grid, layer, opacity]);

  return null;
}

/* -------------------------------------------------------
   GENERAL COMPONENTS
------------------------------------------------------- */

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
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(degrees / 45) % 8];
}

function formatHour(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    hour12: false,
  });
}

function formatNumber(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "--";
  }

  return Number(value.toFixed(digits));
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

/* -------------------------------------------------------
   MAIN STORMX RADAR & SATELLITE MODULE
------------------------------------------------------- */

export default function RadarSatellite() {
  const [layer, setLayer] = useState<Layer>("radar");
  const [opacity, setOpacity] = useState(78);

  const [location, setLocation] = useState<[number, number]>([19.076, 72.8777]);

  const [search, setSearch] = useState("Mumbai");
  const [searching, setSearching] = useState(false);
  const [placeName, setPlaceName] = useState("Mumbai, India");

  const [weather, setWeather] = useState<Weather | null>(null);
  const [hourly, setHourly] = useState<HourlyPoint[]>([]);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [airQuality, setAirQuality] = useState<AirQuality | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [radarHost, setRadarHost] = useState("https://tilecache.rainviewer.com");
  const [radarFrames, setRadarFrames] = useState<RadarFrame[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [radarLoading, setRadarLoading] = useState(true);
  const [radarError, setRadarError] = useState("");
  const [playing, setPlaying] = useState(false);

  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [grid, setGrid] = useState<WeatherGrid | null>(null);
  const [gridLoading, setGridLoading] = useState(false);
  const [gridError, setGridError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const gridRef = useRef<WeatherGrid | null>(null);
  gridRef.current = grid;

  const [activeSection, setActiveSection] = useState("DASHBOARD");
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState(
    "Select a location to inspect current atmospheric conditions. Forecast summaries are generated from the live weather feed."
  );

  const currentRadarFrame = radarFrames[frameIndex] ?? null;

  const isHeatLayer =
    layer === "temperature" || layer === "rainfall" || layer === "wind";

  const gridCount = grid ? grid.rows * grid.cols : 0;

  /* ---------------- WEATHER DATA ---------------- */

  const loadWeather = useCallback(
    async (lat: number, lon: number, signal: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          latitude: String(lat),
          longitude: String(lon),
          current:
            "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,visibility",
          hourly: "temperature_2m,precipitation_probability,wind_speed_10m",
          daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
          forecast_days: "7",
          timezone: "auto",
        });

        const response = await fetch(`${STORMX_API_BASE}/weather?${params}`, { signal });

        if (!response.ok) throw new Error("STORMX weather API request failed");

        const payload = await response.json();
        if (payload.status !== "success" || !payload.data) {
          throw new Error("STORMX returned an invalid weather response");
        }

        const data = payload.data;
        const current = data.current;

        if (!current) throw new Error("Current weather is missing");

        const pressure = current.pressure_msl ?? current.surface_pressure;

        setWeather({
          temperature: current.temperature_2m,
          humidity: current.relative_humidity_2m,
          wind: current.wind_speed_10m,
          pressure: pressure ?? 0,
          precipitation: current.precipitation ?? 0,
          apparentTemperature: current.apparent_temperature ?? current.temperature_2m,
          cloudCover: current.cloud_cover ?? 0,
          windDirection: current.wind_direction_10m ?? 0,
          visibility: current.visibility ?? null,
          time: current.time,
          weatherCode: current.weather_code,
        });

        const hourlyData = data.hourly;

        setHourly(
          (hourlyData?.time ?? []).slice(0, 24).map((time: string, index: number) => ({
            time,
            temperature: hourlyData.temperature_2m?.[index] ?? 0,
            precipitationProbability: hourlyData.precipitation_probability?.[index] ?? 0,
            wind: hourlyData.wind_speed_10m?.[index] ?? 0,
          }))
        );

        const dailyData = data.daily;

        setDaily(
          (dailyData?.time ?? []).map((date: string, index: number) => ({
            date,
            max: dailyData.temperature_2m_max?.[index] ?? 0,
            min: dailyData.temperature_2m_min?.[index] ?? 0,
            precipitationProbability: dailyData.precipitation_probability_max?.[index] ?? 0,
            code: dailyData.weather_code?.[index] ?? -1,
          }))
        );

        try {
          const airParams = new URLSearchParams({
            latitude: String(lat),
            longitude: String(lon),
            current: "us_aqi,pm2_5,pm10",
            timezone: "auto",
          });

          const airResponse = await fetch(`${AIR_QUALITY_BASE}?${airParams}`, { signal });

          if (!airResponse.ok) throw new Error("Air quality unavailable");

          const airData = await airResponse.json();

          if (signal.aborted) return;

          setAirQuality({
            aqi: airData.current?.us_aqi ?? null,
            pm25: airData.current?.pm2_5 ?? null,
            pm10: airData.current?.pm10 ?? null,
          });
        } catch {
          if (!signal.aborted) setAirQuality(null);
        }
      } catch {
        if (signal.aborted) return;

        setWeather(null);
        setHourly([]);
        setDaily([]);
        setAirQuality(null);
        setError("Weather data unavailable. Check your connection and retry.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();

    loadWeather(location[0], location[1], controller.signal);

    // Refresh current conditions and forecast panels every five minutes.
    const refreshInterval = window.setInterval(() => {
      loadWeather(location[0], location[1], controller.signal);
    }, 5 * 60 * 1000);

    return () => {
      window.clearInterval(refreshInterval);
      controller.abort();
    };
  }, [location, loadWeather]);

  /* ---------------- RADAR FEED ---------------- */

  useEffect(() => {
    const controller = new AbortController();

    async function loadRadar() {
      setRadarLoading(true);
      setRadarError("");

      try {
        const response = await fetch(RAINVIEWER_BASE, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) throw new Error("Radar feed unavailable");

        const data = await response.json();

        if (controller.signal.aborted) return;

        if (data.host) setRadarHost(data.host);

        const frames: RadarFrame[] = (data.radar?.past ?? [])
          .filter(
            (frame: RadarFrame) =>
              Number.isFinite(frame.time) && typeof frame.path === "string"
          )
          .sort((a: RadarFrame, b: RadarFrame) => a.time - b.time);

        setRadarFrames(frames);
        setFrameIndex(Math.max(0, frames.length - 1));

        if (!frames.length) setRadarError("No recent radar frames are available.");
      } catch {
        if (!controller.signal.aborted) {
          setRadarFrames([]);
          setRadarError("Radar feed unavailable. Please retry later.");
        }
      } finally {
        if (!controller.signal.aborted) setRadarLoading(false);
      }
    }

    loadRadar();

    return () => controller.abort();
  }, []);

  /* ---------------- WORLD WEATHER GRID ---------------- */

  // Re-check the data every 5 minutes (it is only re-downloaded after 15).
  useEffect(() => {
    const timer = window.setInterval(() => setRefreshTick((tick) => tick + 1), 5 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isHeatLayer || !viewport) return;

    const existing = gridRef.current;

    // Current grid already covers this view and is recent: nothing to load.
    if (existing && gridIsFresh(existing, viewport)) return;

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setGridLoading(true);
      setGridError("");

      try {
        const next = await fetchWeatherGrid(viewport, controller.signal);

        if (!controller.signal.aborted) setGrid(next);
      } catch {
        if (!controller.signal.aborted) {
          setGridError("Weather model grid is currently unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) setGridLoading(false);
      }
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isHeatLayer, viewport, refreshTick]);

  /* ---------------- RADAR PLAYBACK ---------------- */

  useEffect(() => {
    if (!playing || radarFrames.length < 2) return;

    const timer = window.setInterval(() => {
      setFrameIndex((current) => {
        if (current >= radarFrames.length - 1) {
          setPlaying(false);
          return current;
        }

        return current + 1;
      });
    }, 900);

    return () => window.clearInterval(timer);
  }, [playing, radarFrames.length]);

  /* ---------------- LOCATION SEARCH ---------------- */

  async function searchLocation() {
    const query = search.trim();

    if (!query || searching) return;

    setSearching(true);
    setError("");

    try {
      const params = new URLSearchParams({
        name: query,
        count: "1",
        language: "en",
        format: "json",
      });

      const response = await fetch(`${GEOCODING_BASE}?${params}`);

      if (!response.ok) throw new Error("Location search failed");

      const data = await response.json();

      if (!data.results?.length) {
        setError("Location not found. Try another city or region.");
        return;
      }

      const result: GeoResult = data.results[0];

      if (
        !Number.isFinite(result.latitude) ||
        !Number.isFinite(result.longitude)
      ) {
        throw new Error("Invalid coordinates");
      }

      setPlaceName(
        [result.name, result.admin1, result.country].filter(Boolean).join(", ")
      );

      setLocation([result.latitude, result.longitude]);
      setActiveSection("DASHBOARD");
    } catch {
      setError("Location search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  function selectSection(label: string) {
    setActiveSection(label);

    if (label === "SATELLITE") setLayer("satellite");
    if (label === "RADAR") setLayer("radar");
    if (label === "RAINFALL") setLayer("rainfall");
    if (label === "TEMPERATURE") setLayer("temperature");
    if (label === "WIND") setLayer("wind");
  }

  const radarUrl = currentRadarFrame
    ? `${radarHost}${currentRadarFrame.path}/256/{z}/{x}/{y}/2/1_0.png`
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

  const layerDescription = {
    radar: "RAINVIEWER RADAR · OBSERVED PRECIPITATION",
    satellite: "ESRI WORLD IMAGERY · SATELLITE BASEMAP",
    temperature: "OPEN-METEO · INTERPOLATED MODEL TEMPERATURE FIELD",
    rainfall: "OPEN-METEO · INTERPOLATED MODEL PRECIPITATION FIELD",
    wind: "OPEN-METEO · INTERPOLATED MODEL WIND FIELD",
  }[layer];

  const legend = {
    radar: [
      ["LOW", "#35b5ed"],
      ["MODERATE", "#38e58c"],
      ["HIGH", "#ffbd38"],
      ["INTENSE", "#e83cbd"],
    ],
    rainfall: [
      ["0.5 mm", "#00beff"],
      ["2 mm", "#00dca5"],
      ["5 mm", "#5ae637"],
      ["10 mm", "#f5dc1e"],
      ["> 20 mm", "#ff7d19"],
    ],
    // Temperature uses the gradient colour band instead of dots.
    temperature: [],
    wind: [
      ["< 5", "#0050d2"],
      ["10", "#00dcaf"],
      ["20", "#50e141"],
      ["30", "#e1e623"],
      ["> 55", "#f5372d"],
    ],
    satellite: [],
  }[layer];

  function askAssistant() {
    const question = assistantQuestion.trim();

    if (!question) return;

    setAssistantAnswer(
      `Operational summary for ${placeName}:\n\n${
        weather
          ? `Temperature: ${weather.temperature}°C\nRelative humidity: ${weather.humidity}%\nWind: ${weather.wind} km/h from ${compass(weather.windDirection)}\nPrecipitation: ${weather.precipitation} mm\nPressure: ${Math.round(weather.pressure)} hPa\nCloud cover: ${weather.cloudCover}%\nConditions: ${weatherDescription(weather.weatherCode)}`
          : "Weather observations are currently unavailable."
      }\n\nYour query: "${question}"\n\nThis is a data-based dashboard summary, not an AI-generated forecast. Connect an AI backend to enable conversational analysis.`
    );

    setAssistantQuestion("");
  }

  return (
    <div className="rs-command">
      <style jsx>{`
        .rs-command {
          --cyan: #35dfff;
          --blue: #4b9fff;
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

        .brand { display:flex; align-items:center; gap:11px; }
        .brand-mark {
          width:44px; height:44px; display:grid; place-items:center;
          flex-shrink:0;
        }
        .brand-mark img {
          width:44px; height:44px; object-fit:contain; display:block;
          filter:drop-shadow(0 0 10px rgba(54,217,245,0.45));
        }
        .brand-name { font-size:15px; font-weight:800; letter-spacing:2px; }
        .brand-sub { color:var(--muted); font-size:9px; letter-spacing:2.2px; margin-top:3px; }
        .top-status { display:flex; align-items:center; gap:15px; color:var(--muted); font-size:10px; }
        .live-dot { color:var(--green); letter-spacing:1.4px; font-weight:800; }

        .workspace {
          display:grid;
          grid-template-columns:150px minmax(0,1fr) 245px;
          gap:10px; align-items:stretch; min-width:0;
        }
        .sidebar { padding:12px 9px; display:flex; flex-direction:column; gap:6px; }
        .section-label, .eyebrow {
          color:#58cde9; font-size:9px; letter-spacing:1.6px; font-weight:800;
        }
        .nav-button {
          border:1px solid transparent; background:transparent; color:#91b0c2;
          text-align:left; border-radius:4px; padding:9px 8px; cursor:pointer;
          font-size:10px; letter-spacing:.5px; transition:.2s;
        }
        .nav-button:hover, .nav-button.active {
          color:#e4faff; border-color:#17627b; background:#0b3043;
          box-shadow:inset 2px 0 var(--cyan), 0 0 12px #00cfff12;
        }
        .sidebar-note {
          margin-top:auto; padding:9px 7px; border-top:1px solid #17435a;
          color:#7295a9; font-size:9px; line-height:1.6;
        }

        .center-column {
          display:grid; grid-template-rows:auto minmax(430px,1fr) auto;
          gap:10px; min-width:0;
        }
        .map-toolbar {
          padding:10px 12px; display:flex; justify-content:space-between;
          align-items:center; flex-wrap:wrap; gap:9px;
        }
        .map-heading { font-size:13px; font-weight:800; letter-spacing:1px; }
        .map-sub { color:var(--muted); font-size:9px; margin-top:4px; }
        .search { display:flex; gap:5px; }
        .search input, .assistant-input {
          background:#030d17; border:1px solid #20536a; color:#e5faff;
          border-radius:4px; padding:8px 10px; outline:none; min-width:0;
        }
        .search input { width:145px; font-size:10px; }
        .search input:focus, .assistant-input:focus { border-color:var(--cyan); }

        .action-button, .layer-button {
          background:#0a2638; color:#a9d8e8; border:1px solid #20536a;
          border-radius:4px; padding:8px 10px; font-size:9px;
          font-weight:800; letter-spacing:.7px; cursor:pointer; transition:.2s;
        }
        .action-button:disabled, .layer-button:disabled { opacity:.45; cursor:not-allowed; }
        .action-button:hover:not(:disabled), .layer-button:hover:not(:disabled),
        .layer-button.active {
          color:#fff; border-color:var(--cyan); background:#0a3b50;
          box-shadow:0 0 12px #00cfff25;
        }

        .map-shell { position:relative; overflow:hidden; min-height:430px; }
        .map {
          position:absolute; inset:0; height:100%; width:100%;
          background:#061522; isolation:isolate;
        }
        .map :global(.leaflet-control-zoom a) {
          background:#061927; color:var(--cyan); border-color:#17617b;
        }
        .map :global(.leaflet-control-attribution) {
          background:#061522dd; color:#75a9b9;
        }
        .map :global(.leaflet-control-attribution a) { color:var(--cyan); }
        .map-grid {
          pointer-events:none; position:absolute; z-index:450; inset:0;
          background:
            linear-gradient(#00cfff09 1px,transparent 1px),
            linear-gradient(90deg,#00cfff09 1px,transparent 1px);
          background-size:55px 55px; box-shadow:inset 0 0 80px #00101c99;
        }
        .map-hud {
          pointer-events:none; position:absolute; z-index:500; top:58px; left:12px;
          padding:10px 12px; background:#04121ee8; border:1px solid #1682a0;
          border-left:3px solid var(--cyan); border-radius:4px;
          backdrop-filter:blur(8px); max-width:calc(100% - 24px);
        }
        .map-hud strong { display:block; font-size:10px; letter-spacing:1px; }
        .map-hud span { display:block; color:var(--muted); font-size:9px; margin-top:5px; }
        .map-legend {
          position:absolute; z-index:500; bottom:12px; left:12px;
          background:#04121ee8; border:1px solid #20536a; border-radius:4px;
          padding:9px 10px; color:#a8c9d8; font-size:9px;
          max-width:calc(100% - 24px);
        }
        .legend-title { font-size:9px; font-weight:800; letter-spacing:.8px; margin-bottom:7px; }
        .legend-items { display:flex; flex-wrap:wrap; gap:9px; }
        .legend-item { display:flex; align-items:center; gap:4px; white-space:nowrap; }
        .legend-dot { width:8px; height:8px; border-radius:50%; display:inline-block; }

        .temp-scale { width:320px; max-width:100%; padding:0 8px; box-sizing:border-box; }
        .temp-bar {
          height:11px; border-radius:6px; border:1px solid #ffffff2e;
        }
        .temp-ticks { position:relative; height:14px; margin-top:5px; }
        .temp-ticks span {
          position:absolute; top:0; transform:translateX(-50%);
          font-size:8px; color:#9fc3d3; white-space:nowrap;
        }

        .map-bottom { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:7px; }
        .metric-card {
          background:linear-gradient(145deg,#0c2232,#06111c);
          border:1px solid #17445b; border-radius:5px; padding:10px; min-width:0;
        }
        .metric-value {
          color:var(--cyan); font-size:22px; font-weight:800; margin-top:7px;
          text-shadow:0 0 12px #00cfff44; white-space:nowrap;
        }
        .metric-value small { color:#8bb7c9; font-size:10px; margin-left:3px; }
        .metric-detail { display:block; color:#7295a9; font-size:9px; margin-top:4px; }

        .right-column {
          display:grid; grid-template-rows:auto auto auto 1fr; gap:10px; min-width:0;
        }
        .side-panel { padding:12px; min-width:0; }
        .condition-main {
          display:flex; justify-content:space-between; align-items:center; margin:10px 0;
        }
        .temperature { font-size:32px; font-weight:700; }
        .condition-text { color:#9dbbcb; font-size:10px; }
        .detail-list { display:grid; grid-template-columns:1fr 1fr; gap:9px 6px; margin-top:12px; }
        .detail-item span { display:block; color:#7699ad; font-size:9px; }
        .detail-item strong { display:block; color:#d9f5ff; font-size:11px; margin-top:3px; }
        .forecast-row {
          display:grid; grid-template-columns:38px 1fr 58px; align-items:center;
          gap:6px; padding:7px 0; border-bottom:1px solid #153447; font-size:9px;
        }
        .forecast-row:last-child { border-bottom:0; }
        .forecast-date { color:#9bb7c7; }
        .forecast-bar { height:4px; border-radius:5px; background:linear-gradient(90deg,#39aef5,#49e3c0,#f0d65b); }
        .forecast-temp { text-align:right; color:#dff8ff; white-space:nowrap; }
        .alert-line {
          color:#a9c5d3; font-size:9px; line-height:1.55; margin-top:9px;
          padding:8px; background:#081b29; border-left:2px solid var(--green);
        }
        .alert-line.warning { border-left-color:#ffbd55; }

        .lower-grid { display:grid; grid-template-columns:1fr 1.35fr 1fr; gap:10px; min-width:0; }
        .panel { padding:12px; min-width:0; }
        .panel-heading {
          display:flex; justify-content:space-between; gap:8px;
          align-items:center; margin-bottom:12px;
        }
        .panel-title { font-size:10px; letter-spacing:1.2px; font-weight:800; }
        .panel-caption { color:#7899ad; font-size:9px; }
        .layer-list { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
        .layer-button { text-align:left; padding:9px 7px; }
        .timeline-controls { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
        .timeline-range { width:100%; accent-color:var(--cyan); margin:13px 0 7px; }
        .timeline-meta {
          display:flex; justify-content:space-between; gap:8px;
          color:#7899ad; font-size:9px; flex-wrap:wrap;
        }
        .hour-chart {
          height:95px; display:flex; align-items:end; gap:5px; padding-top:10px;
          border-bottom:1px solid #21465a;
        }
        .hour-column {
          flex:1; min-width:0; display:flex; flex-direction:column;
          align-items:center; justify-content:end; gap:4px; height:100%;
        }
        .hour-bar {
          width:100%; max-width:18px; min-height:4px; border-radius:3px 3px 0 0;
          background:linear-gradient(180deg,#40dfff,#2869b6);
        }
        .hour-column span { color:#779bad; font-size:8px; }
        .hour-column small { color:#b5d9e7; font-size:8px; }
        .air-row {
          display:flex; justify-content:space-between; padding:7px 0;
          border-bottom:1px solid #153447; font-size:9px; color:#91b1c2;
        }
        .air-row strong { color:#dff8ff; }
        .assistant-copy {
          color:#9db9c8; font-size:10px; line-height:1.6; min-height:68px;
          margin:10px 0; white-space:pre-line; overflow-wrap:anywhere;
        }
        .assistant-input { width:100%; font-size:10px; }
        .assistant-foot { color:#6e91a5; font-size:8px; margin-top:8px; line-height:1.5; }
        .timeline-panel { display:grid; grid-template-columns:1fr auto; gap:10px; align-items:center; }
        .opacity-control { display:flex; align-items:center; gap:7px; color:#89aabd; font-size:9px; }
        .opacity-control input { width:85px; accent-color:var(--cyan); }
        .footer {
          border:1px solid #17435a; background:#071521; border-radius:5px;
          padding:11px 14px; display:flex; flex-wrap:wrap; justify-content:space-around;
          gap:10px; color:#83a9bc; font-size:9px; letter-spacing:.5px;
        }
        .footer strong {
          color:#d9f5ff; font-size:12px; display:block; margin-bottom:3px;
        }
        .error { color:#ff9999; font-size:10px; margin-top:7px; line-height:1.5; }
        .status-muted { color:#7899ad; font-size:9px; }

        @media(max-width:1100px) {
          .workspace { grid-template-columns:130px minmax(0,1fr); }
          .right-column {
            grid-column:1 / -1; grid-template-columns:repeat(2,minmax(0,1fr));
            grid-template-rows:auto auto;
          }
          .center-column { grid-column:2; grid-row:1; }
          .sidebar { grid-column:1; grid-row:1; }
        }
        @media(max-width:900px) {
          .lower-grid { grid-template-columns:1fr 1fr; }
          .map-bottom { grid-template-columns:repeat(3,minmax(0,1fr)); }
        }
        @media(max-width:760px) {
          .rs-command { padding:6px; }
          .workspace { display:flex; flex-direction:column; }
          .sidebar { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); }
          .sidebar-note { grid-column:1 / -1; }
          .center-column { display:contents; }
          .map-toolbar { order:1; }
          .map-shell { order:2; min-height:390px; }
          .map-bottom { order:3; grid-template-columns:repeat(2,minmax(0,1fr)); }
          .right-column { order:4; display:grid; grid-template-columns:1fr; }
          .lower-grid { grid-template-columns:1fr; }
          .timeline-panel { grid-template-columns:1fr; }
          .top-status { width:100%; justify-content:space-between; flex-wrap:wrap; gap:8px; }
          .search { width:100%; }
          .search input { flex:1; width:100%; }
          .map-hud { top:12px; }
        }
        @media(max-width:420px) {
          .sidebar { grid-template-columns:repeat(2,minmax(0,1fr)); }
          .map-bottom { grid-template-columns:1fr 1fr; }
          .metric-value { font-size:19px; }
          .brand-sub { letter-spacing:1px; font-size:8px; }
          .forecast-row { grid-template-columns:34px 1fr 54px; }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <img src="/stormx-logo.png" alt="STORMX Logo" />
          </div>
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
              onClick={() => selectSection(label)}
            >
              {symbol} &nbsp; {label}
            </button>
          ))}

          <div className="sidebar-note">
            STORMX ATMOSPHERIC MONITORING
            <br />
            Weather: Open-Meteo
            <br />
            Radar: RainViewer
            <br />
            Map: Leaflet / Esri
          </div>
        </aside>

        <main className="center-column">
          <div className="topbar map-toolbar">
            <div>
              <div className="map-heading">INTERACTIVE WEATHER MAP</div>
              <div className="map-sub">
                {placeName} · {location[0].toFixed(3)}° / {location[1].toFixed(3)}°
              </div>
            </div>

            <form
              className="search"
              onSubmit={(event) => {
                event.preventDefault();
                searchLocation();
              }}
            >
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search city or region"
                aria-label="Search city or region"
              />
              <button
                className="action-button"
                type="submit"
                disabled={searching || !search.trim()}
              >
                {searching ? "SEARCHING..." : "LOCATE"}
              </button>
            </form>
          </div>

          <section className="map-shell">
            <MapContainer
              center={location}
              zoom={5}
              minZoom={2}
              maxZoom={12}
              maxBounds={[
                [-85, -180],
                [85, 180],
              ]}
              maxBoundsViscosity={1}
              className="map"
              style={{
                height: "100%",
                width: "100%",
                background: "#061522",
              }}
            >
              <MapController location={location} />
              <ViewportWatcher onChange={setViewport} />

              <TileLayer
                key={layer === "satellite" ? "satellite" : "dark"}
                url={layer === "satellite" ? SATELLITE_BASEMAP : DARK_BASEMAP}
                attribution={
                  layer === "satellite"
                    ? "Tiles © Esri"
                    : "Tiles © Esri — Sources: Esri, HERE, Garmin, OpenStreetMap contributors"
                }
                maxZoom={19}
                noWrap
              />

              {layer === "radar" && radarUrl && (
                <TileLayer
                  key={radarUrl}
                  url={radarUrl}
                  opacity={opacity / 100}
                  attribution="Weather radar © RainViewer"
                  maxNativeZoom={7}
                  maxZoom={12}
                  tileSize={256}
                  zIndex={300}
                  noWrap
                />
              )}

              {isHeatLayer && (
                <GridHeatmap
                  grid={grid}
                  layer={layer as HeatLayer}
                  opacity={opacity}
                />
              )}
            </MapContainer>

            <div className="map-grid" />

            <div className="map-hud">
              <strong>● GEOSPATIAL DISPLAY / {layer.toUpperCase()}</strong>
              <span>{layerDescription}</span>
              <span>
                POSITION LOCK: {location[0].toFixed(2)}, {location[1].toFixed(2)}
              </span>
              <span>
                {layer === "radar"
                  ? radarLoading
                    ? "RADAR FEED: CONNECTING..."
                    : radarError
                      ? "RADAR FEED: UNAVAILABLE"
                      : "RADAR FEED: CONNECTED"
                  : layer === "satellite"
                    ? "SATELLITE IMAGERY BASEMAP ACTIVE"
                    : gridLoading
                      ? "MODEL FIELD: LOADING..."
                      : gridError
                        ? "MODEL FIELD: UNAVAILABLE"
                        : `CONTINUOUS MODEL FIELD: ${gridCount} SAMPLES`}
              </span>
            </div>

            {(layer === "temperature" || legend.length > 0) && (
              <div className="map-legend">
                <div className="legend-title">
                  {layer === "radar"
                    ? "RADAR PRECIPITATION"
                    : layer === "rainfall"
                      ? "MODEL PRECIPITATION · MM"
                      : layer === "temperature"
                        ? "MODEL TEMPERATURE · °C"
                        : "MODEL WIND SPEED · KM/H"}
                </div>

                {layer === "temperature" ? (
                  <div className="temp-scale">
                    <div className="temp-bar" style={{ background: TEMP_GRADIENT }} />
                    <div className="temp-ticks">
                      {TEMP_TICKS.map((tick) => (
                        <span
                          key={tick}
                          style={{
                            left: `${((tick - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * 100}%`,
                          }}
                        >
                          {tick}°
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="legend-items">
                    {legend.map(([label, color]) => (
                      <span className="legend-item" key={label}>
                        <i className="legend-dot" style={{ background: color }} />
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <div className="map-bottom">
            <Metric
              label="WIND SPEED"
              value={weather ? formatNumber(weather.wind) : "--"}
              unit="km/h"
              detail={weather ? `${compass(weather.windDirection)} direction` : "Awaiting feed"}
            />
            <Metric
              label="PRECIPITATION"
              value={weather ? formatNumber(weather.precipitation) : "--"}
              unit="mm"
              detail="Current observation"
            />
            <Metric
              label="PRESSURE"
              value={weather ? Math.round(weather.pressure) : "--"}
              unit="hPa"
              detail="Mean sea-level"
            />
            <Metric
              label="HUMIDITY"
              value={weather ? weather.humidity : "--"}
              unit="%"
              detail="Relative humidity"
            />
            <Metric
              label="CLOUD COVER"
              value={weather ? weather.cloudCover : "--"}
              unit="%"
              detail="Total cloud fraction"
            />
          </div>
        </main>

        <aside className="right-column">
          <section className="side-panel">
            <div className="section-label">CURRENT CONDITIONS</div>

            <div className="condition-main">
              <div>
                <div className="temperature">
                  {weather ? `${Math.round(weather.temperature)}°` : "--°"}
                  <span style={{ fontSize: 14 }}>C</span>
                </div>
                <div className="condition-text">
                  {weather ? weatherDescription(weather.weatherCode) : "Loading observations"}
                </div>
              </div>
              <div style={{ color: "#53dfff", fontSize: 27 }}>◌</div>
            </div>

            <div className="condition-text">{placeName}</div>

            <div className="detail-list">
              <div className="detail-item">
                <span>Feels like</span>
                <strong>{weather ? `${formatNumber(weather.apparentTemperature)}°C` : "--"}</strong>
              </div>
              <div className="detail-item">
                <span>Humidity</span>
                <strong>{weather ? `${weather.humidity}%` : "--"}</strong>
              </div>
              <div className="detail-item">
                <span>Wind</span>
                <strong>{weather ? `${formatNumber(weather.wind)} km/h` : "--"}</strong>
              </div>
              <div className="detail-item">
                <span>Pressure</span>
                <strong>{weather ? `${Math.round(weather.pressure)} hPa` : "--"}</strong>
              </div>
              <div className="detail-item">
                <span>Visibility</span>
                <strong>
                  {weather?.visibility !== null && weather?.visibility !== undefined
                    ? `${(weather.visibility / 1000).toFixed(1)} km`
                    : "--"}
                </strong>
              </div>
              <div className="detail-item">
                <span>Observation time</span>
                <strong>
                  {weather
                    ? new Date(weather.time).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "--"}
                </strong>
              </div>
            </div>

            {loading && (
              <div className="panel-caption" style={{ marginTop: 10 }}>
                Refreshing weather observations…
              </div>
            )}
            {error && <div className="error">{error}</div>}
          </section>

          <section className="side-panel">
            <div className="panel-heading">
              <span className="section-label">7-DAY FORECAST</span>
              <span className="panel-caption">OPEN-METEO</span>
            </div>

            {daily.slice(0, 7).map((day) => (
              <div className="forecast-row" key={day.date}>
                <span className="forecast-date">
                  {new Date(day.date + "T12:00:00").toLocaleDateString([], {
                    weekday: "short",
                  })}
                </span>
                <div>
                  <div
                    className="forecast-bar"
                    style={{
                      width: `${Math.max(8, Math.min(100, day.precipitationProbability))}%`,
                    }}
                  />
                  <span className="panel-caption">
                    {weatherDescription(day.code)} · {day.precipitationProbability}% rain
                  </span>
                </div>
                <span className="forecast-temp">
                  {Math.round(day.max)}° / {Math.round(day.min)}°
                </span>
              </div>
            ))}

            {!daily.length && (
              <div className="panel-caption">
                {loading ? "Forecast data loading…" : "Forecast data unavailable."}
              </div>
            )}
          </section>

          <section className="side-panel">
            <div className="section-label">OPERATIONAL WEATHER STATUS</div>
            <div
              className={`alert-line ${
                weather && (weather.wind >= 40 || weather.precipitation >= 5)
                  ? "warning"
                  : ""
              }`}
            >
              {currentCondition}
            </div>
            <div className="alert-line">{advisory}</div>
            <div className="assistant-foot">
              Threshold-based indicators only. Not an official emergency warning service.
            </div>
          </section>

          <section className="side-panel">
            <div className="section-label">AI CLIMATE ASSISTANT</div>
            <div className="assistant-copy">{assistantAnswer}</div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                askAssistant();
              }}
            >
              <input
                className="assistant-input"
                value={assistantQuestion}
                onChange={(event) => setAssistantQuestion(event.target.value)}
                placeholder="Ask about current weather…"
              />
              <button
                className="action-button"
                type="submit"
                disabled={!assistantQuestion.trim()}
                style={{ width: "100%", marginTop: 7 }}
              >
                ANALYZE CONDITIONS
              </button>
            </form>
            <div className="assistant-foot">
              ASSISTANT UI PREVIEW · AI BACKEND NOT CONNECTED
            </div>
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
            <button
              className={`layer-button ${layer === "radar" ? "active" : ""}`}
              onClick={() => {
                setLayer("radar");
                setActiveSection("RADAR");
              }}
            >
              ◉ Radar
            </button>
            <button
              className={`layer-button ${layer === "satellite" ? "active" : ""}`}
              onClick={() => {
                setLayer("satellite");
                setActiveSection("SATELLITE");
              }}
            >
              ◎ Satellite
            </button>
            <button
              className={`layer-button ${layer === "rainfall" ? "active" : ""}`}
              onClick={() => {
                setLayer("rainfall");
                setActiveSection("RAINFALL");
              }}
            >
              ⌖ Rainfall
            </button>
            <button
              className={`layer-button ${layer === "temperature" ? "active" : ""}`}
              onClick={() => {
                setLayer("temperature");
                setActiveSection("TEMPERATURE");
              }}
            >
              ♨ Temperature
            </button>
            <button
              className={`layer-button ${layer === "wind" ? "active" : ""}`}
              onClick={() => {
                setLayer("wind");
                setActiveSection("WIND");
              }}
            >
              ≋ Wind
            </button>
            <button className="layer-button" onClick={() => setOpacity(78)}>
              ↻ Reset opacity
            </button>
          </div>

          <div className="opacity-control" style={{ marginTop: 14 }}>
            <span>OPACITY</span>
            <input
              type="range"
              min="10"
              max="100"
              value={opacity}
              onChange={(event) => setOpacity(Number(event.target.value))}
            />
            <strong>{opacity}%</strong>
          </div>

          <div className="panel-caption" style={{ marginTop: 9 }}>
            {layer === "radar"
              ? "RainViewer observed radar. Coverage and precipitation availability vary by region."
              : layer === "satellite"
                ? "Esri satellite imagery basemap."
                : "Continuous interpolated weather-model field. Colours are derived from Open-Meteo model samples."}
          </div>

          {gridError && <div className="error">{gridError}</div>}
        </div>

        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">TIMELINE PLAYBACK CONTROLS</span>
            <span className="panel-caption">RADAR HISTORY</span>
          </div>

          <div className="timeline-panel">
            <div className="timeline-controls">
              <button
                className="action-button"
                disabled={!radarFrames.length}
                onClick={() => {
                  setPlaying(false);
                  setFrameIndex(0);
                }}
              >
                FIRST
              </button>
              <button
                className="action-button"
                disabled={radarFrames.length < 2}
                onClick={() => {
                  if (playing && frameIndex >= radarFrames.length - 1) {
                    setFrameIndex(0);
                  }
                  setPlaying(!playing);
                }}
              >
                {playing ? "PAUSE" : "PLAY"}
              </button>
              <button
                className="action-button"
                disabled={!radarFrames.length}
                onClick={() => {
                  setPlaying(false);
                  setFrameIndex((current) => Math.max(0, current - 1));
                }}
              >PREV
              </button>
              <button
                className="action-button"
                disabled={!radarFrames.length}
                onClick={() => {
                  setPlaying(false);
                  setFrameIndex((current) => Math.min(radarFrames.length - 1, current + 1));
                }}
              >
                NEXT
              </button>
            </div>

            <span className="panel-caption">
              {radarFrames.length
                ? `${frameIndex + 1} / ${radarFrames.length} FRAMES`
                : radarLoading
                  ? "LOADING"
                  : "NO FRAMES"}
            </span>
          </div>

          <input
            className="timeline-range"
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

          <div className="timeline-meta">
            <span>OLDEST</span>
            <strong>
              {currentRadarFrame
                ? new Date(currentRadarFrame.time * 1000).toLocaleString()
                : radarLoading
                  ? "Loading radar feed…"
                  : "Awaiting radar feed"}
            </strong>
            <span>LATEST</span>
          </div>

          {radarError && <div className="error">{radarError}</div>}
        </div>

        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">AIR QUALITY INDEX</span>
            <span className="panel-caption">OPEN-METEO</span>
          </div>

          <div
            className="metric-value"
            style={{
              color:
                airQuality?.aqi !== null &&
                airQuality?.aqi !== undefined &&
                airQuality.aqi > 100
                  ? "#ffbd55"
                  : "#4ce6b0",
            }}
          >
            {airQuality?.aqi ?? "--"}
            <small>US AQI</small>
          </div>

          <div className="air-row">
            <span>PM2.5</span>
            <strong>{formatNumber(airQuality?.pm25 ?? null)} µg/m³</strong>
          </div>
          <div className="air-row">
            <span>PM10</span>
            <strong>{formatNumber(airQuality?.pm10 ?? null)} µg/m³</strong>
          </div>
          <div className="panel-caption" style={{ marginTop: 9 }}>
            Air quality readings are separate from the weather forecast feed.
          </div>
        </div>
      </section>

      <section className="lower-grid">
        <div className="panel" style={{ gridColumn: "span 2" }}>
          <div className="panel-heading">
            <span className="panel-title">
              24-HOUR TEMPERATURE & PRECIPITATION OUTLOOK
            </span>
            <span className="panel-caption">HOURLY MODEL FORECAST</span>
          </div>

          <div className="hour-chart">
            {hourly
              .filter((_, index) => index % 2 === 0)
              .slice(0, 12)
              .map((point) => {
                const height = Math.max(
                  8,
                  Math.min(100, ((point.temperature + 10) / 60) * 100)
                );

                return (
                  <div
                    className="hour-column"
                    key={point.time}
                    title={`${point.temperature}°C · ${point.precipitationProbability}% precipitation probability · ${point.wind} km/h wind`}
                  >
                    <small>{Math.round(point.temperature)}°</small>
                    <div
                      className="hour-bar"
                      style={{
                        height: `${height}%`,
                        opacity: 0.55 + point.precipitationProbability / 220,
                      }}
                    />
                    <span>{formatHour(point.time)}</span>
                  </div>
                );
              })}

            {!hourly.length && (
              <span className="panel-caption">Hourly forecast unavailable.</span>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <span className="panel-title">WIND & ATMOSPHERIC ANALYSIS</span>
            <span className="panel-caption">CURRENT</span>
          </div>

          <Metric
            label="WIND DIRECTION"
            value={weather ? compass(weather.windDirection) : "--"}
            detail={weather ? `${weather.windDirection}° bearing` : "Awaiting feed"}
          />
          <div style={{ height: 7 }} />
          <Metric
            label="APPARENT TEMPERATURE"
            value={weather ? formatNumber(weather.apparentTemperature) : "--"}
            unit="°C"
            detail="Feels-like temperature"
          />
        </div>
      </section>

      <footer className="footer">
        <span>
          <strong>RAINVIEWER</strong>
          Radar imagery
        </span>
        <span>
          <strong>OPEN-METEO</strong>
          Weather & model grid
        </span>
        <span>
          <strong>ESRI</strong>
          Satellite basemap
        </span>
        <span>
          <strong>{radarFrames.length || "--"}</strong>
          Radar frames loaded
        </span>
        <span>
          <strong>{gridCount || "--"}</strong>
          Model grid points
        </span>
        <span>
          <strong>{loading ? "SYNCING" : "ONLINE"}</strong>
          Weather feed status
        </span>
      </footer>
    </div>
  );
}
