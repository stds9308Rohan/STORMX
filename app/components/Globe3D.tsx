
"use client";

import { useEffect, useRef, useState } from "react";

export default function Globe3D() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);

  const [status, setStatus] = useState("INITIALIZING 3D ENGINE");
  const [error, setError] = useState("");

  // STORMX WORLD CLOCK
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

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

  useEffect(() => {
    let cancelled = false;

    async function initializeGlobe() {
      if (!containerRef.current) return;

      let viewer: any = null;

      try {
        // Cesium runtime assets
        (window as Window & { CESIUM_BASE_URL?: string })
          .CESIUM_BASE_URL = "/cesium/";

        // Load Cesium
        const Cesium = await import("cesium");

        if (cancelled || !containerRef.current) return;

        // Validate Cesium ion token
        const token = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN;

        if (!token) {
          throw new Error(
            "Cesium ion token missing. Check your .env.local file."
          );
        }

        // Connect Cesium ion
        Cesium.Ion.defaultAccessToken = token;

        // Load satellite imagery
        setStatus("LOADING SATELLITE IMAGERY");

        const imageryProvider =
          await Cesium.ArcGisMapServerImageryProvider.fromUrl(
            "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer"
          );

        if (cancelled || !containerRef.current) return;

        // Load real global elevation terrain
        setStatus("LOADING GLOBAL TERRAIN DATA");

        const terrainProvider =
          await Cesium.createWorldTerrainAsync({
            requestVertexNormals: true,
            requestWaterMask: true,
          });

        if (cancelled || !containerRef.current) return;

        // Initialize 3D Earth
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
          shouldAnimate: false,
          scene3DOnly: true,
        });

        viewer.scene.globe.enableLighting = true;
        viewer.scene.globe.showGroundAtmosphere = true;
        viewer.scene.globe.depthTestAgainstTerrain = true;

        viewer.scene.screenSpaceCameraController
          .enableCollisionDetection = true;

        // Initial global camera position
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(
            20,
            15,
            26000000
          ),
        });

        if (cancelled) {
          viewer.destroy();
          return;
        }

        viewerRef.current = viewer;

        setStatus("3D EARTH + TERRAIN ENGINE ONLINE");

      } catch (err) {
        console.error("STORMX Cesium initialization failed:", err);

        if (viewer && !viewer.isDestroyed()) {
          viewer.destroy();
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unknown initialization error"
        );

        setStatus("ENGINE INITIALIZATION FAILED");
      }
    }

    initializeGlobe();

    return () => {
      cancelled = true;

      if (
        viewerRef.current &&
        !viewerRef.current.isDestroyed()
      ) {
        viewerRef.current.destroy();
        viewerRef.current = null;
      }
    };
  }, []);

  function resetGlobe() {
    const viewer = viewerRef.current;

    if (!viewer || viewer.isDestroyed()) return;

    viewer.camera.flyHome(1.5);
  }

  return (
    <div className="stormx-globe-shell">

      <div className="stormx-globe-toolbar">

        <div className="globe-engine-status">
          <span className="globe-status-indicator" />
          {status}
        </div>

        <div className="globe-toolbar-actions">
          <button onClick={resetGlobe}>
            RESET VIEW
          </button>

          <span>3D / WGS84</span>
        </div>

      </div>

      {error && (
        <div className="globe-error">
          CESIUM ERROR: {error}
        </div>
      )}

      {/* Globe map area */}
      <div className="stormx-globe-map-area">

        {/* Original Cesium globe container */}
        <div
          ref={containerRef}
          className="stormx-globe-container"
          aria-label="Interactive three-dimensional Earth globe"
        />

        {/* STORMX World Clock */}
        <div
          className="stormx-world-clock"
          aria-label="UTC and IST world clocks"
        >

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

      </div>

      <div className="stormx-globe-caption">
        <span>GLOBAL GEOGRAPHICAL VIEW</span>
        <span>IMAGERY: ESRI WORLD IMAGERY</span>
        <span>TERRAIN: CESIUM WORLD TERRAIN</span>
      </div>

    </div>
  );
}
