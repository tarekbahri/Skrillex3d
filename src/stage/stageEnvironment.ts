import * as THREE from 'three';
import { GRID_HALF_EXTENT } from '../types/stage';

export interface StageEnvironmentHandle {
  group: THREE.Group;
  floorTarget: THREE.Mesh;
  gridHelper: THREE.GridHelper;
  subGridHelper: THREE.GridHelper;
  setGridVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function buildStageEnvironment(
  _maxAnisotropy: number
): StageEnvironmentHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Matte Dark Venue Floor (#0a0a0c, zero emissive glow — large festival footprint for maxDistance: 150)
  const floorGeo = new THREE.PlaneGeometry(280, 280);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0c,
    roughness: 0.84,
    metalness: 0.14,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'venue-floor';
  group.add(floorMesh);
  disposables.push(floorGeo, floorMat);

  // 2. Matte Dark Concert Hall Perimeter Walls (FrontSide & set far back so 150m zoom never clips inside walls)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x101014,
    roughness: 0.94,
    metalness: 0.06,
  });
  const backWallGeo = new THREE.PlaneGeometry(120, 32);
  const backWall = new THREE.Mesh(backWallGeo, wallMat);
  backWall.position.set(0, 16, -46);
  backWall.receiveShadow = true;

  const sideWallGeo = new THREE.PlaneGeometry(110, 32);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-52, 16, 0);
  leftWall.rotation.y = Math.PI / 2;

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(52, 16, 0);
  rightWall.rotation.y = -Math.PI / 2;

  group.add(backWall, leftWall, rightWall);
  disposables.push(wallMat, backWallGeo, sideWallGeo);

  // 3. Builder Mode Snap-Grid (GridHelper) aligned so voxel centers sit on integer (x, z)
  const gridSize = GRID_HALF_EXTENT * 2 + 1;
  const gridHelper = new THREE.GridHelper(gridSize, gridSize, 0x22d3ee, 0x164e63);
  gridHelper.position.set(0.5, 0.008, 0.5);
  const gridMats = Array.isArray(gridHelper.material)
    ? gridHelper.material
    : [gridHelper.material];
  for (const m of gridMats) {
    m.transparent = true;
    m.opacity = 0.42;
    disposables.push(m);
  }
  disposables.push(gridHelper.geometry);
  group.add(gridHelper);

  const subGridHelper = new THREE.GridHelper(gridSize, 13, 0x38bdf8, 0x0e7490);
  subGridHelper.position.set(0.5, 0.011, 0.5);
  const subMats = Array.isArray(subGridHelper.material)
    ? subGridHelper.material
    : [subGridHelper.material];
  for (const m of subMats) {
    m.transparent = true;
    m.opacity = 0.28;
    disposables.push(m);
  }
  disposables.push(subGridHelper.geometry);
  group.add(subGridHelper);

  return {
    group,
    floorTarget: floorMesh,
    gridHelper,
    subGridHelper,
    setGridVisible(visible: boolean) {
      gridHelper.visible = visible;
      subGridHelper.visible = visible;
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
