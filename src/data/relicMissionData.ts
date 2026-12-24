/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LANDS_BEYOND_FEATURES, OUTER_WORLD_CONFIG } from './landsBeyondData';
import { DEG2RAD, latLonToXZ } from './polarMath';

export interface IslandRelicDef {
  id: string;
  featureId: string;
  name: string;
  shortName: string;
  islandLabel: string;
  angleDeg: number;
  radiusScene: number;
  x: number;
  z: number;
  color: string;
  shape: 'octa' | 'prism' | 'crown' | 'seed' | 'spire' | 'orb' | 'gyro' | 'star';
}

export interface BoostGateDef {
  id: string;
  label: string;
  angleDeg: number;
  radiusScene: number;
  x: number;
  z: number;
  color: string;
}

export const UNION_GLACIER_LAT = -79.768;
export const UNION_GLACIER_LON = -83.262;
export const [UNION_GLACIER_X, UNION_GLACIER_Z] = latLonToXZ(UNION_GLACIER_LAT, UNION_GLACIER_LON);

export const MORRIS_STRAIT_GATE_RADIUS = 13.6;

function buildRelicDef(
  id: string,
  featureId: string,
  name: string,
  shortName: string,
  color: string,
  shape: IslandRelicDef['shape'],
  fallbackAngle: number,
  fallbackRadius: number,
  fallbackLabel: string,
  radiusOffset = 0,
  angleOffsetDeg = 0
): IslandRelicDef {
  const feat = LANDS_BEYOND_FEATURES.find((f) => f.id === featureId);
  const angleDeg = (feat?.angleDeg ?? fallbackAngle) + angleOffsetDeg;
  const radiusScene = (feat?.radiusScene ?? fallbackRadius) + radiusOffset;
  const rad = angleDeg * DEG2RAD;
  return {
    id,
    featureId,
    name,
    shortName,
    islandLabel: feat?.shortLabel ?? fallbackLabel,
    angleDeg,
    radiusScene,
    x: Math.sin(rad) * radiusScene,
    z: -Math.cos(rad) * radiusScene,
    color,
    shape,
  };
}

/**
 * 8 iconic island relics encircling the Second Dome ring.
 * Players scoop them up by driving (Snowcat) or flying low (Twin Otter)
 * and return them to Union Glacier Base in Antarctica.
 */
export const ISLAND_RELICS: IslandRelicDef[] = [
  buildRelicDef(
    'relic-hyperborea',
    'hyperborea',
    'Hyperborea Sun-Compass',
    'Sun-Compass',
    '#f59e0b',
    'octa',
    22,
    18.8,
    'Hyperborea',
    -0.8,
    0
  ),
  buildRelicDef(
    'relic-rupes',
    'rupes-nigra',
    'Rupes Nigra Lodestone',
    'Lodestone',
    '#a78bfa',
    'prism',
    348,
    15.6,
    'Rupes Nigra',
    0.75,
    4
  ),
  buildRelicDef(
    'relic-tartaria',
    'tartaria',
    'Tartaria Brass Astrolabe',
    'Astrolabe',
    '#eab308',
    'gyro',
    86,
    19.8,
    'Tartaria',
    -0.5,
    -2
  ),
  buildRelicDef(
    'relic-eden',
    'eden',
    'Eden Living Chalice',
    'Living Chalice',
    '#2dd4bf',
    'orb',
    132,
    18.2,
    'Eden',
    0.0,
    2
  ),
  buildRelicDef(
    'relic-lemuria',
    'lemuria',
    'Lemuria Rose Quartz',
    'Rose Quartz',
    '#f472b6',
    'spire',
    166,
    19.2,
    'Lemuria',
    -0.4,
    0
  ),
  buildRelicDef(
    'relic-asgard',
    'asgard-yggdrasil',
    'Asgard Valkyrie Crest',
    'Valkyrie Crest',
    '#fbbf24',
    'crown',
    206,
    21.0,
    'Asgard',
    -0.85,
    -2
  ),
  buildRelicDef(
    'relic-yggdrasil',
    'yggdrasil-tree',
    'Yggdrasil Amber Seed',
    'Amber Seed',
    '#34d399',
    'seed',
    238,
    19.2,
    'Yggdrasil',
    -0.65,
    2
  ),
  buildRelicDef(
    'relic-kether',
    'kether',
    'Kether Twin-Spire Prism',
    'Twin-Spire Prism',
    '#e0f2fe',
    'star',
    312,
    22.2,
    'Kether',
    -0.9,
    0
  ),
];

/**
 * 5 glowing turbo sea-current boost gates along major crossing corridors.
 * Passing through one grants a temporary high-speed surge!
 */
export const BOOST_GATES: BoostGateDef[] = [
  {
    id: 'gate-morris',
    label: 'Morris Strait Surge',
    angleDeg: OUTER_WORLD_CONFIG.morrisStraitAngleDeg,
    radiusScene: MORRIS_STRAIT_GATE_RADIUS,
    color: '#38bdf8',
  },
  {
    id: 'gate-hyperborea',
    label: 'North Portal Current',
    angleDeg: 18,
    radiusScene: 13.8,
    color: '#f59e0b',
  },
  {
    id: 'gate-tartaria',
    label: 'Eastern Drift Gate',
    angleDeg: 95,
    radiusScene: 14.0,
    color: '#2dd4bf',
  },
  {
    id: 'gate-lemuria',
    label: 'Lemurian Trade Current',
    angleDeg: 175,
    radiusScene: 14.2,
    color: '#f472b6',
  },
  {
    id: 'gate-asgard',
    label: 'Bifröst Approach Gate',
    angleDeg: 222,
    radiusScene: 14.4,
    color: '#a78bfa',
  },
].map((g) => {
  const rad = g.angleDeg * DEG2RAD;
  return {
    ...g,
    x: Math.sin(rad) * g.radiusScene,
    z: -Math.cos(rad) * g.radiusScene,
  };
});

export const BEST_TIME_STORAGE_KEY = 'quantarctica_relic_run_best_sec_v1';

export function formatMissionTime(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
