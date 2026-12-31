/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  COIN_SPAWNS,
  ENEMY_SPAWNS,
  GEM_SPAWNS,
  SHARD_SPAWNS,
  STORY_CHAPTERS,
  TOTAL_RAINBOW_SHARDS,
  createDefaultSave,
  getLaserDamage,
  getMagnetRadius,
  getMaxHearts,
  getMaxMissileLocks,
  loadAdventureSave,
  persistAdventureSave,
  type AdventureSaveData,
  type AdventureSide,
  type EnemyKind,
  type UpgradeKey,
} from '../data/adventureData';
import { UNION_GLACIER_X, UNION_GLACIER_Z } from '../data/relicMissionData';
import type { AdventureHudState, ProjectedEnemyReticle } from '../types';
import { adventureAudio } from './adventureAudio';

const SPECTRUM_HEX = [0xfb7185, 0xfbbf24, 0x34d399, 0x38bdf8, 0x818cf8, 0xc084fc];

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _tmpProj = new THREE.Vector3();

interface CoinEntry {
  id: string;
  side: AdventureSide;
  x: number;
  z: number;
  altOffset: number;
  value: number;
  mesh: THREE.Mesh;
  collected: boolean;
}

interface GemEntry {
  id: string;
  side: AdventureSide;
  x: number;
  z: number;
  altOffset: number;
  value: number;
  mesh: THREE.Mesh;
  collected: boolean;
}

interface ShardEntry {
  id: string;
  name: string;
  side: AdventureSide;
  x: number;
  z: number;
  altOffset: number;
  color: string;
  isRelic?: 'sun' | 'moon';
  unlockedByBossId?: string;
  group: THREE.Group;
  core: THREE.Group;
  beam: THREE.Mesh;
  collected: boolean;
  unlocked: boolean;
}

interface EnemyRuntime {
  id: string;
  name: string;
  side: AdventureSide;
  kind: EnemyKind;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  altOffset: number;
  patrolRadius: number;
  patrolSpeed: number;
  phase: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  attackCooldown: number;
  rewardCoins: number;
  rewardGems: number;
  isBoss: boolean;
  dropShardId?: string;
  alive: boolean;
  respawnTimer: number;
  group: THREE.Group;
  flashMeshes: THREE.MeshStandardMaterial[];
  segments?: THREE.Object3D[];
  rings?: THREE.Object3D[];
}

interface ProjectileRuntime {
  active: boolean;
  kind: 'laser' | 'rainbow-missile' | 'enemy-orb';
  side: AdventureSide;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetEnemyId: string | null;
  damage: number;
  age: number;
  maxAge: number;
  mesh: THREE.Object3D;
  spinPart?: THREE.Object3D;
  trailDots: THREE.Mesh[];
  trailIdx: number;
}

interface BurstRuntime {
  active: boolean;
  age: number;
  maxAge: number;
  baseScale: number;
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  sparks: THREE.Mesh[];
  sparkDirs: THREE.Vector3[];
  sparkMat: THREE.MeshBasicMaterial;
}

interface DynamicLoot {
  active: boolean;
  kind: 'coin' | 'gem' | 'heart';
  side: AdventureSide;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  value: number;
  mesh: THREE.Mesh;
}

export interface AdventureStepInput {
  dt: number;
  timeSec: number;
  activeSide: AdventureSide;
  vehiclePos: THREE.Vector3;
  vehicleYaw: number;
  vehicleHeadingDeg: number;
  isAircraft: boolean;
  sampleSurfaceY: (side: AdventureSide, x: number, z: number) => number;
  camera: THREE.PerspectiveCamera;
  viewW: number;
  viewH: number;
}

export interface AdventureStepOutput {
  hud: AdventureHudState;
  reticles: ProjectedEnemyReticle[];
  playerHit: boolean;
  respawnAtBase: boolean;
}

function buildEnemyMesh(kind: EnemyKind): {
  group: THREE.Group;
  flashMeshes: THREE.MeshStandardMaterial[];
  segments?: THREE.Object3D[];
  rings?: THREE.Object3D[];
} {
  const g = new THREE.Group();
  const flashMeshes: THREE.MeshStandardMaterial[] = [];
  const track = (m: THREE.MeshStandardMaterial) => {
    flashMeshes.push(m);
    return m;
  };

  if (kind === 'beetle') {
    const shell = track(
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.55,
      })
    );
    const belly = track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.5,
      })
    );
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), shell);
    body.scale.set(1.0, 0.65, 1.35);
    body.position.y = 0.08;
    g.add(body);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), track(
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x38bdf8, emissiveIntensity: 0.7 })
    ));
    horn.rotation.x = Math.PI * 0.42;
    horn.position.set(0, 0.1, 0.22);
    g.add(horn);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eyeL.position.set(-0.075, 0.11, 0.145);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.075;
    g.add(eyeL, eyeR);

    for (const s of [-1, 1]) {
      for (const lz of [-0.08, 0.02, 0.11]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.03), belly);
        leg.position.set(s * 0.17, 0.03, lz);
        leg.rotation.z = s * -0.45;
        g.add(leg);
      }
    }
    return { group: g, flashMeshes };
  }

  if (kind === 'rover') {
    const hull = track(
      new THREE.MeshStandardMaterial({
        color: 0x7c3aed,
        emissive: 0x5b21b6,
        emissiveIntensity: 0.5,
        roughness: 0.28,
        metalness: 0.62,
      })
    );
    const trim = track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.6 }));
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), hull);
    body.position.y = 0.16;
    g.add(body);
    const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 20), trim);
    bumper.rotation.x = Math.PI / 2;
    bumper.position.y = 0.14;
    g.add(bumper);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.06), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    visor.position.set(0, 0.2, 0.17);
    g.add(visor);
    return { group: g, flashMeshes };
  }

  if (kind === 'drone') {
    const bodyMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xc2410c,
        emissiveIntensity: 0.5,
        roughness: 0.26,
        metalness: 0.68,
      })
    );
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), bodyMat);
    g.add(body);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    eye.position.set(0, 0.02, 0.14);
    g.add(eye);
    const rings: THREE.Object3D[] = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.06), bodyMat);
      arm.position.set(s * 0.24, 0.05, 0);
      g.add(arm);
      const rotor = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.018, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      rotor.rotation.x = Math.PI / 2;
      rotor.position.set(s * 0.34, 0.09, 0);
      g.add(rotor);
      rings.push(rotor);
    }
    return { group: g, flashMeshes, rings };
  }

  if (kind === 'sprite') {
    const coreMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 0.78,
        roughness: 0.18,
        metalness: 0.45,
      })
    );
    const wingMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), coreMat);
    g.add(core);
    const wings: THREE.Object3D[] = [];
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 3), wingMat);
      wing.rotation.z = s * -Math.PI * 0.42;
      wing.position.set(s * 0.28, 0.06, 0);
      g.add(wing);
      wings.push(wing);
    }
    return { group: g, flashMeshes, rings: wings };
  }

  if (kind === 'boss-serpent') {
    const scaleMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x6d28d9,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.68,
        roughness: 0.22,
        metalness: 0.65,
      })
    );
    const crestMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xec4899,
        emissiveIntensity: 0.85,
      })
    );
    const segments: THREE.Object3D[] = [];
    const head = new THREE.Group();
    const headMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), scaleMat);
    headMesh.scale.set(0.95, 0.82, 1.35);
    head.add(headMesh);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      eye.position.set(s * 0.22, 0.14, 0.34);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 6), crestMat);
      horn.rotation.x = -Math.PI * 0.25;
      horn.position.set(s * 0.22, 0.36, -0.05);
      head.add(eye, horn);
    }
    g.add(head);
    segments.push(head);
    for (let i = 1; i <= 5; i++) {
      const segR = 0.34 - i * 0.036;
      const seg = new THREE.Mesh(new THREE.SphereGeometry(segR, 12, 10), i % 2 === 0 ? scaleMat : crestMat);
      seg.position.set(0, 0, -i * 0.56);
      g.add(seg);
      segments.push(seg);
    }
    return { group: g, flashMeshes, segments };
  }

  // boss-automaton (Cloud-Crown Automaton above Himalayas!)
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.58,
      roughness: 0.18,
      metalness: 0.82,
    })
  );
  const coreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    })
  );
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), coreMat);
  g.add(core);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.085, 10, 32), bodyMat);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.06, 10, 32), track(
    new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.75 })
  ));
  ringB.rotation.x = Math.PI * 0.35;
  g.add(ringA, ringB);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.34, 0.32, 6, 1, true), bodyMat);
  crown.position.y = 0.72;
  g.add(crown);
  return { group: g, flashMeshes, rings: [ringA, ringB, core] };
}

function buildCrownMonument(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'restored-rainbow-crown';
  for (let i = 0; i < SPECTRUM_HEX.length; i++) {
    const r = 1.6 + i * 0.22;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.085, 10, 48, Math.PI),
      new THREE.MeshBasicMaterial({
        color: SPECTRUM_HEX[i],
        transparent: true,
        opacity: 0.88,
      })
    );
    arch.position.y = 0.4;
    g.add(arch);
  }
  const crownStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.38, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      metalness: 0.85,
      roughness: 0.12,
    })
  );
  crownStar.position.y = 3.25;
  g.add(crownStar);
  g.visible = false;
  return g;
}

export class AdventureSceneController {
  public readonly southGroup = new THREE.Group();
  public readonly northGroup = new THREE.Group();
  private readonly fxGroup = new THREE.Group();

  private save: AdventureSaveData;
  private active = false;
  private hearts = 4;
  private invulnTimer = 0;
  private laserHeat = 0;
  private laserCooldown = 0;
  private missileCooldown = 0;
  private toastText: string | null = null;
  private toastTs = 0;
  private lastSaveTs = 0;
  private prevLockedIds = new Set<string>();
  private currentLockedIds: string[] = [];

  private readonly coins: CoinEntry[] = [];
  private readonly gems: GemEntry[] = [];
  private readonly shards: ShardEntry[] = [];
  private readonly enemies: EnemyRuntime[] = [];
  private readonly projectiles: ProjectileRuntime[] = [];
  private readonly bursts: BurstRuntime[] = [];
  private readonly dynamicLoot: DynamicLoot[] = [];
  private readonly crownMonument: THREE.Group;
  private readonly shieldRippleMesh: THREE.Mesh;
  private readonly shieldRippleMat: THREE.MeshBasicMaterial;
  private shieldRippleTimer = 0;

  private readonly coinGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.028, 12);
  private readonly coinMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    metalness: 0.88,
    roughness: 0.18,
  });
  private readonly gemGeo = new THREE.OctahedronGeometry(0.15, 0);
  private readonly heartGeo = new THREE.OctahedronGeometry(0.13, 1);
  private readonly heartMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xe11d48,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });

  private readonly reticles: ProjectedEnemyReticle[] = [];

  constructor() {
    this.southGroup.name = 'adventure-south-layer';
    this.northGroup.name = 'adventure-north-layer';
    this.fxGroup.name = 'adventure-fx-layer';

    this.save = loadAdventureSave();
    adventureAudio.setMuted(this.save.muted);
    this.hearts = getMaxHearts(this.save.upgrades.shield);

    this.coinGeo.rotateX(Math.PI / 2);

    this.populateCollectibles();
    this.populateEnemies();
    this.populatePools();

    this.crownMonument = buildCrownMonument();
    this.crownMonument.position.set(UNION_GLACIER_X, 0.2, UNION_GLACIER_Z);
    this.crownMonument.visible = this.save.adventureCompleted;
    this.southGroup.add(this.crownMonument);

    this.shieldRippleMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      wireframe: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldRippleMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.18, 1),
      this.shieldRippleMat
    );
    this.shieldRippleMesh.visible = false;
    this.fxGroup.add(this.shieldRippleMesh);

    this.setVisible(false);
  }

  public getFxGroup(): THREE.Group {
    return this.fxGroup;
  }

  public isActive(): boolean {
    return this.active;
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.setVisible(active);
    if (active) {
      this.syncFromSave();
      this.pushToast('Crown of the Two Skies ready — Space: Laser · E: Rainbow Missiles');
    }
  }

  private setVisible(v: boolean): void {
    this.southGroup.visible = v;
    this.northGroup.visible = v;
    this.fxGroup.visible = v;
  }

  private populateCollectibles(): void {
    const collectedCoins = new Set(this.save.collectedCoinIds);
    for (const c of COIN_SPAWNS) {
      const m = new THREE.Mesh(this.coinGeo, this.coinMat);
      m.position.set(c.x, c.altOffset, c.z);
      const isGot = collectedCoins.has(c.id);
      m.visible = !isGot;
      (c.side === 'south' ? this.southGroup : this.northGroup).add(m);
      this.coins.push({ ...c, mesh: m, collected: isGot });
    }

    const collectedGems = new Set(this.save.collectedGemIds);
    for (const gm of GEM_SPAWNS) {
      const mat = new THREE.MeshStandardMaterial({
        color: gm.color,
        emissive: gm.color,
        emissiveIntensity: 0.72,
        metalness: 0.68,
        roughness: 0.14,
      });
      const m = new THREE.Mesh(this.gemGeo, mat);
      m.position.set(gm.x, gm.altOffset, gm.z);
      const isGot = collectedGems.has(gm.id);
      m.visible = !isGot;
      (gm.side === 'south' ? this.southGroup : this.northGroup).add(m);
      this.gems.push({ ...gm, mesh: m, collected: isGot });
    }

    const collectedShards = new Set(this.save.collectedShardIds);
    const defeatedBosses = new Set(this.save.defeatedBossIds);
    for (const sh of SHARD_SPAWNS) {
      const g = new THREE.Group();
      const core = new THREE.Group();
      const shMat = new THREE.MeshStandardMaterial({
        color: sh.color,
        emissive: sh.color,
        emissiveIntensity: 1.0,
        metalness: 0.78,
        roughness: 0.14,
      });
      if (sh.isRelic === 'sun') {
        core.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), shMat));
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 28), shMat);
        core.add(r1);
      } else if (sh.isRelic === 'moon') {
        core.add(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 10, 24, Math.PI * 1.45), shMat));
      } else {
        core.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), shMat));
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.036, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        halo.rotation.x = Math.PI * 0.38;
        core.add(halo);
      }
      g.add(core);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.24, 3.8, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: sh.color,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      beam.position.y = 1.9;
      g.add(beam);

      const isCollected =
        sh.isRelic === 'sun'
          ? this.save.sunRelicFound
          : sh.isRelic === 'moon'
            ? this.save.moonRelicFound
            : collectedShards.has(sh.id);
      const isUnlocked = !sh.unlockedByBossId || defeatedBosses.has(sh.unlockedByBossId);
      g.visible = !isCollected && isUnlocked;
      g.position.set(sh.x, sh.altOffset, sh.z);

      (sh.side === 'south' ? this.southGroup : this.northGroup).add(g);
      this.shards.push({
        ...sh,
        group: g,
        core,
        beam,
        collected: isCollected,
        unlocked: isUnlocked,
      });
    }
  }

  private populateEnemies(): void {
    const defeatedBosses = new Set(this.save.defeatedBossIds);
    ENEMY_SPAWNS.forEach((sp, i) => {
      const built = buildEnemyMesh(sp.kind);
      const alive = !(sp.isBoss && defeatedBosses.has(sp.id));
      built.group.visible = alive;
      built.group.position.set(sp.x, sp.altOffset, sp.z);
      (sp.side === 'south' ? this.southGroup : this.northGroup).add(built.group);
      this.enemies.push({
        id: sp.id,
        name: sp.name,
        side: sp.side,
        kind: sp.kind,
        homeX: sp.x,
        homeZ: sp.z,
        x: sp.x,
        y: sp.altOffset,
        z: sp.z,
        altOffset: sp.altOffset,
        patrolRadius: sp.patrolRadius,
        patrolSpeed: sp.patrolSpeed,
        phase: i * 1.13,
        hp: sp.hp,
        maxHp: sp.hp,
        hitFlash: 0,
        attackCooldown: 1.8 + (i % 3) * 0.6,
        rewardCoins: sp.rewardCoins,
        rewardGems: sp.rewardGems,
        isBoss: Boolean(sp.isBoss),
        dropShardId: sp.dropShardId,
        alive,
        respawnTimer: 0,
        group: built.group,
        flashMeshes: built.flashMeshes,
        segments: built.segments,
        rings: built.rings,
      });
    });
  }

  private buildFantasyCrystalDart(): { group: THREE.Group; spinPart: THREE.Object3D } {
    const g = new THREE.Group();
    const spinPart = new THREE.Group();

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xe11d48,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.45,
      flatShading: true,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), coreMat);
    core.scale.set(0.62, 0.62, 2.3);
    g.add(core);

    const finMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.068, 3), finMat);
      fin.rotation.x = -Math.PI / 2;
      const a = (i / 3) * Math.PI * 2;
      fin.position.set(Math.cos(a) * 0.026, Math.sin(a) * 0.026, -0.024);
      fin.rotation.z = a;
      spinPart.add(fin);
    }
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.0045, 5, 4),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85 })
    );
    halo.position.z = -0.008;
    spinPart.add(halo);
    g.add(spinPart);

    return { group: g, spinPart };
  }

  private populatePools(): void {
    // Sleek laser needle scaled accurately to the nimble Twin Otter / Snowcat
    const laserGeo = new THREE.CylinderGeometry(0.008, 0.015, 0.22, 6);
    laserGeo.rotateX(Math.PI / 2);
    const missileGeo = new THREE.ConeGeometry(0.036, 0.16, 6);
    missileGeo.rotateX(Math.PI / 2);
    const trailGeo = new THREE.OctahedronGeometry(0.024, 0);
    const dartTrailGeo = new THREE.OctahedronGeometry(0.016, 0);

    for (let i = 0; i < 48; i++) {
      const isMissileSlot = i >= 24 && i < 36;
      const isEnemyOrb = i >= 36;
      const kind: ProjectileRuntime['kind'] = isEnemyOrb
        ? 'enemy-orb'
        : isMissileSlot
          ? 'rainbow-missile'
          : 'laser';

      let mesh: THREE.Object3D;
      let spinPart: THREE.Object3D | undefined;
      const trailDots: THREE.Mesh[] = [];

      if (isEnemyOrb) {
        const dart = this.buildFantasyCrystalDart();
        mesh = dart.group;
        spinPart = dart.spinPart;
        for (let t = 0; t < 4; t++) {
          const dm = new THREE.Mesh(
            dartTrailGeo,
            new THREE.MeshBasicMaterial({
              color: t % 2 === 0 ? 0xf472b6 : 0xfde047,
              transparent: true,
              opacity: 0.72 - t * 0.14,
            })
          );
          dm.visible = false;
          this.fxGroup.add(dm);
          trailDots.push(dm);
        }
      } else {
        const geo = isMissileSlot ? missileGeo : laserGeo;
        const mat = new THREE.MeshBasicMaterial({
          color: isMissileSlot ? 0xffffff : 0x67e8f9,
        });
        mesh = new THREE.Mesh(geo, mat);
        if (isMissileSlot) {
          for (let t = 0; t < 10; t++) {
            const dm = new THREE.Mesh(
              trailGeo,
              new THREE.MeshBasicMaterial({
                color: SPECTRUM_HEX[t % SPECTRUM_HEX.length],
                transparent: true,
                opacity: 0.82,
              })
            );
            dm.visible = false;
            this.fxGroup.add(dm);
            trailDots.push(dm);
          }
        }
      }

      mesh.visible = false;
      this.fxGroup.add(mesh);

      this.projectiles.push({
        active: false,
        kind,
        side: 'south',
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        targetEnemyId: null,
        damage: 16,
        age: 0,
        maxAge: 2.0,
        mesh,
        spinPart,
        trailDots,
        trailIdx: 0,
      });
    }

    // 3D Starburst impact effects (thin tilted shockwave ring + star flash + flying diamond sparks)
    const ringGeo = new THREE.RingGeometry(0.065, 0.095, 16);
    const coreGeo = new THREE.OctahedronGeometry(0.055, 0);
    const sparkGeo = new THREE.OctahedronGeometry(0.022, 0);
    const sparkDirBases = [
      new THREE.Vector3(1, 0.55, 0.35).normalize(),
      new THREE.Vector3(-0.9, 0.45, -0.4).normalize(),
      new THREE.Vector3(0.3, -0.35, 1).normalize(),
      new THREE.Vector3(-0.35, 0.75, -0.85).normalize(),
    ];

    for (let i = 0; i < 20; i++) {
      const group = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.set(Math.PI * 0.35, i * 0.8, 0);
      group.add(ring);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      group.add(core);

      const sparkMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sparks: THREE.Mesh[] = [];
      const sparkDirs: THREE.Vector3[] = [];
      for (let s = 0; s < 4; s++) {
        const sm = new THREE.Mesh(sparkGeo, sparkMat);
        group.add(sm);
        sparks.push(sm);
        sparkDirs.push(sparkDirBases[s].clone());
      }

      group.visible = false;
      this.fxGroup.add(group);
      this.bursts.push({
        active: false,
        age: 0,
        maxAge: 0.42,
        baseScale: 1.0,
        group,
        ring,
        ringMat,
        core,
        coreMat,
        sparks,
        sparkDirs,
        sparkMat,
      });
    }

    for (let i = 0; i < 36; i++) {
      const kind: DynamicLoot['kind'] = i < 24 ? 'coin' : i < 32 ? 'gem' : 'heart';
      const mesh = new THREE.Mesh(
        kind === 'coin' ? this.coinGeo : kind === 'gem' ? this.gemGeo : this.heartGeo,
        kind === 'coin'
          ? this.coinMat
          : kind === 'gem'
            ? new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85 })
            : this.heartMat
      );
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.dynamicLoot.push({
        active: false,
        kind,
        side: 'south',
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        value: kind === 'coin' ? 5 : 1,
        mesh,
      });
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, scale = 1.0): void {
    const slot = this.bursts.find((b) => !b.active);
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.42;
    slot.baseScale = scale;
    slot.ringMat.color.setHex(colorHex);
    slot.ringMat.opacity = 0.92;
    slot.coreMat.color.setHex(0xffffff);
    slot.coreMat.opacity = 0.95;
    slot.sparkMat.color.setHex(colorHex);
    slot.sparkMat.opacity = 0.95;
    slot.group.position.set(x, y, z);
    slot.group.rotation.set(Math.random() * 0.6, Math.random() * Math.PI * 2, 0);
    slot.group.scale.setScalar(scale);
    slot.ring.scale.setScalar(0.5);
    slot.core.scale.setScalar(1.0);
    for (const sm of slot.sparks) {
      sm.position.set(0, 0, 0);
      sm.scale.setScalar(1.0);
    }
    slot.group.visible = true;
  }

  private spawnLootShower(
    side: AdventureSide,
    x: number,
    y: number,
    z: number,
    coins: number,
    gems: number,
    dropHeart = false
  ): void {
    const coinCount = Math.min(8, Math.max(1, Math.round(coins / 5)));
    const coinVal = Math.max(5, Math.round(coins / coinCount));
    let spawnedC = 0;
    let spawnedG = 0;
    let spawnedH = false;

    for (const d of this.dynamicLoot) {
      if (d.active) continue;
      if (d.kind === 'coin' && spawnedC < coinCount) {
        const a = Math.random() * Math.PI * 2;
        d.active = true;
        d.side = side;
        d.age = 0;
        d.value = coinVal;
        d.pos.set(x, y + 0.15, z);
        d.vel.set(Math.cos(a) * 1.4, 2.2 + Math.random() * 1.2, Math.sin(a) * 1.4);
        d.mesh.position.copy(d.pos);
        d.mesh.visible = true;
        spawnedC++;
      } else if (d.kind === 'gem' && spawnedG < gems) {
        const a = Math.random() * Math.PI * 2;
        d.active = true;
        d.side = side;
        d.age = 0;
        d.value = 1;
        d.pos.set(x, y + 0.2, z);
        d.vel.set(Math.cos(a) * 1.1, 2.6 + Math.random() * 1.0, Math.sin(a) * 1.1);
        d.mesh.position.copy(d.pos);
        d.mesh.visible = true;
        spawnedG++;
      } else if (d.kind === 'heart' && dropHeart && !spawnedH) {
        d.active = true;
        d.side = side;
        d.age = 0;
        d.value = 1;
        d.pos.set(x, y + 0.22, z);
        d.vel.set(0, 2.8, 0);
        d.mesh.position.copy(d.pos);
        d.mesh.visible = true;
        spawnedH = true;
      }
    }
  }

  public fireLaser(
    side: AdventureSide,
    origin: THREE.Vector3,
    yaw: number,
    isAircraft: boolean
  ): boolean {
    if (!this.active || this.laserCooldown > 0 || this.laserHeat >= 0.96) return false;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // Generous soft auto-aim toward nearest enemy inside forward cone
    let bestDirX = fwdX;
    let bestDirY = 0;
    let bestDirZ = fwdZ;
    let bestDist = 11.5;
    for (const e of this.enemies) {
      if (!e.alive || e.side !== side) continue;
      const dx = e.x - origin.x;
      const dy = e.y - origin.y;
      const dz = e.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bestDist || dist < 0.1) continue;
      const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, Math.hypot(dx, dz));
      if (dot > 0.55) {
        bestDist = dist;
        bestDirX = dx / dist;
        bestDirY = dy / dist;
        bestDirZ = dz / dist;
      }
    }

    const dmg = getLaserDamage(this.save.upgrades.laser);
    const speed = isAircraft ? 18.5 : 15.5;
    let fired = 0;

    for (const s of [-1, 1]) {
      const slot = this.projectiles.find((p) => !p.active && p.kind === 'laser');
      if (!slot) break;
      slot.active = true;
      slot.side = side;
      slot.age = 0;
      slot.maxAge = 1.15;
      slot.damage = Math.ceil(dmg * 0.65);
      slot.targetEnemyId = null;
      // Spawn laser bolt so its tail starts cleanly at the Twin Otter wingtip / Snowcat headlight
      const muzzleFwd = isAircraft ? 0.21 : 0.19;
      const muzzleSide = isAircraft ? 0.088 : 0.056;
      const muzzleUp = isAircraft ? 0.012 : 0.048;
      slot.pos.set(
        origin.x + fwdX * muzzleFwd + rightX * s * muzzleSide,
        origin.y + muzzleUp,
        origin.z + fwdZ * muzzleFwd + rightZ * s * muzzleSide
      );
      slot.vel.set(bestDirX * speed, bestDirY * speed, bestDirZ * speed);
      slot.mesh.position.copy(slot.pos);
      slot.mesh.lookAt(_tmpV1.copy(slot.pos).add(slot.vel));
      slot.mesh.visible = true;
      fired++;
    }

    if (fired > 0) {
      this.laserCooldown = Math.max(0.11, 0.2 - (this.save.upgrades.laser - 1) * 0.025);
      this.laserHeat = Math.min(1.0, this.laserHeat + 0.095);
      adventureAudio.playLaser();
      return true;
    }
    return false;
  }

  public fireRainbowMissiles(
    side: AdventureSide,
    origin: THREE.Vector3,
    yaw: number
  ): boolean {
    if (!this.active || this.missileCooldown > 0) return false;
    const maxLocks = getMaxMissileLocks(this.save.upgrades.missile);
    const targets =
      this.currentLockedIds.length > 0
        ? this.currentLockedIds.slice(0, maxLocks)
        : [null];

    let launched = 0;
    const dmg = 42 + (this.save.upgrades.missile - 1) * 16;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (let i = 0; i < targets.length; i++) {
      const slot = this.projectiles.find((p) => !p.active && p.kind === 'rainbow-missile');
      if (!slot) break;
      const sideSign = i % 2 === 0 ? -1 : 1;
      const spread = (i - (targets.length - 1) * 0.5) * 0.28;
      slot.active = true;
      slot.side = side;
      slot.age = 0;
      slot.maxAge = 3.2;
      slot.damage = dmg;
      slot.targetEnemyId = targets[i];
      slot.pos.set(
        origin.x + fwdX * 0.16 + rightX * sideSign * 0.072,
        origin.y + 0.01,
        origin.z + fwdZ * 0.16 + rightZ * sideSign * 0.072
      );
      const ang = yaw + spread;
      slot.vel.set(Math.sin(ang) * 7.8, 0.9, Math.cos(ang) * 7.8);
      slot.mesh.position.copy(slot.pos);
      slot.mesh.visible = true;
      slot.trailIdx = 0;
      for (const d of slot.trailDots) {
        d.position.copy(slot.pos);
        d.visible = false;
      }
      launched++;
    }

    if (launched > 0) {
      this.missileCooldown = Math.max(1.25, 2.5 - (this.save.upgrades.missile - 1) * 0.32);
      adventureAudio.playMissile();
      this.spawnBurst(origin.x + fwdX * 0.16, origin.y + 0.02, origin.z + fwdZ * 0.16, 0xf472b6, 0.32);
      return true;
    }
    return false;
  }

  public purchaseUpgrade(key: UpgradeKey): boolean {
    const lvl = this.save.upgrades[key];
    if (lvl >= 4) return false;
    const costTable: Record<UpgradeKey, Array<{ coins: number; gems: number }>> = {
      laser: [
        { coins: 35, gems: 1 },
        { coins: 80, gems: 3 },
        { coins: 150, gems: 6 },
      ],
      missile: [
        { coins: 45, gems: 2 },
        { coins: 95, gems: 4 },
        { coins: 175, gems: 7 },
      ],
      shield: [
        { coins: 30, gems: 1 },
        { coins: 75, gems: 2 },
        { coins: 140, gems: 5 },
      ],
      engine: [
        { coins: 40, gems: 1 },
        { coins: 85, gems: 3 },
        { coins: 155, gems: 5 },
      ],
      magnet: [
        { coins: 25, gems: 0 },
        { coins: 60, gems: 2 },
        { coins: 120, gems: 4 },
      ],
    };
    const cost = costTable[key][lvl - 1];
    if (this.save.goldCoins < cost.coins || this.save.gems < cost.gems) return false;
    this.save.goldCoins -= cost.coins;
    this.save.gems -= cost.gems;
    this.save.upgrades[key] = lvl + 1;
    if (key === 'shield') {
      this.hearts = getMaxHearts(this.save.upgrades.shield);
    }
    adventureAudio.playUpgrade();
    persistAdventureSave(this.save);
    this.pushToast(`${key.toUpperCase()} upgraded to Level ${lvl + 1}!`);
    return true;
  }

  public advanceDialogue(): void {
    this.save.dialogueDismissedChapter = this.save.storyChapterIndex;
    persistAdventureSave(this.save);
  }

  public toggleMute(): boolean {
    this.save.muted = !this.save.muted;
    adventureAudio.setMuted(this.save.muted);
    persistAdventureSave(this.save);
    return this.save.muted;
  }

  public resetProgress(): void {
    this.save = createDefaultSave();
    persistAdventureSave(this.save);
    this.syncFromSave();
    this.hearts = getMaxHearts(1);
    this.crownMonument.visible = false;
    this.pushToast('Adventure reset! Gather gold coins and restore the Crown.');
  }

  public getEngineMultiplier(): number {
    return this.active ? 1 + (this.save.upgrades.engine - 1) * 0.18 : 1.0;
  }

  private syncFromSave(): void {
    const cSet = new Set(this.save.collectedCoinIds);
    for (const c of this.coins) {
      c.collected = cSet.has(c.id);
      c.mesh.visible = !c.collected;
    }
    const gSet = new Set(this.save.collectedGemIds);
    for (const g of this.gems) {
      g.collected = gSet.has(g.id);
      g.mesh.visible = !g.collected;
    }
    const sSet = new Set(this.save.collectedShardIds);
    const bSet = new Set(this.save.defeatedBossIds);
    for (const s of this.shards) {
      s.collected =
        s.isRelic === 'sun'
          ? this.save.sunRelicFound
          : s.isRelic === 'moon'
            ? this.save.moonRelicFound
            : sSet.has(s.id);
      s.unlocked = !s.unlockedByBossId || bSet.has(s.unlockedByBossId);
      s.group.visible = !s.collected && s.unlocked;
    }
    for (const e of this.enemies) {
      e.alive = !(e.isBoss && bSet.has(e.id));
      e.hp = e.maxHp;
      e.group.visible = e.alive;
    }
    this.crownMonument.visible = this.save.adventureCompleted;
  }

  private pushToast(text: string): void {
    this.toastText = text;
    this.toastTs = performance.now();
  }

  private evaluateStoryProgress(): void {
    const sCount = this.save.collectedShardIds.length;
    const bossSerpentDone = this.save.defeatedBossIds.includes('boss-serpent');
    const bossAutoDone = this.save.defeatedBossIds.includes('boss-automaton');
    let nextChap = this.save.storyChapterIndex;

    if (nextChap === 0 && this.save.collectedShardIds.includes('shard-crimson')) {
      nextChap = 1;
      this.pushToast('Chapter 2 unlocked: Explore the Lands Beyond!');
    }
    if (nextChap === 1 && sCount >= 3) {
      nextChap = 2;
      this.pushToast('Chapter 3 unlocked: Challenge the Serpent Sentinel!');
    }
    if (nextChap === 2 && bossSerpentDone) {
      nextChap = 3;
      this.pushToast('Chapter 4 unlocked: Enter a Rift Portal (or press F)!');
    }
    if (nextChap === 3 && this.save.sunRelicFound && this.save.moonRelicFound) {
      nextChap = 4;
      this.pushToast('Chapter 5 unlocked: Cloud-Crown Automaton awaits!');
    }
    if (nextChap !== this.save.storyChapterIndex) {
      this.save.storyChapterIndex = nextChap;
      persistAdventureSave(this.save);
    }

    if (
      !this.save.adventureCompleted &&
      sCount >= TOTAL_RAINBOW_SHARDS &&
      this.save.sunRelicFound &&
      this.save.moonRelicFound &&
      bossAutoDone
    ) {
      this.save.adventureCompleted = true;
      if (this.save.bestTimeSec === null || this.save.elapsedSec < this.save.bestTimeSec) {
        this.save.bestTimeSec = this.save.elapsedSec;
      }
      this.crownMonument.visible = true;
      adventureAudio.playCrownFanfare();
      this.pushToast('The Rainbow Crown is restored across both skies!');
      persistAdventureSave(this.save);
    }
  }

  public step(input: AdventureStepInput): AdventureStepOutput {
    const { dt, timeSec, activeSide, vehiclePos, vehicleYaw, isAircraft, sampleSurfaceY, camera, viewW, viewH } = input;
    let playerHit = false;
    let respawnAtBase = false;

    if (this.active && !this.save.adventureCompleted) {
      this.save.elapsedSec += dt;
    }

    this.laserCooldown = Math.max(0, this.laserCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.laserHeat = Math.max(0, this.laserHeat - dt * 0.38);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    const magnetR = getMagnetRadius(this.save.upgrades.magnet);

    // 1. Animate & collect Coins, Gems, Shards on active side
    for (const c of this.coins) {
      if (c.collected || c.side !== activeSide) continue;
      const baseY = sampleSurfaceY(c.side, c.x, c.z) + c.altOffset + Math.sin(timeSec * 3.1 + c.x) * 0.05;
      c.mesh.position.y = baseY;
      c.mesh.rotation.y = timeSec * 2.6 + c.z;
      const dist = Math.hypot(c.x - vehiclePos.x, c.z - vehiclePos.z);
      if (dist < magnetR) {
        c.x += (vehiclePos.x - c.x) * Math.min(1, dt * 8.5);
        c.z += (vehiclePos.z - c.z) * Math.min(1, dt * 8.5);
        c.mesh.position.x = c.x;
        c.mesh.position.z = c.z;
      }
      if (dist < 0.65 && Math.abs(baseY - vehiclePos.y) < (isAircraft ? 1.85 : 1.1)) {
        c.collected = true;
        c.mesh.visible = false;
        this.save.goldCoins += c.value;
        this.save.collectedCoinIds.push(c.id);
        adventureAudio.playCoin();
        this.spawnBurst(c.x, baseY, c.z, 0xfbbf24, 0.55);
      }
    }

    for (const gm of this.gems) {
      if (gm.collected || gm.side !== activeSide) continue;
      const baseY = sampleSurfaceY(gm.side, gm.x, gm.z) + gm.altOffset + Math.sin(timeSec * 2.4 + gm.x) * 0.08;
      gm.mesh.position.y = baseY;
      gm.mesh.rotation.y = timeSec * 2.1;
      const dist = Math.hypot(gm.x - vehiclePos.x, gm.z - vehiclePos.z);
      if (dist < 0.85 && Math.abs(baseY - vehiclePos.y) < (isAircraft ? 1.9 : 1.15)) {
        gm.collected = true;
        gm.mesh.visible = false;
        this.save.gems += gm.value;
        this.save.collectedGemIds.push(gm.id);
        adventureAudio.playGem();
        this.spawnBurst(gm.x, baseY, gm.z, 0x38bdf8, 0.9);
        this.pushToast(`+${gm.value} Gems collected!`);
      }
    }

    for (const sh of this.shards) {
      if (sh.collected || !sh.unlocked || sh.side !== activeSide) continue;
      const baseY = sampleSurfaceY(sh.side, sh.x, sh.z) + sh.altOffset + Math.sin(timeSec * 2.0) * 0.12;
      sh.group.position.set(sh.x, baseY, sh.z);
      sh.core.rotation.y = timeSec * 1.4;
      sh.core.rotation.z = Math.sin(timeSec * 1.1) * 0.16;
      const dist = Math.hypot(sh.x - vehiclePos.x, sh.z - vehiclePos.z);
      if (dist < 0.95 && Math.abs(baseY - vehiclePos.y) < (isAircraft ? 2.1 : 1.4)) {
        sh.collected = true;
        sh.group.visible = false;
        if (sh.isRelic === 'sun') {
          this.save.sunRelicFound = true;
          this.pushToast('Solaris Sun Relic recovered!');
        } else if (sh.isRelic === 'moon') {
          this.save.moonRelicFound = true;
          this.pushToast('Selene Moon Relic recovered!');
        } else {
          this.save.collectedShardIds.push(sh.id);
          this.pushToast(`${sh.name} claimed! (${this.save.collectedShardIds.length}/${TOTAL_RAINBOW_SHARDS})`);
        }
        adventureAudio.playShard();
        this.spawnBurst(sh.x, baseY, sh.z, 0xfbbf24, 1.55);
        this.evaluateStoryProgress();
        persistAdventureSave(this.save);
      }
    }

    // 2. Dynamic Loot Drops (coins / gems / hearts)
    for (const d of this.dynamicLoot) {
      if (!d.active) continue;
      if (d.side !== activeSide) {
        d.mesh.visible = false;
        continue;
      }
      d.mesh.visible = true;
      d.age += dt;
      d.vel.y -= 6.5 * dt;
      d.pos.addScaledVector(d.vel, dt);
      const groundY = sampleSurfaceY(d.side, d.pos.x, d.pos.z) + 0.14;
      if (d.pos.y < groundY) {
        d.pos.y = groundY;
        d.vel.y = Math.abs(d.vel.y) * 0.35;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
      }
      const dist = d.pos.distanceTo(vehiclePos);
      if (dist < magnetR * 1.4) {
        d.pos.lerp(vehiclePos, Math.min(1, dt * 8.0));
      }
      d.mesh.position.copy(d.pos);
      d.mesh.rotation.y = timeSec * 4.0;
      if (dist < 0.68 || d.age > 18) {
        if (dist < 0.68) {
          if (d.kind === 'coin') {
            this.save.goldCoins += d.value;
            adventureAudio.playCoin();
          } else if (d.kind === 'gem') {
            this.save.gems += d.value;
            adventureAudio.playGem();
          } else {
            this.hearts = Math.min(getMaxHearts(this.save.upgrades.shield), this.hearts + 1);
            adventureAudio.playHeal();
          }
        }
        d.active = false;
        d.mesh.visible = false;
      }
    }

    // 3. Enemies & Mini-Boss AI + Target Lock-On Selection
    const fwdX = Math.sin(vehicleYaw);
    const fwdZ = Math.cos(vehicleYaw);
    const lockCandidates: Array<{ id: string; dist: number }> = [];
    let activeBoss: AdventureHudState['activeBoss'] = null;

    for (const e of this.enemies) {
      if (e.side !== activeSide) continue;
      if (!e.alive) {
        if (!e.isBoss) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) {
            e.alive = true;
            e.hp = e.maxHp;
            e.group.visible = true;
          }
        }
        continue;
      }

      const ang = timeSec * e.patrolSpeed + e.phase;
      e.x = e.homeX + Math.sin(ang) * e.patrolRadius;
      e.z = e.homeZ + Math.cos(ang * 0.85) * e.patrolRadius;
      const gY = sampleSurfaceY(e.side, e.x, e.z);
      e.y = gY + e.altOffset + Math.sin(timeSec * 2.2 + e.phase) * (e.kind === 'beetle' ? 0.02 : 0.14);
      e.group.position.set(e.x, e.y, e.z);

      const moveHeading = Math.atan2(Math.cos(ang) * e.patrolRadius, -Math.sin(ang * 0.85) * e.patrolRadius * 0.85);
      e.group.rotation.y = moveHeading;

      if (e.segments) {
        for (let s = 1; s < e.segments.length; s++) {
          e.segments[s].position.x = Math.sin(timeSec * 4.2 + s * 0.7) * 0.18;
          e.segments[s].position.y = Math.cos(timeSec * 3.1 + s * 0.6) * 0.08;
        }
      }
      if (e.rings) {
        for (let r = 0; r < e.rings.length; r++) {
          e.rings[r].rotation.y = timeSec * (r % 2 === 0 ? 2.4 : -1.8);
          e.rings[r].rotation.z = Math.sin(timeSec * 2.0 + r) * 0.25;
        }
      }

      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        for (const fm of e.flashMeshes) {
          fm.emissiveIntensity = e.hitFlash > 0 ? 2.4 : e.isBoss ? 0.72 : 0.5;
        }
      }

      const dToPlayer = Math.hypot(e.x - vehiclePos.x, e.z - vehiclePos.z);
      if (e.isBoss && dToPlayer < 9.5) {
        activeBoss = { name: e.name, hp: Math.max(0, Math.round(e.hp)), maxHp: e.maxHp };
      }

      // Friendly, slow glowing enemy orbs when nearby
      e.attackCooldown -= dt;
      if (dToPlayer < (e.isBoss ? 8.2 : 5.2) && e.attackCooldown <= 0) {
        e.attackCooldown = e.isBoss ? 2.3 : 3.4;
        const orb = this.projectiles.find((p) => !p.active && p.kind === 'enemy-orb');
        if (orb) {
          orb.active = true;
          orb.side = activeSide;
          orb.age = 0;
          orb.maxAge = 2.6;
          orb.damage = 1;
          orb.pos.set(e.x, e.y + 0.06, e.z);
          _tmpV1.set(vehiclePos.x - e.x, vehiclePos.y - e.y, vehiclePos.z - e.z).normalize();
          orb.vel.copy(_tmpV1).multiplyScalar(e.isBoss ? 4.4 : 3.2);
          orb.mesh.position.copy(orb.pos);
          orb.mesh.lookAt(_tmpV2.copy(orb.pos).add(orb.vel));
          orb.mesh.visible = true;
          orb.trailIdx = 0;
          for (const d of orb.trailDots) {
            d.position.copy(orb.pos);
            d.visible = false;
          }
        }
      }

      // Lock-on cone check
      if (dToPlayer < 13.5) {
        const dot =
          ((e.x - vehiclePos.x) * fwdX + (e.z - vehiclePos.z) * fwdZ) /
          Math.max(0.01, dToPlayer);
        if (dot > 0.35) {
          lockCandidates.push({ id: e.id, dist: dToPlayer });
        }
      }
    }

    lockCandidates.sort((a, b) => a.dist - b.dist);
    const maxLocks = getMaxMissileLocks(this.save.upgrades.missile);
    this.currentLockedIds = lockCandidates.slice(0, maxLocks).map((c) => c.id);
    if (
      this.currentLockedIds.length > 0 &&
      this.currentLockedIds.some((id) => !this.prevLockedIds.has(id))
    ) {
      adventureAudio.playLock();
    }
    this.prevLockedIds = new Set(this.currentLockedIds);

    // 4. Projectiles Update & Collisions
    for (const p of this.projectiles) {
      if (!p.active) continue;
      if (p.side !== activeSide) {
        p.active = false;
        p.mesh.visible = false;
        for (const d of p.trailDots) d.visible = false;
        continue;
      }
      p.age += dt;
      if (p.age > p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        for (const d of p.trailDots) d.visible = false;
        continue;
      }

      if (p.kind === 'rainbow-missile' && p.targetEnemyId) {
        const tgt = this.enemies.find((e) => e.id === p.targetEnemyId && e.alive);
        if (tgt) {
          _tmpV2.set(tgt.x - p.pos.x, tgt.y - p.pos.y, tgt.z - p.pos.z).normalize();
          _tmpV3.copy(_tmpV2).multiplyScalar(11.8);
          p.vel.lerp(_tmpV3, Math.min(1, dt * 6.5));
        }
        // Leave vibrant rainbow ribbon dots
        if (p.trailDots.length > 0) {
          const td = p.trailDots[p.trailIdx % p.trailDots.length];
          td.position.copy(p.pos);
          td.visible = true;
          p.trailIdx++;
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(_tmpV1.copy(p.pos).add(p.vel));
      if (p.kind === 'enemy-orb') {
        if (p.spinPart) {
          p.spinPart.rotation.z += dt * 11.5;
        }
        if (p.trailDots.length > 0 && Math.floor(p.age * 35) !== Math.floor((p.age - dt) * 35)) {
          const td = p.trailDots[p.trailIdx % p.trailDots.length];
          td.position.copy(p.pos);
          td.visible = true;
          p.trailIdx++;
        }
      }

      if (p.kind === 'enemy-orb') {
        if (this.invulnTimer <= 0 && p.pos.distanceTo(vehiclePos) < 0.28) {
          p.active = false;
          p.mesh.visible = false;
          for (const d of p.trailDots) d.visible = false;
          this.hearts = Math.max(0, this.hearts - 1);
          this.invulnTimer = 1.6;
          this.shieldRippleTimer = 0.45;
          playerHit = true;
          adventureAudio.playPlayerHit();
          this.spawnBurst(vehiclePos.x, vehiclePos.y, vehiclePos.z, 0xf472b6, 0.72);
          if (this.hearts <= 0) {
            this.hearts = getMaxHearts(this.save.upgrades.shield);
            respawnAtBase = true;
            this.pushToast('Shields recharged at base — all coins & shards kept safe!');
          }
        }
        continue;
      }

      // Player bolt/missile hits enemy
      for (const e of this.enemies) {
        if (!e.alive || e.side !== activeSide) continue;
        const hitR = e.isBoss ? 1.15 : 0.65;
        const d = Math.hypot(p.pos.x - e.x, p.pos.y - e.y, p.pos.z - e.z);
        if (d < hitR) {
          p.active = false;
          p.mesh.visible = false;
          for (const td of p.trailDots) td.visible = false;
          e.hp -= p.damage;
          e.hitFlash = 0.16;
          this.spawnBurst(
            e.x,
            e.y,
            e.z,
            p.kind === 'rainbow-missile' ? 0xf472b6 : 0x38bdf8,
            p.kind === 'rainbow-missile' ? 1.0 : 0.55
          );
          if (e.hp <= 0) {
            e.alive = false;
            e.group.visible = false;
            e.respawnTimer = 26;
            this.save.totalEnemiesDefeated += 1;
            this.spawnLootShower(activeSide, e.x, e.y, e.z, e.rewardCoins, e.rewardGems, this.hearts < getMaxHearts(this.save.upgrades.shield));
            if (e.isBoss) {
              if (!this.save.defeatedBossIds.includes(e.id)) {
                this.save.defeatedBossIds.push(e.id);
              }
              if (e.dropShardId) {
                const shard = this.shards.find((s) => s.id === e.dropShardId);
                if (shard && !shard.collected) {
                  shard.unlocked = true;
                  shard.group.visible = true;
                }
              }
              adventureAudio.playBossVictory();
              this.pushToast(`${e.name} defeated! Claim its glowing Rainbow Shard!`);
              this.evaluateStoryProgress();
              persistAdventureSave(this.save);
            } else {
              adventureAudio.playEnemyPop();
            }
          }
          break;
        }
      }
    }

    // 5. 3D Starburst Impact Bursts
    for (const b of this.bursts) {
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.group.visible = false;
        continue;
      }
      const k = b.age / b.maxAge;
      const easeOut = 1 - (1 - k) * (1 - k);
      b.ring.scale.setScalar(0.5 + easeOut * 2.1);
      b.ringMat.opacity = (1 - k) * 0.9;
      b.core.scale.setScalar((1 - easeOut) * 1.4);
      b.core.rotation.y += dt * 10;
      b.coreMat.opacity = 1 - k;
      b.sparkMat.opacity = Math.max(0, 1 - k * 1.15);
      for (let s = 0; s < b.sparks.length; s++) {
        b.sparks[s].position.copy(b.sparkDirs[s]).multiplyScalar(easeOut * 0.34);
        b.sparks[s].scale.setScalar(Math.max(0.1, 1 - k));
      }
    }

    // Player Shield Hit Ripple animation
    if (this.shieldRippleTimer > 0) {
      this.shieldRippleTimer = Math.max(0, this.shieldRippleTimer - dt);
      const frac = 1 - this.shieldRippleTimer / 0.45;
      this.shieldRippleMesh.visible = true;
      this.shieldRippleMesh.position.copy(vehiclePos);
      this.shieldRippleMesh.rotation.y = timeSec * 5.0;
      this.shieldRippleMesh.scale.setScalar(0.75 + frac * 1.15);
      this.shieldRippleMat.opacity = Math.sin(frac * Math.PI) * 0.85;
    } else {
      this.shieldRippleMesh.visible = false;
    }

    // Crown Monument gentle rotation
    if (this.crownMonument.visible) {
      this.crownMonument.rotation.y = timeSec * 0.25;
      this.crownMonument.position.y = sampleSurfaceY('south', UNION_GLACIER_X, UNION_GLACIER_Z) + 0.12;
    }

    // Periodic autosave
    if (performance.now() - this.lastSaveTs > 6000) {
      this.lastSaveTs = performance.now();
      persistAdventureSave(this.save);
    }

    // 6. Project Screen-Space Lock-On & HP Reticles
    this.reticles.length = 0;
    const lockedSet = new Set(this.currentLockedIds);
    for (const e of this.enemies) {
      if (!e.alive || e.side !== activeSide) continue;
      const isLocked = lockedSet.has(e.id);
      const isDamaged = e.hp < e.maxHp;
      if (!isLocked && !isDamaged && !e.isBoss) continue;
      _tmpProj.set(e.x, e.y + (e.isBoss ? 0.65 : 0.22), e.z).project(camera);
      if (_tmpProj.z < -1 || _tmpProj.z > 1 || Math.abs(_tmpProj.x) > 1.0 || Math.abs(_tmpProj.y) > 1.0) continue;
      this.reticles.push({
        id: e.id,
        name: e.name,
        x: (_tmpProj.x * 0.5 + 0.5) * viewW,
        y: (-_tmpProj.y * 0.5 + 0.5) * viewH,
        hpRatio: Math.max(0, e.hp / e.maxHp),
        locked: isLocked,
        isBoss: e.isBoss,
        visible: true,
      });
    }

    // 7. Compute Compass Objective
    const chap = STORY_CHAPTERS[Math.min(STORY_CHAPTERS.length - 1, this.save.storyChapterIndex)];
    const targetIsOtherSide = chap.preferredSide !== activeSide;
    const dx = chap.targetX - vehiclePos.x;
    const dz = chap.targetZ - vehiclePos.z;
    const distKm = Math.round(Math.hypot(dx, dz) * 395);
    const bearingDeg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360);

    return {
      hud: {
        active: this.active,
        goldCoins: this.save.goldCoins,
        gems: this.save.gems,
        hearts: this.hearts,
        maxHearts: getMaxHearts(this.save.upgrades.shield),
        laserHeat: this.laserHeat,
        missileCooldownFrac: Math.min(1, this.missileCooldown / Math.max(0.5, 2.5 - (this.save.upgrades.missile - 1) * 0.32)),
        lockedCount: this.currentLockedIds.length,
        maxLocks,
        shardCount: this.save.collectedShardIds.length,
        totalShards: TOTAL_RAINBOW_SHARDS,
        sunRelicFound: this.save.sunRelicFound,
        moonRelicFound: this.save.moonRelicFound,
        defeatedBossCount: this.save.defeatedBossIds.length,
        totalEnemiesDefeated: this.save.totalEnemiesDefeated,
        storyChapterIndex: this.save.storyChapterIndex,
        dialogueDismissedChapter: this.save.dialogueDismissedChapter,
        adventureCompleted: this.save.adventureCompleted,
        elapsedSec: this.save.elapsedSec,
        bestTimeSec: this.save.bestTimeSec,
        muted: this.save.muted,
        upgrades: { ...this.save.upgrades },
        activeSide,
        targetLabel: targetIsOtherSide ? `Rift Portal (${chap.targetLabel})` : chap.targetLabel,
        targetDistKm: targetIsOtherSide ? 0 : distKm,
        targetBearingDeg: bearingDeg,
        targetColor: chap.targetColor,
        targetIsOtherSide,
        toastText: this.toastText,
        toastTs: this.toastTs,
        activeBoss,
      },
      reticles: this.reticles,
      playerHit,
      respawnAtBase,
    };
  }

  public dispose(): void {
    persistAdventureSave(this.save);
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.gemGeo.dispose();
    this.heartGeo.dispose();
    this.heartMat.dispose();
    const disposeGroup = (grp: THREE.Group) => {
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    };
    disposeGroup(this.southGroup);
    disposeGroup(this.northGroup);
    disposeGroup(this.fxGroup);
  }
}
