import * as THREE from 'three';
import {
  COLOR_PALETTES,
  type AudioMetrics,
  type ConsoleState,
  type LaserPattern,
  type ProLaserModelId,
  type VoxelBlock,
} from '../types/stage';
import type { VoxelBlockInstance } from './fixtureBuilders';

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _tmpCol = new THREE.Color();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();

function resolveLaserGroupParams(
  modelId: ProLaserModelId,
  time: number,
  consoleState: ConsoleState,
  audio: AudioMetrics,
  globalPrimary: THREE.Color,
  globalSecondary: THREE.Color,
  defaultColorHex?: string
): {
  enabled: boolean;
  pattern: LaserPattern;
  primary: THREE.Color;
  secondary: THREE.Color;
  isRainbow: boolean;
} {
  const ov = consoleState.laserGroups?.[modelId];
  const enabled = ov ? ov.enabled : true;
  const pattern: LaserPattern =
    ov && ov.pattern !== 'inherit' ? ov.pattern : consoleState.laserPattern;

  if (!ov || ov.colorPalette === 'inherit') {
    if (defaultColorHex && consoleState.colorPalette !== 'rainbow') {
      _colA.set(defaultColorHex);
      _colB.copy(_colA).offsetHSL(0.05, 0, 0);
      return {
        enabled,
        pattern,
        primary: _colA,
        secondary: _colB,
        isRainbow: false,
      };
    }
    _colA.copy(globalPrimary);
    _colB.copy(globalSecondary);
    return {
      enabled,
      pattern,
      primary: _colA,
      secondary: _colB,
      isRainbow: consoleState.colorPalette === 'rainbow',
    };
  }

  if (ov.colorPalette === 'rainbow') {
    const h1 = (time * (0.15 + audio.high * 0.2)) % 1;
    _colA.setHSL(h1, 1, 0.55);
    _colB.setHSL((h1 + 0.45) % 1, 1, 0.55);
    return { enabled, pattern, primary: _colA, secondary: _colB, isRainbow: true };
  }

  if (ov.colorPalette === 'custom') {
    _colA.set(ov.customColor || '#00f0ff');
    _colB.copy(_colA).offsetHSL(0.18, 0, 0);
    return { enabled, pattern, primary: _colA, secondary: _colB, isRainbow: false };
  }

  const pal = COLOR_PALETTES[ov.colorPalette];
  _colA.set(pal.primary);
  _colB.set(pal.secondary);
  return { enabled, pattern, primary: _colA, secondary: _colB, isRainbow: false };
}

function attachBoxHitbox(root: THREE.Group, id: string) {
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.5, 0);
  hitBox.userData.blockId = id;
  hitBox.userData.excludeFromBounds = true;
  root.add(hitBox);

  const highlightWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03)),
    new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.95 })
  );
  highlightWire.position.set(0, 0.5, 0);
  highlightWire.visible = false;
  highlightWire.userData.excludeFromBounds = true;
  root.add(highlightWire);
  return { hitBox, highlightWire };
}

function makeHousingMats() {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x121215,
    roughness: 0.82,
    metalness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0c,
    roughness: 0.9,
    metalness: 0.08,
  });
  const silverAccent = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.25,
  });
  return { bodyMat, darkMat, silverAccent };
}

function computePatternAngles(
  pattern: LaserPattern,
  i: number,
  count: number,
  t: number,
  audio: AudioMetrics
): { yaw: number; pitch: number; visible: boolean; pOff: number; isSec: boolean } {
  const u = i / Math.max(1, count - 1);
  const centered = u * 2 - 1;
  let yaw = 0;
  let pitch = 0;
  let visible = true;
  let pOff = 0;
  let isSec = false;

  if (pattern === 'fan') {
    yaw = centered * (0.76 + audio.bass * 0.24);
    pitch = 0.05 + Math.sin(t * 2.1) * 0.22;
  } else if (pattern === 'tunnel') {
    const a = u * Math.PI * 2 + t * 1.4;
    const r = 0.34 + Math.sin(t * 2.6) * 0.09 + audio.bass * 0.12;
    yaw = Math.cos(a) * r;
    pitch = 0.05 + Math.sin(a) * r * 0.75;
  } else if (pattern === 'wave') {
    yaw = centered * 0.84;
    pitch = 0.05 + Math.sin(u * Math.PI * 3 + t * 4.2) * (0.18 + audio.high * 0.16);
  } else if (pattern === 'cone') {
    const a = u * Math.PI * 2 - t * 2.2;
    const r = 0.12 + ((Math.sin(t * 2.5) + 1) * 0.5) * 0.34 + audio.beatPulse * 0.12;
    yaw = Math.cos(a) * r;
    pitch = 0.05 + Math.sin(a) * r * 0.85;
  } else if (pattern === 'matrix') {
    const col = i % 7;
    const row = Math.floor(i / 7);
    yaw = (col / 6 - 0.5) * 1.15 + Math.sin(t * 1.8 + row) * 0.1;
    pitch = 0.04 + (row / 3 - 0.5) * 0.52 + Math.cos(t * 1.6 + col) * 0.07;
    visible = (Math.floor(t * 6 + i) % 5) !== 0 || audio.high > 0.3;
  } else if (pattern === 'liquid_sky') {
    yaw = centered * (1.08 + audio.bass * 0.18);
    pitch = 0.14 + Math.sin(t * 1.3 + u * 2.5) * (0.08 + audio.high * 0.08);
  } else if (pattern === 'grid_3d') {
    const half = Math.floor(count / 2);
    const isH = i < half;
    const su = (isH ? i : i - half) / Math.max(1, half - 1) - 0.5;
    if (isH) {
      yaw = su * 1.25 + Math.sin(t * 1.5) * 0.12;
      pitch = 0.06 + Math.cos(t * 2.1 + su * 4) * 0.16;
    } else {
      yaw = Math.sin(t * 1.9 + su * 3.5) * 0.42;
      pitch = 0.06 + su * 0.6;
      isSec = true;
    }
  } else if (pattern === 'spiral') {
    const a = u * Math.PI * 5 + t * 2.6;
    const r = 0.06 + u * (0.48 + audio.bass * 0.18);
    yaw = Math.cos(a) * r;
    pitch = 0.06 + Math.sin(a) * r * 0.85;
  } else if (pattern === 'prism_split') {
    const cl = i % 4;
    const su = Math.floor(i / 4) / Math.max(1, count / 4 - 1) - 0.5;
    yaw = (cl - 1.5) * 0.36 + Math.sin(t * 2.2 + cl) * 0.18 + su * 0.22;
    pitch = 0.06 + Math.cos(t * 1.8 + cl * 1.3) * 0.22;
    pOff = cl * 0.22;
  }

  return { yaw, pitch, visible, pOff, isSec };
}

// 1. Minuit Une IVL Photon — Octagonal housing projecting 3D volumetric light curtains & planes
function buildIvlPhoton(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, silverAccent } = makeHousingMats();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, silverAccent];

  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.1, 0.22), darkMat);
  yoke.position.set(0, 0.05, 0);
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 14, 36), bodyMat);
  outerRing.position.set(0, 0.48, 0);
  const innerDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.1, 32), darkMat);
  innerDisc.rotation.x = Math.PI / 2;
  innerDisc.position.set(0, 0.48, -0.02);
  const coreDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 24), silverAccent);
  coreDisc.rotation.x = Math.PI / 2;
  coreDisc.position.set(0, 0.48, 0.01);
  const lensMat = new THREE.MeshBasicMaterial({ color: 0x080a0f });
  const lensRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.27, 32), lensMat);
  lensRing.position.set(0, 0.48, 0.045);
  root.add(yoke, outerRing, innerDisc, coreDisc, lensRing);

  const curtainGroup = new THREE.Group();
  curtainGroup.position.set(0, 0.48, 0.08);
  curtainGroup.visible = false;
  curtainGroup.userData.excludeFromBounds = true;
  root.add(curtainGroup);

  // 8 Volumetric polygonal light planes radiating from the octagonal core
  const PLANE_COUNT = 8;
  const planeGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.25, 0, 0,
    0.25, 0, 0,
    1.9, 1.4, 15.0,
    -1.9, 1.4, 15.0,
  ]);
  planeGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  planeGeo.setIndex([0, 1, 2, 0, 2, 3]);
  planeGeo.computeVertexNormals();

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        -0.25, 0, 0, -1.9, 1.4, 15.0,
        0.25, 0, 0, 1.9, 1.4, 15.0,
        -1.9, 1.4, 15.0, 1.9, 1.4, 15.0,
      ]),
      3
    )
  );

  const curtains: Array<{
    pivot: THREE.Group;
    planeMat: THREE.MeshBasicMaterial;
    edgeMat: THREE.LineBasicMaterial;
  }> = [];

  for (let i = 0; i < PLANE_COUNT; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (i / PLANE_COUNT) * Math.PI * 2;
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    plane.frustumCulled = false;
    edges.frustumCulled = false;
    pivot.add(plane, edges);
    curtainGroup.add(pivot);
    disposables.push(planeMat, edgeMat);
    curtains.push({ pivot, planeMat, edgeMat });
  }

  const bounceLight = new THREE.PointLight(0x00f0ff, 0, 12, 1.5);
  bounceLight.position.set(0, 0.5, 1.2);
  root.add(bounceLight);

  disposables.push(yoke.geometry, outerRing.geometry, innerDisc.geometry, coreDisc.geometry, lensRing.geometry, lensMat, planeGeo, edgeGeo);
  const { hitBox, highlightWire } = attachBoxHitbox(root, data.id);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(time, _d, cs, audio, gp, gs, idx) {
      const grp = resolveLaserGroupParams('ivl_photon', time, cs, audio, gp, gs);
      if (!cs.masterPower || !grp.enabled || grp.pattern === 'blackout' || cs.masterDimmer <= 0.01) {
        curtainGroup.visible = false;
        bounceLight.intensity = 0;
        lensMat.color.setHex(0x080a0f);
        return;
      }
      lensMat.color.copy(grp.primary).multiplyScalar(0.9 * cs.masterDimmer);
      curtainGroup.visible = true;
      const t = time * (cs.bpm / 120) * (1 + audio.high * 0.5) + idx * 0.4;
      const dim = cs.masterDimmer;
      curtainGroup.rotation.x = cs.ivlCurtainTilt + Math.sin(t * 1.4) * 0.14;
      curtainGroup.rotation.z = Math.sin(t * 0.9) * 0.35;

      for (let i = 0; i < curtains.length; i++) {
        const c = curtains[i];
        const open = 0.25 + Math.sin(t * 2.2 + i * 0.8) * 0.35 + audio.bass * 0.4;
        c.pivot.rotation.x = open * 0.35;
        if (grp.isRainbow || grp.pattern === 'prism_split') {
          _tmpCol.setHSL(((time * 0.18 + i / PLANE_COUNT) % 1 + 1) % 1, 1, 0.56);
        } else {
          _tmpCol.copy(i % 2 === 0 ? grp.primary : grp.secondary);
        }
        c.planeMat.color.copy(_tmpCol);
        c.planeMat.opacity = Math.min(0.42, (0.14 + audio.bass * 0.22) * dim);
        c.edgeMat.color.copy(_tmpCol);
        c.edgeMat.opacity = Math.min(0.95, (0.55 + audio.energy * 0.4) * dim);
      }
      bounceLight.color.copy(grp.primary);
      bounceLight.intensity = (3.5 + audio.bass * 5) * dim;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 2. KVANT Architect W500B — Ultra-thick sky-piercing vertical columns
function buildKvantArchitect(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, silverAccent } = makeHousingMats();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, silverAccent];

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.68), darkMat);
  cab.position.set(0, 0.26, 0);
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 16), silverAccent);
  shroud.position.set(0, 0.58, 0);
  root.add(cab, shroud);

  const skyGroup = new THREE.Group();
  skyGroup.position.set(0, 0.62, 0);
  skyGroup.visible = false;
  skyGroup.userData.excludeFromBounds = true;
  root.add(skyGroup);

  const skyLen = 42;
  const coreGeo = new THREE.CylinderGeometry(0.32, 0.2, skyLen, 16, 1, true);
  coreGeo.translate(0, skyLen / 2, 0);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.frustumCulled = false;

  const haloGeo = new THREE.CylinderGeometry(0.85, 0.34, skyLen, 16, 1, true);
  haloGeo.translate(0, skyLen / 2, 0);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.frustumCulled = false;
  skyGroup.add(coreMesh, haloMesh);

  const skyLight = new THREE.PointLight(0x00f0ff, 0, 14, 1.5);
  skyLight.position.set(0, 1.2, 0);
  root.add(skyLight);

  disposables.push(cab.geometry, shroud.geometry, coreGeo, coreMat, haloGeo, haloMat);
  const { hitBox, highlightWire } = attachBoxHitbox(root, data.id);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(time, _d, cs, audio, gp, gs) {
      const grp = resolveLaserGroupParams('kvant_architect', time, cs, audio, gp, gs);
      if (!cs.masterPower || !grp.enabled || grp.pattern === 'blackout' || cs.masterDimmer <= 0.01) {
        skyGroup.visible = false;
        skyLight.intensity = 0;
        return;
      }
      skyGroup.visible = true;
      const dim = cs.masterDimmer;
      const pulse = 1 + audio.bass * 0.45 + audio.beatPulse * 0.35;
      skyGroup.scale.set(pulse, 1, pulse);
      skyGroup.rotation.x = Math.sin(time * (cs.bpm / 120) * 0.9) * 0.08;
      coreMat.color.copy(grp.primary).multiplyScalar(1.3 * dim);
      coreMat.opacity = Math.min(0.95, (0.72 + audio.energy * 0.25) * dim);
      haloMat.color.copy(grp.secondary);
      haloMat.opacity = Math.min(0.4, (0.18 + audio.bass * 0.2) * dim);
      skyLight.color.copy(grp.primary);
      skyLight.intensity = (4.5 + audio.bass * 6) * dim;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 4. Laserworld tarm 20 — 3D Wireframe Geometric Shapes & Tunnels
function buildTarm20(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, silverAccent } = makeHousingMats();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, silverAccent];

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.48), bodyMat);
  cab.position.set(0, 0.2, 0);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.04), silverAccent);
  bezel.position.set(0, 0.22, 0.24);
  root.add(cab, bezel);

  const projGroup = new THREE.Group();
  projGroup.position.set(0, 0.22, 0.26);
  projGroup.visible = false;
  projGroup.userData.excludeFromBounds = true;
  root.add(projGroup);

  const wireMat = new THREE.LineBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
  });
  const cubeWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(2.6, 2.6, 2.6)),
    wireMat
  );
  cubeWire.position.set(0, 1.4, 9.5);
  cubeWire.frustumCulled = false;

  const octWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.7, 0)),
    wireMat
  );
  octWire.position.set(0, 1.4, 9.5);
  octWire.frustumCulled = false;

  // 4 Guide rays from aperture to projected 3D wireframe volume
  const rayGeo = new THREE.BufferGeometry();
  rayGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, 0, -1.3, 2.7, 9.5,
        0, 0, 0, 1.3, 2.7, 9.5,
        0, 0, 0, -1.3, 0.1, 9.5,
        0, 0, 0, 1.3, 0.1, 9.5,
      ]),
      3
    )
  );
  const rayMat = new THREE.LineBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
  });
  const rays = new THREE.LineSegments(rayGeo, rayMat);
  rays.frustumCulled = false;
  projGroup.add(cubeWire, octWire, rays);

  const bounceLight = new THREE.PointLight(0x00f0ff, 0, 10, 1.5);
  bounceLight.position.set(0, 0.4, 1.0);
  root.add(bounceLight);

  disposables.push(cab.geometry, bezel.geometry, wireMat, cubeWire.geometry, octWire.geometry, rayGeo, rayMat);
  const { hitBox, highlightWire } = attachBoxHitbox(root, data.id);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(time, _d, cs, audio, gp, gs, idx) {
      const grp = resolveLaserGroupParams('tarm_20', time, cs, audio, gp, gs);
      if (!cs.masterPower || !grp.enabled || grp.pattern === 'blackout' || cs.masterDimmer <= 0.01) {
        projGroup.visible = false;
        bounceLight.intensity = 0;
        return;
      }
      projGroup.visible = true;
      const t = time * (cs.bpm / 120) * (1 + audio.high * 0.55) + idx * 0.5;
      const sc = 1 + audio.bass * 0.32;
      cubeWire.rotation.set(t * 0.9, t * 1.3, t * 0.5);
      cubeWire.scale.setScalar(sc);
      octWire.rotation.set(-t * 1.4, t * 0.8, -t * 1.1);
      octWire.scale.setScalar(0.85 + audio.high * 0.45);
      wireMat.color.copy(grp.primary);
      wireMat.opacity = Math.min(1, (0.75 + audio.energy * 0.25) * cs.masterDimmer);
      rayMat.color.copy(grp.secondary);
      rayMat.opacity = Math.min(0.5, (0.24 + audio.bass * 0.2) * cs.masterDimmer);
      bounceLight.color.copy(grp.primary);
      bounceLight.intensity = 3.2 * cs.masterDimmer;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 5. KVANT LogoLas 24 — Architectural Custom Text & Logo Projector
function buildKvantLogoLas(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, silverAccent } = makeHousingMats();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, silverAccent];

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.56), darkMat);
  cab.position.set(0, 0.22, 0);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 16), silverAccent);
  hood.rotation.x = Math.PI / 2;
  hood.position.set(0, 0.24, 0.32);
  root.add(cab, hood);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const logoTex = new THREE.CanvasTexture(canvas);
  logoTex.colorSpace = THREE.SRGBColorSpace;

  let cachedText = '';
  const redrawText = (txt: string) => {
    cachedText = txt;
    ctx.clearRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 22, 988, 212);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 118px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((txt || 'BEYOND3D').slice(0, 14), 512, 130);
    logoTex.needsUpdate = true;
  };
  redrawText('BEYOND3D');

  const projGroup = new THREE.Group();
  projGroup.position.set(0, 0.24, 0.38);
  projGroup.visible = false;
  projGroup.userData.excludeFromBounds = true;
  root.add(projGroup);

  const logoMat = new THREE.MeshBasicMaterial({
    map: logoTex,
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.7), logoMat);
  logoPlane.position.set(0, 1.2, 10.5);
  logoPlane.frustumCulled = false;

  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, 0, -3.4, 2.05, 10.5,
        0, 0, 0, 3.4, 2.05, 10.5,
        0, 0, 0, -3.4, 0.35, 10.5,
        0, 0, 0, 3.4, 0.35, 10.5,
      ]),
      3
    )
  );
  const coneMat = new THREE.LineBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
  });
  const coneLines = new THREE.LineSegments(coneGeo, coneMat);
  coneLines.frustumCulled = false;
  projGroup.add(logoPlane, coneLines);

  const bounceLight = new THREE.PointLight(0x00f0ff, 0, 10, 1.5);
  bounceLight.position.set(0, 0.4, 1.0);
  root.add(bounceLight);

  disposables.push(cab.geometry, hood.geometry, logoTex, logoMat, logoPlane.geometry, coneGeo, coneMat);
  const { hitBox, highlightWire } = attachBoxHitbox(root, data.id);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(time, _d, cs, audio, gp, gs) {
      const grp = resolveLaserGroupParams('kvant_logolas', time, cs, audio, gp, gs);
      if (!cs.masterPower || !grp.enabled || grp.pattern === 'blackout' || cs.masterDimmer <= 0.01) {
        projGroup.visible = false;
        bounceLight.intensity = 0;
        return;
      }
      projGroup.visible = true;
      const desired = cs.logoLasText || 'BEYOND3D';
      if (desired !== cachedText) redrawText(desired);

      const pulse = 1 + audio.bass * 0.14;
      logoPlane.scale.set(pulse, pulse, 1);
      logoMat.color.copy(grp.primary).multiplyScalar(1.25 * cs.masterDimmer);
      logoMat.opacity = Math.min(1, (0.8 + audio.energy * 0.2) * cs.masterDimmer);
      coneMat.color.copy(grp.secondary);
      coneMat.opacity = (0.2 + audio.bass * 0.2) * cs.masterDimmer;
      bounceLight.color.copy(grp.primary);
      bounceLight.intensity = 3.2 * cs.masterDimmer;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 8. Laserworld BeamBar 10R-638 — 10 parallel 638nm red apertures in a single linear bar
function buildBeamBar10R(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, silverAccent } = makeHousingMats();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, silverAccent];

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.24), bodyMat);
  bar.position.set(0, 0.2, 0);
  root.add(bar);

  const lensGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10);
  lensGeo.rotateX(Math.PI / 2);
  const rayGeo = new THREE.CylinderGeometry(0.01, 0.022, 1, 8, 1, true);
  rayGeo.translate(0, 0.5, 0);

  const arrGroup = new THREE.Group();
  arrGroup.position.set(0, 0.2, 0.13);
  arrGroup.visible = false;
  arrGroup.userData.excludeFromBounds = true;
  root.add(arrGroup);

  const emitters: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; xOff: number }> = [];
  for (let i = 0; i < 10; i++) {
    const xOff = -0.42 + (i / 9) * 0.84;
    const lens = new THREE.Mesh(lensGeo, silverAccent);
    lens.position.set(xOff, 0.2, 0.12);
    root.add(lens);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xff1428,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rayGeo, mat);
    mesh.position.set(xOff, 0, 0);
    mesh.frustumCulled = false;
    arrGroup.add(mesh);
    disposables.push(mat);
    emitters.push({ mesh, mat, xOff });
  }

  const bounceLight = new THREE.PointLight(0xff1428, 0, 10, 1.5);
  bounceLight.position.set(0, 0.35, 1.0);
  root.add(bounceLight);

  disposables.push(bar.geometry, lensGeo, rayGeo);
  const { hitBox, highlightWire } = attachBoxHitbox(root, data.id);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(time, _d, cs, audio, gp, gs, idx) {
      const grp = resolveLaserGroupParams('beambar_10r', time, cs, audio, gp, gs, '#ff1428');
      if (!cs.masterPower || !grp.enabled || grp.pattern === 'blackout' || cs.masterDimmer <= 0.01) {
        arrGroup.visible = false;
        bounceLight.intensity = 0;
        return;
      }
      arrGroup.visible = true;
      const t = time * (cs.bpm / 120) * (1 + audio.high * 0.45) + idx * 0.3;
      const pitch = 0.08 + Math.sin(t * 2.0) * 0.32;
      const yaw = Math.sin(t * 1.1) * 0.18;
      _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
      _quat.setFromUnitVectors(_up, _dir);

      const len = 18.0;
      for (let i = 0; i < emitters.length; i++) {
        const e = emitters[i];
        const chaseOn = grp.pattern === 'matrix' ? ((Math.floor(t * 8) + i) % 3 !== 0) : true;
        e.mesh.visible = chaseOn;
        e.mesh.quaternion.copy(_quat);
        e.mesh.scale.set(1 + audio.bass * 0.4, len, 1 + audio.bass * 0.4);
        e.mat.color.copy(grp.primary).multiplyScalar((0.8 + audio.bass * 0.6) * cs.masterDimmer);
        e.mat.opacity = Math.min(0.95, (0.65 + audio.energy * 0.35) * cs.masterDimmer);
      }
      bounceLight.color.copy(grp.primary);
      bounceLight.intensity = 3.5 * cs.masterDimmer;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// Multi-beam Pro Laser Builder for: KVANT Spectrum 33, PL-10.000RGB MK3, Skywriter M-20, Scorpion Dual RGB, DS-1000RGB MK4
function buildMultiBeamProLaser(
  data: VoxelBlock,
  modelId: 'kvant_spectrum' | 'pl_10000' | 'skywriter_m20' | 'scorpion_dual' | 'ds_1000rgb'
): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, silverAccent } = makeHousingMats();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, silverAccent];

  // Model-distinct housing
  const isMini = modelId === 'ds_1000rgb';
  const isDual = modelId === 'scorpion_dual';
  const chW = isMini ? 0.34 : isDual ? 0.56 : 0.5;
  const chH = isMini ? 0.22 : 0.28;
  const chD = isMini ? 0.34 : 0.52;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(chW, chH, chD), bodyMat);
  chassis.position.set(0, 0.22, 0);
  chassis.castShadow = true;
  root.add(chassis);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(chW + 0.02, 0.04, chD * 0.8), silverAccent);
  trim.position.set(0, 0.22 + chH / 2 + 0.02, 0);
  const apertureMat = new THREE.MeshBasicMaterial({ color: 0x05070a });
  const apertureGeo = new THREE.CircleGeometry(isMini ? 0.04 : 0.055, 18);
  if (isDual) {
    const lA = new THREE.Mesh(apertureGeo, apertureMat);
    lA.position.set(-0.18, 0.22, chD / 2 + 0.008);
    const lB = new THREE.Mesh(apertureGeo, apertureMat);
    lB.position.set(0.18, 0.22, chD / 2 + 0.008);
    root.add(lA, lB);
  } else {
    const lA = new THREE.Mesh(apertureGeo, apertureMat);
    lA.position.set(0, 0.22, chD / 2 + 0.008);
    root.add(lA);
  }
  root.add(trim);
  disposables.push(chassis.geometry, trim.geometry, apertureGeo, apertureMat);

  const BEAM_COUNT = modelId === 'ds_1000rgb' ? 16 : 26;
  const beamLength =
    modelId === 'kvant_spectrum' ? 28.0 : modelId === 'ds_1000rgb' ? 12.0 : 20.0;
  const beamTipRadius =
    modelId === 'kvant_spectrum'
      ? 0.005
      : modelId === 'skywriter_m20'
      ? 0.045
      : modelId === 'pl_10000'
      ? 0.028
      : 0.015;

  const arrGroup = new THREE.Group();
  arrGroup.position.set(0, 0.22, chD / 2 + 0.01);
  arrGroup.visible = false;
  arrGroup.userData.excludeFromBounds = true;
  root.add(arrGroup);

  const rayGeo = new THREE.CylinderGeometry(beamTipRadius * 0.5, beamTipRadius, 1, 6, 1, true);
  rayGeo.translate(0, 0.5, 0);
  disposables.push(rayGeo);

  const beams: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  for (let i = 0; i < BEAM_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rayGeo, mat);
    mesh.frustumCulled = false;
    if (isDual) {
      mesh.position.x = i < BEAM_COUNT / 2 ? -0.18 : 0.18;
    }
    arrGroup.add(mesh);
    disposables.push(mat);
    beams.push({ mesh, mat });
  }

  const sheetPositions = new Float32Array(BEAM_COUNT * 2 * 3);
  const sheetIndices: number[] = [];
  for (let i = 0; i < BEAM_COUNT - 1; i++) {
    const a = i * 2, b = a + 1, c = (i + 1) * 2, d = c + 1;
    sheetIndices.push(a, b, c, b, d, c);
  }
  const sheetGeo = new THREE.BufferGeometry();
  sheetGeo.setAttribute('position', new THREE.BufferAttribute(sheetPositions, 3));
  sheetGeo.setIndex(sheetIndices);
  const sheetMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.15,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sheetMesh = new THREE.Mesh(sheetGeo, sheetMat);
  sheetMesh.frustumCulled = false;
  arrGroup.add(sheetMesh);
  disposables.push(sheetGeo, sheetMat);

  const bounceLight = new THREE.PointLight(0x00f0ff, 0, 11, 1.5);
  bounceLight.position.set(0, 0.4, 1.2);
  root.add(bounceLight);

  const { hitBox, highlightWire } = attachBoxHitbox(root, data.id);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(time, _d, cs, audio, gp, gs, idx) {
      const grp = resolveLaserGroupParams(modelId, time, cs, audio, gp, gs);
      if (!cs.masterPower || !grp.enabled || grp.pattern === 'blackout' || cs.masterDimmer <= 0.01) {
        arrGroup.visible = false;
        bounceLight.intensity = 0;
        apertureMat.color.setHex(0x05070a);
        return;
      }
      apertureMat.color.copy(grp.primary).multiplyScalar(1.2 * cs.masterDimmer);

      arrGroup.visible = true;
      const t = time * (cs.bpm / 120) * (1 + audio.high * 0.6) + idx * 0.45;
      const dim = cs.masterDimmer;
      const showSheet =
        modelId === 'skywriter_m20' ||
        modelId === 'pl_10000' ||
        grp.pattern === 'fan' ||
        grp.pattern === 'wave' ||
        grp.pattern === 'liquid_sky';

      sheetMesh.visible = showSheet && !isDual;
      sheetMat.color.copy(grp.primary);
      sheetMat.opacity =
        (modelId === 'skywriter_m20' ? 0.24 : 0.13 + audio.bass * 0.12) * dim;

      const posAttr = sheetGeo.getAttribute('position') as THREE.BufferAttribute;

      for (let i = 0; i < BEAM_COUNT; i++) {
        const res = computePatternAngles(grp.pattern, i, BEAM_COUNT, t, audio);
        let { yaw, pitch } = res;

        // Model-specific optical tuning
        if (modelId === 'kvant_spectrum') {
          yaw *= 0.85; // Tight long-throw stadium collimation
        } else if (modelId === 'pl_10000') {
          yaw *= 1.25; // Wide festival liquid cone & fan
          pitch += 0.08;
        } else if (modelId === 'skywriter_m20') {
          yaw *= 1.35; // Wide audience-scanning dispersion sheet
          pitch = -0.14 + Math.sin(t * 1.4 + i * 0.1) * 0.08;
        } else if (isDual) {
          const isLeft = i < BEAM_COUNT / 2;
          yaw = (isLeft ? 0.35 : -0.35) + Math.sin(t * 2.2 + i * 0.3) * 0.55;
          pitch = 0.08 + Math.cos(t * 1.7 + i * 0.25) * 0.26;
        } else if (modelId === 'ds_1000rgb') {
          yaw *= 0.68; // Tight truss angle
        }

        const beamObj = beams[i];
        beamObj.mesh.visible = res.visible;
        if (!res.visible) continue;

        _dir
          .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
          .normalize();
        _quat.setFromUnitVectors(_up, _dir);
        beamObj.mesh.quaternion.copy(_quat);
        beamObj.mesh.scale.set(1 + audio.bass * 0.45, beamLength, 1 + audio.bass * 0.45);

        if (grp.isRainbow || grp.pattern === 'prism_split') {
          const hue =
            (((time * (0.16 + audio.high * 0.25) +
              (i / BEAM_COUNT) * 0.55 +
              res.pOff +
              idx * 0.12) %
              1) +
              1) %
            1;
          _tmpCol.setHSL(hue, 1, 0.56);
        } else if (res.isSec || (isDual && i >= BEAM_COUNT / 2)) {
          _tmpCol.copy(grp.secondary);
        } else {
          _tmpCol.copy(grp.primary);
        }

        beamObj.mat.color
          .copy(_tmpCol)
          .multiplyScalar(Math.min(1.9, (0.7 + (1 + audio.bass + audio.beatPulse) * 0.4) * dim));
        beamObj.mat.opacity = Math.min(
          modelId === 'skywriter_m20' ? 0.65 : 0.95,
          (0.55 + audio.energy * 0.4) * dim
        );

        if (sheetMesh.visible) {
          _pos.copy(_dir).multiplyScalar(beamLength);
          posAttr.setXYZ(i * 2, 0, 0, 0);
          posAttr.setXYZ(i * 2 + 1, _pos.x, _pos.y, _pos.z);
        }
      }

      if (sheetMesh.visible) posAttr.needsUpdate = true;
      bounceLight.color.copy(grp.primary);
      bounceLight.intensity = (2.8 + audio.bass * 4.5) * dim;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createProLaserInstance(
  modelId: ProLaserModelId,
  data: VoxelBlock
): VoxelBlockInstance {
  switch (modelId) {
    case 'ivl_photon':
      return buildIvlPhoton(data);
    case 'kvant_architect':
      return buildKvantArchitect(data);
    case 'tarm_20':
      return buildTarm20(data);
    case 'kvant_logolas':
      return buildKvantLogoLas(data);
    case 'beambar_10r':
      return buildBeamBar10R(data);
    case 'kvant_spectrum':
    case 'pl_10000':
    case 'skywriter_m20':
    case 'scorpion_dual':
    case 'ds_1000rgb':
      return buildMultiBeamProLaser(data, modelId);
  }
}
