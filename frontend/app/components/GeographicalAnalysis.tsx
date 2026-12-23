"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  Rectangle,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./observatory-modules.css";

const STORMX_API_BASE = (
  process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1"
).replace(/\/$/, "");

const OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_AQ = "https://air-quality-api.open-meteo.com/v1/air-quality";
const OPEN_METEO_ELEV = "https://api.open-meteo.com/v1/elevation";
const OPEN_METEO_GEO = "https://geocoding-api.open-meteo.com/v1/search";

type HeatmapKey =
  | "temperature"
  | "apparent_temperature"
  | "precipitation"
  | "wind_speed"
  | "humidity"
  | "pressure_msl"
  | "cloud_cover"
  | "elevation"
  | "uv_index"
  | "aqi";

type BasemapKey = "dark" | "satellite" | "topo" | "osm";
type ToolMode = "inspect" | "distance" | "radius";

type ObservatoryPoint = {
  latitude: number;
  longitude: number;
  elevation: number;
  temperature: number | null;
  apparent_temperature: number | null;
  humidity: number | null;
  precipitation: number | null;
  cloud_cover: number | null;
  pressure_msl: number | null;
  surface_pressure: number | null;
  wind_speed: number | null;
  wind_direction: number | null;
  wind_gusts: number | null;
  weather_code: number | null;
  uv_index: number | null;
  solar_radiation: number | null;
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
};

type Station = {
  id: string;
  name: string;
  country: string;
  region: string;
  climate: string;
  lat: number;
  lon: number;
};

type GridState = {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
  rows: number;
  cols: number;
  points: ObservatoryPoint[];
  fetchedAt: string;
  sourceLabel: string;
};

type Viewport = { south: number; west: number; north: number; east: number };

type ElevationSample = {
  index: number;
  latitude: number;
  longitude: number;
  distance_km: number;
  elevation_m: number;
};

type DistanceResult = {
  distance_km: number;
  distance_m: number;
  initial_bearing_degrees: number;
  source: string;
};

type AreaResult = {
  area_km2: number;
  circumference_km: number;
  min_latitude: number;
  max_latitude: number;
  min_longitude: number;
  max_longitude: number;
  crosses_antimeridian: boolean;
  source: string;
};

const DEFAULT_STATIONS: Station[] = [
  { id: "BOM", name: "Mumbai Observatory", country: "India", region: "South Asia", climate: "Tropical Monsoon", lat: 19.076, lon: 72.8777 },
  { id: "DEL", name: "New Delhi Station", country: "India", region: "South Asia", climate: "Humid Subtropical", lat: 28.6139, lon: 77.209 },
  { id: "BLR", name: "Bengaluru Central", country: "India", region: "South Asia", climate: "Tropical Savanna", lat: 12.9716, lon: 77.5946 },
  { id: "MAA", name: "Chennai Coastal", country: "India", region: "South Asia", climate: "Tropical Wet-Dry", lat: 13.0827, lon: 80.2707 },
  { id: "CCU", name: "Kolkata Bay Station", country: "India", region: "South Asia", climate: "Tropical Monsoon", lat: 22.5726, lon: 88.3639 },
  { id: "DXB", name: "Dubai Arid Lab", country: "UAE", region: "Middle East", climate: "Hot Desert", lat: 25.2048, lon: 55.2708 },
  { id: "SIN", name: "Singapore Equatorial", country: "Singapore", region: "Southeast Asia", climate: "Tropical Rainforest", lat: 1.3521, lon: 103.8198 },
  { id: "TYO", name: "Tokyo Bay Met", country: "Japan", region: "East Asia", climate: "Humid Subtropical", lat: 35.6762, lon: 139.6503 },
  { id: "LHR", name: "London Greenwich", country: "United Kingdom", region: "Europe", climate: "Temperate Oceanic", lat: 51.5072, lon: -0.1276 },
  { id: "RKV", name: "Reykjavik Subpolar", country: "Iceland", region: "North Atlantic", climate: "Subpolar Oceanic", lat: 64.1466, lon: -21.9426 },
  { id: "CAI", name: "Cairo Nile Station", country: "Egypt", region: "North Africa", climate: "Hot Desert", lat: 30.0444, lon: 31.2357 },
  { id: "NBO", name: "Nairobi Highland", country: "Kenya", region: "East Africa", climate: "Subtropical Highland", lat: -1.2921, lon: 36.8219 },
  { id: "CPT", name: "Cape Town Maritime", country: "South Africa", region: "Southern Africa", climate: "Mediterranean", lat: -33.9249, lon: 18.4241 },
  { id: "NYC", name: "New York Coastal", country: "USA", region: "North America", climate: "Humid Subtropical", lat: 40.7128, lon: -74.006 },
  { id: "MIA", name: "Miami Hurricane Lab", country: "USA", region: "North America", climate: "Tropical Monsoon", lat: 25.7617, lon: -80.1918 },
  { id: "SFO", name: "San Francisco Bay", country: "USA", region: "North America", climate: "Warm Mediterranean", lat: 37.7749, lon: -122.4194 },
  { id: "MEX", name: "Mexico City Plateau", country: "Mexico", region: "Central America", climate: "Subtropical Highland", lat: 19.4326, lon: -99.1332 },
  { id: "MAO", name: "Manaus Amazon Flux", country: "Brazil", region: "South America", climate: "Tropical Rainforest", lat: -3.119, lon: -60.0217 },
  { id: "GRU", name: "São Paulo South", country: "Brazil", region: "South America", climate: "Humid Subtropical", lat: -23.5505, lon: -46.6333 },
  { id: "SYD", name: "Sydney Harbour Met", country: "Australia", region: "Oceania", climate: "Humid Subtropical", lat: -33.8688, lon: 151.2093 },
];

const BASEMAPS: Record<BasemapKey, { label: string; url: string; attr: string }> = {
  dark: {
    label: "DARK COMMAND",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attr: "Esri Dark Gray Canvas",
  },
  satellite: {
    label: "SATELLITE",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attr: "Esri World Imagery",
  },
  topo: {
    label: "TOPOGRAPHIC",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attr: "Esri World Topographic",
  },
  osm: {
    label: "STREET MAP",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attr: "OpenStreetMap",
  },
};

type ColorStop = [number, [number, number, number]];

const HEATMAP_META: Record<
  HeatmapKey,
  {
    label: string;
    short: string;
    unit: string;
    min: number;
    max: number;
    stops: ColorStop[];
    description: string;
  }
> = {
  temperature: {
    label: "Temperature",
    short: "TEMP",
    unit: "°C",
    min: -15,
    max: 45,
    description: "2m surface air temperature thermal field",
    stops: [
      [0.0, [48, 42, 165]],
      [0.2, [34, 118, 226]],
      [0.4, [38, 212, 200]],
      [0.6, [132, 234, 102]],
      [0.8, [255, 190, 56]],
      [1.0, [232, 48, 64]],
    ],
  },
  apparent_temperature: {
    label: "Heat Index",
    short: "FEELS",
    unit: "°C",
    min: -15,
    max: 50,
    description: "Perceived thermal comfort (wind chill & humidity adjusted)",
    stops: [
      [0.0, [30, 64, 175]],
      [0.25, [56, 189, 248]],
      [0.5, [74, 222, 128]],
      [0.72, [251, 191, 36]],
      [0.88, [249, 115, 22]],
      [1.0, [190, 18, 60]],
    ],
  },
  precipitation: {
    label: "Rainfall",
    short: "RAIN",
    unit: "mm",
    min: 0,
    max: 15,
    description: "Instantaneous precipitation intensity distribution",
    stops: [
      [0.0, [8, 25, 45]],
      [0.12, [14, 116, 144]],
      [0.35, [34, 211, 238]],
      [0.6, [74, 222, 128]],
      [0.82, [250, 204, 21]],
      [1.0, [239, 68, 68]],
    ],
  },
  wind_speed: {
    label: "Wind Field",
    short: "WIND",
    unit: "km/h",
    min: 0,
    max: 65,
    description: "10m surface wind velocity magnitude",
    stops: [
      [0.0, [15, 38, 72]],
      [0.25, [32, 142, 204]],
      [0.5, [52, 211, 153]],
      [0.75, [251, 191, 36]],
      [0.9, [249, 115, 22]],
      [1.0, [217, 70, 239]],
    ],
  },
  humidity: {
    label: "Humidity",
    short: "HUMID",
    unit: "%",
    min: 10,
    max: 100,
    description: "Relative atmospheric moisture saturation",
    stops: [
      [0.0, [168, 85, 24]],
      [0.25, [234, 179, 8]],
      [0.5, [52, 211, 153]],
      [0.75, [14, 165, 233]],
      [1.0, [67, 56, 202]],
    ],
  },
  pressure_msl: {
    label: "Pressure",
    short: "MSLP",
    unit: "hPa",
    min: 985,
    max: 1035,
    description: "Mean sea-level barometric pressure field",
    stops: [
      [0.0, [190, 24, 93]],
      [0.25, [147, 51, 234]],
      [0.5, [56, 189, 248]],
      [0.75, [52, 211, 153]],
      [1.0, [250, 204, 21]],
    ],
  },
  cloud_cover: {
    label: "Cloud Cover",
    short: "CLOUD",
    unit: "%",
    min: 0,
    max: 100,
    description: "Total atmospheric cloud fraction",
    stops: [
      [0.0, [10, 28, 60]],
      [0.3, [30, 82, 136]],
      [0.6, [110, 152, 188]],
      [0.85, [196, 216, 232]],
      [1.0, [244, 249, 255]],
    ],
  },
  elevation: {
    label: "Topography",
    short: "ELEV",
    unit: "m",
    min: 0,
    max: 3500,
    description: "Digital elevation / terrain relief heatmap",
    stops: [
      [0.0, [14, 52, 92]],
      [0.08, [26, 118, 92]],
      [0.28, [88, 166, 78]],
      [0.52, [202, 178, 86]],
      [0.76, [156, 98, 64]],
      [1.0, [238, 242, 248]],
    ],
  },
  uv_index: {
    label: "UV / Solar",
    short: "UV",
    unit: "UV",
    min: 0,
    max: 12,
    description: "Ultraviolet radiation hazard index",
    stops: [
      [0.0, [20, 42, 74]],
      [0.22, [34, 197, 94]],
      [0.45, [250, 204, 21]],
      [0.7, [249, 115, 22]],
      [0.88, [239, 68, 68]],
      [1.0, [192, 38, 211]],
    ],
  },
  aqi: {
    label: "Air Quality",
    short: "AQI",
    unit: "US AQI",
    min: 0,
    max: 250,
    description: "US EPA Air Quality Index (particulate & ozone composite)",
    stops: [
      [0.0, [34, 197, 94]],
      [0.22, [163, 230, 53]],
      [0.42, [250, 204, 21]],
      [0.62, [249, 115, 22]],
      [0.82, [239, 68, 68]],
      [1.0, [126, 34, 206]],
    ],
  },
};

function sampleColor(stops: ColorStop[], tRaw: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, tRaw));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / Math.max(1e-6, t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

function gradientCss(stops: ColorStop[]): string {
  return `linear-gradient(90deg, ${stops
    .map(([t, [r, g, b]]) => `rgb(${r},${g},${b}) ${Math.round(t * 100)}%`)
    .join(", ")})`;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371.0088;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return { km: R * c, bearing };
}

function interpolateArc(
  a: [number, number],
  b: [number, number],
  steps = 28
): [number, number][] {
  const p1 = (a[0] * Math.PI) / 180;
  const l1 = (a[1] * Math.PI) / 180;
  const p2 = (b[0] * Math.PI) / 180;
  const l2 = (b[1] * Math.PI) / 180;
  const d =
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin((p2 - p1) / 2) ** 2 +
            Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2
        )
      )
    );
  if (d < 1e-6) return [a, b];
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    pts.push([
      (Math.atan2(z, Math.sqrt(x * x + y * y)) * 180) / Math.PI,
      (Math.atan2(y, x) * 180) / Math.PI,
    ]);
  }
  return pts;
}

function HeatmapCanvasOverlay({
  grid,
  metric,
  opacity,
  enabled,
}: {
  grid: GridState | null;
  metric: HeatmapKey;
  opacity: number;
  enabled: boolean;
}) {
  const map = useMap();
  const overlayRef = useRef<L.ImageOverlay | null>(null);

  useEffect(() => {
    if (overlayRef.current) {
      map.removeLayer(overlayRef.current);
      overlayRef.current = null;
    }
    if (!grid || !enabled || grid.rows < 2 || grid.cols < 2) return;

    const meta = HEATMAP_META[metric];
    const width = 220;
    const height = 160;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(width, height);

    const getVal = (r: number, c: number): number | null => {
      const pt = grid.points[r * grid.cols + c];
      if (!pt) return null;
      const v = pt[metric];
      return typeof v === "number" && Number.isFinite(v) ? v : null;
    };

    let validAny = false;
    for (let y = 0; y < height; y++) {
      // y=0 is top (latMax)
      const rf = (1 - y / (height - 1)) * (grid.rows - 1);
      const r0 = Math.floor(rf);
      const r1 = Math.min(grid.rows - 1, r0 + 1);
      const tr = rf - r0;

      for (let x = 0; x < width; x++) {
        const cf = (x / (width - 1)) * (grid.cols - 1);
        const c0 = Math.floor(cf);
        const c1 = Math.min(grid.cols - 1, c0 + 1);
        const tc = cf - c0;

        const v00 = getVal(r0, c0);
        const v10 = getVal(r0, c1);
        const v01 = getVal(r1, c0);
        const v11 = getVal(r1, c1);

        let val: number | null = null;
        if (v00 !== null && v10 !== null && v01 !== null && v11 !== null) {
          val =
            v00 * (1 - tc) * (1 - tr) +
            v10 * tc * (1 - tr) +
            v01 * (1 - tc) * tr +
            v11 * tc * tr;
        } else {
          const pool = [v00, v10, v01, v11].filter((v): v is number => v !== null);
          if (pool.length) val = pool.reduce((a, b) => a + b, 0) / pool.length;
        }

        const idx = (y * width + x) * 4;
        if (val === null) {
          img.data[idx + 3] = 0;
          continue;
        }
        validAny = true;
        const norm = (val - meta.min) / Math.max(1e-6, meta.max - meta.min);
        const [r, g, b] = sampleColor(meta.stops, norm);
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        // Soft transparency for near-zero rainfall so basemap stays readable
        const alphaScale =
          metric === "precipitation" && val < 0.05 ? 0.14 : 1.0;
        img.data[idx + 3] = Math.round(220 * alphaScale);
      }
    }

    if (!validAny) return;
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL("image/png");
    const bounds: L.LatLngBoundsExpression = [
      [grid.latMin, grid.lonMin],
      [grid.latMax, grid.lonMax],
    ];
    const overlay = L.imageOverlay(url, bounds, {
      opacity: opacity / 100,
      interactive: false,
      zIndex: 250,
    }).addTo(map);
    overlayRef.current = overlay;

    return () => {
      if (overlayRef.current) {
        map.removeLayer(overlayRef.current);
        overlayRef.current = null;
      }
    };
  }, [map, grid, metric, opacity, enabled]);

  return null;
}

function WindVectorsLayer({
  grid,
  show,
}: {
  grid: GridState | null;
  show: boolean;
}) {
  const map = useMap();
  const groupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (groupRef.current) {
      map.removeLayer(groupRef.current);
      groupRef.current = null;
    }
    if (!grid || !show) return;

    const group = L.layerGroup();
    grid.points.forEach((pt) => {
      if (pt.wind_speed === null || pt.wind_direction === null) return;
      const rot = (pt.wind_direction + 180) % 360;
      const spd = pt.wind_speed;
      const color =
        spd > 45 ? "#ff6579" : spd > 28 ? "#ffb45c" : spd > 14 ? "#36d9f5" : "#89b7ce";
      const icon = L.divIcon({
        className: "",
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        html: `<div style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;transform:rotate(${rot}deg);pointer-events:none;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M12 3L12 20M12 3L7 9M12 3L17 9" stroke="${color}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>`,
      });
      L.marker([pt.latitude, pt.longitude], { icon, interactive: false }).addTo(group);
    });
    group.addTo(map);
    groupRef.current = group;

    return () => {
      if (groupRef.current) {
        map.removeLayer(groupRef.current);
        groupRef.current = null;
      }
    };
  }, [map, grid, show]);

  return null;
}

function MapEventsBridge({
  onViewport,
  onClick,
  onHover,
}: {
  onViewport: (v: Viewport) => void;
  onClick: (lat: number, lon: number) => void;
  onHover: (lat: number, lon: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const emit = () => {
      const b = map.getBounds();
      onViewport({
        south: Math.max(-78, b.getSouth()),
        north: Math.min(78, b.getNorth()),
        west: Math.max(-179, b.getWest()),
        east: Math.min(179, b.getEast()),
      });
    };
    emit();
  }, [map, onViewport]);

  useMapEvents({
    moveend: () => {
      const b = map.getBounds();
      onViewport({
        south: Math.max(-78, b.getSouth()),
        north: Math.min(78, b.getNorth()),
        west: Math.max(-179, b.getWest()),
        east: Math.min(179, b.getEast()),
      });
    },
    click: (e) => {
      onClick(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
    },
    mousemove: (e) => {
      onHover(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
}

function FlyToTarget({ target }: { target: [number, number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo([target[0], target[1]], target[2], { duration: 1.0 });
    }
  }, [map, target]);
  return null;
}

function WindRoseSvg({ points }: { points: ObservatoryPoint[] }) {
  const bins = useMemo(() => {
    const counts = new Array(8).fill(0);
    const speedSum = new Array(8).fill(0);
    points.forEach((p) => {
      if (p.wind_direction === null || p.wind_speed === null) return;
      const idx = Math.round(((p.wind_direction % 360) + 360) % 360 / 45) % 8;
      counts[idx] += 1;
      speedSum[idx] += p.wind_speed;
    });
    const maxC = Math.max(1, ...counts);
    return counts.map((c, i) => ({
      dir: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][i],
      angle: i * 45,
      count: c,
      ratio: c / maxC,
      avg: c > 0 ? speedSum[i] / c : 0,
    }));
  }, [points]);

  const cx = 86;
  const cy = 86;
  const maxR = 62;

  return (
    <svg viewBox="0 0 172 172" style={{ width: "100%", maxWidth: 185, margin: "0 auto", display: "block" }}>
      {[0.33, 0.66, 1].map((r) => (
        <circle
          key={r}
          cx={cx}
          cy={cy}
          r={maxR * r}
          fill="none"
          stroke="rgba(105,164,195,0.18)"
          strokeDasharray="3 3"
        />
      ))}
      {bins.map((b) => {
        const a0 = ((b.angle - 18 - 90) * Math.PI) / 180;
        const a1 = ((b.angle + 18 - 90) * Math.PI) / 180;
        const r = Math.max(8, b.ratio * maxR);
        const x1 = cx + r * Math.cos(a0);
        const y1 = cy + r * Math.sin(a0);
        const x2 = cx + r * Math.cos(a1);
        const y2 = cy + r * Math.sin(a1);
        const lx = cx + (maxR + 13) * Math.cos(((b.angle - 90) * Math.PI) / 180);
        const ly = cy + (maxR + 13) * Math.sin(((b.angle - 90) * Math.PI) / 180);
        const fill = b.avg > 28 ? "rgba(255,101,121,0.68)" : b.avg > 16 ? "rgba(255,180,92,0.66)" : "rgba(54,217,245,0.62)";
        return (
          <g key={b.dir}>
            <path
              d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`}
              fill={fill}
              stroke="#36d9f5"
              strokeWidth="0.7"
            >
              <title>{`${b.dir}: ${b.count} samples · avg ${b.avg.toFixed(1)} km/h`}</title>
            </path>
            <text
              x={lx}
              y={ly + 3}
              textAnchor="middle"
              fontSize="9"
              fill="#8fb0c4"
              fontFamily="IBM Plex Mono, monospace"
            >
              {b.dir}
            </text>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="4" fill="#36d9f5" />
    </svg>
  );
}

function ElevationChart({ samples }: { samples: ElevationSample[] }) {
  if (samples.length < 2) return null;
  const w = 520;
  const h = 150;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const minE = Math.min(0, ...samples.map((s) => s.elevation_m));
  const maxE = Math.max(minE + 50, ...samples.map((s) => s.elevation_m));
  const maxD = Math.max(1, samples[samples.length - 1].distance_km);

  const px = (d: number) => padL + (d / maxD) * (w - padL - padR);
  const py = (e: number) => padT + (1 - (e - minE) / (maxE - minE)) * (h - padT - padB);

  const line = samples.map((s, i) => `${i === 0 ? "M" : "L"}${px(s.distance_km).toFixed(1)},${py(s.elevation_m).toFixed(1)}`).join(" ");
  const area = `${line} L${px(maxD).toFixed(1)},${h - padB} L${px(0).toFixed(1)},${h - padB} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#56e6ad" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((t) => {
        const y = padT + t * (h - padT - padB);
        const val = Math.round(maxE - t * (maxE - minE));
        return (
          <g key={t}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="rgba(105,164,195,0.16)" strokeDasharray="3 3" />
            <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#7c98aa">
              {val}m
            </text>
          </g>
        );
      })}
      <path d={area} fill="url(#elevFill)" />
      <path d={line} fill="none" stroke="#56e6ad" strokeWidth="2.2" />
      {samples.map((s) => (
        <circle key={s.index} cx={px(s.distance_km)} cy={py(s.elevation_m)} r="2.2" fill="#36d9f5">
          <title>{`${s.distance_km} km · ${s.elevation_m} m (${s.latitude.toFixed(2)}, ${s.longitude.toFixed(2)})`}</title>
        </circle>
      ))}
      <text x={padL} y={h - 7} fontSize="9" fill="#7c98aa">0 km</text>
      <text x={(padL + w - padR) / 2} y={h - 7} textAnchor="middle" fontSize="9" fill="#7c98aa">
        {(maxD / 2).toFixed(0)} km
      </text>
      <text x={w - padR} y={h - 7} textAnchor="end" fontSize="9" fill="#7c98aa">
        {maxD.toFixed(1)} km
      </text>
    </svg>
  );
}

export default function GeographicalAnalysis() {
  const [stations, setStations] = useState<Station[]>(DEFAULT_STATIONS);
  const [metric, setMetric] = useState<HeatmapKey>("temperature");
  const [basemap, setBasemap] = useState<BasemapKey>("dark");
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showWindVectors, setShowWindVectors] = useState(true);
  const [showStations, setShowStations] = useState(true);
  const [opacity, setOpacity] = useState(68);
  const [tool, setTool] = useState<ToolMode>("inspect");

  const [viewport, setViewport] = useState<Viewport>({
    south: -5,
    north: 40,
    west: 45,
    east: 110,
  });
  const [grid, setGrid] = useState<GridState | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [hoverPos, setHoverPos] = useState<[number, number] | null>(null);

  const [inspectPoint, setInspectPoint] = useState<{
    lat: number;
    lon: number;
    data: ObservatoryPoint | null;
    loading: boolean;
  }>({ lat: 19.076, lon: 72.8777, data: null, loading: false });

  // Distance & Transect tool
  const [pointA, setPointA] = useState<[number, number] | null>([19.076, 72.8777]);
  const [pointB, setPointB] = useState<[number, number] | null>([28.6139, 77.209]);
  const [distanceResult, setDistanceResult] = useState<DistanceResult | null>(null);
  const [elevationSamples, setElevationSamples] = useState<ElevationSample[]>([]);
  const [elevStats, setElevStats] = useState<{ min: number; max: number; ascent: number; descent: number; slope: number } | null>(null);

  // Radius / BBox tool
  const [radiusCenter, setRadiusCenter] = useState<[number, number]>([19.076, 72.8777]);
  const [radiusKm, setRadiusKm] = useState(800);
  const [areaResult, setAreaResult] = useState<AreaResult | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{ name: string; country?: string; admin1?: string; latitude: number; longitude: number }[]>([]);
  const [flyTarget, setFlyTarget] = useState<[number, number, number] | null>(null);

  // Load curated station list from backend if online
  useEffect(() => {
    fetch(`${STORMX_API_BASE}/observatory/stations`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.stations?.length) setStations(j.stations);
      })
      .catch(() => {});
  }, []);

  const fetchGrid = useCallback(async (vp: Viewport) => {
    setLoading(true);
    setFeedError("");
    const rows = 7;
    const cols = 9;
    const latMin = Math.max(-72, vp.south);
    const latMax = Math.min(72, vp.north);
    const lonMin = Math.max(-175, vp.west);
    const lonMax = Math.min(175, vp.east);
    const coords: { latitude: number; longitude: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const lat = latMin + ((latMax - latMin) * r) / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const lon = lonMin + ((lonMax - lonMin) * c) / (cols - 1);
        coords.push({ latitude: Number(lat.toFixed(3)), longitude: Number(lon.toFixed(3)) });
      }
    }

    try {
      let points: ObservatoryPoint[] | null = null;
      let sourceLabel = "STORMX API / OPEN-METEO";

      try {
        const res = await fetch(`${STORMX_API_BASE}/weather/observatory-grid`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ points: coords, include_air_quality: true }),
        });
        if (res.ok) {
          const payload = await res.json();
          if (payload?.data?.points?.length === coords.length) {
            points = payload.data.points;
          }
        }
      } catch {
        // Fallback to direct Open-Meteo if backend is offline
      }

      if (!points) {
        sourceLabel = "DIRECT OPEN-METEO FALLBACK";
        const lats = coords.map((p) => p.latitude).join(",");
        const lons = coords.map((p) => p.longitude).join(",");
        const wUrl = `${OPEN_METEO_FORECAST}?latitude=${lats}&longitude=${lons}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code&hourly=uv_index,shortwave_radiation&forecast_days=1&timezone=UTC`;
        const aUrl = `${OPEN_METEO_AQ}?latitude=${lats}&longitude=${lons}&current=us_aqi,pm2_5,pm10&timezone=UTC`;
        const [wRes, aRes] = await Promise.all([
          fetch(wUrl),
          fetch(aUrl).catch(() => null),
        ]);
        if (!wRes.ok) throw new Error("Weather grid fetch failed");
        const wRaw = await wRes.json();
        const wList = Array.isArray(wRaw) ? wRaw : [wRaw];
        let aList: Array<{ current?: { us_aqi?: number; pm2_5?: number; pm10?: number } }> = [];
        if (aRes && aRes.ok) {
          const aRaw = await aRes.json();
          aList = Array.isArray(aRaw) ? aRaw : [aRaw];
        }
        const hr = new Date().getUTCHours();
        points = wList.map((rec, i) => {
          const cur = rec.current || {};
          const hourly = rec.hourly || {};
          const aq = aList[i]?.current || {};
          return {
            latitude: rec.latitude ?? coords[i].latitude,
            longitude: rec.longitude ?? coords[i].longitude,
            elevation: rec.elevation ?? 0,
            temperature: cur.temperature_2m ?? null,
            apparent_temperature: cur.apparent_temperature ?? null,
            humidity: cur.relative_humidity_2m ?? null,
            precipitation: cur.precipitation ?? null,
            cloud_cover: cur.cloud_cover ?? null,
            pressure_msl: cur.pressure_msl ?? null,
            surface_pressure: cur.surface_pressure ?? null,
            wind_speed: cur.wind_speed_10m ?? null,
            wind_direction: cur.wind_direction_10m ?? null,
            wind_gusts: cur.wind_gusts_10m ?? null,
            weather_code: cur.weather_code ?? null,
            uv_index: hourly.uv_index?.[hr] ?? hourly.uv_index?.[0] ?? null,
            solar_radiation: hourly.shortwave_radiation?.[hr] ?? hourly.shortwave_radiation?.[0] ?? null,
            aqi: aq.us_aqi ?? null,
            pm25: aq.pm2_5 ?? null,
            pm10: aq.pm10 ?? null,
          };
        });
      }

      setGrid({
        latMin,
        latMax,
        lonMin,
        lonMax,
        rows,
        cols,
        points,
        fetchedAt: new Date().toISOString(),
        sourceLabel,
      });
    } catch {
      setFeedError("Unable to reach live meteorological grid feed.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced grid load when viewport changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchGrid(viewport);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [viewport, fetchGrid]);

  const inspectCoordinate = useCallback(async (lat: number, lon: number) => {
    setInspectPoint({ lat, lon, data: null, loading: true });
    try {
      const res = await fetch(`${STORMX_API_BASE}/weather/observatory-grid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points: [{ latitude: lat, longitude: lon }], include_air_quality: true }),
      });
      if (res.ok) {
        const j = await res.json();
        const pt = j?.data?.points?.[0];
        if (pt) {
          setInspectPoint({ lat, lon, data: pt, loading: false });
          return;
        }
      }
      const wRes = await fetch(
        `${OPEN_METEO_FORECAST}?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code&hourly=uv_index,shortwave_radiation&forecast_days=1&timezone=UTC`
      );
      if (wRes.ok) {
        const rec = await wRes.json();
        const cur = rec.current || {};
        const hr = new Date().getUTCHours();
        setInspectPoint({
          lat,
          lon,
          loading: false,
          data: {
            latitude: lat,
            longitude: lon,
            elevation: rec.elevation ?? 0,
            temperature: cur.temperature_2m ?? null,
            apparent_temperature: cur.apparent_temperature ?? null,
            humidity: cur.relative_humidity_2m ?? null,
            precipitation: cur.precipitation ?? null,
            cloud_cover: cur.cloud_cover ?? null,
            pressure_msl: cur.pressure_msl ?? null,
            surface_pressure: cur.surface_pressure ?? null,
            wind_speed: cur.wind_speed_10m ?? null,
            wind_direction: cur.wind_direction_10m ?? null,
            wind_gusts: cur.wind_gusts_10m ?? null,
            weather_code: cur.weather_code ?? null,
            uv_index: rec.hourly?.uv_index?.[hr] ?? null,
            solar_radiation: rec.hourly?.shortwave_radiation?.[hr] ?? null,
            aqi: null,
            pm25: null,
            pm10: null,
          },
        });
      }
    } catch {
      setInspectPoint((p) => ({ ...p, loading: false }));
    }
  }, []);

  useEffect(() => {
    void inspectCoordinate(19.076, 72.8777);
  }, [inspectCoordinate]);

  // Distance + Elevation Profile calculation
  useEffect(() => {
    if (!pointA || !pointB) return;
    let active = true;
    const run = async () => {
      try {
        const dRes = await fetch(
          `${STORMX_API_BASE}/geospatial/distance?latitude_1=${pointA[0]}&longitude_1=${pointA[1]}&latitude_2=${pointB[0]}&longitude_2=${pointB[1]}`
        );
        if (dRes.ok && active) {
          const j = await dRes.json();
          setDistanceResult({ ...j.result, source: "STORMX BACKEND" });
        } else {
          const local = haversineKm(pointA[0], pointA[1], pointB[0], pointB[1]);
          if (active) {
            setDistanceResult({
              distance_km: Number(local.km.toFixed(2)),
              distance_m: Number((local.km * 1000).toFixed(0)),
              initial_bearing_degrees: Number(local.bearing.toFixed(1)),
              source: "CLIENT GEODESIC",
            });
          }
        }
      } catch {
        const local = haversineKm(pointA[0], pointA[1], pointB[0], pointB[1]);
        if (active) {
          setDistanceResult({
            distance_km: Number(local.km.toFixed(2)),
            distance_m: Number((local.km * 1000).toFixed(0)),
            initial_bearing_degrees: Number(local.bearing.toFixed(1)),
            source: "CLIENT GEODESIC",
          });
        }
      }

      try {
        const eRes = await fetch(
          `${STORMX_API_BASE}/geospatial/elevation-profile?latitude_1=${pointA[0]}&longitude_1=${pointA[1]}&latitude_2=${pointB[0]}&longitude_2=${pointB[1]}&samples=20`
        );
        if (eRes.ok && active) {
          const j = await eRes.json();
          setElevationSamples(j.profile || []);
          setElevStats({
            min: j.stats.min_elevation_m,
            max: j.stats.max_elevation_m,
            ascent: j.stats.total_ascent_m,
            descent: j.stats.total_descent_m,
            slope: j.stats.max_slope_percent,
          });
          return;
        }
      } catch {
        // Fallback below
      }

      // Direct elevation fallback
      const arc = interpolateArc(pointA, pointB, 17);
      try {
        const res = await fetch(
          `${OPEN_METEO_ELEV}?latitude=${arc.map((p) => p[0].toFixed(3)).join(",")}&longitude=${arc.map((p) => p[1].toFixed(3)).join(",")}`
        );
        if (res.ok && active) {
          const j = await res.json();
          const elevs: number[] = j.elevation || [];
          const total = haversineKm(pointA[0], pointA[1], pointB[0], pointB[1]).km;
          let ascent = 0;
          let descent = 0;
          let maxSlope = 0;
          const samples: ElevationSample[] = arc.map((p, i) => {
            const ev = Number((elevs[i] ?? 0).toFixed(1));
            const dk = Number(((total * i) / Math.max(1, arc.length - 1)).toFixed(2));
            if (i > 0) {
              const prev = Number((elevs[i - 1] ?? 0).toFixed(1));
              const de = ev - prev;
              if (de > 0) ascent += de;
              else descent += Math.abs(de);
              const stepM = Math.max(1, (total / Math.max(1, arc.length - 1)) * 1000);
              maxSlope = Math.max(maxSlope, (Math.abs(de) / stepM) * 100);
            }
            return { index: i, latitude: p[0], longitude: p[1], distance_km: dk, elevation_m: ev };
          });
          setElevationSamples(samples);
          setElevStats({
            min: Math.min(...samples.map((s) => s.elevation_m)),
            max: Math.max(...samples.map((s) => s.elevation_m)),
            ascent: Math.round(ascent),
            descent: Math.round(descent),
            slope: Number(maxSlope.toFixed(2)),
          });
        }
      } catch {
        // Ignore silent fallback error
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [pointA, pointB]);

  // Area & Bounding Box summary
  useEffect(() => {
    let active = true;
    const calcLocal = () => {
      const R = 6371.0088;
      const ang = radiusKm / R;
      const dLat = (ang * 180) / Math.PI;
      const cosLat = Math.max(0.05, Math.cos((radiusCenter[0] * Math.PI) / 180));
      const dLon = Math.min(180, (Math.asin(Math.min(1, Math.sin(ang) / cosLat)) * 180) / Math.PI);
      setAreaResult({
        area_km2: Number((2 * Math.PI * R * R * (1 - Math.cos(ang))).toFixed(1)),
        circumference_km: Number((2 * Math.PI * R * Math.sin(ang)).toFixed(1)),
        min_latitude: Number(Math.max(-90, radiusCenter[0] - dLat).toFixed(4)),
        max_latitude: Number(Math.min(90, radiusCenter[0] + dLat).toFixed(4)),
        min_longitude: Number((((radiusCenter[1] - dLon + 180) % 360) - 180).toFixed(4)),
        max_longitude: Number((((radiusCenter[1] + dLon + 180) % 360) - 180).toFixed(4)),
        crosses_antimeridian: false,
        source: "CLIENT GEODESIC",
      });
    };

    fetch(
      `${STORMX_API_BASE}/geospatial/area-summary?latitude=${radiusCenter[0]}&longitude=${radiusCenter[1]}&radius_km=${radiusKm}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!active) return;
        if (j?.bounding_box) {
          setAreaResult({
            area_km2: j.area_km2,
            circumference_km: j.circumference_km,
            min_latitude: j.bounding_box.min_latitude,
            max_latitude: j.bounding_box.max_latitude,
            min_longitude: j.bounding_box.min_longitude,
            max_longitude: j.bounding_box.max_longitude,
            crosses_antimeridian: j.bounding_box.crosses_antimeridian,
            source: "STORMX BACKEND",
          });
        } else {
          calcLocal();
        }
      })
      .catch(() => {
        if (active) calcLocal();
      });
    return () => {
      active = false;
    };
  }, [radiusCenter, radiusKm]);

  const handleMapClick = useCallback(
    (lat: number, lon: number) => {
      if (tool === "inspect") {
        void inspectCoordinate(lat, lon);
      } else if (tool === "distance") {
        if (!pointA || (pointA && pointB)) {
          setPointA([lat, lon]);
          setPointB(null);
        } else {
          setPointB([lat, lon]);
        }
      } else if (tool === "radius") {
        setRadiusCenter([lat, lon]);
      }
    },
    [tool, pointA, pointB, inspectCoordinate]
  );

  // Geocoding search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      fetch(`${OPEN_METEO_GEO}?name=${encodeURIComponent(q)}&count=6&language=en`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => setSearchResults(j?.results || []))
        .catch(() => setSearchResults([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Live probe interpolated value at hover coordinate
  const hoverSample = useMemo(() => {
    if (!hoverPos || !grid) return null;
    const [lat, lon] = hoverPos;
    if (lat < grid.latMin || lat > grid.latMax || lon < grid.lonMin || lon > grid.lonMax) {
      return null;
    }
    const r = Math.round(((lat - grid.latMin) / Math.max(0.01, grid.latMax - grid.latMin)) * (grid.rows - 1));
    const c = Math.round(((lon - grid.lonMin) / Math.max(0.01, grid.lonMax - grid.lonMin)) * (grid.cols - 1));
    const pt = grid.points[r * grid.cols + c];
    if (!pt) return null;
    return pt;
  }, [hoverPos, grid]);

  // Grid summary statistics
  const gridStats = useMemo(() => {
    if (!grid?.points.length) return null;
    const vals = (k: keyof ObservatoryPoint) =>
      grid.points
        .map((p) => p[k])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    const temps = vals("temperature");
    const winds = vals("wind_speed");
    const precips = vals("precipitation");
    const pres = vals("pressure_msl");
    const aqis = vals("aqi");
    const hums = vals("humidity");
    const elevs = vals("elevation");
    return {
      tempAvg: avg(temps),
      tempMin: temps.length ? Math.min(...temps) : null,
      tempMax: temps.length ? Math.max(...temps) : null,
      windMax: winds.length ? Math.max(...winds) : null,
      windAvg: avg(winds),
      precipSum: precips.length ? precips.reduce((a, b) => a + b, 0) : 0,
      pressureMin: pres.length ? Math.min(...pres) : null,
      pressureMax: pres.length ? Math.max(...pres) : null,
      aqiAvg: avg(aqis),
      humidityAvg: avg(hums),
      elevMax: elevs.length ? Math.max(...elevs) : null,
    };
  }, [grid]);

  const enclosedStations = useMemo(() => {
    return stations
      .map((s) => ({
        ...s,
        dist: haversineKm(radiusCenter[0], radiusCenter[1], s.lat, s.lon).km,
      }))
      .filter((s) => s.dist <= radiusKm)
      .sort((a, b) => a.dist - b.dist);
  }, [stations, radiusCenter, radiusKm]);

  const arcPositions = useMemo(() => {
    if (!pointA || !pointB) return [];
    return interpolateArc(pointA, pointB, 32);
  }, [pointA, pointB]);

  const exportCsv = () => {
    if (!grid?.points.length) return;
    const headers = [
      "latitude", "longitude", "elevation", "temperature", "apparent_temperature",
      "humidity", "precipitation", "cloud_cover", "pressure_msl", "wind_speed",
      "wind_direction", "wind_gusts", "uv_index", "aqi", "pm25",
    ];
    const rows = grid.points.map((p) =>
      headers.map((h) => p[h as keyof ObservatoryPoint] ?? "").join(",")
    );
    const blob = new Blob([headers.join(",") + "\n" + rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stormx-observatory-${metric}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportGeoJson = () => {
    if (!grid?.points.length) return;
    const fc = {
      type: "FeatureCollection",
      metadata: { platform: "STORMX", source: grid.sourceLabel, fetched_at: grid.fetchedAt },
      features: grid.points.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p.longitude, p.latitude, p.elevation] },
        properties: p,
      })),
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stormx-observatory-${metric}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const meta = HEATMAP_META[metric];

  return (
    <div className="obs-module">
      {/* Header */}
      <div className="obs-banner">
        <div>
          <div className="obs-banner-eyebrow">STORMX / MODULE 07 · MULTI-LAYER OBSERVATORY</div>
          <h2 className="obs-banner-title">GEOGRAPHICAL ANALYSIS &amp; HEATMAP OBSERVATORY</h2>
          <p className="obs-banner-sub">
            10 real-time geographical &amp; atmospheric heatmaps · Wind vectors · Geodesic transect &amp; terrain elevation profiler · Spatial buffer analytics
          </p>
        </div>
        <div className="obs-badges">
          <span className={`obs-badge ${feedError ? "sim" : "live"}`}>
            <span className="obs-dot" />
            {loading ? "SYNCING GRID" : feedError ? "FEED RETRY" : "LIVE OBSERVATORY"}
          </span>
          <span className="obs-badge cyan">63-CELL INTERPOLATION</span>
          <span className="obs-badge">WGS84 / EPSG:4326</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="obs-kpi-grid">
        <div className="obs-kpi">
          <div className="obs-kpi-label">REGIONAL TEMP MEAN</div>
          <div className="obs-kpi-val">
            {gridStats?.tempAvg !== null && gridStats?.tempAvg !== undefined ? gridStats.tempAvg.toFixed(1) : "--"}
            <small>°C</small>
          </div>
          <div className="obs-kpi-foot">
            {gridStats?.tempMin !== null && gridStats?.tempMax !== null && gridStats
              ? `Range ${gridStats.tempMin.toFixed(1)}° to ${gridStats.tempMax.toFixed(1)}°`
              : "Awaiting grid"}
          </div>
        </div>
        <div className="obs-kpi amber">
          <div className="obs-kpi-label">PEAK SURFACE WIND</div>
          <div className="obs-kpi-val">
            {gridStats?.windMax !== null && gridStats?.windMax !== undefined ? gridStats.windMax.toFixed(0) : "--"}
            <small>km/h</small>
          </div>
          <div className="obs-kpi-foot">
            Avg {gridStats?.windAvg !== null && gridStats?.windAvg !== undefined ? `${gridStats.windAvg.toFixed(1)} km/h` : "--"}
          </div>
        </div>
        <div className="obs-kpi violet">
          <div className="obs-kpi-label">BAROMETRIC SPREAD</div>
          <div className="obs-kpi-val">
            {gridStats?.pressureMin !== null && gridStats?.pressureMin !== undefined ? gridStats.pressureMin.toFixed(0) : "--"}
            <small>hPa min</small>
          </div>
          <div className="obs-kpi-foot">
            High {gridStats?.pressureMax !== null && gridStats?.pressureMax !== undefined ? `${gridStats.pressureMax.toFixed(0)} hPa` : "--"}
          </div>
        </div>
        <div className="obs-kpi green">
          <div className="obs-kpi-label">MEAN HUMIDITY / AQI</div>
          <div className="obs-kpi-val">
            {gridStats?.humidityAvg !== null && gridStats?.humidityAvg !== undefined ? gridStats.humidityAvg.toFixed(0) : "--"}
            <small>%</small>
          </div>
          <div className="obs-kpi-foot">
            Avg US AQI: {gridStats?.aqiAvg !== null && gridStats?.aqiAvg !== undefined ? gridStats.aqiAvg.toFixed(0) : "N/A"}
          </div>
        </div>
        <div className="obs-kpi coral">
          <div className="obs-kpi-label">TERRAIN MAX / RAIN</div>
          <div className="obs-kpi-val">
            {gridStats?.elevMax !== null && gridStats?.elevMax !== undefined ? Math.round(gridStats.elevMax) : "--"}
            <small>m</small>
          </div>
          <div className="obs-kpi-foot">
            Grid rain sum: {gridStats ? `${gridStats.precipSum.toFixed(1)} mm` : "--"}
          </div>
        </div>
      </div>

      {/* Heatmap Selector Ribbon */}
      <div className="obs-panel">
        <div className="obs-panel-body" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <div className="obs-chip-group">
            {(Object.keys(HEATMAP_META) as HeatmapKey[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`obs-chip ${metric === key ? "active" : ""}`}
                onClick={() => setMetric(key)}
                title={HEATMAP_META[key].description}
              >
                {HEATMAP_META[key].short}
              </button>
            ))}
          </div>

          <div className="obs-toolbar">
            <div className="obs-search-wrap">
              <input
                className="obs-input"
                style={{ width: 195 }}
                placeholder="Search city / region..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchResults.length > 0 && (
                <div className="obs-search-list">
                  {searchResults.map((r, i) => (
                    <button
                      key={`${r.name}-${i}`}
                      type="button"
                      className="obs-search-item"
                      onClick={() => {
                        setFlyTarget([r.latitude, r.longitude, 7]);
                        void inspectCoordinate(r.latitude, r.longitude);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                    >
                      <strong style={{ color: "#36d9f5" }}>{r.name}</strong>
                      <span style={{ color: "#7d99ab", marginLeft: 6 }}>
                        {[r.admin1, r.country].filter(Boolean).join(", ")}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="obs-btn" onClick={() => void fetchGrid(viewport)}>
              {loading ? "SYNCING..." : "REFRESH"}
            </button>
            <button type="button" className="obs-btn primary" onClick={exportCsv} disabled={!grid}>
              CSV
            </button>
            <button type="button" className="obs-btn primary" onClick={exportGeoJson} disabled={!grid}>
              GEOJSON
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Interactive Heatmap Map + Spatial Workbench */}
      <div className="obs-split">
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">01 / INTERACTIVE GEOSPATIAL OBSERVATORY</div>
              <h3 className="obs-panel-title">
                {meta.label.toUpperCase()} HEATMAP · {BASEMAPS[basemap].label}
              </h3>
            </div>
            <div className="obs-chip-group">
              {(["inspect", "distance", "radius"] as ToolMode[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`obs-chip ${tool === t ? "active" : ""}`}
                  onClick={() => setTool(t)}
                >
                  {t === "inspect" ? "INSPECT" : t === "distance" ? "TRANSECT" : "RADIUS/BBOX"}
                </button>
              ))}
            </div>
          </div>

          <div className="obs-map-box">
            <MapContainer
              center={[20, 76]}
              zoom={4}
              minZoom={2}
              maxZoom={12}
              worldCopyJump
              scrollWheelZoom
            >
              <TileLayer url={BASEMAPS[basemap].url} attribution={BASEMAPS[basemap].attr} />
              <MapEventsBridge
                onViewport={setViewport}
                onClick={handleMapClick}
                onHover={(lat, lon) => setHoverPos([lat, lon])}
              />
              <FlyToTarget target={flyTarget} />
              <HeatmapCanvasOverlay
                grid={grid}
                metric={metric}
                opacity={opacity}
                enabled={showHeatmap}
              />
              <WindVectorsLayer grid={grid} show={showWindVectors} />

              {showStations &&
                stations.map((s) => (
                  <CircleMarker
                    key={s.id}
                    center={[s.lat, s.lon]}
                    radius={5}
                    pathOptions={{ color: "#36d9f5", fillColor: "#061321", fillOpacity: 0.9, weight: 1.8 }}
                    eventHandlers={{
                      click: () => {
                        if (tool === "inspect") void inspectCoordinate(s.lat, s.lon);
                        else if (tool === "radius") setRadiusCenter([s.lat, s.lon]);
                        else {
                          if (!pointA || (pointA && pointB)) {
                            setPointA([s.lat, s.lon]);
                            setPointB(null);
                          } else setPointB([s.lat, s.lon]);
                        }
                      },
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -6]}>
                      <strong>{s.id}</strong> · {s.name} ({s.climate})
                    </Tooltip>
                  </CircleMarker>
                ))}

              {pointA && (
                <CircleMarker center={pointA} radius={7} pathOptions={{ color: "#56e6ad", fillColor: "#56e6ad", fillOpacity: 0.9 }}>
                  <Tooltip permanent direction="right" offset={[8, 0]}>A</Tooltip>
                </CircleMarker>
              )}
              {pointB && (
                <CircleMarker center={pointB} radius={7} pathOptions={{ color: "#ff6579", fillColor: "#ff6579", fillOpacity: 0.9 }}>
                  <Tooltip permanent direction="right" offset={[8, 0]}>B</Tooltip>
                </CircleMarker>
              )}
              {arcPositions.length > 1 && (
                <Polyline positions={arcPositions} pathOptions={{ color: "#56e6ad", weight: 2.5, dashArray: "6 5" }} />
              )}

              {tool === "radius" && (
                <>
                  <Circle
                    center={radiusCenter}
                    radius={radiusKm * 1000}
                    pathOptions={{ color: "#36d9f5", fillColor: "#36d9f5", fillOpacity: 0.1, weight: 1.8 }}
                  />
                  {areaResult && !areaResult.crosses_antimeridian && (
                    <Rectangle
                      bounds={[
                        [areaResult.min_latitude, areaResult.min_longitude],
                        [areaResult.max_latitude, areaResult.max_longitude],
                      ]}
                      pathOptions={{ color: "#ffb45c", weight: 1.5, dashArray: "4 4", fill: false }}
                    />
                  )}
                </>
              )}
            </MapContainer>

            {/* Live Legend HUD */}
            <div className="obs-map-hud">
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#eaf6fc" }}>
                <strong>{meta.label.toUpperCase()}</strong>
                <span style={{ color: "#36d9f5" }}>{meta.unit}</span>
              </div>
              <div className="obs-legend-bar" style={{ background: gradientCss(meta.stops) }} />
              <div className="obs-legend-labels">
                <span>{meta.min}</span>
                <span>{((meta.min + meta.max) / 2).toFixed(0)}</span>
                <span>{meta.max}</span>
              </div>
            </div>

            {/* Live Cursor Probe */}
            {hoverPos && (
              <div className="obs-probe-pill">
                <div style={{ color: "#36d9f5", marginBottom: 2 }}>
                  {hoverPos[0].toFixed(2)}° , {hoverPos[1].toFixed(2)}°
                </div>
                {hoverSample ? (
                  <div>
                    {meta.label}:{" "}
                    <strong>
                      {hoverSample[metric] !== null && hoverSample[metric] !== undefined
                        ? `${Number(hoverSample[metric]).toFixed(1)} ${meta.unit}`
                        : "N/A"}
                    </strong>
                    {" · "}Elev {Math.round(hoverSample.elevation)}m
                  </div>
                ) : (
                  <div style={{ color: "#7f9aae" }}>Pan map to sample cell</div>
                )}
              </div>
            )}
          </div>

          {/* Map Controls Footer */}
          <div className="obs-panel-body" style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(105,164,195,0.14)" }}>
            <div className="obs-chip-group">
              {(Object.keys(BASEMAPS) as BasemapKey[]).map((bm) => (
                <button
                  key={bm}
                  type="button"
                  className={`obs-chip ${basemap === bm ? "active" : ""}`}
                  onClick={() => setBasemap(bm)}
                >
                  {BASEMAPS[bm].label}
                </button>
              ))}
            </div>

            <div className="obs-toolbar">
              <label style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={showHeatmap} onChange={(e) => setShowHeatmap(e.target.checked)} />
                HEATMAP
              </label>
              <label style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={showWindVectors} onChange={(e) => setShowWindVectors(e.target.checked)} />
                WIND VECTORS
              </label>
              <label style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={showStations} onChange={(e) => setShowStations(e.target.checked)} />
                STATIONS
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10 }}>
                <span style={{ color: "#8ba6b8" }}>OPACITY {opacity}%</span>
                <input
                  type="range"
                  min={15}
                  max={95}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  style={{ width: 78, accentColor: "#36d9f5" }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right Side Inspector Column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <section className="obs-panel">
            <div className="obs-panel-head">
              <div>
                <div className="obs-panel-eyebrow">02 / POINT TELEMETRY</div>
                <h3 className="obs-panel-title">
                  {inspectPoint.lat.toFixed(3)}° , {inspectPoint.lon.toFixed(3)}°
                </h3>
              </div>
              <span className="obs-badge cyan">
                {inspectPoint.loading ? "SAMPLING" : "OBSERVED"}
              </span>
            </div>
            <div className="obs-panel-body">
              {inspectPoint.data ? (
                <>
                  <div className="obs-kv-row"><span>Temperature / Feels Like</span><strong>{inspectPoint.data.temperature ?? "--"}°C / {inspectPoint.data.apparent_temperature ?? "--"}°C</strong></div>
                  <div className="obs-kv-row"><span>Elevation</span><strong>{Math.round(inspectPoint.data.elevation)} m</strong></div>
                  <div className="obs-kv-row"><span>Relative Humidity</span><strong>{inspectPoint.data.humidity ?? "--"} %</strong></div>
                  <div className="obs-kv-row"><span>Wind / Gusts</span><strong>{inspectPoint.data.wind_speed ?? "--"} / {inspectPoint.data.wind_gusts ?? "--"} km/h</strong></div>
                  <div className="obs-kv-row"><span>Wind Direction</span><strong>{inspectPoint.data.wind_direction ?? "--"}°</strong></div>
                  <div className="obs-kv-row"><span>MSLP / Surface Pressure</span><strong>{inspectPoint.data.pressure_msl ?? "--"} / {inspectPoint.data.surface_pressure ?? "--"} hPa</strong></div>
                  <div className="obs-kv-row"><span>Precipitation / Cloud</span><strong>{inspectPoint.data.precipitation ?? 0} mm · {inspectPoint.data.cloud_cover ?? "--"}%</strong></div>
                  <div className="obs-kv-row"><span>UV Index / Solar Rad.</span><strong>{inspectPoint.data.uv_index ?? "--"} · {inspectPoint.data.solar_radiation ?? "--"} W/m²</strong></div>
                  <div className="obs-kv-row"><span>US AQI / PM2.5</span><strong>{inspectPoint.data.aqi ?? "N/A"} · {inspectPoint.data.pm25 ?? "N/A"} µg/m³</strong></div>
                </>
              ) : (
                <div className="obs-note">Click any coordinate or station marker on the map to sample full multi-layer telemetry.</div>
              )}
            </div>
          </section>

          <section className="obs-panel">
            <div className="obs-panel-head">
              <div>
                <div className="obs-panel-eyebrow">03 / DIRECTIONAL FLOW</div>
                <h3 className="obs-panel-title">REGIONAL WIND ROSE</h3>
              </div>
              <span className="obs-badge">{grid?.points.length ?? 0} SAMPLES</span>
            </div>
            <div className="obs-panel-body">
              <WindRoseSvg points={grid?.points || []} />
              <div style={{ fontSize: 10, color: "#7f9aae", textAlign: "center", marginTop: 6 }}>
                Color intensity reflects mean wind velocity · {grid?.sourceLabel || "Initializing"}
              </div>
            </div>
          </section>

          {tool === "radius" && (
            <section className="obs-panel">
              <div className="obs-panel-head">
                <div>
                  <div className="obs-panel-eyebrow">04 / SPATIAL BUFFER</div>
                  <h3 className="obs-panel-title">BOUNDING BOX &amp; AREA</h3>
                </div>
                <span className="obs-badge cyan">{areaResult?.source || "CALC"}</span>
              </div>
              <div className="obs-panel-body">
                <div className="obs-slider-row">
                  <div className="obs-slider-head">
                    <span>SEARCH RADIUS</span>
                    <strong>{radiusKm} km</strong>
                  </div>
                  <input
                    className="obs-range"
                    type="range"
                    min={100}
                    max={4000}
                    step={50}
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(Number(e.target.value))}
                  />
                </div>
                {areaResult && (
                  <>
                    <div className="obs-kv-row"><span>Spherical Area</span><strong>{areaResult.area_km2.toLocaleString()} km²</strong></div>
                    <div className="obs-kv-row"><span>Perimeter</span><strong>{areaResult.circumference_km.toLocaleString()} km</strong></div>
                    <div className="obs-kv-row"><span>Lat Bounds</span><strong>{areaResult.min_latitude}° .. {areaResult.max_latitude}°</strong></div>
                    <div className="obs-kv-row"><span>Lon Bounds</span><strong>{areaResult.min_longitude}° .. {areaResult.max_longitude}°</strong></div>
                    <div className="obs-kv-row"><span>Enclosed Stations</span><strong>{enclosedStations.length}</strong></div>
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Bottom Split: Geodesic Transect Elevation Profile + Observatory Grid Table */}
      <div className="obs-split-even">
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">04 / GEODESIC TRANSECT &amp; RELIEF</div>
              <h3 className="obs-panel-title">GREAT-CIRCLE ELEVATION PROFILE</h3>
            </div>
            <span className="obs-badge cyan">
              {distanceResult ? `${distanceResult.distance_km.toLocaleString()} km · ${distanceResult.initial_bearing_degrees}°` : "SELECT A → B"}
            </span>
          </div>
          <div className="obs-panel-body">
            {elevationSamples.length > 1 ? (
              <>
                <ElevationChart samples={elevationSamples} />
                {elevStats && (
                  <div className="obs-split-triple" style={{ marginTop: 10 }}>
                    <div className="obs-kpi" style={{ padding: "8px 10px" }}>
                      <div className="obs-kpi-label">MIN / MAX ELEV</div>
                      <div style={{ fontSize: 13, marginTop: 4, color: "#eef7fc", fontWeight: 700 }}>
                        {elevStats.min}m / {elevStats.max}m
                      </div>
                    </div>
                    <div className="obs-kpi green" style={{ padding: "8px 10px" }}>
                      <div className="obs-kpi-label">ASCENT / DESCENT</div>
                      <div style={{ fontSize: 13, marginTop: 4, color: "#56e6ad", fontWeight: 700 }}>
                        +{elevStats.ascent}m / -{elevStats.descent}m
                      </div>
                    </div>
                    <div className="obs-kpi amber" style={{ padding: "8px 10px" }}>
                      <div className="obs-kpi-label">MAX SLOPE</div>
                      <div style={{ fontSize: 13, marginTop: 4, color: "#ffb45c", fontWeight: 700 }}>
                        {elevStats.slope}%
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="obs-note">Switch to TRANSECT tool and click two map coordinates to profile great-circle distance, bearing, and terrain relief.</div>
            )}
          </div>
        </section>

        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">05 / GLOBAL BENCHMARKS</div>
              <h3 className="obs-panel-title">OBSERVATORY STATION NETWORK</h3>
            </div>
            <span className="obs-badge">{stations.length} STATIONS</span>
          </div>
          <div className="obs-table-wrap">
            <table className="obs-table">
              <thead>
                <tr>
                  <th>CODE</th>
                  <th>STATION</th>
                  <th>REGION</th>
                  <th>CLIMATE</th>
                  <th>COORDS</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {stations.map((s) => (
                  <tr key={s.id}>
                    <td style={{ color: "#36d9f5", fontWeight: 700 }}>{s.id}</td>
                    <td>{s.name}</td>
                    <td>{s.region}</td>
                    <td style={{ color: "#8fb0c4" }}>{s.climate}</td>
                    <td>{s.lat.toFixed(2)}, {s.lon.toFixed(2)}</td>
                    <td>
                      <button
                        type="button"
                        className="obs-chip"
                        style={{ padding: "3px 7px", fontSize: 9 }}
                        onClick={() => {
                          setFlyTarget([s.lat, s.lon, 6]);
                          void inspectCoordinate(s.lat, s.lon);
                        }}
                      >
                        FOCUS
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
