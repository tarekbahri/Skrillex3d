import * as THREE from 'three';
import type { BlockType, TrussSpanLength, TrussSubType, VoxelBlock } from '../types/stage';
import type { VoxelBlockInstance } from './fixtureBuilders';

export const TRUSS_HALF_OUTER = 0.272; // 0.24 chord offset + 0.032 chord radius

export interface TrussPort {
  pos: [number, number, number];
  normal: [number, number, number];
  kind: 'end' | 'side';
}

export function getTrussLocalPorts(
  type: BlockType,
  trussLen: TrussSpanLength = 1
): TrussPort[] {
  const H = TRUSS_HALF_OUTER;
  switch (type) {
    case 'truss_vertical':
      return [
        { pos: [0, 1.0, 0], normal: [0, 1, 0], kind: 'end' },
        { pos: [0, 0.0, 0], normal: [0, -1, 0], kind: 'end' },
        { pos: [H, 0.5, 0], normal: [1, 0, 0], kind: 'side' },
        { pos: [-H, 0.5, 0], normal: [-1, 0, 0], kind: 'side' },
        { pos: [0, 0.5, H], normal: [0, 0, 1], kind: 'side' },
        { pos: [0, 0.5, -H], normal: [0, 0, -1], kind: 'side' },
      ];
    case 'truss_horizontal':
      return [
        { pos: [-trussLen / 2, 0.5, 0], normal: [-1, 0, 0], kind: 'end' },
        { pos: [trussLen / 2, 0.5, 0], normal: [1, 0, 0], kind: 'end' },
        { pos: [0, 0.5 + H, 0], normal: [0, 1, 0], kind: 'side' },
        { pos: [0, 0.5 - H, 0], normal: [0, -1, 0], kind: 'side' },
      ];
    case 'truss_corner':
      return [
        { pos: [H, 0.5, 0], normal: [1, 0, 0], kind: 'end' },
        { pos: [-H, 0.5, 0], normal: [-1, 0, 0], kind: 'end' },
        { pos: [0, 0.5 + H, 0], normal: [0, 1, 0], kind: 'end' },
        { pos: [0, 0.5 - H, 0], normal: [0, -1, 0], kind: 'end' },
        { pos: [0, 0.5, H], normal: [0, 0, 1], kind: 'end' },
        { pos: [0, 0.5, -H], normal: [0, 0, -1], kind: 'end' },
      ];
    case 'truss_arch':
      return [
        { pos: [-1.65, 0.0, 0], normal: [0, -1, 0], kind: 'end' },
        { pos: [1.65, 0.0, 0], normal: [0, -1, 0], kind: 'end' },
        { pos: [0, 3.028, 0], normal: [0, 1, 0], kind: 'side' },
      ];
    case 'truss_gable':
      return [
        { pos: [-1.9, 0.166, 0.78], normal: [0, -1, 0], kind: 'end' },
        { pos: [1.9, 0.166, 0.78], normal: [0, -1, 0], kind: 'end' },
        { pos: [-1.9, 0.166, -0.78], normal: [0, -1, 0], kind: 'end' },
        { pos: [1.9, 0.166, -0.78], normal: [0, -1, 0], kind: 'end' },
        { pos: [-2.13, 0.35, 0], normal: [-1, 0, 0], kind: 'side' },
        { pos: [2.13, 0.35, 0], normal: [1, 0, 0], kind: 'side' },
      ];
    case 'truss_flybar':
      return [
        { pos: [-0.99, 0.62, 0], normal: [-1, 0, 0], kind: 'end' },
        { pos: [0.78, 0.19, 0], normal: [0, -1, 0], kind: 'side' },
      ];
    default:
      return [];
  }
}

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _uAxis = new THREE.Vector3();
const _vAxis = new THREE.Vector3();
const _ref = new THREE.Vector3();
const _quat = new THREE.Quaternion();

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _cA = new THREE.Vector3();
const _cB = new THREE.Vector3();
const _cC = new THREE.Vector3();
const _cD = new THREE.Vector3();

// Bright Silver/White Aluminum Box Truss Material (visible under work-light & stage beams, never black)
export function createAluminumTrussMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.25,
    roughness: 0.45,
  });
}

function addStrut(
  parent: THREE.Group,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  radialSegments = 8
) {
  _dir.copy(b).sub(a);
  const len = _dir.length();
  if (len < 0.005) return;
  _dir.divideScalar(len);
  _mid.copy(a).add(b).multiplyScalar(0.5);

  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(_mid);
  _quat.setFromUnitVectors(_up, _dir);
  mesh.quaternion.copy(_quat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  disposables.push(geo);
}

/**
 * Builds an authentic open-frame 4-chord box truss span between pStart and pEnd
 * with diagonal zig-zag cross-bracing tubes on all 4 faces.
 */
function buildOpenBoxTrussSpan(
  parent: THREE.Group,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  pStart: THREE.Vector3,
  pEnd: THREE.Vector3,
  halfWidth: number,
  bays: number,
  chordRadius = 0.032,
  braceRadius = 0.014
) {
  _dir.copy(pEnd).sub(pStart);
  const totalLen = _dir.length();
  if (totalLen < 0.01) return;
  _dir.divideScalar(totalLen);

  if (Math.abs(_dir.y) > 0.92) {
    _ref.set(0, 0, 1);
  } else {
    _ref.set(0, 1, 0);
  }
  _uAxis.crossVectors(_dir, _ref).normalize();
  _vAxis.crossVectors(_dir, _uAxis).normalize();

  const signs: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  // 4 main continuous chords
  for (const [su, sv] of signs) {
    _cA
      .copy(pStart)
      .addScaledVector(_uAxis, su * halfWidth)
      .addScaledVector(_vAxis, sv * halfWidth);
    _cB
      .copy(pEnd)
      .addScaledVector(_uAxis, su * halfWidth)
      .addScaledVector(_vAxis, sv * halfWidth);
    addStrut(parent, mat, disposables, _cA, _cB, chordRadius, 10);
  }

  // End collar rings + diagonal cross-bracing tubes across each bay on all 4 faces
  const safeBays = Math.max(1, bays);
  for (let b = 0; b <= safeBays; b++) {
    const t0 = b / safeBays;
    _p0.copy(pStart).lerp(pEnd, t0);

    // End square frame bars at start and end
    if (b === 0 || b === safeBays) {
      for (let f = 0; f < 4; f++) {
        const [su0, sv0] = signs[f];
        const [su1, sv1] = signs[(f + 1) % 4];
        _cA
          .copy(_p0)
          .addScaledVector(_uAxis, su0 * halfWidth)
          .addScaledVector(_vAxis, sv0 * halfWidth);
        _cB
          .copy(_p0)
          .addScaledVector(_uAxis, su1 * halfWidth)
          .addScaledVector(_vAxis, sv1 * halfWidth);
        addStrut(parent, mat, disposables, _cA, _cB, braceRadius * 1.25, 6);
      }
    }

    if (b < safeBays) {
      const t1 = (b + 1) / safeBays;
      _p1.copy(pStart).lerp(pEnd, t1);
      for (let f = 0; f < 4; f++) {
        const [su0, sv0] = signs[f];
        const [su1, sv1] = signs[(f + 1) % 4];
        const flip = (b + f) % 2 === 0;
        const fromBase = flip ? _p0 : _p1;
        const toBase = flip ? _p1 : _p0;

        _cA
          .copy(fromBase)
          .addScaledVector(_uAxis, su0 * halfWidth)
          .addScaledVector(_vAxis, sv0 * halfWidth);
        _cB
          .copy(toBase)
          .addScaledVector(_uAxis, su1 * halfWidth)
          .addScaledVector(_vAxis, sv1 * halfWidth);
        addStrut(parent, mat, disposables, _cA, _cB, braceRadius, 6);

        // Opposite cross diagonal for dense pro touring truss look
        _cC
          .copy(toBase)
          .addScaledVector(_uAxis, su0 * halfWidth)
          .addScaledVector(_vAxis, sv0 * halfWidth);
        _cD
          .copy(fromBase)
          .addScaledVector(_uAxis, su1 * halfWidth)
          .addScaledVector(_vAxis, sv1 * halfWidth);
        addStrut(parent, mat, disposables, _cC, _cD, braceRadius * 0.9, 6);
      }
    }
  }
}

function attachTrussHitbox(
  root: THREE.Group,
  blockId: string,
  w: number,
  h: number,
  d: number
): { hitBox: THREE.Mesh; highlightWire: THREE.LineSegments } {
  const hitGeo = new THREE.BoxGeometry(w, h, d);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBox = new THREE.Mesh(hitGeo, hitMat);
  hitBox.position.set(0, h / 2, 0);
  hitBox.userData.blockId = blockId;
  hitBox.userData.excludeFromBounds = true;
  root.add(hitBox);

  const wireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.03, h + 0.03, d + 0.03));
  const wireMat = new THREE.LineBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.95,
  });
  const highlightWire = new THREE.LineSegments(wireGeo, wireMat);
  highlightWire.position.set(0, h / 2, 0);
  highlightWire.visible = false;
  highlightWire.userData.excludeFromBounds = true;
  root.add(highlightWire);

  return { hitBox, highlightWire };
}

// 1. Vertical Tower Pillar (with heavy steel baseplate & outriggers when grounded at gy === 0)
function buildVerticalTowerPillar(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const trussMat = createAluminumTrussMaterial();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.5,
    roughness: 0.45,
  });
  const disposables: Array<{ dispose: () => void }> = [trussMat, steelMat];

  const isBase = data.gy <= 0.05;
  const startY = isBase ? 0.06 : 0.0;

  if (isBase) {
    // Heavy steel baseplate + 4 stabilizing outriggers with leveling pads
    const basePlateGeo = new THREE.BoxGeometry(0.82, 0.055, 0.82);
    const basePlate = new THREE.Mesh(basePlateGeo, steelMat);
    basePlate.position.set(0, 0.028, 0);
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    root.add(basePlate);
    disposables.push(basePlateGeo);

    const footGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.04, 12);
    disposables.push(footGeo);
    for (const [ox, oz] of [
      [-0.48, -0.48],
      [0.48, -0.48],
      [-0.48, 0.48],
      [0.48, 0.48],
    ]) {
      const foot = new THREE.Mesh(footGeo, steelMat);
      foot.position.set(ox, 0.02, oz);
      root.add(foot);
      addStrut(
        root,
        steelMat,
        disposables,
        new THREE.Vector3(ox * 0.45, 0.32, oz * 0.45),
        new THREE.Vector3(ox, 0.04, oz),
        0.022,
        8
      );
      addStrut(
        root,
        steelMat,
        disposables,
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(ox, 0.04, oz),
        0.02,
        8
      );
    }
  }

  buildOpenBoxTrussSpan(
    root,
    trussMat,
    disposables,
    new THREE.Vector3(0, startY, 0),
    new THREE.Vector3(0, 1.0, 0),
    0.24,
    2
  );

  const { hitBox, highlightWire } = attachTrussHitbox(root, data.id, 1, 1, 1);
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
    update() {},
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 2. Horizontal Span Beam (1x, 2x, 4x lengths)
function buildHorizontalSpanBeam(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const len = data.trussLen ?? 1;
  const trussMat = createAluminumTrussMaterial();
  const disposables: Array<{ dispose: () => void }> = [trussMat];

  buildOpenBoxTrussSpan(
    root,
    trussMat,
    disposables,
    new THREE.Vector3(-len / 2, 0.5, 0),
    new THREE.Vector3(len / 2, 0.5, 0),
    0.24,
    len * 2
  );

  const { hitBox, highlightWire } = attachTrussHitbox(root, data.id, len, 1, 1);
  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: len,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update() {},
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 3. 6-Way Corner Junction Cube (Open-frame cube with internal diagonal bracing & 6 coupler rings)
function buildCornerJunctionCube(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const trussMat = createAluminumTrussMaterial();
  const disposables: Array<{ dispose: () => void }> = [trussMat];

  const h = 0.24;
  const cy = 0.5;

  // 12 outer frame chord tubes of the open 6-way cube (outer envelope ±0.272 matches all spans & pillars)
  const corners = [
    new THREE.Vector3(-h, cy - h, -h),
    new THREE.Vector3(h, cy - h, -h),
    new THREE.Vector3(h, cy - h, h),
    new THREE.Vector3(-h, cy - h, h),
    new THREE.Vector3(-h, cy + h, -h),
    new THREE.Vector3(h, cy + h, -h),
    new THREE.Vector3(h, cy + h, h),
    new THREE.Vector3(-h, cy + h, h),
  ];
  const edges: Array<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  for (const [a, b] of edges) {
    addStrut(root, trussMat, disposables, corners[a], corners[b], 0.032, 10);
  }

  // Diagonal bracing bars across all 6 faces
  const faceDiags: Array<[number, number]> = [
    [0, 5], [1, 4], // Back
    [3, 6], [2, 7], // Front
    [1, 6], [2, 5], // Right
    [0, 7], [3, 4], // Left
    [4, 6], [5, 7], // Top
    [0, 2], [1, 3], // Bottom
  ];
  for (const [a, b] of faceDiags) {
    addStrut(root, trussMat, disposables, corners[a], corners[b], 0.014, 6);
  }

  // 6 flush conical spigot coupler collars on the +/-X, +/-Y, +/-Z faces
  const spigotGeo = new THREE.CylinderGeometry(0.022, 0.032, 0.06, 8);
  disposables.push(spigotGeo);
  for (const [sx, sy] of [[-h, -h], [h, -h], [h, h], [-h, h]]) {
    for (const dirSign of [-1, 1]) {
      const mX = new THREE.Mesh(spigotGeo, trussMat);
      mX.rotation.z = Math.PI / 2;
      mX.position.set(dirSign * (h + 0.002), cy + sy, sx);
      mX.userData.excludeFromBounds = true;
      const mY = new THREE.Mesh(spigotGeo, trussMat);
      mY.position.set(sx, cy + dirSign * (h + 0.002), sy);
      mY.userData.excludeFromBounds = true;
      const mZ = new THREE.Mesh(spigotGeo, trussMat);
      mZ.rotation.x = Math.PI / 2;
      mZ.position.set(sx, cy + sy, dirSign * (h + 0.002));
      mZ.userData.excludeFromBounds = true;
      root.add(mX, mY, mZ);
    }
  }

  const { hitBox, highlightWire } = attachTrussHitbox(root, data.id, 1, 1, 1);
  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1,
    boxH: 1,
    boxD: 1,
    setEraserHover(hHover) {
      highlightWire.visible = hHover;
    },
    update() {},
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 4. Curved Circular Arch / Goalpost (4w x 3h x 1d open-frame arch)
function buildCurvedArchTruss(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const trussMat = createAluminumTrussMaterial();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.5,
    roughness: 0.45,
  });
  const disposables: Array<{ dispose: () => void }> = [trussMat, steelMat];

  const halfW = 0.2;
  const radius = 1.65;
  const legTopY = 1.15;

  // Baseplates + vertical legs up to arch springline
  const plateGeo = new THREE.BoxGeometry(0.65, 0.05, 0.65);
  disposables.push(plateGeo);
  for (const sideX of [-radius, radius]) {
    const plate = new THREE.Mesh(plateGeo, steelMat);
    plate.position.set(sideX, 0.025, 0);
    root.add(plate);
    buildOpenBoxTrussSpan(
      root,
      trussMat,
      disposables,
      new THREE.Vector3(sideX, 0.05, 0),
      new THREE.Vector3(sideX, legTopY, 0),
      halfW,
      2,
      0.028,
      0.012
    );
  }

  // Semicircular 4-chord open-frame arch with diagonal cross-bracing
  const SEGS = 10;
  for (let s = 0; s < SEGS; s++) {
    const a0 = Math.PI - (s / SEGS) * Math.PI;
    const a1 = Math.PI - ((s + 1) / SEGS) * Math.PI;

    const rIn = radius - halfW;
    const rOut = radius + halfW;

    const ring0 = [
      new THREE.Vector3(Math.cos(a0) * rIn, legTopY + Math.sin(a0) * rIn, -halfW),
      new THREE.Vector3(Math.cos(a0) * rOut, legTopY + Math.sin(a0) * rOut, -halfW),
      new THREE.Vector3(Math.cos(a0) * rOut, legTopY + Math.sin(a0) * rOut, halfW),
      new THREE.Vector3(Math.cos(a0) * rIn, legTopY + Math.sin(a0) * rIn, halfW),
    ];
    const ring1 = [
      new THREE.Vector3(Math.cos(a1) * rIn, legTopY + Math.sin(a1) * rIn, -halfW),
      new THREE.Vector3(Math.cos(a1) * rOut, legTopY + Math.sin(a1) * rOut, -halfW),
      new THREE.Vector3(Math.cos(a1) * rOut, legTopY + Math.sin(a1) * rOut, halfW),
      new THREE.Vector3(Math.cos(a1) * rIn, legTopY + Math.sin(a1) * rIn, halfW),
    ];

    for (let f = 0; f < 4; f++) {
      // Main curved chord tube
      addStrut(root, trussMat, disposables, ring0[f], ring1[f], 0.028, 8);
      // Cross-bracing diagonals on each face of the curved bay
      const nf = (f + 1) % 4;
      addStrut(root, trussMat, disposables, ring0[f], ring1[nf], 0.012, 6);
      addStrut(root, trussMat, disposables, ring0[nf], ring1[f], 0.012, 6);
    }
  }

  const { hitBox, highlightWire } = attachTrussHitbox(root, data.id, 4, 3, 1);
  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 4,
    boxH: 3,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update() {},
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 5. Pitched Gable Roof Truss (4w x 1.8h x 2d peaked open-frame festival roof + white canopy option)
function buildGableRoofTruss(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const trussMat = createAluminumTrussMaterial();
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.58,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const disposables: Array<{ dispose: () => void }> = [trussMat, canopyMat];

  const halfW = 0.16;
  const eaveY = 0.35;
  const peakY = 1.55;
  const zFront = 0.78;
  const zBack = -0.78;

  // Front & Back peaked gable truss rafters + bottom tie-chord
  for (const zPos of [zFront, zBack]) {
    buildOpenBoxTrussSpan(
      root,
      trussMat,
      disposables,
      new THREE.Vector3(-1.95, eaveY, zPos),
      new THREE.Vector3(0, peakY, zPos),
      halfW,
      3,
      0.024,
      0.011
    );
    buildOpenBoxTrussSpan(
      root,
      trussMat,
      disposables,
      new THREE.Vector3(0, peakY, zPos),
      new THREE.Vector3(1.95, eaveY, zPos),
      halfW,
      3,
      0.024,
      0.011
    );
    // Horizontal bottom tension truss chord
    buildOpenBoxTrussSpan(
      root,
      trussMat,
      disposables,
      new THREE.Vector3(-1.95, eaveY, zPos),
      new THREE.Vector3(1.95, eaveY, zPos),
      halfW * 0.85,
      4,
      0.022,
      0.01
    );
  }

  // 3 Longitudinal purlin trusses connecting front and back gables (left eave, peak ridge, right eave)
  for (const [px, py] of [
    [-1.9, eaveY],
    [0, peakY],
    [1.9, eaveY],
  ]) {
    buildOpenBoxTrussSpan(
      root,
      trussMat,
      disposables,
      new THREE.Vector3(px, py, zBack),
      new THREE.Vector3(px, py, zFront),
      halfW * 0.8,
      2,
      0.022,
      0.01
    );
  }

  // White Tensioned Festival Canopy Option
  if (data.whiteCanopy !== false) {
    const slopeLen = Math.hypot(2.05, peakY - eaveY);
    const slopeAngle = Math.atan2(peakY - eaveY, 2.05);
    const panelGeo = new THREE.BoxGeometry(slopeLen, 0.035, 2.02);
    const leftPanel = new THREE.Mesh(panelGeo, canopyMat);
    leftPanel.position.set(-1.0, (eaveY + peakY) / 2 + 0.17, 0);
    leftPanel.rotation.z = slopeAngle;
    leftPanel.castShadow = true;
    leftPanel.receiveShadow = true;

    const rightPanel = new THREE.Mesh(panelGeo, canopyMat);
    rightPanel.position.set(1.0, (eaveY + peakY) / 2 + 0.17, 0);
    rightPanel.rotation.z = -slopeAngle;
    rightPanel.castShadow = true;
    rightPanel.receiveShadow = true;

    root.add(leftPanel, rightPanel);
    disposables.push(panelGeo);
  }

  const { hitBox, highlightWire } = attachTrussHitbox(root, data.id, 4, 1.8, 2);
  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 4,
    boxH: 1.8,
    boxD: 2,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update() {},
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 6. Speaker Fly-Bar / PA Wing Outrigger (2w x 1h x 1d cantilevered PA arm)
function buildSpeakerFlyBar(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const trussMat = createAluminumTrussMaterial();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.5,
    roughness: 0.45,
  });
  const disposables: Array<{ dispose: () => void }> = [trussMat, steelMat];

  // Rear tower clamp collar on left side (-0.75)
  const clampGeo = new THREE.BoxGeometry(0.14, 0.62, 0.62);
  const clamp = new THREE.Mesh(clampGeo, steelMat);
  clamp.position.set(-0.92, 0.62, 0);
  root.add(clamp);
  disposables.push(clampGeo);

  // Horizontal open-frame cantilever boom extending outward to +0.95
  buildOpenBoxTrussSpan(
    root,
    trussMat,
    disposables,
    new THREE.Vector3(-0.88, 0.62, 0),
    new THREE.Vector3(0.95, 0.62, 0),
    0.2,
    3,
    0.028,
    0.012
  );

  // Top diagonal tie-back tension strut for PA load
  addStrut(
    root,
    trussMat,
    disposables,
    new THREE.Vector3(-0.85, 0.96, 0),
    new THREE.Vector3(0.82, 0.65, 0),
    0.02,
    8
  );

  // Shackle / PA Line Array hang point beneath outer tip (+0.78)
  const shackleGeo = new THREE.TorusGeometry(0.08, 0.022, 8, 16);
  const shackle = new THREE.Mesh(shackleGeo, steelMat);
  shackle.position.set(0.78, 0.34, 0);
  const barGeo = new THREE.BoxGeometry(0.36, 0.06, 0.44);
  const flyFrame = new THREE.Mesh(barGeo, steelMat);
  flyFrame.position.set(0.78, 0.22, 0);
  root.add(shackle, flyFrame);
  disposables.push(shackleGeo, barGeo);

  const { hitBox, highlightWire } = attachTrussHitbox(root, data.id, 2, 1, 1);
  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 2,
    boxH: 1,
    boxD: 1,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update() {},
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createTrussBlockInstance(
  type: TrussSubType,
  data: VoxelBlock
): VoxelBlockInstance {
  switch (type) {
    case 'truss_vertical':
      return buildVerticalTowerPillar(data);
    case 'truss_horizontal':
      return buildHorizontalSpanBeam(data);
    case 'truss_corner':
      return buildCornerJunctionCube(data);
    case 'truss_arch':
      return buildCurvedArchTruss(data);
    case 'truss_gable':
      return buildGableRoofTruss(data);
    case 'truss_flybar':
      return buildSpeakerFlyBar(data);
  }
}
