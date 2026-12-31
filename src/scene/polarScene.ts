import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  PLACE_LABELS,
  RESEARCH_STATIONS,
  WILDLIFE_SITES,
  buildProbeReading,
} from '../data/antarcticaData';
import { R_DISC, latLonToXZ, latLonToXZUnclamped, lerp } from '../data/polarMath';
import { computeOrbitalState } from '../data/astronomy';
import { LIVE_CAM_STATION_IDS } from '../data/polarStories';
import { getSolarPosition } from '../services/weatherService';
import {
  AFRICA_LABELS,
  buildAfricaContextGroup,
  buildPolarTerminatorRig,
  type PolarTerminatorRig,
} from './africaContext';
import {
  buildLandsBeyondGroup,
  getLandsBeyondFeatureCamera,
  polarToXZ,
  sampleOuterWorldTerrain,
  type BuiltLandsBeyond,
} from './landsBeyondScene';
import {
  AE_LABELS,
  AE_RETURN_PORTALS,
  R_AE,
  aeLatLonToXZ,
} from '../data/aeWorldData';
import {
  buildAeWorldGroup,
  createFlipPortalMaterial,
  type AeWorldBuilt,
} from './aeWorldScene';
import {
  OUTER_WORLD_CONFIG,
  getLandsBeyondLabels,
  type LandsBeyondFeature,
} from '../data/landsBeyondData';
import {
  BEST_TIME_STORAGE_KEY,
  ISLAND_RELICS,
  MORRIS_STRAIT_GATE_RADIUS,
  UNION_GLACIER_X,
  UNION_GLACIER_Z,
} from '../data/relicMissionData';
import {
  buildRelicMissionGroup,
  questAudio,
  type BuiltRelicMission,
} from './relicMissionScene';
import { AdventureSceneController } from './adventureScene';
import {
  buildDeceptionIslandLandmark,
  type DeceptionIslandLandmark,
} from './deceptionIsland';
import {
  DECEPTION_ISLAND_X,
  DECEPTION_ISLAND_Z,
  SOUTH_AMERICA_X,
  SOUTH_AMERICA_Z,
  type UpgradeKey,
} from '../data/adventureData';
import type {
  AdventureHudState,
  CameraPreset,
  LightingPreset,
  LiveCameraMode,
  ProbeReading,
  ProjectedEnemyReticle,
  SceneConfig,
  SelectedFeature,
  StationWeather,
  VehicleCameraMode,
  VehicleKind,
  VehicleTelemetry,
  WildlifeIncident,
} from '../types';
import {
  CurrentFlowSystem,
  LAND_ELEV_SCALE,
  BATHY_ELEV_SCALE,
  SnowWeatherSystem,
  WindStreamSystem,
  buildAuroraCurtain,
  buildFeatureMarkers,
  buildGraticuleGroup,
  buildInstrumentBezel,
  buildIsobarRingGroup,
  buildTectonicsGroup,
  buildTransectPlane,
  buildTraverseRoutesGroup,
  createPolarDiscGeometry,
  updatePolarDiscHeights,
  type ClickableEntry,
  type WildlifeAnimEntry,
} from './polarLayers';
import {
  buildTerrainGrid,
  createBezelDialTexture,
  createCloudDeckTexture,
  createContactShadowTexture,
  createSeaIceTexture,
  createSurfaceTexture,
  createTerrainDetailMaps,
  sampleGridBilinear,
  type CachedTerrainGrid,
} from './textures';
import {
  VehicleWakeSystem,
  buildDancingPenguinHuddle,
  buildSnowcatModel,
  buildTwinOtterModel,
  type DancingPenguinEntry,
  type SnowcatRig,
  type TwinOtterRig,
} from './polarVehicle';
import { xzToLatLon, clamp } from '../data/polarMath';

export interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface PolarSceneCallbacks {
  onHoverProbe: (reading: ProbeReading | null) => void;
  onSelectFeature: (feature: SelectedFeature | null) => void;
  onLabelsProject?: (places: ProjectedLabel[], stations: ProjectedLabel[]) => void;
  onLiveCameraCancelled?: () => void;
  onVehicleTelemetry?: (tel: VehicleTelemetry) => void;
  onVehicleCameraCancelled?: () => void;
  onWildlifeIncident?: (incident: WildlifeIncident) => void;
  onSelectLandsBeyond?: (featureId: string) => void;
  onDiskSideChange?: (side: 'south' | 'north') => void;
  onAeOrbitalTick?: (utcHour: number) => void;
  onAdventureTelemetry?: (hud: AdventureHudState, reticles: ProjectedEnemyReticle[]) => void;
  onLoadProgress?: (pct: number, stage: string) => void;
  onContextLost?: () => void;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  oblique: { pos: [-9.8, 3.85, -3.5], target: [0.3, 0.55, 0.1] },
  'top-down': { pos: [0, 31.5, 0.8], target: [0, 0, -1.8] },
  peninsula: { pos: [-10.5, 6.2, 3.8], target: [-3.9, 0.35, -1.7] },
  'east-dome': { pos: [10.4, 7.2, 7.8], target: [2.2, 0.65, -0.2] },
  'africa-link': { pos: [14.5, 19.2, 11.2], target: [2.6, 0.2, -9.5] },
  'lands-beyond': { pos: [-16.5, 31.5, 44.5], target: [0, 0.4, -0.8] },
};

const _vec2 = new THREE.Vector2();
const _vec3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _tgtGoal = new THREE.Vector3();
const _vehWorldPos = new THREE.Vector3();

export class PolarSceneController {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly isSoftwareGl: boolean;
  private readonly maxAnisotropy: number;
  private readonly grid: CachedTerrainGrid;
  private readonly callbacks: PolarSceneCallbacks;

  private readonly bedrockGeo: THREE.BufferGeometry;
  private readonly iceGeo: THREE.BufferGeometry;
  private readonly bedrockMat: THREE.MeshStandardMaterial;
  private readonly bedrockWireMat: THREE.MeshBasicMaterial;
  private readonly iceMat: THREE.MeshStandardMaterial;
  private readonly iceWireMat: THREE.MeshBasicMaterial;
  private readonly seaIceMat: THREE.MeshStandardMaterial;
  private readonly oceanMat: THREE.MeshPhysicalMaterial;
  private readonly cloudMat: THREE.MeshBasicMaterial;
  private readonly auroraMat: THREE.ShaderMaterial;

  private readonly bedrockGroup: THREE.Group;
  private readonly bedrockWireMesh: THREE.Mesh;
  private readonly iceGroup: THREE.Group;
  private readonly iceWireMesh: THREE.Mesh;
  private readonly oceanMesh: THREE.Mesh;
  private readonly seaIceMesh: THREE.Mesh;
  private readonly graticuleGroup: THREE.Group;
  private readonly traversesGroup: THREE.Group;
  private readonly tectonicsGroup: THREE.Group;
  private readonly transectGroup: THREE.Group;
  private readonly cloudMesh: THREE.Mesh;
  private readonly isobarsGroup: THREE.Group;
  private readonly auroraMesh: THREE.Mesh;
  private readonly windSystem: WindStreamSystem;
  private readonly snowSystem: SnowWeatherSystem;
  private readonly currentSystem: CurrentFlowSystem;
  private readonly stationsGroup: THREE.Group;
  private readonly lakesGroup: THREE.Group;
  private readonly wildlifeGroup: THREE.Group;
  private readonly coresGroup: THREE.Group;
  private readonly icebergsGroup: THREE.Group;
  private readonly markerEntries: ClickableEntry[];
  private readonly wildlifeAnims: WildlifeAnimEntry[];
  private readonly probeReticle: THREE.Group;
  private readonly africaGroup: THREE.Group;
  private readonly landsBeyondBuilt: BuiltLandsBeyond;
  private readonly relicMission: BuiltRelicMission;
  private readonly adventure: AdventureSceneController;
  private lastAdvEmitTs = 0;
  private rupesTreeMode = false;
  private showSecondDome = true;
  private readonly flipPivot: THREE.Group;
  private readonly southWorldGroup: THREE.Group;
  private readonly northWorldGroup: THREE.Group;
  private aeWorldBuilt: AeWorldBuilt | null = null;
  private readonly southFlipPortals: Array<{
    id: string;
    label: string;
    x: number;
    z: number;
    color: string;
    targetAePortalId: string;
    group: THREE.Group;
    mat: THREE.ShaderMaterial;
    rings: THREE.Mesh[];
  }> = [];
  private readonly southPortalClickables: THREE.Object3D[] = [];
  private diskSide: 'south' | 'north' = 'south';
  private flipProgress = 0; // 0 = south (+Y), 1 = north AE (+Y)
  private flipTarget: 0 | 1 = 0;
  private isFlipping = false;
  private pendingFlipSpawn: { side: 'south' | 'north'; x: number; z: number } | null = null;
  private portalCooldownSec = 0;
  private aeDayOfYear = 172;
  private aeUtcHour = 12;
  private aeShowTerminator = true;
  private aeShowSunMoon = true;
  private aePlaySun = true;
  private lastAeEmitTs = 0;

  private readonly terminatorRig: PolarTerminatorRig;

  // Expedition Vehicle Fleet (Snowcat + Twin Otter)
  private readonly vehicleGroup: THREE.Group;
  private readonly snowcatRig: SnowcatRig;
  private readonly twinOtterRig: TwinOtterRig;
  private readonly vehicleWake: VehicleWakeSystem;
  private readonly deceptionLandmark: DeceptionIslandLandmark;
  private vehicleActive = false;
  private vehicleKind: VehicleKind = 'twin-otter';
  private vehicleCamMode: VehicleCameraMode = 'chase';
  private vehicleX = 0;
  private vehicleZ = 0;
  private vehicleYaw = 0;
  private vehicleSpeed = 0;
  private vehiclePitch = 0;
  private vehicleRoll = 0;
  private aircraftAlt = 0.14;
  private lastTelemetryTs = 0;
  private boostRemainingSec = 0;
  private hitShakeTimer = 0;
  private prevOrbitVehiclePos = new THREE.Vector3();
  private hasPrevOrbitPos = false;

  // Relic Run Adventure Quest State
  private missionActive = false;
  private missionCompleted = false;
  private missionElapsedSec = 0;
  private missionBestTimeSec: number | null = (() => {
    try {
      const raw = window.localStorage.getItem(BEST_TIME_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  })();
  private readonly carryingRelicIds = new Set<string>();
  private readonly deliveredRelicIds = new Set<string>();
  private missionLastEventText: string | null = null;
  private missionLastEventTs = 0;
  private lastBaseMode: SceneConfig['baseMode'] | null = null;

  private readonly vehicleKeys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
    up: false,
    down: false,
  };
  private readonly vehicleAnalog = { throttle: 0, steer: 0 };
  private readonly penguinHuddleGroup: THREE.Group;
  private readonly penguinHuddleEntries: DancingPenguinEntry[];
  private readonly penguinHuddleBaseY: number[];
  private readonly penguinKnockTimers: number[];
  private readonly penguinCooldowns: number[];
  private readonly colonyPositions: Array<{ id: string; name: string; x: number; z: number; lat: number; lon: number; cooldown: number }>;
  private wildlifeHits = 0;
  private nearestPenguinDistM: number | null = null;
  private lastIncidentId = 0;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;

  private readonly raycaster = new THREE.Raycaster();
  private config: SceneConfig;
  private liveWeather: Record<string, StationWeather> = {};
  private selectedFeature: SelectedFeature | null = null;
  private activeStationId = 'south-pole';

  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private simTime = 0;
  private lastProbeTs = 0;
  private explodeCurrent = 0;
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private pointerDownPos = { x: 0, y: 0 };

  private lastTexKey = '';
  private lastContours: boolean | null = null;
  private lastSeaIceMonth = -1;
  private lastExagg = -1;
  private activeIceTex: THREE.DataTexture | null = null;
  private activeBedrockTex: THREE.DataTexture | null = null;
  private activeSeaIceTex: THREE.DataTexture | null = null;

  private readonly placeProjCache: Array<{
    id: string;
    x: number;
    z: number;
    isAfrica?: boolean;
    isLandsBeyond?: boolean;
    isAeWorld?: boolean;
    elevY?: number;
  }> = [];
  private readonly stationProjCache: Array<{
    id: string;
    x: number;
    z: number;
    priority: number;
    maxDist: number;
  }> = [];
  private readonly projectedPlaces: ProjectedLabel[] = [];
  private readonly projectedStations: ProjectedLabel[] = [];
  private readonly placedLabelXY: Array<{ x: number; y: number }> = [];

  constructor(container: HTMLElement, initialConfig: SceneConfig, callbacks: PolarSceneCallbacks) {
    this.container = container;
    this.config = { ...initialConfig, layers: { ...initialConfig.layers } };
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d18);
    this.scene.fog = new THREE.FogExp2(0x070d18, 0.011);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    const startPreset = initialConfig.layers.landsBeyond ? CAMERA_PRESETS['lands-beyond'] : CAMERA_PRESETS.oblique;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.15, 300);
    this.camera.position.set(...startPreset.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.42;
    this.controls.maxDistance = 120;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.target.set(...startPreset.target);
    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
      if (this.config.liveCamera === 'vehicle-chase') {
        this.vehicleCamMode = 'orbit';
        this.config.liveCamera = 'manual';
        this.callbacks.onVehicleCameraCancelled?.();
      } else if (this.config.liveCamera !== 'manual') {
        this.config.liveCamera = 'manual';
        this.callbacks.onLiveCameraCancelled?.();
      }
    });

    // Balanced 3-point lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xbcd8ff, 0x16243b, 0.88);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    this.keyLight.position.set(-14, 18, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -14;
    this.keyLight.shadow.camera.right = 14;
    this.keyLight.shadow.camera.top = 14;
    this.keyLight.shadow.camera.bottom = -14;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 52;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7cc4ff, 1.05);
    this.rimLight.position.set(16, 10, -16);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0x476b99, 0.55);
    this.fillLight.position.set(0, 6, 18);
    this.scene.add(this.fillLight);

    this.addStarfield();

    // Dual-sided flip pivot: South Polar Atlas on +Y (rotX = 0), North-Polar AE Plane on opposite side (rotX = PI)
    this.flipPivot = new THREE.Group();
    this.flipPivot.name = 'disk-flip-pivot';
    this.scene.add(this.flipPivot);

    this.southWorldGroup = new THREE.Group();
    this.southWorldGroup.name = 'south-world-group';
    this.flipPivot.add(this.southWorldGroup);

    this.northWorldGroup = new THREE.Group();
    this.northWorldGroup.name = 'north-world-group';
    this.northWorldGroup.rotation.x = Math.PI;
    this.northWorldGroup.visible = false;
    this.flipPivot.add(this.northWorldGroup);

    // North-Polar AE World is lazy-built on first flip to dramatically speed up initial load.
    this.callbacks.onLoadProgress?.(34, 'Sculpting Antarctic terrain & bathymetry…');

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(R_DISC * 2.95, R_DISC * 2.95),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.14;
    this.southWorldGroup.add(shadowPlane);

    // High-resolution cached terrain grid (360x360)
    this.grid = buildTerrainGrid();

    // Generate sharp tangent-space normal & roughness maps for ice & bedrock
    const iceDetail = createTerrainDetailMaps(this.grid, false, this.maxAnisotropy);
    const bedDetail = createTerrainDetailMaps(this.grid, true, this.maxAnisotropy);

    // Machined titanium & brass azimuthal instrument bezel
    const dialTex = createBezelDialTexture(this.maxAnisotropy);
    this.southWorldGroup.add(buildInstrumentBezel(dialTex));

    // Southern Africa & Madagascar outer orientation context
    this.africaGroup = buildAfricaContextGroup(this.maxAnisotropy);
    this.southWorldGroup.add(this.africaGroup);

    this.callbacks.onLoadProgress?.(62, 'Building outer oceans, islands & portals…');
    this.landsBeyondBuilt = buildLandsBeyondGroup(this.maxAnisotropy);
    this.southWorldGroup.add(this.landsBeyondBuilt.group);
    if (initialConfig.layers.landsBeyond && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.0038;
      this.africaGroup.visible = false;
    }

    // Polar Day / Night Solar Terminator & Sun/Moon Azimuth Ring
    this.terminatorRig = buildPolarTerminatorRig();
    this.southWorldGroup.add(this.terminatorRig.group);

    // Layer 1: Bedrock & Bathymetry floor with geological strata normal map
    this.bedrockGroup = new THREE.Group();
    this.bedrockGroup.name = 'bedrock-bathymetry-layer';
    this.bedrockGeo = createPolarDiscGeometry(128, 200);
    this.bedrockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: bedDetail.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: bedDetail.roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
      side: THREE.FrontSide,
    });
    const bedrockMesh = new THREE.Mesh(this.bedrockGeo, this.bedrockMat);
    bedrockMesh.receiveShadow = true;
    this.bedrockGroup.add(bedrockMesh);

    this.bedrockWireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.bedrockWireMesh = new THREE.Mesh(this.bedrockGeo, this.bedrockWireMat);
    this.bedrockWireMesh.visible = false;
    this.bedrockWireMesh.name = 'bedrock-wireframe';
    this.bedrockGroup.add(this.bedrockWireMesh);
    this.southWorldGroup.add(this.bedrockGroup);

    // Layer 2: Translucent Ocean surface
    this.oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a2544,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.oceanMesh = new THREE.Mesh(new THREE.CircleGeometry(R_DISC - 0.01, 128), this.oceanMat);
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.position.y = 0.035;
    this.southWorldGroup.add(this.oceanMesh);

    // Layer 3: Grounded Ice Sheet & Topography with sastrugi / alpine normal map
    this.iceGroup = new THREE.Group();
    this.iceGroup.name = 'ice-sheet-layer';
    this.iceGeo = createPolarDiscGeometry(132, 208);
    this.iceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: iceDetail.normalMap,
      normalScale: new THREE.Vector2(1.18, 1.18),
      roughnessMap: iceDetail.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const iceMesh = new THREE.Mesh(this.iceGeo, this.iceMat);
    iceMesh.castShadow = !this.isSoftwareGl;
    iceMesh.receiveShadow = true;
    iceMesh.name = 'ice-sheet-mesh';
    this.iceGroup.add(iceMesh);

    this.iceWireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.iceWireMesh = new THREE.Mesh(this.iceGeo, this.iceWireMat);
    this.iceWireMesh.visible = false;
    this.iceWireMesh.name = 'ice-sheet-wireframe';
    this.iceGroup.add(this.iceWireMesh);
    this.southWorldGroup.add(this.iceGroup);

    // Layer 4: Seasonal Sea Ice Extent
    const seaIceGeo = new THREE.CircleGeometry(R_DISC - 0.02, 128);
    const sPos = seaIceGeo.attributes.position as THREE.BufferAttribute;
    const sUv = seaIceGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < sPos.count; i++) {
      const px = sPos.getX(i);
      const py = sPos.getY(i);
      sUv.setXY(i, (px / R_DISC + 1) * 0.5, (-py / R_DISC + 1) * 0.5);
    }
    this.seaIceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.02,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.seaIceMesh = new THREE.Mesh(seaIceGeo, this.seaIceMat);
    this.seaIceMesh.rotation.x = -Math.PI / 2;
    this.seaIceMesh.position.y = 0.072;
    this.iceGroup.add(this.seaIceMesh);

    // Graticule, Traverse Routes, Tectonic Faults, Transect Laser Plane
    this.graticuleGroup = buildGraticuleGroup(this.grid);
    this.iceGroup.add(this.graticuleGroup);

    this.traversesGroup = buildTraverseRoutesGroup(this.grid);
    this.iceGroup.add(this.traversesGroup);

    this.tectonicsGroup = buildTectonicsGroup();
    this.bedrockGroup.add(this.tectonicsGroup);

    this.transectGroup = buildTransectPlane();
    this.southWorldGroup.add(this.transectGroup);

    // Composite Feature Markers
    const markers = buildFeatureMarkers();
    this.stationsGroup = markers.stationsGroup;
    this.lakesGroup = markers.lakesGroup;
    this.wildlifeGroup = markers.wildlifeGroup;
    this.coresGroup = markers.coresGroup;
    this.icebergsGroup = markers.icebergsGroup;
    this.markerEntries = markers.entries;
    this.wildlifeAnims = markers.wildlifeAnims;

    this.iceGroup.add(this.stationsGroup);
    this.iceGroup.add(this.wildlifeGroup);
    this.iceGroup.add(this.coresGroup);
    this.iceGroup.add(this.icebergsGroup);
    this.bedrockGroup.add(this.lakesGroup);

    // Atmospheric & Oceanic Flow Systems
    this.currentSystem = new CurrentFlowSystem();
    this.southWorldGroup.add(this.currentSystem.group);

    this.windSystem = new WindStreamSystem();
    this.southWorldGroup.add(this.windSystem.object);

    this.snowSystem = new SnowWeatherSystem();
    this.scene.add(this.snowSystem.object);

    this.isobarsGroup = buildIsobarRingGroup();
    this.southWorldGroup.add(this.isobarsGroup);

    const cloudTex = createCloudDeckTexture();
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: this.config.cloudOpacity * 0.76,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cloudMesh = new THREE.Mesh(new THREE.CircleGeometry(R_DISC - 0.05, 96), this.cloudMat);
    this.cloudMesh.rotation.x = -Math.PI / 2;
    this.cloudMesh.position.y = 1.65;
    this.cloudMesh.renderOrder = 8;
    this.southWorldGroup.add(this.cloudMesh);

    const aurora = buildAuroraCurtain();
    this.auroraMesh = aurora.mesh;
    this.auroraMat = aurora.material;
    this.southWorldGroup.add(this.auroraMesh);

    this.probeReticle = this.buildProbeReticle();
    this.probeReticle.visible = false;
    this.scene.add(this.probeReticle);

    // Expedition Vehicles (nimble scale so players can weave around Deception Island & South Shetlands!)
    this.vehicleGroup = new THREE.Group();
    this.vehicleGroup.name = 'expedition-vehicle-root';
    this.snowcatRig = buildSnowcatModel();
    this.snowcatRig.root.scale.setScalar(0.21);
    this.snowcatRig.root.visible = false;
    this.twinOtterRig = buildTwinOtterModel();
    this.twinOtterRig.root.scale.setScalar(0.18);
    this.twinOtterRig.root.visible = true;
    this.vehicleGroup.add(this.snowcatRig.root);
    this.vehicleGroup.add(this.twinOtterRig.root);
    this.vehicleGroup.visible = false;
    this.scene.add(this.vehicleGroup);

    // Sculpted Deception Island volcanic horseshoe caldera & geothermal steam
    const decBaseY = Math.max(0.015, this.getSurfaceWorldY(DECEPTION_ISLAND_X, DECEPTION_ISLAND_Z).y);
    this.deceptionLandmark = buildDeceptionIslandLandmark(DECEPTION_ISLAND_X, decBaseY, DECEPTION_ISLAND_Z);
    this.southWorldGroup.add(this.deceptionLandmark.group);

    this.vehicleWake = new VehicleWakeSystem();
    this.scene.add(this.vehicleWake.object);

    // 14 articulated Emperor & Adélie dancing penguins scaled proportionally (~40% height of Snowcat)
    const huddle = buildDancingPenguinHuddle(14);
    this.penguinHuddleGroup = huddle.group;
    this.penguinHuddleEntries = huddle.penguins;
    for (let i = 0; i < huddle.penguins.length; i++) {
      const p = huddle.penguins[i];
      p.baseX *= 0.24;
      p.baseZ *= 0.24;
      p.group.scale.multiplyScalar(0.13);
    }
    this.penguinHuddleBaseY = huddle.penguins.map(() => 0);
    this.penguinKnockTimers = huddle.penguins.map(() => 0);
    this.penguinCooldowns = huddle.penguins.map(() => 0);
    this.colonyPositions = WILDLIFE_SITES.filter((s) => s.animal === 'penguin').map((s) => {
      const [cx, cz] = latLonToXZ(s.lat, s.lon);
      return { id: s.id, name: s.name, x: cx, z: cz, lat: s.lat, lon: s.lon, cooldown: 0 };
    });
    this.penguinHuddleGroup.visible = false;
    this.southWorldGroup.add(this.penguinHuddleGroup);

    this.vehicleX = UNION_GLACIER_X;
    this.vehicleZ = UNION_GLACIER_Z;
    this.vehicleYaw = Math.PI * 0.25;

    this.relicMission = buildRelicMissionGroup();
    this.relicMission.group.visible = false;
    this.southWorldGroup.add(this.relicMission.group);

    this.adventure = new AdventureSceneController();
    this.southWorldGroup.add(this.adventure.southGroup);
    this.northWorldGroup.add(this.adventure.northGroup);
    this.scene.add(this.adventure.getFxGroup());

    // 3 glowing South-side Dimensional Flip Portals to reach the North-Polar AE plane
    const [hypX, hypZ] = polarToXZ(180, OUTER_WORLD_CONFIG.terrainInnerR + 2.4);
    const [capeX, capeZ] = polarToXZ(22, OUTER_WORLD_CONFIG.terrainInnerR + 1.9);
    const portalDefs = [
      {
        id: 'south-portal-union',
        label: 'Union Glacier Rift',
        x: UNION_GLACIER_X - 1.55,
        z: UNION_GLACIER_Z + 1.15,
        color: '#34d399',
        targetAePortalId: 'ae-portal-peninsula',
      },
      {
        id: 'south-portal-hyperborea',
        label: 'Hyperborea Rift',
        x: hypX,
        z: hypZ,
        color: '#38bdf8',
        targetAePortalId: 'ae-portal-north',
      },
      {
        id: 'south-portal-cape',
        label: 'Cape Rift',
        x: capeX,
        z: capeZ,
        color: '#f59e0b',
        targetAePortalId: 'ae-portal-africa',
      },
    ];
    for (const def of portalDefs) {
      const surfY = this.getSurfaceWorldY(def.x, def.z).y;
      const pGroup = new THREE.Group();
      pGroup.position.set(def.x, surfY + 0.04, def.z);
      pGroup.userData.southPortalId = def.id;

      const mat = createFlipPortalMaterial(def.color);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 36), mat);
      disc.rotation.x = -Math.PI / 2;
      disc.userData.southPortalId = def.id;
      pGroup.add(disc);
      this.southPortalClickables.push(disc);

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.66, 0.05, 10, 44),
        new THREE.MeshStandardMaterial({
          color: def.color,
          emissive: def.color,
          emissiveIntensity: 1.35,
          metalness: 0.72,
          roughness: 0.2,
        })
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.y = 0.07;
      outerRing.userData.southPortalId = def.id;
      pGroup.add(outerRing);
      this.southPortalClickables.push(outerRing);

      const archRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.036, 10, 36),
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: def.color,
          emissiveIntensity: 1.15,
          metalness: 0.65,
          roughness: 0.25,
        })
      );
      archRing.position.y = 0.58;
      archRing.userData.southPortalId = def.id;
      pGroup.add(archRing);
      this.southPortalClickables.push(archRing);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.36, 3.1, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      beam.position.y = 1.6;
      pGroup.add(beam);

      this.southWorldGroup.add(pGroup);
      this.southFlipPortals.push({
        ...def,
        group: pGroup,
        mat,
        rings: [outerRing, archRing],
      });
    }

    // Pre-cache projected label coordinates (Antarctica + Southern Africa)
    for (const pl of PLACE_LABELS) {
      const [x, z] = latLonToXZ(pl.lat, pl.lon);
      this.placeProjCache.push({ id: pl.id, x, z });
      this.projectedPlaces.push({ id: pl.id, x: 0, y: 0, visible: false });
    }
    for (const al of AFRICA_LABELS) {
      const [x, z] = latLonToXZUnclamped(al.lat, al.lon);
      this.placeProjCache.push({ id: al.id, x, z, isAfrica: true, elevY: al.elevY ?? 0.3 });
      this.projectedPlaces.push({ id: al.id, x: 0, y: 0, visible: false });
    }
    for (const lb of getLandsBeyondLabels()) {
      this.placeProjCache.push({
        id: lb.id,
        x: lb.x,
        z: lb.z,
        isLandsBeyond: true,
        elevY: lb.y,
      });
      this.projectedPlaces.push({ id: lb.id, x: 0, y: 0, visible: false });
    }
    for (const al of AE_LABELS) {
      this.placeProjCache.push({
        id: al.id,
        x: al.x,
        z: al.z,
        isAeWorld: true,
        elevY: al.elevM,
      });
      this.projectedPlaces.push({ id: al.id, x: 0, y: 0, visible: false });
    }
    const TIER1_IDS = new Set([
      'south-pole',
      'mcmurdo',
      'vostok',
      'concordia',
      'rothera',
      'union-glacier',
      'halley',
      'troll',
      'mawson',
      'casey',
      'davis',
      'syowa',
      'dumont',
      'zhongshan',
      'neumayer',
      'palmer',
      'marambio',
      'kunlun',
      'dome-fuji',
      'wais-divide',
      'belgrano-ii',
    ]);
    const DECEPTION_CLUSTER_IDS = new Set([
      'gabriel-de-castilla',
      'juan-carlos-i',
      'ohridski',
      'machu-picchu',
      'carlini',
      'frei',
      'great-wall',
      'bellingshausen',
      'artigas',
      'ferraz',
      'arctowski',
      'esperanza',
      'marambio',
      'palmer',
      'mendel',
    ]);
    for (const st of RESEARCH_STATIONS) {
      const [x, z] = latLonToXZ(st.lat, st.lon);
      let priority = 3;
      let maxDist = 4.2;
      if (LIVE_CAM_STATION_IDS.has(st.id) || st.id === 'gabriel-de-castilla') {
        priority = 1;
        maxDist = 64.0;
      } else if (DECEPTION_CLUSTER_IDS.has(st.id)) {
        priority = 2;
        maxDist = 14.0;
      } else if (st.type === 'Year-round' || st.type === 'Seasonal') {
        priority = 2;
        maxDist = 6.5;
      }
      this.stationProjCache.push({ id: st.id, x, z, priority, maxDist });
      this.projectedStations.push({ id: st.id, x: 0, y: 0, visible: false });
    }

    this.callbacks.onLoadProgress?.(86, 'Preparing Deception Island & shaders…');
    this.applyConfig(this.config);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.callbacks.onLoadProgress?.(100, 'Ready for takeoff at Deception Island!');
    this.lastTs = performance.now();
    this.tick();
  }

  private ensureAeWorld(): AeWorldBuilt {
    if (!this.aeWorldBuilt) {
      this.aeWorldBuilt = buildAeWorldGroup(this.maxAnisotropy);
      this.northWorldGroup.add(this.aeWorldBuilt.group);
    }
    return this.aeWorldBuilt;
  }

  private addStarfield(): void {
    const count = 420;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 46 + Math.random() * 28;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbe2ff,
      size: 0.14,
      transparent: true,
      opacity: 0.42,
      sizeAttenuation: true,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(geo, mat));
  }

  private buildProbeReticle(): THREE.Group {
    const g = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.22, 32), ringMat);
    outer.rotation.x = -Math.PI / 2;
    g.add(outer);

    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), ringMat);
    inner.rotation.x = -Math.PI / 2;
    g.add(inner);
    g.renderOrder = 15;
    return g;
  }

  public setLiveWeather(weather: Record<string, StationWeather>): void {
    this.liveWeather = weather;
    if (this.config.baseMode === 'temperature') {
      this.lastTexKey = '';
      this.refreshSurfaceTextures();
    }
  }

  public setSelectedFeature(feature: SelectedFeature | null): void {
    this.selectedFeature = feature;
    if (feature?.kind === 'station') {
      this.activeStationId = feature.id;
    }
    for (const entry of this.markerEntries) {
      const isSel = feature && entry.kind === feature.kind && entry.id === feature.id;
      entry.mesh.scale.setScalar(isSel ? 1.55 : 1.0);
    }
  }

  public applyConfig(next: SceneConfig): void {
    this.config = { ...next, layers: { ...next.layers } };
    this.applyLighting(next.lighting);

    const inBedrockCutaway = next.baseMode === 'bedrock' && next.explodeAmount < 0.08;

    this.windSystem.object.visible = next.layers.winds;
    this.cloudMesh.visible = next.layers.clouds;
    const isFpv = this.vehicleActive && this.vehicleCamMode === 'fpv';
    this.cloudMat.opacity = next.cloudOpacity * (isFpv ? 0.36 : 0.76);
    this.isobarsGroup.visible = next.layers.isobars;
    this.currentSystem.group.visible = next.layers.currents;
    this.seaIceMesh.visible = next.layers.seaIce && !inBedrockCutaway;
    this.auroraMesh.visible = next.layers.aurora;
    this.graticuleGroup.visible = next.layers.graticule;
    const coastOutline = this.graticuleGroup.getObjectByName('coastline-outline');
    if (coastOutline) coastOutline.visible = !inBedrockCutaway;
    this.traversesGroup.visible = next.layers.traverses && !inBedrockCutaway;
    this.tectonicsGroup.visible = next.layers.tectonics;
    this.transectGroup.visible = next.layers.transect;
    this.transectGroup.rotation.y = (-(next.transectAngleDeg - 90) * Math.PI) / 180;
    this.stationsGroup.visible = next.layers.stations;
    this.lakesGroup.visible = next.layers.subglacialLakes;
    this.wildlifeGroup.visible = next.layers.wildlife;
    this.coresGroup.visible = next.layers.iceCores;
    this.icebergsGroup.visible = next.layers.icebergs && !inBedrockCutaway;
    this.africaGroup.visible = next.layers.africaContext && !next.layers.landsBeyond;
    this.landsBeyondBuilt.group.visible = Boolean(next.layers.landsBeyond);
    this.relicMission.group.visible = Boolean(next.layers.landsBeyond) && (this.missionActive || this.vehicleActive);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = next.layers.landsBeyond ? 0.0038 : 0.011;
    }
    this.terminatorRig.group.visible = next.layers.sunTerminator;
    if (next.layers.sunTerminator) {
      const orb = computeOrbitalState(next.dayOfYear, next.utcHour);
      this.terminatorRig.update(orb.declinationDeg, orb.subsolarLonDeg, orb.moonPhaseRad, orb.moonSubLatDeg);
    }

    // Clean cutaway in Bedrock mode: hide ice sheet mesh cleanly unless Exploded Strata > 0.08
    const iceMesh = this.iceGroup.getObjectByName('ice-sheet-mesh') as THREE.Mesh | undefined;
    if (iceMesh) {
      if (inBedrockCutaway) {
        iceMesh.visible = false;
      } else {
        iceMesh.visible = true;
        const effectiveOpacity = next.baseMode === 'bedrock' ? Math.min(next.iceOpacity, 0.32) : next.iceOpacity;
        const isTransparent = effectiveOpacity < 0.98;
        this.iceMat.transparent = isTransparent;
        this.iceMat.opacity = effectiveOpacity;
        this.iceMat.depthWrite = !isTransparent;
        this.iceMat.needsUpdate = true;
      }
    }

    const baseModeChanged = this.lastBaseMode !== next.baseMode;
    this.lastBaseMode = next.baseMode;

    if (Math.abs(next.verticalExaggeration - this.lastExagg) > 0.001 || baseModeChanged) {
      if (Math.abs(next.verticalExaggeration - this.lastExagg) > 0.001) {
        this.lastExagg = next.verticalExaggeration;
        updatePolarDiscHeights(this.iceGeo, this.grid, 'ice-surface', next.verticalExaggeration);
        updatePolarDiscHeights(this.bedrockGeo, this.grid, 'bedrock-bathy', next.verticalExaggeration);

        const coastLine = this.graticuleGroup.getObjectByName('coastline-outline');
        if (coastLine instanceof THREE.Line) {
          const pos = coastLine.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pos.count; i++) {
            const cx = pos.getX(i);
            const cz = pos.getZ(i);
            const h = sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, cx, cz);
            pos.setY(i, 0.065 + h * LAND_ELEV_SCALE * next.verticalExaggeration);
          }
          pos.needsUpdate = true;
        }
      }
      this.repositionMarkers();
      if (this.penguinHuddleGroup.visible) {
        this.repositionPenguinHuddle();
      }
    }

    this.refreshSurfaceTextures();
    this.refreshSeaIceTexture();
    this.syncTerrainVisualStyle();
  }

  private applyLighting(preset: LightingPreset): void {
    if (preset === 'live-sun') {
      const { subsolarLat, subsolarLon } = getSolarPosition(new Date());
      const rad = (subsolarLon * Math.PI) / 180;
      const sx = Math.sin(rad) * 24;
      const sz = -Math.cos(rad) * 24;
      const sy = Math.max(2.5, Math.sin(((-subsolarLat + 8) * Math.PI) / 180) * 22);
      const isNight = subsolarLat > 12;

      this.scene.background = new THREE.Color(isNight ? 0x050912 : 0x0b1524);
      (this.scene.fog as THREE.FogExp2).color.setHex(isNight ? 0x050912 : 0x0b1524);
      this.keyLight.position.set(sx, sy, sz);
      this.keyLight.color.setHex(sy < 8 ? 0xffcb96 : 0xfff4e2);
      this.keyLight.intensity = isNight ? 1.15 : 2.35;
      this.hemiLight.intensity = isNight ? 0.56 : 0.92;
      this.rimLight.intensity = 1.1;
      this.auroraMat.uniforms.uOpacity.value = isNight ? 0.95 : 0.48;
      return;
    }

    if (preset === 'polar-day') {
      this.scene.background = new THREE.Color(0x0b1424);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x0b1424);
      this.hemiLight.color.setHex(0xd6e8ff);
      this.hemiLight.groundColor.setHex(0x263856);
      this.hemiLight.intensity = 1.02;
      this.keyLight.color.setHex(0xfff5e4);
      this.keyLight.intensity = 2.25;
      this.keyLight.position.set(-14, 21, 12);
      this.rimLight.color.setHex(0x88ccff);
      this.rimLight.intensity = 0.98;
      this.fillLight.intensity = 0.62;
      this.auroraMat.uniforms.uOpacity.value = 0.48;
      this.renderer.toneMappingExposure = 1.14;
    } else if (preset === 'golden-rim') {
      this.scene.background = new THREE.Color(0x0a101c);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x0a101c);
      this.hemiLight.color.setHex(0x9fbce8);
      this.hemiLight.groundColor.setHex(0x1f2230);
      this.hemiLight.intensity = 0.72;
      this.keyLight.color.setHex(0xffc78a);
      this.keyLight.intensity = 2.65;
      this.keyLight.position.set(-22, 8.5, 9);
      this.rimLight.color.setHex(0x64b5f6);
      this.rimLight.intensity = 1.35;
      this.fillLight.intensity = 0.42;
      this.auroraMat.uniforms.uOpacity.value = 0.72;
      this.renderer.toneMappingExposure = 1.12;
    } else {
      this.scene.background = new THREE.Color(0x04070f);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x04070f);
      this.hemiLight.color.setHex(0x4b74ab);
      this.hemiLight.groundColor.setHex(0x0d1524);
      this.hemiLight.intensity = 0.5;
      this.keyLight.color.setHex(0x99c0ff);
      this.keyLight.intensity = 0.95;
      this.keyLight.position.set(10, 14, -12);
      this.rimLight.color.setHex(0x34d399);
      this.rimLight.intensity = 0.88;
      this.fillLight.intensity = 0.35;
      this.auroraMat.uniforms.uOpacity.value = 0.98;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  private refreshSurfaceTextures(): void {
    const contoursOn = this.config.layers.contours;
    const key = `${this.config.baseMode}|${this.config.month}|${contoursOn ? 1 : 0}`;
    if (key === this.lastTexKey) return;
    this.lastTexKey = key;

    // Ensure Bedrock texture exists when needed (and reuse it directly in bedrock mode to avoid double CPU bake!)
    if (!this.activeBedrockTex || this.lastContours !== contoursOn) {
      this.lastContours = contoursOn;
      const nextBedTex = createSurfaceTexture(
        this.grid,
        'bedrock',
        true,
        this.config.month,
        contoursOn,
        this.maxAnisotropy
      );
      if (this.activeBedrockTex && this.activeBedrockTex !== this.activeIceTex) {
        this.activeBedrockTex.dispose();
      }
      this.activeBedrockTex = nextBedTex;
      this.bedrockMat.map = nextBedTex;
      this.bedrockMat.needsUpdate = true;
    }

    if (this.config.baseMode === 'bedrock') {
      if (this.activeIceTex && this.activeIceTex !== this.activeBedrockTex) {
        this.activeIceTex.dispose();
      }
      this.activeIceTex = this.activeBedrockTex;
      this.iceMat.map = this.activeBedrockTex;
      this.iceMat.needsUpdate = true;
      return;
    }

    const nextIceTex = createSurfaceTexture(
      this.grid,
      this.config.baseMode,
      false,
      this.config.month,
      contoursOn,
      this.maxAnisotropy,
      this.liveWeather
    );
    if (this.activeIceTex && this.activeIceTex !== this.activeBedrockTex) {
      this.activeIceTex.dispose();
    }
    this.activeIceTex = nextIceTex;
    this.iceMat.map = nextIceTex;
    this.iceMat.needsUpdate = true;
  }

  private refreshSeaIceTexture(): void {
    if (this.config.month === this.lastSeaIceMonth) return;
    this.lastSeaIceMonth = this.config.month;
    const nextTex = createSeaIceTexture(this.grid, this.config.month, this.maxAnisotropy);
    if (this.activeSeaIceTex) this.activeSeaIceTex.dispose();
    this.activeSeaIceTex = nextTex;
    this.seaIceMat.map = nextTex;
    this.seaIceMat.needsUpdate = true;
  }

  private repositionMarkers(): void {
    const ex = this.config.verticalExaggeration;
    const landScale = LAND_ELEV_SCALE * ex;
    const bathyScale = BATHY_ELEV_SCALE * ex;
    const inBedrockCutaway = this.config.baseMode === 'bedrock' && this.config.explodeAmount < 0.08;

    for (const entry of this.markerEntries) {
      if (entry.kind === 'lake') {
        const bedM = sampleGridBilinear(this.grid.bedrockM, this.grid.res, entry.x, entry.z);
        entry.mesh.position.y =
          (bedM >= 0 ? bedM * landScale : Math.max(-0.92, bedM * bathyScale * 0.88)) + 0.02;
      } else if (entry.kind === 'iceberg') {
        entry.mesh.position.y = 0.08;
      } else if (entry.kind === 'wildlife' && entry.subKind === 'whale') {
        entry.mesh.position.y = inBedrockCutaway ? -0.45 : 0.04;
      } else if (entry.kind === 'wildlife' && entry.subKind === 'albatross') {
        const iceM = sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, entry.x, entry.z);
        entry.mesh.position.y = (iceM > 1 ? 0.05 + iceM * landScale : 0.06) + 0.65;
      } else if (inBedrockCutaway) {
        const bedM = sampleGridBilinear(this.grid.bedrockM, this.grid.res, entry.x, entry.z);
        entry.mesh.position.y = bedM >= 0 ? bedM * landScale : Math.max(-0.92, bedM * bathyScale * 0.88);
      } else {
        const iceM = sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, entry.x, entry.z);
        entry.mesh.position.y = iceM > 1 ? 0.05 + iceM * landScale : 0.065;
      }
    }
    if (this.deceptionLandmark) {
      this.deceptionLandmark.group.position.y = Math.max(
        0.015,
        this.getSurfaceWorldY(DECEPTION_ISLAND_X, DECEPTION_ISLAND_Z).y
      );
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    const p = CAMERA_PRESETS[preset];
    this.camGoalPos = new THREE.Vector3(...p.pos);
    this.camGoalTarget = new THREE.Vector3(...p.target);
  }

  private syncTerrainVisualStyle(): void {
    const isFpv = this.vehicleActive && this.vehicleCamMode === 'fpv';
    const showWire = this.config.layers.wireframe;
    const iceMesh = this.iceGroup.getObjectByName('ice-sheet-mesh') as THREE.Mesh | undefined;
    const iceVisible = iceMesh ? iceMesh.visible : true;

    this.iceWireMesh.visible = showWire && iceVisible;
    this.bedrockWireMesh.visible = showWire && (!iceVisible || this.config.baseMode === 'bedrock');

    if (showWire) {
      this.iceMat.color.setHex(0x112238);
      this.iceMat.roughness = 0.96;
      this.seaIceMat.color.setHex(0x152c46);
      this.seaIceMat.opacity = 0.56;
      this.bedrockMat.color.setHex(0x4a5d75);
      this.cloudMat.opacity = this.config.cloudOpacity * (isFpv ? 0.36 : 0.65);
    } else if (isFpv) {
      // Soften bright snow glare in FPV even when wireframe is unchecked
      this.iceMat.color.setHex(0x7895b5);
      this.iceMat.roughness = 0.95;
      this.seaIceMat.color.setHex(0x80a2c4);
      this.seaIceMat.opacity = 0.72;
      this.bedrockMat.color.setHex(0xcbd5e1);
      this.cloudMat.opacity = this.config.cloudOpacity * 0.45;
    } else {
      this.iceMat.color.setHex(0xffffff);
      this.iceMat.roughness = 1.0;
      this.seaIceMat.color.setHex(0xffffff);
      this.seaIceMat.opacity = 0.88;
      this.bedrockMat.color.setHex(0xffffff);
      this.cloudMat.opacity = this.config.cloudOpacity * 0.76;
    }
  }

  public setLiveCameraMode(mode: LiveCameraMode): void {
    this.config.liveCamera = mode;
    if (mode !== 'manual') {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    }
    if (mode === 'vehicle-chase' && !this.vehicleActive) {
      this.vehicleCamMode = 'chase';
    }
    this.syncTerrainVisualStyle();
  }

  public setVehicleActive(active: boolean, lat?: number, lon?: number): void {
    this.vehicleActive = active;
    if (active) {
      if (typeof lat === 'number' && typeof lon === 'number') {
        this.spawnVehicleAtLatLon(lat, lon);
      }
      this.vehicleCamMode = 'chase';
      this.vehicleGroup.visible = true;
      this.config.liveCamera = 'vehicle-chase';
      this.camGoalPos = null;
      this.camGoalTarget = null;
      if (this.vehicleKind === 'snowcat') {
        this.spawnPenguinHuddleNearVehicle();
      } else {
        this.penguinHuddleGroup.visible = false;
      }
      this.syncTerrainVisualStyle();
      this.relicMission.group.visible = Boolean(this.config.layers.landsBeyond);
      this.emitVehicleTelemetry(true);
    } else {
      this.vehicleGroup.visible = false;
      this.vehicleSpeed = 0;
      this.vehicleAnalog.throttle = 0;
      this.vehicleAnalog.steer = 0;
      this.penguinHuddleGroup.visible = false;
      this.vehicleKeys.forward = false;
      this.vehicleKeys.backward = false;
      this.vehicleKeys.left = false;
      this.vehicleKeys.right = false;
      this.vehicleKeys.boost = false;
      this.vehicleKeys.up = false;
      this.vehicleKeys.down = false;
      this.relicMission.group.visible = Boolean(this.config.layers.landsBeyond) && this.missionActive;
      if (this.config.liveCamera === 'vehicle-chase') {
        this.config.liveCamera = 'manual';
      }
      if (Math.abs(this.camera.fov - 45) > 0.1 || Math.abs(this.camera.near - 0.15) > 0.01) {
        this.camera.fov = 45;
        this.camera.near = 0.15;
        this.camera.updateProjectionMatrix();
      }
      this.syncTerrainVisualStyle();
      this.emitVehicleTelemetry(true);
    }
  }

  public startRelicMission(): void {
    this.missionActive = true;
    this.missionCompleted = false;
    this.missionElapsedSec = 0;
    this.boostRemainingSec = 0;
    this.carryingRelicIds.clear();
    this.deliveredRelicIds.clear();
    this.relicMission.resetAll();
    this.relicMission.group.visible = Boolean(this.config.layers.landsBeyond);
    this.missionLastEventText = 'Collect relics across the outer islands & return to Union Glacier!';
    this.missionLastEventTs = performance.now();
    this.emitVehicleTelemetry(true);
  }

  public warpVehicleToMorrisStrait(): void {
    const rad = (OUTER_WORLD_CONFIG.morrisStraitAngleDeg * Math.PI) / 180;
    const dist = MORRIS_STRAIT_GATE_RADIUS;
    this.vehicleX = Math.sin(rad) * dist;
    this.vehicleZ = -Math.cos(rad) * dist;
    // Face outward toward Hyperborea / outer islands
    this.vehicleYaw = Math.atan2(this.vehicleX, this.vehicleZ);
    this.vehicleSpeed = 0.45;
    this.boostRemainingSec = Math.max(this.boostRemainingSec, 2.5);
    if (this.vehicleKind === 'twin-otter') {
      this.aircraftAlt = Math.max(0.65, this.aircraftAlt);
    }
    this.penguinHuddleGroup.visible = false;
    this.missionLastEventText = 'Exited through Morris Strait! Outer Ring ahead.';
    this.missionLastEventTs = performance.now();
    questAudio.playBoost();
    this.emitVehicleTelemetry(true);
  }

  public warpVehicleToUnionGlacier(): void {
    this.vehicleX = UNION_GLACIER_X;
    this.vehicleZ = UNION_GLACIER_Z;
    this.vehicleYaw = Math.atan2(-UNION_GLACIER_X, -UNION_GLACIER_Z);
    this.vehicleSpeed = 0;
    this.missionLastEventText = 'Returned to Union Glacier Base.';
    this.missionLastEventTs = performance.now();
    this.emitVehicleTelemetry(true);
  }

  public setVehicleKind(kind: VehicleKind): void {
    this.vehicleKind = kind;
    this.snowcatRig.root.visible = kind === 'snowcat';
    this.twinOtterRig.root.visible = kind === 'twin-otter';
    if (kind === 'twin-otter' && this.aircraftAlt < 0.08) {
      this.aircraftAlt = 0.14;
    }
    if (kind === 'snowcat') {
      this.aircraftAlt = 0;
      if (this.vehicleActive) {
        this.spawnPenguinHuddleNearVehicle();
      }
    } else {
      this.penguinHuddleGroup.visible = false;
    }
    this.vehicleSpeed = 0;
    this.syncTerrainVisualStyle();
    this.emitVehicleTelemetry(true);
  }

  public spawnAtDeceptionIsland(kind: VehicleKind = 'twin-otter'): void {
    if (this.diskSide !== 'south') {
      this.triggerFlip('south');
    }
    this.vehicleKind = kind;
    this.snowcatRig.root.visible = kind === 'snowcat';
    this.twinOtterRig.root.visible = kind === 'twin-otter';
    // Position slightly SE of Deception Island over open Bransfield Strait water looking NW
    // directly across Deception Island's caldera, South Shetland stations & Drake Passage -> South America!
    const dirX = SOUTH_AMERICA_X - DECEPTION_ISLAND_X;
    const dirZ = SOUTH_AMERICA_Z - DECEPTION_ISLAND_Z;
    const dirLen = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / dirLen;
    const nz = dirZ / dirLen;

    const backOffset = kind === 'twin-otter' ? 0.34 : 0.24;
    this.vehicleX = DECEPTION_ISLAND_X - nx * backOffset;
    this.vehicleZ = DECEPTION_ISLAND_Z - nz * backOffset;
    this.vehicleYaw = Math.atan2(nx, nz);
    this.vehicleSpeed = 0;
    this.vehiclePitch = 0;
    this.vehicleRoll = 0;
    this.aircraftAlt = kind === 'twin-otter' ? 0.14 : 0;

    const surf = this.getSurfaceWorldY(this.vehicleX, this.vehicleZ);
    const vy = kind === 'twin-otter' ? surf.y + this.aircraftAlt : surf.y + 0.006;
    this.vehicleGroup.position.set(this.vehicleX, vy, this.vehicleZ);
    this.vehicleGroup.rotation.set(0, this.vehicleYaw, 0);
    this.vehicleGroup.visible = true;
    this.vehicleActive = true;
    this.vehicleCamMode = 'chase';
    this.config.liveCamera = 'vehicle-chase';
    this.camGoalPos = null;
    this.camGoalTarget = null;
    this.penguinHuddleGroup.visible = false;

    // Snap camera immediately behind the Twin Otter / Snowcat (never blocked by terrain!)
    const dist = kind === 'twin-otter' ? 0.36 : 0.28;
    const height = kind === 'twin-otter' ? 0.16 : 0.14;
    const lookAhead = kind === 'twin-otter' ? 0.42 : 0.30;
    const camX = this.vehicleX - nx * dist;
    const camZ = this.vehicleZ - nz * dist;
    const camSurfY = this.getSurfaceWorldY(camX, camZ).y;
    const camY = Math.max(vy + height, camSurfY + 0.11);
    this.camera.near = 0.02;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(camX, camY, camZ);
    this.controls.target.set(
      this.vehicleX + nx * lookAhead,
      vy + 0.02,
      this.vehicleZ + nz * lookAhead
    );
    this.controls.update();

    this.syncTerrainVisualStyle();
    this.emitVehicleTelemetry(true);
  }

  private repositionPenguinHuddle(): void {
    const cosY = Math.cos(this.penguinHuddleGroup.rotation.y);
    const sinY = Math.sin(this.penguinHuddleGroup.rotation.y);
    const lift = this.explodeCurrent * 2.15;
    this.penguinHuddleGroup.position.y = lift;

    for (let i = 0; i < this.penguinHuddleEntries.length; i++) {
      const p = this.penguinHuddleEntries[i];
      const wx = this.penguinHuddleGroup.position.x + p.baseX * cosY + p.baseZ * sinY;
      const wz = this.penguinHuddleGroup.position.z - p.baseX * sinY + p.baseZ * cosY;
      const surf = this.getSurfaceWorldY(wx, wz);
      const localY = surf.y - lift;
      this.penguinHuddleBaseY[i] = localY;
      p.group.position.y = localY;
    }
  }

  public spawnPenguinHuddleNearVehicle(): void {
    const lift = this.explodeCurrent * 2.15;
    this.penguinHuddleGroup.position.set(this.vehicleX, lift, this.vehicleZ);
    this.penguinHuddleGroup.rotation.y = this.vehicleYaw;
    this.penguinHuddleGroup.visible = true;

    this.repositionPenguinHuddle();
    for (let i = 0; i < this.penguinHuddleEntries.length; i++) {
      const p = this.penguinHuddleEntries[i];
      this.penguinKnockTimers[i] = 0;
      this.penguinCooldowns[i] = 0;
      p.group.position.x = p.baseX;
      p.group.position.z = p.baseZ;
      p.group.rotation.set(0, p.baseYaw, 0);
    }
  }

  public setVehicleCameraMode(mode: VehicleCameraMode): void {
    this.vehicleCamMode = mode;
    this.vehicleGroup.visible = this.vehicleActive && mode !== 'fpv';
    this.syncTerrainVisualStyle();
    if (mode === 'orbit' && this.vehicleActive) {
      // Smoothly pull out to a wide elevated 3/4 side-quarter free-look Orbit shot
      this.config.liveCamera = 'manual';
      const isAir = this.vehicleKind === 'twin-otter';
      const orbitDist = isAir ? 1.55 : 1.25;
      const orbitHeight = isAir ? 0.78 : 0.62;
      const sideAng = this.vehicleYaw + 2.15; // sweeping side-quarter hero angle
      const vy = this.vehicleGroup.position.y;
      const cx = this.vehicleX + Math.sin(sideAng) * orbitDist;
      const cz = this.vehicleZ + Math.cos(sideAng) * orbitDist;
      const camSurfY = this.getSurfaceWorldY(cx, cz).y;
      this.camGoalPos = new THREE.Vector3(cx, Math.max(vy + orbitHeight, camSurfY + 0.18), cz);
      this.camGoalTarget = new THREE.Vector3(this.vehicleX, vy + 0.03, this.vehicleZ);
      this.prevOrbitVehiclePos.copy(this.vehicleGroup.position);
      this.hasPrevOrbitPos = true;
      if (Math.abs(this.camera.fov - 44) > 0.1 || Math.abs(this.camera.near - 0.08) > 0.01) {
        this.camera.fov = 44;
        this.camera.near = 0.08;
        this.camera.updateProjectionMatrix();
      }
    } else if (mode !== 'orbit' && this.vehicleActive) {
      this.config.liveCamera = 'vehicle-chase';
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.hasPrevOrbitPos = false;
    } else if (this.config.liveCamera === 'vehicle-chase') {
      this.config.liveCamera = 'manual';
      this.hasPrevOrbitPos = false;
      if (Math.abs(this.camera.fov - 45) > 0.1 || Math.abs(this.camera.near - 0.15) > 0.01) {
        this.camera.fov = 45;
        this.camera.near = 0.15;
        this.camera.updateProjectionMatrix();
      }
    }
    this.emitVehicleTelemetry(true);
  }

  public spawnVehicleAtLatLon(lat: number, lon: number): void {
    const [x, z] = latLonToXZ(lat, lon);
    this.vehicleX = x;
    this.vehicleZ = z;
    this.vehicleSpeed = 0;
    this.vehiclePitch = 0;
    this.vehicleRoll = 0;
    this.vehicleYaw = Math.atan2(-x, -z);
    if (this.vehicleKind === 'twin-otter') {
      this.aircraftAlt = Math.max(0.14, this.aircraftAlt);
    }
    this.emitVehicleTelemetry(true);
  }

  public setVehicleInput(
    action: 'forward' | 'backward' | 'left' | 'right' | 'boost' | 'up' | 'down',
    pressed: boolean
  ): void {
    this.vehicleKeys[action] = pressed;
  }

  public setVehicleAnalog(throttle: number, steer: number): void {
    this.vehicleAnalog.throttle = clamp(throttle, -1, 1);
    this.vehicleAnalog.steer = clamp(steer, -1, 1);
  }

  private getSurfaceWorldY(x: number, z: number): {
    y: number;
    zone: string;
    elevM: number;
    outerRegionName: string | null;
  } {
    if (this.diskSide === 'north') {
      const ae = this.ensureAeWorld().sampleHeight(x, z);
      return {
        y: ae.worldY,
        zone: ae.isOcean ? 'Ocean' : ae.elevM > 3200 ? 'Alpine Peaks' : 'Continent',
        elevM: Math.round(ae.elevM),
        outerRegionName: ae.isOcean ? 'World Ocean (AE)' : 'North AE Plane',
      };
    }

    const r = Math.hypot(x, z);
    if (this.config.layers.landsBeyond && r > R_DISC) {
      if (r < OUTER_WORLD_CONFIG.terrainInnerR - 0.2) {
        // Instrument bezel & inner ice-wall ramp smoothly bridging Antarctica to the Outer Sea
        const t = Math.max(0, Math.min(1, (r - R_DISC) / (OUTER_WORLD_CONFIG.terrainInnerR - 0.2 - R_DISC)));
        const archY = Math.sin(t * Math.PI) * 0.16 + lerp(0.08, 0.04, t);
        return { y: archY, zone: 'Ice Wall Ramp', elevM: Math.round(archY * 1400), outerRegionName: 'Antarctic Rim' };
      }
      const outer = sampleOuterWorldTerrain(x, z);
      if (outer.height > 0.03) {
        return {
          y: outer.height,
          zone: outer.lm ? outer.lm.name : 'Outer Island',
          elevM: Math.round(outer.height * 1650),
          outerRegionName: outer.lm?.name ?? 'Lands Beyond',
        };
      }
      return {
        y: 0.045,
        zone: 'Outer Ocean',
        elevM: 0,
        outerRegionName: r > OUTER_WORLD_CONFIG.absoluteZeroR - 0.35 ? 'Absolute Zero Line' : 'Great Outer Ocean',
      };
    }

    const ex = this.config.verticalExaggeration;
    const landScale = LAND_ELEV_SCALE * ex;
    const bathyScale = BATHY_ELEV_SCALE * ex;
    if (this.config.baseMode === 'bedrock' && this.config.explodeAmount < 0.08) {
      const bedM = sampleGridBilinear(this.grid.bedrockM, this.grid.res, x, z);
      const y = bedM >= 0 ? bedM * landScale : Math.max(-0.92, bedM * bathyScale * 0.88);
      return {
        y: y - 0.35 * this.explodeCurrent,
        zone: bedM >= 0 ? 'Bedrock' : 'Subglacial Basin',
        elevM: bedM,
        outerRegionName: null,
      };
    }
    const iceM = sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, x, z);
    const lift = 2.15 * this.explodeCurrent;
    if (iceM > 1) {
      return {
        y: 0.05 + iceM * landScale + lift,
        zone: iceM < 120 ? 'Ice Shelf' : 'Ice Sheet',
        elevM: iceM,
        outerRegionName: null,
      };
    }
    return { y: 0.072 + lift, zone: 'Sea Ice / Ocean', elevM: 0, outerRegionName: null };
  }

  private computeNearestMissionTarget(): {
    label: string;
    distKm: number;
    bearingDeg: number;
    isHome: boolean;
    color: string;
  } {
    if (this.carryingRelicIds.size > 0) {
      const dx = UNION_GLACIER_X - this.vehicleX;
      const dz = UNION_GLACIER_Z - this.vehicleZ;
      return {
        label: 'Union Glacier',
        distKm: Math.round(Math.hypot(dx, dz) * 395),
        bearingDeg: Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360),
        isHome: true,
        color: '#34d399',
      };
    }

    let bestDist = Infinity;
    let bestDef = ISLAND_RELICS[0];
    let found = false;
    for (let i = 0; i < ISLAND_RELICS.length; i++) {
      const def = ISLAND_RELICS[i];
      if (this.deliveredRelicIds.has(def.id) || this.carryingRelicIds.has(def.id)) continue;
      const d = Math.hypot(def.x - this.vehicleX, def.z - this.vehicleZ);
      if (d < bestDist) {
        bestDist = d;
        bestDef = def;
        found = true;
      }
    }
    if (!found) {
      const dx = UNION_GLACIER_X - this.vehicleX;
      const dz = UNION_GLACIER_Z - this.vehicleZ;
      return {
        label: 'Union Glacier',
        distKm: Math.round(Math.hypot(dx, dz) * 395),
        bearingDeg: Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360),
        isHome: true,
        color: '#34d399',
      };
    }
    const dx = bestDef.x - this.vehicleX;
    const dz = bestDef.z - this.vehicleZ;
    return {
      label: `${bestDef.islandLabel} (${bestDef.shortName})`,
      distKm: Math.round(bestDist * 395),
      bearingDeg: Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360),
      isHome: false,
      color: bestDef.color,
    };
  }

  private emitVehicleTelemetry(force = false): void {
    if (!this.callbacks.onVehicleTelemetry) return;
    const now = performance.now();
    if (!force && now - this.lastTelemetryTs < 110) return;
    this.lastTelemetryTs = now;

    const r = Math.hypot(this.vehicleX, this.vehicleZ);
    const isOuterWorld = this.config.layers.landsBeyond && r > R_DISC;
    const [lat, lon] = xzToLatLon(this.vehicleX, this.vehicleZ);
    const surf = this.getSurfaceWorldY(this.vehicleX, this.vehicleZ);
    const headingDeg = ((Math.atan2(Math.sin(this.vehicleYaw), -Math.cos(this.vehicleYaw)) * 180) / Math.PI + 360) % 360;
    const isAir = this.vehicleKind === 'twin-otter' && this.aircraftAlt > 0.08;
    const speedUnit: 'km/h' | 'kt' = this.vehicleKind === 'twin-otter' ? 'kt' : 'km/h';
    const speedValue =
      this.vehicleKind === 'twin-otter'
        ? Math.round(Math.abs(this.vehicleSpeed) * 188)
        : Math.round(Math.abs(this.vehicleSpeed) * 112);
    const speedDisplay = `${speedValue} ${speedUnit}`;
    const distanceFromPoleKm = Math.round(r * 395);
    const probe = buildProbeReading(
      this.vehicleX,
      this.vehicleZ,
      this.config.month,
      this.simTime,
      this.liveWeather
    );

    // Find nearest research station & bearing in world XZ plane
    let nearestStationName = 'Union Glacier';
    let nearestStationDistKm = 0;
    let nearestStationBearingDeg = 0;
    let bestSq = Infinity;
    for (let i = 0; i < RESEARCH_STATIONS.length; i++) {
      const st = RESEARCH_STATIONS[i];
      const [sx, sz] = latLonToXZ(st.lat, st.lon);
      const dx = sx - this.vehicleX;
      const dz = sz - this.vehicleZ;
      const sq = dx * dx + dz * dz;
      if (sq < bestSq) {
        bestSq = sq;
        nearestStationName = st.shortName;
        nearestStationDistKm = Math.round(Math.sqrt(sq) * 395);
        nearestStationBearingDeg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360);
      }
    }

    const missionTarget = this.computeNearestMissionTarget();

    this.callbacks.onVehicleTelemetry({
      active: this.vehicleActive,
      kind: this.vehicleKind,
      cameraMode: this.vehicleCamMode,
      lat,
      lon,
      headingDeg: Math.round(headingDeg),
      speedDisplay,
      speedValue,
      speedUnit,
      altitudeM: Math.round(Math.max(0, surf.elevM) + (this.vehicleKind === 'twin-otter' ? this.aircraftAlt * 1800 : 0)),
      zone: isAir ? (isOuterWorld ? `${surf.outerRegionName ?? 'Outer Ring'} (Air)` : 'Airborne') : surf.zone,
      distanceFromPoleKm,
      pitchDeg: Math.round((-this.vehiclePitch * 180) / Math.PI),
      rollDeg: Math.round((-this.vehicleRoll * 180) / Math.PI),
      ambientTempC: isOuterWorld ? -12 + Math.sin(r * 0.4) * 6 : probe.temperatureC,
      windSpeedMs: probe.windSpeedMs,
      windDirDeg: probe.windDirDeg,
      iceThicknessM: isOuterWorld ? 0 : probe.iceThicknessM,
      solarElevDeg: probe.solarElevDeg,
      nearestStationName,
      nearestStationDistKm,
      nearestStationBearingDeg,
      nearestPenguinDistM: this.nearestPenguinDistM,
      wildlifeHits: this.wildlifeHits,
      isOuterWorld,
      outerRegionName: surf.outerRegionName,
      mission: {
        active: this.missionActive,
        completed: this.missionCompleted,
        totalRelics: ISLAND_RELICS.length,
        carryingIds: Array.from(this.carryingRelicIds),
        deliveredIds: Array.from(this.deliveredRelicIds),
        elapsedSec: this.missionElapsedSec,
        bestTimeSec: this.missionBestTimeSec,
        boostRemainingSec: this.boostRemainingSec,
        nearestTargetLabel: missionTarget.label,
        nearestTargetDistKm: missionTarget.distKm,
        nearestTargetBearingDeg: missionTarget.bearingDeg,
        nearestTargetIsHome: missionTarget.isHome,
        nearestTargetColor: missionTarget.color,
        lastEventText: this.missionLastEventText,
        lastEventTs: this.missionLastEventTs,
      },
    });
  }

  private updateVehicle(dt: number): void {
    if (!this.vehicleActive) return;

    const isAir = this.vehicleKind === 'twin-otter';
    const k = this.vehicleKeys;

    if (this.boostRemainingSec > 0) {
      this.boostRemainingSec = Math.max(0, this.boostRemainingSec - dt);
    }
    const turboMult = this.boostRemainingSec > 0 ? 1.85 : 1.0;

    if (this.missionActive && !this.missionCompleted) {
      this.missionElapsedSec += dt;
    }

    const keySteer = (k.left ? 1 : 0) - (k.right ? 1 : 0);
    const keyThrottle = (k.forward ? 1 : 0) - (k.backward ? 1 : 0);
    const steerInput =
      Math.abs(this.vehicleAnalog.steer) > 0.04 ? this.vehicleAnalog.steer : keySteer;
    const throttleInput =
      Math.abs(this.vehicleAnalog.throttle) > 0.04 ? this.vehicleAnalog.throttle : keyThrottle;

    // Fast, responsive expedition pace scaled by Turbo Engine upgrade in Adventure Mode
    const engineMult = this.adventure.getEngineMultiplier();
    const baseMax = (isAir ? (k.boost ? 2.1 : 1.15) : k.boost ? 1.18 : 0.62) * engineMult;
    const maxSpeed = baseMax * turboMult;
    const accel = (isAir ? 2.4 : 1.65) * turboMult * engineMult;
    const drag = isAir ? 1.25 : 3.2;

    if (throttleInput !== 0) {
      this.vehicleSpeed += throttleInput * accel * dt;
    } else if (this.boostRemainingSec > 0 && Math.abs(this.vehicleSpeed) < maxSpeed * 0.72) {
      this.vehicleSpeed += accel * 0.6 * dt;
    } else {
      const decay = Math.exp(-drag * dt);
      this.vehicleSpeed *= decay;
      if (Math.abs(this.vehicleSpeed) < 0.008) this.vehicleSpeed = 0;
    }
    this.vehicleSpeed = clamp(this.vehicleSpeed, isAir ? -0.35 : -0.4, maxSpeed);

    // Steering angular velocity
    const turnRate = isAir ? 1.65 : 2.1;
    const turnScale = isAir ? 0.6 + clamp(Math.abs(this.vehicleSpeed) * 0.32, 0, 0.7) : 1.0;
    const reverseFlip = !isAir && this.vehicleSpeed < -0.05 ? -1 : 1;
    this.vehicleYaw += steerInput * turnRate * turnScale * reverseFlip * dt;

    // Move forward along yaw (+Z is forward in model space)
    const nextX = this.vehicleX + Math.sin(this.vehicleYaw) * this.vehicleSpeed * dt;
    const nextZ = this.vehicleZ + Math.cos(this.vehicleYaw) * this.vehicleSpeed * dt;
    const r = Math.hypot(nextX, nextZ);
    const maxR =
      this.diskSide === 'north'
        ? R_AE - 0.35
        : this.config.layers.landsBeyond
          ? OUTER_WORLD_CONFIG.absoluteZeroR + 0.85
          : R_DISC - 0.32;
    if (r > maxR) {
      const s = maxR / r;
      this.vehicleX = nextX * s;
      this.vehicleZ = nextZ * s;
      this.vehicleSpeed *= 0.65;
    } else {
      this.vehicleX = nextX;
      this.vehicleZ = nextZ;
    }

    const surf = this.getSurfaceWorldY(this.vehicleX, this.vehicleZ);

    if (isAir) {
      const altInput = (k.up ? 1 : 0) - (k.down ? 1 : 0);
      this.aircraftAlt = clamp(this.aircraftAlt + altInput * 1.15 * dt, 0.0, 3.0);

      const targetRoll = -steerInput * 0.42;
      const targetPitch = -altInput * 0.28 + (throttleInput < 0 ? 0.06 : 0);
      this.vehicleRoll = THREE.MathUtils.damp(this.vehicleRoll, targetRoll, 6.0, dt);
      this.vehiclePitch = THREE.MathUtils.damp(this.vehiclePitch, targetPitch, 6.0, dt);

      this.vehicleGroup.position.set(this.vehicleX, surf.y + this.aircraftAlt, this.vehicleZ);

      // Spin propellers proportional to speed + idle
      const propSpin = (8.0 + Math.abs(this.vehicleSpeed) * 28.0) * dt;
      this.twinOtterRig.leftProp.rotation.z += propSpin;
      this.twinOtterRig.rightProp.rotation.z -= propSpin;
      this.twinOtterRig.beacon.visible = Math.sin(this.simTime * 6.5) > 0;
    } else {
      // Snowcat hugs terrain slope cleanly via finite-difference normal
      const probeDist = 0.16;
      const fx = Math.sin(this.vehicleYaw) * probeDist;
      const fz = Math.cos(this.vehicleYaw) * probeDist;
      const rx = Math.cos(this.vehicleYaw) * probeDist;
      const rz = -Math.sin(this.vehicleYaw) * probeDist;

      const hF = this.getSurfaceWorldY(this.vehicleX + fx, this.vehicleZ + fz).y;
      const hB = this.getSurfaceWorldY(this.vehicleX - fx, this.vehicleZ - fz).y;
      const hR = this.getSurfaceWorldY(this.vehicleX + rx, this.vehicleZ + rz).y;
      const hL = this.getSurfaceWorldY(this.vehicleX - rx, this.vehicleZ - rz).y;

      const targetPitch = clamp(-Math.atan2(hF - hB, probeDist * 2), -0.45, 0.45);
      const targetRoll = clamp(Math.atan2(hL - hR, probeDist * 2), -0.35, 0.35);
      this.vehiclePitch = THREE.MathUtils.damp(this.vehiclePitch, targetPitch, 10.0, dt);
      this.vehicleRoll = THREE.MathUtils.damp(this.vehicleRoll, targetRoll, 10.0, dt);

      this.vehicleGroup.position.set(this.vehicleX, surf.y + 0.005, this.vehicleZ);

      // Rotate bogie wheels proportional to track travel
      const wheelDelta = this.vehicleSpeed * dt * 18.0;
      for (let i = 0; i < this.snowcatRig.wheels.length; i++) {
        this.snowcatRig.wheels[i].rotation.x += wheelDelta;
      }
      // Subtle strobe beacon intensity pulse
      this.snowcatRig.beaconMat.emissiveIntensity = Math.sin(this.simTime * 8.0) > 0.25 ? 2.4 : 0.35;
      const glowMat = this.snowcatRig.headlightGlow.material as THREE.MeshBasicMaterial;
      glowMat.opacity =
        this.config.lighting === 'polar-night'
          ? 0.16
          : this.config.lighting === 'golden-rim'
            ? 0.06
            : 0.0;
    }

    this.vehicleGroup.rotation.order = 'YXZ';
    this.vehicleGroup.rotation.y = this.vehicleYaw;
    this.vehicleGroup.rotation.x = this.vehiclePitch;
    this.vehicleGroup.rotation.z = this.vehicleRoll;

    // Keep vehicle hidden in FPV so camera sits cleanly behind our crisp windshield frame with zero cab clipping
    this.vehicleGroup.visible = this.vehicleActive && this.vehicleCamMode !== 'fpv';

    // Check penguin proximity & collisions (dancing huddle + mapped penguin colonies!)
    let minPengWorldDist = Infinity;
    const canStrike = !isAir || this.aircraftAlt < 0.14;
    const movingFast = Math.abs(this.vehicleSpeed) > 0.03;

    if (this.penguinHuddleGroup.visible) {
      const cosH = Math.cos(this.penguinHuddleGroup.rotation.y);
      const sinH = Math.sin(this.penguinHuddleGroup.rotation.y);
      for (let i = 0; i < this.penguinHuddleEntries.length; i++) {
        if (this.penguinCooldowns[i] > 0) this.penguinCooldowns[i] = Math.max(0, this.penguinCooldowns[i] - dt);
        const p = this.penguinHuddleEntries[i];
        const wx = this.penguinHuddleGroup.position.x + p.baseX * cosH + p.baseZ * sinH;
        const wz = this.penguinHuddleGroup.position.z - p.baseX * sinH + p.baseZ * cosH;
        const d = Math.hypot(wx - this.vehicleX, wz - this.vehicleZ);
        if (d < minPengWorldDist) minPengWorldDist = d;

        if (canStrike && movingFast && d < 0.085 && this.penguinCooldowns[i] <= 0) {
          this.penguinCooldowns[i] = 4.2;
          this.penguinKnockTimers[i] = 3.8;
          this.wildlifeHits += 1;
          this.vehicleSpeed *= 0.45;
          const [ilat, ilon] = xzToLatLon(wx, wz);
          this.callbacks.onWildlifeIncident?.({
            id: ++this.lastIncidentId,
            count: this.wildlifeHits,
            targetName: i % 3 === 2 ? 'Adélie Penguin' : 'Emperor Penguin',
            lat: ilat,
            lon: ilon,
            lawIndex: (this.wildlifeHits - 1) % 4,
            estimatedFineUsd: this.wildlifeHits * 10000,
          });
        }
      }
    }

    for (let i = 0; i < this.colonyPositions.length; i++) {
      const c = this.colonyPositions[i];
      if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);
      const d = Math.hypot(c.x - this.vehicleX, c.z - this.vehicleZ);
      if (d < minPengWorldDist) minPengWorldDist = d;

      if (canStrike && movingFast && d < 0.19 && c.cooldown <= 0) {
        c.cooldown = 6.0;
        this.wildlifeHits += 1;
        this.vehicleSpeed *= 0.4;
        this.callbacks.onWildlifeIncident?.({
          id: ++this.lastIncidentId,
          count: this.wildlifeHits,
          targetName: c.name,
          lat: c.lat,
          lon: c.lon,
          lawIndex: (this.wildlifeHits - 1) % 4,
          estimatedFineUsd: this.wildlifeHits * 10000,
        });
      }
    }

    this.nearestPenguinDistM =
      minPengWorldDist < 1.25 ? Math.max(1, Math.round(minPengWorldDist * 42)) : null;

    // Check dimensional flip portals on both sides of the disk
    if (this.portalCooldownSec > 0) {
      this.portalCooldownSec = Math.max(0, this.portalCooldownSec - dt);
    } else if (!this.isFlipping) {
      if (this.diskSide === 'south') {
        for (let i = 0; i < this.southFlipPortals.length; i++) {
          const p = this.southFlipPortals[i];
          if (Math.hypot(p.x - this.vehicleX, p.z - this.vehicleZ) < 0.72) {
            this.triggerFlip('north', p.targetAePortalId);
            return;
          }
        }
      } else {
        for (let i = 0; i < AE_RETURN_PORTALS.length; i++) {
          const p = AE_RETURN_PORTALS[i];
          if (Math.hypot(p.x - this.vehicleX, p.z - this.vehicleZ) < 0.8) {
            this.triggerFlip('south');
            return;
          }
        }
      }
    }

    // Check Relic Run pickups, Turbo Gates, and Union Glacier delivery (South side only)
    if (this.diskSide === 'south' && this.config.layers.landsBeyond && (this.missionActive || this.vehicleActive)) {
      const homeSurf = this.getSurfaceWorldY(UNION_GLACIER_X, UNION_GLACIER_Z);
      this.relicMission.updateHomeHeight(homeSurf.y + 0.03);
      this.relicMission.setHomeBeaconActive(this.carryingRelicIds.size > 0);

      // Turbo sea-current gates
      for (let i = 0; i < this.relicMission.gates.length; i++) {
        const g = this.relicMission.gates[i];
        if (g.cooldown > 0) continue;
        const dg = Math.hypot(g.x - this.vehicleX, g.z - this.vehicleZ);
        if (dg < 1.15) {
          g.cooldown = 3.5;
          this.boostRemainingSec = 3.6;
          this.relicMission.spawnBurst(g.x, 0.25, g.z, '#38bdf8', 1.2);
          this.missionLastEventText = `${g.label}! Turbo Boost Active`;
          this.missionLastEventTs = performance.now();
          questAudio.playBoost();
        }
      }

      // Relic pickups (auto-starts mission if player grabs one while exploring!)
      if (!this.missionCompleted) {
        for (let i = 0; i < this.relicMission.relics.length; i++) {
          const entry = this.relicMission.relics[i];
          if (entry.collected) continue;
          const d = Math.hypot(entry.def.x - this.vehicleX, entry.def.z - this.vehicleZ);
          if (d < 1.05 && (!isAir || this.aircraftAlt < 1.75)) {
            if (!this.missionActive) {
              this.missionActive = true;
              this.missionElapsedSec = 0;
            }
            entry.collected = true;
            this.relicMission.setRelicCollected(entry.def.id, true);
            this.carryingRelicIds.add(entry.def.id);
            this.relicMission.spawnBurst(entry.def.x, entry.baseY + 0.2, entry.def.z, entry.def.color, 1.35);
            this.missionLastEventText = `Picked up ${entry.def.name}! (${this.carryingRelicIds.size} in cargo)`;
            this.missionLastEventTs = performance.now();
            questAudio.playPickup();
            this.emitVehicleTelemetry(true);
          }
        }

        // Delivery at Union Glacier Home Base
        if (this.carryingRelicIds.size > 0) {
          const dHome = Math.hypot(UNION_GLACIER_X - this.vehicleX, UNION_GLACIER_Z - this.vehicleZ);
          if (dHome < 1.25 && (!isAir || this.aircraftAlt < 1.85)) {
            const countDelivered = this.carryingRelicIds.size;
            this.carryingRelicIds.forEach((id) => this.deliveredRelicIds.add(id));
            this.carryingRelicIds.clear();
            this.relicMission.setHomeBeaconActive(false);
            this.relicMission.spawnBurst(UNION_GLACIER_X, homeSurf.y + 0.2, UNION_GLACIER_Z, '#34d399', 1.65);

            if (this.deliveredRelicIds.size >= ISLAND_RELICS.length) {
              this.missionCompleted = true;
              if (this.missionBestTimeSec === null || this.missionElapsedSec < this.missionBestTimeSec) {
                this.missionBestTimeSec = this.missionElapsedSec;
                try {
                  window.localStorage.setItem(BEST_TIME_STORAGE_KEY, String(this.missionElapsedSec));
                } catch {
                  // ignore storage errors
                }
              }
              this.missionLastEventText = `All ${ISLAND_RELICS.length} relics delivered to Union Glacier!`;
              questAudio.playVictory();
            } else {
              this.missionLastEventText = `Delivered ${countDelivered} relic${countDelivered > 1 ? 's' : ''}! (${this.deliveredRelicIds.size}/${ISLAND_RELICS.length})`;
              questAudio.playDeliver();
            }
            this.missionLastEventTs = performance.now();
            this.emitVehicleTelemetry(true);
          }
        }
      }
    }

    _vehWorldPos.copy(this.vehicleGroup.position);
    this.vehicleWake.update(dt, this.vehicleCamMode !== 'fpv', _vehWorldPos, this.vehicleYaw, this.vehicleSpeed, isAir);
    this.emitVehicleTelemetry(false);
  }

  public flyToLatLon(lat: number, lon: number): void {
    const [x, z] = latLonToXZ(lat, lon);
    const iceM = sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, x, z);
    const y =
      (iceM > 1 ? 0.05 + iceM * LAND_ELEV_SCALE * this.config.verticalExaggeration : 0.06) +
      this.explodeCurrent * 2.15;
    this.camGoalTarget = new THREE.Vector3(x, y, z);

    const dirX = x === 0 && z === 0 ? 0 : x / Math.hypot(x, z);
    const dirZ = x === 0 && z === 0 ? 1 : z / Math.hypot(x, z);
    this.camGoalPos = new THREE.Vector3(x + dirX * 4.4, y + 4.2, z + dirZ * 4.4);
  }

  public flyCloseToFeature(lat: number, lon: number, dist = 1.35): void {
    const [x, z] = latLonToXZ(lat, lon);
    const iceM = sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, x, z);
    const y =
      (iceM > 1 ? 0.05 + iceM * LAND_ELEV_SCALE * this.config.verticalExaggeration : 0.065) +
      this.explodeCurrent * 2.15;
    this.camGoalTarget = new THREE.Vector3(x, y + 0.08, z);

    const dirX = x === 0 && z === 0 ? 0 : x / Math.hypot(x, z);
    const dirZ = x === 0 && z === 0 ? 1 : z / Math.hypot(x, z);
    this.camGoalPos = new THREE.Vector3(x + dirX * dist, y + Math.max(0.45, dist * 0.42), z + dirZ * dist);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (ev: Event): void => {
    ev.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (ev: PointerEvent): void => {
    this.pointerDownPos.x = ev.clientX;
    this.pointerDownPos.y = ev.clientY;
  };

  private handlePointerLeave = (): void => {
    this.probeReticle.visible = false;
    this.callbacks.onHoverProbe(null);
  };

  private handlePointerMove = (ev: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastProbeTs < 48) return;
    this.lastProbeTs = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _vec2.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    _vec2.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.layers.set(0);
    this.raycaster.setFromCamera(_vec2, this.camera);

    if (this.diskSide === 'north') {
      this.probeReticle.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHoverProbe(null);
      return;
    }

    const pickTarget =
      this.config.baseMode === 'bedrock' && this.config.explodeAmount < 0.08
        ? this.bedrockGroup.children[0]
        : this.iceGroup.children[0];
    const hits = this.raycaster.intersectObject(pickTarget, false);
    if (hits.length > 0) {
      const pt = hits[0].point;
      if (Math.hypot(pt.x, pt.z) <= R_DISC - 0.04) {
        this.probeReticle.visible = true;
        this.probeReticle.position.set(pt.x, pt.y + 0.09, pt.z);
        this.callbacks.onHoverProbe(
          buildProbeReading(pt.x, pt.z, this.config.month, this.simTime, this.liveWeather)
        );
        this.renderer.domElement.style.cursor = 'crosshair';
        return;
      }
    }

    this.probeReticle.visible = false;
    this.renderer.domElement.style.cursor = 'grab';
    this.callbacks.onHoverProbe(null);
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    const dx = ev.clientX - this.pointerDownPos.x;
    const dy = ev.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _vec2.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    _vec2.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

    // Check portal clicks first on whichever side is active
    this.raycaster.layers.set(0);
    this.raycaster.setFromCamera(_vec2, this.camera);
    if (this.diskSide === 'north' && this.aeWorldBuilt) {
      const pHits = this.raycaster.intersectObjects(this.aeWorldBuilt.clickableMeshes, false);
      if (pHits.length > 0) {
        this.triggerFlip('south');
      }
      return;
    }
    const spHits = this.raycaster.intersectObjects(this.southPortalClickables, false);
    if (spHits.length > 0) {
      const spId = spHits[0].object.userData?.southPortalId as string | undefined;
      const found = this.southFlipPortals.find((p) => p.id === spId);
      this.triggerFlip('north', found?.targetAePortalId);
      return;
    }

    this.raycaster.layers.set(1);
    this.raycaster.setFromCamera(_vec2, this.camera);

    const activeProxies = this.markerEntries
      .filter((e) => {
        if (e.kind === 'station') return this.config.layers.stations;
        if (e.kind === 'lake') return this.config.layers.subglacialLakes;
        if (e.kind === 'wildlife') return this.config.layers.wildlife;
        if (e.kind === 'core') return this.config.layers.iceCores;
        if (e.kind === 'iceberg') return this.config.layers.icebergs;
        return false;
      })
      .map((e) => e.hitProxy);

    const hits = this.raycaster.intersectObjects(activeProxies, false);
    if (hits.length > 0) {
      const data = hits[0].object.userData as SelectedFeature;
      this.setSelectedFeature(data);
      this.callbacks.onSelectFeature(data);
      return;
    }

    if (this.config.layers.landsBeyond && this.landsBeyondBuilt.clickableMeshes.length > 0) {
      this.raycaster.layers.set(0);
      this.raycaster.setFromCamera(_vec2, this.camera);
      const lbHits = this.raycaster.intersectObjects(this.landsBeyondBuilt.clickableMeshes, false);
      if (lbHits.length > 0) {
        const fid = lbHits[0].object.userData?.landsBeyondId as string | undefined;
        if (fid) {
          this.flyToLandsBeyondFeatureById(fid);
          this.callbacks.onSelectLandsBeyond?.(fid);
        }
      }
    }
  };

  private updateLiveCamera(dt: number): void {
    const mode = this.config.liveCamera;
    if (mode === 'manual') return;

    const t = this.simTime;
    const exLift = this.explodeCurrent * 2.15;

    if (mode === 'orbit-recon') {
      const ang = t * 0.14;
      _camGoal.set(Math.sin(ang) * 18.5, 11.8 + Math.sin(t * 0.22) * 2.1, Math.cos(ang) * 18.5);
      _tgtGoal.set(0, 0.2 + exLift * 0.4, 0);
    } else if (mode === 'jetstream') {
      const ang = t * 0.22;
      _camGoal.set(Math.sin(ang) * 9.8, 3.3 + exLift * 0.7, -Math.cos(ang) * 9.8);
      const ahead = ang + 0.55;
      _tgtGoal.set(Math.sin(ahead) * 6.8, 0.45 + exLift * 0.5, -Math.cos(ahead) * 6.8);
    } else if (mode === 'ridge-run') {
      const u = Math.sin(t * 0.2) * 0.5 + 0.5;
      const [ax, az] = latLonToXZ(-74.0, 165.0);
      const [bx, bz] = latLonToXZ(-85.0, 175.0);
      const tx = lerp(ax, bx, u);
      const tz = lerp(az, bz, u);
      _camGoal.set(tx + 2.4, 2.35 + exLift, tz + 1.8);
      _tgtGoal.set(tx - 1.2, 0.35 + exLift, tz - 0.8);
    } else if (mode === 'station-cam') {
      const st = RESEARCH_STATIONS.find((s) => s.id === this.activeStationId) || RESEARCH_STATIONS[0];
      const [sx, sz] = latLonToXZ(st.lat, st.lon);
      const groundY =
        (sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, sx, sz) *
          LAND_ELEV_SCALE *
          this.config.verticalExaggeration +
          0.08) +
        exLift;
      const pan = Math.sin(t * 0.16) * 0.5;
      const lookAng = Math.atan2(-sx, -sz) + pan;
      _camGoal.set(sx - Math.sin(lookAng) * 0.45, groundY + 0.52, sz - Math.cos(lookAng) * 0.45);
      _tgtGoal.set(sx + Math.sin(lookAng) * 4.5, groundY + 0.35, sz + Math.cos(lookAng) * 4.5);
    } else if (mode === 'vehicle-chase' && this.vehicleActive) {
      const isAir = this.vehicleKind === 'twin-otter';
      const sinY = Math.sin(this.vehicleYaw);
      const cosY = Math.cos(this.vehicleYaw);
      const vy = this.vehicleGroup.position.y;
      let targetFov = 45;
      let speedAlpha = 6.5;

      if (this.vehicleCamMode === 'fpv') {
        // Unobstructed driver/pilot eye position aligned with cockpit height & zero near clipping
        const fwdOffset = isAir ? 0.08 : 0.036;
        const eyeHeight = isAir ? 0.135 : 0.072;
        const lookDist = isAir ? 1.9 : 1.35;
        const lookY = isAir ? vy + 0.075 - this.vehiclePitch * 0.8 : vy + 0.044 - this.vehiclePitch * 0.6;
        _camGoal.set(this.vehicleX + sinY * fwdOffset, vy + eyeHeight, this.vehicleZ + cosY * fwdOffset);
        _tgtGoal.set(this.vehicleX + sinY * lookDist, lookY, this.vehicleZ + cosY * lookDist);
        targetFov = isAir ? 66 : 68;
        speedAlpha = 14.0;
      } else if (this.vehicleCamMode === 'overview') {
        const dist = isAir ? 2.6 : 2.1;
        const height = isAir ? 2.8 : 2.3;
        _camGoal.set(this.vehicleX - sinY * dist, vy + height, this.vehicleZ - cosY * dist);
        _tgtGoal.set(this.vehicleX + sinY * 0.25, vy + 0.04, this.vehicleZ + cosY * 0.25);
        targetFov = 42;
        speedAlpha = 5.5;
      } else {
        const dist = isAir ? 0.34 : 0.26;
        const height = isAir ? 0.13 : 0.12;
        const lookAhead = isAir ? 0.34 : 0.24;
        const camX = this.vehicleX - sinY * dist;
        const camZ = this.vehicleZ - cosY * dist;
        const camSurfY = this.getSurfaceWorldY(camX, camZ).y;
        const safeCamY = Math.max(vy + height, camSurfY + 0.09);
        _camGoal.set(camX, safeCamY, camZ);
        _tgtGoal.set(this.vehicleX + sinY * lookAhead, vy + 0.025, this.vehicleZ + cosY * lookAhead);
        targetFov = 52;
        speedAlpha = 8.0;
      }

      const targetNear = this.vehicleCamMode === 'fpv' || this.vehicleCamMode === 'chase' ? 0.02 : 0.12;
      if (Math.abs(this.camera.fov - targetFov) > 0.15 || Math.abs(this.camera.near - targetNear) > 0.005) {
        this.camera.fov = lerp(this.camera.fov, targetFov, 1 - Math.exp(-8 * dt));
        this.camera.near = targetNear;
        this.camera.updateProjectionMatrix();
      }

      const alpha = 1 - Math.exp(-speedAlpha * dt);
      this.camera.position.lerp(_camGoal, alpha);
      this.controls.target.lerp(_tgtGoal, alpha);
      return;
    }

    if (Math.abs(this.camera.fov - 45) > 0.15 || Math.abs(this.camera.near - 0.15) > 0.005) {
      this.camera.fov = lerp(this.camera.fov, 45, 1 - Math.exp(-6 * dt));
      this.camera.near = 0.15;
      this.camera.updateProjectionMatrix();
    }

    const alpha = 1 - Math.exp(-3.2 * dt);
    this.camera.position.lerp(_camGoal, alpha);
    this.controls.target.lerp(_tgtGoal, alpha);
  }

  private projectLabels(): void {
    if (!this.callbacks.onLabelsProject) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const showAe = this.diskSide === 'north' && !this.isFlipping;
    const showPlaces = this.config.layers.labels && !showAe && !this.isFlipping;
    const showStations = this.config.layers.stationLabels && this.config.layers.stations && !showAe && !this.isFlipping;
    const ex = this.config.verticalExaggeration;
    const lift = this.explodeCurrent * 2.15;

    for (let i = 0; i < this.placeProjCache.length; i++) {
      const item = this.placeProjCache[i];
      const out = this.projectedPlaces[i];
      if (item.isAeWorld) {
        if (!showAe) {
          out.visible = false;
          continue;
        }
        const ly = Math.max(0.18, (item.elevY ?? 300) * 0.00018) + 0.16;
        const lDist = this.camera.position.distanceTo(_vec3.set(item.x, ly, item.z));
        if (lDist > 42.0) {
          out.visible = false;
          continue;
        }
        _proj.set(item.x, ly, item.z);
        _proj.project(this.camera);
        out.visible = _proj.z >= -1 && _proj.z <= 1 && Math.abs(_proj.x) <= 1.03 && Math.abs(_proj.y) <= 1.03;
        out.x = (_proj.x * 0.5 + 0.5) * w;
        out.y = (-_proj.y * 0.5 + 0.5) * h;
        continue;
      }
      if (item.isLandsBeyond) {
        if (!showPlaces || !this.config.layers.landsBeyond) {
          out.visible = false;
          continue;
        }
        const ly = item.elevY ?? 1.8;
        const lDist = this.camera.position.distanceTo(_vec3.set(item.x, ly, item.z));
        if (lDist > 20.0) {
          out.visible = false;
          continue;
        }
        _proj.set(item.x, ly, item.z);
        _proj.project(this.camera);
        out.visible = _proj.z >= -1 && _proj.z <= 1 && Math.abs(_proj.x) <= 1.03 && Math.abs(_proj.y) <= 1.03;
        out.x = (_proj.x * 0.5 + 0.5) * w;
        out.y = (-_proj.y * 0.5 + 0.5) * h;
        continue;
      }
      if (!showPlaces || (item.isAfrica && (!this.config.layers.africaContext || this.config.layers.landsBeyond))) {
        out.visible = false;
        continue;
      }
      let py = item.elevY ?? 0.3;
      if (!item.isAfrica) {
        const elev =
          this.config.baseMode === 'bedrock'
            ? Math.max(0, sampleGridBilinear(this.grid.bedrockM, this.grid.res, item.x, item.z))
            : sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, item.x, item.z);
        py = 0.18 + elev * LAND_ELEV_SCALE * ex + lift;
      }
      const pDist = this.camera.position.distanceTo(_vec3.set(item.x, py, item.z));
      const maxPlaceDist = item.isAfrica ? 18.0 : 11.5;
      if (pDist > maxPlaceDist) {
        out.visible = false;
        continue;
      }
      _proj.set(item.x, py, item.z);
      _proj.project(this.camera);
      out.visible = _proj.z >= -1 && _proj.z <= 1 && Math.abs(_proj.x) <= 1.05 && Math.abs(_proj.y) <= 1.05;
      out.x = (_proj.x * 0.5 + 0.5) * w;
      out.y = (-_proj.y * 0.5 + 0.5) * h;
    }

    // Reset placed screen-space collision buffer (zero allocation)
    this.placedLabelXY.length = 0;

    // Pass 1: Selected station always wins and reserves space first
    let selectedIdx = -1;
    if (!showAe && this.selectedFeature?.kind === 'station') {
      selectedIdx = this.stationProjCache.findIndex((s) => s.id === this.selectedFeature?.id);
    }

    const placeStation = (i: number, force: boolean) => {
      const item = this.stationProjCache[i];
      const out = this.projectedStations[i];
      if (!force && !showStations) {
        out.visible = false;
        return;
      }
      const inBedrock = this.config.baseMode === 'bedrock' && this.config.explodeAmount < 0.08;
      const elev = inBedrock
        ? sampleGridBilinear(this.grid.bedrockM, this.grid.res, item.x, item.z)
        : sampleGridBilinear(this.grid.iceSurfaceM, this.grid.res, item.x, item.z);
      const yPos = inBedrock
        ? (elev >= 0 ? elev * LAND_ELEV_SCALE * ex : Math.max(-0.92, elev * BATHY_ELEV_SCALE * ex * 0.88)) + 0.35
        : 0.4 + elev * LAND_ELEV_SCALE * ex + lift;
      _proj.set(item.x, yPos, item.z);
      _proj.project(this.camera);
      const dist = this.camera.position.distanceTo(
        _vec3.set(item.x, yPos, item.z)
      );
      if (
        _proj.z < -1 ||
        _proj.z > 1 ||
        Math.abs(_proj.x) > 1.04 ||
        Math.abs(_proj.y) > 1.04 ||
        (!force && dist > item.maxDist)
      ) {
        out.visible = false;
        return;
      }
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;

      if (!force) {
        const tightZoom = dist < 4.5;
        const minDX = tightZoom ? 34 : 50;
        const minDY = tightZoom ? 11 : 15;
        for (let k = 0; k < this.placedLabelXY.length; k++) {
          const prev = this.placedLabelXY[k];
          if (Math.abs(sx - prev.x) < minDX && Math.abs(sy - prev.y) < minDY) {
            out.visible = false;
            return;
          }
        }
      }
      out.visible = true;
      out.x = sx;
      out.y = sy;
      this.placedLabelXY.push({ x: sx, y: sy });
    };

    if (selectedIdx >= 0) placeStation(selectedIdx, true);
    for (let pTier = 1; pTier <= 3; pTier++) {
      for (let i = 0; i < this.stationProjCache.length; i++) {
        if (i === selectedIdx || this.stationProjCache[i].priority !== pTier) continue;
        placeStation(i, false);
      }
    }

    this.callbacks.onLabelsProject(this.projectedPlaces, this.projectedStations);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    if (this.config.isPlaying) {
      this.simTime += dt;
    }

    this.explodeCurrent = THREE.MathUtils.damp(
      this.explodeCurrent,
      this.config.explodeAmount,
      6.0,
      dt
    );

    const ex = this.explodeCurrent;
    this.bedrockGroup.position.y = -0.35 * ex;
    this.oceanMesh.position.y = 0.035 + 0.42 * ex;
    this.currentSystem.group.position.y = 0.05 + 0.65 * ex;
    this.iceGroup.position.y = 2.15 * ex;
    this.windSystem.object.position.y = 3.15 * ex;
    this.isobarsGroup.position.y = 0.28 + 3.45 * ex;
    this.cloudMesh.position.y = 1.65 + 3.25 * ex;
    this.auroraMesh.position.y = 3.95 * ex;

    this.oceanMat.opacity =
      this.config.baseMode === 'bedrock' ? lerp(0.08, 0.24, ex) : lerp(0.32, 0.22, ex);

    if (this.config.layers.winds) {
      this.windSystem.update(
        this.config.isPlaying ? dt : 0,
        this.simTime,
        this.config.month,
        this.config.windSpeedScale,
        this.config.verticalExaggeration
      );
    }

    if (this.config.layers.currents) {
      this.currentSystem.update(this.simTime);
    }
    // Animate 180-degree physical disk flip
    if (this.isFlipping) {
      const speed = 1 / 1.35;
      if (this.flipProgress < this.flipTarget) {
        this.flipProgress = Math.min(this.flipTarget, this.flipProgress + dt * speed);
      } else {
        this.flipProgress = Math.max(this.flipTarget, this.flipProgress - dt * speed);
      }
      // Smooth cubic ease-in-out
      const t = this.flipProgress;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.flipPivot.rotation.x = eased * Math.PI;
      this.southWorldGroup.visible = true;
      this.northWorldGroup.visible = true;

      // Hide vehicle briefly while disk spins through edge-on
      if (this.vehicleActive) {
        this.vehicleGroup.visible = t < 0.14 || t > 0.86;
      }

      // Pull camera back dramatically so the player watches the full 3D disk rotate
      _camGoal.set(0, 14.5, 36.5);
      _tgtGoal.set(0, 0, 0);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-5.0 * dt));
      this.controls.target.lerp(_tgtGoal, 1 - Math.exp(-5.0 * dt));

      // At midpoint swap active side coordinates & spawn vehicle cleanly
      const nextSide: 'south' | 'north' = this.flipTarget === 1 ? 'north' : 'south';
      if (
        (this.flipTarget === 1 && t >= 0.5 && this.diskSide !== 'north') ||
        (this.flipTarget === 0 && t <= 0.5 && this.diskSide !== 'south')
      ) {
        this.diskSide = nextSide;
        this.portalCooldownSec = 3.2;
        if (this.pendingFlipSpawn) {
          this.vehicleX = this.pendingFlipSpawn.x;
          this.vehicleZ = this.pendingFlipSpawn.z;
          this.vehicleSpeed = 0;
          this.pendingFlipSpawn = null;
        }
        this.callbacks.onDiskSideChange?.(nextSide);
      }

      if (this.flipProgress === this.flipTarget) {
        this.isFlipping = false;
        this.southWorldGroup.visible = this.diskSide === 'south';
        this.northWorldGroup.visible = this.diskSide === 'north';
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.density =
            this.diskSide === 'north'
              ? 0.0042
              : this.config.layers.landsBeyond
                ? 0.0038
                : 0.011;
        }
        if (this.vehicleActive) {
          this.vehicleGroup.visible = this.vehicleCamMode !== 'fpv';
          this.config.liveCamera = 'vehicle-chase';
        } else if (this.diskSide === 'north') {
          this.camGoalPos = new THREE.Vector3(-4, 22, 26);
          this.camGoalTarget = new THREE.Vector3(0, 0.2, 0);
        } else {
          const preset = this.config.layers.landsBeyond
            ? CAMERA_PRESETS['lands-beyond']
            : CAMERA_PRESETS.oblique;
          this.camGoalPos = new THREE.Vector3(...preset.pos);
          this.camGoalTarget = new THREE.Vector3(...preset.target);
        }
      }
    }

    // Animate South-side dimensional portals
    if (this.southWorldGroup.visible) {
      for (let i = 0; i < this.southFlipPortals.length; i++) {
        const p = this.southFlipPortals[i];
        p.mat.uniforms.uTime.value = this.simTime + i * 1.3;
        p.rings[0].rotation.z = this.simTime * 0.52;
        p.rings[1].rotation.y = this.simTime * 0.88;
        const surfY = this.getSurfaceWorldY(p.x, p.z).y;
        p.group.position.y = surfY + 0.04;
      }
    }

    // Update North-Polar AE world & circling Sun/Moon
    if (this.northWorldGroup.visible) {
      if (this.aePlaySun) {
        this.aeUtcHour = (this.aeUtcHour + dt * 1.4) % 24;
        if (now - this.lastAeEmitTs > 180) {
          this.lastAeEmitTs = now;
          this.callbacks.onAeOrbitalTick?.(this.aeUtcHour);
        }
      }
      if (this.aeWorldBuilt) {
        this.aeWorldBuilt.update(
          this.simTime,
          dt,
          this.aeDayOfYear,
          this.aeUtcHour,
          this.aeShowTerminator,
          this.aeShowSunMoon
        );
      }
    }

    if (this.config.layers.landsBeyond && this.southWorldGroup.visible) {
      this.landsBeyondBuilt.update(this.simTime, dt, this.rupesTreeMode, this.showSecondDome);
      if (this.relicMission.group.visible) {
        this.relicMission.update(this.simTime, dt);
      }
    }
    if (this.config.layers.clouds) {
      this.cloudMesh.rotation.z = -this.simTime * 0.042;
    }
    if (this.config.layers.isobars) {
      this.isobarsGroup.rotation.y = -this.simTime * 0.045;
    }
    if (this.config.layers.aurora) {
      this.auroraMat.uniforms.uTime.value = this.simTime;
    }
    if (this.config.layers.wildlife) {
      const t = this.simTime;
      for (let i = 0; i < this.wildlifeAnims.length; i++) {
        const w = this.wildlifeAnims[i];
        const ph = t + w.phase;
        if (w.kind === 'albatross') {
          const orbitAng = ph * 0.55;
          w.actor.position.set(Math.sin(orbitAng) * 0.36, w.baseY + Math.sin(ph * 1.4) * 0.055, Math.cos(orbitAng) * 0.36);
          w.actor.rotation.y = orbitAng + Math.PI * 0.5;
          w.actor.rotation.z = -0.22;
        } else if (w.kind === 'whale') {
          w.actor.position.y = w.baseY + Math.sin(ph * 0.72) * 0.045;
          w.actor.rotation.x = Math.cos(ph * 0.72) * 0.16;
        } else if (w.kind === 'penguin') {
          if (w.penguins && w.penguins.length > 0) {
            for (let pi = 0; pi < w.penguins.length; pi++) {
              const p = w.penguins[pi];
              const pt = t * p.waddleSpeed + w.phase + p.phase;
              const sway = Math.sin(pt);
              const hop = Math.max(0, Math.sin(pt * 2.0)) * p.hopAmp;
              p.group.position.set(p.baseX + sway * 0.012, 0.022 + hop, p.baseZ);
              p.group.rotation.z = sway * 0.2;
              p.group.rotation.y = p.baseYaw + Math.sin(pt * 0.5) * 0.24;
              const flap = 0.25 + Math.abs(Math.sin(pt * 1.6)) * 0.65;
              p.leftFlipper.rotation.z = -flap;
              p.rightFlipper.rotation.z = flap;
              p.head.rotation.y = Math.sin(pt * 0.85) * 0.28;
              p.head.rotation.x = Math.sin(pt * 1.7) * 0.12;
            }
          } else {
            w.actor.rotation.z = Math.sin(ph * 2.1) * 0.08;
          }
        } else {
          // subtle seal breathing rise
          w.actor.scale.y = 1 + Math.sin(ph * 1.1) * 0.04;
        }
      }
    }

    // Expressive dancing penguin troupe summoned ahead of the Snowcat (always grounded to live terrain Y)
    if (this.penguinHuddleGroup.visible) {
      const lift = ex * 2.15;
      this.penguinHuddleGroup.position.y = lift;
      const cosH = Math.cos(this.penguinHuddleGroup.rotation.y);
      const sinH = Math.sin(this.penguinHuddleGroup.rotation.y);
      const t = this.simTime;
      for (let i = 0; i < this.penguinHuddleEntries.length; i++) {
        const p = this.penguinHuddleEntries[i];
        const wx = this.penguinHuddleGroup.position.x + p.baseX * cosH + p.baseZ * sinH;
        const wz = this.penguinHuddleGroup.position.z - p.baseX * sinH + p.baseZ * cosH;
        const by = this.getSurfaceWorldY(wx, wz).y - lift;
        this.penguinHuddleBaseY[i] = by;

        const pt = t * p.waddleSpeed + p.phase;
        const sway = Math.sin(pt);
        const knock = this.penguinKnockTimers[i];
        const hopUnit = p.hopAmp * 0.14;

        if (knock > 0) {
          this.penguinKnockTimers[i] = Math.max(0, knock - dt);
          const recover = Math.min(1, knock / 1.2);
          p.group.position.set(p.baseX, by + 0.002 * recover, p.baseZ);
          p.group.rotation.z = Math.PI * 0.48 * recover;
          p.group.rotation.x = Math.sin(knock * 9) * 0.25 * recover;
          p.group.rotation.y = p.baseYaw + knock * 2.5;
          p.leftFlipper.rotation.z = -1.2;
          p.rightFlipper.rotation.z = 1.2;
          continue;
        }
        p.group.rotation.x = 0;

        if (p.danceStyle === 0) {
          // Classic joyful left-right waddle & flipper flap
          p.group.position.set(
            p.baseX + sway * 0.003,
            by + Math.abs(Math.sin(pt)) * hopUnit * 0.35,
            p.baseZ
          );
          p.group.rotation.z = sway * 0.26;
          p.group.rotation.y = p.baseYaw + sway * p.turnAmp;
          const flap = 0.22 + Math.abs(Math.sin(pt * 1.8)) * 0.82;
          p.leftFlipper.rotation.z = -flap;
          p.rightFlipper.rotation.z = flap;
          p.head.rotation.y = Math.sin(pt * 0.9) * 0.34;
          p.head.rotation.x = Math.sin(pt * 2.0) * 0.14;
        } else if (p.danceStyle === 1) {
          // Happy hop-bounce dance with alternating flipper cheer
          const bounce = Math.max(0, Math.sin(pt * 1.35));
          p.group.position.set(p.baseX, by + bounce * bounce * hopUnit * 0.85, p.baseZ);
          p.group.rotation.z = Math.sin(pt * 0.7) * 0.18;
          p.group.rotation.y = p.baseYaw + Math.sin(pt * 0.55) * 0.45;
          p.leftFlipper.rotation.z = -(0.35 + bounce * 0.95);
          p.rightFlipper.rotation.z = 0.35 + Math.abs(Math.cos(pt * 1.35)) * 0.95;
          p.head.rotation.x = -0.18 * bounce;
          p.head.rotation.z = sway * 0.2;
        } else {
          // Side-shimmy head-bop groove
          p.group.position.set(
            p.baseX + Math.sin(pt * 0.8) * 0.004,
            by + Math.max(0, Math.cos(pt * 2.0)) * hopUnit * 0.45,
            p.baseZ + Math.cos(pt * 0.8) * 0.003
          );
          p.group.rotation.z = Math.cos(pt * 1.2) * 0.24;
          p.group.rotation.y = p.baseYaw + Math.sin(pt * 0.65) * 0.52;
          const wave = Math.sin(pt * 2.2) * 0.5 + 0.5;
          p.leftFlipper.rotation.z = -(0.2 + wave * 0.75);
          p.rightFlipper.rotation.z = 0.2 + (1 - wave) * 0.75;
          p.head.rotation.y = Math.cos(pt * 1.2) * 0.42;
          p.head.rotation.x = Math.sin(pt * 2.4) * 0.16;
        }
      }
    }

    if (!this.isFlipping) {
      this.updateVehicle(dt);
    }

    if (this.adventure.isActive() && !this.isFlipping) {
      const headingDeg =
        ((Math.atan2(Math.sin(this.vehicleYaw), -Math.cos(this.vehicleYaw)) * 180) / Math.PI +
          360) %
        360;
      const out = this.adventure.step({
        dt,
        timeSec: this.simTime,
        activeSide: this.diskSide,
        vehiclePos: this.vehicleGroup.position,
        vehicleYaw: this.vehicleYaw,
        vehicleHeadingDeg: headingDeg,
        isAircraft: this.vehicleKind === 'twin-otter' && this.aircraftAlt > 0.08,
        sampleSurfaceY: (side, sx, sz) => {
          if (side === 'north') {
            return this.aeWorldBuilt ? this.aeWorldBuilt.sampleHeight(sx, sz).worldY : 0;
          }
          const prevSide = this.diskSide;
          this.diskSide = 'south';
          const y = this.getSurfaceWorldY(sx, sz).y;
          this.diskSide = prevSide;
          return y;
        },
        camera: this.camera,
        viewW: this.container.clientWidth || window.innerWidth,
        viewH: this.container.clientHeight || window.innerHeight,
      });
      if (out.playerHit) {
        this.hitShakeTimer = 0.26;
      }
      if (out.respawnAtBase) {
        if (this.diskSide === 'south') {
          this.vehicleX = UNION_GLACIER_X;
          this.vehicleZ = UNION_GLACIER_Z;
        } else {
          this.vehicleX = 0.8;
          this.vehicleZ = 0.8;
        }
        this.vehicleSpeed = 0;
      }
      if (now - this.lastAdvEmitTs > 75) {
        this.lastAdvEmitTs = now;
        this.callbacks.onAdventureTelemetry?.(out.hud, out.reticles);
      }
    }

    if (this.diskSide === 'south') {
      this.deceptionLandmark.update(this.simTime);
    }

    // Live blowing snow crystals when flying low, in station cam, or driving (South side only)
    const showSnow =
      this.diskSide === 'south' &&
      !this.isFlipping &&
      (this.config.liveCamera === 'station-cam' ||
        this.config.liveCamera === 'ridge-run' ||
        this.config.liveCamera === 'jetstream' ||
        (this.vehicleActive && this.vehicleCamMode === 'chase'));
    this.snowSystem.object.visible = showSnow;
    if (showSnow) {
      this.snowSystem.update(
        this.config.isPlaying ? dt : 0,
        this.config.windSpeedScale,
        this.controls.target
      );
    }

    if (!this.isFlipping && this.config.liveCamera !== 'manual') {
      this.updateLiveCamera(dt);
    } else if (this.vehicleActive && this.vehicleCamMode === 'orbit') {
      // Translate Orbit camera & target along with the moving vehicle so you can orbit freely in flight!
      if (this.hasPrevOrbitPos) {
        const dx = this.vehicleGroup.position.x - this.prevOrbitVehiclePos.x;
        const dy = this.vehicleGroup.position.y - this.prevOrbitVehiclePos.y;
        const dz = this.vehicleGroup.position.z - this.prevOrbitVehiclePos.z;
        this.camera.position.x += dx;
        this.camera.position.y += dy;
        this.camera.position.z += dz;
        this.controls.target.x += dx;
        this.controls.target.y += dy;
        this.controls.target.z += dz;
        if (this.camGoalPos && this.camGoalTarget) {
          this.camGoalPos.x += dx;
          this.camGoalPos.y += dy;
          this.camGoalPos.z += dz;
          this.camGoalTarget.x += dx;
          this.camGoalTarget.y += dy;
          this.camGoalTarget.z += dz;
        }
      }
      this.prevOrbitVehiclePos.copy(this.vehicleGroup.position);
      this.hasPrevOrbitPos = true;

      if (this.camGoalPos && this.camGoalTarget) {
        this.camera.position.lerp(this.camGoalPos, 1 - Math.exp(-6.0 * dt));
        this.controls.target.lerp(this.camGoalTarget, 1 - Math.exp(-6.0 * dt));
        _vec3.copy(this.camera.position).sub(this.camGoalPos);
        if (_vec3.length() < 0.04) {
          this.camGoalPos = null;
          this.camGoalTarget = null;
        }
      }
    } else if (this.camGoalPos && this.camGoalTarget) {
      this.camera.position.lerp(this.camGoalPos, 1 - Math.exp(-5.5 * dt));
      this.controls.target.lerp(this.camGoalTarget, 1 - Math.exp(-5.5 * dt));
      _vec3.copy(this.camera.position).sub(this.camGoalPos);
      if (_vec3.length() < 0.05) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    if (this.hitShakeTimer > 0) {
      this.hitShakeTimer = Math.max(0, this.hitShakeTimer - dt);
      const amp = this.hitShakeTimer * 0.14;
      this.camera.position.x += Math.sin(this.simTime * 55) * amp;
      this.camera.position.y += Math.cos(this.simTime * 68) * amp * 0.7;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.projectLabels();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public setRupesTreeMode(enabled: boolean): void {
    this.rupesTreeMode = enabled;
  }

  public setSecondDomeVisible(visible: boolean): void {
    this.showSecondDome = visible;
  }

  public triggerFlip(targetSide?: 'south' | 'north', targetAePortalId?: string): void {
    const dest: 'south' | 'north' = targetSide ?? (this.diskSide === 'south' ? 'north' : 'south');
    if (this.isFlipping || dest === this.diskSide) return;
    questAudio.playBoost();
    this.flipTarget = dest === 'north' ? 1 : 0;
    this.isFlipping = true;
    this.camGoalPos = null;
    this.camGoalTarget = null;
    this.probeReticle.visible = false;
    this.callbacks.onHoverProbe(null);

    if (dest === 'north') {
      this.ensureAeWorld();
      const aePortal =
        AE_RETURN_PORTALS.find((p) => p.id === targetAePortalId) ?? AE_RETURN_PORTALS[2];
      const [px, pz] = aeLatLonToXZ(aePortal.lat, aePortal.lon);
      // Offset slightly so player doesn't sit directly inside the return trigger
      this.pendingFlipSpawn = { side: 'north', x: px + 0.9, z: pz + 0.6 };
    } else {
      this.pendingFlipSpawn = {
        side: 'south',
        x: UNION_GLACIER_X,
        z: UNION_GLACIER_Z,
      };
    }
  }

  public flipDisk(): void {
    this.triggerFlip();
  }

  public setAeState(opts: {
    dayOfYear?: number;
    utcHour?: number;
    showTerminator?: boolean;
    showSunMoon?: boolean;
    playSun?: boolean;
  }): void {
    if (typeof opts.dayOfYear === 'number') this.aeDayOfYear = opts.dayOfYear;
    if (typeof opts.utcHour === 'number') this.aeUtcHour = opts.utcHour;
    if (typeof opts.showTerminator === 'boolean') this.aeShowTerminator = opts.showTerminator;
    if (typeof opts.showSunMoon === 'boolean') this.aeShowSunMoon = opts.showSunMoon;
    if (typeof opts.playSun === 'boolean') this.aePlaySun = opts.playSun;
  }

  public flyToLandsBeyondFeatureById(id: string): void {
    const cam = getLandsBeyondFeatureCamera(id);
    if (!cam) return;
    this.camGoalTarget = cam.target;
    this.camGoalPos = cam.pos;
  }

  public flyToLandsBeyondFeature(feat: LandsBeyondFeature): void {
    this.flyToLandsBeyondFeatureById(feat.id);
  }

  public setAdventureActive(active: boolean, preferredKind?: VehicleKind): void {
    this.adventure.setActive(active);
    if (active) {
      this.spawnAtDeceptionIsland(preferredKind ?? this.vehicleKind);
      this.relicMission.group.visible = false;
    } else {
      this.relicMission.group.visible = Boolean(this.config.layers.landsBeyond) && this.vehicleActive;
    }
  }

  public fireAdventureLaser(): boolean {
    if (!this.adventure.isActive() || this.isFlipping) return false;
    return this.adventure.fireLaser(
      this.diskSide,
      this.vehicleGroup.position,
      this.vehicleYaw,
      this.vehicleKind === 'twin-otter'
    );
  }

  public fireAdventureMissiles(): boolean {
    if (!this.adventure.isActive() || this.isFlipping) return false;
    return this.adventure.fireRainbowMissiles(
      this.diskSide,
      this.vehicleGroup.position,
      this.vehicleYaw
    );
  }

  public purchaseAdventureUpgrade(key: UpgradeKey): boolean {
    return this.adventure.purchaseUpgrade(key);
  }

  public advanceAdventureDialogue(): void {
    this.adventure.advanceDialogue();
  }

  public toggleAdventureMute(): boolean {
    return this.adventure.toggleMute();
  }

  public resetAdventureProgress(): void {
    this.adventure.resetProgress();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.windSystem.dispose();
    this.snowSystem.dispose();
    this.vehicleWake.dispose();
    this.terminatorRig.dispose();
    this.landsBeyondBuilt.dispose();
    this.relicMission.dispose();
    this.adventure.dispose();
    this.deceptionLandmark.dispose();
    this.aeWorldBuilt?.dispose();
    for (const p of this.southFlipPortals) {
      p.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }
    this.currentSystem.dispose();
    if (this.activeIceTex && this.activeIceTex !== this.activeBedrockTex) {
      this.activeIceTex.dispose();
    }
    this.activeBedrockTex?.dispose();
    this.activeSeaIceTex?.dispose();
    this.iceWireMat.dispose();
    this.bedrockWireMat.dispose();
    this.controls.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
