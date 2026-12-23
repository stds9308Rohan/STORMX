"use client";

import { useEffect, useRef, useState } from "react";
import "./stormx-assistant.css";

const STORMX_API_BASE = (
  process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1"
).replace(/\/$/, "");

type HourlyPt = {
  time: string;
  temp: number | null;
  humidity: number | null;
  rain_prob: number | null;
  precip: number | null;
  wind: number | null;
  cloud: number | null;
  uv: number | null;
};

type DailyPt = {
  date: string;
  day: string;
  temp_min: number | null;
  temp_max: number | null;
  rain_sum: number | null;
  rain_prob: number | null;
  wind_max: number | null;
  gust_max: number | null;
  uv_max: number | null;
  sunrise: string;
  sunset: string;
  condition: string;
  kind: string;
};

type LocationWeather = {
  name: string;
  display_name: string;
  region?: string | null;
  country?: string | null;
  latitude: number;
  longitude: number;
  elevation_m?: number | null;
  timezone?: string;
  local_time?: string;
  condition: string;
  condition_kind: string;
  is_day: boolean;
  current: {
    temperature_c: number | null;
    temperature_f: number | null;
    feels_like_c: number | null;
    humidity_percent: number | null;
    dew_point_c: number | null;
    pressure_msl_hpa: number | null;
    surface_pressure_hpa: number | null;
    cloud_cover_percent: number | null;
    precipitation_mm: number | null;
    rain_mm: number | null;
    snowfall_cm: number | null;
    wind_speed_kmh: number | null;
    wind_gusts_kmh: number | null;
    wind_direction_deg: number | null;
    wind_compass: string;
    uv_index: number | null;
    visibility_km: number | null;
  };
  air_quality: {
    us_aqi: number | null;
    eu_aqi: number | null;
    category: string;
    tone: string;
    pm25: number | null;
    pm10: number | null;
    ozone: number | null;
    no2: number | null;
    so2: number | null;
    co: number | null;
  };
  hourly_24h: HourlyPt[];
  daily_7d: DailyPt[];
};

type ProjectCard = {
  title: string;
  category: string;
  details: Record<string, string>;
};

type AssistantResponse = {
  intent: string;
  reply: string;
  highlights: string[];
  project_card?: ProjectCard | null;
  locations: LocationWeather[];
  comparison?: {
    temp_diff_c: number;
    wind_diff_kmh: number;
    humidity_diff_pct: number;
    aqi_diff: number | null;
  } | null;
  suggestions: string[];
  generated_at: string;
  data_source: string;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  data?: AssistantResponse;
};

type ChartTab = "temp" | "rain" | "week" | "aqi" | "atmo";

function condIcon(kind: string, isDay = true): string {
  if (kind === "clear") return isDay ? "☀️" : "🌙";
  if (kind === "cloudy") return "⛅";
  if (kind === "fog") return "🌫️";
  if (kind === "rain") return "🌧️";
  if (kind === "snow") return "❄️";
  if (kind === "storm") return "⛈️";
  return "🌤️";
}

function aqiColor(aqi: number | null): string {
  if (aqi === null) return "#7ea0b4";
  if (aqi <= 50) return "#56e6ad";
  if (aqi <= 100) return "#facc15";
  if (aqi <= 150) return "#fb923c";
  if (aqi <= 200) return "#ff6579";
  return "#c084fc";
}

function HourlyTempSvg({ hourly }: { hourly: HourlyPt[] }) {
  const valid = hourly.filter((h) => h.temp !== null);
  if (valid.length < 2) return <div style={{ fontSize: 10, color: "#7ea0b4" }}>No hourly data.</div>;

  const w = 400;
  const h = 132;
  const padL = 32;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const temps = valid.map((d) => d.temp as number);
  const minT = Math.min(...temps) - 1.5;
  const maxT = Math.max(...temps) + 1.5;

  const x = (i: number) => padL + (i / (valid.length - 1)) * (w - padL - padR);
  const y = (v: number) => padT + (1 - (v - minT) / Math.max(1, maxT - minT)) * (h - padT - padB);

  const line = valid.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.temp as number).toFixed(1)}`).join(" ");
  const area = `${line} L${x(valid.length - 1).toFixed(1)},${h - padB} L${x(0).toFixed(1)},${h - padB} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="sxTempGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#36d9f5" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#36d9f5" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((t) => {
        const yy = padT + t * (h - padT - padB);
        return (
          <g key={t}>
            <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="rgba(105,164,195,0.14)" strokeDasharray="3 3" />
            <text x={padL - 5} y={yy + 3} textAnchor="end" fontSize="8.5" fill="#7ea0b4">
              {(maxT - t * (maxT - minT)).toFixed(0)}°
            </text>
          </g>
        );
      })}
      <path d={area} fill="url(#sxTempGrad)" />
      <path d={line} fill="none" stroke="#36d9f5" strokeWidth="2.2" />
      {valid.map((d, i) =>
        i % 4 === 0 || i === valid.length - 1 ? (
          <g key={`${d.time}-${i}`}>
            <circle cx={x(i)} cy={y(d.temp as number)} r="2.7" fill="#56e6ad" />
            <text x={x(i)} y={y(d.temp as number) - 6} textAnchor="middle" fontSize="8" fill="#eef9ff">
              {(d.temp as number).toFixed(0)}°
            </text>
            <text x={x(i)} y={h - 6} textAnchor="middle" fontSize="8" fill="#7ea0b4">
              {d.time}
            </text>
          </g>
        ) : null
      )}
    </svg>
  );
}

function RainWindSvg({ hourly }: { hourly: HourlyPt[] }) {
  if (hourly.length < 2) return null;
  const w = 400;
  const h = 132;
  const padL = 32;
  const padR = 34;
  const padT = 16;
  const padB = 22;
  const maxW = Math.max(20, ...hourly.map((d) => d.wind ?? 0));

  const x = (i: number) => padL + (i / (hourly.length - 1)) * (w - padL - padR);
  const barW = Math.max(4, ((w - padL - padR) / hourly.length) * 0.62);
  const yp = (p: number) => padT + (1 - Math.min(100, p) / 100) * (h - padT - padB);
  const yw = (v: number) => padT + (1 - v / maxW) * (h - padT - padB);
  const windLine = hourly.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${yw(d.wind ?? 0).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.5, 1].map((t) => {
        const yy = padT + t * (h - padT - padB);
        return (
          <g key={t}>
            <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="rgba(105,164,195,0.12)" strokeDasharray="3 3" />
            <text x={padL - 5} y={yy + 3} textAnchor="end" fontSize="8" fill="#36d9f5">{Math.round((1 - t) * 100)}%</text>
            <text x={w - padR + 5} y={yy + 3} textAnchor="start" fontSize="8" fill="#ffb45c">{Math.round((1 - t) * maxW)}k</text>
          </g>
        );
      })}
      {hourly.map((d, i) => {
        const rp = d.rain_prob ?? 0;
        const bh = Math.max(0, h - padB - yp(rp));
        return (
          <rect key={`${d.time}-${i}`} x={x(i) - barW / 2} y={yp(rp)} width={barW} height={bh} rx="1.2" fill="rgba(54,217,245,0.48)">
            <title>{`${d.time}: Rain ${rp}% · Wind ${d.wind ?? 0} km/h`}</title>
          </rect>
        );
      })}
      <path d={windLine} fill="none" stroke="#ffb45c" strokeWidth="2" />
      {hourly.map((d, i) =>
        i % 5 === 0 ? (
          <text key={`lbl-${i}`} x={x(i)} y={h - 6} textAnchor="middle" fontSize="8" fill="#7ea0b4">{d.time}</text>
        ) : null
      )}
    </svg>
  );
}

function AqiGaugeView({ aq }: { aq: LocationWeather["air_quality"] }) {
  const val = aq.us_aqi ?? 0;
  const pct = Math.min(1, val / 300);
  const strokeCol = aqiColor(aq.us_aqi);
  const r = 42;
  const circ = Math.PI * r;
  const dash = circ * pct;

  const items: [string, number | null, number, string][] = [
    ["PM2.5", aq.pm25, 100, "µg/m³"],
    ["PM10", aq.pm10, 180, "µg/m³"],
    ["Ozone (O₃)", aq.ozone, 180, "µg/m³"],
    ["NO₂", aq.no2, 120, "µg/m³"],
    ["SO₂", aq.so2, 80, "µg/m³"],
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 10, alignItems: "center" }}>
      <svg viewBox="0 0 110 74" style={{ width: "100%" }}>
        <path d="M 13 60 A 42 42 0 0 1 97 60" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" strokeLinecap="round" />
        <path d="M 13 60 A 42 42 0 0 1 97 60" fill="none" stroke={strokeCol} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${dash} ${circ}`} />
        <text x="55" y="49" textAnchor="middle" fontSize="17" fontWeight="800" fill={strokeCol} fontFamily="Orbitron, sans-serif">
          {aq.us_aqi ?? "--"}
        </text>
        <text x="55" y="62" textAnchor="middle" fontSize="7.5" fill="#cfe6f3" letterSpacing="0.8">
          {aq.category.toUpperCase()}
        </text>
      </svg>
      <div>
        {items.map(([label, v, maxV, unit]) => (
          <div className="sx-bar-row" key={label}>
            <div className="sx-bar-head">
              <span>{label}</span>
              <strong>{v !== null && v !== undefined ? `${v} ${unit}` : "N/A"}</strong>
            </div>
            <div className="sx-bar-track">
              <div
                className="sx-bar-fill"
                style={{
                  width: `${Math.min(100, v !== null && v !== undefined ? (v / maxV) * 100 : 0)}%`,
                  background: strokeCol,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LocationCard({ loc }: { loc: LocationWeather }) {
  const [tab, setTab] = useState<ChartTab>("temp");
  const c = loc.current;
  const aq = loc.air_quality;

  const weekMin = Math.min(...loc.daily_7d.map((d) => d.temp_min ?? 0));
  const weekMax = Math.max(weekMin + 1, ...loc.daily_7d.map((d) => d.temp_max ?? 1));

  return (
    <div className="sx-wx-card">
      <div className="sx-wx-card-top">
        <div>
          <div className="sx-wx-city">{loc.display_name}</div>
          <div className="sx-wx-meta">
            {loc.latitude.toFixed(2)}°, {loc.longitude.toFixed(2)}° · Elev {Math.round(loc.elevation_m ?? 0)}m · {loc.local_time?.slice(11, 16) || "--:--"}
          </div>
        </div>
        <div className="sx-wx-hero-temp">
          <span style={{ fontSize: 22 }}>{condIcon(loc.condition_kind, loc.is_day)}</span>
          <div>
            <div className="sx-wx-temp-num">{c.temperature_c ?? "--"}°C</div>
            <div className="sx-wx-cond">{loc.condition}</div>
          </div>
        </div>
      </div>

      <div className="sx-wx-kpi-grid">
        <div className="sx-wx-kpi">
          <div className="sx-wx-kpi-lbl">FEELS LIKE</div>
          <div className="sx-wx-kpi-val">{c.feels_like_c ?? "--"}°C</div>
          <div className="sx-wx-kpi-sub">{c.temperature_f ?? "--"}°F</div>
        </div>
        <div className="sx-wx-kpi">
          <div className="sx-wx-kpi-lbl">HUMIDITY</div>
          <div className="sx-wx-kpi-val">{c.humidity_percent ?? "--"}%</div>
          <div className="sx-wx-kpi-sub">Dew {c.dew_point_c ?? "--"}°C</div>
        </div>
        <div className="sx-wx-kpi">
          <div className="sx-wx-kpi-lbl">WIND</div>
          <div className="sx-wx-kpi-val">{c.wind_speed_kmh ?? "--"} km/h</div>
          <div className="sx-wx-kpi-sub">{c.wind_compass} · Gust {c.wind_gusts_kmh ?? "--"}</div>
        </div>
        <div className="sx-wx-kpi">
          <div className="sx-wx-kpi-lbl">PRESSURE</div>
          <div className="sx-wx-kpi-val">{c.pressure_msl_hpa ?? "--"}</div>
          <div className="sx-wx-kpi-sub">hPa MSL</div>
        </div>
        <div className="sx-wx-kpi">
          <div className="sx-wx-kpi-lbl">RAIN / CLOUD</div>
          <div className="sx-wx-kpi-val">{c.precipitation_mm ?? 0} mm</div>
          <div className="sx-wx-kpi-sub">Cloud {c.cloud_cover_percent ?? "--"}%</div>
        </div>
        <div className="sx-wx-kpi">
          <div className="sx-wx-kpi-lbl">US AQI</div>
          <div className="sx-wx-kpi-val" style={{ color: aqiColor(aq.us_aqi) }}>
            {aq.us_aqi ?? "N/A"}
          </div>
          <div className="sx-wx-kpi-sub">{aq.category}</div>
        </div>
      </div>

      <div className="sx-wx-tabs">
        {([
          ["temp", "24H Temp"],
          ["rain", "Rain & Wind"],
          ["week", "7D Forecast"],
          ["aqi", "Air Quality"],
          ["atmo", "Atmosphere"],
        ] as [ChartTab, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`sx-wx-tab ${tab === k ? "active" : ""}`}
            onClick={() => setTab(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="sx-wx-chart-area">
        {tab === "temp" && <HourlyTempSvg hourly={loc.hourly_24h} />}
        {tab === "rain" && <RainWindSvg hourly={loc.hourly_24h} />}
        {tab === "week" && (
          <div>
            {loc.daily_7d.map((d) => {
              const leftPct = (((d.temp_min ?? weekMin) - weekMin) / (weekMax - weekMin)) * 100;
              const widthPct = Math.max(6, (((d.temp_max ?? weekMax) - (d.temp_min ?? weekMin)) / (weekMax - weekMin)) * 100);
              return (
                <div className="sx-7d-row" key={d.date}>
                  <span style={{ color: "#36d9f5", fontWeight: 700 }}>{d.day}</span>
                  <span>{condIcon(d.kind)}</span>
                  <span style={{ color: "#90c8e6" }}>{d.temp_min?.toFixed(0) ?? "--"}°</span>
                  <div className="sx-7d-track">
                    <div className="sx-7d-fill" style={{ left: `${leftPct}%`, width: `${widthPct}%` }} />
                  </div>
                  <span style={{ color: "#ffb45c", fontWeight: 700 }}>{d.temp_max?.toFixed(0) ?? "--"}°</span>
                  <span style={{ color: "#56e6ad", textAlign: "right" }}>💧{d.rain_prob ?? 0}%</span>
                </div>
              );
            })}
          </div>
        )}
        {tab === "aqi" && <AqiGaugeView aq={aq} />}
        {tab === "atmo" && (
          <div>
            {[
              ["Humidity", c.humidity_percent ?? 0, 100, `${c.humidity_percent ?? "--"}%`],
              ["Cloud Cover", c.cloud_cover_percent ?? 0, 100, `${c.cloud_cover_percent ?? "--"}%`],
              ["UV Index", c.uv_index ?? 0, 12, `${c.uv_index ?? "--"} / 12`],
              ["Wind Speed", c.wind_speed_kmh ?? 0, 80, `${c.wind_speed_kmh ?? "--"} km/h`],
              ["Visibility", c.visibility_km ?? 0, 24, `${c.visibility_km ?? "--"} km`],
              ["Pressure (MSL)", ((c.pressure_msl_hpa ?? 1013) - 960), 80, `${c.pressure_msl_hpa ?? "--"} hPa`],
            ].map(([lbl, val, max, txt]) => (
              <div className="sx-bar-row" key={lbl as string}>
                <div className="sx-bar-head">
                  <span>{lbl}</span>
                  <strong>{txt}</strong>
                </div>
                <div className="sx-bar-track">
                  <div
                    className="sx-bar-fill"
                    style={{ width: `${Math.max(4, Math.min(100, ((val as number) / (max as number)) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Lightweight direct browser fallback when FastAPI backend is offline
async function clientFallbackQuery(message: string): Promise<AssistantResponse> {
  const cleaned = message
    .replace(/(what(?:'s| is)(?: the)?|weather|condition|conditions|temperature|temp|forecast|air quality|aqi|at|in|for|of|right now|today|now|please|tell me|show me|give me)/gi, " ")
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2) {
    return {
      intent: "help",
      reply: "Ask me about live weather anywhere on Earth — for example: 'What is weather condition at New York?' or 'Mumbai'.",
      highlights: [],
      locations: [],
      suggestions: ["Weather at New York", "Weather at Mumbai", "Weather at Tokyo", "Weather at London"],
      generated_at: new Date().toISOString(),
      data_source: "Open-Meteo Direct",
    };
  }

  const gRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleaned)}&count=1&language=en`);
  const gJson = gRes.ok ? await gRes.json() : null;
  const top = gJson?.results?.[0];
  if (!top) {
    return {
      intent: "not_found",
      reply: `Could not find '${cleaned}' in the global index. Try another city name.`,
      highlights: [],
      locations: [],
      suggestions: ["Weather at New York", "Weather at Mumbai", "Weather at Paris"],
      generated_at: new Date().toISOString(),
      data_source: "Open-Meteo Geocoding",
    };
  }

  const [wRes, aqRes] = await Promise.all([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${top.latitude}&longitude=${top.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,cloud_cover,wind_speed_10m,uv_index,visibility&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,sunrise,sunset&forecast_days=7&timezone=auto`
    ),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${top.latitude}&longitude=${top.longitude}&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide&timezone=auto`).catch(() => null),
  ]);
  const w = await wRes.json();
  const aq = aqRes && aqRes.ok ? (await aqRes.json()).current || {} : {};
  const cur = w.current || {};
  const t = cur.temperature_2m;
  const rh = cur.relative_humidity_2m;
  const aqi = aq.us_aqi ?? null;
  const hourly: HourlyPt[] = (w.hourly?.time || []).slice(0, 24).map((tm: string, i: number) => ({
    time: tm.slice(11, 16),
    temp: w.hourly.temperature_2m?.[i] ?? null,
    humidity: w.hourly.relative_humidity_2m?.[i] ?? null,
    rain_prob: w.hourly.precipitation_probability?.[i] ?? null,
    precip: w.hourly.precipitation?.[i] ?? null,
    wind: w.hourly.wind_speed_10m?.[i] ?? null,
    cloud: w.hourly.cloud_cover?.[i] ?? null,
    uv: w.hourly.uv_index?.[i] ?? null,
  }));
  const daily: DailyPt[] = (w.daily?.time || []).slice(0, 7).map((dt: string, i: number) => ({
    date: dt,
    day: new Date(`${dt}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short" }),
    temp_min: w.daily.temperature_2m_min?.[i] ?? null,
    temp_max: w.daily.temperature_2m_max?.[i] ?? null,
    rain_sum: w.daily.precipitation_sum?.[i] ?? null,
    rain_prob: w.daily.precipitation_probability_max?.[i] ?? null,
    wind_max: w.daily.wind_speed_10m_max?.[i] ?? null,
    gust_max: w.daily.wind_gusts_10m_max?.[i] ?? null,
    uv_max: w.daily.uv_index_max?.[i] ?? null,
    sunrise: (w.daily.sunrise?.[i] || "").slice(-5),
    sunset: (w.daily.sunset?.[i] || "").slice(-5),
    condition: "Forecast",
    kind: "cloudy",
  }));

  const loc: LocationWeather = {
    name: top.name,
    display_name: [top.name, top.country].filter(Boolean).join(", "),
    latitude: top.latitude,
    longitude: top.longitude,
    elevation_m: w.elevation ?? 0,
    timezone: w.timezone,
    local_time: cur.time,
    condition: "Live Observation",
    condition_kind: "cloudy",
    is_day: cur.is_day === 1,
    current: {
      temperature_c: t ?? null,
      temperature_f: t !== undefined ? Number(((t * 9) / 5 + 32).toFixed(1)) : null,
      feels_like_c: cur.apparent_temperature ?? null,
      humidity_percent: rh ?? null,
      dew_point_c: null,
      pressure_msl_hpa: cur.pressure_msl ?? null,
      surface_pressure_hpa: cur.surface_pressure ?? null,
      cloud_cover_percent: cur.cloud_cover ?? null,
      precipitation_mm: cur.precipitation ?? 0,
      rain_mm: cur.rain ?? 0,
      snowfall_cm: 0,
      wind_speed_kmh: cur.wind_speed_10m ?? null,
      wind_gusts_kmh: cur.wind_gusts_10m ?? null,
      wind_direction_deg: cur.wind_direction_10m ?? null,
      wind_compass: `${cur.wind_direction_10m ?? "--"}°`,
      uv_index: hourly[0]?.uv ?? null,
      visibility_km: null,
    },
    air_quality: {
      us_aqi: aqi,
      eu_aqi: aq.european_aqi ?? null,
      category: aqi === null ? "Unavailable" : aqi <= 50 ? "Good" : aqi <= 100 ? "Moderate" : "Elevated",
      tone: "green",
      pm25: aq.pm2_5 ?? null,
      pm10: aq.pm10 ?? null,
      ozone: aq.ozone ?? null,
      no2: aq.nitrogen_dioxide ?? null,
      so2: aq.sulphur_dioxide ?? null,
      co: aq.carbon_monoxide ?? null,
    },
    hourly_24h: hourly,
    daily_7d: daily,
  };

  return {
    intent: "single",
    reply: `Currently in ${loc.display_name}, it is ${t}°C (feels like ${cur.apparent_temperature}°C) with ${rh}% humidity, wind at ${cur.wind_speed_10m} km/h, and pressure ${cur.pressure_msl} hPa.`,
    highlights: aqi !== null ? [`Air Quality: US AQI ${aqi} (${loc.air_quality.category})`] : [],
    locations: [loc],
    suggestions: [`Weather at Mumbai`, `Weather at New York`, `Weather at London`],
    generated_at: new Date().toISOString(),
    data_source: "Open-Meteo Direct Fallback",
  };
}

const INITIAL_MSG: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "STORMX AI Agent online. Ask me about live weather anywhere on Earth OR anything about this project — tabs, frontend components, backend APIs, heatmaps, database, and how everything works.",
  data: {
    intent: "help",
    reply: "Ask me about live weather anywhere on Earth OR anything about this project.",
    highlights: [],
    locations: [],
    suggestions: [
      "What is weather condition at New York?",
      "What is Simulation Lab tab?",
      "What components are used in frontend?",
      "List all tabs in STORMX",
      "Compare Mumbai vs New York",
      "What heatmaps are available?",
    ],
    generated_at: new Date().toISOString(),
    data_source: "STORMX AI Ready",
  },
};

export default function StormxAssistant() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MSG]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  const sendQuery = async (raw?: string) => {
    const query = (raw ?? input).trim();
    if (!query || loading) return;
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: query },
    ]);
    setLoading(true);

    try {
      let data: AssistantResponse | null = null;
      try {
        const res = await fetch(`${STORMX_API_BASE}/assistant/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: query }),
        });
        if (res.ok) data = await res.json();
      } catch {
        data = null;
      }

      if (!data) {
        data = await clientFallbackQuery(query);
      }

      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: data!.reply, data: data! },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: "Unable to reach live weather telemetry right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="sx-ai-launcher"
        onClick={() => setOpen(true)}
        aria-label="Open STORMX AI Weather Agent"
      >
        <img src="/stormx-logo.png" alt="STORMX AI" className="sx-ai-launcher-logo" />
        <div className="sx-ai-launcher-text">
          <span className="sx-ai-launcher-title">STORMX AI</span>
          <span className="sx-ai-launcher-sub">
            <span className="sx-ai-pulse" />
            WEATHER AGENT
          </span>
        </div>
      </button>
    );
  }

  return (
    <aside className={`sx-ai-panel ${expanded ? "expanded" : ""}`} aria-label="STORMX AI Weather Agent">
      <div className="sx-ai-head">
        <div className="sx-ai-head-left">
          <img src="/stormx-logo.png" alt="STORMX" className="sx-ai-avatar" />
          <div>
            <div className="sx-ai-title">STORMX WEATHER AI</div>
            <div className="sx-ai-subtitle">
              <span className="sx-ai-pulse" />
              GLOBAL LIVE TELEMETRY AGENT
            </div>
          </div>
        </div>
        <div className="sx-ai-head-actions">
          <button
            type="button"
            className="sx-ai-icon-btn"
            title="Clear chat"
            onClick={() => setMessages([INITIAL_MSG])}
          >
            ↺
          </button>
          <button
            type="button"
            className="sx-ai-icon-btn"
            title={expanded ? "Compact view" : "Expand view"}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? "⤡" : "⤢"}
          </button>
          <button
            type="button"
            className="sx-ai-icon-btn"
            title="Close"
            onClick={() => setOpen(false)}
          >
            ✕
          </button>
        </div>
      </div>

      <div className="sx-ai-messages">
        {messages.map((m) => (
          <div className={`sx-ai-msg ${m.role}`} key={m.id}>
            {m.role === "user" ? (
              <div className="sx-ai-bubble-user">{m.text}</div>
            ) : (
              <div className="sx-ai-bubble-bot">
                {m.data?.project_card && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      paddingBottom: 7,
                      marginBottom: 8,
                      borderBottom: "1px solid rgba(54, 217, 245, 0.22)",
                    }}
                  >
                    <strong style={{ fontFamily: "Orbitron, sans-serif", fontSize: 12, color: "#f3faff", letterSpacing: 0.8 }}>
                      {m.data.project_card.title}
                    </strong>
                    <span
                      style={{
                        fontSize: 8.5,
                        letterSpacing: 1.1,
                        padding: "3px 7px",
                        borderRadius: 3,
                        color: "#36d9f5",
                        border: "1px solid rgba(54,217,245,0.4)",
                        background: "rgba(54,217,245,0.1)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {m.data.project_card.category}
                    </span>
                  </div>
                )}

                <div>{m.text}</div>

                {m.data?.highlights && m.data.highlights.length > 0 && (
                  <ul className="sx-ai-highlights">
                    {m.data.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}

                {m.data?.project_card?.details && (
                  <div
                    style={{
                      marginTop: 9,
                      border: "1px solid rgba(105,164,195,0.22)",
                      borderRadius: 5,
                      background: "rgba(6, 13, 22, 0.72)",
                      padding: "6px 9px",
                    }}
                  >
                    {Object.entries(m.data.project_card.details).map(([k, v]) => (
                      <div
                        key={k}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 10,
                          fontSize: 9.5,
                          padding: "4px 0",
                          borderBottom: "1px dashed rgba(105,164,195,0.12)",
                        }}
                      >
                        <span style={{ color: "#7ea0b4", whiteSpace: "nowrap" }}>{k}</span>
                        <strong style={{ color: "#eef8fd", textAlign: "right", wordBreak: "break-word" }}>{v}</strong>
                      </div>
                    ))}
                  </div>
                )}

                {m.data?.locations && m.data.locations.length > 0 && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        expanded && m.data.locations.length === 2 ? "1fr 1fr" : "1fr",
                      gap: 8,
                    }}
                  >
                    {m.data.locations.map((loc) => (
                      <LocationCard key={`${m.id}-${loc.display_name}`} loc={loc} />
                    ))}
                  </div>
                )}

                {m.data?.comparison && m.data.locations.length === 2 && (
                  <div className="sx-wx-card" style={{ marginTop: 8 }}>
                    <div className="sx-cmp-grid">
                      <div className="sx-cmp-row" style={{ color: "#36d9f5", fontWeight: 700, fontSize: 9 }}>
                        <span>METRIC</span>
                        <span>{m.data.locations[0].name.toUpperCase()}</span>
                        <span>{m.data.locations[1].name.toUpperCase()}</span>
                      </div>
                      <div className="sx-cmp-row">
                        <span>Temperature</span>
                        <strong>{m.data.locations[0].current.temperature_c}°C</strong>
                        <strong>{m.data.locations[1].current.temperature_c}°C</strong>
                      </div>
                      <div className="sx-cmp-row">
                        <span>Humidity</span>
                        <strong>{m.data.locations[0].current.humidity_percent}%</strong>
                        <strong>{m.data.locations[1].current.humidity_percent}%</strong>
                      </div>
                      <div className="sx-cmp-row">
                        <span>Wind Speed</span>
                        <strong>{m.data.locations[0].current.wind_speed_kmh} km/h</strong>
                        <strong>{m.data.locations[1].current.wind_speed_kmh} km/h</strong>
                      </div>
                      <div className="sx-cmp-row">
                        <span>US AQI</span>
                        <strong style={{ color: aqiColor(m.data.locations[0].air_quality.us_aqi) }}>
                          {m.data.locations[0].air_quality.us_aqi ?? "N/A"}
                        </strong>
                        <strong style={{ color: aqiColor(m.data.locations[1].air_quality.us_aqi) }}>
                          {m.data.locations[1].air_quality.us_aqi ?? "N/A"}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                {m.data?.suggestions && m.data.suggestions.length > 0 && (
                  <div className="sx-ai-chips" style={{ marginTop: 9 }}>
                    {m.data.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="sx-ai-chip"
                        onClick={() => void sendQuery(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="sx-ai-thinking">
            <span className="sx-ai-pulse" />
            Analyzing query · Checking STORMX knowledge &amp; live telemetry...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="sx-ai-inputbar"
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuery();
        }}
      >
        <input
          className="sx-ai-input"
          placeholder="Ask about any city weather OR any STORMX tab/component..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
        />
        <button type="submit" className="sx-ai-send" disabled={loading || !input.trim()}>
          ASK AI
        </button>
      </form>
    </aside>
  );
}
