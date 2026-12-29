/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  AE_BATHY_SCALE,
  AE_LAND_SCALE,
  AE_RETURN_PORTALS,
  R_AE,
  aeLatLonToXZ,
  aeXZToLatLon,
  buildAeTerrainGrid,
  sampleAeGrid,
  type AeTerrainGrid,
} from '../data/aeWorldData';
import { computeOrbitalState, type SolarOrbitalState } from '../data/astronomy';
import { DEG2RAD, clamp, fbm2D, lerp, smoothstep } from '../data/polarMath';
import {
  createCoronaGlowTexture,
  createMoonTextures,
  createSunTexture,
} from './earthTextures';

export interface AeWorldBuilt {
  group: THREE.Group;
  grid: AeTerrainGrid;
  clickableMeshes: THREE.Object3D[];
  sampleHeight: (x: number, z: number) => {
    worldY: number;
    elevM: number;
    isOcean: boolean;
    lat: number;
    lon: number;
  };
  update: (
    timeSec: number,
    dt: number,
    dayOfYear: number,
    utcHour: number,
    showTerminator: boolean,
    showSunMoon: boolean
  ) => SolarOrbitalState;
  dispose: () => void;
}

/**
 * Shared swirling dimensional portal shader used on both sides of the disk.
 */
export function createFlipPortalMaterial(hexColor: string): THREE.ShaderMaterial {
  const c = new THREE.Color(hexColor);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: c },
      uCore: { value: new THREE.Color(0xe0f7ff) },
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
      uniform vec3 uColor;
      uniform vec3 uCore;
      varying vec2 vUv;

      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float ang = atan(vUv.y, vUv.x);

        float swirl1 = sin(ang * 4.0 + r * 9.0 - uTime * 3.1) * 0.5 + 0.5;
        float swirl2 = sin(ang * 7.0 - r * 14.0 + uTime * 2.2) * 0.5 + 0.5;
        float rings = sin(r * 22.0 - uTime * 4.5) * 0.5 + 0.5;

        float edgeFade = smoothstep(1.0, 0.72, r);
        float rimGlow = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.88, r);
        float core = exp(-r * r * 7.5);

        vec3 col = mix(uColor * (0.45 + 0.55 * swirl1), uCore, core * 0.88 + rimGlow * 0.45);
        col += uColor * swirl2 * 0.35 + uColor * rings * 0.18;

        float alpha = (core * 0.92 + swirl1 * 0.42 + rimGlow * 0.85) * edgeFade;
        gl_FragColor = vec4(col * 1.25, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

function rgbMix(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

/**
 * Generates a high-resolution (1024×1024) NASA-style hypsometric + bathymetric
 * SRGB texture with latitude-aware biomes, desert belts, polar ice caps, and
 * crisp baked directional hillshade matching our scene's relief lighting.
 */
function createAeAlbedoTexture(grid: AeTerrainGrid, maxAnisotropy: number): THREE.DataTexture {
  const size = 1024;
  const data = new Uint8Array(size * size * 4);
  const eps = (R_AE * 2) / grid.res;

  for (let py = 0; py < size; py++) {
    const z = ((py + 0.5) / size - 0.5) * 2 * R_AE;
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size - 0.5) * 2 * R_AE;
      const idx = (py * size + px) * 4;
      const r = Math.hypot(x, z);

      if (r > R_AE * 1.02) {
        data[idx] = 16;
        data[idx + 1] = 28;
        data[idx + 2] = 46;
        data[idx + 3] = 255;
        continue;
      }

      const elev = sampleAeGrid(grid, x, z);
      const [lat, lon] = aeXZToLatLon(x, z);

      // Finite-difference slope for crisp directional hillshade
      const eL = sampleAeGrid(grid, x - eps, z);
      const eR = sampleAeGrid(grid, x + eps, z);
      const eU = sampleAeGrid(grid, x, z - eps);
      const eD = sampleAeGrid(grid, x, z + eps);
      const scale = elev >= 0 ? AE_LAND_SCALE : AE_BATHY_SCALE * 2.2;
      const dx = (eR - eL) * scale;
      const dz = (eD - eU) * scale;
      const nx = -dx;
      const ny = eps * 2.0;
      const nz = -dz;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const shadeDot = (nx * -0.52 + ny * 0.72 + nz * 0.45) / nLen;
      const shade = clamp(0.68 + shadeDot * 0.58, 0.5, 1.24);

      const grain = fbm2D(x * 2.2 + 5.1, z * 2.2 - 3.4, 2) * 0.5 + 0.5;
      let col: [number, number, number];

      if (elev < 0) {
        // Bathymetric ocean ramp: deep trenches -> abyssal plains -> continental shelf turquoise
        if (elev < -6200) {
          col = rgbMix([5, 12, 34], [8, 22, 58], smoothstep(-10994, -6200, elev));
        } else if (elev < -3400) {
          col = rgbMix([8, 22, 58], [13, 44, 92], smoothstep(-6200, -3400, elev));
        } else if (elev < -1200) {
          col = rgbMix([13, 44, 92], [20, 74, 128], smoothstep(-3400, -1200, elev));
        } else if (elev < -260) {
          col = rgbMix([20, 74, 128], [32, 118, 162], smoothstep(-1200, -260, elev));
        } else {
          col = rgbMix([32, 118, 162], [68, 168, 198], smoothstep(-260, -10, elev));
        }
        // Subtle bathymetric ridge brighten
        const bathShade = clamp(0.84 + shadeDot * 0.28, 0.72, 1.14);
        col = [col[0] * bathShade, col[1] * bathShade, col[2] * bathShade];
      } else {
        // Land biome base by real latitude & geography
        const absLat = Math.abs(lat);
        const isAntarcticRim = lat < -64.5;
        const isGreenlandIce =
          lat > 61 && lat < 83.5 && lon > -62 && lon < -18 && elev > 420;
        const isSahara = lat > 14 && lat < 33 && lon > -17 && lon < 38;
        const isArabiaIran = lat > 14 && lat < 38 && lon >= 38 && lon < 66;
        const isGobiTakla = lat > 34 && lat < 46 && lon > 76 && lon < 112;
        const isOutback = lat < -18 && lat > -32 && lon > 116 && lon < 142;
        const isSwUs = lat > 26 && lat < 39 && lon > -118 && lon < -102;
        const isAtacama = lat < -15 && lat > -29 && lon > -72 && lon < -67;
        const aridMask = clamp(
          (isSahara ? 1.0 : 0) +
            (isArabiaIran ? 0.9 : 0) +
            (isGobiTakla ? 0.72 : 0) +
            (isOutback ? 0.85 : 0) +
            (isSwUs ? 0.55 : 0) +
            (isAtacama ? 0.7 : 0),
          0,
          1
        );

        if (isAntarcticRim || isGreenlandIce) {
          col = rgbMix([188, 210, 232], [238, 246, 253], smoothstep(300, 2600, elev));
        } else {
          // Lush equatorial -> temperate green -> boreal -> arctic tundra
          let bio: [number, number, number];
          if (absLat < 16) {
            bio = rgbMix([28, 86, 44], [44, 108, 52], grain);
          } else if (absLat < 38) {
            bio = rgbMix([58, 112, 54], [108, 128, 68], smoothstep(16, 38, absLat) * 0.6 + grain * 0.4);
          } else if (absLat < 58) {
            bio = rgbMix([54, 98, 56], [84, 108, 72], grain);
          } else {
            bio = rgbMix([102, 116, 94], [164, 178, 186], smoothstep(58, 76, absLat));
          }

          // Blend iconic desert belts
          const desertCol = rgbMix([188, 152, 104], [214, 178, 124], grain);
          bio = rgbMix(bio, desertCol, aridMask * 0.88);

          // Subtle sandy shoreline
          if (elev < 110) {
            bio = rgbMix([164, 156, 122], bio, smoothstep(10, 110, elev));
          }

          // Elevation hypsometry (upland tan -> alpine grey-brown -> snow peaks)
          if (elev > 1100) {
            bio = rgbMix(bio, [146, 126, 96], smoothstep(1100, 2500, elev));
          }
          if (elev > 2500) {
            bio = rgbMix(bio, [118, 114, 112], smoothstep(2500, 4200, elev));
          }
          if (elev > 3600) {
            bio = rgbMix(bio, [238, 245, 252], smoothstep(3600, 5400, elev));
          }
          col = bio;
        }

        // Apply crisp directional topographic hillshade
        col = [col[0] * shade, col[1] * shade, col[2] * shade];
      }

      data[idx] = clamp(Math.round(col[0]), 0, 255);
      data[idx + 1] = clamp(Math.round(col[1]), 0, 255);
      data[idx + 2] = clamp(Math.round(col[2]), 0, 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createAeDiscGeometry(grid: AeTerrainGrid, radialSegs = 112, thetaSegs = 256): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = (radialSegs + 1) * (thetaSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let ptr = 0;
  let uvPtr = 0;
  for (let ir = 0; ir <= radialSegs; ir++) {
    const r = (ir / radialSegs) * R_AE;
    for (let it = 0; it <= thetaSegs; it++) {
      const theta = (it / thetaSegs) * Math.PI * 2;
      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r;
      const elev = sampleAeGrid(grid, x, z);
      const y = elev >= 0 ? elev * AE_LAND_SCALE : elev * AE_BATHY_SCALE;

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      uvs[uvPtr++] = (x / R_AE) * 0.5 + 0.5;
      uvs[uvPtr++] = (z / R_AE) * 0.5 + 0.5;
    }
  }

  const stride = thetaSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let it = 0; it < thetaSegs; it++) {
      const a = ir * stride + it;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Winding facing +Y when viewed from above
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildLatRing(latDeg: number, y: number, color: number, opacity: number, segments = 180): THREE.LineLoop {
  const r = ((90 - latDeg) / 180) * R_AE;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineLoop(geo, mat);
}

/**
 * Exact spherical day/night solar terminator projected onto the flat North-Polar AE plane.
 * Uses true spherical law of cosines: sin(alt) = sin(lat)*sin(dec) + cos(lat)*cos(dec)*cos(lon - subLon).
 */
function createAeTerminatorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uDeclRad: { value: 0.409 },
      uSubsolarLonRad: { value: 0.0 },
      uRadius: { value: R_AE },
    },
    vertexShader: /* glsl */ `
      varying vec2 vXZ;
      void main() {
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDeclRad;
      uniform float uSubsolarLonRad;
      uniform float uRadius;
      varying vec2 vXZ;

      void main() {
        float r = length(vXZ);
        if (r > uRadius) discard;

        // Inverse North-Polar AE -> spherical (lat, lon)
        float lat = 1.5707963 - (r / uRadius) * 3.1415926;
        float lon = atan(vXZ.x, vXZ.y);
        float sinAlt = sin(lat) * sin(uDeclRad) + cos(lat) * cos(uDeclRad) * cos(lon - uSubsolarLonRad);

        // Smooth civil/nautical twilight & crisp night shadow
        float nightFactor = smoothstep(0.06, -0.18, sinAlt);
        float twilightBand = exp(-pow((sinAlt + 0.025) / 0.065, 2.0));

        vec3 nightCol = vec3(0.015, 0.032, 0.085);
        vec3 twilightCol = vec3(0.92, 0.42, 0.16);
        vec3 col = mix(twilightCol, nightCol, smoothstep(0.18, 0.72, nightFactor));
        float alpha = nightFactor * 0.56 + twilightBand * 0.18;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.62));
      }
    `,
  });
}

export function buildAeWorldGroup(maxAnisotropy: number): AeWorldBuilt {
  const group = new THREE.Group();
  group.name = 'north-ae-world-group';

  const grid = buildAeTerrainGrid(384);
  const albedoTex = createAeAlbedoTexture(grid, maxAnisotropy);
  const discGeo = createAeDiscGeometry(grid, 112, 256);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: albedoTex,
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.FrontSide,
  });
  const terrainMesh = new THREE.Mesh(discGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.name = 'ae-terrain-mesh';
  group.add(terrainMesh);

  // Outer machined rim bezel matching the titanium ring aesthetic
  const bezelGeo = new THREE.RingGeometry(R_AE - 0.02, R_AE + 0.85, 160);
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.32,
  });
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.rotation.x = -Math.PI / 2;
  bezelMesh.position.y = 0.06;
  group.add(bezelMesh);

  const bezelLip = new THREE.Mesh(
    new THREE.TorusGeometry(R_AE + 0.82, 0.11, 16, 160),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.24 })
  );
  bezelLip.rotation.x = Math.PI / 2;
  bezelLip.position.y = 0.05;
  group.add(bezelLip);

  // Translucent ocean surface
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b335c,
    roughness: 0.22,
    metalness: 0.1,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const oceanMesh = new THREE.Mesh(new THREE.CircleGeometry(R_AE - 0.01, 128), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.y = 0.035;
  group.add(oceanMesh);

  // Reference latitude/longitude graticule
  const gratGroup = new THREE.Group();
  gratGroup.add(buildLatRing(66.56, 0.08, 0x38bdf8, 0.32)); // Arctic Circle
  gratGroup.add(buildLatRing(23.44, 0.08, 0xfbbf24, 0.42)); // Tropic of Cancer
  gratGroup.add(buildLatRing(0.0, 0.09, 0xf59e0b, 0.62)); // Equator
  gratGroup.add(buildLatRing(-23.44, 0.08, 0xfbbf24, 0.42)); // Tropic of Capricorn
  gratGroup.add(buildLatRing(-66.56, 0.08, 0x38bdf8, 0.32)); // Antarctic Circle

  // 30° Meridians
  const merMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.18 });
  for (let lon = 0; lon < 360; lon += 30) {
    const rad = lon * DEG2RAD;
    const pts = [
      new THREE.Vector3(0, 0.075, 0),
      new THREE.Vector3(Math.sin(rad) * R_AE, 0.075, Math.cos(rad) * R_AE),
    ];
    gratGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), merMat));
  }
  group.add(gratGroup);

  // Exact spherical solar terminator overlay projected onto the flat AE plane
  const terminatorGeo = new THREE.CircleGeometry(R_AE, 144);
  terminatorGeo.rotateX(-Math.PI / 2);
  const terminatorMat = createAeTerminatorMaterial();
  const terminatorMesh = new THREE.Mesh(terminatorGeo, terminatorMat);
  terminatorMesh.position.y = 0.065;
  terminatorMesh.renderOrder = 6;
  terminatorMesh.name = 'ae-solar-terminator';
  group.add(terminatorMesh);

  // ---- Circling Sun & Moon Dome Rig ----
  const sunMoonGroup = new THREE.Group();
  sunMoonGroup.name = 'ae-sun-moon-rig';
  group.add(sunMoonGroup);

  // Sun orbit track ring (updated dynamically to declination radius)
  const unitCirclePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    unitCirclePts.push(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)));
  }
  const sunTrackMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45 });
  const sunTrack = new THREE.Line(new THREE.BufferGeometry().setFromPoints(unitCirclePts), sunTrackMat);
  sunTrack.position.y = 4.2;
  sunMoonGroup.add(sunTrack);

  const moonTrackMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.32 });
  const moonTrack = new THREE.Line(new THREE.BufferGeometry().setFromPoints(unitCirclePts), moonTrackMat);
  moonTrack.position.y = 4.8;
  sunMoonGroup.add(moonTrack);

  // Sun assembly
  const sunPivot = new THREE.Group();
  const sunTex = createSunTexture(maxAnisotropy);
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 32, 24),
    new THREE.MeshBasicMaterial({ map: sunTex })
  );
  sunPivot.add(sunMesh);

  const coronaTex = createCoronaGlowTexture();
  const coronaSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: coronaTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.92,
    })
  );
  coronaSprite.scale.set(2.4, 2.4, 1);
  sunPivot.add(coronaSprite);

  // Subtle downward solar spotlight cone onto the AE surface
  const sunBeamGeo = new THREE.ConeGeometry(2.8, 4.15, 36, 1, true);
  sunBeamGeo.translate(0, -2.075, 0);
  const sunBeam = new THREE.Mesh(
    sunBeamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffe49e,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  sunPivot.add(sunBeam);

  // Local warm point light beneath the Sun so nearby mountains glow realistically
  const sunLight = new THREE.PointLight(0xffebc2, 4.2, 22, 1.15);
  sunLight.position.set(0, -0.4, 0);
  sunPivot.add(sunLight);

  sunMoonGroup.add(sunPivot);

  // Moon assembly
  const moonPivot = new THREE.Group();
  const moonMaps = createMoonTextures(maxAnisotropy);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 28, 22),
    new THREE.MeshStandardMaterial({
      map: moonMaps.map,
      bumpMap: moonMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.88,
      metalness: 0.02,
      emissive: 0x4b5563,
      emissiveIntensity: 0.28,
    })
  );
  moonPivot.add(moonMesh);

  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: coronaTex,
      color: 0xdbeafe,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.42,
    })
  );
  moonGlow.scale.set(1.25, 1.25, 1);
  moonPivot.add(moonGlow);
  sunMoonGroup.add(moonPivot);

  // ---- 4 Glowing Return Portals ----
  const clickableMeshes: THREE.Object3D[] = [];
  const portalMaterials: THREE.ShaderMaterial[] = [];
  const portalRings: THREE.Mesh[] = [];

  for (const p of AE_RETURN_PORTALS) {
    const [px, pz] = aeLatLonToXZ(p.lat, p.lon);
    const elev = sampleAeGrid(grid, px, pz);
    const baseY = Math.max(0.08, elev >= 0 ? elev * AE_LAND_SCALE : 0.06);

    const pGroup = new THREE.Group();
    pGroup.position.set(px, baseY + 0.04, pz);
    pGroup.userData.aePortalId = p.id;

    const pMat = createFlipPortalMaterial(p.color);
    portalMaterials.push(pMat);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.68, 40), pMat);
    disc.rotation.x = -Math.PI / 2;
    disc.userData.aePortalId = p.id;
    pGroup.add(disc);
    clickableMeshes.push(disc);

    // Outer metallic halo ring
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.055, 12, 48),
      new THREE.MeshStandardMaterial({
        color: p.color,
        emissive: p.color,
        emissiveIntensity: 1.3,
        metalness: 0.72,
        roughness: 0.2,
      })
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.08;
    outerRing.userData.aePortalId = p.id;
    pGroup.add(outerRing);
    portalRings.push(outerRing);
    clickableMeshes.push(outerRing);

    // Vertical luminous portal gate ring for clear driving visibility
    const archRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.04, 10, 40),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: p.color,
        emissiveIntensity: 1.15,
        metalness: 0.65,
        roughness: 0.25,
      })
    );
    archRing.position.y = 0.66;
    archRing.userData.aePortalId = p.id;
    pGroup.add(archRing);
    portalRings.push(archRing);
    clickableMeshes.push(archRing);

    // Subtle vertical sky beacon
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.42, 3.6, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: p.color,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 1.85;
    pGroup.add(beam);

    group.add(pGroup);
  }

  // Soft outer rim vertical drop skirt so the flip transition reads as a thick solid physical disk
  const skirtGeo = new THREE.CylinderGeometry(R_AE + 0.85, R_AE + 0.85, 0.28, 128, 1, true);
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.72,
    roughness: 0.36,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = -0.14;
  group.add(skirtMesh);

  function sampleHeight(x: number, z: number) {
    const elevM = sampleAeGrid(grid, x, z);
    const [lat, lon] = aeXZToLatLon(x, z);
    const isOcean = elevM < 0;
    const worldY = isOcean ? 0.045 : elevM * AE_LAND_SCALE;
    return { worldY, elevM, isOcean, lat, lon };
  }

  function update(
    timeSec: number,
    _dt: number,
    dayOfYear: number,
    utcHour: number,
    showTerminator: boolean,
    showSunMoon: boolean
  ): SolarOrbitalState {
    const orb = computeOrbitalState(dayOfYear, utcHour);

    // Update exact spherical terminator uniforms
    terminatorMesh.visible = showTerminator;
    terminatorMat.uniforms.uDeclRad.value = orb.declinationDeg * DEG2RAD;
    terminatorMat.uniforms.uSubsolarLonRad.value = orb.subsolarLonDeg * DEG2RAD;

    // Update circling Sun & Moon dome rig
    sunMoonGroup.visible = showSunMoon;
    if (showSunMoon) {
      const rSun = ((90 - orb.declinationDeg) / 180) * R_AE;
      const sunAngle = orb.subsolarLonDeg * DEG2RAD;
      sunTrack.scale.set(rSun, 1, rSun);
      sunPivot.position.set(Math.sin(sunAngle) * rSun, 4.2, Math.cos(sunAngle) * rSun);
      sunMesh.rotation.y = timeSec * 0.22;
      const pulse = 1.0 + Math.sin(timeSec * 2.4) * 0.04;
      coronaSprite.scale.set(2.35 * pulse, 2.35 * pulse, 1);

      const rMoon = ((90 - orb.moonSubLatDeg) / 180) * R_AE;
      const moonAngle = sunAngle - orb.moonPhaseRad;
      moonTrack.scale.set(rMoon, 1, rMoon);
      moonPivot.position.set(Math.sin(moonAngle) * rMoon, 4.8, Math.cos(moonAngle) * rMoon);
      moonMesh.rotation.y = -moonAngle;
    }

    // Animate return portals
    for (let i = 0; i < portalMaterials.length; i++) {
      portalMaterials[i].uniforms.uTime.value = timeSec + i * 1.1;
    }
    for (let i = 0; i < portalRings.length; i++) {
      const ring = portalRings[i];
      if (i % 2 === 0) {
        ring.rotation.z = timeSec * 0.55;
      } else {
        ring.rotation.y = timeSec * 0.85;
      }
    }

    return orb;
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineLoop) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.dispose();
        }
      }
    });
    albedoTex.dispose();
    sunTex.dispose();
    coronaTex.dispose();
    moonMaps.map.dispose();
    moonMaps.bumpMap.dispose();
  }

  return {
    group,
    grid,
    clickableMeshes,
    sampleHeight,
    update,
    dispose,
  };
}
