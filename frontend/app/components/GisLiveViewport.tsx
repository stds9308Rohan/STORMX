"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

type LayerItem = {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  source: string;
};

type Props = {
  layers: LayerItem[];
  opacity: number;
  heatmap: boolean;
  heatIntensity: number;
  geojson: GeoJSON.GeoJsonObject | null;
  activeTool: string;
};

const STORMX_API_BASE = (
  process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1"
).replace(/\/$/, "");

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371.0088;
  const p1 = (a[0] * Math.PI) / 180;
  const p2 = (b[0] * Math.PI) / 180;
  const dp = ((b[0] - a[0]) * Math.PI) / 180;
  const dl = ((b[1] - a[1]) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function GeoJsonLayer({ data }: { data: GeoJSON.GeoJsonObject | null }) {
  const map = useMap();
  const layerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    if (layerRef.current) {
      map.removeLayer(layerRef.current);
      layerRef.current = null;
    }
    if (!data) return;

    try {
      const layer = L.geoJSON(data, {
        style: () => ({
          color: "#36d9f5",
          weight: 2.2,
          fillColor: "#56e6ad",
          fillOpacity: 0.22,
        }),
        pointToLayer: (_feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 6,
            color: "#36d9f5",
            fillColor: "#56e6ad",
            fillOpacity: 0.85,
            weight: 1.5,
          }),
        onEachFeature: (feature, lyr) => {
          if (feature.properties) {
            const summary = Object.entries(feature.properties)
              .slice(0, 6)
              .map(([k, v]) => `<div><strong>${k}:</strong> ${String(v)}</div>`)
              .join("");
            if (summary) lyr.bindPopup(`<div style="font-size:11px;color:#0f172a">${summary}</div>`);
          }
        },
      }).addTo(map);
      layerRef.current = layer;
      const bounds = layer.getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
    } catch {
      // Ignore malformed geometry gracefully
    }

    return () => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, data]);

  return null;
}

function GisHeatOverlay({
  active,
  opacity,
  intensity,
  mode,
  onError,
}: {
  active: boolean;
  opacity: number;
  intensity: number;
  mode: "temperature" | "pressure" | "rainfall" | "wind";
  onError: (msg: string | null) => void;
}) {
  const map = useMap();
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const [gridData, setGridData] = useState<{
    latMin: number;
    latMax: number;
    lonMin: number;
    lonMax: number;
    rows: number;
    cols: number;
    values: number[];
  } | null>(null);

  useEffect(() => {
    if (!active) {
      onError(null);
      return;
    }
    let cancelled = false;
    const rows = 5;
    const cols = 7;
    const latMin = -25;
    const latMax = 55;
    const lonMin = -10;
    const lonMax = 115;
    const points: { latitude: number; longitude: number }[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        points.push({
          latitude: Number((latMin + ((latMax - latMin) * r) / (rows - 1)).toFixed(2)),
          longitude: Number((lonMin + ((lonMax - lonMin) * c) / (cols - 1)).toFixed(2)),
        });
      }
    }

    fetch(`${STORMX_API_BASE}/weather/observatory-grid`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ points, include_air_quality: false }),
    })
      .then((r) => {
        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }
        return r.json();
      })
      .then((j) => {
        if (cancelled) return;
        const pts = j?.data?.points;
        if (Array.isArray(pts) && pts.length === points.length) {
          onError(null);
          setGridData({
            latMin,
            latMax,
            lonMin,
            lonMax,
            rows,
            cols,
            values: pts.map(
              (p: {
                temperature?: number | null;
                pressure_msl?: number | null;
                precipitation?: number | null;
                wind_speed?: number | null;
              }) => {
                const raw =
                  mode === "rainfall"
                    ? p.precipitation
                    : mode === "wind"
                    ? p.wind_speed
                    : mode === "pressure"
                    ? p.pressure_msl
                    : p.temperature;
                return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
              }
            ),
          });
          return;
        }
        throw new Error("Incomplete observatory grid response");
      })
      .catch((err) => {
        if (cancelled) return;
        setGridData(null);
        const detail = err instanceof Error ? err.message : "Backend unavailable";
        onError(`Live GIS ${mode} grid unavailable (${detail}).`);
      });

    return () => {
      cancelled = true;
    };
  }, [active, mode, onError]);

  useEffect(() => {
    if (overlayRef.current) {
      map.removeLayer(overlayRef.current);
      overlayRef.current = null;
    }
    if (!active || !gridData) return;

    const w = 160;
    const h = 110;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    const minV = Math.min(...gridData.values);
    const maxV = Math.max(minV + 1, ...gridData.values);

    for (let y = 0; y < h; y++) {
      const rf = (1 - y / (h - 1)) * (gridData.rows - 1);
      const r0 = Math.floor(rf);
      const r1 = Math.min(gridData.rows - 1, r0 + 1);
      const tr = rf - r0;
      for (let x = 0; x < w; x++) {
        const cf = (x / (w - 1)) * (gridData.cols - 1);
        const c0 = Math.floor(cf);
        const c1 = Math.min(gridData.cols - 1, c0 + 1);
        const tc = cf - c0;
        const v00 = gridData.values[r0 * gridData.cols + c0];
        const v10 = gridData.values[r0 * gridData.cols + c1];
        const v01 = gridData.values[r1 * gridData.cols + c0];
        const v11 = gridData.values[r1 * gridData.cols + c1];
        const val =
          v00 * (1 - tc) * (1 - tr) +
          v10 * tc * (1 - tr) +
          v01 * (1 - tc) * tr +
          v11 * tc * tr;
        const t = Math.max(0, Math.min(1, ((val - minV) / (maxV - minV)) * (0.55 + intensity / 130)));
        const idx = (y * w + x) * 4;
        if (mode === "rainfall") {
          img.data[idx] = Math.round(30 + t * 220);
          img.data[idx + 1] = Math.round(130 + (1 - Math.abs(t - 0.5) * 2) * 110);
          img.data[idx + 2] = Math.round(230 - t * 140);
        } else if (mode === "wind") {
          img.data[idx] = Math.round(20 + t * 220);
          img.data[idx + 1] = Math.round(200 - t * 110);
          img.data[idx + 2] = Math.round(190 + t * 65);
        } else {
          img.data[idx] = Math.round(35 + t * 215);
          img.data[idx + 1] = Math.round(190 - Math.abs(t - 0.45) * 180);
          img.data[idx + 2] = Math.round(235 - t * 190);
        }
        img.data[idx + 3] = Math.round(195);
      }
    }
    ctx.putImageData(img, 0, 0);
    const layer = L.imageOverlay(
      canvas.toDataURL("image/png"),
      [
        [gridData.latMin, gridData.lonMin],
        [gridData.latMax, gridData.lonMax],
      ],
      { opacity: opacity / 100, interactive: false, zIndex: 240 }
    ).addTo(map);
    overlayRef.current = layer;

    return () => {
      if (overlayRef.current) {
        map.removeLayer(overlayRef.current);
        overlayRef.current = null;
      }
    };
  }, [map, active, gridData, opacity, intensity, mode]);

  return null;
}

function GisInteraction({
  tool,
  onCoord,
  onClick,
}: {
  tool: string;
  onCoord: (lat: number, lon: number) => void;
  onClick: (lat: number, lon: number) => void;
}) {
  useMapEvents({
    mousemove: (e) => onCoord(e.latlng.lat, e.latlng.lng),
    click: (e) => {
      if (tool === "DISTANCE" || tool === "AREA") {
        onClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

const CYCLONE_ZONES: { name: string; center: [number, number]; radiusM: number; color: string }[] = [
  { name: "Bay of Bengal Basin", center: [15.5, 87.5], radiusM: 680000, color: "#ff6579" },
  { name: "Arabian Sea Corridor", center: [17.0, 65.5], radiusM: 520000, color: "#ffb45c" },
  { name: "Western Pacific Track", center: [18.5, 132.0], radiusM: 820000, color: "#ff6579" },
  { name: "Atlantic Hurricane Belt", center: [21.0, -68.0], radiusM: 760000, color: "#ff6579" },
];

export default function GisLiveViewport({
  layers,
  opacity,
  heatmap,
  heatIntensity,
  geojson,
  activeTool,
}: Props) {
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const [measurePts, setMeasurePts] = useState<[number, number][]>([]);
  const [gridError, setGridError] = useState<string | null>(null);

  const isOn = (id: string) => Boolean(layers.find((l) => l.id === id)?.enabled);
  const satellite = isOn("satellite");
  const showHeat = heatmap || isOn("temperature") || isOn("rainfall") || isOn("pressure");
  const heatMode = isOn("rainfall")
    ? "rainfall"
    : isOn("pressure")
    ? "pressure"
    : isOn("wind") && !isOn("temperature")
    ? "wind"
    : "temperature";

  const measuredDistance = useMemo(() => {
    if (measurePts.length < 2) return 0;
    let sum = 0;
    for (let i = 1; i < measurePts.length; i++) {
      sum += haversineKm(measurePts[i - 1], measurePts[i]);
    }
    return sum;
  }, [measurePts]);

  const handleMeasureClick = (lat: number, lon: number) => {
    setMeasurePts((prev) => (prev.length >= 6 ? [[lat, lon]] : [...prev, [lat, lon]]));
  };

  useEffect(() => {
    if (activeTool === "PAN" || activeTool === "ZOOM") {
      setMeasurePts([]);
    }
  }, [activeTool]);

  const tileUrl = satellite
    ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
    : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", minHeight: 360 }}>
      <MapContainer
        center={[18, 65]}
        zoom={3}
        minZoom={2}
        maxZoom={14}
        style={{ width: "100%", height: "100%", background: "#050b13" }}
        worldCopyJump
      >
        <TileLayer
          url={tileUrl}
          opacity={isOn("base") || satellite ? 1 : 0.35}
          attribution={satellite ? "Esri World Imagery" : "Esri Dark Gray Canvas"}
        />

        <GisHeatOverlay
          active={showHeat}
          opacity={opacity}
          intensity={heatIntensity}
          mode={heatMode}
          onError={setGridError}
        />

      {gridError && (
        <div
          role="alert"
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            zIndex: 500,
            padding: "6px 10px",
            borderRadius: 6,
            background: "rgba(56, 12, 20, 0.92)",
            border: "1px solid rgba(255, 101, 121, 0.65)",
            color: "#ffd0d6",
            fontSize: 11,
            fontFamily: "var(--font-geist-mono), monospace",
            letterSpacing: "0.04em",
          }}
        >
          API ERROR: {gridError}
        </div>
      )}

      {isOn("cyclone") &&
          CYCLONE_ZONES.map((z) => (
            <Circle
              key={z.name}
              center={z.center}
              radius={z.radiusM}
              pathOptions={{
                color: z.color,
                fillColor: z.color,
                fillOpacity: (opacity / 100) * 0.22,
                weight: 1.6,
                dashArray: "5 5",
              }}
            >
              <Tooltip>{z.name} (Risk Zone)</Tooltip>
            </Circle>
          ))}

        {isOn("wind") && (
          <>
            <Polyline
              positions={[[10, 50], [16, 66], [20, 76], [26, 88]]}
              pathOptions={{ color: "#36d9f5", weight: 1.8, opacity: opacity / 100, dashArray: "6 6" }}
            />
            <Polyline
              positions={[[36, -45], [40, -25], [44, -8], [48, 12]]}
              pathOptions={{ color: "#36d9f5", weight: 1.8, opacity: opacity / 100, dashArray: "6 6" }}
            />
          </>
        )}

        <GeoJsonLayer data={geojson} />

        {measurePts.length > 0 && (
          <>
            {measurePts.map((pt, i) => (
              <CircleMarker
                key={i}
                center={pt}
                radius={5}
                pathOptions={{ color: "#56e6ad", fillColor: "#56e6ad", fillOpacity: 0.9 }}
              />
            ))}
            {measurePts.length > 1 && (
              <Polyline
                positions={measurePts}
                pathOptions={{ color: "#56e6ad", weight: 2.2, dashArray: "5 4" }}
              />
            )}
          </>
        )}

        <GisInteraction
          tool={activeTool}
          onCoord={(lat, lon) => setCursor([lat, lon])}
          onClick={handleMeasureClick}
        />
      </MapContainer>

      <div
        style={{
          position: "absolute",
          top: 10,
          left: 10,
          zIndex: 600,
          padding: "5px 9px",
          background: "rgba(6,13,22,0.88)",
          border: "1px solid rgba(54,217,245,0.35)",
          borderRadius: 3,
          fontSize: 10,
          color: "#dceaf2",
          pointerEvents: "none",
        }}
      >
        {cursor ? `LAT: ${cursor[0].toFixed(3)}° / LON: ${cursor[1].toFixed(3)}°` : "LIVE LEAFLET GIS ENGINE READY"}
        {measuredDistance > 0 && (
          <span style={{ color: "#56e6ad", marginLeft: 10 }}>
            | DIST: {measuredDistance.toFixed(1)} km
          </span>
        )}
      </div>
    </div>
  );
}
