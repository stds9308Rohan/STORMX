"use client";

import { useEffect, useRef, useState } from "react";
import "./globe3d-enhanced.css";

type City = { id: string; name: string; country: string; lat: number; lon: number };
type TrackedSatellite = { id: string; name: string; latitude: number; longitude: number; altitude_km: number; velocity_km_s: number; tle_epoch: string };
type Weather = {
  temperature_2m?: number;
  apparent_temperature?: number;
  relative_humidity_2m?: number;
  wind_speed_10m?: number;
  wind_direction_10m?: number;
  surface_pressure?: number;
  precipitation?: number;
  weather_code?: number;
  time?: string;
};

const CITIES: City[] = [
  { id: "kalyan", name: "Kalyan", country: "India", lat: 19.2183, lon: 73.0868 },
  { id: "mumbai", name: "Mumbai", country: "India", lat: 19.076, lon: 72.8777 },
  { id: "delhi", name: "New Delhi", country: "India", lat: 28.6139, lon: 77.209 },
  { id: "singapore", name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198 },
  { id: "london", name: "London", country: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  { id: "new-york", name: "New York", country: "United States", lat: 40.7128, lon: -74.006 },
  { id: "tokyo", name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { id: "sydney", name: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093 },
];

function formatCesiumError(err: unknown): string {
  if (typeof err === "string" && err.trim()) return err;
  if (!err || typeof err !== "object") return "Unknown initialization error";

  const value = err as Record<string, unknown>;
  const status = typeof value.statusCode === "number"
    ? value.statusCode
    : typeof value.status === "number" ? value.status : undefined;
  const message = typeof value.message === "string" ? value.message : "";
  const response = typeof value.response === "string"
    ? value.response
    : typeof value.responseText === "string" ? value.responseText : "";
  const detail = [message, response].filter(Boolean).join(" — ").slice(0, 500);

  if (status) return `HTTP ${status} from Cesium service${detail ? `: ${detail}` : ""}`;
  if (detail) return detail;

  try {
    return JSON.stringify(err, (_key, item) =>
      typeof item === "string" ? item.slice(0, 300) : item
    ).slice(0, 500);
  } catch {
    return "Unknown Cesium initialization error";
  }
}

export default function Globe3D() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);
  const satelliteEntitiesRef = useRef<any[]>([]);
  const satelliteMotionRef = useRef<Map<string, any>>(new Map());
  const satellitesVisibleRef = useRef(true);
  const [status, setStatus] = useState("INITIALIZING 3D ENGINE");
  const [error, setError] = useState("");
  const [terrainWarning, setTerrainWarning] = useState("");
  const [terrainLabel, setTerrainLabel] = useState("CESIUM WORLD TERRAIN");
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [selectedCityId, setSelectedCityId] = useState("kalyan");
  const [weather, setWeather] = useState<Weather | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [satellitesVisible, setSatellitesVisible] = useState(true);
  const [satelliteCount, setSatelliteCount] = useState(0);
  const [satelliteFeedStatus, setSatelliteFeedStatus] = useState("CONNECTING TO CELESTRAK");
  const [selectedSatellite, setSelectedSatellite] = useState<TrackedSatellite | null>(null);
  const [terrainEnhanced, setTerrainEnhanced] = useState(true);
  const [terrainAvailable, setTerrainAvailable] = useState(false);

  const selectedCity = CITIES.find((city) => city.id === selectedCityId) ?? CITIES[0];

  useEffect(() => {
    setCurrentTime(new Date());
    const interval = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const formatClock = (timeZone: string, options: Intl.DateTimeFormatOptions) =>
    currentTime
      ? new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(currentTime)
      : "--";
  const utcDay = formatClock("UTC", { weekday: "long" });
  const utcDate = formatClock("UTC", { day: "2-digit", month: "short", year: "numeric" });
  const utcTime = formatClock("UTC", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const istTime = formatClock("Asia/Kolkata", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

  useEffect(() => {
    let cancelled = false;
    let viewer: any = null;
    let clickHandler: any = null;
    let satelliteInterval: number | null = null;

    async function initializeGlobe() {
      if (!containerRef.current) return;
      try {
        (window as Window & { CESIUM_BASE_URL?: string }).CESIUM_BASE_URL = "/cesium/";
        const Cesium = await import("cesium");
        if (cancelled || !containerRef.current) return;

        setStatus("LOADING HIGH-RESOLUTION SATELLITE IMAGERY");
        const imageryProvider = await Cesium.ArcGisMapServerImageryProvider.fromUrl(
          "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer"
        );
        if (cancelled || !containerRef.current) return;

        setStatus("INITIALIZING GLOBAL ELEVATION MODEL");
        const token = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN?.trim();
        let terrainProvider: any = new Cesium.EllipsoidTerrainProvider();
        let usingWorldTerrain = false;
        if (token) {
          try {
            Cesium.Ion.defaultAccessToken = token;
            terrainProvider = await Cesium.createWorldTerrainAsync({
              requestVertexNormals: true,
              requestWaterMask: true,
            });
            usingWorldTerrain = true;
            setTerrainAvailable(true);
            setTerrainWarning("");
            setTerrainLabel("CESIUM WORLD TERRAIN / ELEVATION ENABLED");
          } catch (terrainErr) {
            const detail = formatCesiumError(terrainErr);
            console.warn("STORMX terrain provider unavailable:", {
              message: formatCesiumError(terrainErr),
              details: terrainErr,
            });
            setTerrainAvailable(false);
            setTerrainWarning(`World terrain unavailable (${detail}). Satellite imagery remains active on the WGS84 ellipsoid.`);
            setTerrainLabel("WGS84 ELLIPSOID / TERRAIN FALLBACK");
          }
        } else {
          setTerrainAvailable(false);
          setTerrainWarning("Cesium ion token is not configured. Satellite imagery and 3D navigation work; real elevation terrain requires a valid ion token.");
          setTerrainLabel("WGS84 ELLIPSOID / TERRAIN TOKEN REQUIRED");
        }
        if (cancelled || !containerRef.current) return;

        viewer = new Cesium.Viewer(containerRef.current, {
          baseLayer: new Cesium.ImageryLayer(imageryProvider),
          terrainProvider,
          animation: false,
          timeline: false,
          baseLayerPicker: false,
          geocoder: false,
          homeButton: false,
          sceneModePicker: false,
          navigationHelpButton: false,
          fullscreenButton: false,
          infoBox: false,
          selectionIndicator: false,
          vrButton: false,
          shouldAnimate: true,
          scene3DOnly: true,
          skyBox: undefined,
        });

        viewer.scene.globe.enableLighting = true;
        viewer.scene.globe.showGroundAtmosphere = true;
        viewer.scene.globe.depthTestAgainstTerrain = usingWorldTerrain;
        viewer.scene.globe.maximumScreenSpaceError = 2;
        viewer.scene.screenSpaceCameraController.enableCollisionDetection = true;
        viewer.scene.verticalExaggeration = 1.35;
        viewer.scene.sun.show = true;
        viewer.scene.moon.show = true;
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(20, 15, 24500000),
          orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
        });

        // Global city observatories. Weather is requested from the STORMX FastAPI service on selection.
        for (const city of CITIES) {
          viewer.entities.add({
            id: `stormx-city-${city.id}`,
            name: city.name,
            position: Cesium.Cartesian3.fromDegrees(city.lon, city.lat, 18000),
            properties: { cityId: city.id },
            point: {
              pixelSize: 7,
              color: Cesium.Color.fromCssColorString("#58e6f4"),
              outlineColor: Cesium.Color.WHITE,
              outlineWidth: 1,
              heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
              disableDepthTestDistance: 15000000,
            },
            label: {
              text: city.name.toUpperCase(),
              font: "10px IBM Plex Mono",
              fillColor: Cesium.Color.fromCssColorString("#d9f8ff"),
              outlineColor: Cesium.Color.fromCssColorString("#071522"),
              outlineWidth: 3,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, -16),
              distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 12500000),
              disableDepthTestDistance: 15000000,
            },
          });
        }

        // Live satellite positions are propagated by the STORMX backend from current CelesTrak TLEs.
        const satelliteApiBase = (process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");
        const refreshSatellites = async () => {
          try {
            const response = await fetch(`${satelliteApiBase}/satellites/positions`, { cache: "no-store" });
            if (!response.ok) throw new Error(`Satellite feed returned HTTP ${response.status}`);
            const payload = await response.json();
            const records = payload?.data?.satellites;
            if (payload?.status !== "success" || !Array.isArray(records)) throw new Error("Satellite feed returned an invalid response");
            if (cancelled || viewer.isDestroyed()) return;

            const activeIds = new Set<string>();
            for (const satellite of records as TrackedSatellite[]) {
              if (!satellite.id || !Number.isFinite(satellite.latitude) || !Number.isFinite(satellite.longitude)) continue;
              const entityId = `stormx-satellite-${satellite.id}`;
              activeIds.add(entityId);
              const position = Cesium.Cartesian3.fromDegrees(satellite.longitude, satellite.latitude, satellite.altitude_km * 1000);
              const sampleTime = Date.now();
              let motion = satelliteMotionRef.current.get(entityId);
              if (motion) {
                const elapsed = (sampleTime - motion.updatedAt) / 1000;
                if (elapsed > 0.25 && elapsed < 120) {
                  const delta = Cesium.Cartesian3.subtract(position, motion.position, new Cesium.Cartesian3());
                  motion.velocity = Cesium.Cartesian3.multiplyByScalar(delta, 1 / elapsed, new Cesium.Cartesian3());
                }
                motion.position = position;
                motion.updatedAt = sampleTime;
              } else {
                motion = {
                  position,
                  velocity: new Cesium.Cartesian3(0, 0, 0),
                  updatedAt: sampleTime,
                };
                satelliteMotionRef.current.set(entityId, motion);
              }
              // Extrapolate between live SGP4 samples so markers move continuously on the globe.
              const animatedPosition = new Cesium.CallbackProperty((_time: any, result: any) => {
                const secondsSinceSample = Math.max(0, (Date.now() - motion.updatedAt) / 1000);
                const displacement = Cesium.Cartesian3.multiplyByScalar(
                  motion.velocity,
                  secondsSinceSample,
                  new Cesium.Cartesian3()
                );
                return Cesium.Cartesian3.add(
                  motion.position,
                  displacement,
                  result ?? new Cesium.Cartesian3()
                );
              }, false);
              let entity = viewer.entities.getById(entityId);
              if (entity) {
                entity.position = animatedPosition;
                entity.show = satellitesVisibleRef.current;
                entity.properties = { satelliteId: satellite.id, satelliteName: satellite.name, altitudeKm: satellite.altitude_km, velocityKmS: satellite.velocity_km_s, tleEpoch: satellite.tle_epoch };
              } else {
                entity = viewer.entities.add({
                  id: entityId,
                  name: satellite.name,
                  position: animatedPosition,
                  properties: { satelliteId: satellite.id, satelliteName: satellite.name, altitudeKm: satellite.altitude_km, velocityKmS: satellite.velocity_km_s, tleEpoch: satellite.tle_epoch },
                  point: {
                    pixelSize: 8,
                    color: Cesium.Color.fromCssColorString("#ffbd69"),
                    outlineColor: Cesium.Color.WHITE,
                    outlineWidth: 1,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                  },
                  label: {
                    text: satellite.name.toUpperCase(),
                    font: "9px IBM Plex Mono",
                    fillColor: Cesium.Color.fromCssColorString("#ffe0ad"),
                    outlineColor: Cesium.Color.fromCssColorString("#071522"),
                    outlineWidth: 3,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    pixelOffset: new Cesium.Cartesian2(10, -9),
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6500000),
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                  },
                });
                entity.show = satellitesVisibleRef.current;
              }
            }

            satelliteEntitiesRef.current = viewer.entities.values.filter((entity: any) => String(entity.id ?? "").startsWith("stormx-satellite-"));
            for (const entity of [...satelliteEntitiesRef.current]) {
              if (!activeIds.has(String(entity.id))) {
                viewer.entities.remove(entity);
                satelliteMotionRef.current.delete(String(entity.id));
              }
            }
            satelliteEntitiesRef.current = satelliteEntitiesRef.current.filter((entity: any) => activeIds.has(String(entity.id)));
            setSatelliteCount(activeIds.size);
            setSatelliteFeedStatus("LIVE TLE / SGP4");
          } catch (satelliteError) {
            console.warn("STORMX live satellite feed unavailable:", satelliteError);
            setSatelliteFeedStatus("FEED UNAVAILABLE");
          }
        };
        await refreshSatellites();
        satelliteInterval = window.setInterval(() => { void refreshSatellites(); }, 5000);

        clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        clickHandler.setInputAction((movement: any) => {
          const picked = viewer.scene.pick(movement.position);
          const cityId = picked?.id?.properties?.cityId?.getValue(Cesium.JulianDate.now());
          const satelliteId = picked?.id?.properties?.satelliteId?.getValue(Cesium.JulianDate.now());
          if (satelliteId) {
            const properties = picked.id.properties;
            setSelectedSatellite({
              id: satelliteId,
              name: properties.satelliteName.getValue(Cesium.JulianDate.now()),
              latitude: 0,
              longitude: 0,
              altitude_km: properties.altitudeKm.getValue(Cesium.JulianDate.now()),
              velocity_km_s: properties.velocityKmS.getValue(Cesium.JulianDate.now()),
              tle_epoch: properties.tleEpoch.getValue(Cesium.JulianDate.now()),
            });
            return;
          }
          if (cityId) {
            const city = CITIES.find((item) => item.id === cityId);
            if (city) {
              setSelectedCityId(city.id);
            }
          }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        if (cancelled) {
          clickHandler.destroy();
          viewer.destroy();
          return;
        }
        viewerRef.current = viewer;
        setStatus(usingWorldTerrain ? "3D EARTH / REAL TERRAIN / ORBITAL VISUALS ONLINE" : "3D EARTH / SATELLITE IMAGERY ONLINE");
      } catch (err) {
        console.error("STORMX Cesium initialization failed:", err);
        if (viewer && !viewer.isDestroyed()) viewer.destroy();
        setError(formatCesiumError(err));
        setStatus("3D ENGINE INITIALIZATION FAILED");
      }
    }

    initializeGlobe();
    return () => {
      cancelled = true;
      if (satelliteInterval !== null) window.clearInterval(satelliteInterval);
      if (clickHandler && !clickHandler.isDestroyed()) clickHandler.destroy();
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy();
        viewerRef.current = null;
      }
      satelliteEntitiesRef.current = [];
      satelliteMotionRef.current.clear();
    };
  }, []);

  async function loadCityWeather(city: City) {
    setWeatherLoading(true);
    setWeatherError("");
    try {
      const apiBase = (process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");
      const params = new URLSearchParams({
        latitude: String(city.lat),
        longitude: String(city.lon),
        forecast_days: "1",
        timezone: "auto",
      });
      const response = await fetch(`${apiBase}/weather?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Weather service returned HTTP ${response.status}`);
      const payload = await response.json();
      if (payload?.status !== "success" || !payload?.data?.current) throw new Error("Weather service returned an unexpected response");
      setWeather(payload.data.current as Weather);
    } catch (err) {
      setWeather(null);
      setWeatherError(err instanceof Error ? err.message : "Unable to load city weather");
    } finally {
      setWeatherLoading(false);
    }
  }

  useEffect(() => {
    void loadCityWeather(selectedCity);
    // The selected city is the only trigger; the function uses the public STORMX weather endpoint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCityId]);

  function focusCity(city: City) {
    setSelectedCityId(city.id);
    const viewer = viewerRef.current;
    if (viewer && !viewer.isDestroyed()) {
      const CesiumPromise = import("cesium");
      void CesiumPromise.then((Cesium) => {
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(city.lon, city.lat, 1800000),
          duration: 2.1,
        });
      });
    }
  }

  function resetGlobe() {
    const viewer = viewerRef.current;
    if (viewer && !viewer.isDestroyed()) viewer.camera.flyHome(1.8);
  }

  function toggleSatellites() {
    const next = !satellitesVisible;
    setSatellitesVisible(next);
    satellitesVisibleRef.current = next;
    satelliteEntitiesRef.current.forEach((entity) => { entity.show = next; });
  }

  function toggleTerrainExaggeration() {
    const next = !terrainEnhanced;
    setTerrainEnhanced(next);
    const viewer = viewerRef.current;
    if (viewer && !viewer.isDestroyed()) viewer.scene.verticalExaggeration = next ? 1.35 : 1.0;
  }

  return (
    <div className="stormx-globe-shell">
      <div className="stormx-globe-toolbar">
        <div className="globe-engine-status">
          <span className="globe-status-indicator" data-state={error ? "error" : terrainWarning ? "warning" : "ready"} />
          {status}
        </div>
        <div className="globe-toolbar-actions">
          <button onClick={resetGlobe}>RESET VIEW</button>
          <span>3D / WGS84</span>
        </div>
      </div>

      {error && <div className="globe-error">CESIUM ERROR: {error}</div>}
      {!error && terrainWarning && <div className="globe-warning" role="status">TERRAIN NOTICE: {terrainWarning}</div>}

      <div className="stormx-globe-map-area">
        <div ref={containerRef} className="stormx-globe-container" aria-label="Interactive three-dimensional Earth with satellite imagery, city weather points and orbital visualizations" />
        <div className="stormx-globe-hint"><b>STORMX / EARTH OBSERVATORY</b><br />DRAG TO ROTATE · SCROLL TO ZOOM · SELECT A CITY OR SATELLITE<br /><span className="globe-satellite-feed">{satelliteFeedStatus}</span></div>

        <div className="stormx-globe-enhanced-controls">
          <select aria-label="Select observatory city" value={selectedCityId} onChange={(event) => focusCity(CITIES.find((city) => city.id === event.target.value) ?? CITIES[0])}>
            {CITIES.map((city) => <option key={city.id} value={city.id}>{city.name.toUpperCase()} / {city.country.toUpperCase()}</option>)}
          </select>
          <button type="button" onClick={toggleTerrainExaggeration} aria-pressed={terrainEnhanced} disabled={!terrainAvailable} title={terrainAvailable ? "Adjust real terrain vertical exaggeration" : "Configure a valid Cesium ion token to enable real terrain relief"}>RELIEF SCALE {terrainAvailable ? (terrainEnhanced ? "1.35×" : "1.0×") : "LOCKED"}</button>
          <button type="button" onClick={toggleSatellites} aria-pressed={satellitesVisible}>LIVE SATELLITES {satellitesVisible ? "ON" : "OFF"} · {satelliteCount}</button>
        </div>

        {selectedSatellite && <aside className="stormx-globe-satellite" aria-live="polite">
          <button type="button" className="globe-satellite-close" onClick={() => setSelectedSatellite(null)} aria-label="Close satellite details">×</button>
          <strong>{selectedSatellite.name.toUpperCase()}</strong>
          <div className="globe-satellite-tag">NORAD ID {selectedSatellite.id} · LIVE TLE</div>
          <div className="stormx-globe-weather-grid">
            <div><span>ALTITUDE</span><b>{selectedSatellite.altitude_km.toFixed(1)} km</b></div>
            <div><span>VELOCITY</span><b>{selectedSatellite.velocity_km_s.toFixed(2)} km/s</b></div>
          </div>
          <small>Orbit propagated using SGP4. TLE epoch: {selectedSatellite.tle_epoch}</small>
        </aside>}

        <aside className="stormx-globe-weather" aria-live="polite">
          <strong>{selectedCity.name.toUpperCase()} / LIVE WEATHER</strong>
          {weatherLoading ? <div className="globe-weather-temp">LOADING</div> : weatherError ? <div className="city-error">{weatherError}</div> : weather ? <>
            <div className="globe-weather-temp">{weather.temperature_2m ?? "--"}°C</div>
            <div>FEELS LIKE {weather.apparent_temperature ?? "--"}°C</div>
            <div className="stormx-globe-weather-grid">
              <div><span>HUMIDITY</span><b>{weather.relative_humidity_2m ?? "--"}%</b></div>
              <div><span>WIND</span><b>{weather.wind_speed_10m ?? "--"} km/h</b></div>
              <div><span>PRESSURE</span><b>{weather.surface_pressure ?? "--"} hPa</b></div>
              <div><span>PRECIPITATION</span><b>{weather.precipitation ?? "--"} mm</b></div>
            </div>
            <small>STORMX FastAPI · Open-Meteo source · {weather.time ?? "Current observation"}</small>
          </> : <div className="city-error">Weather data unavailable.</div>}
        </aside>

        <div className="stormx-world-clock" aria-label="UTC and IST world clocks">
          <div className="world-clock-date">{utcDate}</div>
          <div className="world-clock-times">
            <div className="world-clock-item"><span className="world-clock-zone">UTC</span><span className="world-clock-time">{utcTime}</span></div>
            <div className="world-clock-divider" />
            <div className="world-clock-item"><span className="world-clock-zone">IST</span><span className="world-clock-time">{istTime}</span></div>
          </div>
          <div className="world-clock-day">{utcDay}</div>
        </div>
      </div>

      <div className="stormx-globe-caption">
        <span>GLOBAL 3D EARTH / WGS84</span>
        <span>IMAGERY: ESRI WORLD IMAGERY</span>
        <span>TERRAIN: {terrainLabel}</span>
        <span>SATELLITE TRACKING: {satelliteFeedStatus} · {satelliteCount} OBJECTS</span>
      </div>
    </div>
  );
}
