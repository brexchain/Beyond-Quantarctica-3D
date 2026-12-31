/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { aeLatLonToXZ } from './aeWorldData';
import { LANDS_BEYOND_FEATURES, OUTER_WORLD_CONFIG } from './landsBeyondData';
import { DEG2RAD, latLonToXZ } from './polarMath';
import { UNION_GLACIER_X, UNION_GLACIER_Z } from './relicMissionData';

export const DECEPTION_ISLAND_LAT = -62.976;
export const DECEPTION_ISLAND_LON = -60.675;
export const [DECEPTION_ISLAND_X, DECEPTION_ISLAND_Z] = latLonToXZ(
  DECEPTION_ISLAND_LAT,
  DECEPTION_ISLAND_LON
);
export const [SOUTH_AMERICA_X, SOUTH_AMERICA_Z] = latLonToXZ(-54.8, -68.3);

export type AdventureSide = 'south' | 'north';

export type EnemyKind =
  | 'beetle'
  | 'rover'
  | 'drone'
  | 'sprite'
  | 'boss-serpent'
  | 'boss-automaton';

export type UpgradeKey = 'laser' | 'missile' | 'shield' | 'engine' | 'magnet';

export interface UpgradeLevels {
  laser: number; // 1..4
  missile: number; // 1..4
  shield: number; // 1..4
  engine: number; // 1..4
  magnet: number; // 1..4
}

export interface UpgradeSpec {
  key: UpgradeKey;
  label: string;
  effectLabel: (lvl: number) => string;
  costs: Array<{ coins: number; gems: number }>; // index 0 = 1->2, 1 = 2->3, 2 = 3->4
  accentColor: string;
}

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: 'laser',
    label: 'Laser Power',
    effectLabel: (l) => `${16 + (l - 1) * 10} dmg`,
    costs: [
      { coins: 35, gems: 1 },
      { coins: 80, gems: 3 },
      { coins: 150, gems: 6 },
    ],
    accentColor: '#38bdf8',
  },
  {
    key: 'missile',
    label: 'Rainbow Missiles',
    effectLabel: (l) => `${l === 4 ? 5 : l} lock${l === 1 ? '' : 's'}`,
    costs: [
      { coins: 45, gems: 2 },
      { coins: 95, gems: 4 },
      { coins: 175, gems: 7 },
    ],
    accentColor: '#f472b6',
  },
  {
    key: 'shield',
    label: 'Shield Hearts',
    effectLabel: (l) => `${[4, 5, 6, 8][l - 1]} hearts`,
    costs: [
      { coins: 30, gems: 1 },
      { coins: 75, gems: 2 },
      { coins: 140, gems: 5 },
    ],
    accentColor: '#fb7185',
  },
  {
    key: 'engine',
    label: 'Turbo Engine',
    effectLabel: (l) => `+${(l - 1) * 18}% speed`,
    costs: [
      { coins: 40, gems: 1 },
      { coins: 85, gems: 3 },
      { coins: 155, gems: 5 },
    ],
    accentColor: '#fbbf24',
  },
  {
    key: 'magnet',
    label: 'Loot Magnet',
    effectLabel: (l) => `${(1.1 + (l - 1) * 0.65).toFixed(1)} m pull`,
    costs: [
      { coins: 25, gems: 0 },
      { coins: 60, gems: 2 },
      { coins: 120, gems: 4 },
    ],
    accentColor: '#34d399',
  },
];

export interface StoryChapter {
  index: number;
  title: string;
  speaker: string;
  text: string;
  goalSummary: string;
  preferredSide: AdventureSide;
  targetX: number;
  targetZ: number;
  targetLabel: string;
  targetColor: string;
}

export interface CoinSpawn {
  id: string;
  side: AdventureSide;
  x: number;
  z: number;
  altOffset: number;
  value: number;
}

export interface GemSpawn {
  id: string;
  side: AdventureSide;
  x: number;
  z: number;
  altOffset: number;
  value: number;
  color: string;
}

export interface ShardSpawn {
  id: string;
  name: string;
  side: AdventureSide;
  x: number;
  z: number;
  altOffset: number;
  color: string;
  isRelic?: 'sun' | 'moon';
  unlockedByBossId?: string;
}

export interface EnemySpawn {
  id: string;
  name: string;
  side: AdventureSide;
  kind: EnemyKind;
  x: number;
  z: number;
  altOffset: number;
  patrolRadius: number;
  patrolSpeed: number;
  hp: number;
  rewardCoins: number;
  rewardGems: number;
  isBoss?: boolean;
  dropShardId?: string;
}

export interface AdventureSaveData {
  version: 1;
  goldCoins: number;
  gems: number;
  upgrades: UpgradeLevels;
  collectedCoinIds: string[];
  collectedGemIds: string[];
  collectedShardIds: string[];
  sunRelicFound: boolean;
  moonRelicFound: boolean;
  defeatedBossIds: string[];
  storyChapterIndex: number;
  dialogueDismissedChapter: number;
  adventureCompleted: boolean;
  elapsedSec: number;
  bestTimeSec: number | null;
  muted: boolean;
  totalEnemiesDefeated: number;
}

export const CROWN_SAVE_KEY_V1 = 'quantarctica_crown_adventure_v1';

export const DEFAULT_UPGRADES: UpgradeLevels = {
  laser: 1,
  missile: 1,
  shield: 1,
  engine: 1,
  magnet: 1,
};

export function createDefaultSave(): AdventureSaveData {
  return {
    version: 1,
    goldCoins: 0,
    gems: 0,
    upgrades: { ...DEFAULT_UPGRADES },
    collectedCoinIds: [],
    collectedGemIds: [],
    collectedShardIds: [],
    sunRelicFound: false,
    moonRelicFound: false,
    defeatedBossIds: [],
    storyChapterIndex: 0,
    dialogueDismissedChapter: -1,
    adventureCompleted: false,
    elapsedSec: 0,
    bestTimeSec: null,
    muted: false,
    totalEnemiesDefeated: 0,
  };
}

export function loadAdventureSave(): AdventureSaveData {
  try {
    const raw = window.localStorage.getItem(CROWN_SAVE_KEY_V1);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<AdventureSaveData>;
    return {
      ...createDefaultSave(),
      ...parsed,
      upgrades: { ...DEFAULT_UPGRADES, ...(parsed.upgrades ?? {}) },
      collectedCoinIds: Array.isArray(parsed.collectedCoinIds) ? parsed.collectedCoinIds : [],
      collectedGemIds: Array.isArray(parsed.collectedGemIds) ? parsed.collectedGemIds : [],
      collectedShardIds: Array.isArray(parsed.collectedShardIds) ? parsed.collectedShardIds : [],
      defeatedBossIds: Array.isArray(parsed.defeatedBossIds) ? parsed.defeatedBossIds : [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistAdventureSave(save: AdventureSaveData): void {
  try {
    window.localStorage.setItem(CROWN_SAVE_KEY_V1, JSON.stringify(save));
  } catch {
    // ignore storage errors
  }
}

export function getMaxHearts(shieldLevel: number): number {
  return [4, 5, 6, 8][Math.min(3, Math.max(0, shieldLevel - 1))];
}

export function getLaserDamage(laserLevel: number): number {
  return 16 + (laserLevel - 1) * 10;
}

export function getMaxMissileLocks(missileLevel: number): number {
  return missileLevel >= 4 ? 5 : missileLevel;
}

export function getEngineMultiplier(engineLevel: number): number {
  return 1 + (engineLevel - 1) * 0.18;
}

export function getMagnetRadius(magnetLevel: number): number {
  return 1.15 + (magnetLevel - 1) * 0.65;
}

function lbXZ(featureId: string, angleOffset = 0, radiusOffset = 0): [number, number] {
  const f = LANDS_BEYOND_FEATURES.find((item) => item.id === featureId);
  const ang = ((f?.angleDeg ?? 20) + angleOffset) * DEG2RAD;
  const r = (f?.radiusScene ?? 18.5) + radiusOffset;
  return [Math.sin(ang) * r, -Math.cos(ang) * r];
}

// ---------------------------------------------------------------------------
// 7 Rainbow Shards + Sun & Moon Relics
// ---------------------------------------------------------------------------
const [hypX, hypZ] = lbXZ('hyperborea', 0, -0.5);
const [tarX, tarZ] = lbXZ('tartaria', 2, -0.4);
const [lemX, lemZ] = lbXZ('lemuria', 0, -0.6);
const [yggX, yggZ] = lbXZ('yggdrasil-tree', 4, -0.5);
const [ketX, ketZ] = lbXZ('kether', 0, -0.7);
const [rupX, rupZ] = lbXZ('rupes-nigra', -2, 0.7);
const [edeX, edeZ] = lbXZ('eden', 0, 0.0);

const [himX, himZ] = aeLatLonToXZ(28.5, 86.5);
const [andX, andZ] = aeLatLonToXZ(-22, -68);
const [rocX, rocZ] = aeLatLonToXZ(45, -110);
const [alpX, alpZ] = aeLatLonToXZ(46.5, 10.5);
const [sunRelX, sunRelZ] = aeLatLonToXZ(23.4, 28.0);
const [moonRelX, moonRelZ] = aeLatLonToXZ(14.0, -138.0);
const [afrX, afrZ] = aeLatLonToXZ(4.0, 22.0);
const [ausX, ausZ] = aeLatLonToXZ(-25.0, 134.0);
const [arcX, arcZ] = aeLatLonToXZ(82.0, 0.0);

export const SHARD_SPAWNS: ShardSpawn[] = [
  {
    id: 'shard-crimson',
    name: 'Union Crimson Shard',
    side: 'south',
    x: UNION_GLACIER_X + 1.85,
    z: UNION_GLACIER_Z - 1.1,
    altOffset: 0.25,
    color: '#fb7185',
  },
  {
    id: 'shard-amber',
    name: 'Hyperborea Gold Shard',
    side: 'south',
    x: hypX,
    z: hypZ,
    altOffset: 0.35,
    color: '#fbbf24',
  },
  {
    id: 'shard-emerald',
    name: 'Tartaria Emerald Shard',
    side: 'south',
    x: tarX,
    z: tarZ,
    altOffset: 0.35,
    color: '#34d399',
  },
  {
    id: 'shard-cyan',
    name: 'Lemuria Aqua Shard',
    side: 'south',
    x: lemX,
    z: lemZ,
    altOffset: 0.35,
    color: '#38bdf8',
  },
  {
    id: 'shard-violet',
    name: 'Serpent Spectrum Shard',
    side: 'south',
    x: yggX,
    z: yggZ,
    altOffset: 0.65,
    color: '#a78bfa',
    unlockedByBossId: 'boss-serpent',
  },
  {
    id: 'shard-indigo',
    name: 'Andes Starlight Shard',
    side: 'north',
    x: andX,
    z: andZ,
    altOffset: 0.45,
    color: '#818cf8',
  },
  {
    id: 'shard-rainbow',
    name: 'Himalaya Crown Shard',
    side: 'north',
    x: himX,
    z: himZ,
    altOffset: 0.95,
    color: '#f472b6',
    unlockedByBossId: 'boss-automaton',
  },
  // Sun & Moon Relics on the flipped AE plane!
  {
    id: 'relic-sun',
    name: 'Solaris Sun Relic',
    side: 'north',
    x: sunRelX,
    z: sunRelZ,
    altOffset: 0.55,
    color: '#fde047',
    isRelic: 'sun',
  },
  {
    id: 'relic-moon',
    name: 'Selene Moon Relic',
    side: 'north',
    x: moonRelX,
    z: moonRelZ,
    altOffset: 0.55,
    color: '#e0f2fe',
    isRelic: 'moon',
  },
];

export const TOTAL_RAINBOW_SHARDS = SHARD_SPAWNS.filter((s) => !s.isRelic).length; // 7

// ---------------------------------------------------------------------------
// Story Chapters (Data-driven & expandable)
// ---------------------------------------------------------------------------
export const STORY_CHAPTERS: StoryChapter[] = [
  {
    index: 0,
    title: 'Chapter 1: The Broken Crown',
    speaker: 'Captain Aurora',
    text: 'Welcome to Deception Island! Fly your Twin Otter or drive your Snowcat past the South Shetland stations, scoop the gold coins across Drake Passage, pop Frost Beetles with Space (laser) or E (rainbow missiles), and claim the Crimson Shard.',
    goalSummary: 'Explore Deception Island & claim the Crimson Shard.',
    preferredSide: 'south',
    targetX: UNION_GLACIER_X + 1.85,
    targetZ: UNION_GLACIER_Z - 1.1,
    targetLabel: 'Crimson Shard',
    targetColor: '#fb7185',
  },
  {
    index: 1,
    title: 'Chapter 2: Beyond the Ice Wall',
    speaker: 'Captain Aurora',
    text: 'Nice shot, Explorer! Head out past Morris Strait into the Lands Beyond. Follow the coin arcs and gather the shards at Hyperborea, Tartaria, and Lemuria.',
    goalSummary: 'Collect 3+ Rainbow Shards across the Outer Ring.',
    preferredSide: 'south',
    targetX: hypX,
    targetZ: hypZ,
    targetLabel: 'Hyperborea Shard',
    targetColor: '#fbbf24',
  },
  {
    index: 2,
    title: 'Chapter 3: Serpent of Bifröst',
    speaker: 'Captain Aurora',
    text: 'A playful Shadow Serpent Sentinel is guarding the Spectrum Shard by Yggdrasil! Hold E or Shift to launch homing rainbow missiles and win its shard.',
    goalSummary: 'Defeat the Shadow Serpent Sentinel near Yggdrasil.',
    preferredSide: 'south',
    targetX: yggX,
    targetZ: yggZ,
    targetLabel: 'Serpent Sentinel',
    targetColor: '#a78bfa',
  },
  {
    index: 3,
    title: 'Chapter 4: Flip to the Other Sky',
    speaker: 'Captain Aurora',
    text: 'Whoa—the dimensional portals are glowing! Drive into a Rift Portal (or press F) to flip the disk to the North-Polar World and recover the Sun Relic and Moon Relic.',
    goalSummary: 'Recover the Sun & Moon Relics on the AE World.',
    preferredSide: 'north',
    targetX: sunRelX,
    targetZ: sunRelZ,
    targetLabel: 'Sun Relic',
    targetColor: '#fde047',
  },
  {
    index: 4,
    title: 'Chapter 5: Crown of the Two Skies',
    speaker: 'Captain Aurora',
    text: 'The Cloud-Crown Automaton hovers above the Himalayas with the final Rainbow Shard! Defeat it, bring home any missing shards, and watch the Crown light up Union Glacier!',
    goalSummary: 'Defeat the Cloud-Crown Automaton & restore the Crown.',
    preferredSide: 'north',
    targetX: himX,
    targetZ: himZ,
    targetLabel: 'Cloud-Crown Boss',
    targetColor: '#f472b6',
  },
];

// ---------------------------------------------------------------------------
// Gold Coin Trails & Gem Shrines
// ---------------------------------------------------------------------------
export const COIN_SPAWNS: CoinSpawn[] = (() => {
  const coins: CoinSpawn[] = [];
  let idx = 0;

  // Trail 0: Deception Island caldera loop -> South Shetland Islands -> Drake Passage
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    coins.push({
      id: `c-dec-${idx++}`,
      side: 'south',
      x: DECEPTION_ISLAND_X + Math.cos(a) * 0.42,
      z: DECEPTION_ISLAND_Z + Math.sin(a) * 0.42,
      altOffset: 0.14,
      value: 5,
    });
  }
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    coins.push({
      id: `c-drake-${idx++}`,
      side: 'south',
      x: DECEPTION_ISLAND_X + (SOUTH_AMERICA_X - DECEPTION_ISLAND_X) * t * 0.72,
      z: DECEPTION_ISLAND_Z + (SOUTH_AMERICA_Z - DECEPTION_ISLAND_Z) * t * 0.72,
      altOffset: 0.15,
      value: 5,
    });
  }

  // Trail 1: Union Glacier -> Crimson Shard
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    coins.push({
      id: `c-ug-${idx++}`,
      side: 'south',
      x: UNION_GLACIER_X + 1.85 * t,
      z: UNION_GLACIER_Z - 1.1 * t,
      altOffset: 0.16,
      value: 5,
    });
  }

  // Trail 2: Morris Strait leading out into Outer World
  const mRad = OUTER_WORLD_CONFIG.morrisStraitAngleDeg * DEG2RAD;
  for (let r = 9.0; r <= 17.5; r += 1.4) {
    coins.push({
      id: `c-ms-${idx++}`,
      side: 'south',
      x: Math.sin(mRad) * r,
      z: -Math.cos(mRad) * r,
      altOffset: 0.18,
      value: 5,
    });
  }

  // Outer Ring Highway Coin Arc (every 15 degrees!)
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = deg * DEG2RAD;
    const r = 16.5;
    coins.push({
      id: `c-ring-${idx++}`,
      side: 'south',
      x: Math.sin(rad) * r,
      z: -Math.cos(rad) * r,
      altOffset: 0.22,
      value: 5,
    });
  }

  // South Pole spiral coins
  for (let i = 0; i < 8; i++) {
    const rad = (i / 8) * Math.PI * 2;
    coins.push({
      id: `c-sp-${idx++}`,
      side: 'south',
      x: Math.sin(rad) * 2.4,
      z: -Math.cos(rad) * 2.4,
      altOffset: 0.18,
      value: 5,
    });
  }

  // North-Polar AE World Equator Coin Ring
  for (let lon = -180; lon < 180; lon += 24) {
    const [x, z] = aeLatLonToXZ(0, lon);
    coins.push({
      id: `c-ae-eq-${idx++}`,
      side: 'north',
      x,
      z,
      altOffset: 0.26,
      value: 5,
    });
  }

  // North-Polar AE Tropic of Cancer Arc toward Sun Relic
  for (let lon = -30; lon <= 120; lon += 25) {
    const [x, z] = aeLatLonToXZ(23.4, lon);
    coins.push({
      id: `c-ae-can-${idx++}`,
      side: 'north',
      x,
      z,
      altOffset: 0.28,
      value: 5,
    });
  }

  return coins;
})();

export const GEM_SPAWNS: GemSpawn[] = [
  { id: 'g-rup', side: 'south', x: rupX, z: rupZ, altOffset: 0.35, value: 2, color: '#a78bfa' },
  { id: 'g-ede', side: 'south', x: edeX, z: edeZ, altOffset: 0.35, color: '#2dd4bf', value: 2 },
  { id: 'g-ket', side: 'south', x: ketX, z: ketZ, altOffset: 0.4, color: '#38bdf8', value: 2 },
  { id: 'g-sp', side: 'south', x: 0.4, z: 0.4, altOffset: 0.3, color: '#f472b6', value: 2 },
  { id: 'g-roc', side: 'north', x: rocX, z: rocZ, altOffset: 0.45, color: '#34d399', value: 2 },
  { id: 'g-alp', side: 'north', x: alpX, z: alpZ, altOffset: 0.45, color: '#38bdf8', value: 2 },
  { id: 'g-afr', side: 'north', x: afrX, z: afrZ, altOffset: 0.38, color: '#fbbf24', value: 2 },
  { id: 'g-aus', side: 'north', x: ausX, z: ausZ, altOffset: 0.38, color: '#fb7185', value: 2 },
  { id: 'g-arc', side: 'north', x: arcX, z: arcZ, altOffset: 0.32, color: '#e0f2fe', value: 2 },
];

// ---------------------------------------------------------------------------
// Friendly Enemies & Mini-Boss Guardians across Both Realms
// ---------------------------------------------------------------------------
export const ENEMY_SPAWNS: EnemySpawn[] = (() => {
  const [ugP1x, ugP1z] = latLonToXZ(-78.0, -98.0);
  const [spPatX, spPatZ] = latLonToXZ(-84.5, 45.0);
  const [drkX, drkZ] = lbXZ('hyperborea', 10, 0.5);
  const [tarEx, tarEz] = lbXZ('tartaria', -10, 0.2);
  const [lemEx, lemEz] = lbXZ('lemuria', 12, -0.5);
  const [ketEx, ketEz] = lbXZ('kether', -8, 0.0);

  return [
    // South: Deception Island & Antarctica Starter Patrols (friendly, easy for 10-year-olds!)
    {
      id: 'e-drone-deception',
      name: 'Drake Breeze Drone',
      side: 'south',
      kind: 'drone',
      x: DECEPTION_ISLAND_X - 0.85,
      z: DECEPTION_ISLAND_Z - 0.12,
      altOffset: 0.22,
      patrolRadius: 0.45,
      patrolSpeed: 0.65,
      hp: 32,
      rewardCoins: 15,
      rewardGems: 1,
    },
    {
      id: 'e-beetle-1',
      name: 'Frost Beetle',
      side: 'south',
      kind: 'beetle',
      x: UNION_GLACIER_X + 1.25,
      z: UNION_GLACIER_Z - 0.55,
      altOffset: 0.08,
      patrolRadius: 0.55,
      patrolSpeed: 0.7,
      hp: 36,
      rewardCoins: 15,
      rewardGems: 0,
    },
    {
      id: 'e-beetle-2',
      name: 'Frost Beetle',
      side: 'south',
      kind: 'beetle',
      x: ugP1x,
      z: ugP1z,
      altOffset: 0.08,
      patrolRadius: 0.85,
      patrolSpeed: 0.8,
      hp: 36,
      rewardCoins: 15,
      rewardGems: 1,
    },
    {
      id: 'e-rover-1',
      name: 'Gloom Rover',
      side: 'south',
      kind: 'rover',
      x: spPatX,
      z: spPatZ,
      altOffset: 0.14,
      patrolRadius: 1.2,
      patrolSpeed: 0.9,
      hp: 50,
      rewardCoins: 20,
      rewardGems: 1,
    },
    // South: Outer World Lands Beyond Drones & Rovers
    {
      id: 'e-drone-hyp',
      name: 'Cloud Drone',
      side: 'south',
      kind: 'drone',
      x: drkX,
      z: drkZ,
      altOffset: 0.85,
      patrolRadius: 1.6,
      patrolSpeed: 0.85,
      hp: 48,
      rewardCoins: 20,
      rewardGems: 1,
    },
    {
      id: 'e-rover-tar',
      name: 'Gloom Rover',
      side: 'south',
      kind: 'rover',
      x: tarEx,
      z: tarEz,
      altOffset: 0.16,
      patrolRadius: 1.5,
      patrolSpeed: 0.8,
      hp: 56,
      rewardCoins: 25,
      rewardGems: 1,
    },
    {
      id: 'e-drone-lem',
      name: 'Cloud Drone',
      side: 'south',
      kind: 'drone',
      x: lemEx,
      z: lemEz,
      altOffset: 0.95,
      patrolRadius: 1.8,
      patrolSpeed: 0.95,
      hp: 52,
      rewardCoins: 25,
      rewardGems: 1,
    },
    {
      id: 'e-drone-ket',
      name: 'Cloud Drone',
      side: 'south',
      kind: 'drone',
      x: ketEx,
      z: ketEz,
      altOffset: 0.95,
      patrolRadius: 1.6,
      patrolSpeed: 0.9,
      hp: 58,
      rewardCoins: 25,
      rewardGems: 1,
    },
    // South Mini-Boss: Shadow Serpent Sentinel
    {
      id: 'boss-serpent',
      name: 'Shadow Serpent Sentinel',
      side: 'south',
      kind: 'boss-serpent',
      x: yggX,
      z: yggZ,
      altOffset: 0.72,
      patrolRadius: 1.75,
      patrolSpeed: 0.72,
      hp: 210,
      rewardCoins: 80,
      rewardGems: 4,
      isBoss: true,
      dropShardId: 'shard-violet',
    },

    // North-Polar AE World Enemies (Sky Sprites + Ground Rovers)
    {
      id: 'e-ae-sprite-1',
      name: 'Storm Sprite',
      side: 'north',
      kind: 'sprite',
      x: afrX,
      z: afrZ,
      altOffset: 0.85,
      patrolRadius: 1.7,
      patrolSpeed: 0.9,
      hp: 54,
      rewardCoins: 25,
      rewardGems: 1,
    },
    {
      id: 'e-ae-sprite-2',
      name: 'Storm Sprite',
      side: 'north',
      kind: 'sprite',
      x: andX,
      z: andZ,
      altOffset: 0.9,
      patrolRadius: 1.5,
      patrolSpeed: 0.85,
      hp: 54,
      rewardCoins: 25,
      rewardGems: 1,
    },
    {
      id: 'e-ae-drone-1',
      name: 'Cloud Drone',
      side: 'north',
      kind: 'drone',
      x: rocX,
      z: rocZ,
      altOffset: 0.95,
      patrolRadius: 1.7,
      patrolSpeed: 0.92,
      hp: 58,
      rewardCoins: 25,
      rewardGems: 1,
    },
    {
      id: 'e-ae-rover-1',
      name: 'Gloom Rover',
      side: 'north',
      kind: 'rover',
      x: ausX,
      z: ausZ,
      altOffset: 0.16,
      patrolRadius: 1.5,
      patrolSpeed: 0.8,
      hp: 62,
      rewardCoins: 28,
      rewardGems: 1,
    },
    // North AE Mini-Boss: Cloud-Crown Automaton over the Himalayas!
    {
      id: 'boss-automaton',
      name: 'Cloud-Crown Automaton',
      side: 'north',
      kind: 'boss-automaton',
      x: himX,
      z: himZ,
      altOffset: 1.25,
      patrolRadius: 1.65,
      patrolSpeed: 0.65,
      hp: 260,
      rewardCoins: 110,
      rewardGems: 5,
      isBoss: true,
      dropShardId: 'shard-rainbow',
    },
  ];
})();
