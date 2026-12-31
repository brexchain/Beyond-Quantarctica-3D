/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

export interface DeceptionIslandLandmark {
  group: THREE.Group;
  update: (simTime: number) => void;
  dispose: () => void;
}

/**
 * Builds a miniature sculpted volcanic horseshoe caldera for Deception Island
 * (Port Foster inner harbor, Neptune's Bellows opening, dark basalt rim with
 * patchy glacier snow, Gabriel de Castilla huts, and gentle geothermal steam).
 */
export function buildDeceptionIslandLandmark(x: number, baseY: number, z: number): DeceptionIslandLandmark {
  const group = new THREE.Group();
  group.name = 'deception-island-landmark';
  group.position.set(x, baseY, z);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Flooded Port Foster inner lagoon disc
  const lagoonGeo = new THREE.CircleGeometry(0.115, 32);
  geometries.push(lagoonGeo);
  const lagoonMat = new THREE.MeshStandardMaterial({
    color: 0x0b526e,
    roughness: 0.22,
    metalness: 0.35,
    emissive: 0x042838,
    emissiveIntensity: 0.35,
  });
  materials.push(lagoonMat);
  const lagoon = new THREE.Mesh(lagoonGeo, lagoonMat);
  lagoon.rotation.x = -Math.PI / 2;
  lagoon.position.y = 0.008;
  group.add(lagoon);

  // Outer shallow shelf ring around the island
  const shelfGeo = new THREE.RingGeometry(0.145, 0.25, 36);
  geometries.push(shelfGeo);
  const shelfMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(shelfMat);
  const shelf = new THREE.Mesh(shelfGeo, shelfMat);
  shelf.rotation.x = -Math.PI / 2;
  shelf.position.y = 0.005;
  group.add(shelf);

  // Sculpted horseshoe basalt volcanic rim (open at Neptune's Bellows ~ SE)
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f3a,
    roughness: 0.92,
    metalness: 0.05,
    flatShading: true,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
  });
  materials.push(basaltMat, snowCapMat);

  const rimCount = 18;
  const gapCenter = Math.PI * 0.22; // Neptune's Bellows opening facing SE
  for (let i = 0; i < rimCount; i++) {
    const ang = (i / rimCount) * Math.PI * 2;
    const diff = Math.abs(Math.atan2(Math.sin(ang - gapCenter), Math.cos(ang - gapCenter)));
    if (diff < 0.28) continue;

    const rimRadius = 0.132 + Math.sin(i * 1.9) * 0.012;
    const height = 0.042 + Math.abs(Math.sin(ang * 2.5 + 0.4)) * 0.046;
    const segW = 0.044 + (i % 3) * 0.009;

    const ridgeGeo = new THREE.ConeGeometry(segW, height, 6);
    geometries.push(ridgeGeo);
    const ridge = new THREE.Mesh(ridgeGeo, basaltMat);
    ridge.position.set(
      Math.cos(ang) * rimRadius,
      height * 0.42,
      Math.sin(ang) * rimRadius
    );
    ridge.rotation.y = ang * 1.3;
    ridge.scale.set(1.25, 1.0, 0.92);
    group.add(ridge);

    // Patchy white glacier cap on higher rim peaks
    if (i % 2 === 0 || height > 0.068) {
      const capGeo = new THREE.ConeGeometry(segW * 0.56, height * 0.45, 5);
      geometries.push(capGeo);
      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.position.set(
        Math.cos(ang) * (rimRadius + 0.004),
        height * 0.68,
        Math.sin(ang) * (rimRadius + 0.004)
      );
      cap.rotation.y = ang;
      group.add(cap);
    }
  }

  // Gabriel de Castilla tiny orange/red station huts on the inner shore
  const hutMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.4,
    roughness: 0.5,
  });
  const hutGeo = new THREE.BoxGeometry(0.022, 0.012, 0.016);
  geometries.push(hutGeo);
  materials.push(hutMat);

  const hutA = new THREE.Mesh(hutGeo, hutMat);
  hutA.position.set(-0.088, 0.018, 0.042);
  hutA.rotation.y = 0.5;
  const hutB = new THREE.Mesh(hutGeo, hutMat);
  hutB.position.set(-0.095, 0.016, 0.02);
  hutB.rotation.y = 0.2;
  hutB.scale.setScalar(0.8);
  group.add(hutA, hutB);

  // Subtle warm volcanic beacon pole so Deception Island pops from medium zoom
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const beaconGeo = new THREE.SphereGeometry(0.011, 10, 10);
  geometries.push(beaconGeo);
  materials.push(beaconMat);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(-0.088, 0.042, 0.042);
  group.add(beacon);

  // Gentle geothermal steam puffs drifting upward from Port Foster
  const steamGeo = new THREE.SphereGeometry(0.018, 8, 8);
  geometries.push(steamGeo);
  const steamPuffs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; ox: number; oz: number }> = [];
  for (let i = 0; i < 4; i++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    materials.push(sMat);
    const mesh = new THREE.Mesh(steamGeo, sMat);
    const ox = -0.02 + Math.cos(i * 1.7) * 0.042;
    const oz = -0.01 + Math.sin(i * 1.7) * 0.036;
    mesh.position.set(ox, 0.03, oz);
    group.add(mesh);
    steamPuffs.push({ mesh, mat: sMat, phase: i * 0.25, ox, oz });
  }

  return {
    group,
    update(simTime: number) {
      beaconMat.emissiveIntensity = 1.0 + Math.sin(simTime * 3.8) * 0.55;
      for (const p of steamPuffs) {
        const cycle = (simTime * 0.28 + p.phase) % 1;
        p.mesh.position.set(
          p.ox + Math.sin(simTime * 0.9 + p.phase * 6) * 0.012,
          0.02 + cycle * 0.14,
          p.oz + Math.cos(simTime * 0.7 + p.phase * 5) * 0.01
        );
        const s = 0.65 + cycle * 1.35;
        p.mesh.scale.setScalar(s);
        p.mat.opacity = Math.sin(cycle * Math.PI) * 0.26;
      }
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
