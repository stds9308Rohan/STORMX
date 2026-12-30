
"use client";

import { divIcon } from "leaflet";
import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Tooltip,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";

const STORMX_API_BASE = (process.env.NEXT_PUBLIC_STORMX_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");

type City = {
  name: string;
  country: string;
  lat: number;
  lon: number;
};

type Weather = {
  temperature_2m: number;
  apparent_temperature: number;
  relative_humidity_2m: number;
  precipitation: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  surface_pressure: number;
  weather_code: number;
};

const cities: City[] = [
  { name: "Mumbai", country: "India", lat: 19.076, lon: 72.8777 },
  { name: "Delhi", country: "India", lat: 28.6139, lon: 77.209 },
  { name: "Bengaluru", country: "India", lat: 12.9716, lon: 77.5946 },
  { name: "Chennai", country: "India", lat: 13.0827, lon: 80.2707 },
  { name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198 },
  { name: "Bangkok", country: "Thailand", lat: 13.7563, lon: 100.5018 },
  { name: "Dubai", country: "UAE", lat: 25.2048, lon: 55.2708 },
  { name: "London", country: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  { name: "Paris", country: "France", lat: 48.8566, lon: 2.3522 },
  { name: "Berlin", country: "Germany", lat: 52.52, lon: 13.405 },
  { name: "New York", country: "USA", lat: 40.7128, lon: -74.006 },
  { name: "Los Angeles", country: "USA", lat: 34.0522, lon: -118.2437 },
  { name: "Toronto", country: "Canada", lat: 43.6532, lon: -79.3832 },
  { name: "Mexico City", country: "Mexico", lat: 19.4326, lon: -99.1332 },
  { name: "São Paulo", country: "Brazil", lat: -23.5505, lon: -46.6333 },
  { name: "Cape Town", country: "South Africa", lat: -33.9249, lon: 18.4241 },
  { name: "Nairobi", country: "Kenya", lat: -1.2921, lon: 36.8219 },
  { name: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093 },
  { name: "Auckland", country: "New Zealand", lat: -36.8509, lon: 174.7645 },
];

// Demonstration overlay geometry only.
// These are not current observed or forecast weather features.
const isobarOne: [number, number][] = [
  [42, -35], [45, -15], [43, 5], [35, 20],
  [23, 23], [13, 10], [12, -10], [20, -28], [32, -38], [42, -35],
];

const isobarTwo: [number, number][] = [
  [39, -30], [40, -12], [34, 7], [25, 16],
  [17, 12], [15, -5], [23, -23], [32, -31], [39, -30],
];

const coldFront: [number, number][] = [
  [55, -75], [48, -65], [40, -55], [31, -47],
  [22, -40], [12, -34], [3, -27],
];

const convergenceLine: [number, number][] = [
  [48, 45], [40, 55], [32, 65], [24, 76],
  [16, 87], [8, 98], [0, 108],
];

const warmFront: [number, number][] = [
  [12, -90], [18, -82], [24, -73], [29, -63],
  [34, -52], [39, -42],
];

const windVectors: [number, number][][] = [
  [[35, -15], [38, -10]],
  [[28, 5], [31, 10]],
  [[15, 45], [18, 50]],
  [[5, 70], [8, 75]],
  [[40, 110], [43, 115]],
  [[-15, 130], [-12, 135]],
  [[45, -120], [48, -115]],
  [[-25, -55], [-22, -50]],
];

// Tactical cursor icon
const tacticalCursorIcon = divIcon({
  className: "stormx-crosshair-icon",
  html: `
    <div class="stormx-crosshair">
      <span class="crosshair-ripple"></span>
      <span class="crosshair-ripple delayed"></span>
      <span class="crosshair-ring"></span>
      <span class="crosshair-horizontal"></span>
      <span class="crosshair-vertical"></span>
      <span class="crosshair-center"></span>
    </div>
  `,
  iconSize: [64, 64],
  iconAnchor: [32, 32],
});

function TacticalCursor() {
  const [position, setPosition] = useState<[number, number] | null>(null);

  useMapEvents({
    mousemove(event) {
      setPosition([event.latlng.lat, event.latlng.lng]);
    },
    mouseout() {
      setPosition(null);
    },
  });

  if (!position) return null;

  return (
    <Marker
      position={position}
      icon={tacticalCursorIcon}
      interactive={false}
      keyboard={false}
      zIndexOffset={3000}
    />
  );
}

function MapController({ city }: { city: City | null }) {
  const map = useMap();

  useEffect(() => {
    if (city) {
      map.flyTo([city.lat, city.lon], 6, { duration: 1.2 });
    }
  }, [city, map]);

  return null;
}

function CoordinateTracker({
  onChange,
}: {
  onChange: (lat: number, lon: number) => void;
}) {
  useMapEvents({
    mousemove(event) {
      onChange(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

function getWeatherDescription(code: number) {
  if (code === 0) return "Clear sky";
  if ([1, 2, 3].includes(code)) return "Partly cloudy / Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67].includes(code)) return "Rain";
  if ([71, 73, 75, 77].includes(code)) return "Snow";
  if ([80, 81, 82].includes(code)) return "Rain showers";
  if ([85, 86].includes(code)) return "Snow showers";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Condition unavailable";
}

export default function WeatherMap() {
  const [baseLayer, setBaseLayer] = useState<"map" | "satellite">("map");

  const [selectedCity, setSelectedCity] = useState<City | null>(cities[0]);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);

  // Existing meteorological layer controls
  const [showCities, setShowCities] = useState(true);
  const [showIsobars, setShowIsobars] = useState(true);
  const [showColdFront, setShowColdFront] = useState(true);
  const [showConvergence, setShowConvergence] = useState(true);
  const [showWarmFront, setShowWarmFront] = useState(true);
  const [showWind, setShowWind] = useState(true);
  const [showLegend, setShowLegend] = useState(false);

  // Expandable panels
  const [showLayerControls, setShowLayerControls] = useState(false);
  const [showCityPanel, setShowCityPanel] = useState(false);

  // 2D world clock
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

  // ==========================================
  // STORMX RECORDED SONAR AUDIO
  // ==========================================

  const [sonarEnabled, setSonarEnabled] = useState(false);
  const [sonarLoading, setSonarLoading] = useState(false);

  const sonarContextRef = useRef<AudioContext | null>(null);
  const sonarTimerRef = useRef<number | null>(null);

  async function toggleSonar() {
    // Turn sonar OFF
    if (sonarEnabled) {
      if (sonarTimerRef.current !== null) {
        window.clearInterval(sonarTimerRef.current);
        sonarTimerRef.current = null;
      }

      const context = sonarContextRef.current;
      sonarContextRef.current = null;

      setSonarEnabled(false);

      if (context && context.state !== "closed") {
        await context.close();
      }

      return;
    }

    // Prevent repeated activation while the audio is loading
    if (sonarLoading) return;

    setSonarLoading(true);

    let context: AudioContext | null = null;

    try {
      // Create audio context after the user's button interaction
      context = new window.AudioContext();
      sonarContextRef.current = context;

      await context.resume();

      // Load the cleaned recorded sonar sample from public/audio
      const response = await fetch("/audio/stormx-sonar-clean.wav");

      if (!response.ok) {
        throw new Error(
          "Sonar audio file could not be loaded. Check public/audio/stormx-sonar-clean.wav"
        );
      }

      const audioData = await response.arrayBuffer();
      const sonarBuffer = await context.decodeAudioData(audioData);

      if (context.state === "closed") {
        throw new Error("Sonar audio context was closed.");
      }

      if (context.state !== "running") {
        await context.resume();
      }

      // Play the actual recorded sonar sample
      const playSonar = (startTime: number) => {
        if (context!.state !== "running") return;

        const source = context!.createBufferSource();
        const volume = context!.createGain();

        source.buffer = sonarBuffer;

        // Playback volume: 40%
        volume.gain.value = 0.4;

        source.connect(volume);
        volume.connect(context!.destination);

        source.onended = () => {
          source.disconnect();
          volume.disconnect();
        };

        source.start(startTime);
      };

      // First recorded sonar ping
      let nextPingTime = context.currentTime + 0.05;
      playSonar(nextPingTime);

      // Next ping exactly 2 seconds later
      nextPingTime += 2;

      // Audio-clock scheduler
      sonarTimerRef.current = window.setInterval(() => {
        if (context!.state !== "running") return;

        const now = context!.currentTime;

        // Prevent accumulated pings after browser suspension
        if (nextPingTime < now - 0.1) {
          nextPingTime = now + 0.05;
        }

        // Schedule upcoming audio precisely
        while (nextPingTime < now + 0.12) {
          playSonar(nextPingTime);
          nextPingTime += 2;
        }
      }, 25);

      setSonarEnabled(true);
    } catch (error) {
      console.error("STORMX sonar error:", error);

      if (sonarTimerRef.current !== null) {
        window.clearInterval(sonarTimerRef.current);
        sonarTimerRef.current = null;
      }

      if (context && context.state !== "closed") {
        await context.close();
      }

      if (sonarContextRef.current === context) {
        sonarContextRef.current = null;
      }

      setSonarEnabled(false);
    } finally {
      setSonarLoading(false);
    }
  }

  // Release audio resources when component unmounts
  useEffect(() => {
    return () => {
      if (sonarTimerRef.current !== null) {
        window.clearInterval(sonarTimerRef.current);
        sonarTimerRef.current = null;
      }

      const context = sonarContextRef.current;
      sonarContextRef.current = null;

      if (context && context.state !== "closed") {
        void context.close();
      }
    };
  }, []);

  // ==========================================
  // WORLD CLOCK
  // ==========================================

  useEffect(() => {
    setCurrentTime(new Date());

    const clockInterval = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => window.clearInterval(clockInterval);
  }, []);

  const formatClock = (
    timeZone: string,
    options: Intl.DateTimeFormatOptions
  ) =>
    currentTime
      ? new Intl.DateTimeFormat("en-GB", {
          timeZone,
          ...options,
        }).format(currentTime)
      : "--";

  const utcDay = formatClock("UTC", { weekday: "long" });

  const utcDate = formatClock("UTC", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const utcTime = formatClock("UTC", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const istTime = formatClock("Asia/Kolkata", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const [coordinates, setCoordinates] = useState({ lat: 20, lon: 0 });

  // ==========================================
  // WEATHER DATA
  // ==========================================

  useEffect(() => {
    if (!selectedCity) return;

    const controller = new AbortController();

    async function loadWeather() {
      setLoading(true);
      setError("");
      setWeather(null);

      try {
        const params = new URLSearchParams({
          latitude: String(selectedCity!.lat),
          longitude: String(selectedCity!.lon),
          current: [
            "temperature_2m",
            "apparent_temperature",
            "relative_humidity_2m",
            "precipitation",
            "wind_speed_10m",
            "wind_direction_10m",
            "surface_pressure",
            "weather_code",
          ].join(","),
          timezone: "auto",
        });

        const response = await fetch(
          `${STORMX_API_BASE}/weather?${params}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("STORMX weather API unavailable");
        }

        const payload = await response.json();
        if (payload.status !== "success" || !payload.data?.current) {
          throw new Error("STORMX returned an invalid weather response");
        }

        setWeather(payload.data.current);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError("Unable to retrieve weather data.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadWeather();

    // Refresh the current model conditions periodically while this city is selected.
    const refreshInterval = window.setInterval(loadWeather, 5 * 60 * 1000);

    return () => {
      window.clearInterval(refreshInterval);
      controller.abort();
    };
  }, [selectedCity]);

  // ==========================================
  // CITY SEARCH
  // ==========================================

  async function searchCity() {
    const query = search.trim();
    if (!query) return;

    setSearching(true);
    setError("");

    try {
      let found: City | null = null;

      // Primary geocoder: Open-Meteo. No API key is required.
      const params = new URLSearchParams({
        name: query,
        count: "10",
        language: "en",
        format: "json",
      });
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error(`Open-Meteo geocoding returned HTTP ${response.status}`);
      }

      const result = await response.json();
      const candidates = Array.isArray(result.results) ? result.results : [];
      if (candidates.length) {
        // Prefer an exact case-insensitive name match; otherwise use the best-ranked result.
        const match =
          candidates.find((item: any) => String(item.name).toLowerCase() === query.toLowerCase()) ??
          candidates[0];
        found = {
          name: match.name,
          country: [match.admin1, match.country].filter(Boolean).join(", ") || "Unknown region",
          lat: match.latitude,
          lon: match.longitude,
        };
      }

      // Fallback geocoder for smaller towns/suburbs that may be absent from the primary index.
      if (!found) {
        const fallbackParams = new URLSearchParams({ q: query, limit: "8", lang: "en" });
        const fallbackResponse = await fetch(
          `https://photon.komoot.io/api/?${fallbackParams.toString()}`,
          { cache: "no-store" }
        );
        if (!fallbackResponse.ok) {
          throw new Error(`Fallback geocoder returned HTTP ${fallbackResponse.status}`);
        }
        const fallback = await fallbackResponse.json();
        const features = Array.isArray(fallback.features) ? fallback.features : [];
        const feature = features.find((item: any) =>
          Array.isArray(item.geometry?.coordinates) &&
          item.geometry.coordinates.length >= 2 &&
          Number.isFinite(item.geometry.coordinates[0]) &&
          Number.isFinite(item.geometry.coordinates[1])
        );

        if (feature) {
          const properties = feature.properties ?? {};
          found = {
            name: properties.name || properties.city || properties.locality || query,
            country: [properties.state, properties.country].filter(Boolean).join(", ") || "Unknown region",
            lat: feature.geometry.coordinates[1],
            lon: feature.geometry.coordinates[0],
          };
        }
      }

      if (!found) {
        setError(`No matching place found for "${query}". Try adding a district, state or country.`);
        return;
      }

      setSelectedCity(found);
      setShowCityPanel(true);
    } catch (err) {
      console.error("STORMX map geocoding failed:", err);
      setError(err instanceof Error ? err.message : "Place search service unavailable.");
    } finally {
      setSearching(false);
    }
  }

  const displayedCities =
    selectedCity &&
    !cities.some(
      (city) =>
        city.name === selectedCity.name &&
        city.lat === selectedCity.lat &&
        city.lon === selectedCity.lon
    )
      ? [...cities, selectedCity]
      : cities;

  return (
    <div className="stormx-map">

      <MapContainer
        center={[20, 0]}
        zoom={2}
        minZoom={2}
        maxZoom={12}
        scrollWheelZoom
        worldCopyJump
        style={{ height: "100%", width: "100%" }}
      >
        {baseLayer === "map" ? (
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        ) : (
          <>
            <TileLayer
              attribution='Tiles &copy; Esri — Sources: Esri, Maxar, Earthstar Geographics'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
            <TileLayer
              attribution='Labels &copy; CARTO'
              url="https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png"
              opacity={0.85}
            />
          </>
        )}

        <MapController city={selectedCity} />

        <CoordinateTracker
          onChange={(lat, lon) => setCoordinates({ lat, lon })}
        />

        <TacticalCursor />

        {showIsobars && (
          <>
            <Polyline
              positions={isobarOne}
              pathOptions={{
                color: "#e5ed00",
                weight: 2,
                dashArray: "7 5",
              }}
            >
              <Tooltip permanent direction="center">
                1012 hPa · DEMO
              </Tooltip>
            </Polyline>

            <Polyline
              positions={isobarTwo}
              pathOptions={{
                color: "#e5ed00",
                weight: 2,
                dashArray: "7 5",
              }}
            >
              <Tooltip permanent direction="center">
                1008 hPa · DEMO
              </Tooltip>
            </Polyline>
          </>
        )}

        {showColdFront && (
          <Polyline
            positions={coldFront}
            pathOptions={{ color: "#168bff", weight: 4 }}
          >
            <Tooltip permanent direction="center">
              COLD FRONT · DEMO
            </Tooltip>
          </Polyline>
        )}

        {showConvergence && (
          <Polyline
            positions={convergenceLine}
            pathOptions={{
              color: "#35d06f",
              weight: 4,
              dashArray: "8 5",
            }}
          >
            <Tooltip permanent direction="center">
              CONVERGENCE · DEMO
            </Tooltip>
          </Polyline>
        )}

        {showWarmFront && (
          <Polyline
            positions={warmFront}
            pathOptions={{ color: "#ffd23f", weight: 4 }}
          >
            <Tooltip permanent direction="center">
              WARM FRONT · DEMO
            </Tooltip>
          </Polyline>
        )}

        {showWind &&
          windVectors.map((vector, index) => (
            <Polyline
              key={`wind-${index}`}
              positions={vector}
              pathOptions={{
                color: "#f3f6fa",
                weight: 2,
                dashArray: "3 3",
              }}
            />
          ))}

        {showCities &&
          displayedCities.map((city, index) => (
            <CircleMarker
              key={`${city.name}-${city.lat}-${city.lon}-${index}`}
              center={[city.lat, city.lon]}
              radius={
                selectedCity?.lat === city.lat &&
                selectedCity?.lon === city.lon
                  ? 9
                  : 5
              }
              eventHandlers={{
                click: () => {
                  setSelectedCity(city);
                  setShowCityPanel(true);
                },
              }}
              pathOptions={{
                color:
                  selectedCity?.lat === city.lat &&
                  selectedCity?.lon === city.lon
                    ? "#ffcc45"
                    : "#ffffff",
                fillColor:
                  selectedCity?.lat === city.lat &&
                  selectedCity?.lon === city.lon
                    ? "#ffcc45"
                    : "#168bff",
                fillOpacity: 0.95,
                weight: 2,
              }}
            >
              <Tooltip>
                <strong>{city.name}</strong>
                <br />
                {city.country}
              </Tooltip>
            </CircleMarker>
          ))}
      </MapContainer>

      {/* Existing workstation label */}
      <div className="map-layer-label">
        STORMX / GLOBAL METEOROLOGICAL WORKSTATION
      </div>

      {/* TACTICAL RADAR SONAR CONTROL */}
      <button
        type="button"
        onClick={toggleSonar}
        disabled={sonarLoading}
        aria-pressed={sonarEnabled}
        style={{
          position: "absolute",
          top: "18px",
          right: "18px",
          zIndex: 1000,
          padding: "11px 16px",
          background: sonarEnabled
            ? "rgba(20, 75, 55, 0.95)"
            : "rgba(8, 19, 32, 0.95)",
          border: sonarEnabled
            ? "1px solid #35d06f"
            : "1px solid #426078",
          borderRadius: "5px",
          color: sonarEnabled ? "#5cff9b" : "#a9c4d8",
          fontFamily: "monospace",
          fontSize: "11px",
          fontWeight: 700,
          letterSpacing: "1.2px",
          cursor: sonarLoading ? "wait" : "pointer",
          opacity: sonarLoading ? 0.7 : 1,
          boxShadow: "0 4px 15px rgba(0,0,0,0.35)",
        }}
      >
        {sonarLoading
          ? "◌ LOADING SONAR..."
          : sonarEnabled
            ? "◉ SONAR SYSTEM: ON"
            : "◎ SONAR SYSTEM: OFF"}
      </button>

      {/* BASE MAP / LAYER CONTROL TOGGLE */}
      <button
        type="button"
        className="map-panel-toggle map-layer-toggle"
        onClick={() => setShowLayerControls(!showLayerControls)}
      >
        {showLayerControls ? "▼ MAP CONTROLS" : "▶ MAP CONTROLS"}
      </button>

      {/* Existing layer controls */}
      {showLayerControls && (
        <div className="weather-layer-controls">

          <div className="weather-layer-heading">BASE MAP</div>

          <button
            className={baseLayer === "map" ? "layer-active" : ""}
            onClick={() => setBaseLayer("map")}
          >
            ▣ GEOGRAPHICAL MAP
          </button>

          <button
            className={baseLayer === "satellite" ? "layer-active" : ""}
            onClick={() => setBaseLayer("satellite")}
          >
            ▣ SATELLITE IMAGERY
          </button>

          <div className="weather-layer-heading layer-heading-spaced">
            METEOROLOGICAL OVERLAYS
          </div>

          <button
            className={showIsobars ? "layer-active" : ""}
            onClick={() => setShowIsobars(!showIsobars)}
          >
            <span className="control-yellow">━━</span> ISOBARS
          </button>

          <button
            className={showColdFront ? "layer-active" : ""}
            onClick={() => setShowColdFront(!showColdFront)}
          >
            <span className="control-blue">━━</span> COLD FRONTS
          </button>

          <button
            className={showConvergence ? "layer-active" : ""}
            onClick={() => setShowConvergence(!showConvergence)}
          >
            <span className="control-green">┄┄</span> CONVERGENCE
          </button>

          <button
            className={showWarmFront ? "layer-active" : ""}
            onClick={() => setShowWarmFront(!showWarmFront)}
          >
            <span className="control-yellow">━━</span> WARM FRONTS
          </button>

          <button
            className={showWind ? "layer-active" : ""}
            onClick={() => setShowWind(!showWind)}
          >
            <span className="control-white">↗</span> WIND VECTORS
          </button>

          <div className="weather-layer-heading layer-heading-spaced">
            DISPLAY
          </div>

          <button
            className={showCities ? "layer-active" : ""}
            onClick={() => setShowCities(!showCities)}
          >
            {showCities ? "☑" : "☐"} CITY MARKERS
          </button>

          <button
            className={showLegend ? "layer-active" : ""}
            onClick={() => setShowLegend(!showLegend)}
          >
            {showLegend ? "☑" : "☐"} MAP LEGEND
          </button>

          <div className="weather-demo-warning">
            OVERLAYS: DEMONSTRATION GEOMETRY
          </div>

        </div>
      )}

      {/* Existing map legend */}
      {showLegend && (
        <div className="weather-map-legend">
          <div className="legend-title">MAP SYMBOLOGY</div>
          <div>
            <span className="legend-yellow">━━</span> Isobars / Warm front
          </div>
          <div>
            <span className="legend-blue">━━</span> Cold front
          </div>
          <div>
            <span className="legend-green">┄┄</span> Convergence line
          </div>
          <div>
            <span className="legend-white">↗</span> Wind vector
          </div>
          <div>
            <span className="legend-city">●</span> Reference city
          </div>
          <div className="legend-demo-note">
            DEMO OVERLAYS — NOT LIVE ANALYSIS
          </div>
        </div>
      )}

      {/* CITY INTELLIGENCE TOGGLE */}
      <button
        type="button"
        className="map-panel-toggle city-panel-toggle"
        onClick={() => setShowCityPanel(!showCityPanel)}
      >
        {showCityPanel ? "▼ CITY INTELLIGENCE" : "▶ CITY INTELLIGENCE"}
      </button>

      {/* City search and weather details */}
      {showCityPanel && (
        <div className="city-intelligence-container">

          <div className="city-search-panel">
            <div className="weather-layer-heading">
              GLOBAL CITY SEARCH
            </div>

            <div className="city-search-row">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") searchCity();
                }}
                placeholder="Search any city worldwide..."
              />

              <button onClick={searchCity} disabled={searching}>
                {searching ? "..." : "SEARCH"}
              </button>
            </div>

            <div className="city-search-note">
              20 REFERENCE CITIES / WORLDWIDE GEOCODING
            </div>
          </div>

          {selectedCity && (
            <div className="city-weather-panel">
              <div className="weather-layer-heading">
                CITY INTELLIGENCE
              </div>

              <h3>{selectedCity.name}</h3>

              <div className="city-country">
                {selectedCity.country}
              </div>

              <div className="city-coordinate">
                {selectedCity.lat.toFixed(3)}° / {selectedCity.lon.toFixed(3)}°
              </div>

              {loading && <p>RETRIEVING WEATHER DATA...</p>}
              {error && <p className="city-error">{error}</p>}

              {weather && (
                <>
                  <div className="city-temperature">
                    {weather.temperature_2m.toFixed(1)}°C
                  </div>

                  <div className="city-condition">
                    {getWeatherDescription(weather.weather_code)}
                  </div>

                  <div className="city-weather-grid">
                    <div>
                      <span>FEELS LIKE</span>
                      <strong>
                        {weather.apparent_temperature.toFixed(1)} °C
                      </strong>
                    </div>

                    <div>
                      <span>HUMIDITY</span>
                      <strong>
                        {weather.relative_humidity_2m} %
                      </strong>
                    </div>

                    <div>
                      <span>WIND SPEED</span>
                      <strong>{weather.wind_speed_10m} km/h</strong>
                    </div>

                    <div>
                      <span>WIND DIRECTION</span>
                      <strong>{weather.wind_direction_10m}°</strong>
                    </div>

                    <div>
                      <span>PRESSURE</span>
                      <strong>{weather.surface_pressure} hPa</strong>
                    </div>

                    <div>
                      <span>PRECIPITATION</span>
                      <strong>{weather.precipitation} mm</strong>
                    </div>
                  </div>

                  <div className="city-data-source">
                    OPEN-METEO API / MODEL DATA
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      )}

      {/* 2D WORLD CLOCK */}
      <div className="stormx-2d-world-clock">

        <div className="world-clock-date">
          {utcDate}
        </div>

        <div className="world-clock-times">

          <div className="world-clock-item">
            <span className="world-clock-zone">UTC</span>
            <span className="world-clock-time">{utcTime}</span>
          </div>

          <div className="world-clock-divider" />

          <div className="world-clock-item">
            <span className="world-clock-zone">IST</span>
            <span className="world-clock-time">{istTime}</span>
          </div>

        </div>

        <div className="world-clock-day">
          {utcDay}
        </div>

      </div>

      {/* Existing coordinate display */}
      <div className="map-coordinate-display">
        LAT {coordinates.lat.toFixed(3)}° / LON {coordinates.lon.toFixed(3)}°
      </div>

    </div>
  );
}
