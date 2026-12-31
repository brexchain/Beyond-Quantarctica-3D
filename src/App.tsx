/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Crown,
  Flag,
  Footprints,
  Globe2,
  LogOut,
  Map,
  Maximize2,
  Menu,
  Minimize2,
  Orbit,
  Pause,
  Plane,
  Play,
  RefreshCw,
  Scale,
  Sparkles,
  Sun,
  Sunrise,
  Truck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AdventureHud } from './components/AdventureHud';
import { AdventureVehicleModal } from './components/AdventureVehicleModal';
import { ControlDock } from './components/ControlDock';
import { ExitGameModal } from './components/ExitGameModal';
import { LandsBeyondModal } from './components/LandsBeyondModal';
import { LoadingSplash } from './components/LoadingSplash';
import { FpvCockpitOverlay } from './components/FpvCockpitOverlay';
import { GlassGlobeView } from './components/GlassGlobeView';
import { InspectorCard } from './components/InspectorCard';
import { MissionHud } from './components/MissionHud';
import { LiveCamGallery } from './components/LiveCamGallery';
import { OrbitalLabView } from './components/OrbitalLabView';
import { SphereCapView } from './components/SphereCapView';
import { StationWalkView } from './components/StationWalkView';
import { SteeringCircle } from './components/SteeringCircle';
import { SunriseSpinView } from './components/SunriseSpinView';
import { PLACE_LABELS, RESEARCH_STATIONS } from './data/antarcticaData';
import { getCountryVisual } from './data/countryFlags';
import { EARTH_OBLIQUITY_DEG, getTodayDayOfYear } from './data/astronomy';
import {
  ANTARCTIC_WILDLIFE_LAWS,
  LIVE_CAM_STATION_IDS,
  SCOTT_AMUNDSEN_STORY,
} from './data/polarStories';
import { AFRICA_LABELS } from './scene/africaContext';
import { getLandsBeyondLabels } from './data/landsBeyondData';
import { AE_LABELS } from './data/aeWorldData';
import type { UpgradeKey } from './data/adventureData';
import { PolarSceneController, type ProjectedLabel } from './scene/polarScene';
import { fetchAntarcticWeather } from './services/weatherService';
import {
  exitAppFullscreen,
  isCompactLandscape,
  isNativeFullscreen,
  requestAppFullscreen,
} from './utils/fullscreen';
import type {
  AdventureHudState,
  AppViewMode,
  CameraPreset,
  DockTab,
  GlassGlobeConfig,
  GlobeConfig,
  LayerVisibility,
  LiveCameraMode,
  OrbitalConfig,
  ProbeReading,
  ProjectedEnemyReticle,
  SceneConfig,
  SelectedFeature,
  StationWeather,
  SunriseSpinConfig,
  VehicleCameraMode,
  VehicleKind,
  VehicleTelemetry,
  WalkStationId,
  WildlifeIncident,
} from './types';

const CURRENT_MONTH = new Date().getMonth();
const TODAY_DOY = getTodayDayOfYear();
const NOW_UTC_HOUR = new Date().getUTCHours() + new Date().getUTCMinutes() / 60;
const MONTH_MID_DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];

const INITIAL_CONFIG: SceneConfig = {
  baseMode: 'bedrock',
  lighting: 'polar-day',
  layers: {
    winds: true,
    clouds: true,
    isobars: false,
    currents: true,
    seaIce: true,
    aurora: true,
    contours: true,
    graticule: true,
    labels: true,
    stationLabels: true,
    wireframe: false,
    traverses: true,
    tectonics: false,
    icebergs: true,
    transect: false,
    stations: true,
    subglacialLakes: true,
    wildlife: true,
    iceCores: false,
    africaContext: true,
    sunTerminator: false,
    landsBeyond: true,
  },
  month: CURRENT_MONTH,
  isLiveMode: true,
  windSpeedScale: 1.0,
  cloudOpacity: 0.42,
  verticalExaggeration: 0.9,
  explodeAmount: 0,
  iceOpacity: 1.0,
  transectAngleDeg: 110,
  liveCamera: 'vehicle-chase',
  isPlaying: true,
  dayOfYear: TODAY_DOY,
  utcHour: NOW_UTC_HOUR,
};

const INITIAL_ORBITAL_CONFIG: OrbitalConfig = {
  dayOfYear: TODAY_DOY,
  utcHour: NOW_UTC_HOUR,
  axialTiltDeg: EARTH_OBLIQUITY_DEG,
  exaggerateOrbit: true,
  showRays: true,
  showLabels: true,
  showMoonOrbit: true,
  showTerminatorGuides: true,
  showSpacetimeWell: true,
  showHelixMotion: false,
  isPlaying: true,
  speedMode: 'day',
  cameraPreset: 'overview',
  focusStationId: 'union-glacier',
};

const INITIAL_GLOBE_CONFIG: GlobeConfig = {
  dayOfYear: 355, // Start on Dec 21 Southern Summer so 24h Antarctic Midnight Sun pops immediately!
  utcHour: NOW_UTC_HOUR,
  axialTiltDeg: EARTH_OBLIQUITY_DEG,
  viewLevel: 'overview',
  npcId: 'union-glacier',
  isPlaying: true,
  spinSpeedHoursPerSec: 2.8,
  showRays: true,
  showSunPath: true,
  showRings: true,
  showLabels: true,
};

const INITIAL_SUNRISE_CONFIG: SunriseSpinConfig = {
  dayOfYear: 172, // Jun 21 Solstice preset
  utcHour: 4.32,  // ~04:19 UTC
  latDeg: 48.14,
  lonDeg: 11.58,
  locationId: 'munich',
  axialTiltDeg: EARTH_OBLIQUITY_DEG,
  isPlaying: true,
  animMode: 'day', // Day loop
  spinSpeedHoursPerSec: 1.6,
  yearLoopDaysPerSec: 28,
  showRays: true,
  showForces: true,
  showComparisonArcs: true,
  showBeamFootprint: true,
  showMoon: true,
  showPlanets: true,
  showPolarisNorth: true,
  showSouthStars: true,
  showSunHotspot: true,
  showAnalemma: true,
  showClimateOverlay: false,
  personWeightKg: 80,
  cameraPreset: 'gyro-horizon',
  horizonAzimuthDeg: 90,
  horizonFollowSun: true,
};

const INITIAL_GLASS_CONFIG: GlassGlobeConfig = {
  dayOfYear: 355,
  utcHour: NOW_UTC_HOUR,
  mode: 'vortex',
  cameraPreset: 'vortex-overview',
  vortexLookTarget: 'sun',
  isPlaying: true,
  speedScale: 1,
  axialTiltDeg: EARTH_OBLIQUITY_DEG,
  showConstellations: true,
  showSpeedLabels: true,
  showSunRays: true,
  showEquator: true,
  showTropics: true,
  showPolarCircles: true,
  showEquinoxPlane: true,
  showVortexFunnel: true,
  showVortexHelix: true,
};

const VEHICLE_CAM_MODES: { id: VehicleCameraMode; label: string; hint: string; relief: number }[] = [
  { id: 'fpv', label: 'FPV', hint: 'Cockpit', relief: 0.85 },
  { id: 'chase', label: 'Chase', hint: 'Follow Cam', relief: 1.3 },
  { id: 'orbit', label: 'Orbit', hint: 'Free Look', relief: 1.5 },
  { id: 'overview', label: 'Overview', hint: 'Aerial Map', relief: 2.35 },
];

const LIVE_CAM_TITLES: Record<Exclude<LiveCameraMode, 'manual'>, string> = {
  'orbit-recon': 'Orbit Recon',
  jetstream: 'Jetstream Chase',
  'ridge-run': 'Transantarctic Ridge Run',
  'station-cam': 'Station Ground Cam',
  'vehicle-chase': 'Expedition Vehicle',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<PolarSceneController | null>(null);
  const placeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const stationRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [viewMode, setViewMode] = useState<AppViewMode>('atlas');
  const [config, setConfig] = useState<SceneConfig>(INITIAL_CONFIG);
  const [globeConfig, setGlobeConfig] = useState<GlobeConfig>(INITIAL_GLOBE_CONFIG);
  const [orbitalConfig, setOrbitalConfig] = useState<OrbitalConfig>(INITIAL_ORBITAL_CONFIG);
  const [sunriseConfig, setSunriseConfig] = useState<SunriseSpinConfig>(INITIAL_SUNRISE_CONFIG);
  const [glassConfig, setGlassConfig] = useState<GlassGlobeConfig>(INITIAL_GLASS_CONFIG);
  const [walkStationId, setWalkStationId] = useState<WalkStationId>('troll');
  const [storyOpen, setStoryOpen] = useState(false);
  const [liveCamsOpen, setLiveCamsOpen] = useState(false);
  const [isLandsBeyondOpen, setIsLandsBeyondOpen] = useState(false);
  const [selectedLandsBeyondId, setSelectedLandsBeyondId] = useState<string | null>(null);
  const [rupesTreeMode, setRupesTreeMode] = useState(false);
  const [secondDomeVisible, setSecondDomeVisible] = useState(true);
  const [wildlifeCitation, setWildlifeCitation] = useState<WildlifeIncident | null>(null);
  const [activeTab, setActiveTab] = useState<DockTab>('layers');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' && (window.innerWidth < 768 || isCompactLandscape())
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscapePhone, setIsLandscapePhone] = useState<boolean>(() => isCompactLandscape());
  const [showNavInGame, setShowNavInGame] = useState(false);
  const userPinnedFullscreenRef = useRef(false);
  const prevLandscapeRef = useRef<boolean>(isCompactLandscape());
  const [probe, setProbe] = useState<ProbeReading | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<SelectedFeature | null>(null);
  const [weatherByStation, setWeatherByStation] = useState<Record<string, StationWeather>>({});
  const [weatherSource, setWeatherSource] = useState<'loading' | 'live' | 'climatology'>('loading');
  const [contextLost, setContextLost] = useState(false);
  const [diskSide, setDiskSide] = useState<'south' | 'north'>('south');
  const [aeDayOfYear, setAeDayOfYear] = useState<number>(172); // Jun 21 default solstice
  const [aeUtcHour, setAeUtcHour] = useState<number>(NOW_UTC_HOUR);
  const [aeShowTerminator, setAeShowTerminator] = useState<boolean>(true);
  const [aePlayingSun, setAePlayingSun] = useState<boolean>(true);
  const [adventureActive, setAdventureActive] = useState<boolean>(false);
  const [adventureVehiclePickerOpen, setAdventureVehiclePickerOpen] = useState<boolean>(true);
  const [selectedAdventureVehicle, setSelectedAdventureVehicle] = useState<VehicleKind>('twin-otter');
  const [adventureHud, setAdventureHud] = useState<AdventureHudState | null>(null);
  const [enemyReticles, setEnemyReticles] = useState<ProjectedEnemyReticle[]>([]);
  const [exitMenuOpen, setExitMenuOpen] = useState<boolean>(false);
  const [sceneLoading, setSceneLoading] = useState<boolean>(true);
  const [loadProgress, setLoadProgress] = useState<number>(14);
  const [loadStage, setLoadStage] = useState<string>('Initializing WebGL Polar Engine…');
  const adventureActiveRef = useRef<boolean>(false);
  const hasBootstrappedDeceptionRef = useRef<boolean>(false);
  const latestConfigRef = useRef<SceneConfig>(INITIAL_CONFIG);
  const viewModeRef = useRef<AppViewMode>('atlas');
  useEffect(() => {
    adventureActiveRef.current = adventureActive;
  }, [adventureActive]);
  useEffect(() => {
    latestConfigRef.current = config;
  }, [config]);
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);
  const [vehicle, setVehicle] = useState<VehicleTelemetry>({
    active: true,
    kind: 'twin-otter',
    cameraMode: 'chase',
    lat: -62.976,
    lon: -60.675,
    headingDeg: 45,
    speedDisplay: '0 km/h',
    speedValue: 0,
    speedUnit: 'km/h',
    altitudeM: 700,
    zone: 'Ice Sheet',
    distanceFromPoleKm: 1138,
    pitchDeg: 0,
    rollDeg: 0,
    ambientTempC: -22,
    windSpeedMs: 8.5,
    windDirDeg: 140,
    iceThicknessM: 1850,
    solarElevDeg: 14.2,
    nearestStationName: 'Union Glacier',
    nearestStationDistKm: 0,
    nearestStationBearingDeg: 0,
    nearestPenguinDistM: null,
    wildlifeHits: 0,
    isOuterWorld: false,
    outerRegionName: null,
    mission: {
      active: false,
      completed: false,
      totalRelics: 8,
      carryingIds: [],
      deliveredIds: [],
      elapsedSec: 0,
      bestTimeSec: null,
      boostRemainingSec: 0,
      nearestTargetLabel: 'Hyperborea (Sun-Compass)',
      nearestTargetDistKm: 0,
      nearestTargetBearingDeg: 0,
      nearestTargetIsHome: false,
      nearestTargetColor: '#f59e0b',
      lastEventText: null,
      lastEventTs: 0,
    },
  });
  const vehicleActiveRef = useRef(false);
  const vehicleKindRef = useRef<VehicleKind>('snowcat');
  const vehicleCamRef = useRef<VehicleCameraMode>('chase');
  const selectedStationRef = useRef<string | null>(null);
  useEffect(() => {
    vehicleActiveRef.current = vehicle.active;
    vehicleKindRef.current = vehicle.kind;
    vehicleCamRef.current = vehicle.cameraMode;
  }, [vehicle.active, vehicle.kind, vehicle.cameraMode]);
  useEffect(() => {
    selectedStationRef.current = selectedFeature?.kind === 'station' ? selectedFeature.id : null;
  }, [selectedFeature]);

  // Keep fullscreen state synced with native Fullscreen API and auto-enter wide mode on phone rotation
  useEffect(() => {
    const onFsChange = () => {
      const nativeActive = isNativeFullscreen();
      if (nativeActive) {
        setIsFullscreen(true);
      } else if (!userPinnedFullscreenRef.current && !isCompactLandscape()) {
        setIsFullscreen(false);
      }
    };

    const onOrientationOrResize = () => {
      const nowLandscape = isCompactLandscape();
      setIsLandscapePhone(nowLandscape);
      if (nowLandscape && !prevLandscapeRef.current) {
        // User turned phone sideways -> auto enter wide/fullscreen mode & collapse heavy dock
        setIsFullscreen(true);
        setDockCollapsed(true);
        void requestAppFullscreen(false);
      } else if (!nowLandscape && prevLandscapeRef.current && !userPinnedFullscreenRef.current) {
        // Returned to portrait -> leave automatic wide mode
        if (!isNativeFullscreen()) {
          setIsFullscreen(false);
        }
      }
      prevLandscapeRef.current = nowLandscape;
    };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('resize', onOrientationOrResize);
    window.addEventListener('orientationchange', onOrientationOrResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('resize', onOrientationOrResize);
      window.removeEventListener('orientationchange', onOrientationOrResize);
    };
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      userPinnedFullscreenRef.current = next;
      if (next) {
        setDockCollapsed(true);
        const preferLandscape = window.innerWidth < 900;
        void requestAppFullscreen(preferLandscape);
      } else {
        void exitAppFullscreen();
      }
      return next;
    });
  }, []);

  const handleLabelsProject = useCallback(
    (places: ProjectedLabel[], stations: ProjectedLabel[]) => {
      for (let i = 0; i < places.length; i++) {
        const p = places[i];
        const el = placeRefs.current[p.id];
        if (!el) continue;
        if (p.visible) {
          el.style.opacity = '1';
          el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        } else {
          el.style.opacity = '0';
        }
      }
      for (let i = 0; i < stations.length; i++) {
        const s = stations[i];
        const el = stationRefs.current[s.id];
        if (!el) continue;
        if (s.visible) {
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${(s.y - 10).toFixed(1)}px, 0) translate(-50%, -100%)`;
        } else {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        }
      }
    },
    []
  );

  // Mount Three.js Polar Atlas scene when in 'atlas' mode (cleanly disposed when switching to Orbital Lab)
  useEffect(() => {
    if (viewMode !== 'atlas') return;
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;
    let timerId = 0;
    let hideTimerId = 0;

    setSceneLoading(true);
    setLoadProgress(16);
    setLoadStage('Initializing Antarctic Polar Engine…');

    // Yield one painted frame so LoadingSplash (goal, controls & tips) renders immediately before WebGL build.
    rafId = window.requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const controller = new PolarSceneController(container, latestConfigRef.current, {
          onHoverProbe: (reading) => setProbe(reading),
          onSelectFeature: (feat) => setSelectedFeature(feat),
          onLabelsProject: handleLabelsProject,
          onLiveCameraCancelled: () =>
            setConfig((prev) =>
              prev.liveCamera === 'manual' ? prev : { ...prev, liveCamera: 'manual' }
            ),
          onVehicleTelemetry: (tel) => setVehicle(tel),
          onVehicleCameraCancelled: () =>
            setConfig((prev) =>
              prev.liveCamera === 'vehicle-chase' ? { ...prev, liveCamera: 'manual' } : prev
            ),
          onWildlifeIncident: (incident) => setWildlifeCitation(incident),
          onSelectLandsBeyond: (fid) => {
            setSelectedLandsBeyondId(fid);
            setIsLandsBeyondOpen(true);
          },
          onDiskSideChange: (side) => setDiskSide(side),
          onAeOrbitalTick: (hour) => setAeUtcHour(hour),
          onAdventureTelemetry: (hud, reticles) => {
            setAdventureHud(hud);
            setEnemyReticles(reticles);
          },
          onLoadProgress: (pct, stage) => {
            setLoadProgress(pct);
            setLoadStage(stage);
          },
          onContextLost: () => setContextLost(true),
        });
        controllerRef.current = controller;
        if (Object.keys(weatherByStation).length > 0) {
          controller.setLiveWeather(weatherByStation);
        }
        if (!hasBootstrappedDeceptionRef.current) {
          hasBootstrappedDeceptionRef.current = true;
          controller.spawnAtDeceptionIsland('twin-otter');
        }
        setLoadProgress(100);
        setLoadStage('Ready at Deception Island!');
        hideTimerId = window.setTimeout(() => {
          if (!cancelled) setSceneLoading(false);
        }, 320);
      }, 16);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.clearTimeout(hideTimerId);
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, handleLabelsProject]);

  useEffect(() => {
    controllerRef.current?.applyConfig(config);
  }, [config]);

  useEffect(() => {
    controllerRef.current?.setAeState({
      dayOfYear: aeDayOfYear,
      showTerminator: aeShowTerminator,
      showSunMoon: true,
      playSun: aePlayingSun,
    });
  }, [aeDayOfYear, aeShowTerminator, aePlayingSun]);

  const loadWeather = useCallback(async (month: number, tryLive: boolean) => {
    if (!tryLive) {
      const { getClimatologyWeather } = await import('./data/antarcticaData');
      const map: Record<string, StationWeather> = {};
      for (const st of RESEARCH_STATIONS) {
        map[st.id] = getClimatologyWeather(st, month);
      }
      setWeatherByStation(map);
      setWeatherSource('climatology');
      controllerRef.current?.setLiveWeather(map);
      return;
    }

    const res = await fetchAntarcticWeather(month);
    setWeatherByStation(res.weatherByStation);
    setWeatherSource(res.source);
    controllerRef.current?.setLiveWeather(res.weatherByStation);
  }, []);

  useEffect(() => {
    void loadWeather(config.month, config.isLiveMode);
  }, [config.month, config.isLiveMode, loadWeather]);

  useEffect(() => {
    const mapAction = (
      key: string
    ): 'forward' | 'backward' | 'left' | 'right' | 'boost' | 'up' | 'down' | null => {
      const k = key.toLowerCase();
      if (k === 'w' || key === 'ArrowUp') return 'forward';
      if (k === 's' || key === 'ArrowDown') return 'backward';
      if (k === 'a' || key === 'ArrowLeft') return 'left';
      if (k === 'd' || key === 'ArrowRight') return 'right';
      if (key === 'Shift') return 'boost';
      if (k === 'e' && !adventureActiveRef.current) return 'up';
      if (key === 'PageUp') return 'up';
      if (k === 'q' || key === 'PageDown') return 'down';
      return null;
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
      if (viewModeRef.current !== 'atlas') return;

      const moveAct = mapAction(ev.key);
      if (moveAct) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
          ev.preventDefault();
        }
        // Pressing WASD automatically spawns the expedition vehicle in FPV if not yet active
        if (!vehicleActiveRef.current && (moveAct === 'forward' || moveAct === 'backward' || moveAct === 'left' || moveAct === 'right')) {
          const targetSt = selectedStationRef.current
            ? RESEARCH_STATIONS.find((s) => s.id === selectedStationRef.current)
            : RESEARCH_STATIONS.find((s) => s.id === 'union-glacier');
          controllerRef.current?.setVehicleActive(true, targetSt?.lat, targetSt?.lon);
          setConfig((prev) => ({ ...prev, liveCamera: 'vehicle-chase', verticalExaggeration: 0.85 }));
        }
        controllerRef.current?.setVehicleInput(moveAct, true);
        return;
      }

      if (ev.key === 'v' || ev.key === 'V') {
        if (!vehicleActiveRef.current) return;
        const nextKind: VehicleKind = vehicleKindRef.current === 'snowcat' ? 'twin-otter' : 'snowcat';
        controllerRef.current?.setVehicleKind(nextKind);
      } else if (ev.key === 'c' || ev.key === 'C') {
        if (!vehicleActiveRef.current) return;
        const order: VehicleCameraMode[] = ['fpv', 'chase', 'orbit', 'overview'];
        const idx = order.indexOf(vehicleCamRef.current);
        const nextCam = order[(idx + 1) % order.length];
        const preset = VEHICLE_CAM_MODES.find((m) => m.id === nextCam);
        controllerRef.current?.setVehicleCameraMode(nextCam);
        setConfig((prev) => ({
          ...prev,
          liveCamera: nextCam === 'orbit' ? 'manual' : 'vehicle-chase',
          verticalExaggeration: preset ? preset.relief : prev.verticalExaggeration,
        }));
      } else if ((ev.key === 'e' || ev.key === 'E') && adventureActiveRef.current) {
        ev.preventDefault();
        controllerRef.current?.fireAdventureMissiles();
      } else if (ev.key === 'f' || ev.key === 'F') {
        controllerRef.current?.flipDisk();
      } else if (ev.key === 'h' || ev.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (ev.key === 'r' || ev.key === 'R') {
        controllerRef.current?.setLiveCameraMode('manual');
        setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
        controllerRef.current?.setCameraPreset('oblique');
      } else if (ev.key === ' ') {
        ev.preventDefault();
        if (adventureActiveRef.current) {
          controllerRef.current?.fireAdventureLaser();
        } else {
          setConfig((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
        }
      } else if (ev.key === 'Escape') {
        setSelectedFeature(null);
        controllerRef.current?.setSelectedFeature(null);
        controllerRef.current?.setLiveCameraMode('manual');
        setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      const moveAct = mapAction(ev.key);
      if (moveAct) {
        controllerRef.current?.setVehicleInput(moveAct, false);
      }
    };

    const onBlur = () => {
      (['forward', 'backward', 'left', 'right', 'boost', 'up', 'down'] as const).forEach((a) =>
        controllerRef.current?.setVehicleInput(a, false)
      );
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleUpdateConfig = useCallback((patch: Partial<SceneConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (typeof patch.month === 'number' && typeof patch.dayOfYear !== 'number') {
        next.dayOfYear = MONTH_MID_DOY[patch.month] ?? prev.dayOfYear;
      }
      return next;
    });
  }, []);

  const handleUpdateOrbitalConfig = useCallback((patch: Partial<OrbitalConfig>) => {
    setOrbitalConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateGlobeConfig = useCallback((patch: Partial<GlobeConfig>) => {
    setGlobeConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateSunriseConfig = useCallback((patch: Partial<SunriseSpinConfig>) => {
    setSunriseConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateGlassConfig = useCallback((patch: Partial<GlassGlobeConfig>) => {
    setGlassConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleOpenGlassGlobe = useCallback(() => {
    setGlassConfig((prev) => ({
      ...prev,
      dayOfYear:
        viewMode === 'globe'
          ? globeConfig.dayOfYear
          : viewMode === 'orbital'
            ? orbitalConfig.dayOfYear
            : viewMode === 'sunrise'
              ? sunriseConfig.dayOfYear
              : config.dayOfYear,
    }));
    setViewMode('glass-globe');
  }, [viewMode, config.dayOfYear, globeConfig.dayOfYear, orbitalConfig.dayOfYear, sunriseConfig.dayOfYear]);

  const handleOpenSunrise = useCallback(() => {
    setViewMode('sunrise');
  }, []);

  const handleOpenGlobe = useCallback(() => {
    setGlobeConfig((prev) => ({
      ...prev,
      dayOfYear:
        viewMode === 'orbital'
          ? orbitalConfig.dayOfYear
          : viewMode === 'sunrise'
            ? sunriseConfig.dayOfYear
            : config.dayOfYear,
      utcHour:
        viewMode === 'orbital'
          ? orbitalConfig.utcHour
          : viewMode === 'sunrise'
            ? sunriseConfig.utcHour
            : config.utcHour,
    }));
    setViewMode('globe');
  }, [viewMode, config.dayOfYear, config.utcHour, orbitalConfig.dayOfYear, orbitalConfig.utcHour, sunriseConfig.dayOfYear, sunriseConfig.utcHour]);

  const handleOpenOrbitalLab = useCallback(() => {
    setOrbitalConfig((prev) => ({
      ...prev,
      dayOfYear:
        viewMode === 'globe'
          ? globeConfig.dayOfYear
          : viewMode === 'sunrise'
            ? sunriseConfig.dayOfYear
            : config.dayOfYear,
      utcHour:
        viewMode === 'globe'
          ? globeConfig.utcHour
          : viewMode === 'sunrise'
            ? sunriseConfig.utcHour
            : config.utcHour,
      focusStationId:
        selectedFeature?.kind === 'station' ? selectedFeature.id : prev.focusStationId,
    }));
    setViewMode('orbital');
  }, [viewMode, config.dayOfYear, config.utcHour, globeConfig.dayOfYear, globeConfig.utcHour, sunriseConfig.dayOfYear, sunriseConfig.utcHour, selectedFeature]);

  const handleOpenAtlas = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      dayOfYear:
        viewMode === 'globe'
          ? globeConfig.dayOfYear
          : viewMode === 'sunrise'
            ? sunriseConfig.dayOfYear
            : orbitalConfig.dayOfYear,
      utcHour:
        viewMode === 'globe'
          ? globeConfig.utcHour
          : viewMode === 'sunrise'
            ? sunriseConfig.utcHour
            : orbitalConfig.utcHour,
      liveCamera: 'manual',
    }));
    setViewMode('atlas');
  }, [viewMode, globeConfig.dayOfYear, globeConfig.utcHour, orbitalConfig.dayOfYear, orbitalConfig.utcHour, sunriseConfig.dayOfYear, sunriseConfig.utcHour]);

  const handleOpenStationWalk = useCallback((stationId?: WalkStationId) => {
    if (stationId) {
      setWalkStationId(stationId);
    } else if (selectedFeature?.kind === 'station') {
      setWalkStationId(selectedFeature.id);
    }
    setViewMode('station-walk');
  }, [selectedFeature]);

  const handleToggleLayer = useCallback((key: keyof LayerVisibility) => {
    setConfig((prev) => ({
      ...prev,
      layers: { ...prev.layers, [key]: !prev.layers[key] },
    }));
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    controllerRef.current?.setLiveCameraMode('manual');
    setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
    controllerRef.current?.setCameraPreset(preset);
  }, []);

  const handleLiveCamera = useCallback((mode: LiveCameraMode) => {
    controllerRef.current?.setLiveCameraMode(mode);
    setConfig((prev) => ({ ...prev, liveCamera: mode }));
  }, []);

  const handleSelectStation = useCallback(
    (stationId: string) => {
      const st = RESEARCH_STATIONS.find((s) => s.id === stationId);
      if (!st) return;
      const feat: SelectedFeature = { kind: 'station', id: stationId };
      setSelectedFeature(feat);
      controllerRef.current?.setSelectedFeature(feat);
      // Keep active flight/chase or vehicle picker intact when inspecting station details.
      if (adventureActiveRef.current || adventureVehiclePickerOpen || vehicle.active) {
        return;
      }
      controllerRef.current?.setLiveCameraMode('manual');
      setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
      controllerRef.current?.flyToLatLon(st.lat, st.lon);
    },
    [adventureVehiclePickerOpen, vehicle.active]
  );

  const handleEnterStationCam = useCallback((stationId: string) => {
    const feat: SelectedFeature = { kind: 'station', id: stationId };
    setSelectedFeature(feat);
    controllerRef.current?.setSelectedFeature(feat);
    controllerRef.current?.setLiveCameraMode('station-cam');
    setConfig((prev) => ({ ...prev, liveCamera: 'station-cam' }));
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedFeature(null);
    controllerRef.current?.setSelectedFeature(null);
  }, []);

  const handleFocusCoords = useCallback((lat: number, lon: number) => {
    controllerRef.current?.setLiveCameraMode('manual');
    setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
    controllerRef.current?.flyToLatLon(lat, lon);
  }, []);

  const handleCloseupCoords = useCallback((lat: number, lon: number) => {
    controllerRef.current?.setLiveCameraMode('manual');
    setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
    controllerRef.current?.flyCloseToFeature(lat, lon, 1.35);
  }, []);

  const handleResetLive = useCallback(() => {
    const now = new Date();
    setConfig((prev) => ({
      ...prev,
      month: now.getMonth(),
      dayOfYear: getTodayDayOfYear(now),
      utcHour: now.getUTCHours() + now.getUTCMinutes() / 60,
      isLiveMode: true,
    }));
  }, []);

  const handleStartVehicle = useCallback(() => {
    const st = selectedStationRef.current
      ? RESEARCH_STATIONS.find((s) => s.id === selectedStationRef.current)
      : RESEARCH_STATIONS.find((s) => s.id === 'union-glacier');
    userPinnedFullscreenRef.current = true;
    setIsFullscreen(true);
    setDockCollapsed(true);
    setShowNavInGame(false);
    void requestAppFullscreen(window.innerWidth < 1024);
    controllerRef.current?.setVehicleActive(true, st?.lat, st?.lon);
    setConfig((prev) => ({ ...prev, liveCamera: 'vehicle-chase', verticalExaggeration: 0.85 }));
  }, []);

  const handleStartVehicleWithKind = useCallback((kind: VehicleKind) => {
    const st = selectedStationRef.current
      ? RESEARCH_STATIONS.find((s) => s.id === selectedStationRef.current)
      : RESEARCH_STATIONS.find((s) => s.id === 'union-glacier');
    userPinnedFullscreenRef.current = true;
    setIsFullscreen(true);
    setDockCollapsed(true);
    setShowNavInGame(false);
    void requestAppFullscreen(window.innerWidth < 1024);
    controllerRef.current?.setVehicleKind(kind);
    controllerRef.current?.setVehicleActive(true, st?.lat, st?.lon);
    setConfig((prev) => ({ ...prev, liveCamera: 'vehicle-chase', verticalExaggeration: 0.85 }));
  }, []);

  const handleExitVehicle = useCallback(() => {
    userPinnedFullscreenRef.current = false;
    setIsFullscreen(false);
    void exitAppFullscreen();
    setExitMenuOpen(false);
    setShowNavInGame(false);
    setAdventureActive(false);
    setAdventureVehiclePickerOpen(false);
    setEnemyReticles([]);
    controllerRef.current?.setAdventureActive(false);
    controllerRef.current?.setVehicleActive(false);
    setConfig((prev) => ({ ...prev, liveCamera: 'manual' }));
  }, []);

  const handleLaunchAdventure = useCallback(() => {
    setViewMode('atlas');
    setWildlifeCitation(null);
    setStoryOpen(false);
    setLiveCamsOpen(false);
    setIsLandsBeyondOpen(false);
    setDockCollapsed(true);
    setShowNavInGame(false);
    setAdventureActive(false);
    setAdventureVehiclePickerOpen(true);
    setConfig((prev) => ({
      ...prev,
      liveCamera: 'vehicle-chase',
      verticalExaggeration: 0.9,
      layers: { ...prev.layers, landsBeyond: true },
    }));
    controllerRef.current?.spawnAtDeceptionIsland(selectedAdventureVehicle);
  }, [selectedAdventureVehicle]);

  const handleSelectAdventureVehicleKind = useCallback((kind: VehicleKind) => {
    setSelectedAdventureVehicle(kind);
    controllerRef.current?.spawnAtDeceptionIsland(kind);
  }, []);

  const handleConfirmAdventureStart = useCallback(() => {
    setAdventureVehiclePickerOpen(false);
    setAdventureActive(true);
    userPinnedFullscreenRef.current = true;
    setIsFullscreen(true);
    setDockCollapsed(true);
    setShowNavInGame(false);
    void requestAppFullscreen(window.innerWidth < 1024);
    setConfig((prev) => ({
      ...prev,
      liveCamera: 'vehicle-chase',
      verticalExaggeration: 0.9,
      layers: { ...prev.layers, landsBeyond: true },
    }));
    controllerRef.current?.setAdventureActive(true, selectedAdventureVehicle);
  }, [selectedAdventureVehicle]);

  const handleCancelAdventurePicker = useCallback(() => {
    setAdventureVehiclePickerOpen(false);
  }, []);

  const handleExitAdventure = useCallback(() => {
    setExitMenuOpen(true);
  }, []);

  const handleExitToAtlas = useCallback(() => {
    handleExitVehicle();
    controllerRef.current?.setCameraPreset('oblique');
  }, [handleExitVehicle]);

  const handleRespawnDeception = useCallback(() => {
    setExitMenuOpen(false);
    controllerRef.current?.spawnAtDeceptionIsland(vehicle.kind);
    setConfig((prev) => ({ ...prev, liveCamera: 'vehicle-chase' }));
  }, [vehicle.kind]);

  const handleModalSwitchVehicle = useCallback(
    (kind: VehicleKind) => {
      setSelectedAdventureVehicle(kind);
      controllerRef.current?.setVehicleKind(kind);
      setExitMenuOpen(false);
    },
    []
  );

  const handleFireLaser = useCallback(() => {
    controllerRef.current?.fireAdventureLaser();
  }, []);

  const handleFireMissiles = useCallback(() => {
    controllerRef.current?.fireAdventureMissiles();
  }, []);

  const handlePurchaseUpgrade = useCallback((key: UpgradeKey) => {
    controllerRef.current?.purchaseAdventureUpgrade(key);
  }, []);

  const handleAdvanceDialogue = useCallback(() => {
    controllerRef.current?.advanceAdventureDialogue();
  }, []);

  const handleToggleAdventureMute = useCallback(() => {
    controllerRef.current?.toggleAdventureMute();
  }, []);

  const handleResetAdventure = useCallback(() => {
    controllerRef.current?.resetAdventureProgress();
  }, []);

  const handleSwitchVehicle = useCallback((kind: VehicleKind) => {
    controllerRef.current?.setVehicleKind(kind);
  }, []);

  const handleSetVehicleCam = useCallback((mode: VehicleCameraMode) => {
    const preset = VEHICLE_CAM_MODES.find((m) => m.id === mode);
    controllerRef.current?.setVehicleCameraMode(mode);
    setConfig((prev) => ({
      ...prev,
      liveCamera: mode === 'orbit' ? 'manual' : 'vehicle-chase',
      verticalExaggeration: preset ? preset.relief : prev.verticalExaggeration,
    }));
  }, []);

  const handleVehicleAnalog = useCallback((throttle: number, steer: number) => {
    controllerRef.current?.setVehicleAnalog(throttle, steer);
  }, []);

  const handleVehicleBoost = useCallback((active: boolean) => {
    controllerRef.current?.setVehicleInput('boost', active);
  }, []);

  const handleVehicleAltitude = useCallback((dir: 'up' | 'down', active: boolean) => {
    controllerRef.current?.setVehicleInput(dir, active);
  }, []);

  const handleSpawnPenguins = useCallback(() => {
    controllerRef.current?.spawnPenguinHuddleNearVehicle();
  }, []);

  const handleStartRelicMission = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      layers: { ...prev.layers, landsBeyond: true },
    }));
    controllerRef.current?.startRelicMission();
  }, []);

  const handleLaunchRelicQuest = useCallback(() => {
    const st = RESEARCH_STATIONS.find((s) => s.id === 'union-glacier');
    userPinnedFullscreenRef.current = true;
    setIsFullscreen(true);
    setDockCollapsed(true);
    setShowNavInGame(false);
    void requestAppFullscreen(window.innerWidth < 1024);
    setConfig((prev) => ({
      ...prev,
      liveCamera: 'vehicle-chase',
      verticalExaggeration: 0.9,
      layers: { ...prev.layers, landsBeyond: true },
    }));
    controllerRef.current?.setVehicleKind('twin-otter');
    controllerRef.current?.setVehicleActive(true, st?.lat, st?.lon);
    controllerRef.current?.setVehicleCameraMode('chase');
    controllerRef.current?.startRelicMission();
  }, []);

  const handleWarpMorrisStrait = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      layers: { ...prev.layers, landsBeyond: true },
    }));
    controllerRef.current?.warpVehicleToMorrisStrait();
  }, []);

  const handleWarpHome = useCallback(() => {
    controllerRef.current?.warpVehicleToUnionGlacier();
  }, []);

  const activeStation =
    selectedFeature?.kind === 'station'
      ? RESEARCH_STATIONS.find((s) => s.id === selectedFeature.id)
      : undefined;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#070c15]">
      {viewMode === 'atlas' ? (
        <div ref={mountRef} className="w-full h-full" />
      ) : viewMode === 'globe' ? (
        <SphereCapView config={globeConfig} onUpdateConfig={handleUpdateGlobeConfig} />
      ) : viewMode === 'orbital' ? (
        <OrbitalLabView config={orbitalConfig} onUpdateConfig={handleUpdateOrbitalConfig} />
      ) : viewMode === 'sunrise' ? (
        <SunriseSpinView config={sunriseConfig} onUpdateConfig={handleUpdateSunriseConfig} />
      ) : viewMode === 'station-walk' ? (
        <StationWalkView
          stationId={walkStationId}
          onSelectStation={setWalkStationId}
          weatherByStation={weatherByStation}
          onContextLost={() => setContextLost(true)}
          onExit={handleOpenAtlas}
        />
      ) : (
        <GlassGlobeView config={glassConfig} onUpdateConfig={handleUpdateGlassConfig} />
      )}

      {/* Crisp Projected Cartographic Place-Name & Station Labels (direct DOM transforms, 60fps zero re-render) */}
      {viewMode === 'atlas' && (
        <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
          {PLACE_LABELS.map((pl) => {
            const styleClass =
              pl.tier === 'continent'
                ? 'text-[9px] font-semibold tracking-[0.16em] text-slate-200/70 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]'
                : pl.tier === 'region'
                  ? 'text-[8px] font-medium tracking-[0.12em] text-sky-100/62 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
                  : pl.tier === 'sea'
                    ? 'text-[8px] italic font-medium tracking-[0.1em] text-sky-300/55 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
                    : 'text-[8px] font-mono text-amber-200/72 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]';
            return (
              <div
                key={pl.id}
                ref={(el) => {
                  placeRefs.current[pl.id] = el;
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute top-0 left-0 whitespace-nowrap transition-opacity duration-150 ${styleClass}`}
              >
                {pl.text}
              </div>
            );
          })}

          {AFRICA_LABELS.map((al) => {
            const styleClass =
              al.tier === 'africa-country'
                ? 'text-[9px] font-semibold tracking-[0.14em] text-amber-200/82 drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)]'
                : al.tier === 'africa-city'
                  ? 'text-[8px] font-mono font-medium text-amber-100 bg-[#1a1308]/88 border border-amber-400/50 px-1 py-0.25 rounded'
                  : al.tier === 'rim-cue'
                    ? 'text-[7.5px] font-mono text-slate-300/70 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
                    : 'text-[8px] italic font-medium tracking-[0.06em] text-sky-200/70 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]';
            return (
              <div
                key={al.id}
                ref={(el) => {
                  placeRefs.current[al.id] = el;
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute top-0 left-0 whitespace-nowrap transition-opacity duration-150 ${styleClass}`}
              >
                {al.text}
              </div>
            );
          })}

          {getLandsBeyondLabels().map((lb) => {
            const styleClass =
              lb.tier === 'major'
                ? 'text-[9px] font-semibold tracking-[0.14em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
                : lb.tier === 'boundary'
                  ? 'text-[8px] italic font-medium tracking-[0.12em] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]'
                  : 'text-[8px] font-medium tracking-[0.1em] uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]';
            return (
              <div
                key={lb.id}
                ref={(el) => {
                  placeRefs.current[lb.id] = el;
                }}
                style={{
                  opacity: 0,
                  willChange: 'transform, opacity',
                  color: lb.tier === 'boundary' ? '#bae6fd' : lb.accentColor,
                }}
                className={`absolute top-0 left-0 whitespace-nowrap transition-opacity duration-150 ${styleClass}`}
              >
                {lb.text}
              </div>
            );
          })}

          {AE_LABELS.map((al) => {
            const styleClass =
              al.tier === 'continent'
                ? 'text-[8.5px] font-semibold tracking-[0.14em] text-amber-50/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]'
                : al.tier === 'mountain'
                  ? 'text-[7.5px] font-medium tracking-[0.06em] text-sky-200/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
                  : al.tier === 'circle'
                    ? 'text-[7px] font-mono tracking-[0.12em] text-amber-300/80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
                    : 'text-[7.5px] italic tracking-[0.12em] text-sky-300/72 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]';
            return (
              <div
                key={al.id}
                ref={(el) => {
                  placeRefs.current[al.id] = el;
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute top-0 left-0 whitespace-nowrap transition-opacity duration-150 ${styleClass}`}
              >
                {al.text}
              </div>
            );
          })}

          {RESEARCH_STATIONS.map((st) => {
            const isSel = selectedFeature?.kind === 'station' && selectedFeature.id === st.id;
            const hasLiveCam = LIVE_CAM_STATION_IDS.has(st.id);
            const cv = getCountryVisual(st.country);
            const labelStyle = isSel
              ? 'bg-amber-400 text-slate-950 shadow-lg text-[8.5px] px-1.5 py-0.5 z-[15]'
              : hasLiveCam
                ? 'bg-[#07111e]/88 text-slate-100 border border-emerald-400/45 hover:border-emerald-300 hover:text-white hover:z-20 text-[8.5px] px-1.5 py-0.5'
                : st.type === 'Camp'
                  ? 'bg-[#1a1008]/80 text-orange-100/90 border border-orange-400/35 hover:border-orange-300 hover:z-20 text-[7.5px] px-1 py-px'
                  : st.type === 'Seasonal'
                    ? 'bg-[#07111d]/78 text-sky-100/85 border border-sky-400/30 hover:border-sky-300 hover:z-20 text-[7.5px] px-1 py-px'
                    : 'bg-[#070d19]/78 text-slate-100/88 border border-slate-600/40 hover:border-amber-400/60 hover:z-20 text-[7.5px] px-1 py-px';
            return (
              <button
                key={st.id}
                type="button"
                ref={(el) => {
                  stationRefs.current[st.id] = el;
                }}
                onClick={() => handleSelectStation(st.id)}
                title={`${cv.flag} ${st.name} (${st.country}) · ${st.elevationM} m · Est. ${st.established}${hasLiveCam ? ' — Click for details & Live Cam' : ' — Click for research details'}`}
                style={{
                  opacity: 0,
                  pointerEvents: 'none',
                  willChange: 'transform, opacity',
                  borderLeftColor: isSel ? undefined : cv.cssPrimary,
                  borderLeftWidth: isSel ? undefined : 2,
                }}
                className={`absolute top-0 left-0 whitespace-nowrap inline-flex items-center gap-1 rounded font-mono font-medium cursor-pointer transition-colors ${labelStyle}`}
              >
                <span aria-hidden="true" className="leading-none">{cv.flag}</span>
                <span>{st.shortName}</span>
                <span
                  className={`text-[6.5px] font-normal tracking-tight ${
                    isSel ? 'text-slate-900/80' : 'text-slate-300/80'
                  }`}
                >
                  {st.elevationM}m · {st.established}
                </span>
                {hasLiveCam && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1 rounded text-[6.5px] font-bold leading-tight ${
                      isSel
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-emerald-500/22 text-emerald-300 border border-emerald-400/35'
                    }`}
                  >
                    <Video className="w-1.5 h-1.5" />
                    CAM
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Responsive Top Header (mobile-friendly full tab visibility + compact horizontal vehicle rows) */}
      <header className="fixed top-2 sm:top-3 inset-x-0 z-20 px-2 sm:px-4 pointer-events-none flex flex-col gap-1.5">
        {/* Top Navigation Row (auto-collapsed while driving/flying unless Menu is toggled) */}
        {(!vehicle.active || showNavInGame) && (
          <div className="flex flex-col lg:flex-row lg:items-center gap-1.5 lg:gap-2.5 pointer-events-auto max-w-full">
            {/* Title + Fullscreen / Widescreen button */}
            <div className="flex items-center justify-between lg:justify-start gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-base lg:text-lg font-semibold tracking-tight text-slate-50 leading-tight whitespace-nowrap drop-shadow">
                  Quantarctica 3D
                </h1>
                {viewMode === 'atlas' && !isFullscreen && !isLandscapePhone && (
                  <span className="hidden xl:inline text-[10px] font-mono text-slate-400 whitespace-nowrap">
                    · {weatherSource === 'live' ? 'Live Open-Meteo' : weatherSource === 'loading' ? 'Syncing' : 'Climatology'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {vehicle.active && (
                  <button
                    type="button"
                    onClick={() => setShowNavInGame(false)}
                    className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-600/75 text-[10.5px] font-medium text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Hide
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLaunchAdventure}
                  title="Play Crown of the Two Skies — 3D action adventure across both realms"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-200 text-[10.5px] font-bold shadow transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>Play Adventure</span>
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.flipDisk()}
                  title="Flip disk 180° between South Polar Atlas and North-Polar AE projection (F)"
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[10.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    diskSide === 'north'
                      ? 'bg-amber-400/22 border-amber-300/55 text-amber-200 hover:bg-amber-400/32'
                      : 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/28'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>{diskSide === 'north' ? 'South Polar' : 'Flip Disk'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLandsBeyondOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-cyan-500/18 border border-cyan-400/40 text-cyan-200 text-[10.5px] font-semibold hover:bg-cyan-500/28 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>Lands Beyond</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  title={isFullscreen ? 'Exit fullscreen widescreen mode' : 'Enter fullscreen widescreen mode'}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-semibold border shadow transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                    isFullscreen
                      ? 'bg-sky-400 text-slate-950 border-sky-200'
                      : 'bg-[#09101e]/94 hover:bg-slate-800 text-sky-200 border-sky-400/50'
                  }`}
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                </button>
              </div>
            </div>

            {/* All 6 Mode Tabs: 3x2 compact grid on vertical mobile so EVERY tab is visible, single row on sm+ */}
            <nav
              aria-label="Application views"
              className="grid grid-cols-3 sm:flex sm:flex-nowrap sm:items-center gap-0.5 p-0.5 rounded-md bg-[#09101e]/94 border border-slate-700/75 shadow-lg w-full sm:w-fit max-w-full sm:overflow-x-auto no-scrollbar"
            >
              <button
                type="button"
                onClick={handleOpenAtlas}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[10.5px] sm:text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'atlas'
                    ? 'bg-sky-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Map className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">Atlas</span>
                <span className="hidden sm:inline">Polar Atlas</span>
              </button>
              <button
                type="button"
                onClick={handleOpenGlobe}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[10.5px] sm:text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'globe'
                    ? 'bg-emerald-400 text-slate-950 font-semibold'
                    : 'text-emerald-200 hover:text-white'
                }`}
              >
                <Globe2 className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">3D Sphere</span>
                <span className="hidden sm:inline">3D Sphere & NPC</span>
              </button>
              <button
                type="button"
                onClick={handleOpenOrbitalLab}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[10.5px] sm:text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'orbital'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-amber-200 hover:text-white'
                }`}
              >
                <Orbit className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">Orbit</span>
                <span className="hidden sm:inline">Spacetime & Orbit</span>
              </button>
              <button
                type="button"
                onClick={handleOpenSunrise}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[10.5px] sm:text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'sunrise'
                    ? 'bg-rose-400 text-slate-950 font-semibold'
                    : 'text-rose-200 hover:text-white'
                }`}
              >
                <Sunrise className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">Sunrise</span>
                <span className="hidden sm:inline">Sunrise & Spin</span>
              </button>
              <button
                type="button"
                onClick={handleOpenGlassGlobe}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[10.5px] sm:text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'glass-globe'
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'text-cyan-200 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">Glass</span>
                <span className="hidden sm:inline">Glass Globe</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenStationWalk()}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[10.5px] sm:text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'station-walk'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-amber-200 hover:text-white'
                }`}
              >
                <Footprints className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">Walk</span>
                <span className="hidden sm:inline">Station Walk</span>
              </button>
            </nav>
          </div>
        )}

        {viewMode === 'atlas' && !vehicle.active && !isFullscreen && !isLandscapePhone && (
          <p className="hidden sm:block text-[10.5px] font-mono text-slate-400 -mt-0.5">
            South Polar Stereographic · 54°S–90°S + Southern Africa ·{' '}
            {weatherSource === 'live'
              ? 'Live Open-Meteo'
              : weatherSource === 'loading'
                ? 'Syncing weather'
                : 'Seasonal climatology'}
          </p>
        )}

        {viewMode === 'atlas' && !vehicle.active ? (
          /* Quick Launch Bar: horizontal compact row on mobile, vertical sidebar on desktop */
          <div className="flex flex-row flex-wrap lg:flex-col items-center lg:items-stretch gap-1 lg:gap-1.5 lg:w-[162px] pointer-events-auto">
            <button
              type="button"
              onClick={() => setLiveCamsOpen(true)}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-emerald-600/88 hover:bg-emerald-500 text-white border border-emerald-400/60 text-[10.5px] sm:text-[11px] font-medium shadow-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Cams (16)</span>
              <span className="hidden sm:inline">Live Cams (16)</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartVehicleWithKind('snowcat')}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-red-600/90 hover:bg-red-500 text-white border border-red-400/70 text-[10.5px] sm:text-[11px] font-semibold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Snowcat</span>
              <span className="hidden sm:inline">Drive Snowcat</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartVehicleWithKind('twin-otter')}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-[#0c1a2e]/92 hover:bg-slate-800 text-sky-200 border border-sky-400/50 text-[10.5px] sm:text-[11px] font-semibold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plane className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Twin Otter</span>
              <span className="hidden sm:inline">Fly Twin Otter</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchAdventure}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 border border-amber-100/90 text-[10.5px] sm:text-[11px] font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Crown of the Two Skies: Lasers, homing rainbow missiles, coins, upgrades & bosses across both worlds!"
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Crown Quest</span>
              <span className="hidden sm:inline">Crown Adventure</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchRelicQuest}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-amber-500/90 hover:bg-amber-400 text-slate-950 border border-amber-200/80 text-[10.5px] sm:text-[11px] font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Collect 8 relics from the outer islands and bring them back to Union Glacier!"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Relic Quest</span>
              <span className="hidden sm:inline">Relic Quest</span>
            </button>
            <button
              type="button"
              onClick={() => setStoryOpen((v) => !v)}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                storyOpen
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-[#09101e]/92 hover:bg-slate-800 text-amber-200 border-amber-400/40'
              }`}
            >
              <Flag className="w-3.5 h-3.5 shrink-0" />
              1911 Race
            </button>
          </div>
        ) : viewMode === 'atlas' ? (
          /* ACTIVE VEHICLE HUD: Two ultra-compact horizontal rows stacked one below the other */
          <div className="pointer-events-auto flex flex-col gap-1 w-fit max-w-full bg-[#09101e]/88 backdrop-blur-sm border border-slate-700/80 rounded-lg p-1.5 shadow-2xl">
            {/* Horizontal Row 1: Menu toggle · Active Vehicle switch · Live Telemetry · Fullscreen · Red Exit */}
            <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNavInGame((v) => !v)}
                  title="Show or hide top app navigation"
                  aria-label="Toggle navigation menu"
                  className={`flex items-center gap-1 px-1.5 py-1 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                    showNavInGame
                      ? 'bg-slate-200 text-slate-950 border-white'
                      : 'bg-slate-800/90 text-slate-200 border-slate-600/70 hover:text-white'
                  }`}
                >
                  <Menu className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Menu</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchVehicle('snowcat')}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    vehicle.kind === 'snowcat'
                      ? 'bg-red-500 text-white shadow'
                      : 'bg-slate-800/85 text-slate-300 hover:text-white'
                  }`}
                >
                  <Truck className="w-3 h-3 shrink-0" />
                  Snowcat
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchVehicle('twin-otter')}
                  className={`flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    vehicle.kind === 'twin-otter'
                      ? 'bg-red-500 text-white shadow'
                      : 'bg-slate-800/85 text-slate-300 hover:text-white'
                  }`}
                >
                  <Plane className="w-3 h-3 shrink-0" />
                  Twin Otter
                </button>
              </div>

              <div className="hidden md:flex items-center gap-2 font-mono tabular-nums text-[10px] text-slate-200 px-2 border-x border-slate-700/80 shrink-0">
                <span className="flex items-center gap-0.5 text-amber-300">
                  <Compass className="w-3 h-3" />
                  {String(vehicle.headingDeg).padStart(3, '0')}°
                </span>
                <span className="text-sky-300">{vehicle.speedDisplay}</span>
                <span className="text-slate-300">{vehicle.altitudeM.toLocaleString()} m</span>
                <span className="text-slate-400">{vehicle.zone}</span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className={`p-1 rounded border transition-colors cursor-pointer ${
                    isFullscreen
                      ? 'bg-sky-400 text-slate-950 border-sky-200'
                      : 'bg-slate-800/90 text-sky-300 border-slate-600/70 hover:text-white'
                  }`}
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setExitMenuOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] shadow-md border border-red-300 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
                  title="Open Pause & Exit Options"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit</span>
                </button>
              </div>
            </div>

            {/* Horizontal Row 2 directly below Row 1: Camera Views + Wireframe/Labels + Penguins */}
            <div className="flex items-center gap-1 pt-1 border-t border-slate-800/90 overflow-x-auto no-scrollbar">
              {VEHICLE_CAM_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSetVehicleCam(m.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors border whitespace-nowrap shrink-0 ${
                    vehicle.cameraMode === m.id
                      ? 'bg-sky-400 text-slate-950 border-sky-300 font-bold'
                      : 'bg-slate-900/90 text-slate-300 border-slate-700/70 hover:text-white hover:border-slate-500'
                  }`}
                  title={m.hint}
                >
                  {m.label}
                </button>
              ))}
              <span className="h-3.5 w-px bg-slate-700/80 mx-0.5 shrink-0" />
              <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900/70 border border-slate-700/70 text-[9.5px] font-mono text-slate-200 cursor-pointer select-none whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={config.layers.wireframe}
                  onChange={() => handleToggleLayer('wireframe')}
                  className="accent-sky-400 w-3 h-3 rounded cursor-pointer"
                />
                Wire
              </label>
              <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900/70 border border-slate-700/70 text-[9.5px] font-mono text-slate-200 cursor-pointer select-none whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={config.layers.stationLabels}
                  onChange={() => handleToggleLayer('stationLabels')}
                  className="accent-amber-400 w-3 h-3 rounded cursor-pointer"
                />
                Labels
              </label>
              <button
                type="button"
                onClick={handleSpawnPenguins}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/45 text-[9.5px] font-mono text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
                title="Summon 14 dancing penguins ahead of the vehicle"
              >
                <Users className="w-3 h-3" />
                Penguins
              </button>
            </div>
          </div>
        ) : null}

        {viewMode === 'atlas' && config.liveCamera !== 'manual' && config.liveCamera !== 'vehicle-chase' && (
          <div className="inline-flex items-center gap-2 pointer-events-auto w-fit bg-[#09101e]/94 border border-amber-400/50 rounded-lg px-2.5 py-1 text-[10.5px] font-mono text-amber-200 shadow-xl">
            <span>
              {LIVE_CAM_TITLES[config.liveCamera]}
              {config.liveCamera === 'station-cam' && activeStation
                ? ` · ${activeStation.shortName}`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => handleLiveCamera('manual')}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-[10px] shadow border border-red-400 transition-all active:scale-95 cursor-pointer normal-case"
              title="Exit live camera and return to manual navigation"
            >
              <LogOut className="w-3 h-3" />
              <span>Exit Cam</span>
            </button>
          </div>
        )}
      </header>

      {viewMode === 'atlas' && vehicle.active && vehicle.cameraMode === 'fpv' && (
        <FpvCockpitOverlay vehicle={vehicle} />
      )}

      {viewMode === 'atlas' && adventureVehiclePickerOpen && !adventureActive && (
        <AdventureVehicleModal
          selectedKind={selectedAdventureVehicle}
          onSelectKind={handleSelectAdventureVehicleKind}
          onConfirm={handleConfirmAdventureStart}
          onCancel={handleCancelAdventurePicker}
        />
      )}

      {viewMode === 'atlas' && adventureActive && adventureHud && (
        <AdventureHud
          hud={adventureHud}
          reticles={enemyReticles}
          vehicleHeadingDeg={vehicle.headingDeg}
          onFireLaser={handleFireLaser}
          onFireMissiles={handleFireMissiles}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onAdvanceDialogue={handleAdvanceDialogue}
          onToggleMute={handleToggleAdventureMute}
          onResetProgress={handleResetAdventure}
          onFlipDisk={() => controllerRef.current?.flipDisk()}
          onExitAdventure={handleExitAdventure}
        />
      )}

      {viewMode === 'atlas' && exitMenuOpen && (
        <ExitGameModal
          vehicleKind={vehicle.kind}
          diskSide={diskSide}
          onResume={() => setExitMenuOpen(false)}
          onSwitchVehicle={handleModalSwitchVehicle}
          onRespawnDeception={handleRespawnDeception}
          onFlipDisk={() => {
            controllerRef.current?.flipDisk();
            setExitMenuOpen(false);
          }}
          onExitToAtlas={handleExitToAtlas}
        />
      )}

      {viewMode === 'atlas' && vehicle.active && !adventureActive && !adventureVehiclePickerOpen && diskSide === 'south' && config.layers.landsBeyond && (
        <MissionHud
          vehicle={vehicle}
          onStartMission={handleStartRelicMission}
          onWarpMorrisStrait={handleWarpMorrisStrait}
          onWarpHome={handleWarpHome}
        />
      )}

      {viewMode === 'atlas' && diskSide === 'north' && !adventureActive && (
        <aside className="fixed top-14 sm:top-16 right-3 z-20 w-[236px] rounded-md bg-[#091220]/94 border border-amber-400/35 p-2.5 shadow-xl flex flex-col gap-2 text-slate-100">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="text-[11px] font-semibold tracking-wide text-amber-100 truncate">
                AE World Plane
              </span>
            </div>
            <button
              type="button"
              onClick={() => controllerRef.current?.flipDisk()}
              className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/32 border border-emerald-400/45 text-emerald-200 text-[9.5px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Flip Back
            </button>
          </div>
          <p className="text-[9.5px] leading-snug text-slate-400">
            North-Polar Azimuthal Equidistant projection with circling Sun &amp; Moon.
          </p>
          <div className="grid grid-cols-3 gap-1">
            {[
              { label: 'Jun 21', doy: 172 },
              { label: 'Equinox', doy: 80 },
              { label: 'Dec 21', doy: 355 },
            ].map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setAeDayOfYear(s.doy)}
                className={`py-1 rounded text-[9.5px] font-mono border cursor-pointer transition-colors ${
                  aeDayOfYear === s.doy
                    ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-300">
              <span>UTC Hour</span>
              <span>
                {String(Math.floor(aeUtcHour)).padStart(2, '0')}:
                {String(Math.floor((aeUtcHour % 1) * 60)).padStart(2, '0')}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={23.95}
              step={0.1}
              value={aeUtcHour}
              onChange={(e) => {
                const h = Number(e.target.value);
                setAeUtcHour(h);
                setAePlayingSun(false);
                controllerRef.current?.setAeState({ utcHour: h, playSun: false });
              }}
              className="w-full accent-amber-400 h-1.5 cursor-pointer"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAePlayingSun((p) => !p)}
              className="flex-1 flex items-center justify-center gap-1 py-1 rounded bg-slate-800/80 hover:bg-slate-700/80 border border-slate-600/70 text-[10px] font-medium text-slate-200 cursor-pointer"
            >
              {aePlayingSun ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{aePlayingSun ? 'Pause' : 'Orbit'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAeShowTerminator((v) => !v)}
              className={`flex-1 py-1 rounded border text-[10px] font-medium cursor-pointer ${
                aeShowTerminator
                  ? 'bg-sky-500/22 border-sky-400/50 text-sky-200'
                  : 'bg-slate-800/80 border-slate-600/70 text-slate-400'
              }`}
            >
              {aeShowTerminator ? 'Day/Night On' : 'Day/Night Off'}
            </button>
          </div>
        </aside>
      )}

      {viewMode === 'atlas' && vehicle.active && !adventureVehiclePickerOpen && (
        <SteeringCircle
          kind={vehicle.kind}
          onAnalog={handleVehicleAnalog}
          onBoost={handleVehicleBoost}
          onAltitude={handleVehicleAltitude}
        />
      )}

      {viewMode === 'atlas' && liveCamsOpen && (
        <LiveCamGallery
          weatherByStation={weatherByStation}
          onClose={() => setLiveCamsOpen(false)}
          onSelectStation={handleSelectStation}
        />
      )}

      {viewMode === 'atlas' && wildlifeCitation && !adventureActive && !adventureVehiclePickerOpen && (() => {
        const law = ANTARCTIC_WILDLIFE_LAWS[wildlifeCitation.lawIndex % ANTARCTIC_WILDLIFE_LAWS.length];
        return (
          <div className="fixed top-[84px] left-1/2 -translate-x-1/2 z-40 w-[400px] max-w-[92vw] rounded-lg border-2 border-red-500/80 bg-[#1a080c]/96 p-3.5 shadow-2xl pointer-events-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-red-300">
                <Scale className="w-3.5 h-3.5 text-amber-400" />
                Antarctic Treaty Violation #{wildlifeCitation.count}
              </div>
              <button
                type="button"
                onClick={() => setWildlifeCitation(null)}
                aria-label="Dismiss wildlife citation"
                className="text-slate-400 hover:text-white p-0.5 rounded hover:bg-red-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-sm font-semibold text-white mt-1">
              Struck {wildlifeCitation.targetName} — Harmful Interference!
            </div>
            <div className="mt-1.5 rounded bg-red-950/75 border border-red-500/40 px-2 py-1.5 text-[10px] font-mono text-amber-200 flex items-center justify-between">
              <span>Est. Civil/Criminal Fine: ${wildlifeCitation.estimatedFineUsd.toLocaleString()}+</span>
              <span className="text-red-300">Up to 1 Yr Jail</span>
            </div>
            <div className="mt-2 space-y-1 text-[10.5px] leading-snug text-slate-200">
              <div className="font-semibold text-amber-300">
                {law.statute} · <span className="font-mono text-[9.5px]">{law.article}</span>
              </div>
              <p>{law.summary}</p>
              <div className="text-[9.5px] font-mono text-emerald-300">
                Rule: {law.minDistance}
              </div>
              <div className="text-[9.5px] text-red-200/90">
                Penalty: {law.penalty}
              </div>
            </div>
          </div>
        );
      })()}

      {viewMode === 'atlas' && storyOpen && (
        <div className="fixed top-[88px] left-[192px] z-30 w-[356px] max-h-[72vh] overflow-y-auto bg-[#09101e]/96 border border-amber-400/45 rounded-lg p-3.5 shadow-2xl pointer-events-auto">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
            <div>
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <Flag className="w-3 h-3" />
                Polar History
              </div>
              <h2 className="text-sm font-semibold text-slate-50 mt-0.5">
                {SCOTT_AMUNDSEN_STORY.title}
              </h2>
              <p className="text-[10.5px] text-slate-400">{SCOTT_AMUNDSEN_STORY.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setStoryOpen(false)}
              aria-label="Close expedition story"
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-[10.5px] font-bold shadow border border-red-400 transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
              <span>Close</span>
            </button>
          </div>
          <div className="mt-2.5 space-y-2.5">
            {SCOTT_AMUNDSEN_STORY.teams.map((t) => (
              <div
                key={t.name}
                className="rounded border border-slate-700/75 bg-slate-900/65 p-2.5 text-[10.5px]"
                style={{ borderLeftColor: t.accent, borderLeftWidth: 3 }}
              >
                <div className="font-semibold text-slate-100">{t.name}</div>
                <div className="font-mono text-[9.5px] mt-0.5" style={{ color: t.accent }}>
                  {t.date}
                </div>
                <div className="text-slate-300 mt-1 space-y-0.5 leading-snug">
                  <div>
                    <span className="text-slate-400">Base:</span> {t.base}
                  </div>
                  <div>
                    <span className="text-slate-400">Route:</span> {t.route}
                  </div>
                  <div>
                    <span className="text-slate-400">Gear:</span> {t.transport}
                  </div>
                  <div>
                    <span className="text-slate-400">Outcome:</span> {t.outcome}
                  </div>
                  <div className="pt-0.5 text-slate-200 italic">{t.keyTip}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === 'atlas' &&
        (!adventureActive && !adventureVehiclePickerOpen || selectedFeature?.kind === 'station') && (
          <InspectorCard
            baseMode={config.baseMode}
            selectedFeature={selectedFeature}
            probe={probe}
            weatherByStation={weatherByStation}
            hideLegend={
              adventureActive ||
              adventureVehiclePickerOpen ||
              (vehicle.active && vehicle.cameraMode === 'fpv') ||
              isLandscapePhone
            }
            onClearSelection={handleClearSelection}
            onFocusCoords={handleFocusCoords}
            onCloseupCoords={handleCloseupCoords}
            onEnterStationCam={handleEnterStationCam}
            onEnterStationWalk={handleOpenStationWalk}
          />
        )}

      {viewMode === 'atlas' &&
        !adventureActive &&
        !adventureVehiclePickerOpen &&
        diskSide === 'south' &&
        !(vehicle.active && vehicle.cameraMode === 'fpv') && (
          <ControlDock
            config={config}
            activeTab={activeTab}
            collapsed={dockCollapsed}
            isFullscreen={isFullscreen}
            onTabChange={setActiveTab}
            onToggleCollapse={() => setDockCollapsed((p) => !p)}
            onToggleFullscreen={handleToggleFullscreen}
            onUpdateConfig={handleUpdateConfig}
            onToggleLayer={handleToggleLayer}
            onCameraPreset={handleCameraPreset}
            onLiveCamera={handleLiveCamera}
            onSelectStation={handleSelectStation}
            onStartVehicle={handleStartVehicle}
            onOpenOrbitalLab={handleOpenOrbitalLab}
            onResetLive={handleResetLive}
          />
        )}

      <LandsBeyondModal
        isOpen={isLandsBeyondOpen}
        initialFeatureId={selectedLandsBeyondId}
        onClose={() => {
          setIsLandsBeyondOpen(false);
          setSelectedLandsBeyondId(null);
        }}
        layersVisible={config.layers.landsBeyond}
        onToggleLayers={() => {
          const turningOn = !config.layers.landsBeyond;
          handleToggleLayer('landsBeyond');
          if (turningOn) {
            handleCameraPreset('lands-beyond');
          }
        }}
        rupesTreeMode={rupesTreeMode}
        onToggleRupesTree={() => {
          const next = !rupesTreeMode;
          setRupesTreeMode(next);
          controllerRef.current?.setRupesTreeMode(next);
        }}
        secondDomeVisible={secondDomeVisible}
        onToggleSecondDome={() => {
          const next = !secondDomeVisible;
          setSecondDomeVisible(next);
          controllerRef.current?.setSecondDomeVisible(next);
        }}
        onOverviewCamera={() => handleCameraPreset('lands-beyond')}
        onFlyToFeature={(feat) => {
          controllerRef.current?.flyToLandsBeyondFeature(feat);
        }}
      />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070c15]/95 text-center p-6">
          <div className="max-w-sm border border-slate-700 rounded-lg bg-[#0d1626] p-6">
            <h2 className="text-base font-semibold text-slate-100">WebGL context interrupted</h2>
            <p className="text-xs text-slate-400 mt-2">
              The graphics driver paused the 3D viewport. Reload to restore the polar atlas.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-1.5 rounded bg-sky-500 text-slate-950 text-xs font-medium cursor-pointer"
            >
              Reload Atlas
            </button>
          </div>
        </div>
      )}
      {viewMode === 'atlas' && (
        <LoadingSplash visible={sceneLoading} progress={loadProgress} stage={loadStage} />
      )}
    </main>
  );
}
