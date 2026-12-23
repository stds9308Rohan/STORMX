"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import "./observatory-modules.css";

const STORMX_API_BASE = (
  process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1"
).replace(/\/$/, "");

const ARCHIVE_FALLBACK = "https://archive-api.open-meteo.com/v1/archive";
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";

type ArchiveRecord = {
  date: string;
  weather_code: number | null;
  temp_max: number | null;
  temp_min: number | null;
  temp_mean: number | null;
  precipitation: number | null;
  rain: number | null;
  wind_max: number | null;
  wind_gust_max: number | null;
  wind_direction: number | null;
  solar_radiation: number | null;
  humidity_mean: number | null;
  pressure_mean: number | null;
};

type ArchiveSummary = {
  mean_temperature_c: number | null;
  max_temperature_c: number | null;
  min_temperature_c: number | null;
  total_precipitation_mm: number;
  rainy_days: number;
  mean_wind_max_kmh: number | null;
  peak_gust_kmh: number | null;
  mean_humidity_percent: number | null;
  mean_pressure_hpa: number | null;
  mean_solar_radiation_mj: number | null;
  warmest_day: { date: string; value: number } | null;
  coldest_day: { date: string; value: number } | null;
  wettest_day: { date: string; value: number } | null;
  windiest_day: { date: string; value: number } | null;
};

type MatrixMetric = "temp_mean" | "precipitation" | "wind_max" | "humidity_mean" | "solar_radiation";

type PresetLocation = { label: string; lat: number; lon: number };

const PRESETS: PresetLocation[] = [
  { label: "Mumbai, India", lat: 19.076, lon: 72.8777 },
  { label: "New Delhi, India", lat: 28.6139, lon: 77.209 },
  { label: "Tokyo, Japan", lat: 35.6762, lon: 139.6503 },
  { label: "London, UK", lat: 51.5072, lon: -0.1276 },
  { label: "New York, USA", lat: 40.7128, lon: -74.006 },
  { label: "Miami, USA", lat: 25.7617, lon: -80.1918 },
  { label: "Dubai, UAE", lat: 25.2048, lon: 55.2708 },
  { label: "Sydney, Australia", lat: -33.8688, lon: 151.2093 },
];

type DbRecord = {
  id: number;
  observed_at: string;
  temperature_c: number | null;
  humidity_percent: number | null;
  pressure_hpa: number | null;
  wind_speed_kmh: number | null;
  precipitation_mm: number | null;
  provider: string | null;
};

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getDefaultDates(days: number): [string, string] {
  const end = new Date();
  // Archive API lags ~2-3 days behind today
  end.setUTCDate(end.getUTCDate() - 3);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return [fmtDate(start), fmtDate(end)];
}

function meanOf(arr: (number | null)[]): number | null {
  const clean = arr.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return clean.length ? Number((clean.reduce((a, b) => a + b, 0) / clean.length).toFixed(2)) : null;
}

function buildSummary(records: ArchiveRecord[]): ArchiveSummary {
  const maxT = records.map((r) => r.temp_max).filter((v): v is number => v !== null);
  const minT = records.map((r) => r.temp_min).filter((v): v is number => v !== null);
  const precip = records.map((r) => r.precipitation).filter((v): v is number => v !== null);
  const gusts = records.map((r) => r.wind_gust_max).filter((v): v is number => v !== null);

  const pickMax = (key: keyof ArchiveRecord) => {
    let best: ArchiveRecord | null = null;
    for (const r of records) {
      const v = r[key];
      if (typeof v === "number" && (!best || v > (best[key] as number))) best = r;
    }
    return best ? { date: best.date, value: best[key] as number } : null;
  };
  const pickMin = (key: keyof ArchiveRecord) => {
    let best: ArchiveRecord | null = null;
    for (const r of records) {
      const v = r[key];
      if (typeof v === "number" && (!best || v < (best[key] as number))) best = r;
    }
    return best ? { date: best.date, value: best[key] as number } : null;
  };

  return {
    mean_temperature_c: meanOf(records.map((r) => r.temp_mean)),
    max_temperature_c: maxT.length ? Math.max(...maxT) : null,
    min_temperature_c: minT.length ? Math.min(...minT) : null,
    total_precipitation_mm: Number(precip.reduce((a, b) => a + b, 0).toFixed(2)),
    rainy_days: precip.filter((p) => p >= 1.0).length,
    mean_wind_max_kmh: meanOf(records.map((r) => r.wind_max)),
    peak_gust_kmh: gusts.length ? Math.max(...gusts) : null,
    mean_humidity_percent: meanOf(records.map((r) => r.humidity_mean)),
    mean_pressure_hpa: meanOf(records.map((r) => r.pressure_mean)),
    mean_solar_radiation_mj: meanOf(records.map((r) => r.solar_radiation)),
    warmest_day: pickMax("temp_max"),
    coldest_day: pickMin("temp_min"),
    wettest_day: pickMax("precipitation"),
    windiest_day: pickMax("wind_max"),
  };
}

function heatColorForMetric(metric: MatrixMetric, val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "rgba(255,255,255,0.04)";
  const ranges: Record<MatrixMetric, [number, number, string[]]> = {
    temp_mean: [-5, 42, ["#1d4ed8", "#06b6d4", "#22c55e", "#facc15", "#f97316", "#e11d48"]],
    precipitation: [0, 35, ["#0b192c", "#0e7490", "#22d3ee", "#4ade80", "#facc15", "#ef4444"]],
    wind_max: [0, 65, ["#0f2942", "#0284c7", "#14b8a6", "#eab308", "#f97316", "#d946ef"]],
    humidity_mean: [15, 100, ["#b45309", "#eab308", "#10b981", "#0ea5e9", "#4f46e5"]],
    solar_radiation: [0, 30, ["#0b192c", "#1e3a8a", "#0891b2", "#eab308", "#f97316", "#fde047"]],
  };
  const [min, max, palette] = ranges[metric];
  const t = Math.max(0, Math.min(1, (val - min) / Math.max(1e-6, max - min)));
  const idx = Math.min(palette.length - 1, Math.floor(t * (palette.length - 1) + 0.001));
  return palette[idx];
}

function TempBandChart({ records }: { records: ArchiveRecord[] }) {
  if (records.length < 2) return null;
  const w = 680;
  const h = 210;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 28;

  const allT = records.flatMap((r) => [r.temp_min, r.temp_max, r.temp_mean]).filter((v): v is number => v !== null);
  if (!allT.length) return null;
  const minT = Math.floor(Math.min(...allT) - 2);
  const maxT = Math.ceil(Math.max(...allT) + 2);
  const x = (i: number) => padL + (i / Math.max(1, records.length - 1)) * (w - padL - padR);
  const y = (v: number) => padT + (1 - (v - minT) / Math.max(1, maxT - minT)) * (h - padT - padB);

  const upperPts = records.map((r, i) => `${x(i).toFixed(1)},${y(r.temp_max ?? r.temp_mean ?? minT).toFixed(1)}`);
  const lowerPts = [...records].reverse().map((r, idx) => {
    const i = records.length - 1 - idx;
    return `${x(i).toFixed(1)},${y(r.temp_min ?? r.temp_mean ?? minT).toFixed(1)}`;
  });
  const bandPath = `M${upperPts.join(" L")} L${lowerPts.join(" L")} Z`;
  const meanLine = records
    .map((r, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(r.temp_mean ?? r.temp_max ?? minT).toFixed(1)}`)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="tempBandGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff6579" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#36d9f5" stopOpacity="0.16" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const yy = padT + t * (h - padT - padB);
        const val = maxT - t * (maxT - minT);
        return (
          <g key={t}>
            <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="rgba(105,164,195,0.14)" strokeDasharray="3 3" />
            <text x={padL - 7} y={yy + 3} textAnchor="end" fontSize="9" fill="#7c98aa">
              {val.toFixed(0)}°C
            </text>
          </g>
        );
      })}
      <path d={bandPath} fill="url(#tempBandGrad)" stroke="rgba(255,101,121,0.35)" strokeWidth="0.8" />
      <path d={meanLine} fill="none" stroke="#36d9f5" strokeWidth="2.1" />
      <text x={padL} y={h - 8} fontSize="9" fill="#7c98aa">{records[0].date}</text>
      <text x={(padL + w - padR) / 2} y={h - 8} textAnchor="middle" fontSize="9" fill="#7c98aa">
        {records[Math.floor(records.length / 2)].date}
      </text>
      <text x={w - padR} y={h - 8} textAnchor="end" fontSize="9" fill="#7c98aa">{records[records.length - 1].date}</text>
    </svg>
  );
}

function PrecipWindChart({ records }: { records: ArchiveRecord[] }) {
  if (records.length < 2) return null;
  const w = 680;
  const h = 195;
  const padL = 42;
  const padR = 42;
  const padT = 18;
  const padB = 28;
  const maxP = Math.max(5, ...records.map((r) => r.precipitation ?? 0));
  const maxW = Math.max(20, ...records.map((r) => r.wind_gust_max ?? r.wind_max ?? 0));

  const x = (i: number) => padL + (i / Math.max(1, records.length - 1)) * (w - padL - padR);
  const barW = Math.max(2, ((w - padL - padR) / records.length) * 0.72);
  const yp = (v: number) => padT + (1 - v / maxP) * (h - padT - padB);
  const yw = (v: number) => padT + (1 - v / maxW) * (h - padT - padB);

  const windLine = records
    .map((r, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${yw(r.wind_max ?? 0).toFixed(1)}`)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.5, 1].map((t) => {
        const yy = padT + t * (h - padT - padB);
        return (
          <g key={t}>
            <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="rgba(105,164,195,0.14)" strokeDasharray="3 3" />
            <text x={padL - 7} y={yy + 3} textAnchor="end" fontSize="9" fill="#36d9f5">
              {(maxP * (1 - t)).toFixed(0)}mm
            </text>
            <text x={w - padR + 7} y={yy + 3} textAnchor="start" fontSize="9" fill="#ffb45c">
              {(maxW * (1 - t)).toFixed(0)}km/h
            </text>
          </g>
        );
      })}
      {records.map((r, i) => {
        const val = r.precipitation ?? 0;
        const barH = Math.max(0, h - padB - yp(val));
        return (
          <rect
            key={r.date}
            x={x(i) - barW / 2}
            y={yp(val)}
            width={barW}
            height={barH}
            fill={val > 15 ? "#22d3ee" : val > 5 ? "#0ea5e9" : "rgba(54,217,245,0.5)"}
            rx="1"
          >
            <title>{`${r.date} · Rain: ${val} mm · Wind max: ${r.wind_max ?? "--"} km/h`}</title>
          </rect>
        );
      })}
      <path d={windLine} fill="none" stroke="#ffb45c" strokeWidth="1.9" />
      <text x={padL} y={h - 8} fontSize="9" fill="#7c98aa">{records[0].date}</text>
      <text x={w - padR} y={h - 8} textAnchor="end" fontSize="9" fill="#7c98aa">{records[records.length - 1].date}</text>
    </svg>
  );
}

export default function HistoricalArchive() {
  const [initStart, initEnd] = useMemo(() => getDefaultDates(90), []);
  const [locationLabel, setLocationLabel] = useState("Mumbai, India");
  const [lat, setLat] = useState(19.076);
  const [lon, setLon] = useState(72.8777);
  const [startDate, setStartDate] = useState(initStart);
  const [endDate, setEndDate] = useState(initEnd);
  const [rangeDays, setRangeDays] = useState<number>(90);

  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [summary, setSummary] = useState<ArchiveSummary | null>(null);
  const [sourceLabel, setSourceLabel] = useState("CONNECTING");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [matrixMetric, setMatrixMetric] = useState<MatrixMetric>("temp_mean");
  const [filterText, setFilterText] = useState("");

  // Optional stored DB records
  const [dbRecords, setDbRecords] = useState<DbRecord[]>([]);
  const [dbStatus, setDbStatus] = useState<"UNKNOWN" | "CONNECTED" | "OFFLINE">("UNKNOWN");

  // Search
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<{ name: string; country?: string; admin1?: string; latitude: number; longitude: number }[]>([]);

  const applyRange = (days: number) => {
    const [s, e] = getDefaultDates(days);
    setRangeDays(days);
    setStartDate(s);
    setEndDate(e);
  };

  const fetchArchive = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      let loaded = false;
      try {
        const res = await fetch(
          `${STORMX_API_BASE}/weather/archive?latitude=${lat}&longitude=${lon}&start_date=${startDate}&end_date=${endDate}&timezone=auto`
        );
        if (res.ok) {
          const j = await res.json();
          if (j?.records?.length) {
            setRecords(j.records);
            setSummary(j.summary);
            setSourceLabel("STORMX API / REANALYSIS");
            loaded = true;
          }
        }
      } catch {
        // Fallback below
      }

      if (!loaded) {
        const url = `${ARCHIVE_FALLBACK}?latitude=${lat}&longitude=${lon}&start_date=${startDate}&end_date=${endDate}&daily=weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,rain_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,shortwave_radiation_sum,relative_humidity_2m_mean,surface_pressure_mean&timezone=auto`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("Archive fetch failed");
        const j = await res.json();
        const d = j.daily || {};
        const times: string[] = d.time || [];
        const rows: ArchiveRecord[] = times.map((dt, i) => ({
          date: dt,
          weather_code: d.weather_code?.[i] ?? null,
          temp_max: d.temperature_2m_max?.[i] ?? null,
          temp_min: d.temperature_2m_min?.[i] ?? null,
          temp_mean: d.temperature_2m_mean?.[i] ?? null,
          precipitation: d.precipitation_sum?.[i] ?? null,
          rain: d.rain_sum?.[i] ?? null,
          wind_max: d.wind_speed_10m_max?.[i] ?? null,
          wind_gust_max: d.wind_gusts_10m_max?.[i] ?? null,
          wind_direction: d.wind_direction_10m_dominant?.[i] ?? null,
          solar_radiation: d.shortwave_radiation_sum?.[i] ?? null,
          humidity_mean: d.relative_humidity_2m_mean?.[i] ?? null,
          pressure_mean: d.surface_pressure_mean?.[i] ?? null,
        }));
        setRecords(rows);
        setSummary(buildSummary(rows));
        setSourceLabel("OPEN-METEO REANALYSIS");
      }
    } catch {
      setError("Could not load historical archive for the selected date range.");
    } finally {
      setLoading(false);
    }

    // Probe PostgreSQL history endpoint separately (non-blocking)
    try {
      const startIso = `${startDate}T00:00:00Z`;
      const endIso = `${endDate}T23:59:59Z`;
      const hRes = await fetch(
        `${STORMX_API_BASE}/weather/history?latitude=${lat}&longitude=${lon}&start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}&limit=100`
      );
      if (hRes.ok) {
        const hj = await hRes.json();
        setDbRecords(hj.data || []);
        setDbStatus("CONNECTED");
      } else {
        setDbStatus("OFFLINE");
        setDbRecords([]);
      }
    } catch {
      setDbStatus("OFFLINE");
      setDbRecords([]);
    }
  }, [lat, lon, startDate, endDate]);

  useEffect(() => {
    void fetchArchive();
  }, [fetchArchive]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      fetch(`${GEOCODE_URL}?name=${encodeURIComponent(q)}&count=5&language=en`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => setSuggestions(j?.results || []))
        .catch(() => setSuggestions([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filteredRecords = useMemo(() => {
    const q = filterText.trim();
    if (!q) return [...records].reverse();
    return [...records].reverse().filter((r) => r.date.includes(q));
  }, [records, filterText]);

  const exportCsv = () => {
    if (!records.length) return;
    const headers = [
      "date", "temp_min", "temp_mean", "temp_max", "precipitation", "rain",
      "wind_max", "wind_gust_max", "humidity_mean", "pressure_mean", "solar_radiation",
    ];
    const body = records.map((r) => headers.map((h) => r[h as keyof ArchiveRecord] ?? "").join(",")).join("\n");
    const blob = new Blob([headers.join(",") + "\n" + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stormx-archive-${locationLabel.replace(/[^a-z0-9]/gi, "_").toLowerCase()}-${startDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ platform: "STORMX", location: locationLabel, lat, lon, startDate, endDate, source: sourceLabel, summary, records }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stormx-archive-${startDate}-${endDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="obs-module">
      <div className="obs-banner">
        <div>
          <div className="obs-banner-eyebrow">STORMX / MODULE 08 · TEMPORAL CLIMATE OBSERVATORY</div>
          <h2 className="obs-banner-title">HISTORICAL ARCHIVE &amp; CLIMATE REANALYSIS</h2>
          <p className="obs-banner-sub">
            Long-term atmospheric reanalysis · Daily heatmap matrix · Extreme event diagnostics · PostgreSQL observation vault sync
          </p>
        </div>
        <div className="obs-badges">
          <span className={`obs-badge ${error ? "sim" : "live"}`}>
            <span className="obs-dot" />
            {loading ? "LOADING ARCHIVE" : sourceLabel}
          </span>
          <span className={`obs-badge ${dbStatus === "CONNECTED" ? "live" : "sim"}`}>
            DB VAULT: {dbStatus === "CONNECTED" ? `${dbRecords.length} ROWS` : "STANDBY"}
          </span>
        </div>
      </div>

      {/* Query Bar */}
      <div className="obs-panel">
        <div className="obs-panel-body" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
          <div className="obs-toolbar">
            <select
              className="obs-select"
              value={PRESETS.some((p) => p.label === locationLabel) ? locationLabel : "custom"}
              onChange={(e) => {
                const found = PRESETS.find((p) => p.label === e.target.value);
                if (found) {
                  setLocationLabel(found.label);
                  setLat(found.lat);
                  setLon(found.lon);
                }
              }}
            >
              {PRESETS.map((p) => (
                <option key={p.label} value={p.label}>{p.label}</option>
              ))}
              {!PRESETS.some((p) => p.label === locationLabel) && (
                <option value="custom">{locationLabel}</option>
              )}
            </select>

            <div className="obs-search-wrap">
              <input
                className="obs-input"
                style={{ width: 175 }}
                placeholder="Search any city..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {suggestions.length > 0 && (
                <div className="obs-search-list">
                  {suggestions.map((s, i) => (
                    <button
                      key={`${s.name}-${i}`}
                      type="button"
                      className="obs-search-item"
                      onClick={() => {
                        setLocationLabel([s.name, s.country].filter(Boolean).join(", "));
                        setLat(Number(s.latitude.toFixed(4)));
                        setLon(Number(s.longitude.toFixed(4)));
                        setQuery("");
                        setSuggestions([]);
                      }}
                    >
                      <strong style={{ color: "#36d9f5" }}>{s.name}</strong>
                      <span style={{ color: "#7d99ab", marginLeft: 6 }}>{[s.admin1, s.country].filter(Boolean).join(", ")}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="obs-chip-group">
              {[7, 30, 90, 180, 365].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`obs-chip ${rangeDays === d ? "active" : ""}`}
                  onClick={() => applyRange(d)}
                >
                  {d === 365 ? "1Y" : `${d}D`}
                </button>
              ))}
            </div>
          </div>

          <div className="obs-toolbar">
            <input type="date" className="obs-input" value={startDate} onChange={(e) => { setStartDate(e.target.value); setRangeDays(0); }} />
            <span style={{ fontSize: 10, color: "#7d99ab" }}>→</span>
            <input type="date" className="obs-input" value={endDate} onChange={(e) => { setEndDate(e.target.value); setRangeDays(0); }} />
            <button type="button" className="obs-btn primary" onClick={exportCsv} disabled={!records.length}>CSV</button>
            <button type="button" className="obs-btn primary" onClick={exportJson} disabled={!records.length}>JSON</button>
          </div>
        </div>
      </div>

      {error && <div className="obs-note warn">{error}</div>}

      {/* KPI Strip */}
      <div className="obs-kpi-grid">
        <div className="obs-kpi">
          <div className="obs-kpi-label">MEAN TEMPERATURE</div>
          <div className="obs-kpi-val">
            {summary?.mean_temperature_c ?? "--"}<small>°C</small>
          </div>
          <div className="obs-kpi-foot">
            {summary?.min_temperature_c ?? "--"}° to {summary?.max_temperature_c ?? "--"}° range
          </div>
        </div>
        <div className="obs-kpi green">
          <div className="obs-kpi-label">TOTAL PRECIPITATION</div>
          <div className="obs-kpi-val">
            {summary?.total_precipitation_mm ?? "--"}<small>mm</small>
          </div>
          <div className="obs-kpi-foot">{summary?.rainy_days ?? 0} rainy days (&ge;1 mm)</div>
        </div>
        <div className="obs-kpi amber">
          <div className="obs-kpi-label">PEAK WIND GUST</div>
          <div className="obs-kpi-val">
            {summary?.peak_gust_kmh ?? "--"}<small>km/h</small>
          </div>
          <div className="obs-kpi-foot">Mean max wind: {summary?.mean_wind_max_kmh ?? "--"} km/h</div>
        </div>
        <div className="obs-kpi violet">
          <div className="obs-kpi-label">MEAN PRESSURE</div>
          <div className="obs-kpi-val">
            {summary?.mean_pressure_hpa ?? "--"}<small>hPa</small>
          </div>
          <div className="obs-kpi-foot">Mean humidity: {summary?.mean_humidity_percent ?? "--"}%</div>
        </div>
        <div className="obs-kpi coral">
          <div className="obs-kpi-label">SOLAR RADIATION</div>
          <div className="obs-kpi-val">
            {summary?.mean_solar_radiation_mj ?? "--"}<small>MJ/m²</small>
          </div>
          <div className="obs-kpi-foot">{records.length} archived daily samples</div>
        </div>
      </div>

      {/* Charts */}
      <div className="obs-split-even">
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">01 / THERMAL ENVELOPE</div>
              <h3 className="obs-panel-title">DAILY TEMPERATURE MIN / MEAN / MAX</h3>
            </div>
            <span className="obs-badge cyan">{locationLabel.toUpperCase()}</span>
          </div>
          <div className="obs-panel-body">
            <TempBandChart records={records} />
          </div>
        </section>

        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">02 / HYDRO-WIND SERIES</div>
              <h3 className="obs-panel-title">PRECIPITATION (BARS) &amp; WIND MAX (LINE)</h3>
            </div>
            <span className="obs-badge">{startDate} → {endDate}</span>
          </div>
          <div className="obs-panel-body">
            <PrecipWindChart records={records} />
          </div>
        </section>
      </div>

      {/* Climate Heatmap Matrix + Extreme Events */}
      <div className="obs-split">
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">03 / TEMPORAL HEATMAP MATRIX</div>
              <h3 className="obs-panel-title">DAILY INTENSITY CALENDAR</h3>
            </div>
            <div className="obs-chip-group">
              {([
                ["temp_mean", "TEMP"],
                ["precipitation", "RAIN"],
                ["wind_max", "WIND"],
                ["humidity_mean", "HUMID"],
                ["solar_radiation", "SOLAR"],
              ] as [MatrixMetric, string][]).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`obs-chip ${matrixMetric === k ? "active" : ""}`}
                  style={{ padding: "4px 8px", fontSize: 9 }}
                  onClick={() => setMatrixMetric(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <div className="obs-panel-body">
            <div className="obs-cal-grid">
              {records.map((r) => (
                <div
                  key={r.date}
                  className="obs-cal-cell"
                  style={{ background: heatColorForMetric(matrixMetric, r[matrixMetric]) }}
                  title={`${r.date} · ${matrixMetric}: ${r[matrixMetric] ?? "N/A"}`}
                />
              ))}
            </div>
            <div style={{ fontSize: 10, color: "#7f9aae", marginTop: 10 }}>
              Hover any cell to inspect exact daily reanalysis value ({records.length} consecutive days).
            </div>
          </div>
        </section>

        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">04 / PERIOD EXTREMES</div>
              <h3 className="obs-panel-title">RECORD ANOMALIES</h3>
            </div>
          </div>
          <div className="obs-panel-body">
            <div className="obs-kv-row">
              <span>Warmest Day</span>
              <strong style={{ color: "#ff6579" }}>
                {summary?.warmest_day ? `${summary.warmest_day.value}°C (${summary.warmest_day.date})` : "--"}
              </strong>
            </div>
            <div className="obs-kv-row">
              <span>Coldest Day</span>
              <strong style={{ color: "#36d9f5" }}>
                {summary?.coldest_day ? `${summary.coldest_day.value}°C (${summary.coldest_day.date})` : "--"}
              </strong>
            </div>
            <div className="obs-kv-row">
              <span>Wettest Day</span>
              <strong style={{ color: "#56e6ad" }}>
                {summary?.wettest_day ? `${summary.wettest_day.value} mm (${summary.wettest_day.date})` : "--"}
              </strong>
            </div>
            <div className="obs-kv-row">
              <span>Windiest Day</span>
              <strong style={{ color: "#ffb45c" }}>
                {summary?.windiest_day ? `${summary.windiest_day.value} km/h (${summary.windiest_day.date})` : "--"}
              </strong>
            </div>
            <div className="obs-note" style={{ marginTop: 10 }}>
              Archive combines Open-Meteo ERA5 reanalysis with your STORMX PostgreSQL observation vault when DB credentials are active.
            </div>
          </div>
        </section>
      </div>

      {/* Data Table */}
      <section className="obs-panel">
        <div className="obs-panel-head">
          <div>
            <div className="obs-panel-eyebrow">05 / ARCHIVED LEDGER</div>
            <h3 className="obs-panel-title">DAILY OBSERVATION TABLE</h3>
          </div>
          <input
            className="obs-input"
            style={{ width: 170 }}
            placeholder="Filter date (YYYY-MM)..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
        </div>
        <div className="obs-table-wrap">
          <table className="obs-table">
            <thead>
              <tr>
                <th>DATE</th>
                <th>T-MIN</th>
                <th>T-MEAN</th>
                <th>T-MAX</th>
                <th>RAIN</th>
                <th>WIND MAX</th>
                <th>GUST MAX</th>
                <th>HUMIDITY</th>
                <th>PRESSURE</th>
                <th>SOLAR</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.slice(0, 120).map((r) => (
                <tr key={r.date}>
                  <td style={{ color: "#36d9f5" }}>{r.date}</td>
                  <td>{r.temp_min ?? "--"}°C</td>
                  <td style={{ fontWeight: 700 }}>{r.temp_mean ?? "--"}°C</td>
                  <td style={{ color: "#ff8c9b" }}>{r.temp_max ?? "--"}°C</td>
                  <td style={{ color: (r.precipitation ?? 0) > 1 ? "#56e6ad" : undefined }}>{r.precipitation ?? 0} mm</td>
                  <td>{r.wind_max ?? "--"} km/h</td>
                  <td style={{ color: "#ffb45c" }}>{r.wind_gust_max ?? "--"} km/h</td>
                  <td>{r.humidity_mean ?? "--"}%</td>
                  <td>{r.pressure_mean ?? "--"} hPa</td>
                  <td>{r.solar_radiation ?? "--"} MJ</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
