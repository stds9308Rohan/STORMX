"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "./observatory-modules.css";

const STORMX_API_BASE = (
  process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1"
).replace(/\/$/, "");

type SimField = "wind" | "pressure" | "rain" | "surge" | "energy";

type SimParams = {
  name: string;
  latitude: number;
  longitude: number;
  central_pressure_hpa: number;
  ambient_pressure_hpa: number;
  max_wind_kt: number;
  rmw_km: number;
  forward_speed_kmh: number;
  heading_degrees: number;
  sst_c: number;
  wind_shear_kt: number;
  humidity_percent: number;
};

type SimDiagnostics = {
  category: string;
  saffir_simpson: number;
  pressure_deficit_hpa: number;
  holland_b: number;
  estimated_storm_surge_m: number;
  peak_rainfall_mm_hr: number;
  power_dissipation_index: number;
  rapid_intensification_probability: number;
  gale_radius_km: number;
};

type ProfilePt = { radius_km: number; wind_kt: number; pressure_hpa: number };
type TrackPt = {
  hour: number;
  latitude: number;
  longitude: number;
  wind_kt: number;
  pressure_hpa: number;
  cone_radius_km: number;
};

const PRESETS: SimParams[] = [
  {
    name: "Bay of Bengal Super Cyclone",
    latitude: 17.5,
    longitude: 86.2,
    central_pressure_hpa: 924,
    ambient_pressure_hpa: 1011,
    max_wind_kt: 140,
    rmw_km: 28,
    forward_speed_kmh: 17,
    heading_degrees: 325,
    sst_c: 30.8,
    wind_shear_kt: 9,
    humidity_percent: 88,
  },
  {
    name: "Atlantic Cat-5 Hurricane",
    latitude: 23.8,
    longitude: -73.5,
    central_pressure_hpa: 908,
    ambient_pressure_hpa: 1014,
    max_wind_kt: 158,
    rmw_km: 24,
    forward_speed_kmh: 22,
    heading_degrees: 295,
    sst_c: 30.4,
    wind_shear_kt: 8,
    humidity_percent: 84,
  },
  {
    name: "Arabian Sea Deep Cyclone",
    latitude: 18.2,
    longitude: 67.8,
    central_pressure_hpa: 952,
    ambient_pressure_hpa: 1010,
    max_wind_kt: 102,
    rmw_km: 38,
    forward_speed_kmh: 14,
    heading_degrees: 12,
    sst_c: 29.6,
    wind_shear_kt: 14,
    humidity_percent: 78,
  },
  {
    name: "Western Pacific Typhoon",
    latitude: 19.6,
    longitude: 132.4,
    central_pressure_hpa: 896,
    ambient_pressure_hpa: 1012,
    max_wind_kt: 165,
    rmw_km: 30,
    forward_speed_kmh: 20,
    heading_degrees: 285,
    sst_c: 31.2,
    wind_shear_kt: 7,
    humidity_percent: 90,
  },
  {
    name: "High-Shear Weakening Storm",
    latitude: 26.5,
    longitude: -64.0,
    central_pressure_hpa: 982,
    ambient_pressure_hpa: 1013,
    max_wind_kt: 68,
    rmw_km: 52,
    forward_speed_kmh: 26,
    heading_degrees: 35,
    sst_c: 26.4,
    wind_shear_kt: 32,
    humidity_percent: 62,
  },
];

function classifyCyclone(windKt: number): [string, number] {
  if (windKt < 34) return ["Tropical Depression", 0];
  if (windKt < 64) return ["Tropical Storm", 0];
  if (windKt < 83) return ["Category 1 Cyclone", 1];
  if (windKt < 96) return ["Category 2 Cyclone", 2];
  if (windKt < 113) return ["Category 3 Major Cyclone", 3];
  if (windKt < 137) return ["Category 4 Super Cyclone", 4];
  return ["Category 5 Extreme Cyclone", 5];
}

function runLocalPhysics(req: SimParams): {
  diagnostics: SimDiagnostics;
  radial_profile: ProfilePt[];
  forecast_track: TrackPt[];
} {
  const deltaP = Math.max(1, req.ambient_pressure_hpa - req.central_pressure_hpa);
  const vMs = req.max_wind_kt * 0.514444;
  const rho = 1.15;
  const hollandB = Number(
    Math.min(2.5, Math.max(0.8, (rho * Math.E * vMs * vMs) / (deltaP * 100))).toFixed(3)
  );
  const [category, scaleNum] = classifyCyclone(req.max_wind_kt);
  const surge = Number(
    Math.max(
      0.2,
      0.011 * deltaP * 1.1 + 0.00018 * req.max_wind_kt ** 2 * (req.rmw_km / 35) ** 0.25
    ).toFixed(2)
  );
  const rain = Number(
    Math.max(
      5,
      (req.humidity_percent / 100) * (18 + 0.72 * req.max_wind_kt) * Math.max(0.7, (req.sst_c - 22) / 7)
    ).toFixed(1)
  );
  const pdi = Number((vMs ** 3 / 1000).toFixed(1));
  const ri = Number(
    Math.min(
      100,
      Math.max(
        0,
        (req.sst_c - 25.5) * 14 +
          (req.humidity_percent - 55) * 0.9 -
          req.wind_shear_kt * 1.8 +
          (Math.abs(req.latitude) >= 8 && Math.abs(req.latitude) <= 26 ? 12 : 0)
      )
    ).toFixed(1)
  );

  const radii = [0, 5, 10, 15, 20, 25, 32, 40, 50, 65, 80, 100, 130, 160, 200, 250, 300, 350];
  const radial_profile: ProfilePt[] = radii.map((r) => {
    if (r === 0) return { radius_km: 0, wind_kt: 8, pressure_hpa: req.central_pressure_hpa };
    const ratio = (req.rmw_km / r) ** hollandB;
    const eTerm = Math.exp(-ratio);
    const pR = req.central_pressure_hpa + deltaP * eTerm;
    const grad = Math.sqrt(Math.max(0, ratio * hollandB * deltaP * 100 * eTerm / rho));
    const wKt = Math.min(req.max_wind_kt * 1.05, grad / 0.514444);
    return {
      radius_km: r,
      wind_kt: Number(wKt.toFixed(1)),
      pressure_hpa: Number(pR.toFixed(1)),
    };
  });

  const forecast_track: TrackPt[] = [];
  let curLat = req.latitude;
  let curLon = req.longitude;
  let curWind = req.max_wind_kt;
  let heading = req.heading_degrees;
  for (let hour = 0; hour <= 72; hour += 6) {
    if (hour > 0) {
      const stepKm = req.forward_speed_kmh * 6;
      const rad = (heading * Math.PI) / 180;
      curLat += (stepKm * Math.cos(rad)) / 111.32;
      const cosLat = Math.max(0.2, Math.cos((curLat * Math.PI) / 180));
      curLon += (stepKm * Math.sin(rad)) / (111.32 * cosLat);
      heading += curLat >= 0 ? 2.2 : -2.2;
      const factor = (ri - 45) * 0.09;
      curWind = Math.min(195, Math.max(25, curWind + factor - (Math.abs(curLat) > 28 ? 0.3 : 0)));
    }
    const curP = Math.min(
      1010,
      Math.max(865, req.ambient_pressure_hpa - (curWind / Math.max(1, req.max_wind_kt)) ** 1.7 * deltaP)
    );
    forecast_track.push({
      hour,
      latitude: Number(Math.max(-80, Math.min(80, curLat)).toFixed(3)),
      longitude: Number((((curLon + 180) % 360) - 180).toFixed(3)),
      wind_kt: Number(curWind.toFixed(1)),
      pressure_hpa: Number(curP.toFixed(1)),
      cone_radius_km: Number((18 + hour * 2.8).toFixed(1)),
    });
  }

  return {
    diagnostics: {
      category,
      saffir_simpson: scaleNum,
      pressure_deficit_hpa: Number(deltaP.toFixed(1)),
      holland_b: hollandB,
      estimated_storm_surge_m: surge,
      peak_rainfall_mm_hr: rain,
      power_dissipation_index: pdi,
      rapid_intensification_probability: ri,
      gale_radius_km: Number((req.rmw_km * 4.8).toFixed(1)),
    },
    radial_profile,
    forecast_track,
  };
}

function fieldColor(field: SimField, tRaw: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, tRaw));
  const lerp = (a: [number, number, number], b: [number, number, number], f: number): [number, number, number] => [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
  const ramp = (stops: [number, [number, number, number]][]): [number, number, number] => {
    for (let i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i][0] && t <= stops[i + 1][0]) {
        return lerp(stops[i][1], stops[i + 1][1], (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
      }
    }
    return stops[stops.length - 1][1];
  };

  if (field === "wind") {
    return ramp([
      [0, [5, 14, 28]],
      [0.25, [14, 116, 168]],
      [0.5, [54, 217, 245]],
      [0.72, [251, 191, 36]],
      [0.88, [255, 101, 121]],
      [1, [217, 70, 239]],
    ]);
  }
  if (field === "pressure") {
    return ramp([
      [0, [190, 24, 93]],
      [0.28, [126, 34, 206]],
      [0.55, [37, 99, 235]],
      [0.8, [14, 165, 233]],
      [1, [16, 185, 129]],
    ]);
  }
  if (field === "rain") {
    return ramp([
      [0, [4, 11, 20]],
      [0.2, [15, 76, 117]],
      [0.45, [34, 197, 94]],
      [0.7, [250, 204, 21]],
      [0.88, [239, 68, 68]],
      [1, [216, 180, 254]],
    ]);
  }
  if (field === "surge") {
    return ramp([
      [0, [5, 14, 28]],
      [0.3, [14, 165, 233]],
      [0.58, [56, 189, 248]],
      [0.8, [251, 146, 60]],
      [1, [244, 63, 94]],
    ]);
  }
  return ramp([
    [0, [12, 24, 52]],
    [0.3, [16, 185, 129]],
    [0.6, [250, 204, 21]],
    [0.85, [249, 115, 22]],
    [1, [225, 29, 72]],
  ]);
}

function VortexHeatmapCanvas({
  params,
  hollandB,
  field,
  playing,
}: {
  params: SimParams;
  hollandB: number;
  field: SimField;
  playing: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(0);

  useEffect(() => {
    let raf = 0;
    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = 420;
      const H = 280;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      if (playing) phaseRef.current += 0.025 + params.max_wind_kt / 6000;
      const phase = phaseRef.current;
      const hemi = params.latitude >= 0 ? -1 : 1; // CCW in NH, CW in SH

      const img = ctx.createImageData(W, H);
      const cx = W / 2;
      const cy = H / 2;
      const domainKm = 260;
      const kmPerPx = (domainKm * 2) / H;
      const deltaP = Math.max(1, params.ambient_pressure_hpa - params.central_pressure_hpa);
      const shearShift = params.wind_shear_kt * 0.6;

      for (let py = 0; py < H; py++) {
        for (let px = 0; px < W; px++) {
          const dx = (px - cx) * kmPerPx;
          const dy = (py - cy) * kmPerPx;
          const r = Math.sqrt(dx * dx + dy * dy);
          const theta = Math.atan2(dy, dx);

          let norm = 0;
          if (r > 0.5) {
            const ratio = (params.rmw_km / r) ** hollandB;
            const eTerm = Math.exp(-ratio);
            if (field === "wind") {
              const windFrac = Math.sqrt(Math.max(0, ratio * eTerm * Math.E)) * (params.max_wind_kt / 170);
              const asym = 1 + 0.14 * Math.cos(theta - ((params.heading_degrees * Math.PI) / 180));
              norm = Math.min(1, windFrac * asym);
            } else if (field === "pressure") {
              const pNorm = eTerm; // 0 at center (low), 1 far out
              norm = Math.max(0, Math.min(1, pNorm + (params.central_pressure_hpa - 890) / 240 * (1 - pNorm)));
            } else if (field === "rain") {
              const spiral = Math.sin(3 * theta + hemi * r * 0.048 + phase * 3.5);
              const band = Math.max(0, spiral * 0.5 + 0.5);
              const eyewall = Math.exp(-((r - params.rmw_km * 1.15) ** 2) / (2 * 22 ** 2));
              const outerEnv = Math.exp(-r / 150) * (params.humidity_percent / 92);
              const shearBias = 1 + (shearShift / 40) * Math.cos(theta - 0.5);
              norm = Math.min(1, (eyewall * 0.92 + band * outerEnv * 0.72) * shearBias);
            } else if (field === "surge") {
              const wave = Math.exp(-((r - params.rmw_km * 1.3) ** 2) / (2 * 45 ** 2));
              const onshore = Math.max(0.25, Math.cos(theta - ((params.heading_degrees * Math.PI) / 180)) * 0.5 + 0.55);
              norm = Math.min(1, wave * onshore * (deltaP / 78) * 1.15);
            } else {
              const sstTerm = Math.max(0, (params.sst_c - 22) / 11);
              const wakeCooling = Math.exp(-((dx + 60) ** 2 + dy * dy) / (2 * 70 ** 2)) * 0.25;
              norm = Math.max(0, Math.min(1, sstTerm - wakeCooling + 0.08 * Math.sin(r * 0.04 - phase)));
            }
          } else if (field === "energy") {
            norm = Math.max(0, (params.sst_c - 24) / 10);
          }

          const [cr, cg, cb] = fieldColor(field, norm);
          const idx = (py * W + px) * 4;
          img.data[idx] = cr;
          img.data[idx + 1] = cg;
          img.data[idx + 2] = cb;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      // Draw crisp rings (RMW + Gale radius + scale rings)
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.lineWidth = 1;
      [60, 120, 180, 240].forEach((km) => {
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.arc(cx, cy, km / kmPerPx, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Eyewall marker
      ctx.strokeStyle = "#eef9ff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, params.rmw_km / kmPerPx, 0, Math.PI * 2);
      ctx.stroke();

      // Animated wind streamline particles
      ctx.strokeStyle = "rgba(235, 250, 255, 0.55)";
      ctx.lineWidth = 1.15;
      for (let i = 0; i < 42; i++) {
        const ring = 22 + (i % 7) * 28;
        const baseA = (i * 0.85) + phase * (hemi * (1.4 - ring / 290));
        const pxR = ring / kmPerPx;
        ctx.beginPath();
        for (let s = 0; s < 5; s++) {
          const a = baseA + hemi * s * 0.09;
          const rIn = pxR * (1 + s * 0.015);
          const x = cx + Math.cos(a) * rIn;
          const y = cy + Math.sin(a) * rIn;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Eye crosshair & labels
      ctx.fillStyle = "#040911";
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#36d9f5";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(220,234,242,0.85)";
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.fillText(`RMW ${params.rmw_km} km`, cx + params.rmw_km / kmPerPx + 6, cy + 4);
      ctx.fillText(`EYE ${params.central_pressure_hpa} hPa`, 12, 20);
      ctx.fillText(`FIELD: ${field.toUpperCase()}`, 12, H - 12);
      ctx.fillText(`${params.latitude >= 0 ? "NH CCW" : "SH CW"} ROTATION`, W - 115, H - 12);

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [params, hollandB, field, playing]);

  return (
    <div className="obs-sim-canvas-wrap">
      <canvas ref={canvasRef} />
    </div>
  );
}

function RadialProfileSvg({ profile }: { profile: ProfilePt[] }) {
  if (!profile.length) return null;
  const w = 520;
  const h = 180;
  const padL = 42;
  const padR = 44;
  const padT = 16;
  const padB = 26;
  const maxR = 350;
  const maxW = Math.max(80, ...profile.map((p) => p.wind_kt));
  const minP = Math.min(...profile.map((p) => p.pressure_hpa)) - 4;
  const maxP = Math.max(...profile.map((p) => p.pressure_hpa)) + 4;

  const px = (r: number) => padL + (r / maxR) * (w - padL - padR);
  const pyW = (v: number) => padT + (1 - v / maxW) * (h - padT - padB);
  const pyP = (v: number) => padT + (1 - (v - minP) / Math.max(1, maxP - minP)) * (h - padT - padB);

  const wLine = profile.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.radius_km).toFixed(1)},${pyW(p.wind_kt).toFixed(1)}`).join(" ");
  const pLine = profile.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.radius_km).toFixed(1)},${pyP(p.pressure_hpa).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.5, 1].map((t) => {
        const yy = padT + t * (h - padT - padB);
        return (
          <g key={t}>
            <line x1={padL} y1={yy} x2={w - padR} y2={yy} stroke="rgba(105,164,195,0.14)" strokeDasharray="3 3" />
            <text x={padL - 6} y={yy + 3} textAnchor="end" fontSize="9" fill="#36d9f5">{(maxW * (1 - t)).toFixed(0)}kt</text>
            <text x={w - padR + 6} y={yy + 3} textAnchor="start" fontSize="9" fill="#ff8c9b">{(maxP - t * (maxP - minP)).toFixed(0)}hPa</text>
          </g>
        );
      })}
      <path d={wLine} fill="none" stroke="#36d9f5" strokeWidth="2.3" />
      <path d={pLine} fill="none" stroke="#ff6579" strokeWidth="2" strokeDasharray="5 3" />
      <text x={padL} y={h - 7} fontSize="9" fill="#7c98aa">Eye (0 km)</text>
      <text x={w - padR} y={h - 7} textAnchor="end" fontSize="9" fill="#7c98aa">350 km</text>
    </svg>
  );
}

function ForecastTrackSvg({ track }: { track: TrackPt[] }) {
  if (track.length < 2) return null;
  const w = 520;
  const h = 180;
  const pad = 28;
  const lats = track.map((t) => t.latitude);
  const lons = track.map((t) => t.longitude);
  const minLat = Math.min(...lats) - 2;
  const maxLat = Math.max(...lats) + 2;
  const minLon = Math.min(...lons) - 2.5;
  const maxLon = Math.max(...lons) + 2.5;

  const px = (lon: number) => pad + ((lon - minLon) / Math.max(0.1, maxLon - minLon)) * (w - pad * 2);
  const py = (lat: number) => pad + (1 - (lat - minLat) / Math.max(0.1, maxLat - minLat)) * (h - pad * 2);

  const line = track.map((t, i) => `${i === 0 ? "M" : "L"}${px(t.longitude).toFixed(1)},${py(t.latitude).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.5, 1].map((f) => (
        <line key={f} x1={pad} y1={pad + f * (h - pad * 2)} x2={w - pad} y2={pad + f * (h - pad * 2)} stroke="rgba(105,164,195,0.12)" strokeDasharray="3 3" />
      ))}
      {track.map((t) => (
        <circle
          key={t.hour}
          cx={px(t.longitude)}
          cy={py(t.latitude)}
          r={Math.min(34, 4 + t.cone_radius_km * 0.12)}
          fill="rgba(255,180,92,0.08)"
          stroke="rgba(255,180,92,0.28)"
          strokeWidth="0.9"
        />
      ))}
      <path d={line} fill="none" stroke="#ffb45c" strokeWidth="2.2" />
      {track.map((t) => (
        <g key={`pt-${t.hour}`}>
          <circle cx={px(t.longitude)} cy={py(t.latitude)} r={t.hour === 0 ? 5 : 3} fill={t.hour === 0 ? "#ff6579" : "#36d9f5"}>
            <title>{`T+${t.hour}H · ${t.latitude}°, ${t.longitude}° · ${t.wind_kt} kt · ${t.pressure_hpa} hPa`}</title>
          </circle>
          {t.hour % 24 === 0 && (
            <text x={px(t.longitude) + 6} y={py(t.latitude) - 5} fontSize="9" fill="#dceaf2">
              +{t.hour}h ({t.wind_kt}kt)
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function SimulationLab() {
  const [params, setParams] = useState<SimParams>(PRESETS[0]);
  const [field, setField] = useState<SimField>("wind");
  const [playing, setPlaying] = useState(true);
  const [compareWarm, setCompareWarm] = useState(true);
  const [backendSynced, setBackendSynced] = useState<"LOCAL" | "FASTAPI">("LOCAL");
  const [backendDiag, setBackendDiag] = useState<SimDiagnostics | null>(null);

  const localResult = useMemo(() => runLocalPhysics(params), [params]);
  const warmedResult = useMemo(
    () =>
      runLocalPhysics({
        ...params,
        sst_c: Math.min(34, params.sst_c + 2.5),
        humidity_percent: Math.min(100, params.humidity_percent + 5),
        max_wind_kt: Math.min(198, Math.round(params.max_wind_kt * 1.11)),
        central_pressure_hpa: Math.max(870, params.central_pressure_hpa - 14),
      }),
    [params]
  );

  const diag = backendDiag || localResult.diagnostics;

  const syncBackend = async () => {
    try {
      const res = await fetch(`${STORMX_API_BASE}/simulation/cyclone`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const j = await res.json();
        setBackendDiag(j.diagnostics);
        setBackendSynced("FASTAPI");
      }
    } catch {
      setBackendSynced("LOCAL");
    }
  };

  useEffect(() => {
    setBackendDiag(null);
    setBackendSynced("LOCAL");
  }, [params]);

  const exportSnapshot = () => {
    const blob = new Blob(
      [JSON.stringify({ platform: "STORMX", data_mode: "SIMULATION", params, diagnostics: diag, radial_profile: localResult.radial_profile, forecast_track: localResult.forecast_track }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stormx-sim-${params.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="obs-module">
      <div className="obs-banner">
        <div>
          <div className="obs-banner-eyebrow">STORMX / MODULE 09 · ANALYTICAL VORTEX MODEL</div>
          <h2 className="obs-banner-title">ATMOSPHERIC SIMULATION LAB</h2>
          <p className="obs-banner-sub">
            Interactive Holland-profile cyclone physics · Live spiral rainband &amp; wind field canvas · 72h track &amp; SST warming sensitivity
          </p>
        </div>
        <div className="obs-badges">
          <span className="obs-badge sim"><span className="obs-dot" />DATA MODE: SIMULATION</span>
          <span className="obs-badge cyan">ENGINE: {backendSynced === "FASTAPI" ? "FASTAPI VERIFIED" : "REALTIME ANALYTICAL"}</span>
        </div>
      </div>

      {/* Presets Ribbon */}
      <div className="obs-panel">
        <div className="obs-panel-body" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
          <div className="obs-chip-group">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`obs-chip ${params.name === p.name ? "active" : ""}`}
                onClick={() => setParams(p)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="obs-toolbar">
            <button type="button" className="obs-btn" onClick={() => setPlaying((v) => !v)}>
              {playing ? "PAUSE" : "PLAY"}
            </button>
            <button type="button" className="obs-btn primary" onClick={() => void syncBackend()}>
              VERIFY VIA API
            </button>
            <button type="button" className="obs-btn" onClick={exportSnapshot}>
              EXPORT JSON
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="obs-kpi-grid">
        <div className="obs-kpi coral">
          <div className="obs-kpi-label">CLASSIFICATION</div>
          <div className="obs-kpi-val" style={{ fontSize: 16 }}>
            CAT {diag.saffir_simpson}
          </div>
          <div className="obs-kpi-foot">{diag.category}</div>
        </div>
        <div className="obs-kpi">
          <div className="obs-kpi-label">STORM SURGE EST.</div>
          <div className="obs-kpi-val">
            {diag.estimated_storm_surge_m}<small>m</small>
          </div>
          <div className="obs-kpi-foot">Pressure deficit {diag.pressure_deficit_hpa} hPa</div>
        </div>
        <div className="obs-kpi green">
          <div className="obs-kpi-label">PEAK RAINFALL RATE</div>
          <div className="obs-kpi-val">
            {diag.peak_rainfall_mm_hr}<small>mm/h</small>
          </div>
          <div className="obs-kpi-foot">Gale radius ~{diag.gale_radius_km} km</div>
        </div>
        <div className="obs-kpi amber">
          <div className="obs-kpi-label">RAPID INTENSIFICATION</div>
          <div className="obs-kpi-val">
            {diag.rapid_intensification_probability}<small>%</small>
          </div>
          <div className="obs-kpi-foot">Holland B = {diag.holland_b}</div>
        </div>
        <div className="obs-kpi violet">
          <div className="obs-kpi-label">POWER DISSIPATION (PDI)</div>
          <div className="obs-kpi-val">
            {diag.power_dissipation_index}<small>kJ</small>
          </div>
          <div className="obs-kpi-foot">Analytical v³ proxy index</div>
        </div>
      </div>

      {/* Main Split: Live Vortex Canvas + Parameter Controls */}
      <div className="obs-split">
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">01 / LIVE SIMULATED FIELD</div>
              <h3 className="obs-panel-title">{params.name.toUpperCase()}</h3>
            </div>
            <div className="obs-chip-group">
              {(["wind", "pressure", "rain", "surge", "energy"] as SimField[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`obs-chip ${field === f ? "active" : ""}`}
                  onClick={() => setField(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="obs-panel-body">
            <VortexHeatmapCanvas
              params={params}
              hollandB={diag.holland_b}
              field={field}
              playing={playing}
            />
            <div className="obs-note warn" style={{ marginTop: 10 }}>
              Simulation Notice: Output is generated by an analytical Holland-profile atmospheric model for research and scenario exploration, not an official warning product.
            </div>
          </div>
        </section>

        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">02 / MODEL PARAMETERS</div>
              <h3 className="obs-panel-title">ATMOSPHERIC CONTROLS</h3>
            </div>
          </div>
          <div className="obs-panel-body">
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>MAX SUSTAINED WIND</span><strong>{params.max_wind_kt} kt</strong></div>
              <input className="obs-range" type="range" min={30} max={190} value={params.max_wind_kt} onChange={(e) => setParams({ ...params, max_wind_kt: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>CENTRAL PRESSURE</span><strong>{params.central_pressure_hpa} hPa</strong></div>
              <input className="obs-range" type="range" min={875} max={1008} value={params.central_pressure_hpa} onChange={(e) => setParams({ ...params, central_pressure_hpa: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>RADIUS OF MAX WIND (RMW)</span><strong>{params.rmw_km} km</strong></div>
              <input className="obs-range" type="range" min={12} max={90} value={params.rmw_km} onChange={(e) => setParams({ ...params, rmw_km: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>SEA SURFACE TEMP (SST)</span><strong>{params.sst_c.toFixed(1)} °C</strong></div>
              <input className="obs-range" type="range" min={21} max={33.5} step={0.1} value={params.sst_c} onChange={(e) => setParams({ ...params, sst_c: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>VERTICAL WIND SHEAR</span><strong>{params.wind_shear_kt} kt</strong></div>
              <input className="obs-range" type="range" min={0} max={50} value={params.wind_shear_kt} onChange={(e) => setParams({ ...params, wind_shear_kt: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>MID-LEVEL HUMIDITY</span><strong>{params.humidity_percent} %</strong></div>
              <input className="obs-range" type="range" min={30} max={100} value={params.humidity_percent} onChange={(e) => setParams({ ...params, humidity_percent: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row">
              <div className="obs-slider-head"><span>FORWARD SPEED</span><strong>{params.forward_speed_kmh} km/h</strong></div>
              <input className="obs-range" type="range" min={0} max={55} value={params.forward_speed_kmh} onChange={(e) => setParams({ ...params, forward_speed_kmh: Number(e.target.value) })} />
            </div>
            <div className="obs-slider-row" style={{ marginBottom: 4 }}>
              <div className="obs-slider-head"><span>HEADING</span><strong>{params.heading_degrees}°</strong></div>
              <input className="obs-range" type="range" min={0} max={360} value={params.heading_degrees} onChange={(e) => setParams({ ...params, heading_degrees: Number(e.target.value) })} />
            </div>
          </div>
        </section>
      </div>

      {/* Charts + Warming Delta */}
      <div className="obs-split-even">
        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">03 / VORTEX STRUCTURE</div>
              <h3 className="obs-panel-title">HOLLAND WIND &amp; PRESSURE PROFILE</h3>
            </div>
            <span className="obs-badge cyan">CYAN: WIND · CORAL: MSLP</span>
          </div>
          <div className="obs-panel-body">
            <RadialProfileSvg profile={localResult.radial_profile} />
          </div>
        </section>

        <section className="obs-panel">
          <div className="obs-panel-head">
            <div>
              <div className="obs-panel-eyebrow">04 / TRAJECTORY PROJECTION</div>
              <h3 className="obs-panel-title">72H TRACK &amp; CONE OF UNCERTAINTY</h3>
            </div>
            <span className="obs-badge sim">MODELLED TRACK</span>
          </div>
          <div className="obs-panel-body">
            <ForecastTrackSvg track={localResult.forecast_track} />
          </div>
        </section>
      </div>

      {/* Dual Scenario Climate Sensitivity */}
      <section className="obs-panel">
        <div className="obs-panel-head">
          <div>
            <div className="obs-panel-eyebrow">05 / SENSITIVITY EXPERIMENT</div>
            <h3 className="obs-panel-title">BASELINE VS +2.5°C SST WARMING SCENARIO</h3>
          </div>
          <label style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={compareWarm} onChange={(e) => setCompareWarm(e.target.checked)} />
            SHOW COMPARISON
          </label>
        </div>
        {compareWarm && (
          <div className="obs-panel-body">
            <div className="obs-table-wrap">
              <table className="obs-table">
                <thead>
                  <tr>
                    <th>METRIC</th>
                    <th>BASELINE ({params.sst_c.toFixed(1)}°C SST)</th>
                    <th>+2.5°C WARMED ({Math.min(34, params.sst_c + 2.5).toFixed(1)}°C SST)</th>
                    <th>DELTA</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Storm Surge</td>
                    <td>{diag.estimated_storm_surge_m} m</td>
                    <td style={{ color: "#ffb45c" }}>{warmedResult.diagnostics.estimated_storm_surge_m} m</td>
                    <td style={{ color: "#ff6579" }}>+{(warmedResult.diagnostics.estimated_storm_surge_m - diag.estimated_storm_surge_m).toFixed(2)} m</td>
                  </tr>
                  <tr>
                    <td>Peak Rainfall Rate</td>
                    <td>{diag.peak_rainfall_mm_hr} mm/hr</td>
                    <td style={{ color: "#ffb45c" }}>{warmedResult.diagnostics.peak_rainfall_mm_hr} mm/hr</td>
                    <td style={{ color: "#ff6579" }}>+{(warmedResult.diagnostics.peak_rainfall_mm_hr - diag.peak_rainfall_mm_hr).toFixed(1)} mm/hr</td>
                  </tr>
                  <tr>
                    <td>Rapid Intensification Prob.</td>
                    <td>{diag.rapid_intensification_probability}%</td>
                    <td style={{ color: "#ffb45c" }}>{warmedResult.diagnostics.rapid_intensification_probability}%</td>
                    <td style={{ color: "#ff6579" }}>+{(warmedResult.diagnostics.rapid_intensification_probability - diag.rapid_intensification_probability).toFixed(1)}%</td>
                  </tr>
                  <tr>
                    <td>Power Dissipation Index (PDI)</td>
                    <td>{diag.power_dissipation_index}</td>
                    <td style={{ color: "#ffb45c" }}>{warmedResult.diagnostics.power_dissipation_index}</td>
                    <td style={{ color: "#ff6579" }}>+{(warmedResult.diagnostics.power_dissipation_index - diag.power_dissipation_index).toFixed(1)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
