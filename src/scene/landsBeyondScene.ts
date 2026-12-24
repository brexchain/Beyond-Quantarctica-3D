/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  LANDS_BEYOND_FEATURES,
  LANDS_BEYOND_LANDMASSES,
  OUTER_WORLD_CONFIG,
  type LandsBeyondLandmass,
} from '../data/landsBeyondData';
import { DEG2RAD, clamp, fbm2D, lerp, ridgedNoise2D, smoothstep } from '../data/polarMath';

export interface BuiltLandsBeyond {
  group: THREE.Group;
  clickableMeshes: THREE.Object3D[];
  update: (timeSec: number, dt: number, rupesTreeMode: boolean, showSecondDome: boolean) => void;
  dispose: () => void;
}

const _tmpMat = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _tmpColor = new THREE.Color();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function polarToXZ(angleDeg: number, radius: number): [number, number] {
  const rad = angleDeg * DEG2RAD;
  return [Math.sin(rad) * radius, -Math.cos(rad) * radius];
}

function wrapAngleDiffDeg(a: number, b: number): number {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/** Deterministic PRNG for repeatable instanced scatter */
function makeRng(seedStart: number) {
  let seed = seedStart >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Evaluate height & dominant biome of the concentric Lands Beyond terrain annulus at (x, z).
 * Returns height > 0 for land, <= 0 for submerged continental shelf / sea floor.
 */
export function sampleOuterWorldTerrain(
  x: number,
  z: number
): { height: number; shelfMask: number; biome: LandsBeyondLandmass['biome'] | 'ocean'; lm: LandsBeyondLandmass | null } {
  const r = Math.hypot(x, z);
  const angleDeg = ((Math.atan2(x, -z) / DEG2RAD) % 360 + 360) % 360;

  let bestMask = 0;
  let bestHeight = -0.35;
  let bestShelf = 0;
  let bestBiome: LandsBeyondLandmass['biome'] | 'ocean' = 'ocean';
  let bestLm: LandsBeyondLandmass | null = null;

  for (let i = 0; i < LANDS_BEYOND_LANDMASSES.length; i++) {
    const lm = LANDS_BEYOND_LANDMASSES[i];
    const da = wrapAngleDiffDeg(angleDeg, lm.angleDeg) / lm.angularSpanDeg;
    const dr = (r - lm.radiusScene) / lm.radialSpan;
    const rawDist2 = da * da + dr * dr;
    if (rawDist2 > 2.4) continue;

    // Organic coastline domain warp
    const warp = fbm2D(x * 0.22 + lm.warpPhase, z * 0.22 - lm.warpPhase * 0.7, 3) * 0.34;
    const detail = ridgedNoise2D(x * 0.38 - lm.warpPhase, z * 0.38 + lm.warpPhase, 3);
    const d = Math.sqrt(rawDist2) + warp;

    // Shelf (turquoise shallow water halo) extends farther out than dry land
    const shelf = smoothstep(1.36, 0.78, d);
    if (shelf > bestShelf) bestShelf = shelf;

    if (d < 1.02) {
      const coast = smoothstep(1.02, 0.42, d);
      const ridgeFreq = lm.ridgeFreq ?? 1.8;
      const mountain = Math.pow(clamp(detail, 0, 1), 1.45) * 0.65;
      const rolling = (fbm2D(x * 0.16 * ridgeFreq + lm.warpPhase, z * 0.16 * ridgeFreq, 3) * 0.5 + 0.5) * 0.45;

      let h = coast * (0.28 + rolling * 0.45 + mountain * 0.85) * lm.maxHeight;

      if (lm.biome === 'rupes-nigra') {
        // Gentle ring caldera with central basin so Rupes Nigra sits cleanly inside
        const centerDip = smoothstep(0.45, 0.08, Math.sqrt(rawDist2));
        h = coast * (0.34 + 0.35 * mountain) * lm.maxHeight - centerDip * 0.35;
      } else if (lm.biome === 'asgard' || lm.biome === 'kether') {
        // Stepped plateau mesa for gleaming architecture
        const mesa = smoothstep(0.75, 0.28, Math.sqrt(rawDist2));
        h = lerp(h * 0.55, lm.maxHeight * 0.62, mesa);
      } else if (lm.biome === 'eden') {
        // Verdant bowl cradling central turquoise spring
        const ring = smoothstep(0.95, 0.55, d) * (0.35 + rolling * 0.4);
        const bowl = smoothstep(0.32, 0.05, Math.sqrt(rawDist2));
        h = Math.max(0.08, (ring + 0.25) * lm.maxHeight * 0.75 - bowl * 0.32);
      } else if (lm.biome === 'agartha') {
        // Ringed volcanic rim around glowing cavern aperture
        const rim = Math.exp(-Math.pow((d - 0.52) / 0.24, 2));
        h = coast * 0.4 + rim * lm.maxHeight * 0.85;
      } else if (lm.biome === 'yggdrasil') {
        const mound = smoothstep(0.82, 0.1, Math.sqrt(rawDist2));
        h = (0.25 + mound * 0.68 + mountain * 0.25) * lm.maxHeight * 0.78;
      }

      if (h > bestHeight) {
        bestHeight = h;
        bestMask = coast;
        bestBiome = lm.biome;
        bestLm = lm;
      }
    }
  }

  return { height: bestHeight, shelfMask: bestShelf, biome: bestBiome, lm: bestLm };
}

function createBiomeColor(
  biome: LandsBeyondLandmass['biome'] | 'ocean',
  height: number,
  maxH: number,
  x: number,
  z: number,
  out: THREE.Color
): void {
  const n = fbm2D(x * 0.45, z * 0.45, 2) * 0.08;
  const hNorm = clamp(height / Math.max(0.4, maxH), 0, 1);

  if (biome === 'ocean' || height <= 0.02) {
    out.setRGB(0.05, 0.18, 0.28);
    return;
  }

  // Coastal sand/pebble belt
  if (height < 0.13) {
    if (biome === 'lemuria') out.setHex(0xd6c3be);
    else if (biome === 'thule' || biome === 'dyatlov') out.setHex(0x9fb8c9);
    else if (biome === 'rupes-nigra' || biome === 'hiurenk') out.setHex(0x3a4757);
    else out.setHex(0xcab68a);
    return;
  }

  switch (biome) {
    case 'hyperborea': {
      // Sunlit golden-emerald meadows climbing to alabaster marble peaks
      const cLow = _tmpVecA.set(0.16, 0.56, 0.36);
      const cMid = _tmpVecB.set(0.56, 0.68, 0.31);
      out.setRGB(lerp(cLow.x, cMid.x, hNorm), lerp(cLow.y, cMid.y, hNorm), lerp(cLow.z, cMid.z, hNorm));
      if (hNorm > 0.68) out.lerp(_tmpColor.setHex(0xf3eee1), smoothstep(0.68, 0.92, hNorm));
      break;
    }
    case 'rupes-nigra': {
      // Dark volcanic basalt veined with cool slate & faint lodestone sheen
      out.setHex(0x1f2836).lerp(_tmpColor.setHex(0x3c4f63), hNorm * 0.75);
      break;
    }
    case 'tartaria': {
      // Warm amber steppes, jade river valleys, and snowy cordillera
      out.setHex(0x4c6b43).lerp(_tmpColor.setHex(0xb89452), smoothstep(0.12, 0.52, hNorm));
      if (hNorm > 0.66) out.lerp(_tmpColor.setHex(0xeef3f8), smoothstep(0.66, 0.9, hNorm));
      break;
    }
    case 'mu': {
      // Lush subtropical Pacific greens & warm sandstone cliffs
      out.setHex(0x1f6b53).lerp(_tmpColor.setHex(0x8c7b55), smoothstep(0.3, 0.85, hNorm));
      break;
    }
    case 'agartha': {
      // Deep slate volcanic walls with emerald-teal cavern tint
      out.setHex(0x1a3a3d).lerp(_tmpColor.setHex(0x526b6e), smoothstep(0.25, 0.8, hNorm));
      break;
    }
    case 'asgard': {
      // Alabaster stone terraces bathed in warm gilded ochre
      out.setHex(0x58724e).lerp(_tmpColor.setHex(0xd6c69c), smoothstep(0.2, 0.58, hNorm));
      if (hNorm > 0.62) out.lerp(_tmpColor.setHex(0xf5e8c8), smoothstep(0.62, 0.9, hNorm));
      break;
    }
    case 'yggdrasil': {
      // Deep moss emerald with luminous sage-gold highlands
      out.setHex(0x144f38).lerp(_tmpColor.setHex(0x4d9961), hNorm * 0.9);
      break;
    }
    case 'hiurenk': {
      // Cool silver-slate basalt with subtle violet mineral undertones
      out.setHex(0x30384e).lerp(_tmpColor.setHex(0x7c86a8), hNorm * 0.85);
      break;
    }
    case 'dyatlov': {
      // Taiga pine rock slopes fading into bright alpine snowcaps
      out.setHex(0x28434a).lerp(_tmpColor.setHex(0x7b8994), smoothstep(0.2, 0.55, hNorm));
      if (hNorm > 0.52) out.lerp(_tmpColor.setHex(0xeaf2fa), smoothstep(0.52, 0.82, hNorm));
      break;
    }
    case 'eden': {
      // Vivid sunlit garden emerald & warm blossom meadow
      out.setHex(0x1e7a48).lerp(_tmpColor.setHex(0x79b85c), hNorm * 0.85);
      break;
    }
    case 'lemuria': {
      // Rose-quartz highlands blended with opal sea-mint cliffs
      out.setHex(0x6b8f94).lerp(_tmpColor.setHex(0xd8a8b4), smoothstep(0.18, 0.66, hNorm));
      if (hNorm > 0.72) out.lerp(_tmpColor.setHex(0xf7e6eb), smoothstep(0.72, 0.95, hNorm));
      break;
    }
    case 'ancestral': {
      // Terracotta mesas, sage plateaus, and warm ochre ridges
      out.setHex(0x526b44).lerp(_tmpColor.setHex(0xa87654), smoothstep(0.2, 0.65, hNorm));
      if (hNorm > 0.75) out.lerp(_tmpColor.setHex(0xe5d3be), smoothstep(0.75, 0.95, hNorm));
      break;
    }
    case 'thule': {
      // Glacial frost blues and crisp white ridges
      out.setHex(0x567b96).lerp(_tmpColor.setHex(0xdfeef9), smoothstep(0.15, 0.72, hNorm));
      break;
    }
    case 'eldorado': {
      // Rich jungle emerald crowned with sun-warmed gold stone
      out.setHex(0x1f6b41).lerp(_tmpColor.setHex(0xc99f42), smoothstep(0.35, 0.82, hNorm));
      break;
    }
    case 'shambhala': {
      // Sacred misty turquoise foothills ascending into sunlit Himalayan snows
      out.setHex(0x3a646e).lerp(_tmpColor.setHex(0x88999e), smoothstep(0.2, 0.55, hNorm));
      if (hNorm > 0.58) out.lerp(_tmpColor.setHex(0xf5f8fc), smoothstep(0.58, 0.88, hNorm));
      break;
    }
    case 'kether': {
      // Pure ivory alabaster & pale champagne marble
      out.setHex(0xb8c5d1).lerp(_tmpColor.setHex(0xf8f6f0), smoothstep(0.12, 0.65, hNorm));
      break;
    }
  }

  out.r = clamp(out.r + n, 0, 1);
  out.g = clamp(out.g + n, 0, 1);
  out.b = clamp(out.b + n * 0.8, 0, 1);
}

/** Generate subtle organic parchment/stone micro-detail texture for terrain PBR shading */
function createTerrainDetailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(0, 0, size, size);
    const rng = makeRng(90210);
    for (let i = 0; i < 1600; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rad = 1 + rng() * 5;
      const shade = Math.floor(205 + rng() * 50);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Faint cartographic contour hatching
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let y = 0; y < size; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 22);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/** Procedural soft radial glow texture for soul particles & beacons */
function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.28, 'rgba(240,250,255,0.82)');
    g.addColorStop(0.62, 'rgba(130,210,255,0.28)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Bake a 1024x1024 ocean bathymetry shelf mask so shorelines glow turquoise */
function createShelfMaskTexture(maxAnisotropy: number): THREE.DataTexture {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  const maxR = OUTER_WORLD_CONFIG.oceanOuterR;
  for (let iy = 0; iy < size; iy++) {
    const z = ((iy + 0.5) / size * 2 - 1) * maxR;
    for (let ix = 0; ix < size; ix++) {
      const x = ((ix + 0.5) / size * 2 - 1) * maxR;
      const r = Math.hypot(x, z);
      let shelf = 0;
      let iceRim = 0;
      if (r >= OUTER_WORLD_CONFIG.oceanInnerR - 0.5 && r <= maxR + 0.5) {
        shelf = sampleOuterWorldTerrain(x, z).shelfMask;
        iceRim = smoothstep(OUTER_WORLD_CONFIG.iceWallOuterR + 1.4, OUTER_WORLD_CONFIG.iceWallInnerR, r);
      }
      const idx = (iy * size + ix) * 4;
      data[idx] = Math.round(clamp(shelf, 0, 1) * 255);
      data[idx + 1] = Math.round(clamp(iceRim, 0, 1) * 255);
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.flipY = false;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function buildLandsBeyondGroup(maxAnisotropy = 4): BuiltLandsBeyond {
  const root = new THREE.Group();
  root.name = 'lands-beyond-outer-world';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const clickableMeshes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const addClickProxy = (id: string, x: number, y: number, z: number, radius: number) => {
    const proxy = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(radius, 12, 10)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    proxy.position.set(x, y, z);
    proxy.userData.landsBeyondId = id;
    root.add(proxy);
    clickableMeshes.push(proxy);
  };

  const glowTex = trackTex(createSoftGlowTexture());
  const detailTex = trackTex(createTerrainDetailTexture(maxAnisotropy));
  const shelfTex = trackTex(createShelfMaskTexture(maxAnisotropy));

  // Shared PBR material palette with varied roughness/metalness for crisp specular response
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.44, metalness: 0.08 })
  );
  const alabasterGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.14,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      emissive: 0x996515,
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  const bronzeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb08046, roughness: 0.34, metalness: 0.82 })
  );
  const darkStoneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.72, metalness: 0.22 })
  );
  const obsidianMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101724,
      emissive: 0x0b1a2e,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.88,
    })
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4c3424, roughness: 0.88, metalness: 0.04 })
  );

  // ---------------------------------------------------------------------------
  // 1. GREAT OUTER OCEAN (animated GLSL shader with turquoise shallows & rhumb lines)
  // ---------------------------------------------------------------------------
  const oceanGeo = trackGeo(
    new THREE.RingGeometry(OUTER_WORLD_CONFIG.oceanInnerR, OUTER_WORLD_CONFIG.oceanOuterR, 160, 16)
  );
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uShelfMap: { value: shelfTex },
        uOuterR: { value: OUTER_WORLD_CONFIG.oceanOuterR },
        uInnerR: { value: OUTER_WORLD_CONFIG.oceanInnerR },
        uAbsZeroR: { value: OUTER_WORLD_CONFIG.absoluteZeroR },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uShelfMap;
        uniform float uOuterR;
        uniform float uInnerR;
        uniform float uAbsZeroR;
        varying vec3 vWorldPos;

        void main() {
          float r = length(vWorldPos.xz);
          vec2 uv = (vWorldPos.xz / uOuterR) * 0.5 + 0.5;
          vec2 masks = texture2D(uShelfMap, uv).rg;
          float shelf = masks.r;
          float iceRim = masks.g;

          // Rich fantasy maritime palette: deep sapphire -> cerulean -> sunlit turquoise coastal lagoons
          float radialT = smoothstep(uInnerR, uAbsZeroR, r);
          vec3 abyssCol = mix(vec3(0.035, 0.14, 0.25), vec3(0.025, 0.085, 0.19), radialT);
          vec3 shallowCol = vec3(0.08, 0.50, 0.58);
          vec3 lagoonCol = vec3(0.22, 0.72, 0.76);
          vec3 iceWash = vec3(0.32, 0.62, 0.78);

          vec3 col = mix(abyssCol, shallowCol, smoothstep(0.05, 0.75, shelf));
          col = mix(col, lagoonCol, smoothstep(0.65, 1.0, shelf) * 0.72);
          col = mix(col, iceWash, iceRim * 0.45);

          // Delicate animated caustic ripples
          float waveA = sin(vWorldPos.x * 1.15 + uTime * 0.55) * cos(vWorldPos.z * 1.08 - uTime * 0.42);
          float waveB = sin((vWorldPos.x - vWorldPos.z) * 0.72 - uTime * 0.35 + r * 0.45);
          float shimmer = smoothstep(0.35, 0.98, waveA * 0.55 + waveB * 0.45);
          col += vec3(0.10, 0.28, 0.36) * shimmer * (0.28 + shelf * 0.42);

          // Subtle concentric compass rings & 30-deg rhumb lines for cartographic legibility
          float ang = atan(vWorldPos.x, -vWorldPos.z);
          float ringStep = abs(fract(r * 0.25) - 0.5);
          float ringLine = smoothstep(0.49, 0.498, ringStep) * 0.16;
          float spoke = smoothstep(0.996, 0.9996, abs(cos(ang * 6.0))) * 0.14;
          col += vec3(0.72, 0.62, 0.38) * (ringLine + spoke);

          // Outer frost-cyan glow approaching the Absolute Zero Line
          float azGlow = exp(-pow((r - uAbsZeroR) / 1.15, 2.0));
          col += vec3(0.28, 0.68, 0.98) * azGlow * 0.55;

          float alpha = smoothstep(uOuterR, uOuterR - 0.65, r);
          gl_FragColor = vec4(col, alpha * 0.97);
        }
      `,
    })
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = -0.02;
  oceanMesh.receiveShadow = true;
  root.add(oceanMesh);

  // Subtle decorative brass outer bezel rim separating ocean from Absolute Zero edge
  const innerRimRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(OUTER_WORLD_CONFIG.iceWallInnerR - 0.04, 0.08, 12, 160)),
    goldMat
  );
  innerRimRing.rotation.x = Math.PI / 2;
  innerRimRing.position.y = 0.08;
  root.add(innerRimRing);

  // ---------------------------------------------------------------------------
  // 2. HIGH-RESOLUTION SCULPTED 3D CONTINENT ANNULUS
  // ---------------------------------------------------------------------------
  const radSegs = 82;
  const angSegs = 288;
  const verts: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rMin = OUTER_WORLD_CONFIG.terrainInnerR;
  const rMax = OUTER_WORLD_CONFIG.terrainOuterR;
  const cTmp = new THREE.Color();

  for (let ir = 0; ir <= radSegs; ir++) {
    const fr = ir / radSegs;
    const r = lerp(rMin, rMax, fr);
    for (let ia = 0; ia <= angSegs; ia++) {
      const fa = ia / angSegs;
      const theta = fa * Math.PI * 2;
      const x = Math.sin(theta) * r;
      const z = -Math.cos(theta) * r;

      const s = sampleOuterWorldTerrain(x, z);
      const y = s.height;
      verts.push(x, y, z);
      uvs.push(fr, fa);
      createBiomeColor(s.biome, y, s.lm?.maxHeight ?? 2.0, x, z, cTmp);
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }

  const stride = angSegs + 1;
  for (let ir = 0; ir < radSegs; ir++) {
    for (let ia = 0; ia < angSegs; ia++) {
      const a0 = ir * stride + ia;
      const a1 = a0 + 1;
      const b0 = (ir + 1) * stride + ia;
      const b1 = b0 + 1;
      // Only skip tris completely underwater so submerged cliffs slope cleanly below the ocean shader
      if (verts[a0 * 3 + 1] > -0.25 || verts[a1 * 3 + 1] > -0.25 || verts[b0 * 3 + 1] > -0.25 || verts[b1 * 3 + 1] > -0.25) {
        indices.push(a0, a1, b1);
        indices.push(a0, b1, b0);
      }
    }
  }

  const landGeo = trackGeo(new THREE.BufferGeometry());
  landGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  landGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  landGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  landGeo.setIndex(indices);
  landGeo.computeVertexNormals();

  const landMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detailTex,
      roughness: 0.78,
      metalness: 0.06,
      side: THREE.FrontSide,
    })
  );
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.receiveShadow = true;
  landMesh.castShadow = true;
  root.add(landMesh);

  // ---------------------------------------------------------------------------
  // 3. ANTARCTIC ICE WALL (faceted crystalline rampart carved open at Morris Strait)
  // ---------------------------------------------------------------------------
  const iceWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      emissive: 0x3b82a6,
      emissiveIntensity: 0.24,
      roughness: 0.34,
      metalness: 0.16,
      flatShading: true,
    })
  );
  const wallRng = makeRng(4242);
  const wallPositions: Array<{ x: number; z: number; h: number; w: number; rotY: number; tilt: number }> = [];
  const iceCount = 132;
  for (let i = 0; i < iceCount; i++) {
    const deg = (i / iceCount) * 360;
    const distFromStrait = Math.abs(wrapAngleDiffDeg(deg, OUTER_WORLD_CONFIG.morrisStraitAngleDeg));
    if (distFromStrait < OUTER_WORLD_CONFIG.morrisStraitHalfDeg) continue; // Open Morris Strait breach!

    const edgeBoost = distFromStrait < OUTER_WORLD_CONFIG.morrisStraitHalfDeg + 8 ? 1.45 : 1.0;
    const r = lerp(OUTER_WORLD_CONFIG.iceWallInnerR + 0.18, OUTER_WORLD_CONFIG.iceWallOuterR - 0.12, wallRng());
    const [x, z] = polarToXZ(deg, r);
    const h = (0.72 + wallRng() * 0.78) * edgeBoost;
    const w = 0.42 + wallRng() * 0.26;
    wallPositions.push({ x, z, h, w, rotY: deg * DEG2RAD + (wallRng() - 0.5) * 0.4, tilt: (wallRng() - 0.5) * 0.12 });
  }
  const glacierBlockGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.95, 1.0, 6));
  const iceWallInst = new THREE.InstancedMesh(glacierBlockGeo, iceWallMat, wallPositions.length);
  iceWallInst.castShadow = false;
  iceWallInst.receiveShadow = true;
  for (let i = 0; i < wallPositions.length; i++) {
    const wp = wallPositions[i];
    _tmpPos.set(wp.x, wp.h * 0.48 - 0.05, wp.z);
    _tmpEuler.set(wp.tilt, wp.rotY, wp.tilt * 0.5);
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(wp.w, wp.h, wp.w * 0.78);
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    iceWallInst.setMatrixAt(i, _tmpMat);
    const tint = 0.85 + wallRng() * 0.2;
    _tmpColor.setRGB(tint * 0.86, tint * 0.95, tint);
    iceWallInst.setColorAt(i, _tmpColor);
  }
  iceWallInst.instanceMatrix.needsUpdate = true;
  if (iceWallInst.instanceColor) iceWallInst.instanceColor.needsUpdate = true;
  iceWallInst.computeBoundingSphere();
  root.add(iceWallInst);

  // ---------------------------------------------------------------------------
  // 4. INSTANCED SCATTERED TREES, BLOSSOMS & CRYSTALS across lush continents
  // ---------------------------------------------------------------------------
  const scatterRng = makeRng(7777);
  const pineCoords: Array<{ x: number; y: number; z: number; s: number; biome: string }> = [];
  const crystalCoords: Array<{ x: number; y: number; z: number; s: number; tiltX: number; tiltZ: number; rose: boolean }> = [];

  for (let i = 0; i < 1400; i++) {
    const deg = scatterRng() * 360;
    const r = lerp(rMin + 0.4, rMax - 0.4, scatterRng());
    const [x, z] = polarToXZ(deg, r);
    const s = sampleOuterWorldTerrain(x, z);
    if (s.height < 0.22 || !s.lm) continue;

    if (s.biome === 'lemuria') {
      if (crystalCoords.length < 75 && scatterRng() < 0.55) {
        crystalCoords.push({
          x,
          y: s.height,
          z,
          s: 0.36 + scatterRng() * 0.58,
          tiltX: (scatterRng() - 0.5) * 0.45,
          tiltZ: (scatterRng() - 0.5) * 0.45,
          rose: scatterRng() > 0.35,
        });
      }
      continue;
    }

    if (s.biome === 'hyperborea' || s.biome === 'eden' || s.biome === 'yggdrasil' || s.biome === 'ancestral' || s.biome === 'tartaria' || s.biome === 'mu' || s.biome === 'dyatlov') {
      if (pineCoords.length < 260 && s.height < s.lm.maxHeight * 0.7) {
        pineCoords.push({ x, y: s.height, z, s: 0.16 + scatterRng() * 0.14, biome: s.biome });
      }
    }
  }

  // Trees: instanced trunks + instanced cones/crowns
  const trunkInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.24, 1.0, 5)), barkMat, pineCoords.length);
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.04, flatShading: true }));
  const foliageInst = new THREE.InstancedMesh(trackGeo(new THREE.ConeGeometry(0.75, 1.9, 6)), foliageMat, pineCoords.length);

  for (let i = 0; i < pineCoords.length; i++) {
    const p = pineCoords[i];
    _tmpPos.set(p.x, p.y + p.s * 0.32, p.z);
    _tmpQuat.identity();
    _tmpScale.set(p.s * 0.85, p.s * 0.9, p.s * 0.85);
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    trunkInst.setMatrixAt(i, _tmpMat);

    _tmpPos.set(p.x, p.y + p.s * 1.15, p.z);
    _tmpEuler.set(0, scatterRng() * Math.PI * 2, 0);
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(p.s, p.s * (p.biome === 'eden' ? 0.95 : 1.2), p.s);
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    foliageInst.setMatrixAt(i, _tmpMat);

    if (p.biome === 'eden') {
      _tmpColor.setHex(scatterRng() > 0.72 ? 0xf2a7b8 : 0x3da85e);
    } else if (p.biome === 'hyperborea') {
      _tmpColor.setHex(scatterRng() > 0.58 ? 0x99b842 : 0x2c8a56);
    } else if (p.biome === 'yggdrasil') {
      _tmpColor.setHex(scatterRng() > 0.5 ? 0x2b8f64 : 0x4db87e);
    } else if (p.biome === 'dyatlov') {
      _tmpColor.setHex(0x2d585e);
    } else if (p.biome === 'tartaria') {
      _tmpColor.setHex(scatterRng() > 0.5 ? 0x5c7d3b : 0x8f8a42);
    } else {
      _tmpColor.setHex(0x2f7d4f);
    }
    foliageInst.setColorAt(i, _tmpColor);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  root.add(trunkInst, foliageInst);

  // Lemuria crystal spires (instanced faceted prisms)
  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x6b3b5d,
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.32,
      flatShading: true,
    })
  );
  const crystalInst = new THREE.InstancedMesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), crystalMat, crystalCoords.length);
  for (let i = 0; i < crystalCoords.length; i++) {
    const cr = crystalCoords[i];
    _tmpPos.set(cr.x, cr.y + cr.s * 0.42, cr.z);
    _tmpEuler.set(cr.tiltX, scatterRng() * Math.PI * 2, cr.tiltZ);
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(cr.s * 0.72, cr.s * 2.5, cr.s * 0.72);
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    crystalInst.setMatrixAt(i, _tmpMat);
    _tmpColor.setHex(cr.rose ? 0xf2a7c8 : 0x67e8f9);
    crystalInst.setColorAt(i, _tmpColor);
  }
  crystalInst.instanceMatrix.needsUpdate = true;
  if (crystalInst.instanceColor) crystalInst.instanceColor.needsUpdate = true;
  crystalInst.computeBoundingSphere();
  root.add(crystalInst);

  // ---------------------------------------------------------------------------
  // 5. HYPERBOREA & THE FOUR ANIMATED ENTRANCE PORTALS
  // ---------------------------------------------------------------------------
  const portalShaderMats: THREE.ShaderMaterial[] = [];
  const portalRings: Array<{ inner: THREE.Mesh; outer: THREE.Mesh; phase: number }> = [];

  const [hypX, hypZ] = polarToXZ(44, 18.8);
  const hypGround = Math.max(0.95, sampleOuterWorldTerrain(hypX, hypZ).height);
  const hypSanctuary = new THREE.Group();
  hypSanctuary.position.set(hypX, hypGround - 0.12, hypZ);

  // Central golden-marble compass court
  const courtBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.38, 0.28, 12)), marbleMat);
  courtBase.position.y = 0.14;
  hypSanctuary.add(courtBase);
  const courtTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.18, 0.04, 8, 32)), goldMat);
  courtTrim.rotation.x = Math.PI / 2;
  courtTrim.position.y = 0.28;
  hypSanctuary.add(courtTrim);
  const courtSun = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.32, 0)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.7 }))
  );
  courtSun.position.y = 0.92;
  hypSanctuary.add(courtSun);
  root.add(hypSanctuary);

  // Four cardinal Entrance Portals (Boreas, Euros, Notos, Zephyrus) positioned cleanly on Hyperborea!
  const portalColors: Array<[number, number]> = [
    [0x34d399, 0x06b6d4], // Boreas (emerald/cyan)
    [0xfbbf24, 0xf97316], // Euros (solar gold/amber)
    [0x60a5fa, 0x818cf8], // Notos (sapphire/indigo)
    [0xf472b6, 0x38bdf8], // Zephyrus (rose/sky)
  ];
  const portalOffsets: Array<[number, number]> = [
    [44, 15.6],
    [58, 18.6],
    [44, 22.0],
    [30, 18.8],
  ];

  for (let i = 0; i < 4; i++) {
    const [pDeg, pR] = portalOffsets[i];
    const [px, pz] = polarToXZ(pDeg, pR);
    const py = Math.max(0.45, sampleOuterWorldTerrain(px, pz).height);
    const [cHexA, cHexB] = portalColors[i];

    const pg = new THREE.Group();
    pg.position.set(px, py - 0.1, pz);
    pg.rotation.y = Math.atan2(-px, -pz);

    // Stepped stone plinth
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.24, 0.65)), marbleMat);
    plinth.position.y = 0.12;
    pg.add(plinth);

    // Twin fluted archway pillars
    for (const sx of [-0.62, 0.62]) {
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 1.55, 8)), marbleMat);
      col.position.set(sx, 0.9, 0);
      pg.add(col);
      const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.32)), goldMat);
      cap.position.set(sx, 1.72, 0);
      pg.add(cap);
    }

    // Archway lintel halo
    const archMesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.68, 0.085, 10, 28, Math.PI)), goldMat);
    archMesh.position.y = 1.08;
    pg.add(archMesh);

    // Counter-rotating concentric astrolabe energy rings
    const outerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.56, 0.032, 8, 32)), goldMat);
    outerRing.position.y = 1.06;
    pg.add(outerRing);

    const innerRingMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cHexA, emissive: cHexA, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.6 })
    );
    const innerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.45, 0.024, 8, 28)), innerRingMat);
    innerRing.position.y = 1.06;
    pg.add(innerRing);

    // Swirling GLSL portal vortex disc
    const vortexMat = trackMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: i * 1.57 },
          uColA: { value: new THREE.Color(cHexA) },
          uColB: { value: new THREE.Color(cHexB) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          uniform vec3 uColA;
          uniform vec3 uColB;
          varying vec2 vUv;
          void main() {
            float r = length(vUv);
            if (r > 1.0) discard;
            float ang = atan(vUv.y, vUv.x);
            float swirl = sin(ang * 4.0 + r * 9.0 - uTime * 3.0 + uPhase) * 0.5 + 0.5;
            float ring = exp(-pow((r - 0.62) / 0.22, 2.0));
            float core = exp(-r * r * 5.0);
            vec3 col = mix(uColB, uColA, swirl) * (0.65 + ring * 0.9) + vec3(1.0) * core * 0.7;
            float alpha = smoothstep(1.0, 0.62, r) * (0.55 + swirl * 0.35 + core * 0.35);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const vortexMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.46, 32)), vortexMat);
    vortexMesh.position.y = 1.06;
    pg.add(vortexMesh);

    portalShaderMats.push(vortexMat);
    portalRings.push({ inner: innerRing, outer: outerRing, phase: i * 1.1 });
    root.add(pg);
  }
  addClickProxy('hyperborea', hypX, hypGround + 1.2, hypZ, 3.6);

  // ---------------------------------------------------------------------------
  // 6. RUPES NIGRA (Smoothly morphable: Black Magnetic Mountain <-> Ancient Tree)
  // ---------------------------------------------------------------------------
  const [rnX, rnZ] = polarToXZ(98, 18.4);
  const rnBaseY = 0.28;
  const rnGroup = new THREE.Group();
  rnGroup.position.set(rnX, rnBaseY, rnZ);

  // Four radial dividing channels / whirlpool collar (Mercator 1569 tribute!)
  const vortexBasin = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(1.1, 2.15, 48)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }))
  );
  vortexBasin.rotation.x = -Math.PI / 2;
  vortexBasin.position.y = 0.05;
  rnGroup.add(vortexBasin);

  for (let i = 0; i < 4; i++) {
    const rad = i * (Math.PI / 2) + 0.35;
    const ch = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.28, 2.1)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false }))
    );
    ch.rotation.x = -Math.PI / 2;
    ch.rotation.z = rad;
    ch.position.set(Math.sin(rad) * 2.0, 0.06, Math.cos(rad) * 2.0);
    rnGroup.add(ch);
  }

  // --- Form A: Sculpted Obsidian Lodestone Mountain ---
  const mountainForm = new THREE.Group();
  const mtGeo = trackGeo(new THREE.ConeGeometry(1.75, 4.35, 16, 12));
  const mtPos = mtGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mtPos.count; i++) {
    const px = mtPos.getX(i);
    const py = mtPos.getY(i);
    const pz = mtPos.getZ(i);
    const hT = (py + 2.175) / 4.35;
    const twist = hT * 0.85;
    const rx = px * Math.cos(twist) - pz * Math.sin(twist);
    const rz = px * Math.sin(twist) + pz * Math.cos(twist);
    const jag = 1 + (ridgedNoise2D(rx * 1.4 + 2, rz * 1.4 - 1, 2) - 0.3) * 0.42 * (1 - hT * 0.55);
    mtPos.setXYZ(i, rx * jag, py, rz * jag);
  }
  mtGeo.computeVertexNormals();
  const mainPeak = new THREE.Mesh(mtGeo, obsidianMat);
  mainPeak.position.y = 2.12;
  mainPeak.castShadow = true;
  mountainForm.add(mainPeak);

  // Glowing cyan/violet geomagnetic vein rings wrapping the mountain
  const fluxMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
  );
  const fluxArcs = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.55 + i * 0.25, 0.025, 8, 48)), fluxMat);
    arc.rotation.set(Math.PI * 0.35 + i * 0.25, i * 1.1, i * 0.5);
    arc.position.y = 1.9 + i * 0.45;
    fluxArcs.add(arc);
  }
  mountainForm.add(fluxArcs);

  // Orbiting magnetite crystal shards around summit
  const magShardGroup = new THREE.Group();
  magShardGroup.position.y = 3.55;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const shard = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18 + (i % 2) * 0.06, 0)), obsidianMat);
    shard.position.set(Math.cos(a) * 1.25, Math.sin(i * 1.7) * 0.38, Math.sin(a) * 1.25);
    shard.scale.set(0.65, 1.9, 0.65);
    magShardGroup.add(shard);
  }
  mountainForm.add(magShardGroup);
  rnGroup.add(mountainForm);

  // --- Form B: Ancient Monumental World Tree (revealed via smooth morph) ---
  const rupesTreeForm = new THREE.Group();
  const buildWorldTreeMesh = (trunkHeight: number, canopyColorA: number, canopyColorB: number, trunkRadius: number, seedOffset: number) => {
    const tg = new THREE.Group();
    const rng = makeRng(1200 + seedOffset);

    // Fluted gnarled trunk via LatheGeometry
    const lathePts: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const rad = trunkRadius * (1.85 * Math.pow(1 - t, 1.6) + 0.34 + Math.sin(t * 7) * 0.04);
      lathePts.push(new THREE.Vector2(Math.max(0.08, rad), t * trunkHeight));
    }
    const trunk = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(lathePts, 14)), barkMat);
    trunk.castShadow = true;
    tg.add(trunk);

    // Sweeping roots plunging outward into the basin
    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * trunkRadius * 0.7, trunkHeight * 0.25, Math.sin(a) * trunkRadius * 0.7),
        new THREE.Vector3(Math.cos(a) * trunkRadius * 2.1, trunkHeight * 0.1, Math.sin(a) * trunkRadius * 2.1),
        new THREE.Vector3(Math.cos(a) * trunkRadius * 3.2, -0.15, Math.sin(a) * trunkRadius * 3.2),
      ]);
      tg.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(rCurve, 12, trunkRadius * 0.26, 7, false)), barkMat));
    }

    // Sweeping upper limbs + lush layered foliage clouds
    const leafMatA = trackMat(
      new THREE.MeshStandardMaterial({
        color: canopyColorA,
        emissive: canopyColorA,
        emissiveIntensity: 0.22,
        roughness: 0.62,
        metalness: 0.06,
        flatShading: true,
      })
    );
    const leafMatB = trackMat(
      new THREE.MeshStandardMaterial({
        color: canopyColorB,
        emissive: canopyColorB,
        emissiveIntensity: 0.28,
        roughness: 0.58,
        metalness: 0.08,
        flatShading: true,
      })
    );

    const boughCount = 7;
    for (let b = 0; b < boughCount; b++) {
      const a = (b / boughCount) * Math.PI * 2 + rng() * 0.28;
      const reach = trunkRadius * (3.2 + rng() * 1.4);
      const tipY = trunkHeight * (0.95 + rng() * 0.22);
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, trunkHeight * 0.62, 0),
        new THREE.Vector3(Math.cos(a) * reach * 0.55, trunkHeight * 0.85, Math.sin(a) * reach * 0.55),
        new THREE.Vector3(Math.cos(a) * reach, tipY, Math.sin(a) * reach),
      ]);
      tg.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(bCurve, 10, trunkRadius * 0.17, 6, false)), barkMat));

      // Leaf cluster cloud at tip
      const cloud = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(trunkRadius * (1.85 + rng() * 0.55), 1)), b % 2 === 0 ? leafMatA : leafMatB);
      cloud.position.set(Math.cos(a) * reach, tipY + 0.12, Math.sin(a) * reach);
      cloud.scale.set(1.25, 0.72, 1.25);
      tg.add(cloud);
    }

    // Grand apex crown dome
    const crown = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(trunkRadius * 2.7, 1)), leafMatA);
    crown.position.set(0, trunkHeight * 1.18, 0);
    crown.scale.set(1.38, 0.68, 1.38);
    tg.add(crown);

    const crownGold = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(trunkRadius * 1.9, 1)), leafMatB);
    crownGold.position.set(0, trunkHeight * 1.35, 0);
    crownGold.scale.set(1.15, 0.62, 1.15);
    tg.add(crownGold);

    return tg;
  };

  rupesTreeForm.add(buildWorldTreeMesh(3.45, 0x10b981, 0xa3e635, 0.52, 1));
  rupesTreeForm.scale.setScalar(0.001);
  rupesTreeForm.visible = false;
  rnGroup.add(rupesTreeForm);

  root.add(rnGroup);
  addClickProxy('rupes-nigra', rnX, rnBaseY + 2.2, rnZ, 2.7);

  // ---------------------------------------------------------------------------
  // 7. ASGARD GOLDEN CITADEL (composite multi-tier Valhalla stronghold)
  // ---------------------------------------------------------------------------
  const [asX, asZ] = polarToXZ(206, 21.0);
  const asGround = Math.max(1.0, sampleOuterWorldTerrain(asX, asZ).height);
  const asgard = new THREE.Group();
  asgard.position.set(asX, asGround - 0.12, asZ);
  asgard.rotation.y = Math.atan2(-asX, -asZ);

  // Stepped alabaster & gold rampart base
  const asBase1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 2.05, 0.36, 8)), marbleMat);
  asBase1.position.y = 0.18;
  asgard.add(asBase1);
  const asBase2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.3, 1.5, 0.34, 8)), marbleMat);
  asBase2.position.y = 0.52;
  asgard.add(asBase2);
  const asTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.045, 8, 32)), goldMat);
  asTrim.rotation.x = Math.PI / 2;
  asTrim.position.y = 0.69;
  asgard.add(asTrim);

  // Central Valhalla great hall & soaring gold spire
  const hall = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.78, 1.35, 12)), marbleMat);
  hall.position.y = 1.36;
  asgard.add(hall);
  const hallDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.72, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    goldMat
  );
  hallDome.position.y = 2.02;
  asgard.add(hallDome);
  const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 1.35, 8)), goldMat);
  spire.position.y = 3.25;
  asgard.add(spire);
  const beaconOrb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.18, 14, 10)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }))
  );
  beaconOrb.position.y = 4.0;
  asgard.add(beaconOrb);

  // 4 Flanking watchtowers with gold roofs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const tx = Math.cos(a) * 1.15;
    const tz = Math.sin(a) * 1.15;
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.26, 1.45, 8)), marbleMat);
    tower.position.set(tx, 1.25, tz);
    asgard.add(tower);
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.78, 8)), goldMat);
    roof.position.set(tx, 2.34, tz);
    asgard.add(roof);
  }
  root.add(asgard);
  addClickProxy('asgard-yggdrasil', asX, asGround + 1.8, asZ, 2.4);

  // ---------------------------------------------------------------------------
  // 8. YGGDRASIL (magnificent cosmic ash tree)
  // ---------------------------------------------------------------------------
  const [ygX, ygZ] = polarToXZ(238, 19.2);
  const ygGround = Math.max(0.75, sampleOuterWorldTerrain(ygX, ygZ).height);
  const yggdrasil = new THREE.Group();
  yggdrasil.position.set(ygX, ygGround - 0.14, ygZ);

  const ygRuneRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.75, 0.04, 8, 48)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.72 }))
  );
  ygRuneRing.rotation.x = Math.PI / 2;
  ygRuneRing.position.y = 0.08;
  yggdrasil.add(ygRuneRing);

  const ygTree = buildWorldTreeMesh(3.85, 0x10b981, 0x67e8f9, 0.56, 7);
  yggdrasil.add(ygTree);
  root.add(yggdrasil);
  addClickProxy('yggdrasil-tree', ygX, ygGround + 2.4, ygZ, 2.7);

  // ---------------------------------------------------------------------------
  // 9. BIFRÖST (luminous prismatic rainbow passage arching between Asgard & Yggdrasil)
  // ---------------------------------------------------------------------------
  const bStart = new THREE.Vector3(asX, asGround + 0.9, asZ);
  const bEnd = new THREE.Vector3(ygX, ygGround + 0.75, ygZ);
  const bMid = bStart.clone().lerp(bEnd, 0.5);
  bMid.y = Math.max(bStart.y, bEnd.y) + 2.65;
  const bifrostCurve = new THREE.QuadraticBezierCurve3(bStart, bMid, bEnd);

  const bifrostMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;

        vec3 rainbow(float t) {
          return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }

        void main() {
          float flow = fract(vUv.x * 1.4 - uTime * 0.25);
          // 7 crisp longitudinal rainbow stripes across the bridge width
          vec3 col = rainbow(vUv.y * 0.92 + 0.02);
          float pulse = 0.78 + 0.22 * sin(vUv.x * 24.0 - uTime * 4.2);
          float shimmer = 0.85 + 0.15 * sin(flow * 6.28318 * 3.0);
          float endFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          float edgeBoost = 1.0 + exp(-pow((abs(vUv.y - 0.5) - 0.46) / 0.06, 2.0)) * 0.65;
          gl_FragColor = vec4(col * pulse * shimmer * edgeBoost, 0.86 * endFade);
        }
      `,
    })
  );

  // Build flat curved ribbon mesh along bifrostCurve so the rainbow bands read vividly from above & sides!
  const bfSegs = 48;
  const bfHalfW = 0.48;
  const bfVerts: number[] = [];
  const bfUvs: number[] = [];
  const bfIndices: number[] = [];
  for (let i = 0; i <= bfSegs; i++) {
    const t = i / bfSegs;
    const p = bifrostCurve.getPoint(t);
    const tang = bifrostCurve.getTangent(t);
    _tmpVecA.crossVectors(tang, _up).normalize();
    bfVerts.push(p.x - _tmpVecA.x * bfHalfW, p.y - _tmpVecA.y * bfHalfW, p.z - _tmpVecA.z * bfHalfW);
    bfVerts.push(p.x + _tmpVecA.x * bfHalfW, p.y + _tmpVecA.y * bfHalfW, p.z + _tmpVecA.z * bfHalfW);
    bfUvs.push(t, 0, t, 1);
    if (i < bfSegs) {
      const idx = i * 2;
      bfIndices.push(idx, idx + 1, idx + 3, idx, idx + 3, idx + 2);
    }
  }
  const bfGeo = trackGeo(new THREE.BufferGeometry());
  bfGeo.setAttribute('position', new THREE.Float32BufferAttribute(bfVerts, 3));
  bfGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bfUvs, 2));
  bfGeo.setIndex(bfIndices);
  const bfMesh = new THREE.Mesh(bfGeo, bifrostMat);
  bfMesh.renderOrder = 6;
  root.add(bfMesh);

  // Soft golden edge rails framing Bifröst
  const bfRailMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.72 }));
  const bfTube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(bifrostCurve, 40, 0.045, 6, false)), bfRailMat);
  bfTube.position.y = -0.06;
  root.add(bfTube);
  addClickProxy('bifrost', bMid.x, bMid.y - 0.5, bMid.z, 1.8);

  // ---------------------------------------------------------------------------
  // 10. THE NORTHERN SENTINEL (colossal animated sea serpent patrolling between Asgard & Yggdrasil)
  // ---------------------------------------------------------------------------
  const serpentCenterAngle = 221;
  const serpentRadius = 16.4;
  const [scX, scZ] = polarToXZ(serpentCenterAngle, serpentRadius);
  const serpentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      emissive: 0x0a4d47,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.65,
    })
  );
  const finMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.52,
      roughness: 0.4,
      metalness: 0.25,
    })
  );
  const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));

  const SERPENT_SEGS = 22;
  const serpentSegments: THREE.Group[] = [];
  const serpentRoot = new THREE.Group();

  for (let i = 0; i < SERPENT_SEGS; i++) {
    const t = i / (SERPENT_SEGS - 1);
    const segGroup = new THREE.Group();
    const rad = i === 0 ? 0.34 : Math.max(0.08, 0.31 * (1 - t * 0.72));

    if (i === 0) {
      // Sculpted horned dragon-serpent head
      const skull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.78)), serpentMat);
      skull.position.z = 0.14;
      segGroup.add(skull);
      const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.52, 6)), serpentMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.z = 0.68;
      segGroup.add(snout);
      for (const sx of [-0.18, 0.18]) {
        const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.07, 0.55, 6)), goldMat);
        horn.rotation.set(-0.65, 0, sx > 0 ? -0.35 : 0.35);
        horn.position.set(sx, 0.3, -0.18);
        segGroup.add(horn);
        const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 8)), eyeMat);
        eye.position.set(sx * 1.15, 0.08, 0.34);
        segGroup.add(eye);
      }
    } else {
      const bodySeg = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 10, 8)), serpentMat);
      bodySeg.scale.set(1.0, 0.92, 1.38);
      segGroup.add(bodySeg);
      if (i % 2 === 1 && i < SERPENT_SEGS - 3) {
        const fin = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad * 0.32, rad * 1.25, 4)), finMat);
        fin.position.y = rad * 0.95;
        fin.rotation.x = -0.35;
        segGroup.add(fin);
      }
    }
    serpentSegments.push(segGroup);
    serpentRoot.add(segGroup);
  }
  root.add(serpentRoot);
  addClickProxy('northern-sentinel', scX, 0.8, scZ, 2.2);

  // ---------------------------------------------------------------------------
  // 11. MORRIS STRAIT, HIURENK & DYATLOV
  // ---------------------------------------------------------------------------
  // Morris Strait glowing sea channel markers leading out through the ice wall breach
  const [msP0x, msP0z] = polarToXZ(268, 11.8);
  const [msP1x, msP1z] = polarToXZ(268, 14.5);
  const [msP2x, msP2z] = polarToXZ(271, 17.5);
  const msCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(msP0x, 0.14, msP0z),
    new THREE.Vector3(msP1x, 0.12, msP1z),
    new THREE.Vector3(msP2x, 0.12, msP2z),
  ]);
  const msLine = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(msCurve, 24, 0.08, 6, false)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 }))
  );
  root.add(msLine);
  // Twin strait lighthouse beacons
  for (const bDeg of [261.5, 274.5]) {
    const [bx, bz] = polarToXZ(bDeg, 12.65);
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 0.9, 8)), marbleMat);
    tower.position.set(bx, 0.65, bz);
    root.add(tower);
    const lamp = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.14, 12, 10)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
    );
    lamp.position.set(bx, 1.2, bz);
    root.add(lamp);
  }
  const [msX, msZ] = polarToXZ(268, 13.0);
  addClickProxy('morris-strait', msX, 0.8, msZ, 1.9);

  // Hiurenk tri-ring Cassiopeian star-beacon
  const [hiX, hiZ] = polarToXZ(277, 20.6);
  const hiY = Math.max(0.9, sampleOuterWorldTerrain(hiX, hiZ).height);
  const hiGroup = new THREE.Group();
  hiGroup.position.set(hiX, hiY - 0.1, hiZ);
  const hiBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.95, 0.35, 6)), darkStoneMat);
  hiBase.position.y = 0.18;
  hiGroup.add(hiBase);
  const hiSpire = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.42, 0)), trackMat(new THREE.MeshStandardMaterial({ color: 0xc4b5fd, emissive: 0x7c3aed, emissiveIntensity: 0.95, roughness: 0.18, metalness: 0.45 })));
  hiSpire.scale.set(0.7, 2.2, 0.7);
  hiSpire.position.y = 1.45;
  hiGroup.add(hiSpire);
  const hiRingA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.88, 0.032, 8, 36)), trackMat(new THREE.MeshBasicMaterial({ color: 0xa78bfa })));
  hiRingA.position.y = 1.48;
  hiGroup.add(hiRingA);
  const hiRingB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.12, 0.024, 8, 36)), trackMat(new THREE.MeshBasicMaterial({ color: 0x67e8f9 })));
  hiRingB.position.y = 1.48;
  hiGroup.add(hiRingB);
  root.add(hiGroup);
  addClickProxy('hiurenk', hiX, hiY + 1.4, hiZ, 1.9);

  // Dyatlov geomagnetic anomaly arch
  const [dyX, dyZ] = polarToXZ(294, 17.6);
  const dyY = Math.max(1.0, sampleOuterWorldTerrain(dyX, dyZ).height);
  const dyGroup = new THREE.Group();
  dyGroup.position.set(dyX, dyY - 0.12, dyZ);
  dyGroup.rotation.y = Math.atan2(-dyX, -dyZ);
  const dyArch = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.82, 0.11, 8, 28, Math.PI)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xc2410c, emissiveIntensity: 0.8, roughness: 0.35, metalness: 0.6 }))
  );
  dyArch.position.y = 0.25;
  dyGroup.add(dyArch);
  const dyRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.15, 0.03, 8, 40)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.65 }))
  );
  dyRing.rotation.x = Math.PI / 2;
  dyRing.position.y = 0.18;
  dyGroup.add(dyRing);
  root.add(dyGroup);
  addClickProxy('dyatlov', dyX, dyY + 1.0, dyZ, 1.8);

  // ---------------------------------------------------------------------------
  // 12. EDEN, LEMURIA, ANCESTRAL LANDS, TARTARIA, MU, AGARTHA, SHAMBHALA & THULE
  // ---------------------------------------------------------------------------
  // Eden spring pavilion + 4 turquoise rivers
  const [edX, edZ] = polarToXZ(316, 16.9);
  const edY = Math.max(0.55, sampleOuterWorldTerrain(edX, edZ).height);
  const edenGroup = new THREE.Group();
  edenGroup.position.set(edX, edY - 0.05, edZ);
  const edenPool = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.88, 28)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.88, side: THREE.DoubleSide }))
  );
  edenPool.rotation.x = -Math.PI / 2;
  edenPool.position.y = 0.08;
  edenGroup.add(edenPool);
  const edPavBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 0.25, 8)), marbleMat);
  edPavBase.position.y = 0.18;
  edenGroup.add(edPavBase);
  const edDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), goldMat);
  edDome.position.y = 0.52;
  edenGroup.add(edDome);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const river = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.16, 1.65)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide }))
    );
    river.rotation.x = -Math.PI / 2;
    river.rotation.z = -a;
    river.position.set(Math.sin(a) * 1.15, 0.1, Math.cos(a) * 1.15);
    edenGroup.add(river);
  }
  root.add(edenGroup);
  addClickProxy('eden', edX, edY + 0.8, edZ, 1.9);

  // Ancestral Lands megalith circle
  const [anX, anZ] = polarToXZ(314, 22.8);
  const anY = Math.max(0.9, sampleOuterWorldTerrain(anX, anZ).height);
  const megGroup = new THREE.Group();
  megGroup.position.set(anX, anY - 0.1, anZ);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const stone = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.92, 0.18)), darkStoneMat);
    stone.position.set(Math.cos(a) * 1.05, 0.46, Math.sin(a) * 1.05);
    stone.rotation.y = -a;
    megGroup.add(stone);
  }
  root.add(megGroup);
  addClickProxy('ancestral-lands', anX, anY + 0.9, anZ, 2.2);

  // Lemuria click anchor
  const [lemX, lemZ] = polarToXZ(336, 20.2);
  const lemY = Math.max(0.9, sampleOuterWorldTerrain(lemX, lemZ).height);
  addClickProxy('lemuria', lemX, lemY + 1.0, lemZ, 2.2);

  // Tartaria gilded onion-dome citadel cluster + atmospheric resonance spires
  const [taX, taZ] = polarToXZ(142, 20.1);
  const taY = Math.max(1.0, sampleOuterWorldTerrain(taX, taZ).height);
  const tartariaGroup = new THREE.Group();
  tartariaGroup.position.set(taX, taY - 0.15, taZ);
  const tartSpecs: Array<[number, number, number, number]> = [
    [0, 0, 0.62, 1.55],
    [-1.15, 0.45, 0.42, 1.15],
    [1.1, -0.35, 0.45, 1.25],
    [-0.55, -0.95, 0.36, 1.0],
    [0.75, 0.95, 0.36, 0.95],
  ];
  for (const [ox, oz, rad, ht] of tartSpecs) {
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad, rad * 1.18, ht * 0.55, 8)), marbleMat);
    base.position.set(ox, ht * 0.27, oz);
    tartariaGroup.add(base);
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad * 0.92, 14, 10)), goldMat);
    dome.scale.set(1.0, 1.18, 1.0);
    dome.position.set(ox, ht * 0.72, oz);
    tartariaGroup.add(dome);
    const finial = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad * 0.18, ht * 0.52, 6)), bronzeMat);
    finial.position.set(ox, ht * 1.18, oz);
    tartariaGroup.add(finial);
  }
  root.add(tartariaGroup);
  addClickProxy('tartaria', taX, taY + 1.4, taZ, 2.5);

  // Mu stepped ziggurat & Agartha emerald cavern glow
  const [muX, muZ] = polarToXZ(162, 14.9);
  const muY = Math.max(0.55, sampleOuterWorldTerrain(muX, muZ).height);
  const muZig = new THREE.Group();
  muZig.position.set(muX, muY - 0.1, muZ);
  for (let s = 0; s < 4; s++) {
    const sz = 1.1 - s * 0.22;
    const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sz, 0.22, sz)), marbleMat);
    step.position.y = s * 0.21 + 0.11;
    muZig.add(step);
  }
  const muTop = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), goldMat);
  muTop.position.y = 1.08;
  muZig.add(muTop);
  root.add(muZig);

  const [agX, agZ] = polarToXZ(179, 21.8);
  const agPool = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.15, 24)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72, side: THREE.DoubleSide }))
  );
  agPool.rotation.x = -Math.PI / 2;
  agPool.position.set(agX, 0.35, agZ);
  root.add(agPool);
  addClickProxy('mu-agartha', muX, muY + 0.8, muZ, 2.0);

  // Shambhala lotus pavilion + El Dorado golden shrine
  const [shX, shZ] = polarToXZ(118, 23.0);
  const shY = Math.max(1.0, sampleOuterWorldTerrain(shX, shZ).height);
  const shambhalaPav = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.65, 1.35, 8)), goldMat);
  shambhalaPav.position.set(shX, shY + 0.55, shZ);
  root.add(shambhalaPav);
  addClickProxy('shambhala-eldorado', shX, shY + 1.0, shZ, 2.0);

  // Ultima Thule beacon
  const [thX, thZ] = polarToXZ(348, 15.6);
  const thY = Math.max(0.6, sampleOuterWorldTerrain(thX, thZ).height);
  addClickProxy('thule', thX, thY + 0.8, thZ, 1.7);

  // ---------------------------------------------------------------------------
  // 13. KETHER & ITS TWO DISTINCTIVE WHITE TOWERS (True North 0°)
  // ---------------------------------------------------------------------------
  const [keX, keZ] = polarToXZ(0, 22.8);
  const keY = Math.max(0.95, sampleOuterWorldTerrain(keX, keZ).height);
  const ketherGroup = new THREE.Group();
  ketherGroup.position.set(keX, keY - 0.14, keZ);

  const kBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.15, 2.48, 0.42, 8)), alabasterGlowMat);
  kBase.position.y = 0.21;
  ketherGroup.add(kBase);
  const kRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.22, 0.055, 10, 48)), goldMat);
  kRim.rotation.x = Math.PI / 2;
  kRim.position.y = 0.42;
  ketherGroup.add(kRim);

  const ketherHalos: THREE.Mesh[] = [];
  for (const sx of [-1.02, 1.02]) {
    const tGroup = new THREE.Group();
    tGroup.position.set(sx, 0.42, 0);

    // Octagonal plinth
    const pl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.58, 0.45, 8)), alabasterGlowMat);
    pl.position.y = 0.22;
    tGroup.add(pl);
    // Fluted tall alabaster spire shaft
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.38, 3.85, 12)), alabasterGlowMat);
    shaft.position.y = 2.35;
    tGroup.add(shaft);
    // Gold lancet trim bands
    for (const bandY of [1.2, 2.45, 3.55]) {
      const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(lerp(0.37, 0.26, bandY / 3.85), 0.035, 8, 24)), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = bandY;
      tGroup.add(band);
    }
    // Crown terrace & luminous alabaster spire tip
    const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.38, 0.24, 0.36, 8)), alabasterGlowMat);
    crown.position.y = 4.35;
    tGroup.add(crown);
    const tip = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.26, 0)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }))
    );
    tip.scale.set(0.75, 1.75, 0.75);
    tip.position.y = 5.05;
    tGroup.add(tip);

    // Floating halo ring
    const halo = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.56, 0.028, 8, 32)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 }))
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 4.88;
    tGroup.add(halo);
    ketherHalos.push(halo);

    ketherGroup.add(tGroup);
  }

  // Slender luminous aerial bridge linking Kether's Twin White Towers
  const kBridgeCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-1.02, 3.65, 0),
    new THREE.Vector3(0, 4.15, 0),
    new THREE.Vector3(1.02, 3.65, 0)
  );
  const kBridge = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(kBridgeCurve, 24, 0.055, 8, false)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.82 }))
  );
  ketherGroup.add(kBridge);
  root.add(ketherGroup);
  addClickProxy('kether', keX, keY + 2.8, keZ, 2.8);

  // ---------------------------------------------------------------------------
  // 14. ABSOLUTE ZERO LINE (faceted glacial barrier shards + glowing rune arc)
  // ---------------------------------------------------------------------------
  const azRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    })
  );
  const azRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(OUTER_WORLD_CONFIG.absoluteZeroR, 0.09, 10, 192)), azRingMat);
  azRing.rotation.x = Math.PI / 2;
  azRing.position.y = 0.22;
  root.add(azRing);

  const azShardsCount = 96;
  const azShardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcffafe,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.48,
      roughness: 0.16,
      metalness: 0.42,
      flatShading: true,
    })
  );
  const azShards = new THREE.InstancedMesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), azShardMat, azShardsCount);
  const azRng = makeRng(2026);
  for (let i = 0; i < azShardsCount; i++) {
    const a = (i / azShardsCount) * Math.PI * 2;
    const r = OUTER_WORLD_CONFIG.absoluteZeroR + (azRng() - 0.5) * 0.24;
    const h = 0.7 + azRng() * 0.9;
    _tmpPos.set(Math.sin(a) * r, h * 0.36, -Math.cos(a) * r);
    _tmpEuler.set((azRng() - 0.5) * 0.2, a, (azRng() - 0.5) * 0.2);
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(0.65, h * 1.9, 0.65);
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    azShards.setMatrixAt(i, _tmpMat);
  }
  azShards.instanceMatrix.needsUpdate = true;
  azShards.computeBoundingSphere();
  root.add(azShards);

  // ---------------------------------------------------------------------------
  // 15. NESHAMÁ TRANSIT (animated aurora soul-river + 260 ascending soul orbs)
  // ---------------------------------------------------------------------------
  const neshamaRibbonGeo = trackGeo(
    new THREE.CylinderGeometry(OUTER_WORLD_CONFIG.neshamaOuterR - 0.9, OUTER_WORLD_CONFIG.neshamaInnerR + 0.15, 2.8, 160, 4, true)
  );
  const neshamaRibbonMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float waveA = sin(vUv.x * 6.28318 * 5.0 - uTime * 0.75 + vUv.y * 4.0) * 0.5 + 0.5;
          float waveB = sin(vUv.x * 6.28318 * 11.0 - uTime * 1.3 - vUv.y * 6.0) * 0.5 + 0.5;
          vec3 pearl = vec3(0.95, 0.97, 1.0);
          vec3 gold = vec3(1.0, 0.85, 0.45);
          vec3 cyan = vec3(0.42, 0.85, 1.0);
          vec3 rose = vec3(0.95, 0.65, 0.88);
          vec3 col = mix(cyan, pearl, waveA);
          col = mix(col, mix(gold, rose, vUv.y), waveB * 0.45);
          float vFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.1, vUv.y);
          float stream = smoothstep(0.28, 0.96, waveA * 0.6 + waveB * 0.4);
          gl_FragColor = vec4(col, vFade * (0.14 + stream * 0.34));
        }
      `,
    })
  );
  const neshamaRibbon = new THREE.Mesh(neshamaRibbonGeo, neshamaRibbonMat);
  neshamaRibbon.position.y = 1.45;
  neshamaRibbon.renderOrder = 7;
  root.add(neshamaRibbon);

  // 260 ascending soul-light orbs spiraling helically around the outer boundary
  const SOUL_COUNT = 260;
  const soulPos = new Float32Array(SOUL_COUNT * 3);
  const soulCol = new Float32Array(SOUL_COUNT * 3);
  const soulAngles = new Float32Array(SOUL_COUNT);
  const soulRadii = new Float32Array(SOUL_COUNT);
  const soulHeights = new Float32Array(SOUL_COUNT);
  const soulSpeeds = new Float32Array(SOUL_COUNT);
  const soulRng = makeRng(8888);

  const soulPalette = [0xfef3c7, 0xe0f2fe, 0xfbcfe8, 0xa5f3fc, 0xffffff];
  for (let i = 0; i < SOUL_COUNT; i++) {
    soulAngles[i] = soulRng() * Math.PI * 2;
    soulRadii[i] = lerp(OUTER_WORLD_CONFIG.neshamaInnerR, OUTER_WORLD_CONFIG.neshamaOuterR, soulRng());
    soulHeights[i] = soulRng() * 5.2;
    soulSpeeds[i] = 0.06 + soulRng() * 0.14;
    soulPos[i * 3] = Math.sin(soulAngles[i]) * soulRadii[i];
    soulPos[i * 3 + 1] = soulHeights[i];
    soulPos[i * 3 + 2] = -Math.cos(soulAngles[i]) * soulRadii[i];
    _tmpColor.setHex(soulPalette[i % soulPalette.length]);
    soulCol[i * 3] = _tmpColor.r;
    soulCol[i * 3 + 1] = _tmpColor.g;
    soulCol[i * 3 + 2] = _tmpColor.b;
  }

  const soulGeo = trackGeo(new THREE.BufferGeometry());
  const soulPosAttr = new THREE.BufferAttribute(soulPos, 3);
  soulGeo.setAttribute('position', soulPosAttr);
  soulGeo.setAttribute('color', new THREE.BufferAttribute(soulCol, 3));

  const soulMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.72,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const soulPoints = new THREE.Points(soulGeo, soulMat);
  soulPoints.renderOrder = 8;
  root.add(soulPoints);

  const [ntX, ntZ] = polarToXZ(18, 27.6);
  addClickProxy('absolute-zero-neshama', ntX, 1.5, ntZ, 2.5);

  // ---------------------------------------------------------------------------
  // 16. THE SECOND DOME (subtle crystalline firmament shell + golden meridian ribs)
  // ---------------------------------------------------------------------------
  const secondDomeGroup = new THREE.Group();
  const domeGeo = trackGeo(
    new THREE.SphereGeometry(OUTER_WORLD_CONFIG.secondDomeR, 64, 28, 0, Math.PI * 2, 0, Math.PI * 0.5)
  );
  const domeMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vec3 vd = normalize(vViewPos);
          float fresnel = pow(1.0 - max(0.0, abs(dot(vd, vNormal))), 2.6);
          float h = clamp(vLocalPos.y / 28.3, 0.0, 1.0);
          float rimBand = smoothstep(0.32, 0.0, h);
          vec3 col = mix(vec3(0.28, 0.66, 0.96), vec3(0.82, 0.72, 0.45), rimBand * 0.4);
          float alpha = fresnel * 0.16 + rimBand * 0.08;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.scale.set(1, 0.52, 1);
  domeMesh.renderOrder = 9;
  secondDomeGroup.add(domeMesh);

  // Subtle gossamer meridian ribs across the Second Dome
  const ribMat = trackMat(
    new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.14, depthWrite: false })
  );
  for (let m = 0; m < 6; m++) {
    const a = (m / 6) * Math.PI * 2;
    const ribPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 40; s++) {
      const phi = (s / 40) * Math.PI;
      const rx = Math.cos(phi) * OUTER_WORLD_CONFIG.secondDomeR;
      const ry = Math.sin(phi) * OUTER_WORLD_CONFIG.secondDomeR * 0.52;
      ribPts.push(new THREE.Vector3(Math.cos(a) * rx, ry, Math.sin(a) * rx));
    }
    secondDomeGroup.add(new THREE.Line(trackGeo(new THREE.BufferGeometry().setFromPoints(ribPts)), ribMat));
  }
  root.add(secondDomeGroup);

  // ---------------------------------------------------------------------------
  // 17. SMOOTH ANIMATION LOOP (zero GC allocations)
  // ---------------------------------------------------------------------------
  let rupesMorph = 0; // 0 = Black Magnetic Mountain, 1 = Ancient Monumental Tree

  const update = (timeSec: number, dt: number, rupesTreeMode: boolean, showSecondDome: boolean) => {
    oceanMat.uniforms.uTime.value = timeSec;
    bifrostMat.uniforms.uTime.value = timeSec;
    neshamaRibbonMat.uniforms.uTime.value = timeSec;
    domeMat.uniforms.uTime.value = timeSec;
    secondDomeGroup.visible = showSecondDome;

    // Hyperborea court crystal bob & 4 entrance portals spinning
    courtSun.rotation.y = timeSec * 0.65;
    courtSun.position.y = 0.92 + Math.sin(timeSec * 1.4) * 0.08;
    for (let i = 0; i < portalShaderMats.length; i++) {
      portalShaderMats[i].uniforms.uTime.value = timeSec;
      const pr = portalRings[i];
      pr.outer.rotation.z = timeSec * 0.55 + pr.phase;
      pr.inner.rotation.z = -timeSec * 1.05 + pr.phase;
    }

    // Smooth Rupes Nigra transform: Black Magnetic Mountain <-> Ancient Monumental Tree
    const targetMorph = rupesTreeMode ? 1 : 0;
    rupesMorph = THREE.MathUtils.damp(rupesMorph, targetMorph, 3.8, Math.max(0.008, dt));
    const mtScale = Math.max(0.001, 1 - rupesMorph);
    const trScale = Math.max(0.001, rupesMorph);
    mountainForm.visible = rupesMorph < 0.99;
    mountainForm.scale.set(1, mtScale, 1);
    mountainForm.rotation.y = rupesMorph * 0.45;
    rupesTreeForm.visible = rupesMorph > 0.01;
    rupesTreeForm.scale.setScalar(trScale);
    rupesTreeForm.rotation.y = timeSec * 0.04;

    fluxArcs.rotation.y = timeSec * 0.42;
    magShardGroup.rotation.y = -timeSec * 0.68;
    vortexBasin.rotation.z = -timeSec * 0.35;

    // Yggdrasil & Asgard living shimmer
    yggdrasil.rotation.y = Math.sin(timeSec * 0.14) * 0.025;
    beaconOrb.position.y = 4.0 + Math.sin(timeSec * 2.2) * 0.06;

    // Hiurenk Cassiopeian tri-ring beacon spin
    hiRingA.rotation.set(timeSec * 0.65, timeSec * 0.42, 0);
    hiRingB.rotation.set(-timeSec * 0.38, timeSec * 0.88, Math.PI * 0.25);
    hiSpire.position.y = 1.45 + Math.sin(timeSec * 1.8) * 0.08;

    // Kether Twin White Towers floating halos
    for (let i = 0; i < ketherHalos.length; i++) {
      ketherHalos[i].position.y = 4.88 + Math.sin(timeSec * 1.7 + i * Math.PI) * 0.09;
      ketherHalos[i].rotation.z = timeSec * (i === 0 ? 0.5 : -0.5);
    }

    // Northern Sentinel undulating patrol in the waters between Asgard (206°) & Yggdrasil (238°)
    const patrolPhase = timeSec * 0.42;
    for (let i = 0; i < SERPENT_SEGS; i++) {
      const s = patrolPhase - i * 0.115;
      const deg = 222 + Math.sin(s) * 18.5;
      const radR = 16.5 + Math.sin(s * 2.0) * 1.45;
      const [sx, sz] = polarToXZ(deg, radR);
      const sy = 0.26 + Math.max(0, Math.sin(s * 3.1 - i * 0.28) * 0.44);

      const sNext = s + 0.04;
      const degN = 222 + Math.sin(sNext) * 18.5;
      const radN = 16.5 + Math.sin(sNext * 2.0) * 1.45;
      const [nx, nz] = polarToXZ(degN, radN);
      const ny = 0.26 + Math.max(0, Math.sin(sNext * 3.1 - i * 0.28) * 0.44);

      const seg = serpentSegments[i];
      seg.position.set(sx, sy, sz);
      _tmpDir.set(nx, ny, nz);
      seg.lookAt(_tmpDir);
    }

    // Neshamá Transit ascending helical soul-light stream
    const stepDt = Math.max(0.004, Math.min(0.08, dt));
    const arr = soulPosAttr.array as Float32Array;
    for (let i = 0; i < SOUL_COUNT; i++) {
      soulAngles[i] += soulSpeeds[i] * stepDt;
      soulHeights[i] += (0.28 + soulSpeeds[i] * 1.8) * stepDt;
      if (soulHeights[i] > 5.4) {
        soulHeights[i] = 0.12;
      }
      const r = soulRadii[i] + Math.sin(timeSec * 0.8 + i) * 0.35;
      arr[i * 3] = Math.sin(soulAngles[i]) * r;
      arr[i * 3 + 1] = soulHeights[i];
      arr[i * 3 + 2] = -Math.cos(soulAngles[i]) * r;
    }
    soulPosAttr.needsUpdate = true;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group: root, clickableMeshes, update, dispose };
}

/** Compute crisp hero camera framing for any Lands Beyond feature */
export function getLandsBeyondFeatureCamera(id: string): {
  pos: THREE.Vector3;
  target: THREE.Vector3;
} | null {
  const feat = LANDS_BEYOND_FEATURES.find((f) => f.id === id);
  if (!feat) return null;
  const [tx, tz] = polarToXZ(feat.angleDeg, feat.radiusScene);
  const camAz = (feat.angleDeg + (feat.camAzOffsetDeg ?? 0)) * DEG2RAD;
  const innerDirX = Math.sin(camAz);
  const innerDirZ = -Math.cos(camAz);
  const target = new THREE.Vector3(tx, Math.max(0.6, feat.elevationY * 0.55), tz);
  // Position camera slightly inward/above looking across the realm toward the glowing outer horizon
  const pos = new THREE.Vector3(
    tx - innerDirX * feat.camDist * 0.72 + Math.cos(camAz) * feat.camDist * 0.45,
    feat.camHeight + 1.2,
    tz - innerDirZ * feat.camDist * 0.72 + Math.sin(camAz) * feat.camDist * 0.45
  );
  return { pos, target };
}
