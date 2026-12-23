"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

/* =========================================================
   STORMX · STORM TRACKING CENTER
   Cyclones · Tornado warnings · Isobars · Pressure centres

   LIVE DATA SOURCES (all free, called straight from browser)
   - Tropical cyclones : NASA EONET (JTWC / GDACS fed storms)
   - Tornado warnings  : US National Weather Service alerts
   - Pressure field    : Open-Meteo model (MSLP grid)
   - Storm environment : Open-Meteo model (CAPE + wind shear)

   Backend swap points are marked "BACKEND SWAP POINT".
========================================================= */

/* ---------------------------------------------------------
   TYPES
--------------------------------------------------------- */

type LeafletMap = ReturnType<typeof useMap>;

type Viewport = { south: number; west: number; north: number; east: number };

type Grid = {
  latMin: number;
  lonMin: number;
  dLat: number;
  dLon: number;
  rows: number;
  cols: number;
  values: Float32Array;
};

type TimedGrid = Grid & { fetchedAt: number };

type ConvectiveGrid = TimedGrid & { cape: Float32Array; shear: Float32Array };

type TrackPoint = { lat: number; lon: number; time: number; wind: number | null };

type Storm = {
  id: string;
  name: string;
  kindLabel: string;
  basin: string;
  lat: number;
  lon: number;
  wind: number | null; // knots
  category: string;
  shortCategory: string;
  color: string;
  rank: number;
  southern: boolean;
  track: TrackPoint[];
  updated: number;
  speed: number | null; // km/h
  heading: number | null; // degrees
  trend: number | null; // knots per 24 h
  source: string;
  link: string | null;
  simulated: boolean;
};

type TornadoAlert = {
  id: string;
  event: string;
  area: string;
  headline: string;
  severity: string;
  detection: string | null;
  damageThreat: string | null;
  emergency: boolean;
  effective: number;
  expires: number;
  sender: string;
  polygon: [number, number][] | null; // [lat, lon]
  center: [number, number] | null;
  simulated: boolean;
};

type Contour = { level: number; points: [number, number][] };

type PressureCenter = {
  kind: "L" | "H";
  lat: number;
  lon: number;
  value: number;
  strength: string;
};

type PressureAnalysis = {
  contours: Contour[];
  centers: PressureCenter[];
  min: number;
  max: number;
  mean: number;
  histogram: { from: number; count: number }[];
};

type Hotspot = { lat: number; lon: number; index: number; cape: number; shear: number };

type StormEnv = {
  pressure: number | null;
  wind: number | null;
  gust: number | null;
  temperature: number | null;
  wave: number | null;
};

type FeedState = { state: "idle" | "loading" | "ok" | "error"; at: number | null };

type LayerKey = "cyclones" | "tornado" | "tracks" | "isobars" | "band" | "centers" | "env";

type TabKey = "overview" | "cyclones" | "tornado" | "pressure";

/* ---------------------------------------------------------
   CONSTANTS
--------------------------------------------------------- */

const OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast";
const MARINE_BASE = "https://marine-api.open-meteo.com/v1/marine";
const EONET_URL =
  "https://eonet.gsfc.nasa.gov/api/v3/events?category=severeStorms&status=open&limit=100";
const NWS_ALERTS_URL = "https://api.weather.gov/alerts/active";

const DARK_BASEMAP =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const SATELLITE_BASEMAP =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

/*
  Grid sizes. Every grid point is one Open-Meteo API call, so
  P_COLS * P_ROWS is the cost of one pressure refresh.
*/
const P_COLS = 32;
const P_ROWS = 18;
const E_COLS = 18;
const E_ROWS = 10;
const GRID_CHUNK = 100;
const GRID_PAD = 0.2;
const P_MAX_AGE = 30 * 60 * 1000;
const E_MAX_AGE = 30 * 60 * 1000;
const FEED_REFRESH = 10 * 60 * 1000;
const MAX_LAT = 85;
const UPSAMPLE = 4;
const INTERVALS = [2, 4, 8];

const PRESSURE_STOPS: { value: number; color: [number, number, number] }[] = [
  { value: 950, color: [168, 20, 120] },
  { value: 970, color: [220, 38, 38] },
  { value: 990, color: [249, 115, 22] },
  { value: 1004, color: [250, 204, 21] },
  { value: 1013, color: [74, 222, 128] },
  { value: 1022, color: [34, 211, 238] },
  { value: 1032, color: [59, 130, 246] },
  { value: 1045, color: [99, 102, 241] },
];

const CONV_STOPS: { value: number; color: [number, number, number] }[] = [
  { value: 0, color: [250, 204, 21] },
  { value: 30, color: [249, 115, 22] },
  { value: 55, color: [239, 68, 68] },
  { value: 80, color: [217, 70, 239] },
  { value: 100, color: [124, 58, 237] },
];

const PMIN = PRESSURE_STOPS[0].value;
const PMAX = PRESSURE_STOPS[PRESSURE_STOPS.length - 1].value;

const LAYER_CHIPS: [LayerKey, string][] = [
  ["cyclones", "CYCLONES"],
  ["tornado", "TORNADOES"],
  ["tracks", "TRACKS"],
  ["isobars", "ISOBARS"],
  ["band", "PRESSURE BAND"],
  ["centers", "H / L CENTRES"],
  ["env", "TORNADO ENVIRONMENT"],
];

const CATEGORY_SCALE = [
  { short: "TD", label: "Tropical Depression", max: 34, color: "#5eead4" },
  { short: "TS", label: "Tropical Storm", max: 64, color: "#4ade80" },
  { short: "C1", label: "Category 1", max: 83, color: "#facc15" },
  { short: "C2", label: "Category 2", max: 96, color: "#fb923c" },
  { short: "C3", label: "Category 3", max: 113, color: "#f87171" },
  { short: "C4", label: "Category 4", max: 137, color: "#e11d48" },
  { short: "C5", label: "Category 5", max: 190, color: "#d946ef" },
];

const THREAT_WEIGHT = [1, 2, 3, 4, 6, 8, 10];

/* ---------------------------------------------------------
   SMALL HELPERS
--------------------------------------------------------- */

const rad = (value: number) => (value * Math.PI) / 180;
const deg = (value: number) => (value * 180) / Math.PI;
const pad2 = (value: number) => String(value).padStart(2, "0");

const COMPASS16 = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
];

function compass(degrees: number) {
  return COMPASS16[Math.round(degrees / 22.5) % 16];
}

function fmtLat(lat: number) {
  return `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`;
}

function fmtLon(lon: number) {
  return `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`;
}

function fmtUtc(ms: number) {
  const date = new Date(ms);
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}Z`;
}

function fmtAge(ms: number, now: number) {
  const minutes = Math.max(0, Math.round((now - ms) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

function fmtUntil(ms: number, now: number) {
  const minutes = Math.round((ms - now) / 60000);
  if (minutes <= 0) return "expired";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x =
    Math.cos(rad(lat1)) * Math.sin(rad(lat2)) -
    Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

function clampIndex(index: number, max: number) {
  return index < 0 ? 0 : index > max ? max : index;
}

function cubic(p0: number, p1: number, p2: number, p3: number, t: number) {
  return (
    p1 +
    0.5 *
      t *
      (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
  );
}

/* ---------------------------------------------------------
   COLOUR HELPERS
--------------------------------------------------------- */

type Stops = { value: number; color: [number, number, number] }[];

function colorAt(stops: Stops, value: number): [number, number, number] {
  if (value <= stops[0].value) return stops[0].color;
  const last = stops[stops.length - 1];
  if (value >= last.value) return last.color;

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

function colorCss(stops: Stops, value: number) {
  const [r, g, b] = colorAt(stops, value);
  return `rgb(${r},${g},${b})`;
}

const LUT_SIZE = 256;

function buildLut(stops: Stops) {
  const min = stops[0].value;
  const max = stops[stops.length - 1].value;
  const lut = new Uint8ClampedArray(LUT_SIZE * 3);

  for (let i = 0; i < LUT_SIZE; i++) {
    const [r, g, b] = colorAt(stops, min + (i / (LUT_SIZE - 1)) * (max - min));
    lut[i * 3] = r;
    lut[i * 3 + 1] = g;
    lut[i * 3 + 2] = b;
  }

  return lut;
}

const PRESSURE_LUT = buildLut(PRESSURE_STOPS);
const CONV_LUT = buildLut(CONV_STOPS);

function lutPosition(value: number, min: number, max: number) {
  const t = (Math.min(max, Math.max(min, value)) - min) / (max - min);
  return Math.round(t * (LUT_SIZE - 1));
}

function gradientCss(stops: Stops) {
  const min = stops[0].value;
  const max = stops[stops.length - 1].value;
  return `linear-gradient(90deg, ${stops
    .map((s) => `rgb(${s.color.join(",")}) ${((s.value - min) / (max - min)) * 100}%`)
    .join(", ")})`;
}

const PRESSURE_GRADIENT = gradientCss(PRESSURE_STOPS);
const CONV_GRADIENT = gradientCss(CONV_STOPS);

/* ---------------------------------------------------------
   STORM CLASSIFICATION
--------------------------------------------------------- */

function categorize(wind: number | null) {
  if (wind === null || !Number.isFinite(wind)) {
    return { label: "Tropical Cyclone", short: "TC", color: "#38bdf8", rank: 1 };
  }

  for (let i = 0; i < CATEGORY_SCALE.length; i++) {
    if (wind < CATEGORY_SCALE[i].max) {
      return {
        label: CATEGORY_SCALE[i].label,
        short: CATEGORY_SCALE[i].short,
        color: CATEGORY_SCALE[i].color,
        rank: i,
      };
    }
  }

  const top = CATEGORY_SCALE[CATEGORY_SCALE.length - 1];
  return { label: top.label, short: top.short, color: top.color, rank: CATEGORY_SCALE.length - 1 };
}

function basinOf(lat: number, lon: number) {
  if (lat >= 0) {
    if (lon > -100 && lon <= 0) return lon < -86 && lat < 18 ? "E. Pacific" : "N. Atlantic";
    if (lon > 0 && lon <= 100) return "N. Indian";
    if (lon > 100 && lon <= 180) return "W. Pacific";
    return "E. Pacific";
  }

  if (lon > 30 && lon <= 90) return "S. Indian";
  if (lon > 90 && lon <= 160) return "Australian";
  if (lon > 160 || lon <= -120) return "S. Pacific";
  return "S. Atlantic";
}

function motion(track: TrackPoint[]) {
  if (track.length < 2) return { speed: null, heading: null };

  const last = track[track.length - 1];
  let ref = track[track.length - 2];

  for (let i = track.length - 2; i >= 0; i--) {
    ref = track[i];
    if (last.time - track[i].time >= 6 * 3600e3) break;
  }

  const hours = (last.time - ref.time) / 3600e3;

  if (hours <= 0) return { speed: null, heading: null };

  return {
    speed: haversine(ref.lat, ref.lon, last.lat, last.lon) / hours,
    heading: bearing(ref.lat, ref.lon, last.lat, last.lon),
  };
}

function windTrend(track: TrackPoint[]) {
  const points = track.filter((p) => p.wind !== null);

  if (points.length < 2) return null;

  const last = points[points.length - 1];
  const target = last.time - 24 * 3600e3;
  let ref = points[0];
  let best = Infinity;

  for (const point of points.slice(0, -1)) {
    const diff = Math.abs(point.time - target);
    if (diff < best) {
      best = diff;
      ref = point;
    }
  }

  const hours = (last.time - ref.time) / 3600e3;

  if (hours < 6 || ref.wind === null || last.wind === null) return null;

  return ((last.wind - ref.wind) / hours) * 24;
}

function makeStorm(args: {
  id: string;
  title: string;
  track: TrackPoint[];
  source: string;
  link: string | null;
  simulated: boolean;
}): Storm {
  const last = args.track[args.track.length - 1];
  const category = categorize(last.wind);
  const moved = motion(args.track);

  const kindLabel = /typhoon/i.test(args.title)
    ? "Typhoon"
    : /hurricane/i.test(args.title)
      ? "Hurricane"
      : /depression/i.test(args.title)
        ? "Depression"
        : /storm/i.test(args.title)
          ? "Tropical Storm"
          : "Cyclone";

  const stripped = args.title
    .replace(
      /^(super |severe |intense |very severe )?(tropical (cyclone|storm|depression)|typhoon|hurricane|cyclone|depression)\s*/i,
      ""
    )
    .trim();

  return {
    id: args.id,
    name: stripped || args.title,
    kindLabel,
    basin: basinOf(last.lat, last.lon),
    lat: last.lat,
    lon: last.lon,
    wind: last.wind,
    category: category.label,
    shortCategory: category.short,
    color: category.color,
    rank: category.rank,
    southern: last.lat < 0,
    track: args.track,
    updated: last.time,
    speed: moved.speed,
    heading: moved.heading,
    trend: windTrend(args.track),
    source: args.source,
    link: args.link,
    simulated: args.simulated,
  };
}

/* ---------------------------------------------------------
   LIVE FEEDS
--------------------------------------------------------- */

function toKnots(value: unknown, unit: unknown) {
  const number = Number(value);

  if (!Number.isFinite(number)) return null;

  const u = String(unit ?? "").toLowerCase();

  if (u.includes("mph")) return number / 1.15078;
  if (u.includes("km")) return number / 1.852;
  if (u.includes("m/s")) return number * 1.94384;

  return number; // EONET reports storm winds in knots
}

/* BACKEND SWAP POINT: cyclone feed */
async function fetchCyclones(signal: AbortSignal): Promise<Storm[]> {
  const response = await fetch(EONET_URL, { signal, cache: "no-store" });

  if (!response.ok) throw new Error("Cyclone feed unavailable");

  const data = await response.json();
  const storms: Storm[] = [];
  const cutoff = Date.now() - 10 * 24 * 3600e3;

  for (const event of data.events ?? []) {
    const title = String(event.title ?? "");

    if (!/cyclone|hurricane|typhoon|tropical|depression/i.test(title)) continue;

    const track: TrackPoint[] = (event.geometry ?? [])
      .filter(
        (g: any) =>
          g?.type === "Point" &&
          Array.isArray(g.coordinates) &&
          Number.isFinite(Number(g.coordinates[0])) &&
          Number.isFinite(Number(g.coordinates[1]))
      )
      .map((g: any) => ({
        lon: Number(g.coordinates[0]),
        lat: Number(g.coordinates[1]),
        time: Date.parse(g.date),
        wind: toKnots(g.magnitudeValue, g.magnitudeUnit),
      }))
      .filter((p: TrackPoint) => Number.isFinite(p.time))
      .sort((a: TrackPoint, b: TrackPoint) => a.time - b.time);

    if (!track.length) continue;
    if (track[track.length - 1].time < cutoff) continue;

    storms.push(
      makeStorm({
        id: String(event.id),
        title,
        track,
        source: String(event.sources?.[0]?.id ?? "EONET"),
        link: event.sources?.[0]?.url ?? event.link ?? null,
        simulated: false,
      })
    );
  }

  return storms;
}

function ringCenter(ring: [number, number][]): [number, number] {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  for (const [lat, lon] of ring) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLon = Math.min(minLon, lon);
    maxLon = Math.max(maxLon, lon);
  }

  return [(minLat + maxLat) / 2, (minLon + maxLon) / 2];
}

/* BACKEND SWAP POINT: tornado feed (US only: National Weather Service) */
async function fetchTornadoAlerts(signal: AbortSignal): Promise<TornadoAlert[]> {
  const params = new URLSearchParams({ event: "Tornado Warning,Tornado Watch" });
  const response = await fetch(`${NWS_ALERTS_URL}?${params}`, { signal, cache: "no-store" });

  if (!response.ok) throw new Error("Tornado feed unavailable");

  const data = await response.json();
  const now = Date.now();
  const alerts: TornadoAlert[] = [];

  for (const feature of data.features ?? []) {
    const p = feature.properties ?? {};
    const g = feature.geometry;
    let ring: [number, number][] | null = null;

    const toRing = (coords: any[] | undefined) =>
      Array.isArray(coords)
        ? (coords.map((c: any) => [Number(c[1]), Number(c[0])]) as [number, number][])
        : null;

    if (g?.type === "Polygon") ring = toRing(g.coordinates?.[0]);
    else if (g?.type === "MultiPolygon") ring = toRing(g.coordinates?.[0]?.[0]);

    const expires = Date.parse(p.expires ?? p.ends ?? "");

    if (Number.isFinite(expires) && expires < now) continue;

    const params2 = p.parameters ?? {};
    const damage = params2.tornadoDamageThreat?.[0] ?? null;

    alerts.push({
      id: String(feature.id ?? p.id ?? Math.random()),
      event: String(p.event ?? "Tornado Warning"),
      area: String(p.areaDesc ?? "Unknown area"),
      headline: String(p.headline ?? ""),
      severity: String(p.severity ?? "Unknown"),
      detection: params2.tornadoDetection?.[0] ?? null,
      damageThreat: damage,
      emergency:
        /TORNADO EMERGENCY/i.test(String(p.description ?? "")) || damage === "CATASTROPHIC",
      effective: Date.parse(p.effective ?? p.sent ?? "") || now,
      expires: Number.isFinite(expires) ? expires : now + 3600e3,
      sender: String(p.senderName ?? "NWS"),
      polygon: ring && ring.length > 2 ? ring : null,
      center: ring && ring.length > 2 ? ringCenter(ring) : null,
      simulated: false,
    });
  }

  return alerts;
}

/* ---------------------------------------------------------
   MODEL GRIDS (Open-Meteo)
--------------------------------------------------------- */

function paddedBounds(viewport: Viewport) {
  const padLat = (viewport.north - viewport.south) * GRID_PAD;
  const padLon = (viewport.east - viewport.west) * GRID_PAD;

  return {
    south: Math.max(-MAX_LAT, viewport.south - padLat),
    north: Math.min(MAX_LAT, viewport.north + padLat),
    west: Math.max(-180, viewport.west - padLon),
    east: Math.min(180, viewport.east + padLon),
  };
}

function planGrid(viewport: Viewport, cols: number, rows: number) {
  const b = paddedBounds(viewport);
  const dLat = (b.north - b.south) / (rows - 1);
  const dLon = (b.east - b.west) / (cols - 1);
  const lats: number[] = [];
  const lons: number[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      lats.push(Number((b.south + r * dLat).toFixed(2)));
      lons.push(Number((b.west + c * dLon).toFixed(2)));
    }
  }

  return { latMin: b.south, lonMin: b.west, dLat, dLon, lats, lons };
}

function gridIsFresh(grid: TimedGrid, viewport: Viewport, cols: number, maxAge: number) {
  if (Date.now() - grid.fetchedAt > maxAge) return false;

  const tolerance = 0.01;
  const gridNorth = grid.latMin + (grid.rows - 1) * grid.dLat;
  const gridEast = grid.lonMin + (grid.cols - 1) * grid.dLon;

  const covers =
    Math.max(-MAX_LAT, viewport.south) >= grid.latMin - tolerance &&
    Math.min(MAX_LAT, viewport.north) <= gridNorth + tolerance &&
    Math.max(-180, viewport.west) >= grid.lonMin - tolerance &&
    Math.min(180, viewport.east) <= gridEast + tolerance;

  if (!covers) return false;

  const needed = paddedBounds(viewport);
  const neededDLon = (needed.east - needed.west) / (cols - 1);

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

async function fetchBatch(
  lats: number[],
  lons: number[],
  extra: Record<string, string>,
  signal: AbortSignal
) {
  const total = lats.length;
  const starts: number[] = [];

  for (let i = 0; i < total; i += GRID_CHUNK) starts.push(i);

  const parts = await Promise.all(
    starts.map(async (start) => {
      const end = Math.min(total, start + GRID_CHUNK);

      const params = new URLSearchParams({
        latitude: lats.slice(start, end).join(","),
        longitude: lons.slice(start, end).join(","),
        ...extra,
      });

      const response = await fetch(`${OPEN_METEO_BASE}?${params}`, { signal });

      if (!response.ok) throw new Error("Model grid unavailable");

      const data = await response.json();

      return (Array.isArray(data) ? data : [data]) as any[];
    })
  );

  const records = parts.flat();

  if (records.length !== total) throw new Error("Incomplete grid response");

  return records;
}

/* BACKEND SWAP POINT: mean sea level pressure grid */
async function fetchPressureGrid(viewport: Viewport, signal: AbortSignal): Promise<TimedGrid> {
  const plan = planGrid(viewport, P_COLS, P_ROWS);
  const records = await fetchBatch(plan.lats, plan.lons, { current: "pressure_msl" }, signal);
  const values = new Float32Array(records.length);

  records.forEach((record, index) => {
    values[index] = Number(record?.current?.pressure_msl);
  });

  fillGaps(values);

  return {
    latMin: plan.latMin,
    lonMin: plan.lonMin,
    dLat: plan.dLat,
    dLon: plan.dLon,
    rows: P_ROWS,
    cols: P_COLS,
    values,
    fetchedAt: Date.now(),
  };
}

function convectiveIndex(cape: number, shear: number) {
  if (!(cape > 100)) return 0;

  const capeTerm = Math.min(cape / 1500, 2);
  const shearTerm = Math.min(Math.max((shear - 5) / 15, 0), 1.6);

  return Math.min(100, capeTerm * shearTerm * 50);
}

/* BACKEND SWAP POINT: CAPE + wind shear grid */
async function fetchConvectiveGrid(
  viewport: Viewport,
  signal: AbortSignal
): Promise<ConvectiveGrid> {
  const plan = planGrid(viewport, E_COLS, E_ROWS);

  const records = await fetchBatch(
    plan.lats,
    plan.lons,
    {
      hourly: "cape,wind_speed_10m,wind_direction_10m,wind_speed_500hPa,wind_direction_500hPa",
      forecast_hours: "1",
    },
    signal
  );

  const total = records.length;
  const values = new Float32Array(total);
  const capeValues = new Float32Array(total);
  const shearValues = new Float32Array(total);

  records.forEach((record, index) => {
    const h = record?.hourly ?? {};
    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

    const cape = num(h.cape?.[0]);
    const s10 = num(h.wind_speed_10m?.[0]) / 3.6;
    const d10 = rad(num(h.wind_direction_10m?.[0]));
    const s5 = num(h.wind_speed_500hPa?.[0]) / 3.6;
    const d5 = rad(num(h.wind_direction_500hPa?.[0]));

    const shear = Math.hypot(
      s5 * Math.sin(d5) - s10 * Math.sin(d10),
      s5 * Math.cos(d5) - s10 * Math.cos(d10)
    );

    capeValues[index] = cape;
    shearValues[index] = shear;
    values[index] = convectiveIndex(cape, shear);
  });

  return {
    latMin: plan.latMin,
    lonMin: plan.lonMin,
    dLat: plan.dLat,
    dLon: plan.dLon,
    rows: E_ROWS,
    cols: E_COLS,
    values,
    cape: capeValues,
    shear: shearValues,
    fetchedAt: Date.now(),
  };
}

async function fetchStormEnv(lat: number, lon: number, signal: AbortSignal): Promise<StormEnv> {
  const env: StormEnv = { pressure: null, wind: null, gust: null, temperature: null, wave: null };

  try {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: "pressure_msl,wind_speed_10m,wind_gusts_10m,temperature_2m",
    });
    const response = await fetch(`${OPEN_METEO_BASE}?${params}`, { signal });

    if (response.ok) {
      const data = await response.json();
      env.pressure = data.current?.pressure_msl ?? null;
      env.wind = data.current?.wind_speed_10m ?? null;
      env.gust = data.current?.wind_gusts_10m ?? null;
      env.temperature = data.current?.temperature_2m ?? null;
    }
  } catch {
    /* optional */
  }

  try {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: "wave_height",
    });
    const response = await fetch(`${MARINE_BASE}?${params}`, { signal });

    if (response.ok) {
      const data = await response.json();
      env.wave = data.current?.wave_height ?? null;
    }
  } catch {
    /* optional */
  }

  return env;
}

/* ---------------------------------------------------------
   GRID SAMPLING, CONTOURS AND PRESSURE CENTRES
--------------------------------------------------------- */

function sampleGrid(values: Float32Array, rows: number, cols: number, fy: number, fx: number) {
  const y = Math.min(rows - 1, Math.max(0, fy));
  const x = Math.min(cols - 1, Math.max(0, fx));
  const r1 = Math.min(rows - 2, Math.floor(y));
  const c1 = Math.min(cols - 2, Math.floor(x));
  const ty = y - r1;
  const tx = x - c1;
  const rm = rows - 1;
  const cm = cols - 1;

  const c0 = clampIndex(c1 - 1, cm);
  const c2 = c1 + 1;
  const c3 = clampIndex(c1 + 2, cm);

  const o0 = clampIndex(r1 - 1, rm) * cols;
  const o1 = r1 * cols;
  const o2 = (r1 + 1) * cols;
  const o3 = clampIndex(r1 + 2, rm) * cols;

  return cubic(
    cubic(values[o0 + c0], values[o0 + c1], values[o0 + c2], values[o0 + c3], tx),
    cubic(values[o1 + c0], values[o1 + c1], values[o1 + c2], values[o1 + c3], tx),
    cubic(values[o2 + c0], values[o2 + c1], values[o2 + c2], values[o2 + c3], tx),
    cubic(values[o3 + c0], values[o3 + c1], values[o3 + c2], values[o3 + c3], tx),
    ty
  );
}

function sampleAt(grid: Grid | null, lat: number, lon: number) {
  if (!grid) return null;

  const fy = (lat - grid.latMin) / grid.dLat;
  const fx = (lon - grid.lonMin) / grid.dLon;

  if (fy < -0.5 || fy > grid.rows - 0.5 || fx < -0.5 || fx > grid.cols - 0.5) return null;

  return sampleGrid(grid.values, grid.rows, grid.cols, fy, fx);
}

function upsample(grid: Grid, factor: number): Grid {
  const rows = (grid.rows - 1) * factor + 1;
  const cols = (grid.cols - 1) * factor + 1;
  const values = new Float32Array(rows * cols);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      values[r * cols + c] = sampleGrid(grid.values, grid.rows, grid.cols, r / factor, c / factor);
    }
  }

  return {
    latMin: grid.latMin,
    lonMin: grid.lonMin,
    dLat: grid.dLat / factor,
    dLon: grid.dLon / factor,
    rows,
    cols,
    values,
  };
}

/* Marching squares for one pressure level, joined into continuous lines. */
function contourLevel(fine: Grid, level: number): Contour[] {
  const { rows, cols, values, latMin, lonMin, dLat, dLon } = fine;
  const segA: number[] = [];
  const segB: number[] = [];
  const cache = new Map<number, [number, number]>();

  const H = (r: number, c: number) => (r * cols + c) * 2;
  const V = (r: number, c: number) => (r * cols + c) * 2 + 1;

  const edgePoint = (id: number): [number, number] => {
    const known = cache.get(id);

    if (known) return known;

    const horizontal = (id & 1) === 0;
    const cell = id >> 1;
    const r = Math.floor(cell / cols);
    const c = cell % cols;
    let v0: number;
    let v1: number;
    let lat0: number;
    let lon0: number;
    let lat1: number;
    let lon1: number;

    if (horizontal) {
      v0 = values[r * cols + c];
      v1 = values[r * cols + c + 1];
      lat0 = lat1 = latMin + r * dLat;
      lon0 = lonMin + c * dLon;
      lon1 = lon0 + dLon;
    } else {
      v0 = values[r * cols + c];
      v1 = values[(r + 1) * cols + c];
      lon0 = lon1 = lonMin + c * dLon;
      lat0 = latMin + r * dLat;
      lat1 = lat0 + dLat;
    }

    const t = v1 === v0 ? 0.5 : (level - v0) / (v1 - v0);
    const point: [number, number] = [lat0 + (lat1 - lat0) * t, lon0 + (lon1 - lon0) * t];

    cache.set(id, point);

    return point;
  };

  const push = (a: number, b: number) => {
    segA.push(a);
    segB.push(b);
  };

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = values[r * cols + c];
      const b = values[r * cols + c + 1];
      const cc = values[(r + 1) * cols + c + 1];
      const d = values[(r + 1) * cols + c];

      const index =
        (a > level ? 1 : 0) | (b > level ? 2 : 0) | (cc > level ? 4 : 0) | (d > level ? 8 : 0);

      if (index === 0 || index === 15) continue;

      const B = H(r, c);
      const R = V(r, c + 1);
      const T = H(r + 1, c);
      const L = V(r, c);
      const centerAbove = (a + b + cc + d) / 4 > level;

      switch (index) {
        case 1: push(L, B); break;
        case 2: push(B, R); break;
        case 3: push(L, R); break;
        case 4: push(R, T); break;
        case 5:
          if (centerAbove) { push(B, R); push(L, T); } else { push(L, B); push(R, T); }
          break;
        case 6: push(B, T); break;
        case 7: push(L, T); break;
        case 8: push(L, T); break;
        case 9: push(B, T); break;
        case 10:
          if (centerAbove) { push(L, B); push(R, T); } else { push(B, R); push(L, T); }
          break;
        case 11: push(R, T); break;
        case 12: push(L, R); break;
        case 13: push(B, R); break;
        case 14: push(L, B); break;
      }
    }
  }

  const adjacency = new Map<number, number[]>();

  for (let s = 0; s < segA.length; s++) {
    for (const key of [segA[s], segB[s]]) {
      const list = adjacency.get(key);
      if (list) list.push(s);
      else adjacency.set(key, [s]);
    }
  }

  const used = new Uint8Array(segA.length);
  const lines: Contour[] = [];

  const walk = (start: number) => {
    const keys = [start];
    let current = start;

    for (;;) {
      const list = adjacency.get(current);
      const next = list?.find((s) => !used[s]);

      if (next === undefined) break;

      used[next] = 1;
      current = segA[next] === current ? segB[next] : segA[next];
      keys.push(current);
    }

    return keys;
  };

  const finish = (keys: number[]) => {
    if (keys.length >= 4) lines.push({ level, points: keys.map(edgePoint) });
  };

  adjacency.forEach((list, key) => {
    if (list.length === 1 && !used[list[0]]) finish(walk(key));
  });

  for (let s = 0; s < segA.length; s++) {
    if (!used[s]) finish(walk(segA[s]));
  }

  return lines;
}

function findCenters(fine: Grid): PressureCenter[] {
  const { rows, cols, values } = fine;
  const rr = Math.min(12, Math.max(2, Math.round(5 / fine.dLat)));
  const rc = Math.min(12, Math.max(2, Math.round(5 / fine.dLon)));
  const margin = UPSAMPLE;
  const lows: PressureCenter[] = [];
  const highs: PressureCenter[] = [];

  for (let r = margin; r < rows - margin; r++) {
    for (let c = margin; c < cols - margin; c++) {
      const v = values[r * cols + c];

      if (v >= 1012 && v <= 1016) continue;

      let isMin = v < 1012;
      let isMax = v > 1016;

      for (let dr = -rr; dr <= rr && (isMin || isMax); dr++) {
        const r2 = r + dr;
        if (r2 < 0 || r2 >= rows) continue;

        for (let dc = -rc; dc <= rc; dc++) {
          const c2 = c + dc;
          if (c2 < 0 || c2 >= cols) continue;

          const w = values[r2 * cols + c2];

          if (w < v) isMin = false;
          if (w > v) isMax = false;

          if (!isMin && !isMax) break;
        }
      }

      const lat = fine.latMin + r * fine.dLat;
      const lon = fine.lonMin + c * fine.dLon;

      if (isMin) {
        lows.push({
          kind: "L",
          lat,
          lon,
          value: v,
          strength: v < 970 ? "Intense low" : v < 985 ? "Deep low" : v < 1000 ? "Low" : "Weak low",
        });
      } else if (isMax) {
        highs.push({
          kind: "H",
          lat,
          lon,
          value: v,
          strength: v > 1030 ? "Strong high" : "High",
        });
      }
    }
  }

  const separation = Math.max(6, ((cols - 1) * fine.dLon) / 14);

  const pick = (list: PressureCenter[], ascending: boolean) => {
    list.sort((a, b) => (ascending ? a.value - b.value : b.value - a.value));

    const out: PressureCenter[] = [];

    for (const item of list) {
      const clash = out.some(
        (o) =>
          Math.hypot(o.lat - item.lat, (o.lon - item.lon) * Math.cos(rad(item.lat))) < separation
      );

      if (!clash) out.push(item);
    }

    return out.slice(0, 8);
  };

  return [...pick(lows, true), ...pick(highs, false)];
}

function analyzePressure(grid: Grid, interval: number): PressureAnalysis {
  const fine = upsample(grid, UPSAMPLE);
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;

  for (const value of fine.values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
  }

  const contours: Contour[] = [];
  const first = Math.max(920, Math.ceil(min / interval) * interval);
  const last = Math.min(1080, Math.floor(max / interval) * interval);

  for (let level = first; level <= last; level += interval) {
    contours.push(...contourLevel(fine, level));
  }

  const histogram: { from: number; count: number }[] = [];

  for (let from = 960; from < 1056; from += 8) histogram.push({ from, count: 0 });

  for (const value of grid.values) {
    const bin = Math.min(histogram.length - 1, Math.max(0, Math.floor((value - 960) / 8)));
    histogram[bin].count++;
  }

  return {
    contours,
    centers: findCenters(fine),
    min,
    max,
    mean: sum / fine.values.length,
    histogram,
  };
}

function findHotspots(grid: ConvectiveGrid | null): Hotspot[] {
  if (!grid) return [];

  const cells: Hotspot[] = [];

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const index = grid.values[r * grid.cols + c];

      if (index >= 30) {
        cells.push({
          lat: grid.latMin + r * grid.dLat,
          lon: grid.lonMin + c * grid.dLon,
          index,
          cape: grid.cape[r * grid.cols + c],
          shear: grid.shear[r * grid.cols + c],
        });
      }
    }
  }

  cells.sort((a, b) => b.index - a.index);

  const out: Hotspot[] = [];

  for (const cell of cells) {
    const clash = out.some(
      (o) => Math.hypot(o.lat - cell.lat, (o.lon - cell.lon) * Math.cos(rad(cell.lat))) < 10
    );

    if (!clash) out.push(cell);
    if (out.length >= 5) break;
  }

  return out;
}

/* ---------------------------------------------------------
   SIMULATED STORMS (for previewing the animations)
--------------------------------------------------------- */

function genTrack(
  lat0: number,
  lon0: number,
  stepLat: number,
  stepLon: number,
  wind0: number,
  windStep: number,
  count: number,
  now: number
): TrackPoint[] {
  const track: TrackPoint[] = [];

  for (let i = 0; i < count; i++) {
    const back = count - 1 - i;

    track.push({
      lat: lat0 - back * stepLat,
      lon: lon0 - back * stepLon,
      time: now - back * 6 * 3600e3,
      wind: Math.max(20, wind0 - back * windStep),
    });
  }

  return track;
}

function box(lat: number, lon: number, w: number, h: number): [number, number][] {
  return [
    [lat - h, lon - w],
    [lat - h, lon + w],
    [lat + h, lon + w],
    [lat + h, lon - w],
    [lat - h, lon - w],
  ];
}

function buildDemoStorms(now: number): Storm[] {
  const make = (id: string, title: string, track: TrackPoint[]) =>
    makeStorm({ id: `sim-${id}`, title, track, source: "SIMULATION", link: null, simulated: true });

  return [
    make("alpha", "Typhoon SIM-ALPHA", genTrack(18.5, 132, 0.8, -0.9, 125, 5, 9, now)),
    make("bravo", "Hurricane SIM-BRAVO", genTrack(21.5, -62, 0.7, -1.2, 95, 4, 9, now)),
    make("charlie", "Tropical Cyclone SIM-CHARLIE", genTrack(-16, 72, -0.6, -0.8, 70, 3, 9, now)),
    make("delta", "Tropical Storm SIM-DELTA", genTrack(14, -110, 0.4, -1.1, 45, -2, 9, now)),
    make("echo", "Cyclone SIM-ECHO", genTrack(14.5, 88, 0.6, -0.2, 60, 4, 9, now)),
  ];
}

function buildDemoAlerts(now: number): TornadoAlert[] {
  const make = (
    id: string,
    event: string,
    area: string,
    lat: number,
    lon: number,
    emergency: boolean,
    detection: string
  ): TornadoAlert => {
    const polygon = box(lat, lon, 0.35, 0.22);

    return {
      id: `sim-${id}`,
      event,
      area,
      headline: `${event} (simulated)`,
      severity: emergency ? "Extreme" : "Severe",
      detection,
      damageThreat: emergency ? "CATASTROPHIC" : null,
      emergency,
      effective: now - 10 * 60e3,
      expires: now + 35 * 60e3,
      sender: "SIMULATION",
      polygon,
      center: [lat, lon],
      simulated: true,
    };
  };

  return [
    make("ok", "Tornado Warning", "Cleveland, OK", 35.35, -97.45, false, "OBSERVED"),
    make("tx", "Tornado Warning", "Dallas, TX", 32.8, -96.8, true, "OBSERVED"),
    make("ne", "Tornado Warning", "Douglas, NE", 41.25, -96.0, false, "RADAR INDICATED"),
  ];
}

/* ---------------------------------------------------------
   MAP HELPER COMPONENTS
--------------------------------------------------------- */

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

function FlyTo({
  target,
}: {
  target: { lat: number; lon: number; zoom: number; nonce: number } | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lon], target.zoom, { duration: 1.2 });
  }, [target, map]);

  return null;
}

function CursorProbe({
  onMove,
  onLeave,
}: {
  onMove: (lat: number, lon: number) => void;
  onLeave: () => void;
}) {
  const map = useMap();

  useEffect(() => {
    let frame = 0;

    const move = (event: any) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => onMove(event.latlng.lat, event.latlng.lng));
    };

    map.on("mousemove", move);
    map.on("mouseout", onLeave);

    return () => {
      cancelAnimationFrame(frame);
      map.off("mousemove", move);
      map.off("mouseout", onLeave);
    };
  }, [map, onMove, onLeave]);

  return null;
}

/* Paints a grid onto a low-resolution canvas, interpolating every pixel. */
function paintRaster(
  map: LeafletMap,
  grid: Grid,
  width: number,
  height: number,
  shade: (value: number, out: Uint8ClampedArray, index: number) => void
) {
  if (grid.rows < 2 || grid.cols < 2) return null;

  const rw = Math.max(140, Math.min(300, Math.round(width / 3)));
  const rh = Math.max(100, Math.min(220, Math.round(height / 3)));
  const raster = document.createElement("canvas");

  raster.width = rw;
  raster.height = rh;

  const context = raster.getContext("2d");

  if (!context) return null;

  const image = context.createImageData(rw, rh);
  const pixels = image.data;
  const maxR = grid.rows - 1;
  const maxC = grid.cols - 1;

  const fx = new Float32Array(rw);
  const fy = new Float32Array(rh);
  const okX = new Uint8Array(rw);
  const okY = new Uint8Array(rh);

  for (let x = 0; x < rw; x++) {
    const lng = map.containerPointToLatLng([((x + 0.5) / rw) * width, 0]).lng;
    const g = (lng - grid.lonMin) / grid.dLon;

    if (g < -0.5 || g > maxC + 0.5) continue;

    okX[x] = 1;
    fx[x] = g;
  }

  for (let y = 0; y < rh; y++) {
    const lat = map.containerPointToLatLng([0, ((y + 0.5) / rh) * height]).lat;
    const g = (lat - grid.latMin) / grid.dLat;

    if (g < -0.5 || g > maxR + 0.5) continue;

    okY[y] = 1;
    fy[y] = g;
  }

  for (let y = 0; y < rh; y++) {
    if (!okY[y]) continue;

    for (let x = 0; x < rw; x++) {
      if (!okX[x]) continue;

      shade(sampleGrid(grid.values, grid.rows, grid.cols, fy[y], fx[x]), pixels, (y * rw + x) * 4);
    }
  }

  context.putImageData(image, 0, 0);

  return raster;
}

/* Pressure band, tornado-environment band, isobar lines and labels. */
function AtmosphereCanvas({
  pressure,
  analysis,
  convective,
  showBand,
  showIsobars,
  showEnv,
}: {
  pressure: TimedGrid | null;
  analysis: PressureAnalysis | null;
  convective: ConvectiveGrid | null;
  showBand: boolean;
  showIsobars: boolean;
  showEnv: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    const canvas = document.createElement("canvas");

    canvas.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;z-index:450;";
    map.getContainer().appendChild(canvas);

    let frame = 0;

    const draw = () => {
      cancelAnimationFrame(frame);

      frame = requestAnimationFrame(() => {
        const width = Math.max(1, map.getSize().x);
        const height = Math.max(1, map.getSize().y);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        const ctx = canvas.getContext("2d");

        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        /* pressure colour band */
        if (showBand && pressure) {
          const raster = paintRaster(map, pressure, width, height, (value, out, i) => {
            const k = lutPosition(value, PMIN, PMAX) * 3;
            out[i] = PRESSURE_LUT[k];
            out[i + 1] = PRESSURE_LUT[k + 1];
            out[i + 2] = PRESSURE_LUT[k + 2];
            out[i + 3] = 120;
          });

          if (raster) ctx.drawImage(raster, 0, 0, width, height);
        }

        /* tornado environment (CAPE x shear) */
        if (showEnv && convective) {
          const raster = paintRaster(map, convective, width, height, (value, out, i) => {
            const k = lutPosition(value, 0, 100) * 3;
            out[i] = CONV_LUT[k];
            out[i + 1] = CONV_LUT[k + 1];
            out[i + 2] = CONV_LUT[k + 2];
            out[i + 3] = Math.round(Math.min(1, Math.max(0, value) / 30) * 190);
          });

          if (raster) ctx.drawImage(raster, 0, 0, width, height);
        }

        /* isobars + pressure labels */
        if (showIsobars && analysis) {
          ctx.lineJoin = "round";
          ctx.lineCap = "round";

          const placed: { x: number; y: number }[] = [];
          const labels: { x: number; y: number; angle: number; text: string; color: string }[] = [];

          for (const contour of analysis.contours) {
            const n = contour.points.length;
            const xs = new Float32Array(n);
            const ys = new Float32Array(n);
            let visible = false;

            for (let i = 0; i < n; i++) {
              const p = map.latLngToContainerPoint(contour.points[i]);
              xs[i] = p.x;
              ys[i] = p.y;

              if (p.x > -40 && p.x < width + 40 && p.y > -40 && p.y < height + 40) visible = true;
            }

            if (!visible) continue;

            const major = contour.level % 20 === 0;

            ctx.beginPath();
            ctx.moveTo(xs[0], ys[0]);
            for (let i = 1; i < n; i++) ctx.lineTo(xs[i], ys[i]);
            ctx.strokeStyle = major ? "rgba(236,248,255,0.9)" : "rgba(210,235,250,0.55)";
            ctx.lineWidth = major ? 1.6 : 0.9;
            ctx.stroke();

            let travelled = 0;
            let next = 60 + ((contour.level * 37) % 140);

            for (let i = 1; i < n; i++) {
              travelled += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);

              if (travelled < next) continue;

              next += 360;

              const x = xs[i];
              const y = ys[i];

              if (x < 24 || x > width - 24 || y < 14 || y > height - 14) continue;
              if (placed.some((p) => Math.abs(p.x - x) < 48 && Math.abs(p.y - y) < 22)) continue;

              const a = Math.max(0, i - 4);
              const b = Math.min(n - 1, i + 4);
              let angle = Math.atan2(ys[b] - ys[a], xs[b] - xs[a]);

              if (angle > Math.PI / 2) angle -= Math.PI;
              if (angle < -Math.PI / 2) angle += Math.PI;

              placed.push({ x, y });
              labels.push({
                x,
                y,
                angle,
                text: String(contour.level),
                color: colorCss(PRESSURE_STOPS, contour.level),
              });
            }
          }

          ctx.font = "600 10px 'Segoe UI', Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          for (const label of labels) {
            const w = ctx.measureText(label.text).width + 12;
            const h = 15;
            const r = h / 2;

            ctx.save();
            ctx.translate(label.x, label.y);
            ctx.rotate(label.angle);
            ctx.beginPath();
            ctx.moveTo(-w / 2 + r, -h / 2);
            ctx.lineTo(w / 2 - r, -h / 2);
            ctx.arc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
            ctx.lineTo(-w / 2 + r, h / 2);
            ctx.arc(-w / 2 + r, 0, r, Math.PI / 2, (3 * Math.PI) / 2);
            ctx.closePath();
            ctx.fillStyle = "rgba(3,14,24,0.88)";
            ctx.fill();
            ctx.strokeStyle = label.color;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = "#f2fbff";
            ctx.fillText(label.text, 0, 0.5);
            ctx.restore();
          }
        }

        ctx.restore();
      });
    };

    map.on("move", draw);
    map.on("zoom", draw);
    map.on("resize", draw);
    map.on("moveend", draw);
    map.on("zoomend", draw);

    draw();

    return () => {
      cancelAnimationFrame(frame);
      map.off("move", draw);
      map.off("zoom", draw);
      map.off("resize", draw);
      map.off("moveend", draw);
      map.off("zoomend", draw);
      canvas.remove();
    };
  }, [map, pressure, analysis, convective, showBand, showIsobars, showEnv]);

  return null;
}

/* ---------------------------------------------------------
   ANIMATED STORM SYMBOLS (SVG, rotate on their own)
--------------------------------------------------------- */

const Vortex = memo(function Vortex({
  color,
  size,
  duration,
  southern,
  selected,
}: {
  color: string;
  size: number;
  duration: number;
  southern: boolean;
  selected: boolean;
}) {
  const arms = useMemo(() => {
    const paths: string[] = [];

    for (let k = 0; k < 4; k++) {
      const base = (k / 4) * Math.PI * 2;
      let d = "";

      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const radius = 6 + t * 40;
        const angle = base + (southern ? -1 : 1) * t * 2.4;

        d += `${i === 0 ? "M" : "L"}${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)} `;
      }

      paths.push(d);
    }

    return paths;
  }, [southern]);

  // Northern hemisphere spins counter-clockwise, southern clockwise.
  const spin = southern ? "360 0 0" : "-360 0 0";
  const counter = southern ? "-360 0 0" : "360 0 0";

  return (
    <svg
      width={size}
      height={size}
      viewBox="-50 -50 100 100"
      style={{ overflow: "visible", filter: `drop-shadow(0 0 7px ${color}aa)` }}
    >
      <circle r="46" fill={color} fillOpacity="0.08" />
      <circle r="30" fill={color} fillOpacity="0.10" />

      <g>
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 0 0"
          to={spin}
          dur={`${duration}s`}
          repeatCount="indefinite"
        />
        {arms.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke={color}
            strokeOpacity={0.9 - i * 0.12}
            strokeWidth={5.5 - i * 0.9}
            strokeLinecap="round"
          />
        ))}
      </g>

      <g>
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 0 0"
          to={counter}
          dur={`${duration * 0.7}s`}
          repeatCount="indefinite"
        />
        <circle r="14" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="5 6" />
      </g>

      <circle r="5.5" fill="#02060c" stroke={color} strokeWidth="1.6" />

      <circle r="14" fill="none" stroke={color} strokeWidth="1.2">
        <animate attributeName="r" values="12;48" dur="3.2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.8;0" dur="3.2s" repeatCount="indefinite" />
      </circle>

      {selected && (
        <g>
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 0 0"
            to="360 0 0"
            dur="8s"
            repeatCount="indefinite"
          />
          <circle r="49" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeDasharray="10 8" />
        </g>
      )}
    </svg>
  );
});

const TornadoIcon = memo(function TornadoIcon({
  color,
  emergency,
  size,
}: {
  color: string;
  emergency: boolean;
  size: number;
}) {
  const widths = [20, 17, 14, 11.5, 9, 6.5, 4];

  return (
    <svg
      width={size}
      height={size}
      viewBox="-30 -30 60 60"
      style={{ overflow: "visible", filter: `drop-shadow(0 0 7px ${color}cc)` }}
    >
      <circle r="12" fill="none" stroke={color} strokeWidth="1.5">
        <animate attributeName="r" values="12;30" dur={emergency ? "1s" : "1.7s"} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.9;0" dur={emergency ? "1s" : "1.7s"} repeatCount="indefinite" />
      </circle>

      <path
        d="M-20 -19 L20 -19 L4.5 15 L-4.5 15 Z"
        fill={color}
        fillOpacity="0.16"
        stroke={color}
        strokeOpacity="0.8"
        strokeWidth="1"
      />

      {widths.map((w, i) => (
        <ellipse
          key={i}
          cx="0"
          cy={-17 + i * 5.2}
          rx={w}
          ry={w * 0.26}
          fill="none"
          stroke={color}
          strokeWidth="1.7"
        >
          <animateTransform
            attributeName="transform"
            type="translate"
            values="-2.6 0;2.6 0;-2.6 0"
            dur="0.9s"
            begin={`${i * 0.12}s`}
            repeatCount="indefinite"
          />
        </ellipse>
      ))}

      <ellipse cx="0" cy="18" rx="13" ry="4" fill="none" stroke={color} strokeWidth="1.4" strokeDasharray="4 3">
        <animate attributeName="stroke-dashoffset" from="0" to="-14" dur="0.8s" repeatCount="indefinite" />
      </ellipse>
    </svg>
  );
});

/* ---------------------------------------------------------
   STORM OVERLAY (tracks, warning polygons, storms, H/L)
--------------------------------------------------------- */

function splitTrack(track: TrackPoint[]) {
  const segments: TrackPoint[][] = [];
  let current: TrackPoint[] = [];

  for (const point of track) {
    const previous = current[current.length - 1];

    if (previous && Math.abs(point.lon - previous.lon) > 180) {
      segments.push(current);
      current = [];
    }

    current.push(point);
  }

  if (current.length) segments.push(current);

  return segments;
}

function StormOverlay({
  storms,
  alerts,
  centers,
  show,
  selectedId,
  onSelect,
}: {
  storms: Storm[];
  alerts: TornadoAlert[];
  centers: PressureCenter[];
  show: { cyclones: boolean; tornado: boolean; tracks: boolean; centers: boolean };
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const map = useMap();
  const [, setTick] = useState(0);

  useEffect(() => {
    let frame = 0;

    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((t) => t + 1));
    };

    map.on("move", bump);
    map.on("zoom", bump);
    map.on("resize", bump);
    map.on("moveend", bump);

    return () => {
      cancelAnimationFrame(frame);
      map.off("move", bump);
      map.off("zoom", bump);
      map.off("resize", bump);
      map.off("moveend", bump);
    };
  }, [map]);

  const size = map.getSize();
  const project = (lat: number, lon: number) => map.latLngToContainerPoint([lat, lon]);
  const onScreen = (p: { x: number; y: number }) =>
    p.x > -100 && p.x < size.x + 100 && p.y > -100 && p.y < size.y + 100;

  const polygons = show.tornado ? alerts.filter((a) => a.polygon) : [];

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 520,
        overflow: "hidden",
      }}
    >
      <svg
        width={size.x}
        height={size.y}
        style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
      >
        {polygons.map((alert) => {
          const color = alert.emergency ? "#e879f9" : alert.event.includes("Watch") ? "#fbbf24" : "#ef4444";
          const points = (alert.polygon ?? [])
            .map(([lat, lon]) => {
              const p = project(lat, lon);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(" ");

          return (
            <polygon key={alert.id} points={points} fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.6" strokeDasharray="7 5">
              <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="1.2s" repeatCount="indefinite" />
            </polygon>
          );
        })}

        {show.cyclones &&
          show.tracks &&
          storms.map((storm) =>
            splitTrack(storm.track).map((segment, index) => (
              <g key={`${storm.id}-${index}`}>
                <polyline
                  points={segment
                    .map((point) => {
                      const p = project(point.lat, point.lon);
                      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    })
                    .join(" ")}
                  fill="none"
                  stroke={storm.color}
                  strokeOpacity="0.75"
                  strokeWidth="1.6"
                  strokeDasharray="5 4"
                />
                {segment.map((point, i) => {
                  const p = project(point.lat, point.lon);
                  return (
                    <circle
                      key={i}
                      cx={p.x}
                      cy={p.y}
                      r="2.4"
                      fill={categorize(point.wind).color}
                      stroke="#02060c"
                      strokeWidth="0.8"
                    />
                  );
                })}
              </g>
            ))
          )}
      </svg>

      {show.centers &&
        centers.map((center, index) => {
          const p = project(center.lat, center.lon);

          if (!onScreen(p)) return null;

          const color = center.kind === "L" ? colorCss(PRESSURE_STOPS, center.value) : "#60a5fa";
          const deep = center.kind === "L" && center.value < 990;

          return (
            <div
              key={`c-${index}`}
              title={`${center.strength} · ${center.value.toFixed(1)} hPa`}
              style={{
                position: "absolute",
                left: p.x,
                top: p.y,
                transform: "translate(-50%,-50%)",
                width: 46,
                height: 46,
                borderRadius: "50%",
                border: `2px solid ${color}`,
                background: "rgba(3,12,22,0.78)",
                boxShadow: `0 0 14px ${color}66, inset 0 0 10px ${color}33`,
                display: "grid",
                placeItems: "center",
                textAlign: "center",
                lineHeight: 1,
                color: "#fff",
              }}
            >
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color }}>{center.kind}</div>
                <div style={{ fontSize: 10, marginTop: 2 }}>{Math.round(center.value)}</div>
              </div>
              {deep && (
                <svg width="64" height="64" viewBox="-32 -32 64 64" style={{ position: "absolute", left: -11, top: -11, overflow: "visible" }}>
                  <g>
                    <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="-360 0 0" dur="6s" repeatCount="indefinite" />
                    <circle r="30" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="8 9" />
                  </g>
                </svg>
              )}
            </div>
          );
        })}

      {show.tornado &&
        alerts.map((alert) => {
          if (!alert.center) return null;

          const p = project(alert.center[0], alert.center[1]);

          if (!onScreen(p)) return null;

          const color = alert.emergency ? "#e879f9" : alert.event.includes("Watch") ? "#fbbf24" : "#ef4444";

          return (
            <div
              key={`t-${alert.id}`}
              title={`${alert.event} · ${alert.area}`}
              style={{
                position: "absolute",
                left: p.x,
                top: p.y,
                transform: "translate(-50%,-50%)",
                pointerEvents: "auto",
                cursor: "default",
              }}
            >
              <TornadoIcon color={color} emergency={alert.emergency} size={52} />
            </div>
          );
        })}

      {show.cyclones &&
        storms.map((storm) => {
          const p = project(storm.lat, storm.lon);

          if (!onScreen(p)) return null;

          const size2 = Math.round(48 + Math.min(storm.wind ?? 40, 150) * 0.5);
          const duration = Math.max(3.5, 14 - (storm.wind ?? 40) / 12);

          return (
            <div
              key={storm.id}
              onClick={() => onSelect(storm.id)}
              style={{
                position: "absolute",
                left: p.x,
                top: p.y,
                transform: "translate(-50%,-50%)",
                pointerEvents: "auto",
                cursor: "pointer",
              }}
            >
              <Vortex
                color={storm.color}
                size={size2}
                duration={duration}
                southern={storm.southern}
                selected={storm.id === selectedId}
              />
              <div
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "100%",
                  transform: "translateX(-50%)",
                  marginTop: 2,
                  whiteSpace: "nowrap",
                  fontSize: 9,
                  fontWeight: 700,
                  letterSpacing: 0.6,
                  padding: "2px 6px",
                  borderRadius: 3,
                  background: "rgba(3,12,22,0.86)",
                  border: `1px solid ${storm.color}`,
                  color: "#e9f8ff",
                }}
              >
                {storm.simulated ? "SIM · " : ""}
                {storm.name.toUpperCase()} · {storm.shortCategory}
                {storm.wind !== null ? ` ${Math.round(storm.wind)}kt` : ""}
              </div>
            </div>
          );
        })}
    </div>
  );
}

/* ---------------------------------------------------------
   PANEL WIDGETS
--------------------------------------------------------- */

function Stat({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string | number;
  detail?: string;
  tone?: string;
}) {
  return (
    <div className="tt-stat">
      <span className="tt-eyebrow">{label}</span>
      <div className="tt-stat-value" style={tone ? { color: tone } : undefined}>
        {value}
      </div>
      {detail && <span className="tt-stat-detail">{detail}</span>}
    </div>
  );
}

function IntensityScale({ wind }: { wind: number | null }) {
  let position = 0;

  if (wind !== null) {
    let min = 0;

    for (let i = 0; i < CATEGORY_SCALE.length; i++) {
      const max = CATEGORY_SCALE[i].max;

      if (wind < max || i === CATEGORY_SCALE.length - 1) {
        position = ((i + Math.min(1, Math.max(0, (wind - min) / (max - min)))) / CATEGORY_SCALE.length) * 100;
        break;
      }

      min = max;
    }
  }

  return (
    <div className="tt-scale">
      <div className="tt-scale-bar">
        {CATEGORY_SCALE.map((c) => (
          <span key={c.short} style={{ background: c.color }}>
            {c.short}
          </span>
        ))}
      </div>
      {wind !== null && <i className="tt-scale-marker" style={{ left: `${position}%` }} />}
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <div className="tt-muted">Not enough intensity history.</div>;

  const max = Math.max(...values, 40);
  const min = Math.min(...values, 0);
  const w = 240;
  const h = 46;

  const points = values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - ((v - min) / (max - min || 1)) * (h - 6) - 3).toFixed(1)}`)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <polyline points={`0,${h} ${points} ${w},${h}`} fill={color} fillOpacity="0.12" stroke="none" />
    </svg>
  );
}

function FeedRow({ label, feed }: { label: string; feed: FeedState }) {
  const tone =
    feed.state === "ok" ? "#4ce6b0" : feed.state === "loading" ? "#ffbd55" : feed.state === "error" ? "#ff7a7a" : "#5f7f92";

  return (
    <div className="tt-feed">
      <i style={{ background: tone, boxShadow: `0 0 8px ${tone}` }} />
      <span>{label}</span>
      <em>
        {feed.state === "ok" && feed.at ? fmtUtc(feed.at) : feed.state === "loading" ? "SYNC" : feed.state === "error" ? "FAILED" : "IDLE"}
      </em>
    </div>
  );
}

/* ---------------------------------------------------------
   MAIN COMPONENT
--------------------------------------------------------- */

export default function TornadoTracking({
  initialTab = "overview",
}: {
  initialTab?: TabKey;
} = {}) {
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    cyclones: true,
    tornado: true,
    tracks: true,
    isobars: true,
    band: true,
    centers: true,
    env: false,
  });

  const [tab, setTab] = useState<TabKey>(initialTab);
  const [interval, setIntervalValue] = useState(4);
  const [satellite, setSatellite] = useState(false);
  const [demo, setDemo] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [cyclones, setCyclones] = useState<Storm[]>([]);
  const [alerts, setAlerts] = useState<TornadoAlert[]>([]);
  const [feeds, setFeeds] = useState<Record<"eonet" | "nws" | "pressure" | "env", FeedState>>({
    eonet: { state: "idle", at: null },
    nws: { state: "idle", at: null },
    pressure: { state: "idle", at: null },
    env: { state: "idle", at: null },
  });
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [pressure, setPressure] = useState<TimedGrid | null>(null);
  const [convective, setConvective] = useState<ConvectiveGrid | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lon: number; zoom: number; nonce: number } | null>(null);
  const [env, setEnv] = useState<StormEnv | null>(null);
  const [probe, setProbe] = useState<{ lat: number; lon: number } | null>(null);

  const showPressure = layers.isobars || layers.band || layers.centers;

  const setFeed = useCallback((key: "eonet" | "nws" | "pressure" | "env", state: FeedState["state"], keepTime = true) => {
    setFeeds((current) => ({
      ...current,
      [key]: { state, at: state === "ok" ? Date.now() : keepTime ? current[key].at : null },
    }));
  }, []);

  /* ---------- clock ---------- */
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* ---------- live cyclone + tornado feeds ---------- */
  useEffect(() => {
    const controller = new AbortController();

    const load = () => {
      setFeed("eonet", "loading");
      setFeed("nws", "loading");

      fetchCyclones(controller.signal)
        .then((list) => {
          if (controller.signal.aborted) return;
          setCyclones(list);
          setFeed("eonet", "ok");
        })
        .catch(() => {
          if (!controller.signal.aborted) setFeed("eonet", "error");
        });

      fetchTornadoAlerts(controller.signal)
        .then((list) => {
          if (controller.signal.aborted) return;
          setAlerts(list);
          setFeed("nws", "ok");
        })
        .catch(() => {
          if (!controller.signal.aborted) setFeed("nws", "error");
        });
    };

    load();

    const timer = window.setInterval(load, FEED_REFRESH);

    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [refreshNonce, setFeed]);

  /* ---------- pressure grid ---------- */
  useEffect(() => {
    if (!showPressure || !viewport) return;
    if (pressure && gridIsFresh(pressure, viewport, P_COLS, P_MAX_AGE)) return;

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setFeed("pressure", "loading");

      try {
        const next = await fetchPressureGrid(viewport, controller.signal);

        if (controller.signal.aborted) return;

        setPressure(next);
        setFeed("pressure", "ok");
      } catch {
        if (!controller.signal.aborted) setFeed("pressure", "error");
      }
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // `pressure` is intentionally read but not a trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPressure, viewport, refreshNonce, setFeed]);

  /* ---------- tornado environment grid (CAPE x shear) ---------- */
  useEffect(() => {
    if (!layers.env || !viewport) return;
    if (convective && gridIsFresh(convective, viewport, E_COLS, E_MAX_AGE)) return;

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setFeed("env", "loading");

      try {
        const next = await fetchConvectiveGrid(viewport, controller.signal);

        if (controller.signal.aborted) return;

        setConvective(next);
        setFeed("env", "ok");
      } catch {
        if (!controller.signal.aborted) setFeed("env", "error");
      }
    }, 600);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers.env, viewport, refreshNonce, setFeed]);

  /* ---------- derived data ---------- */
  const demoStorms = useMemo(() => (demo ? buildDemoStorms(Date.now()) : []), [demo]);
  const demoAlerts = useMemo(() => (demo ? buildDemoAlerts(Date.now()) : []), [demo]);

  const storms = useMemo(() => [...cyclones, ...demoStorms], [cyclones, demoStorms]);
  const activeAlerts = useMemo(
    () => [...alerts, ...demoAlerts].filter((a) => a.expires > now),
    [alerts, demoAlerts, now]
  );

  const analysis = useMemo(
    () => (pressure ? analyzePressure(pressure, interval) : null),
    [pressure, interval]
  );

  const hotspots = useMemo(() => findHotspots(convective), [convective]);

  const selected = useMemo(
    () => storms.find((s) => s.id === selectedId) ?? null,
    [storms, selectedId]
  );

  const sortedStorms = useMemo(
    () => [...storms].sort((a, b) => (b.wind ?? 0) - (a.wind ?? 0)),
    [storms]
  );

  const warnings = activeAlerts.filter((a) => a.event.includes("Warning"));
  const watches = activeAlerts.filter((a) => a.event.includes("Watch"));
  const emergencies = activeAlerts.filter((a) => a.emergency);
  const lows = analysis?.centers.filter((c) => c.kind === "L") ?? [];
  const highs = analysis?.centers.filter((c) => c.kind === "H") ?? [];
  const strongest = sortedStorms[0] ?? null;

  const activityScore = useMemo(() => {
    const cycloneScore = storms.reduce((sum, s) => sum + THREAT_WEIGHT[Math.min(s.rank, 6)], 0);
    return cycloneScore + warnings.length * 1.5 + emergencies.length * 10 + watches.length * 0.5;
  }, [storms, warnings.length, emergencies.length, watches.length]);

  const activityLabel =
    activityScore < 6 ? "LOW" : activityScore < 16 ? "ELEVATED" : activityScore < 30 ? "HIGH" : "EXTREME";
  const activityTone =
    activityScore < 6 ? "#4ce6b0" : activityScore < 16 ? "#facc15" : activityScore < 30 ? "#fb923c" : "#f43f5e";

  const categoryCounts = CATEGORY_SCALE.map((c, i) => ({
    ...c,
    count: storms.filter((s) => s.rank === i && s.wind !== null).length,
  }));

  const basinCounts = useMemo(() => {
    const map = new Map<string, number>();
    storms.forEach((s) => map.set(s.basin, (map.get(s.basin) ?? 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [storms]);

  const eventLog = useMemo(
    () =>
      [
        ...storms.map((s) => ({
          time: s.updated,
          text: `${s.name} · ${s.shortCategory}${s.wind !== null ? ` ${Math.round(s.wind)} kt` : ""} · ${s.basin}`,
          tone: s.color,
        })),
        ...activeAlerts.map((a) => ({
          time: a.effective,
          text: `${a.event.toUpperCase()} · ${a.area.slice(0, 40)}`,
          tone: a.emergency ? "#e879f9" : "#ef4444",
        })),
      ]
        .sort((a, b) => b.time - a.time)
        .slice(0, 7),
    [storms, activeAlerts]
  );

  const probePressure = probe ? sampleAt(pressure, probe.lat, probe.lon) : null;

  /* ---------- storm environment for selected storm ---------- */
  useEffect(() => {
    if (!selected) {
      setEnv(null);
      return;
    }

    const controller = new AbortController();

    setEnv(null);

    fetchStormEnv(selected.lat, selected.lon, controller.signal).then((result) => {
      if (!controller.signal.aborted) setEnv(result);
    });

    return () => controller.abort();
  }, [selected?.id, selected?.lat, selected?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- actions ---------- */
  const onProbe = useCallback((lat: number, lon: number) => setProbe({ lat, lon }), []);
  const onProbeLeave = useCallback(() => setProbe(null), []);

  const selectStorm = useCallback(
    (id: string) => {
      const storm = storms.find((s) => s.id === id);

      setSelectedId(id);
      setTab("cyclones");

      if (storm) setFlyTarget({ lat: storm.lat, lon: storm.lon, zoom: 5, nonce: Date.now() });
    },
    [storms]
  );

  const flyToAlert = (alert: TornadoAlert) => {
    if (alert.center) {
      setFlyTarget({ lat: alert.center[0], lon: alert.center[1], zoom: 8, nonce: Date.now() });
    }
  };

  const flyToPoint = (lat: number, lon: number) =>
    setFlyTarget({ lat, lon, zoom: 5, nonce: Date.now() });

  const toggleLayer = (key: LayerKey) => setLayers((current) => ({ ...current, [key]: !current[key] }));

  const cycleInterval = () =>
    setIntervalValue((current) => INTERVALS[(INTERVALS.indexOf(current) + 1) % INTERVALS.length]);

  const realStormCount = cyclones.length;
  const feedsDone = feeds.eonet.state === "ok";

  /* ---------------------------------------------------------
     RENDER
  --------------------------------------------------------- */
  return (
    <div className="tt-root">
      <style jsx global>{`
        .tt-root {
          --cyan: #35dfff;
          --green: #4ce6b0;
          --muted: #86a9bd;
          color: #e5f5ff;
          background:
            radial-gradient(ellipse at 50% 0%, #14263f 0%, transparent 45%),
            radial-gradient(ellipse at 100% 100%, #1d1030 0%, transparent 38%),
            #030a13;
          padding: 12px;
          display: grid;
          gap: 10px;
          font-family: "Segoe UI", Arial, sans-serif;
          min-width: 0;
        }
        .tt-root * { box-sizing: border-box; }
        .tt-box {
          background: linear-gradient(145deg, #0b1b2a, #06111d 75%);
          border: 1px solid #17435a;
          border-radius: 7px;
          box-shadow: inset 0 0 22px #00cfff08, 0 0 18px #00cfff08;
          min-width: 0;
        }
        .tt-topbar {
          padding: 12px 16px; display: flex; justify-content: space-between;
          align-items: center; gap: 12px; flex-wrap: wrap;
        }
        .tt-brand { display: flex; align-items: center; gap: 11px; }
        .tt-brand-mark {
          width: 44px; height: 44px; display: grid; place-items: center;
          flex-shrink: 0;
        }
        .tt-brand-mark img {
          width: 44px; height: 44px; object-fit: contain; display: block;
          filter: drop-shadow(0 0 10px rgba(54, 217, 245, 0.45));
        }
        .tt-brand-name { font-size: 15px; font-weight: 800; letter-spacing: 2px; }
        .tt-brand-sub { color: var(--muted); font-size: 9px; letter-spacing: 2.2px; margin-top: 3px; }
        .tt-status { display: flex; align-items: center; gap: 16px; color: var(--muted); font-size: 10px; flex-wrap: wrap; }
        .tt-live { color: var(--green); letter-spacing: 1.4px; font-weight: 800; }
        .tt-clock { color: #d9f5ff; font-variant-numeric: tabular-nums; font-weight: 700; letter-spacing: 1px; }
        .tt-simbadge {
          color: #fbbf24; border: 1px solid #fbbf2466; background: #fbbf2414;
          padding: 3px 8px; border-radius: 3px; font-weight: 800; letter-spacing: 1px;
        }

        .tt-layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 10px; align-items: start; min-width: 0; }
        .tt-chipbar { padding: 9px 10px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 10px; }
        .tt-chip {
          background: #0a2638; color: #86a9bd; border: 1px solid #20536a; border-radius: 4px;
          padding: 7px 10px; font-size: 9px; font-weight: 800; letter-spacing: .8px; cursor: pointer; transition: .2s;
        }
        .tt-chip:hover { color: #fff; border-color: var(--cyan); }
        .tt-chip.on { color: #fff; border-color: var(--cyan); background: #0a3b50; box-shadow: 0 0 12px #00cfff25; }
        .tt-chip.sim.on { border-color: #fbbf24; background: #3b2f0a; box-shadow: 0 0 12px #fbbf2430; }
        .tt-chip-gap { flex: 1; }

        .tt-map-shell { position: relative; height: 640px; overflow: hidden; }
        .tt-map { position: absolute; inset: 0; width: 100%; height: 100%; background: #061522; isolation: isolate; }
        .tt-map .leaflet-control-zoom a { background: #061927; color: var(--cyan); border-color: #17617b; }
        .tt-map .leaflet-control-attribution { background: #061522dd; color: #75a9b9; }
        .tt-map .leaflet-control-attribution a { color: var(--cyan); }
        .tt-gridlines {
          pointer-events: none; position: absolute; z-index: 460; inset: 0;
          background:
            linear-gradient(#00cfff08 1px, transparent 1px),
            linear-gradient(90deg, #00cfff08 1px, transparent 1px);
          background-size: 55px 55px; box-shadow: inset 0 0 90px #00101ccc;
        }
        .tt-sweep {
          pointer-events: none; position: absolute; z-index: 461; left: 0; right: 0; height: 90px; top: -90px;
          background: linear-gradient(180deg, transparent, #35dfff10 60%, #35dfff22);
          animation: tt-sweep 7s linear infinite;
        }
        @keyframes tt-sweep { to { transform: translateY(740px); } }
        .tt-corner { pointer-events: none; position: absolute; z-index: 600; width: 18px; height: 18px; border: 2px solid #35dfffaa; }
        .tt-corner.tl { left: 8px; top: 8px; border-right: 0; border-bottom: 0; }
        .tt-corner.tr { right: 8px; top: 8px; border-left: 0; border-bottom: 0; }
        .tt-corner.bl { left: 8px; bottom: 8px; border-right: 0; border-top: 0; }
        .tt-corner.br { right: 8px; bottom: 8px; border-left: 0; border-top: 0; }

        .tt-hud {
          pointer-events: none; position: absolute; z-index: 600; top: 14px; left: 14px;
          display: flex; flex-wrap: wrap; gap: 6px; max-width: calc(100% - 100px);
        }
        .tt-hud-pill {
          background: #04121eea; border: 1px solid #1682a0; border-left: 3px solid var(--cyan);
          border-radius: 4px; padding: 6px 10px; font-size: 9px; letter-spacing: 1px; color: #bfe6f3; backdrop-filter: blur(8px);
        }
        .tt-hud-pill strong { color: #fff; font-size: 13px; margin-right: 5px; }
        .tt-hud-pill.red { border-left-color: #ef4444; }
        .tt-hud-pill.amber { border-left-color: #fbbf24; }
        .tt-notice {
          pointer-events: none; position: absolute; z-index: 600; top: 58px; left: 14px; max-width: min(430px, 80%);
          background: #2b1f08ee; border: 1px solid #fbbf2466; color: #fde7a3; font-size: 10px; line-height: 1.5;
          padding: 8px 11px; border-radius: 4px;
        }
        .tt-legend {
          position: absolute; z-index: 600; left: 14px; bottom: 14px; display: grid; gap: 8px;
          background: #04121eee; border: 1px solid #20536a; border-radius: 5px; padding: 9px 11px;
          font-size: 9px; color: #a8c9d8; max-width: calc(100% - 28px);
        }
        .tt-legend-title { font-size: 9px; font-weight: 800; letter-spacing: .9px; margin-bottom: 5px; color: #d9f5ff; }
        .tt-gradbar { height: 10px; border-radius: 5px; border: 1px solid #ffffff2a; width: 270px; max-width: 100%; }
        .tt-gradticks { display: flex; justify-content: space-between; width: 270px; max-width: 100%; margin-top: 3px; font-size: 8px; color: #8fb3c4; }
        .tt-swatches { display: flex; flex-wrap: wrap; gap: 8px; }
        .tt-swatch { display: flex; align-items: center; gap: 4px; }
        .tt-swatch i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
        .tt-probe {
          pointer-events: none; position: absolute; z-index: 600; right: 14px; bottom: 14px;
          background: #04121eee; border: 1px solid #20536a; border-radius: 4px; padding: 7px 10px;
          font-size: 10px; color: #bfe6f3; letter-spacing: .6px; font-variant-numeric: tabular-nums;
        }
        .tt-probe strong { color: #fff; }

        .tt-panel { min-width: 0; display: grid; gap: 0; }
        .tt-tabs { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 1px solid #17435a; }
        .tt-tab {
          background: transparent; border: 0; color: #86a9bd; padding: 12px 4px; font-size: 9px; font-weight: 800;
          letter-spacing: 1px; cursor: pointer; border-bottom: 2px solid transparent; transition: .2s;
        }
        .tt-tab:hover { color: #fff; }
        .tt-tab.on { color: #fff; border-bottom-color: var(--cyan); background: #0a3043; }
        .tt-body { padding: 12px; display: grid; gap: 12px; max-height: 640px; overflow-y: auto; }
        .tt-body::-webkit-scrollbar { width: 6px; }
        .tt-body::-webkit-scrollbar-thumb { background: #1d5a73; border-radius: 3px; }

        .tt-eyebrow { color: #58cde9; font-size: 9px; letter-spacing: 1.6px; font-weight: 800; }
        .tt-muted { color: #7899ad; font-size: 10px; line-height: 1.55; }
        .tt-section { display: grid; gap: 8px; }
        .tt-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
        .tt-stat { background: linear-gradient(145deg, #0c2232, #06111c); border: 1px solid #17445b; border-radius: 5px; padding: 9px; min-width: 0; }
        .tt-stat-value { color: var(--cyan); font-size: 19px; font-weight: 800; margin-top: 6px; text-shadow: 0 0 12px #00cfff33; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .tt-stat-detail { display: block; color: #7295a9; font-size: 9px; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .tt-activity { display: grid; gap: 8px; padding: 12px; border: 1px solid #17445b; border-radius: 5px; background: linear-gradient(145deg, #0c2232, #06111c); }
        .tt-activity-row { display: flex; justify-content: space-between; align-items: end; }
        .tt-activity-score { font-size: 30px; font-weight: 800; line-height: 1; }
        .tt-meter { height: 8px; border-radius: 4px; background: #0a1a28; overflow: hidden; border: 1px solid #1a4258; }
        .tt-meter i { display: block; height: 100%; border-radius: 4px; transition: width .6s; }

        .tt-bars { display: grid; gap: 5px; }
        .tt-bar-row { display: grid; grid-template-columns: 26px 1fr 22px; gap: 7px; align-items: center; font-size: 9px; color: #9bb7c7; }
        .tt-bar-track { height: 7px; background: #0a1a28; border-radius: 4px; overflow: hidden; }
        .tt-bar-track i { display: block; height: 100%; border-radius: 4px; }
        .tt-hist { display: flex; align-items: end; gap: 3px; height: 70px; border-bottom: 1px solid #21465a; padding-top: 6px; }
        .tt-hist div { flex: 1; border-radius: 2px 2px 0 0; min-height: 2px; }
        .tt-hist-labels { display: flex; justify-content: space-between; font-size: 8px; color: #779bad; margin-top: 3px; }

        .tt-feed { display: grid; grid-template-columns: 10px 1fr auto; gap: 8px; align-items: center; font-size: 10px; color: #a9c5d3; padding: 5px 0; border-bottom: 1px solid #12303f; }
        .tt-feed:last-child { border-bottom: 0; }
        .tt-feed i { width: 8px; height: 8px; border-radius: 50%; }
        .tt-feed em { font-style: normal; color: #7fa6ba; font-size: 9px; font-variant-numeric: tabular-nums; }

        .tt-log { display: grid; gap: 5px; }
        .tt-log-row { display: grid; grid-template-columns: 62px 1fr; gap: 8px; font-size: 9px; color: #9bb7c7; padding-left: 8px; border-left: 2px solid; line-height: 1.4; }
        .tt-log-row time { color: #6d93a8; font-variant-numeric: tabular-nums; }

        .tt-list { display: grid; gap: 6px; }
        .tt-row {
          display: grid; grid-template-columns: 34px 1fr auto; gap: 9px; align-items: center; text-align: left;
          width: 100%; background: #08192a; border: 1px solid #17445b; border-left-width: 3px; border-radius: 4px;
          padding: 8px 9px; color: #e5f5ff; cursor: pointer; transition: .2s; font-family: inherit;
        }
        .tt-row:hover, .tt-row.on { background: #0b3043; border-color: #1fa3c7; }
        .tt-row.static { cursor: default; }
        .tt-badge {
          width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-size: 10px; font-weight: 800; color: #02060c;
        }
        .tt-row-title { font-size: 11px; font-weight: 700; }
        .tt-row-sub { font-size: 9px; color: #7fa2b6; margin-top: 3px; line-height: 1.4; }
        .tt-row-right { text-align: right; font-size: 10px; color: #d9f5ff; font-weight: 700; white-space: nowrap; }
        .tt-row-right small { display: block; color: #7fa2b6; font-weight: 400; font-size: 9px; margin-top: 2px; }

        .tt-card { border: 1px solid #1f6d89; border-radius: 6px; padding: 11px; background: linear-gradient(145deg, #0b2a3d, #07131f); display: grid; gap: 10px; box-shadow: 0 0 20px #00cfff10; }
        .tt-card-head { display: flex; justify-content: space-between; gap: 8px; align-items: start; }
        .tt-card-name { font-size: 16px; font-weight: 800; letter-spacing: .6px; }
        .tt-tag { font-size: 9px; font-weight: 800; letter-spacing: .8px; padding: 3px 7px; border-radius: 3px; border: 1px solid; white-space: nowrap; }
        .tt-kv { display: grid; grid-template-columns: 1fr 1fr; gap: 9px 8px; }
        .tt-kv span { display: block; color: #7699ad; font-size: 9px; }
        .tt-kv strong { display: block; color: #e3f7ff; font-size: 11px; margin-top: 3px; }
        .tt-scale { position: relative; padding-bottom: 7px; }
        .tt-scale-bar { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
        .tt-scale-bar span { font-size: 8px; font-weight: 800; color: #02060c; text-align: center; padding: 4px 0; border-radius: 2px; }
        .tt-scale-marker { position: absolute; bottom: -2px; width: 0; height: 0; margin-left: -5px; border-left: 5px solid transparent; border-right: 5px solid transparent; border-bottom: 8px solid #fff; filter: drop-shadow(0 0 4px #fff); }
        .tt-link { color: var(--cyan); font-size: 10px; text-decoration: none; }
        .tt-link:hover { text-decoration: underline; }

        .tt-btn-row { display: flex; gap: 6px; flex-wrap: wrap; }
        .tt-btn {
          background: #0a2638; color: #a9d8e8; border: 1px solid #20536a; border-radius: 4px; padding: 7px 11px; font-size: 9px;
          font-weight: 800; letter-spacing: .7px; cursor: pointer; transition: .2s; font-family: inherit;
        }
        .tt-btn:hover { color: #fff; border-color: var(--cyan); }
        .tt-btn.on { color: #fff; border-color: var(--cyan); background: #0a3b50; }
        .tt-footnote { color: #6e91a5; font-size: 9px; line-height: 1.55; }
        .tt-empty { color: #7899ad; font-size: 10px; padding: 12px; border: 1px dashed #1d4a60; border-radius: 4px; line-height: 1.6; }

        @media (max-width: 1100px) {
          .tt-layout { grid-template-columns: 1fr; }
          .tt-body { max-height: none; }
        }
        @media (max-width: 640px) {
          .tt-root { padding: 6px; }
          .tt-map-shell { height: 520px; }
          .tt-hud { max-width: calc(100% - 28px); }
        }
      `}</style>

      <header className="tt-box tt-topbar">
        <div className="tt-brand">
          <div className="tt-brand-mark">
            <img src="/stormx-logo.png" alt="STORMX Logo" />
          </div>
          <div>
            <div className="tt-brand-name">STORMX · STORM TRACKING CENTER</div>
            <div className="tt-brand-sub">CYCLONES · TORNADOES · SURFACE PRESSURE ANALYSIS</div>
          </div>
        </div>

        <div className="tt-status">
          {demo && <span className="tt-simbadge">SIMULATION ACTIVE</span>}
          <span className="tt-live">● LIVE FEEDS</span>
          <span className="tt-clock">{fmtUtc(now)}</span>
          <span>{feeds.pressure.state === "loading" || feeds.eonet.state === "loading" ? "SYNCING..." : "SYSTEM READY"}</span>
        </div>
      </header>

      <div className="tt-layout">
        <section>
          <div className="tt-box tt-chipbar">
            {LAYER_CHIPS.map(([key, label]) => (
              <button key={key} className={`tt-chip ${layers[key] ? "on" : ""}`} onClick={() => toggleLayer(key)}>
                {label}
              </button>
            ))}
            <button className="tt-chip" onClick={cycleInterval} title="Isobar spacing">
              ISOBAR {interval} hPa
            </button>
            <span className="tt-chip-gap" />
            <button className={`tt-chip ${satellite ? "on" : ""}`} onClick={() => setSatellite((v) => !v)}>
              SATELLITE BASE
            </button>
            <button className={`tt-chip sim ${demo ? "on" : ""}`} onClick={() => setDemo((v) => !v)}>
              SIMULATE STORMS
            </button>
            <button className="tt-chip" onClick={() => setRefreshNonce((n) => n + 1)}>
              ↻ REFRESH
            </button>
          </div>

          <div className="tt-box tt-map-shell">
            <MapContainer
              center={[20, 10]}
              zoom={2}
              minZoom={2}
              maxZoom={10}
              maxBounds={[
                [-85, -180],
                [85, 180],
              ]}
              maxBoundsViscosity={1}
              className="tt-map"
              style={{ height: "100%", width: "100%", background: "#061522" }}
            >
              <ViewportWatcher onChange={setViewport} />
              <FlyTo target={flyTarget} />
              <CursorProbe onMove={onProbe} onLeave={onProbeLeave} />

              <TileLayer
                key={satellite ? "sat" : "dark"}
                url={satellite ? SATELLITE_BASEMAP : DARK_BASEMAP}
                attribution="Tiles © Esri"
                maxZoom={19}
                noWrap
              />

              <AtmosphereCanvas
                pressure={showPressure ? pressure : null}
                analysis={analysis}
                convective={convective}
                showBand={layers.band}
                showIsobars={layers.isobars}
                showEnv={layers.env}
              />

              <StormOverlay
                storms={storms}
                alerts={activeAlerts}
                centers={analysis?.centers ?? []}
                show={{
                  cyclones: layers.cyclones,
                  tornado: layers.tornado,
                  tracks: layers.tracks,
                  centers: layers.centers,
                }}
                selectedId={selectedId}
                onSelect={selectStorm}
              />
            </MapContainer>

            <div className="tt-gridlines" />
            <div className="tt-sweep" />
            <i className="tt-corner tl" />
            <i className="tt-corner tr" />
            <i className="tt-corner bl" />
            <i className="tt-corner br" />

            <div className="tt-hud">
              <div className="tt-hud-pill">
                <strong>{storms.length}</strong>ACTIVE CYCLONES
              </div>
              <div className={`tt-hud-pill ${warnings.length ? "red" : ""}`}>
                <strong>{warnings.length}</strong>TORNADO WARNINGS
              </div>
              <div className="tt-hud-pill amber">
                <strong>{lows.length}</strong>PRESSURE LOWS
              </div>
            </div>

            {feedsDone && realStormCount === 0 && !demo && (
              <div className="tt-notice">
                No active tropical cyclones are listed by the live feed right now. Use SIMULATE STORMS to preview the rotating cyclone and tornado animations.
              </div>
            )}

            <div className="tt-legend">
              {layers.band && (
                <div>
                  <div className="tt-legend-title">MEAN SEA LEVEL PRESSURE · hPa</div>
                  <div className="tt-gradbar" style={{ background: PRESSURE_GRADIENT }} />
                  <div className="tt-gradticks">
                    {[950, 970, 990, 1013, 1030, 1045].map((v) => (
                      <span key={v}>{v}</span>
                    ))}
                  </div>
                </div>
              )}
              {layers.env && (
                <div>
                  <div className="tt-legend-title">TORNADO ENVIRONMENT INDEX (CAPE × SHEAR)</div>
                  <div className="tt-gradbar" style={{ background: CONV_GRADIENT }} />
                  <div className="tt-gradticks">
                    <span>LOW</span>
                    <span>MODERATE</span>
                    <span>HIGH</span>
                    <span>EXTREME</span>
                  </div>
                </div>
              )}
              {layers.cyclones && (
                <div className="tt-swatches">
                  {CATEGORY_SCALE.map((c) => (
                    <span className="tt-swatch" key={c.short}>
                      <i style={{ background: c.color }} />
                      {c.short}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="tt-probe">
              {probe ? (
                <>
                  <strong>
                    {fmtLat(probe.lat)} {fmtLon(probe.lon)}
                  </strong>
                  {probePressure !== null && <> · MSLP <strong>{probePressure.toFixed(1)}</strong> hPa</>}
                </>
              ) : (
                "CURSOR: --"
              )}
            </div>
          </div>
        </section>

        <aside className="tt-box tt-panel">
          <div className="tt-tabs">
            {(
              [
                ["overview", "OVERVIEW"],
                ["cyclones", "CYCLONES"],
                ["tornado", "TORNADO"],
                ["pressure", "PRESSURE"],
              ] as [TabKey, string][]
            ).map(([key, label]) => (
              <button key={key} className={`tt-tab ${tab === key ? "on" : ""}`} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>

          <div className="tt-body">
            {/* ---------------- OVERVIEW ---------------- */}
            {tab === "overview" && (
              <>
                <div className="tt-activity">
                  <span className="tt-eyebrow">GLOBAL STORM ACTIVITY INDEX</span>
                  <div className="tt-activity-row">
                    <div className="tt-activity-score" style={{ color: activityTone }}>
                      {Math.round(activityScore)}
                    </div>
                    <div style={{ color: activityTone, fontWeight: 800, letterSpacing: 1.5, fontSize: 13 }}>
                      {activityLabel}
                    </div>
                  </div>
                  <div className="tt-meter">
                    <i style={{ width: `${Math.min(100, (activityScore / 40) * 100)}%`, background: activityTone }} />
                  </div>
                  <div className="tt-footnote">
                    Simple weighted count of active cyclones (by intensity) and tornado alerts. It is a dashboard indicator, not an official warning level.
                  </div>
                </div>

                <div className="tt-grid2">
                  <Stat label="CYCLONES" value={storms.length} detail={`${basinCounts.length} basin(s)`} />
                  <Stat
                    label="STRONGEST"
                    value={strongest?.wind !== null && strongest ? `${Math.round(strongest.wind ?? 0)} kt` : "--"}
                    detail={strongest ? `${strongest.name} · ${strongest.shortCategory}` : "No active storm"}
                    tone={strongest?.color}
                  />
                  <Stat label="TORNADO WARNINGS" value={warnings.length} detail={`${emergencies.length} emergency`} tone={warnings.length ? "#ef4444" : undefined} />
                  <Stat label="TORNADO WATCHES" value={watches.length} detail="US only" tone={watches.length ? "#fbbf24" : undefined} />
                  <Stat label="LOWEST MSLP" value={analysis ? `${analysis.min.toFixed(0)} hPa` : "--"} detail="In current map view" tone="#fb923c" />
                  <Stat label="HIGHEST MSLP" value={analysis ? `${analysis.max.toFixed(0)} hPa` : "--"} detail="In current map view" tone="#60a5fa" />
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">INTENSITY DISTRIBUTION</span>
                  <div className="tt-bars">
                    {categoryCounts.map((c) => (
                      <div className="tt-bar-row" key={c.short}>
                        <span>{c.short}</span>
                        <div className="tt-bar-track">
                          <i style={{ width: `${storms.length ? (c.count / storms.length) * 100 : 0}%`, background: c.color }} />
                        </div>
                        <span>{c.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">BASIN ACTIVITY (APPROX.)</span>
                  {basinCounts.length ? (
                    <div className="tt-bars">
                      {basinCounts.map(([basin, count]) => (
                        <div className="tt-bar-row" key={basin} style={{ gridTemplateColumns: "84px 1fr 22px" }}>
                          <span>{basin}</span>
                          <div className="tt-bar-track">
                            <i style={{ width: `${(count / storms.length) * 100}%`, background: "#35dfff" }} />
                          </div>
                          <span>{count}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="tt-muted">No active cyclones.</div>
                  )}
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">DATA FEEDS</span>
                  <div>
                    <FeedRow label="NASA EONET · tropical cyclones" feed={feeds.eonet} />
                    <FeedRow label="US NWS · tornado alerts" feed={feeds.nws} />
                    <FeedRow label="Open-Meteo · pressure grid" feed={feeds.pressure} />
                    <FeedRow label="Open-Meteo · CAPE / shear grid" feed={feeds.env} />
                  </div>
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">SYSTEM LOG</span>
                  <div className="tt-log">
                    {eventLog.length ? (
                      eventLog.map((entry, i) => (
                        <div className="tt-log-row" key={i} style={{ borderLeftColor: entry.tone }}>
                          <time>{fmtUtc(entry.time).slice(0, 5)}Z</time>
                          <span>{entry.text}</span>
                        </div>
                      ))
                    ) : (
                      <div className="tt-muted">No events reported.</div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* ---------------- CYCLONES ---------------- */}
            {tab === "cyclones" && (
              <>
                {selected && (
                  <div className="tt-card">
                    <div className="tt-card-head">
                      <div>
                        <div className="tt-card-name" style={{ color: selected.color }}>
                          {selected.simulated ? "SIM · " : ""}
                          {selected.name.toUpperCase()}
                        </div>
                        <div className="tt-muted">
                          {selected.kindLabel} · {selected.basin}
                        </div>
                      </div>
                      <span className="tt-tag" style={{ color: selected.color, borderColor: selected.color }}>
                        {selected.category.toUpperCase()}
                      </span>
                    </div>

                    <IntensityScale wind={selected.wind} />

                    <div className="tt-kv">
                      <div>
                        <span>Max sustained wind</span>
                        <strong>
                          {selected.wind !== null
                            ? `${Math.round(selected.wind)} kt · ${Math.round(selected.wind * 1.852)} km/h`
                            : "Not reported"}
                        </strong>
                      </div>
                      <div>
                        <span>Position</span>
                        <strong>
                          {fmtLat(selected.lat)} {fmtLon(selected.lon)}
                        </strong>
                      </div>
                      <div>
                        <span>Movement</span>
                        <strong>
                          {selected.speed !== null && selected.heading !== null
                            ? `${compass(selected.heading)} at ${Math.round(selected.speed)} km/h`
                            : "--"}
                        </strong>
                      </div>
                      <div>
                        <span>24 h intensity trend</span>
                        <strong>
                          {selected.trend !== null
                            ? `${selected.trend >= 0 ? "▲ +" : "▼ "}${Math.round(selected.trend)} kt`
                            : "--"}
                        </strong>
                      </div>
                      <div>
                        <span>Rotation</span>
                        <strong>{selected.southern ? "Clockwise (S. Hemisphere)" : "Counter-clockwise (N. Hemisphere)"}</strong>
                      </div>
                      <div>
                        <span>Last update</span>
                        <strong>{fmtAge(selected.updated, now)}</strong>
                      </div>
                      <div>
                        <span>Model MSLP at centre</span>
                        <strong>{env?.pressure != null ? `${env.pressure.toFixed(0)} hPa` : env ? "--" : "loading…"}</strong>
                      </div>
                      <div>
                        <span>Model wind / gust</span>
                        <strong>
                          {env?.wind != null
                            ? `${Math.round(env.wind)} / ${env.gust != null ? Math.round(env.gust) : "--"} km/h`
                            : env
                              ? "--"
                              : "loading…"}
                        </strong>
                      </div>
                      <div>
                        <span>Wave height (model)</span>
                        <strong>{env?.wave != null ? `${env.wave.toFixed(1)} m` : env ? "--" : "loading…"}</strong>
                      </div>
                      <div>
                        <span>Track points</span>
                        <strong>{selected.track.length}</strong>
                      </div>
                    </div>

                    <div>
                      <span className="tt-eyebrow">WIND HISTORY (kt)</span>
                      <Sparkline
                        values={selected.track.filter((p) => p.wind !== null).map((p) => p.wind as number)}
                        color={selected.color}
                      />
                    </div>

                    <div className="tt-footnote">
                      Source: {selected.source}
                      {selected.link && (
                        <>
                          {" · "}
                          <a className="tt-link" href={selected.link} target="_blank" rel="noreferrer">
                            open report
                          </a>
                        </>
                      )}
                      . Model values are coarse background fields, not the storm&apos;s measured core values.
                    </div>
                  </div>
                )}

                <div className="tt-section">
                  <span className="tt-eyebrow">ACTIVE CYCLONES · {sortedStorms.length}</span>
                  {sortedStorms.length ? (
                    <div className="tt-list">
                      {sortedStorms.map((storm) => (
                        <button
                          key={storm.id}
                          className={`tt-row ${storm.id === selectedId ? "on" : ""}`}
                          style={{ borderLeftColor: storm.color }}
                          onClick={() => selectStorm(storm.id)}
                        >
                          <span className="tt-badge" style={{ background: storm.color }}>
                            {storm.shortCategory}
                          </span>
                          <span>
                            <div className="tt-row-title">
                              {storm.simulated ? "SIM · " : ""}
                              {storm.name}
                            </div>
                            <div className="tt-row-sub">
                              {storm.basin} · {fmtLat(storm.lat)} {fmtLon(storm.lon)}
                            </div>
                          </span>
                          <span className="tt-row-right">
                            {storm.wind !== null ? `${Math.round(storm.wind)} kt` : "--"}
                            <small>{fmtAge(storm.updated, now)}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="tt-empty">
                      {feeds.eonet.state === "error"
                        ? "The cyclone feed could not be reached. Check your connection and press REFRESH."
                        : "No active tropical cyclones reported right now. Use SIMULATE STORMS to preview the animation."}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ---------------- TORNADO ---------------- */}
            {tab === "tornado" && (
              <>
                <div className="tt-grid2">
                  <Stat label="WARNINGS" value={warnings.length} tone={warnings.length ? "#ef4444" : undefined} />
                  <Stat label="EMERGENCIES" value={emergencies.length} tone={emergencies.length ? "#e879f9" : undefined} />
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">ACTIVE ALERTS · UNITED STATES</span>
                  {activeAlerts.length ? (
                    <div className="tt-list">
                      {activeAlerts.map((alert) => {
                        const tone = alert.emergency ? "#e879f9" : alert.event.includes("Watch") ? "#fbbf24" : "#ef4444";

                        return (
                          <button
                            key={alert.id}
                            className={`tt-row ${alert.center ? "" : "static"}`}
                            style={{ borderLeftColor: tone }}
                            onClick={() => flyToAlert(alert)}
                          >
                            <span className="tt-badge" style={{ background: tone }}>
                              {alert.emergency ? "EMG" : alert.event.includes("Watch") ? "WCH" : "WRN"}
                            </span>
                            <span>
                              <div className="tt-row-title">
                                {alert.simulated ? "SIM · " : ""}
                                {alert.event}
                              </div>
                              <div className="tt-row-sub">
                                {alert.area.length > 70 ? `${alert.area.slice(0, 70)}…` : alert.area}
                                {alert.detection ? ` · ${alert.detection}` : ""}
                                {alert.damageThreat ? ` · damage threat ${alert.damageThreat}` : ""}
                              </div>
                            </span>
                            <span className="tt-row-right">
                              {fmtUntil(alert.expires, now)}
                              <small>remaining</small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="tt-empty">
                      {feeds.nws.state === "error"
                        ? "The tornado alert feed could not be reached."
                        : "No active tornado warnings or watches in the United States right now."}
                    </div>
                  )}
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">TORNADO ENVIRONMENT · GLOBAL (MODEL)</span>
                  <div className="tt-btn-row">
                    <button className={`tt-btn ${layers.env ? "on" : ""}`} onClick={() => toggleLayer("env")}>
                      {layers.env ? "ENVIRONMENT LAYER ON" : "ENABLE ENVIRONMENT LAYER"}
                    </button>
                  </div>

                  {layers.env && hotspots.length > 0 && (
                    <div className="tt-list">
                      {hotspots.map((h, i) => (
                        <button key={i} className="tt-row" style={{ borderLeftColor: colorCss(CONV_STOPS, h.index) }} onClick={() => flyToPoint(h.lat, h.lon)}>
                          <span className="tt-badge" style={{ background: colorCss(CONV_STOPS, h.index) }}>
                            {Math.round(h.index)}
                          </span>
                          <span>
                            <div className="tt-row-title">
                              {fmtLat(h.lat)} {fmtLon(h.lon)}
                            </div>
                            <div className="tt-row-sub">
                              CAPE {Math.round(h.cape)} J/kg · shear {h.shear.toFixed(0)} m/s
                            </div>
                          </span>
                          <span className="tt-row-right">
                            index<small>0 to 100</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {layers.env && !hotspots.length && (
                    <div className="tt-empty">
                      {feeds.env.state === "loading"
                        ? "Computing CAPE and wind shear…"
                        : "No high-risk environments detected in the current map view."}
                    </div>
                  )}

                  <div className="tt-footnote">
                    Live tornado warnings exist only for the US (National Weather Service). Elsewhere there is no free real-time tornado feed, so the environment layer shows where the atmosphere is favourable for severe storms. It combines CAPE with 10 m to 500 hPa wind shear and is a rough proxy, not a tornado forecast.
                  </div>
                </div>
              </>
            )}

            {/* ---------------- PRESSURE ---------------- */}
            {tab === "pressure" && (
              <>
                <div className="tt-grid2">
                  <Stat label="MIN (VIEW)" value={analysis ? `${analysis.min.toFixed(1)}` : "--"} detail="hPa" tone="#fb923c" />
                  <Stat label="MAX (VIEW)" value={analysis ? `${analysis.max.toFixed(1)}` : "--"} detail="hPa" tone="#60a5fa" />
                  <Stat label="MEAN" value={analysis ? `${analysis.mean.toFixed(1)}` : "--"} detail="hPa" />
                  <Stat label="ISOBARS" value={analysis ? analysis.contours.length : "--"} detail={`every ${interval} hPa`} />
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">ISOBAR SPACING</span>
                  <div className="tt-btn-row">
                    {INTERVALS.map((value) => (
                      <button key={value} className={`tt-btn ${interval === value ? "on" : ""}`} onClick={() => setIntervalValue(value)}>
                        {value} hPa
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tt-section">
                  <span className="tt-eyebrow">PRESSURE CENTRES</span>
                  {analysis && analysis.centers.length ? (
                    <div className="tt-list">
                      {analysis.centers.map((center, i) => {
                        const tone = center.kind === "L" ? colorCss(PRESSURE_STOPS, center.value) : "#60a5fa";

                        return (
                          <button key={i} className="tt-row" style={{ borderLeftColor: tone }} onClick={() => flyToPoint(center.lat, center.lon)}>
                            <span className="tt-badge" style={{ background: tone }}>
                              {center.kind}
                            </span>
                            <span>
                              <div className="tt-row-title">{center.strength}</div>
                              <div className="tt-row-sub">
                                {fmtLat(center.lat)} {fmtLon(center.lon)}
                              </div>
                            </span>
                            <span className="tt-row-right">
                              {center.value.toFixed(1)}
                              <small>hPa</small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="tt-empty">
                      {feeds.pressure.state === "loading" ? "Loading pressure grid…" : feeds.pressure.state === "error" ? "Pressure grid could not be loaded." : "No distinct pressure centres in this view."}
                    </div>
                  )}
                </div>

                {analysis && (
                  <div className="tt-section">
                    <span className="tt-eyebrow">PRESSURE DISTRIBUTION</span>
                    <div className="tt-hist">
                      {analysis.histogram.map((bin) => {
                        const peak = Math.max(...analysis.histogram.map((b) => b.count), 1);

                        return (
                          <div
                            key={bin.from}
                            title={`${bin.from}–${bin.from + 8} hPa: ${bin.count} samples`}
                            style={{ height: `${(bin.count / peak) * 100}%`, background: colorCss(PRESSURE_STOPS, bin.from + 4) }}
                          />
                        );
                      })}
                    </div>
                    <div className="tt-hist-labels">
                      <span>960</span>
                      <span>1000</span>
                      <span>1040</span>
                      <span>1056</span>
                    </div>
                  </div>
                )}

                <div className="tt-footnote">
                  Pressure comes from a model grid ({P_COLS} × {P_ROWS} points over the visible map) smoothed between points. Very small, intense systems such as tornadoes and tight cyclone cores are far smaller than the grid spacing, so their real central pressure is lower than the map shows. Zoom in to refine the grid.
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
