/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  BOOST_GATES,
  ISLAND_RELICS,
  UNION_GLACIER_X,
  UNION_GLACIER_Z,
  type IslandRelicDef,
} from '../data/relicMissionData';
import { sampleOuterWorldTerrain } from './landsBeyondScene';

export interface RelicVisualEntry {
  def: IslandRelicDef;
  group: THREE.Group;
  artifact: THREE.Group;
  beam: THREE.Mesh;
  halo: THREE.Mesh;
  baseY: number;
  collected: boolean;
}

export interface BoostGateVisualEntry {
  id: string;
  label: string;
  x: number;
  z: number;
  ring: THREE.Mesh;
  cooldown: number;
}

interface BurstEffect {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

export interface BuiltRelicMission {
  group: THREE.Group;
  relics: RelicVisualEntry[];
  gates: BoostGateVisualEntry[];
  homeBeaconGroup: THREE.Group;
  updateHomeHeight: (y: number) => void;
  setRelicCollected: (id: string, collected: boolean) => void;
  setHomeBeaconActive: (active: boolean) => void;
  spawnBurst: (x: number, y: number, z: number, colorHex: string, scale?: number) => void;
  resetAll: () => void;
  update: (timeSec: number, dt: number) => void;
  dispose: () => void;
}

function createBeamMaterial(colorHex: string, opacity = 0.22): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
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
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float fadeTop = smoothstep(1.0, 0.05, vUv.y);
        float fadeBottom = smoothstep(0.0, 0.06, vUv.y);
        float pulse = 0.78 + 0.22 * sin(vUv.y * 14.0 - uTime * 3.2);
        float alpha = fadeTop * fadeBottom * pulse * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function buildArtifactMesh(shape: IslandRelicDef['shape'], colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.9,
    roughness: 0.16,
    metalness: 0.72,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.9,
  });

  if (shape === 'octa' || shape === 'star') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mainMat);
    g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 10, 28), rimMat);
    ring.rotation.x = Math.PI * 0.35;
    g.add(ring);
    if (shape === 'star') {
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.025, 10, 28), rimMat);
      ring2.rotation.y = Math.PI * 0.5;
      g.add(ring2);
    }
  } else if (shape === 'prism' || shape === 'spire') {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 6), mainMat);
    spire.position.y = 0.08;
    const base = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.32, 6), mainMat);
    base.rotation.x = Math.PI;
    base.position.y = -0.34;
    g.add(spire, base);
  } else if (shape === 'gyro') {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), mainMat);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 10, 32), rimMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.026, 10, 28), mainMat);
    r2.rotation.x = Math.PI * 0.5;
    g.add(orb, r1, r2);
  } else if (shape === 'crown') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 10, 20), mainMat);
    band.rotation.x = Math.PI * 0.5;
    g.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pt = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), rimMat);
      pt.position.set(Math.cos(a) * 0.26, 0.14, Math.sin(a) * 0.26);
      g.add(pt);
    }
  } else if (shape === 'seed') {
    const seed = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), mainMat);
    seed.scale.set(0.85, 1.45, 0.85);
    const leafRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.028, 8, 24), rimMat);
    leafRing.rotation.x = Math.PI * 0.42;
    g.add(seed, leafRing);
  } else {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 16), mainMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 10, 28), rimMat);
    halo.rotation.x = Math.PI * 0.5;
    g.add(orb, halo);
  }

  return g;
}

/**
 * Lightweight Web Audio harmonic chime synthesizer for pickups, boosts, delivery, and completion.
 */
class QuestAudioSynth {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public playTone(notes: number[], durationSec = 0.18, volume = 0.09, type: OscillatorType = 'triangle'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.075);
      gain.gain.exponentialRampToValueAtTime(volume, now + idx * 0.075 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + durationSec + 0.04);
    });
  }

  public playPickup(): void {
    this.playTone([523.25, 659.25, 783.99], 0.22, 0.085, 'triangle');
  }

  public playBoost(): void {
    this.playTone([220, 330, 440], 0.16, 0.055, 'sine');
  }

  public playDeliver(): void {
    this.playTone([440, 554.37, 659.25, 880], 0.28, 0.095, 'triangle');
  }

  public playVictory(): void {
    this.playTone([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.42, 0.11, 'triangle');
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

export const questAudio = new QuestAudioSynth();

export function buildRelicMissionGroup(): BuiltRelicMission {
  const group = new THREE.Group();
  group.name = 'relic-mission-world';

  const beamMats: THREE.ShaderMaterial[] = [];
  const relics: RelicVisualEntry[] = [];
  const gates: BoostGateVisualEntry[] = [];
  const bursts: BurstEffect[] = [];

  const haloGeo = new THREE.RingGeometry(0.46, 0.62, 32);
  haloGeo.rotateX(-Math.PI / 2);
  const beamGeo = new THREE.CylinderGeometry(0.08, 0.42, 9.5, 16, 1, true);
  beamGeo.translate(0, 4.75, 0);

  for (const def of ISLAND_RELICS) {
    const t = sampleOuterWorldTerrain(def.x, def.z);
    const groundY = Math.max(0.08, t.height);
    const rGroup = new THREE.Group();
    rGroup.name = `relic-${def.id}`;
    rGroup.position.set(def.x, groundY, def.z);

    const artifact = buildArtifactMesh(def.shape, def.color);
    artifact.position.y = 0.56;
    rGroup.add(artifact);

    const haloMat = new THREE.MeshBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.y = 0.04;
    rGroup.add(halo);

    const beamMat = createBeamMaterial(def.color, 0.24);
    beamMats.push(beamMat);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 0.02;
    rGroup.add(beam);

    group.add(rGroup);
    relics.push({
      def,
      group: rGroup,
      artifact,
      beam,
      halo,
      baseY: groundY,
      collected: false,
    });
  }

  // Turbo sea-current boost gates along crossing passages
  const gateGeo = new THREE.TorusGeometry(0.85, 0.055, 12, 36);
  for (const gDef of BOOST_GATES) {
    const mat = new THREE.MeshBasicMaterial({
      color: gDef.color,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(gateGeo, mat);
    ring.position.set(gDef.x, 0.42, gDef.z);
    // Face radially along the route outward from Antarctica
    ring.rotation.y = Math.atan2(gDef.x, gDef.z);
    group.add(ring);
    gates.push({
      id: gDef.id,
      label: gDef.label,
      x: gDef.x,
      z: gDef.z,
      ring,
      cooldown: 0,
    });
  }

  // Union Glacier home base drop-off beacon
  const homeBeaconGroup = new THREE.Group();
  homeBeaconGroup.name = 'union-glacier-home-beacon';
  homeBeaconGroup.position.set(UNION_GLACIER_X, 0.2, UNION_GLACIER_Z);

  const homeBeamMat = createBeamMaterial('#34d399', 0.3);
  beamMats.push(homeBeamMat);
  const homeBeamGeo = new THREE.CylinderGeometry(0.14, 0.62, 11.5, 20, 1, true);
  homeBeamGeo.translate(0, 5.75, 0);
  const homeBeam = new THREE.Mesh(homeBeamGeo, homeBeamMat);
  homeBeaconGroup.add(homeBeam);

  const homeRingGeo = new THREE.RingGeometry(0.6, 0.78, 36);
  homeRingGeo.rotateX(-Math.PI / 2);
  const homeRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const homeRing = new THREE.Mesh(homeRingGeo, homeRingMat);
  homeRing.position.y = 0.04;
  homeBeaconGroup.add(homeRing);

  const homeInnerGeo = new THREE.RingGeometry(0.28, 0.38, 32);
  homeInnerGeo.rotateX(-Math.PI / 2);
  const homeInner = new THREE.Mesh(homeInnerGeo, homeRingMat);
  homeInner.position.y = 0.06;
  homeBeaconGroup.add(homeInner);

  homeBeaconGroup.visible = false;
  group.add(homeBeaconGroup);

  const burstGeo = new THREE.TorusGeometry(0.32, 0.04, 8, 28);
  burstGeo.rotateX(Math.PI / 2);

  const spawnBurst = (x: number, y: number, z: number, colorHex: string, scale = 1.0) => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(burstGeo, mat);
    mesh.position.set(x, y + 0.12, z);
    mesh.scale.setScalar(scale);
    group.add(mesh);
    bursts.push({ mesh, mat, age: 0, maxAge: 0.85 });
  };

  return {
    group,
    relics,
    gates,
    homeBeaconGroup,
    updateHomeHeight: (y: number) => {
      homeBeaconGroup.position.y = y;
    },
    setRelicCollected: (id: string, collected: boolean) => {
      const entry = relics.find((r) => r.def.id === id);
      if (!entry) return;
      entry.collected = collected;
      entry.group.visible = !collected;
    },
    setHomeBeaconActive: (active: boolean) => {
      homeBeaconGroup.visible = active;
    },
    spawnBurst,
    resetAll: () => {
      for (const r of relics) {
        r.collected = false;
        r.group.visible = true;
      }
      for (const g of gates) g.cooldown = 0;
      homeBeaconGroup.visible = false;
    },
    update: (timeSec: number, dt: number) => {
      for (let i = 0; i < beamMats.length; i++) {
        beamMats[i].uniforms.uTime.value = timeSec;
      }
      for (let i = 0; i < relics.length; i++) {
        const r = relics[i];
        if (r.collected) continue;
        r.artifact.rotation.y = timeSec * 1.45 + i * 0.8;
        r.artifact.position.y = 0.56 + Math.sin(timeSec * 2.4 + i * 1.1) * 0.12;
        const s = 0.92 + Math.sin(timeSec * 3.1 + i) * 0.14;
        r.halo.scale.setScalar(s);
      }
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (g.cooldown > 0) g.cooldown = Math.max(0, g.cooldown - dt);
        const pulse = 0.94 + Math.sin(timeSec * 3.4 + i * 1.3) * 0.08;
        g.ring.scale.setScalar(pulse);
        g.ring.position.y = 0.42 + Math.sin(timeSec * 1.8 + i) * 0.08;
      }
      if (homeBeaconGroup.visible) {
        const pulse = 0.92 + Math.sin(timeSec * 3.8) * 0.16;
        homeRing.scale.setScalar(pulse);
        homeInner.scale.setScalar(1.0 + Math.sin(timeSec * 5.2 + 1.2) * 0.22);
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const t = b.age / b.maxAge;
        if (t >= 1) {
          group.remove(b.mesh);
          b.mat.dispose();
          bursts.splice(i, 1);
          continue;
        }
        b.mesh.scale.setScalar(1 + t * 5.2);
        b.mesh.position.y += dt * 0.9;
        b.mat.opacity = 1 - t;
      }
    },
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      for (const bm of beamMats) bm.dispose();
      for (const b of bursts) b.mat.dispose();
      haloGeo.dispose();
      beamGeo.dispose();
      gateGeo.dispose();
      homeBeamGeo.dispose();
      homeRingGeo.dispose();
      homeInnerGeo.dispose();
      burstGeo.dispose();
    },
  };
}
