
"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { WebGPURenderer } from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

type StormRenderer = THREE.WebGLRenderer | WebGPURenderer;

const stormStats = [
  { label: "MAX SUSTAINED WIND", value: "165", unit: "kt", color: "text-rose-400" },
  { label: "CENTRAL PRESSURE", value: "915", unit: "hPa", color: "text-cyan-400" },
  { label: "MAXIMUM GUST", value: "200", unit: "kt", color: "text-amber-400" },
  { label: "EYE DIAMETER", value: "32", unit: "km", color: "text-violet-400" },
];

const atmosphericData = [
  { label: "WIND SPEED", value: "165 kt", percent: 92 },
  { label: "PRESSURE", value: "915 hPa", percent: 82 },
  { label: "RAINFALL", value: "85 mm/hr", percent: 75 },
  { label: "WIND SHEAR", value: "12 kt", percent: 30 },
  { label: "RELATIVE HUMIDITY", value: "92%", percent: 92 },
];

const timeline = ["-24H", "-18H", "-12H", "-06H", "NOW", "+06H", "+12H", "+18H", "+24H"];

export default function StormObservatory() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [rotationSpeed, setRotationSpeed] = useState(1);
  const [rendererMode, setRendererMode] = useState("INITIALIZING");

  const isPlayingRef = useRef(isPlaying);
  const rotationSpeedRef = useRef(rotationSpeed);

  isPlayingRef.current = isPlaying;
  rotationSpeedRef.current = rotationSpeed;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: StormRenderer | null = null;
    let controls: OrbitControls | null = null;
    let animationFrame = 0;
    let disposed = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#050c16");
    scene.fog = new THREE.FogExp2("#071522", 0.012);

    const camera = new THREE.PerspectiveCamera(
      43,
      mount.clientWidth / Math.max(mount.clientHeight, 1),
      0.1,
      500
    );

    camera.position.set(0, 8.5, 13.5);
    camera.lookAt(0, 0.4, 0);

    // Lighting
    scene.add(new THREE.AmbientLight("#a4c8e4", 1.45));

    const keyLight = new THREE.DirectionalLight("#c4eaff", 2.8);
    keyLight.position.set(-6, 10, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight("#168fd2", 45, 22);
    rimLight.position.set(2, 3, -5);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight("#36c8ff", 22, 10);
    coreLight.position.set(0, 1, 0);
    scene.add(coreLight);

    const stormGroup = new THREE.Group();
    scene.add(stormGroup);

    const cloudGroup = new THREE.Group();
    const bandGroup = new THREE.Group();
    const particleGroup = new THREE.Group();
    const outflowGroup = new THREE.Group();

    stormGroup.add(cloudGroup, bandGroup, particleGroup, outflowGroup);

    // Materials
    const eyeMaterial = new THREE.MeshBasicMaterial({
      color: "#010711",
    });

    const eyewallMaterial = new THREE.MeshStandardMaterial({
      color: "#a9d9ed",
      roughness: 0.95,
      metalness: 0,
      emissive: "#174b66",
      emissiveIntensity: 0.45,
    });

    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: "#c7e6f4",
      roughness: 1,
      metalness: 0,
      emissive: "#244d68",
      emissiveIntensity: 0.13,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });

    const highCloudMaterial = new THREE.MeshStandardMaterial({
      color: "#7eb6d5",
      roughness: 1,
      emissive: "#173c5b",
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });

    // Atmospheric reference grid
    const grid = new THREE.GridHelper(20, 40, "#1b5878", "#123047");
    grid.position.y = -0.2;
    grid.material.transparent = true;
    grid.material.opacity = 0.24;
    stormGroup.add(grid);

    // Concentric reference rings
    [2, 4, 6, 8].forEach((radius) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.009, 6, 160),
        new THREE.MeshBasicMaterial({
          color: "#286282",
          transparent: true,
          opacity: 0.34,
        })
      );

      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.17;
      stormGroup.add(ring);
    });

    // Cyclone eye
    const eye = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 64),
      eyeMaterial
    );
    eye.rotation.x = -Math.PI / 2;
    eye.position.y = 0.04;
    stormGroup.add(eye);

    const eyeRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.73, 0.045, 12, 100),
      new THREE.MeshBasicMaterial({
        color: "#4bd4ff",
        transparent: true,
        opacity: 0.9,
      })
    );
    eyeRim.rotation.x = Math.PI / 2;
    eyeRim.position.y = 0.12;
    stormGroup.add(eyeRim);

    // Primary eyewall
    const eyewall = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.30, 24, 160),
      eyewallMaterial
    );
    eyewall.rotation.x = Math.PI / 2;
    eyewall.position.y = 0.42;
    stormGroup.add(eyewall);

    // Secondary eyewall structure
    const secondaryWall = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.085, 14, 140),
      new THREE.MeshBasicMaterial({
        color: "#49a8d1",
        transparent: true,
        opacity: 0.42,
      })
    );
    secondaryWall.rotation.x = Math.PI / 2;
    secondaryWall.position.y = 0.22;
    stormGroup.add(secondaryWall);

    // Cloud field:
    // Irregular clusters instead of uniform concentric circles.
    const createCloudField = (
      count: number,
      minRadius: number,
      maxRadius: number,
      minSize: number,
      maxSize: number,
      baseHeight: number,
      material: THREE.Material,
      spiralInfluence: number
    ) => {
      const geometry = new THREE.SphereGeometry(1, 12, 9);
      const clouds = new THREE.InstancedMesh(
        geometry,
        material,
        count
      );

      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const angle = i * 2.399963 + (Math.random() - 0.5) * 0.5;

        const spiral = Math.sin(angle * 2.1) * spiralInfluence;
        const radius =
          minRadius +
          Math.random() * (maxRadius - minRadius) +
          spiral;

        const size =
          minSize + Math.random() * (maxSize - minSize);

        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        const height =
          baseHeight +
          Math.random() * 0.7 +
          Math.sin(angle * 1.4) * 0.22;

        dummy.position.set(x, height, z);

        dummy.rotation.set(
          Math.random() * 0.5,
          angle,
          Math.random() * 0.5
        );

        // Flattened cloud billows with varied proportions.
        dummy.scale.set(
          size * (1.2 + Math.random() * 0.8),
          size * (0.35 + Math.random() * 0.35),
          size * (0.8 + Math.random() * 0.6)
        );

        dummy.updateMatrix();
        clouds.setMatrixAt(i, dummy.matrix);

        const shade = 0.72 + Math.random() * 0.28;
        color.setRGB(shade * 0.9, shade * 0.97, shade);
        clouds.setColorAt(i, color);
      }

      clouds.instanceMatrix.needsUpdate = true;

      if (clouds.instanceColor) {
        clouds.instanceColor.needsUpdate = true;
      }

      cloudGroup.add(clouds);
    };

    // Inner-core clouds
    createCloudField(
      180, 1.2, 2.6, 0.18, 0.38, 0.45,
      cloudMaterial, 0.22
    );

    // Spiral cloud bands
    createCloudField(
      420, 2.2, 6.2, 0.20, 0.62, 0.38,
      cloudMaterial, 0.72
    );

    // High-level canopy
    createCloudField(
      210, 3.0, 6.8, 0.25, 0.55, 1.05,
      highCloudMaterial, 0.52
    );

    // Tall convective cloud towers around the eyewall
    createCloudField(
      100, 1.3, 2.1, 0.15, 0.35, 0.85,
      cloudMaterial, 0.16
    );

    // Spiral rainbands with varied radii and heights
    const createSpiralBand = (
      startAngle: number,
      radiusOffset: number,
      tubeRadius: number,
      material: THREE.Material,
      turns: number
    ) => {
      const points: THREE.Vector3[] = [];
      const segments = 260;

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const angle = startAngle + t * Math.PI * turns;

        const radius =
          1.75 +
          t * 4.9 +
          radiusOffset +
          Math.sin(angle * 2.7) * 0.12;

        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        const y =
          0.34 +
          Math.sin(angle * 1.35) * 0.12 +
          t * 0.25;

        points.push(new THREE.Vector3(x, y, z));
      }

      const curve = new THREE.CatmullRomCurve3(points);

      const geometry = new THREE.TubeGeometry(
        curve,
        segments,
        tubeRadius,
        7,
        false
      );

      bandGroup.add(new THREE.Mesh(geometry, material));
    };

    const brightBandMaterial = new THREE.MeshBasicMaterial({
      color: "#8ddfff",
      transparent: true,
      opacity: 0.47,
    });

    const faintBandMaterial = new THREE.MeshBasicMaterial({
      color: "#4c9fca",
      transparent: true,
      opacity: 0.25,
    });

    for (let i = 0; i < 7; i++) {
      createSpiralBand(
        (i * Math.PI * 2) / 7,
        i * 0.045,
        i % 2 === 0 ? 0.065 : 0.038,
        i % 2 === 0 ? brightBandMaterial : faintBandMaterial,
        4.1 + (i % 3) * 0.35
      );
    }

    // Upper-level atmospheric outflow
    for (let i = 0; i < 5; i++) {
      const points: THREE.Vector3[] = [];

      for (let j = 0; j <= 100; j++) {
        const t = j / 100;
        const angle = (i * Math.PI * 2) / 5 + t * Math.PI * 2.2;
        const radius = 2.9 + t * 4.1;

        points.push(
          new THREE.Vector3(
            Math.cos(angle) * radius,
            1.35 + Math.sin(t * Math.PI) * 0.42,
            Math.sin(angle) * radius
          )
        );
      }

      const curve = new THREE.CatmullRomCurve3(points);

      const outflow = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 100, 0.023, 5, false),
        new THREE.MeshBasicMaterial({
          color: "#67bfe5",
          transparent: true,
          opacity: 0.3,
        })
      );

      outflowGroup.add(outflow);
    }

    // Atmospheric wind particles
    const particleCount = 1800;
    const particlePositions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.5 + Math.random() * 6;

      particlePositions[i * 3] = Math.cos(angle) * radius;
      particlePositions[i * 3 + 1] = 0.25 + Math.random() * 1.2;
      particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
    }

    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(particlePositions, 3)
    );

    const particleMaterial = new THREE.PointsMaterial({
      color: "#8adfff",
      size: 0.038,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const particles = new THREE.Points(
      particleGeometry,
      particleMaterial
    );
    particleGroup.add(particles);

    // Atmospheric core glow
    const coreGlow = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.MeshBasicMaterial({
        color: "#1585b5",
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
      })
    );

    coreGlow.position.y = 0.65;
    coreGlow.scale.set(1.5, 0.5, 1.5);
    stormGroup.add(coreGlow);

    // Renderer initialization
    const initializeRenderer = async () => {
      try {
        let activeRenderer: StormRenderer | null = null;

        if ("gpu" in navigator) {
          const webgpuRenderer = new WebGPURenderer({
            antialias: true,
            alpha: false,
          });

          try {
            await webgpuRenderer.init();

            if (disposed) {
              webgpuRenderer.dispose();
              return;
            }

            activeRenderer = webgpuRenderer;
            setRendererMode("WEBGPU");
          } catch (error) {
            webgpuRenderer.dispose();
            console.warn("STORMX: WebGPU fallback activated.", error);
          }
        }

        if (!activeRenderer && !disposed) {
          activeRenderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: false,
          });

          setRendererMode("WEBGL");
        }

        if (disposed || !activeRenderer) {
          activeRenderer?.dispose();
          return;
        }

        renderer = activeRenderer;

        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio, 2)
        );

        renderer.setSize(
          mount.clientWidth,
          mount.clientHeight
        );

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        mount.appendChild(renderer.domElement);

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.enablePan = true;
        controls.minDistance = 7;
        controls.maxDistance = 23;
        controls.maxPolarAngle = Math.PI * 0.48;
        controls.target.set(0, 0.35, 0);
        controls.update();

        controlsRef.current = controls;

        const resizeObserver = new ResizeObserver(() => {
          if (disposed || !renderer) return;

          camera.aspect =
            mount.clientWidth / Math.max(mount.clientHeight, 1);

          camera.updateProjectionMatrix();

          renderer.setSize(
            mount.clientWidth,
            mount.clientHeight
          );
        });

        resizeObserver.observe(mount);

        const clock = new THREE.Clock();

        const animate = () => {
          if (disposed || !renderer) return;

          animationFrame = requestAnimationFrame(animate);

          const delta = Math.min(clock.getDelta(), 0.05);

          if (isPlayingRef.current) {
            const speed = rotationSpeedRef.current;

            stormGroup.rotation.y += delta * 0.12 * speed;
            cloudGroup.rotation.y += delta * 0.075 * speed;
            bandGroup.rotation.y += delta * 0.10 * speed;
            particleGroup.rotation.y -= delta * 0.15 * speed;
            outflowGroup.rotation.y += delta * 0.035 * speed;

            const pulse =
              1 + Math.sin(clock.elapsedTime * 1.2) * 0.025;

            coreGlow.scale.set(
              1.5 * pulse,
              0.5 * pulse,
              1.5 * pulse
            );
          }

          controls?.update();
          renderer.render(scene, camera);
        };

        animate();

        cleanupResize = () => resizeObserver.disconnect();
      } catch (error) {
        console.error("STORMX renderer initialization failed.", error);
        setRendererMode("ERROR");
      }
    };

    let cleanupResize = () => {};
    void initializeRenderer();

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrame);
      cleanupResize();

      controls?.dispose();
      controls = null;
      controlsRef.current = null;

      if (renderer) {
        renderer.dispose();

        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }

        renderer = null;
      }

      scene.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.Points ||
          object instanceof THREE.Line
        ) {
          object.geometry.dispose();

          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];

          materials.forEach((material) => material.dispose());
        }
      });

      scene.clear();
    };
  }, []);

  return (
    <section className="w-full space-y-3 text-slate-200">

      {/* TOP IDENTITY BAR */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/70 pb-4">
        <div>
          <p className="text-[10px] tracking-[0.32em] text-cyan-400">
            STORMX / METEOROLOGICAL INTELLIGENCE
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-wide text-white sm:text-2xl">
            CYCLONE INTELLIGENCE CENTRE
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Three-dimensional atmospheric analysis workstation
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-[10px] font-semibold tracking-widest text-amber-400">
            SIMULATION MODE
          </span>
          <span className="rounded border border-cyan-500/30 px-3 py-2 text-[10px] tracking-widest text-cyan-300">
            {rendererMode}
          </span>
        </div>
      </header>

      {/* STORM SUMMARY */}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {stormStats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-slate-800 bg-[#0a1522] p-3"
          >
            <p className="text-[9px] font-medium tracking-widest text-slate-500">
              {stat.label}
            </p>
            <div className="mt-1 flex items-baseline gap-1">
              <span className={`text-2xl font-bold ${stat.color}`}>
                {stat.value}
              </span>
              <span className="text-xs text-slate-500">
                {stat.unit}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* MAIN THREE-COLUMN WORKSTATION */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[220px_minmax(0,1fr)_245px]">

        {/* LEFT: STORM PROFILE */}
        <aside className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-[#091522] p-3">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-400">
              01 / STORM PROFILE
            </p>

            <div className="mt-4">
              <p className="text-[9px] text-slate-500">MODEL IDENTIFIER</p>
              <p className="mt-1 text-lg font-bold text-white">
                STX-001
              </p>
              <p className="text-[10px] text-amber-400">
                PROCEDURAL CYCLONE
              </p>
            </div>

            <div className="my-3 border-t border-slate-800" />

            {[
              ["Storm type", "TROPICAL"],
              ["Intensity", "CATEGORY 5*"],
              ["Origin", "SIMULATED"],
              ["Movement", "NW"],
              ["Speed", "14 kt"],
              ["Latitude", "18.50° N"],
              ["Longitude", "72.80° E"],
              ["Eye diameter", "32 km"],
              ["RMW", "24 km"],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-2 border-b border-slate-800/70 py-2"
              >
                <span className="text-[10px] text-slate-500">
                  {label}
                </span>
                <span className="text-[10px] font-semibold text-slate-300">
                  {value}
                </span>
              </div>
            ))}

            <p className="mt-3 text-[9px] leading-relaxed text-slate-600">
              *Illustrative intensity classification based on simulated wind.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#091522] p-3">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-400">
              02 / STORM STRUCTURE
            </p>

            {[
              ["Cyclone eye", "#4bd4ff"],
              ["Primary eyewall", "#a9d9ed"],
              ["Secondary eyewall", "#49a8d1"],
              ["Rainbands", "#8ddfff"],
              ["Cloud canopy", "#7eb6d5"],
              ["Wind particles", "#8adfff"],
            ].map(([label, color]) => (
              <div key={label} className="mt-3 flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="text-[10px] text-slate-400">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </aside>

        {/* CENTRE: 3D VIEWPORT */}
        <div className="min-w-0 space-y-3">
          <div className="overflow-hidden rounded-lg border border-slate-700 bg-[#050c16]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0a1724] px-3 py-3">
              <div>
                <p className="text-[10px] tracking-[0.22em] text-cyan-400">
                  03 / THREE-DIMENSIONAL DISPLAY
                </p>
                <p className="mt-1 text-sm font-semibold text-white">
                  Tropical Cyclone Structure
                </p>
              </div>

              <span className="text-[9px] tracking-widest text-slate-500">
                ORBITAL CAMERA / 3D
              </span>
            </div>

            <div className="relative">
              <div
                ref={mountRef}
                className="h-[440px] w-full sm:h-[540px] xl:h-[570px]"
              />

              <div className="pointer-events-none absolute left-3 top-3 space-y-1">
                <p className="text-[9px] tracking-widest text-cyan-400">
                  ATMOSPHERIC MODEL
                </p>
                <p className="text-[9px] text-slate-500">
                  PROCEDURAL / NOT LIVE DATA
                </p>
              </div>

              <div className="pointer-events-none absolute bottom-3 left-3 space-y-1">
                <p className="text-[9px] text-slate-500">
                  DRAG: ORBIT
                </p>
                <p className="text-[9px] text-slate-500">
                  SCROLL: ZOOM
                </p>
              </div>

              <div className="pointer-events-none absolute bottom-3 right-3 text-right">
                <p className="text-[9px] text-cyan-400">
                  STORMX 3D ENGINE
                </p>
                <p className="text-[9px] text-slate-500">
                  {rendererMode}
                </p>
              </div>
            </div>
          </div>

          {/* VIEW CONTROLS */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-[#091522] p-3">
            <button
              onClick={() => setIsPlaying((previous) => !previous)}
              className="rounded border border-cyan-500/50 px-4 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/10"
            >
              {isPlaying ? "PAUSE" : "PLAY"}
            </button>

            <label className="flex flex-1 items-center gap-2 text-[10px] text-slate-400">
              ROTATION
              <input
                type="range"
                min="0"
                max="3"
                step="0.1"
                value={rotationSpeed}
                onChange={(event) =>
                  setRotationSpeed(Number(event.target.value))
                }
                className="min-w-16 flex-1 accent-cyan-400"
              />
              <span className="w-8 text-cyan-300">
                {rotationSpeed.toFixed(1)}x
              </span>
            </label>

            <button
              onClick={() => controlsRef.current?.reset()}
              className="rounded border border-slate-700 px-3 py-2 text-[10px] text-slate-400 transition hover:border-cyan-500 hover:text-cyan-300"
            >
              RESET CAMERA
            </button>
          </div>
        </div>

        {/* RIGHT: METEOROLOGICAL DIAGNOSTICS */}
        <aside className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-[#091522] p-3">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-400">
              04 / WIND & PRESSURE
            </p>

            {atmosphericData.map((item) => (
              <div key={item.label} className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] tracking-wider text-slate-500">
                    {item.label}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-200">
                    {item.value}
                  </span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-700 to-cyan-300"
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#091522] p-3">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-400">
              05 / WIND RADII
            </p>

            {[
              ["34 KT", "180 km", "bg-cyan-400"],
              ["50 KT", "110 km", "bg-blue-400"],
              ["64 KT", "75 km", "bg-violet-400"],
            ].map(([label, value, color]) => (
              <div
                key={label}
                className="flex items-center justify-between border-b border-slate-800/70 py-3"
              >
                <span className="flex items-center gap-2 text-[10px] text-slate-400">
                  <span className={`h-2 w-2 rounded-full ${color}`} />
                  {label}
                </span>
                <span className="text-xs font-semibold text-white">
                  {value}
                </span>
              </div>
            ))}
            <p className="mt-2 text-[9px] text-slate-600">
              Illustrative radial values.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#091522] p-3">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-cyan-400">
              06 / ENVIRONMENT
            </p>

            {[
              ["Sea surface temperature", "29.5°C"],
              ["Relative humidity", "92%"],
              ["Vertical motion", "Rising"],
              ["Vorticity", "High"],
              ["Upper outflow", "Strong"],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-2 py-2"
              >
                <span className="text-[9px] text-slate-500">
                  {label}
                </span>
                <span className="text-[10px] font-medium text-slate-300">
                  {value}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* BOTTOM: TEMPORAL ANALYSIS */}
      <section className="rounded-lg border border-slate-800 bg-[#091522] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] tracking-[0.22em] text-cyan-400">
              07 / TEMPORAL ANALYSIS
            </p>
            <h3 className="mt-1 text-sm font-semibold text-white">
              Storm Evolution Timeline
            </h3>
          </div>
          <span className="text-[9px] tracking-widest text-amber-400">
            SIMULATED TIMESTEPS
          </span>
        </div>

        <div className="relative mt-6">
          <div className="absolute left-0 right-0 top-[5px] h-px bg-slate-700" />
          <div className="relative grid grid-cols-9 gap-1">
            {timeline.map((time, index) => (
              <div key={time} className="flex flex-col items-center gap-2">
                <span
                  className={`z-10 h-[11px] w-[11px] rounded-full border-2 ${
                    index === 4
                      ? "border-cyan-300 bg-cyan-400 shadow-[0_0_12px_#22d3ee]"
                      : "border-slate-600 bg-slate-900"
                  }`}
                />
                <span
                  className={`text-[8px] sm:text-[10px] ${
                    index === 4 ? "text-cyan-300" : "text-slate-500"
                  }`}
                >
                  {time}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-slate-800 pt-3 text-[9px] text-slate-500">
          <span>HISTORICAL RECONSTRUCTION: NOT CONNECTED</span>
          <span>FORECAST MODEL: NOT CONNECTED</span>
          <span>OBSERVATION FEED: NOT CONNECTED</span>
        </div>
      </section>

      {/* DATA PROVENANCE */}
      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.035] px-3 py-3">
        <span className="text-[9px] tracking-widest text-amber-400">
          SIMULATION / SYNTHETIC PARAMETERS
        </span>
        <span className="text-[9px] text-slate-500">
          NO VERIFIED LIVE METEOROLOGICAL OBSERVATIONS
        </span>
      </footer>
    </section>
  );
}
