/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DEG2RAD, RAD2DEG, clamp, fbm2D, lerp, ridgedNoise2D, smoothstep } from './polarMath';

/** Outer radius of the flipped North-Polar Azimuthal Equidistant (AE) world plane */
export const R_AE = 14.5;
export const AE_LAND_SCALE = 0.00018; // 8849 m Everest ≈ 1.59 units high
export const AE_BATHY_SCALE = 0.000055; // -10994 m Mariana Trench ≈ -0.60 units deep

/**
 * North-Polar Azimuthal Equidistant projection (centered on 90°N):
 * - North Pole (90°N) is at (0, 0)
 * - Outer rim (90°S) is at radius R_AE
 * - Prime Meridian (0° lon) points toward +Z (bottom), 90°E toward +X (right),
 *   180° toward -Z (top), -90°W toward -X (left) — standard counterclockwise East.
 */
export function aeLatLonToXZ(lat: number, lon: number): [number, number] {
  const cLat = clamp(lat, -90, 90);
  const r = ((90 - cLat) / 180) * R_AE;
  const rad = lon * DEG2RAD;
  return [Math.sin(rad) * r, Math.cos(rad) * r];
}

export function aeXZToLatLon(x: number, z: number): [number, number] {
  const r = Math.hypot(x, z);
  const lat = clamp(90 - (r / R_AE) * 180, -90, 90);
  const lon = Math.atan2(x, z) * RAD2DEG;
  return [lat, lon];
}

export interface AePortalSpec {
  id: string;
  label: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  color: string;
}

export interface AeLabelSpec {
  id: string;
  text: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  tier: 'continent' | 'mountain' | 'ocean' | 'circle';
  elevM: number;
}

export const AE_RETURN_PORTALS: AePortalSpec[] = [
  { id: 'ae-portal-north', label: 'North Pole Portal', lat: 89.2, lon: 0, color: '#38bdf8' },
  { id: 'ae-portal-africa', label: 'Cape Agulhas Portal', lat: -35.5, lon: 20, color: '#f59e0b' },
  { id: 'ae-portal-peninsula', label: 'Patagonia Portal', lat: -55.5, lon: -68, color: '#34d399' },
  { id: 'ae-portal-pacific', label: 'Antipode Portal', lat: -47.0, lon: 170, color: '#a78bfa' },
].map((p) => {
  const [x, z] = aeLatLonToXZ(p.lat, p.lon);
  return { ...p, x, z };
});

const RAW_AE_LABELS: Array<Omit<AeLabelSpec, 'x' | 'z'>> = [
  // Continents
  { id: 'ae-l-na', text: 'NORTH AMERICA', lat: 46, lon: -102, tier: 'continent', elevM: 1200 },
  { id: 'ae-l-sa', text: 'SOUTH AMERICA', lat: -14, lon: -58, tier: 'continent', elevM: 900 },
  { id: 'ae-l-eu', text: 'EUROPE', lat: 50, lon: 14, tier: 'continent', elevM: 800 },
  { id: 'ae-l-af', text: 'AFRICA', lat: 6, lon: 21, tier: 'continent', elevM: 950 },
  { id: 'ae-l-as', text: 'ASIA', lat: 48, lon: 88, tier: 'continent', elevM: 1800 },
  { id: 'ae-l-au', text: 'AUSTRALIA', lat: -25, lon: 134, tier: 'continent', elevM: 600 },
  { id: 'ae-l-gl', text: 'GREENLAND', lat: 73, lon: -42, tier: 'continent', elevM: 2800 },
  // Major mountain ranges
  { id: 'ae-l-him', text: 'Himalayas · 8,849 m', lat: 29, lon: 86, tier: 'mountain', elevM: 8200 },
  { id: 'ae-l-and', text: 'Andes', lat: -24, lon: -69, tier: 'mountain', elevM: 5800 },
  { id: 'ae-l-roc', text: 'Rockies', lat: 44, lon: -110, tier: 'mountain', elevM: 4200 },
  { id: 'ae-l-alp', text: 'Alps', lat: 46.5, lon: 10, tier: 'mountain', elevM: 3800 },
  // Oceans & reference circles
  { id: 'ae-l-pac', text: 'PACIFIC OCEAN', lat: 12, lon: -158, tier: 'ocean', elevM: 150 },
  { id: 'ae-l-atl', text: 'ATLANTIC OCEAN', lat: 24, lon: -40, tier: 'ocean', elevM: 150 },
  { id: 'ae-l-ind', text: 'INDIAN OCEAN', lat: -18, lon: 78, tier: 'ocean', elevM: 150 },
  { id: 'ae-l-eq', text: 'EQUATOR · 0°', lat: 0, lon: -18, tier: 'circle', elevM: 180 },
  { id: 'ae-l-can', text: 'TROPIC OF CANCER', lat: 23.44, lon: 48, tier: 'circle', elevM: 240 },
  { id: 'ae-l-cap', text: 'TROPIC OF CAPRICORN', lat: -23.44, lon: 112, tier: 'circle', elevM: 240 },
];

export const AE_LABELS: AeLabelSpec[] = RAW_AE_LABELS.map((l) => {
  const [x, z] = aeLatLonToXZ(l.lat, l.lon);
  return { ...l, x, z };
});

// High-resolution coastline polygons [lat, lon]
const NORTH_AMERICA: Array<[number, number]> = [
  [70, -162], [71, -156], [70, -142], [71, -128], [69, -114], [69, -98], [66, -86],
  [62, -78], [63, -72], [59, -65], [55, -59], [52, -55], [47, -53], [45, -60],
  [44, -66], [42, -70], [40, -74], [35, -75], [31, -81], [25, -80.2], [25.5, -81.5],
  [29, -83.5], [30, -88], [29, -91], [29, -95], [26, -97], [21, -97], [18.5, -94],
  [21, -90], [21.5, -87], [18, -88], [15.5, -84], [12, -83.5], [9.5, -82], [8.5, -78],
  [7.5, -80.5], [9, -84], [13, -88], [16, -95], [18, -103], [21, -105.5], [24, -107],
  [28, -111], [31.5, -114.5], [28, -113], [23, -110], [26, -113], [32, -117], [34.5, -120.5],
  [38, -123], [42, -124.5], [46, -124], [49, -125], [54, -130], [58, -137], [60.5, -146],
  [59, -152], [55, -162], [56, -165], [60, -166], [64, -162], [66, -168], [68.5, -166],
];

const HUDSON_CUTOUT: Array<[number, number]> = [
  [63, -90], [64, -81], [59, -78], [52, -79], [52, -81], [57, -85], [59, -94],
];

const CUBA: Array<[number, number]> = [
  [21.8, -84.8], [23.1, -82], [22.2, -78], [20.2, -74.2], [19.8, -77.5], [21.5, -80.5],
];

const GREENLAND: Array<[number, number]> = [
  [60, -45], [63, -41], [67, -33], [71, -22], [76, -19], [81, -16], [83.5, -30],
  [82.5, -48], [80, -64], [76, -70], [72, -57], [68, -53], [64, -52], [60.5, -48],
];

const ICELAND: Array<[number, number]> = [
  [64.2, -22.8], [66.2, -22.5], [66.3, -15], [64.4, -13.8], [63.5, -19],
];

const BAFFIN: Array<[number, number]> = [
  [73, -84], [72, -75], [66, -62], [62, -66], [64, -76], [70, -86],
];

const SOUTH_AMERICA: Array<[number, number]> = [
  [10, -75], [12, -72], [10.5, -66], [10, -61], [6, -54], [2, -50], [0, -49],
  [-3, -41], [-6, -35], [-10, -36], [-15, -39], [-20, -40], [-23, -43], [-27, -48.5],
  [-32, -52], [-35, -56], [-39, -62], [-43, -64], [-48, -66], [-52.5, -68.5], [-55.5, -67],
  [-54, -72], [-49, -75.5], [-43, -74.5], [-36, -73], [-28, -71.5], [-20, -70.5],
  [-15, -75.5], [-9, -79], [-5, -81], [0, -80], [4, -77.5], [8, -77.5],
];

const EUROPE: Array<[number, number]> = [
  [36, -9], [38.5, -9.2], [43, -9.2], [43.5, -2], [47, -2.5], [48.5, -4.5], [50.5, 1.5],
  [52.5, 4.5], [54.5, 8.5], [57, 8.5], [57, 10.5], [54.5, 11], [54, 15], [55.5, 20.5],
  [59, 22], [60, 29.5], [60, 22], [64, 21], [66, 24], [64, 20], [59.5, 18.5], [56, 15],
  [56.5, 12], [59, 10.5], [60, 5.2], [63, 7], [68, 13.5], [70.5, 22], [71, 28],
  [69.5, 32], [66, 40], [68, 44], [69, 60], [58, 60], [50, 52], [46, 48], [45, 39],
  [46.5, 32], [44.5, 28.5], [41.5, 29], [40, 26], [37.5, 24], [37, 21.5], [40, 19.5],
  [43, 16.5], [45.5, 13.8], [42, 16], [40, 18], [38, 15.5], [41, 13.5], [44, 9],
  [43, 4], [41, 1.5], [37.5, -1], [36, -5.5],
];

const UK: Array<[number, number]> = [
  [50.2, -5.2], [51.2, 1.4], [52.8, 1.8], [55, -1.4], [58.6, -3], [58.5, -5.2],
  [55.5, -5.8], [53.2, -4.5], [51.6, -5],
];

const IRELAND: Array<[number, number]> = [
  [51.5, -9.8], [54.4, -8.5], [55.2, -6.2], [53.2, -6.1], [52.1, -6.8],
];

const AFRICA: Array<[number, number]> = [
  [35.8, -5.8], [37, 4], [37.2, 10.5], [33, 11.5], [31, 16], [32.5, 21], [31.5, 26],
  [31.5, 32.5], [27, 34.5], [22, 37], [15, 40], [12, 43.5], [11.5, 51.2], [6, 49],
  [1, 44], [-5, 39.5], [-11, 40.5], [-16, 40.5], [-21, 35.5], [-26, 33], [-30, 31],
  [-33.5, 26], [-34.8, 20], [-33.9, 18.4], [-28.5, 16.5], [-22, 14], [-16, 12],
  [-10, 13.5], [-4, 11], [1, 9.5], [4.5, 8], [6.2, 3], [5, -4], [4.5, -8], [8, -13],
  [13, -17], [15, -17.5], [21, -17], [27, -13], [32, -9.5],
];

const MADAGASCAR: Array<[number, number]> = [
  [-12, 49.2], [-15.5, 50.2], [-20, 48.8], [-25, 47], [-25.5, 44.2], [-21, 43.8],
  [-16, 45], [-13.5, 48],
];

const ASIA: Array<[number, number]> = [
  [68, 60], [72, 68], [73.5, 82], [77, 104], [73.5, 125], [72.5, 142], [70, 162],
  [68, 178], [65, 178], [61, 172], [58, 163], [51, 157], [59, 156], [59, 142],
  [53, 141], [47, 138], [43, 133], [39, 128], [35, 129], [35, 126], [39, 125],
  [40.5, 122], [38, 118], [37.5, 122], [34, 120], [31, 122], [27, 120], [22.5, 114],
  [21, 108], [16, 108], [11.5, 109], [9, 105], [13.5, 100.5], [7, 101.5], [1.3, 104],
  [4, 101], [9, 98.5], [16, 97.5], [17, 94], [22, 91.5], [19, 85], [13, 80.5],
  [8, 77.5], [15, 74], [21, 72.5], [23, 68.5], [25, 65], [25.5, 58], [27, 56],
  [29.5, 48.5], [25, 51], [23, 59], [16, 53], [12.5, 44], [17, 42.5], [23, 38.5],
  [28, 35], [31.5, 34.5], [36, 36], [36.5, 29], [40, 26.5], [41, 29], [41.5, 36],
  [41.5, 41.5], [45, 39], [46.5, 48], [50, 52], [58, 60],
];

const SRI_LANKA: Array<[number, number]> = [[9.8, 80], [7.5, 81.8], [6, 80.5], [7.8, 79.8]];

const JAPAN: Array<[number, number]> = [
  [31.2, 130.5], [34, 135], [35.5, 140.5], [39.5, 142], [43.5, 145], [45, 142],
  [41, 140], [37, 137], [34.2, 131.2],
];

const PHILIPPINES: Array<[number, number]> = [
  [18.5, 121], [15, 121.8], [12, 124], [7.5, 126], [6.5, 122], [11, 122], [15, 120],
];

const BORNEO: Array<[number, number]> = [
  [6.5, 117], [3, 118], [-3.5, 116], [-3, 111], [1.5, 109], [4.5, 114],
];

const SUMATRA: Array<[number, number]> = [
  [5.5, 95.5], [2, 100], [-5.5, 105.5], [-5.8, 104], [-1, 99.5], [3.5, 96],
];

const NEW_GUINEA: Array<[number, number]> = [
  [-1, 132], [-3.5, 141], [-8, 148], [-10, 149], [-8, 141], [-5, 135], [-2.5, 131],
];

const AUSTRALIA: Array<[number, number]> = [
  [-12, 131], [-12.5, 136], [-15, 136], [-16, 141], [-11, 142.5], [-16, 146],
  [-21, 149.5], [-26, 153], [-32, 152.5], [-37.5, 150], [-38.5, 144], [-36, 138],
  [-32, 133], [-34.5, 118], [-33, 115], [-26, 113.5], [-20, 118], [-16, 123],
  [-14, 127],
];

const TASMANIA: Array<[number, number]> = [[-40.8, 145], [-41, 148], [-43.4, 147.2], [-43, 145.5]];
const NZ_SOUTH: Array<[number, number]> = [[-41, 172.5], [-43, 173.5], [-46.5, 168.5], [-45.5, 167]];
const NZ_NORTH: Array<[number, number]> = [[-35, 173], [-38, 178], [-41.2, 175.5], [-39, 174]];

const LAND_POLYGONS: Array<{ poly: Array<[number, number]>; isIce?: boolean }> = [
  { poly: NORTH_AMERICA },
  { poly: CUBA },
  { poly: GREENLAND, isIce: true },
  { poly: ICELAND, isIce: true },
  { poly: BAFFIN, isIce: true },
  { poly: SOUTH_AMERICA },
  { poly: EUROPE },
  { poly: UK },
  { poly: IRELAND },
  { poly: AFRICA },
  { poly: MADAGASCAR },
  { poly: ASIA },
  { poly: SRI_LANKA },
  { poly: JAPAN },
  { poly: PHILIPPINES },
  { poly: BORNEO },
  { poly: SUMATRA },
  { poly: NEW_GUINEA },
  { poly: AUSTRALIA },
  { poly: TASMANIA },
  { poly: NZ_SOUTH },
  { poly: NZ_NORTH },
];

interface RidgeSpec {
  pts: Array<[number, number]>; // [lat, lon]
  widthDeg: number;
  heightM: number;
}

/** Real-world major tectonic mountain ranges & oceanic trenches */
const MOUNTAIN_RIDGES: RidgeSpec[] = [
  // Himalayas & Tibetan Plateau
  { pts: [[36, 74], [32, 82], [29, 88], [28, 95]], widthDeg: 6.5, heightM: 7600 },
  { pts: [[36, 78], [35, 86], [34, 96], [31, 101]], widthDeg: 9.0, heightM: 5100 },
  // Tian Shan / Pamir / Karakoram
  { pts: [[41, 72], [43, 82], [42, 92]], widthDeg: 5.5, heightM: 4600 },
  // Andes Cordillera (full length!)
  { pts: [[9, -74], [0, -78], [-12, -76], [-21, -68], [-32, -70], [-44, -72], [-53, -72]], widthDeg: 4.5, heightM: 6100 },
  // Rocky Mountains & Alaska Range
  { pts: [[63, -151], [60, -138], [52, -118], [44, -110], [36, -106], [28, -108], [20, -100]], widthDeg: 7.0, heightM: 3800 },
  // Sierra Nevada & Cascades
  { pts: [[48, -121], [41, -121.5], [36.5, -118]], widthDeg: 3.5, heightM: 3200 },
  // European Alps & Pyrenees & Caucasus & Urals
  { pts: [[45.5, 6.2], [46.8, 9.8], [47.2, 13.5]], widthDeg: 3.2, heightM: 4100 },
  { pts: [[42.8, -1], [42.6, 2.2]], widthDeg: 2.2, heightM: 2800 },
  { pts: [[43.5, 40], [41.5, 46.5]], widthDeg: 3.5, heightM: 4500 },
  { pts: [[66, 62], [58, 59], [52, 58]], widthDeg: 4.0, heightM: 1700 },
  // Scandinavian Alps
  { pts: [[69, 19], [64, 13], [60.5, 7]], widthDeg: 3.5, heightM: 2100 },
  // Zagros & Iranian Plateau
  { pts: [[37, 44], [33, 49], [28, 55]], widthDeg: 4.5, heightM: 3400 },
  // Atlas Mountains & Ethiopian Highlands & East African Rift
  { pts: [[31.5, -8], [34, -2], [35.5, 4]], widthDeg: 3.5, heightM: 2900 },
  { pts: [[13, 39], [8, 38], [2, 36], [-3, 37], [-12, 35]], widthDeg: 5.5, heightM: 3200 },
  { pts: [[-28, 29], [-32, 26]], widthDeg: 3.0, heightM: 2400 },
  // Appalachians & Great Dividing Range & Southern Alps (NZ)
  { pts: [[46, -68], [40, -77], [35, -83]], widthDeg: 4.2, heightM: 1650 },
  { pts: [[-18, 145], [-28, 152], [-36, 148]], widthDeg: 4.0, heightM: 1850 },
  { pts: [[-42, 172], [-44.8, 169]], widthDeg: 2.2, heightM: 3100 },
  // Altai & Verkhoyansk
  { pts: [[49, 86], [51, 96], [54, 108]], widthDeg: 5.5, heightM: 2900 },
  { pts: [[68, 128], [64, 140], [60, 154]], widthDeg: 5.0, heightM: 2200 },
];

const OCEAN_TRENCHES: RidgeSpec[] = [
  // Mariana / Tonga / Japan / Peru-Chile / Java / Puerto Rico
  { pts: [[38, 144], [24, 143], [11.5, 142]], widthDeg: 3.5, heightM: -5600 },
  { pts: [[-15, -172], [-25, -175], [-36, -178]], widthDeg: 3.5, heightM: -4800 },
  { pts: [[-10, -80], [-24, -72], [-36, -74]], widthDeg: 3.2, heightM: -3600 },
  { pts: [[19.5, -67], [19, -63]], widthDeg: 3.0, heightM: -3800 },
  { pts: [[-6, 102], [-10, 114], [-8, 124]], widthDeg: 3.2, heightM: -3400 },
];

function distToPolylineDeg(lat: number, lon: number, pts: Array<[number, number]>): number {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const aLat = pts[i][0];
    const aLon = pts[i][1];
    const bLat = pts[i + 1][0];
    const bLon = pts[i + 1][1];
    let dx = bLon - aLon;
    if (dx > 180) dx -= 360;
    if (dx < -180) dx += 360;
    const dy = bLat - aLat;
    let px = lon - aLon;
    if (px > 180) px -= 360;
    if (px < -180) px += 360;
    const py = lat - aLat;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-6 ? clamp((px * dx + py * dy) / lenSq, 0, 1) : 0;
    const cx = px - t * dx;
    const cy = py - t * dy;
    const cosLat = Math.cos(lat * DEG2RAD);
    const d = Math.hypot(cx * Math.max(0.25, cosLat), cy);
    if (d < minD) minD = d;
  }
  return minD;
}

export interface AeTerrainGrid {
  res: number;
  elevM: Float32Array;
  landMask: Float32Array;
}

function drawAePolygon(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, res: number) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = aeLatLonToXZ(pts[i][0], pts[i][1]);
    const px = ((x / R_AE) * 0.5 + 0.5) * res;
    const py = ((z / R_AE) * 0.5 + 0.5) * res;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Rasterize accurate coastlines onto an offscreen canvas in AE projection,
 * blur slightly for realistic continental shelves, and combine with tectonic
 * mountain belts & ocean trenches.
 */
export function buildAeTerrainGrid(res = 384): AeTerrainGrid {
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = res;
  maskCanvas.height = res;
  const ctx = maskCanvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, res, res);

  // Land continents in white
  ctx.fillStyle = '#ffffff';
  for (const item of LAND_POLYGONS) {
    drawAePolygon(ctx, item.poly, res);
    ctx.fill();
  }
  // Cut out Hudson Bay
  ctx.fillStyle = '#000000';
  drawAePolygon(ctx, HUDSON_CUTOUT, res);
  ctx.fill();

  // Outer Antarctica ring (-66°S to -90°S rim wrapping the disk!)
  const rimR = ((90 - -67.5) / 180) * R_AE;
  const rimPx = (rimR / R_AE) * (res * 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.rect(0, 0, res, res);
  ctx.arc(res * 0.5, res * 0.5, rimPx, 0, Math.PI * 2, true);
  ctx.fill('evenodd');

  // Slight coastal shelf blur for natural shallow slopes
  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = res;
  shelfCanvas.height = res;
  const sCtx = shelfCanvas.getContext('2d')!;
  sCtx.filter = 'blur(4.5px)';
  sCtx.drawImage(maskCanvas, 0, 0);
  sCtx.filter = 'none';

  const rawLand = ctx.getImageData(0, 0, res, res).data;
  const rawShelf = sCtx.getImageData(0, 0, res, res).data;

  const elevM = new Float32Array(res * res);
  const landMask = new Float32Array(res * res);

  for (let iy = 0; iy < res; iy++) {
    const z = ((iy + 0.5) / res - 0.5) * 2 * R_AE;
    for (let ix = 0; ix < res; ix++) {
      const x = ((ix + 0.5) / res - 0.5) * 2 * R_AE;
      const idx = iy * res + ix;
      const r = Math.hypot(x, z);
      const isLand = rawLand[idx * 4] > 120;
      const shelfVal = rawShelf[idx * 4] / 255;
      const [lat, lon] = aeXZToLatLon(x, z);

      const nLow = fbm2D(x * 0.42 + 1.3, z * 0.42 - 2.1, 3);
      const nRidge = ridgedNoise2D(x * 0.78 - 3.7, z * 0.78 + 1.9, 3);

      if (r > R_AE) {
        elevM[idx] = 2400 + nLow * 350;
        landMask[idx] = 1;
        continue;
      }

      if (isLand) {
        landMask[idx] = 1;
        let h = 140 + (shelfVal * 260) + (nLow * 0.5 + 0.5) * 420;

        // Antarctic outer rim ice plateau
        if (lat < -65) {
          h = Math.max(h, 1650 + smoothstep(-65, -80, lat) * 1800 + nLow * 280);
        }
        // Greenland ice dome
        if (lat > 60 && lat < 83 && lon > -62 && lon < -18) {
          const gd = Math.hypot((lat - 72.5) / 10, (lon + 41) / 17);
          if (gd < 1.1) h = Math.max(h, 3150 * Math.pow(clamp(1 - gd * 0.85, 0, 1), 0.7) + nLow * 120);
        }

        // Major real mountain belts
        for (let m = 0; m < MOUNTAIN_RIDGES.length; m++) {
          const rg = MOUNTAIN_RIDGES[m];
          const d = distToPolylineDeg(lat, lon, rg.pts);
          if (d < rg.widthDeg * 1.45) {
            const w = Math.exp(-Math.pow(d / (rg.widthDeg * 0.65), 2));
            h += w * rg.heightM * (0.58 + 0.46 * nRidge);
          }
        }

        elevM[idx] = clamp(h, 20, 8849);
      } else {
        landMask[idx] = shelfVal;
        // Bathymetry: shallow turquoise shelves -> abyssal plains -> trenches & Mid-Atlantic Ridge
        let depth = lerp(-4400, -140, smoothstep(0.05, 0.78, shelfVal)) + nLow * 420;

        // Mid-Atlantic Ridge subtle underwater spine
        const marDist = Math.abs(lon + 28 - Math.sin(lat * 0.08) * 12);
        if (lat > -52 && lat < 62 && marDist < 6) {
          depth += Math.exp(-Math.pow(marDist / 3.2, 2)) * 1850;
        }

        for (let t = 0; t < OCEAN_TRENCHES.length; t++) {
          const tr = OCEAN_TRENCHES[t];
          const d = distToPolylineDeg(lat, lon, tr.pts);
          if (d < tr.widthDeg * 1.5) {
            const w = Math.exp(-Math.pow(d / (tr.widthDeg * 0.6), 2));
            depth += w * tr.heightM;
          }
        }

        elevM[idx] = clamp(depth, -10994, -10);
      }
    }
  }

  return { res, elevM, landMask };
}

export function sampleAeGrid(grid: AeTerrainGrid, x: number, z: number): number {
  const u = clamp(((x / R_AE) * 0.5 + 0.5) * (grid.res - 1), 0, grid.res - 1.001);
  const v = clamp(((z / R_AE) * 0.5 + 0.5) * (grid.res - 1), 0, grid.res - 1.001);
  const ix = Math.floor(u);
  const iy = Math.floor(v);
  const fx = u - ix;
  const fy = v - iy;
  const r = grid.res;
  const a = grid.elevM[iy * r + ix];
  const b = grid.elevM[iy * r + ix + 1];
  const c = grid.elevM[(iy + 1) * r + ix];
  const d = grid.elevM[(iy + 1) * r + ix + 1];
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}
