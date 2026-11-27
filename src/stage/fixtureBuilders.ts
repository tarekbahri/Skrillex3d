import * as THREE from 'three';
import {
  isProLaserType,
  isTrussType,
  type AudioMetrics,
  type BlockType,
  type ConsoleState,
  type LedWallConfig,
  type StageBlockConfig,
  type TrussConfig,
  type VoxelBlock,
} from '../types/stage';
import { createProLaserInstance } from './proLaserBuilders';
import { createAluminumTrussMaterial, createTrussBlockInstance } from './trussBuilders';

// Pre-allocated scratch math helpers (Zero GC in render loop)
const _colorTmp = new THREE.Color();
const _colorTmp2 = new THREE.Color();
const _warmTungsten = new THREE.Color(0xffb454);
const _cryoWhite = new THREE.Color(0xe0f7ff);
const _sparkGold = new THREE.Color(0xffcf56);

export function getBlockDimensions(
  type: BlockType,
  stageCfg?: Partial<StageBlockConfig>,
  ledCfg?: Partial<LedWallConfig>,
  trussCfg?: Partial<TrussConfig>
): { w: number; h: number; d: number } {
  if (type === 'stage_block') {
    const shape = stageCfg?.shape ?? 'cube';
    const w = stageCfg?.scaleW ?? 1;
    const h = stageCfg?.scaleH ?? 1;
    if (shape === 'cylinder') return { w, h, d: w };
    if (shape === 'wedge') return { w, h, d: Math.max(1, w * 0.5) };
    if (shape === 'ramp') return { w, h, d: Math.max(1.4, Math.min(2.4, w * 0.7)) };
    if (shape === 'triangle') return { w, h, d: Math.max(1, w * 0.85) };
    return { w, h, d: 1 };
  }
  if (type === 'led_wall') {
    return {
      w: ledCfg?.width ?? 4,
      h: ledCfg?.height ?? 2,
      d: 0.34,
    };
  }
  if (type === 'truss_horizontal') {
    return { w: trussCfg?.spanLength ?? 1, h: 1, d: 1 };
  }
  if (type === 'truss_arch') {
    return { w: 4, h: 3, d: 1 };
  }
  if (type === 'truss_gable') {
    return { w: 4, h: 1.8, d: 2 };
  }
  if (type === 'truss_flybar') {
    return { w: 2, h: 1, d: 1 };
  }
  if (type === 'stage_roof') {
    return { w: 2, h: 0.85, d: 2 };
  }
  return { w: 1, h: 1, d: 1 };
}

function createVolumetricBeamMaterial(edgePower = 1.85): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00f0ff) },
      uIntensity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float ndotv = abs(dot(normalize(vNormal), viewDir));
        float edgeFade = pow(ndotv, ${edgePower.toFixed(2)});
        float lenFade = smoothstep(0.0, 0.78, vUv.y) * (0.3 + 0.7 * vUv.y);
        float alpha = edgeFade * lenFade * uIntensity;
        gl_FragColor = vec4(uColor * (1.2 + uIntensity * 0.9), clamp(alpha, 0.0, 0.88));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createLedWallShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x00f0ff) },
      uColorB: { value: new THREE.Color(0x0066ff) },
      uBass: { value: 0 },
      uMid: { value: 0 },
      uHigh: { value: 0 },
      uDimmer: { value: 0.9 },
      uPower: { value: 0.0 },
      uHasMedia: { value: 0.0 },
      uMediaTex: { value: null },
      uAspect: { value: 2.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uBass;
      uniform float uMid;
      uniform float uHigh;
      uniform float uDimmer;
      uniform float uPower;
      uniform float uHasMedia;
      uniform sampler2D uMediaTex;
      uniform float uAspect;
      varying vec2 vUv;

      void main() {
        // Completely off matte dark LED tile when Master Power is OFF
        if (uPower <= 0.01) {
          gl_FragColor = vec4(0.024, 0.024, 0.03, 1.0);
          return;
        }

        vec2 uv = vUv;
        vec2 grid = fract(uv * vec2(18.0 * max(1.0, uAspect * 0.5), 18.0));
        float pixelMask = mix(0.65, 1.0, step(0.12, grid.x) * step(0.12, grid.y));

        vec3 finalCol;
        if (uHasMedia > 0.5) {
          vec4 texCol = texture2D(uMediaTex, uv);
          float boost = (0.85 + uBass * 0.45) * uDimmer * uPower;
          finalCol = texCol.rgb * pixelMask * boost;
        } else {
          float col = floor(uv.x * 12.0) / 12.0;
          float wave = 0.25 + 0.35 * sin(col * 12.0 + uTime * 3.0) * (0.4 + uMid);
          float eqHeight = clamp(wave + uBass * 0.55, 0.1, 0.95);
          float eqBar = smoothstep(eqHeight, eqHeight - 0.05, uv.y);

          float dist = length((uv - 0.5) * vec2(uAspect * 0.5, 1.0));
          float rings = sin(dist * 10.0 - uTime * (3.0 + uBass * 4.0)) * 0.5 + 0.5;
          float pulseRing = smoothstep(0.6, 0.96, rings) * (0.35 + uHigh * 0.85);

          vec3 baseCol = mix(uColorB, uColorA, uv.y * 0.7 + rings * 0.3);
          float lum = (eqBar * 0.75 + pulseRing * 0.65 + 0.08) * pixelMask * uDimmer * uPower;
          finalCol = baseCol * lum * (1.1 + uBass * 0.75);
        }

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

// Matte dark stage surfaces (#0a0a0c / #121215) + Visible Silver/White Aluminum truss (#f8fafc), ZERO emissive
function createMatteConcertMaterials() {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x121215,
    roughness: 0.84,
    metalness: 0.16,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0c,
    roughness: 0.9,
    metalness: 0.08,
  });
  const trussMat = createAluminumTrussMaterial();
  return { bodyMat, darkMat, trussMat };
}

export interface VoxelBlockInstance {
  data: VoxelBlock;
  root: THREE.Group;
  hitBox: THREE.Mesh;
  highlightWire: THREE.LineSegments;
  boxW: number;
  boxH: number;
  boxD: number;
  update: (
    time: number,
    delta: number,
    consoleState: ConsoleState,
    audio: AudioMetrics,
    primaryColor: THREE.Color,
    secondaryColor: THREE.Color,
    index: number,
    totalOfType: number,
    ledTexture: THREE.Texture | null,
    useLedMedia: boolean
  ) => void;
  setEraserHover: (hovered: boolean) => void;
  dispose: () => void;
}

const _boundsChildBox = new THREE.Box3();

function visitSolidMeshes(obj: THREE.Object3D, outBox: THREE.Box3) {
  if (obj.userData?.excludeFromBounds === true) return;
  if ((obj as THREE.Mesh).isMesh) {
    const mesh = obj as THREE.Mesh;
    const mat = mesh.material;
    const isAdditive = Array.isArray(mat)
      ? mat.length > 0 && mat.every((m) => m.blending === THREE.AdditiveBlending)
      : mat?.blending === THREE.AdditiveBlending;
    if (!isAdditive) {
      _boundsChildBox.setFromObject(mesh);
      outBox.union(_boundsChildBox);
    }
  }
  const children = obj.children;
  for (let i = 0; i < children.length; i++) {
    visitSolidMeshes(children[i], outBox);
  }
}

export function computeSolidWorldBox(
  root: THREE.Object3D,
  outBox: THREE.Box3 = new THREE.Box3()
): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  outBox.makeEmpty();
  visitSolidMeshes(root, outBox);
  if (outBox.isEmpty()) {
    outBox.setFromObject(root);
  }
  return outBox;
}

function attachCustomHitbox(
  root: THREE.Group,
  blockId: string,
  w: number,
  h: number,
  d: number
): {
  hitBox: THREE.Mesh;
  highlightWire: THREE.LineSegments;
} {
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

// 1. Custom Stage Deck / Block (5 Shapes: Cube, Wedge, Ramp, Cylinder, Triangle; Custom W & H)
function buildStageBlock(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const shape = data.shape ?? 'cube';
  const { w, h, d } = getBlockDimensions('stage_block', {
    shape,
    scaleW: data.scaleW ?? 1,
    scaleH: data.scaleH ?? 1,
  });

  const { bodyMat, darkMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat];

  if (shape === 'cube') {
    const baseGeo = new THREE.BoxGeometry(w - 0.02, h, d - 0.02);
    const base = new THREE.Mesh(baseGeo, darkMat);
    base.position.set(0, h / 2, 0);
    base.castShadow = true;
    base.receiveShadow = true;

    const topGeo = new THREE.BoxGeometry(w, Math.min(0.08, h * 0.2), d);
    const top = new THREE.Mesh(topGeo, bodyMat);
    top.position.set(0, h - Math.min(0.04, h * 0.1), 0);
    top.receiveShadow = true;
    root.add(base, top);
    disposables.push(baseGeo, topGeo);
  } else if (shape === 'cylinder') {
    const r = w * 0.49;
    const cylGeo = new THREE.CylinderGeometry(r, r, h, 28);
    const cyl = new THREE.Mesh(cylGeo, darkMat);
    cyl.position.set(0, h / 2, 0);
    cyl.castShadow = true;
    cyl.receiveShadow = true;

    const capGeo = new THREE.CylinderGeometry(r + 0.01, r + 0.01, Math.min(0.07, h * 0.18), 28);
    const cap = new THREE.Mesh(capGeo, bodyMat);
    cap.position.set(0, h - Math.min(0.035, h * 0.09), 0);
    cap.receiveShadow = true;
    root.add(cyl, cap);
    disposables.push(cylGeo, capGeo);
  } else if (shape === 'wedge') {
    // Curved stage apron wedge extruded cleanly along Y
    const s = new THREE.Shape();
    const hw = w / 2;
    const hd = d / 2;
    s.moveTo(-hw, -hd);
    s.lineTo(hw, -hd);
    s.quadraticCurveTo(hw * 0.65, hd, 0, hd);
    s.quadraticCurveTo(-hw * 0.65, hd, -hw, -hd);

    const extGeo = new THREE.ExtrudeGeometry(s, {
      depth: h,
      bevelEnabled: false,
      curveSegments: 18,
    });
    extGeo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(extGeo, bodyMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    disposables.push(extGeo);
  } else if (shape === 'triangle') {
    const s = new THREE.Shape();
    const hw = w / 2;
    const hd = d / 2;
    s.moveTo(-hw, -hd);
    s.lineTo(hw, -hd);
    s.lineTo(0, hd);
    s.closePath();

    const extGeo = new THREE.ExtrudeGeometry(s, {
      depth: h,
      bevelEnabled: false,
    });
    extGeo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(extGeo, bodyMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    disposables.push(extGeo);
  } else if (shape === 'ramp') {
    // Stepped concert staircase / ramp rising from +Z (front) up toward -Z (back)
    const steps = h <= 0.6 ? 3 : h <= 1.2 ? 4 : 6;
    const stepH = h / steps;
    const stepD = d / steps;
    for (let i = 0; i < steps; i++) {
      const curH = stepH * (i + 1);
      const geo = new THREE.BoxGeometry(w - 0.02, curH, stepD + 0.01);
      const stepMesh = new THREE.Mesh(geo, i % 2 === 0 ? darkMat : bodyMat);
      stepMesh.position.set(0, curH / 2, d / 2 - stepD * (i + 0.5));
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      root.add(stepMesh);
      disposables.push(geo);
    }
  }

  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, w, h, d);
  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: w,
    boxH: h,
    boxD: d,
    setEraserHover(hovered) {
      highlightWire.visible = hovered;
    },
    update() {},
    dispose() {
      for (const dItem of disposables) dItem.dispose();
    },
  };
}

// 2. Dynamic Resizable LED Video Wall (Supports VJ Shader & MP4/WebM/Image Texture, OFF when !masterPower)
function buildLedWall(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { w, h, d } = getBlockDimensions('led_wall', undefined, {
    width: data.ledW ?? 4,
    height: data.ledH ?? 2,
  });

  const { bodyMat, darkMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat];

  // Matte dark rear touring frame & rigging spine
  const cabGeo = new THREE.BoxGeometry(w, h, 0.24);
  const cab = new THREE.Mesh(cabGeo, darkMat);
  cab.position.set(0, h / 2, -0.03);
  cab.castShadow = true;
  cab.receiveShadow = true;
  root.add(cab);

  const spineGeo = new THREE.BoxGeometry(0.14, h * 0.94, 0.14);
  const spineCount = Math.max(2, Math.round(w / 2));
  for (let i = 0; i < spineCount; i++) {
    const sx = spineCount === 1 ? 0 : -w * 0.4 + (i / (spineCount - 1)) * (w * 0.8);
    const sp = new THREE.Mesh(spineGeo, bodyMat);
    sp.position.set(sx, h / 2, -0.17);
    root.add(sp);
  }

  const scrGeo = new THREE.PlaneGeometry(w - 0.08, h - 0.08);
  const scrMat = createLedWallShaderMaterial();
  scrMat.uniforms.uAspect.value = w / Math.max(1, h);
  const scr = new THREE.Mesh(scrGeo, scrMat);
  scr.position.set(0, h / 2, 0.095);
  root.add(scr);

  // Real subtle fill light emitted forward onto the dark stage ONLY when Power ON
  const wallLight = new THREE.PointLight(0x00f0ff, 0, Math.max(8, w * 2.2), 1.6);
  wallLight.position.set(0, h / 2, 1.4);
  root.add(wallLight);

  disposables.push(cabGeo, spineGeo, scrGeo, scrMat);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, w, h, d);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: w,
    boxH: h,
    boxD: d,
    setEraserHover(hovered) {
      highlightWire.visible = hovered;
    },
    update(time, _d, consoleState, audio, primaryColor, secondaryColor, _i, _t, ledTex, useLedMedia) {
      const powerOn = consoleState.masterPower;
      scrMat.uniforms.uPower.value = powerOn ? 1.0 : 0.0;
      scrMat.uniforms.uTime.value = time * (consoleState.bpm / 120);
      scrMat.uniforms.uColorA.value.copy(primaryColor);
      scrMat.uniforms.uColorB.value.copy(secondaryColor);
      scrMat.uniforms.uBass.value = audio.bass;
      scrMat.uniforms.uMid.value = audio.mid;
      scrMat.uniforms.uHigh.value = audio.high;
      scrMat.uniforms.uDimmer.value = consoleState.masterDimmer;

      if (useLedMedia && ledTex) {
        scrMat.uniforms.uHasMedia.value = 1.0;
        scrMat.uniforms.uMediaTex.value = ledTex;
      } else {
        scrMat.uniforms.uHasMedia.value = 0.0;
      }

      if (!powerOn || consoleState.masterDimmer <= 0.01) {
        wallLight.intensity = 0;
      } else {
        wallLight.color.copy(primaryColor);
        wallLight.intensity = (2.5 + audio.bass * 6.0) * consoleState.masterDimmer;
      }
    },
    dispose() {
      for (const dItem of disposables) dItem.dispose();
    },
  };
}

// 3-5. 6 Open-Frame Aluminum Box-Truss Types delegated to trussBuilders.ts

// 6. Chain Hoist Motor
function buildChainHoist(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  const motorGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.42, 14);
  motorGeo.rotateZ(Math.PI / 2);
  const motor = new THREE.Mesh(motorGeo, darkMat);
  motor.position.set(0, 0.45, 0);
  motor.castShadow = true;

  const capGeo = new THREE.BoxGeometry(0.46, 0.24, 0.24);
  const cap = new THREE.Mesh(capGeo, bodyMat);
  cap.position.set(0, 0.45, 0);

  const chainGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.55, 8);
  const chain = new THREE.Mesh(chainGeo, trussMat);
  chain.position.set(0, 0.72, 0);

  const hookGeo = new THREE.TorusGeometry(0.08, 0.022, 8, 14, Math.PI * 1.4);
  const hook = new THREE.Mesh(hookGeo, trussMat);
  hook.position.set(0, 0.16, 0);

  root.add(motor, cap, chain, hook);
  disposables.push(motorGeo, capGeo, chainGeo, hookGeo);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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

// 7. Stage Roof Canopy (2x0.85x2 matte black concert roof)
function buildStageRoof(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  // Outer perimeter roof truss frame
  const railGeo = new THREE.BoxGeometry(2.0, 0.16, 0.16);
  for (const zOff of [-0.9, 0.9]) {
    const r = new THREE.Mesh(railGeo, trussMat);
    r.position.set(0, 0.12, zOff);
    root.add(r);
  }
  const sideRailGeo = new THREE.BoxGeometry(0.16, 0.16, 1.96);
  for (const xOff of [-0.9, 0.9]) {
    const r = new THREE.Mesh(sideRailGeo, trussMat);
    r.position.set(xOff, 0.12, 0);
    root.add(r);
  }

  // Pitched dark matte vinyl roof canopy panels
  const panelGeo = new THREE.BoxGeometry(2.02, 0.08, 1.08);
  const frontPanel = new THREE.Mesh(panelGeo, darkMat);
  frontPanel.position.set(0, 0.56, 0.48);
  frontPanel.rotation.x = 0.28;
  frontPanel.castShadow = true;
  frontPanel.receiveShadow = true;

  const backPanel = new THREE.Mesh(panelGeo, bodyMat);
  backPanel.position.set(0, 0.56, -0.48);
  backPanel.rotation.x = -0.28;
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;

  root.add(frontPanel, backPanel);
  disposables.push(railGeo, sideRailGeo, panelGeo);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 2, 0.85, 2);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 2,
    boxH: 0.85,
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

// 8. Line Array Speaker Hang (curved 4-element PA cluster)
function buildLineArray(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  const bumperGeo = new THREE.BoxGeometry(0.76, 0.06, 0.52);
  const bumper = new THREE.Mesh(bumperGeo, trussMat);
  bumper.position.set(0, 0.95, 0);
  root.add(bumper);

  const cabGeo = new THREE.BoxGeometry(0.72, 0.17, 0.42);
  const grilleGeo = new THREE.BoxGeometry(0.68, 0.14, 0.04);
  for (let i = 0; i < 4; i++) {
    const cab = new THREE.Mesh(cabGeo, darkMat);
    const angle = i * 0.11;
    cab.position.set(0, 0.78 - i * 0.19, 0.02 + Math.sin(angle) * 0.08);
    cab.rotation.x = angle;
    cab.castShadow = true;
    const gr = new THREE.Mesh(grilleGeo, bodyMat);
    gr.position.set(0, 0, 0.21);
    cab.add(gr);
    root.add(cab);
  }

  disposables.push(bumperGeo, cabGeo, grilleGeo);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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

// 9. Dual 18" Subwoofer
function buildSubwoofer(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  const cabGeo = new THREE.BoxGeometry(0.94, 0.94, 0.88);
  const cab = new THREE.Mesh(cabGeo, darkMat);
  cab.position.set(0, 0.47, 0);
  cab.castShadow = true;
  cab.receiveShadow = true;
  root.add(cab);

  const coneGeo = new THREE.CylinderGeometry(0.19, 0.11, 0.07, 18);
  const capGeo = new THREE.SphereGeometry(0.065, 10, 8);
  const cones: THREE.Mesh[] = [];
  for (const dy of [0.27, 0.67]) {
    const c = new THREE.Mesh(coneGeo, bodyMat);
    c.rotation.x = Math.PI / 2;
    c.position.set(0, dy, 0.42);
    const cap = new THREE.Mesh(capGeo, trussMat);
    cap.position.set(0, 0.025, 0);
    c.add(cap);
    root.add(c);
    cones.push(c);
  }

  disposables.push(cabGeo, coneGeo, capGeo);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(_t, _d, consoleState, audio) {
      const exc = consoleState.masterPower ? (audio.bass * 0.055 + audio.beatPulse * 0.03) : 0;
      for (const c of cones) c.position.z = 0.42 + exc;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 10. Stage Monitor Wedge
function buildMonitorWedge(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat];

  const wedgeGeo = new THREE.BoxGeometry(0.76, 0.34, 0.54);
  const wedge = new THREE.Mesh(wedgeGeo, darkMat);
  wedge.position.set(0, 0.19, 0);
  wedge.rotation.x = -0.45;
  wedge.castShadow = true;
  wedge.receiveShadow = true;

  const grilleGeo = new THREE.BoxGeometry(0.68, 0.04, 0.46);
  const grille = new THREE.Mesh(grilleGeo, bodyMat);
  grille.position.set(0, 0.17, 0);
  wedge.add(grille);

  root.add(wedge);
  disposables.push(wedgeGeo, grilleGeo);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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

// 11. Pro DJ Booth (CDJs + Club Mixer, lights OFF until Power ON)
function buildDjDeck(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  const deskGeo = new THREE.BoxGeometry(0.96, 0.82, 0.78);
  const desk = new THREE.Mesh(deskGeo, darkMat);
  desk.position.set(0, 0.41, 0);
  desk.castShadow = true;
  desk.receiveShadow = true;
  root.add(desk);

  const fasciaMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0c,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.7,
  });
  const fasciaGeo = new THREE.PlaneGeometry(0.84, 0.6);
  const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
  fascia.position.set(0, 0.42, 0.395);
  root.add(fascia);

  // Two Pro CDJ players + center 4-channel club mixer
  const cdjBodyGeo = new THREE.BoxGeometry(0.26, 0.05, 0.34);
  const platterGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.025, 20);
  const platterMat = new THREE.MeshStandardMaterial({
    color: 0x121215,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.5,
  });
  for (const dx of [-0.3, 0.3]) {
    const cdj = new THREE.Mesh(cdjBodyGeo, bodyMat);
    cdj.position.set(dx, 0.845, 0);
    const platter = new THREE.Mesh(platterGeo, platterMat);
    platter.position.set(dx, 0.88, 0.04);
    root.add(cdj, platter);
  }
  const mixer = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.36), trussMat);
  mixer.position.set(0, 0.85, 0);
  root.add(mixer);

  disposables.push(deskGeo, fasciaMat, fasciaGeo, cdjBodyGeo, platterGeo, platterMat, mixer.geometry);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(_t, _d, consoleState, audio, primaryColor, secondaryColor) {
      if (!consoleState.masterPower || consoleState.masterDimmer <= 0.01) {
        fasciaMat.color.setHex(0x0a0a0c);
        fasciaMat.emissive.setHex(0x000000);
        fasciaMat.emissiveIntensity = 0;
        platterMat.color.setHex(0x121215);
        platterMat.emissive.setHex(0x000000);
        platterMat.emissiveIntensity = 0;
        return;
      }
      fasciaMat.color.copy(primaryColor);
      fasciaMat.emissive.copy(primaryColor);
      fasciaMat.emissiveIntensity = (0.45 + audio.bass * 1.8) * consoleState.masterDimmer;
      platterMat.color.copy(secondaryColor);
      platterMat.emissive.copy(secondaryColor);
      platterMat.emissiveIntensity = (0.55 + audio.high * 1.4) * consoleState.masterDimmer;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 12. Pro Laser Hardware Lineup delegated to proLaserBuilders.ts

// 13 & 14. Beam Moving Head (sharp narrow beam) & Wash Moving Head (wide soft glow)
function buildMovingHead(data: VoxelBlock, variant: 'beam' | 'wash'): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat];

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.42), darkMat);
  base.position.set(0, 0.07, 0);
  root.add(base);

  const panPivot = new THREE.Group();
  panPivot.position.set(0, 0.14, 0);
  root.add(panPivot);

  const yokeCross = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.18), bodyMat);
  yokeCross.position.set(0, 0.03, 0);
  panPivot.add(yokeCross);

  const armGeo = new THREE.BoxGeometry(0.07, 0.36, 0.15);
  const armL = new THREE.Mesh(armGeo, bodyMat);
  armL.position.set(-0.2, 0.22, 0);
  const armR = new THREE.Mesh(armGeo, bodyMat);
  armR.position.set(0.2, 0.22, 0);
  panPivot.add(armL, armR);

  const tiltPivot = new THREE.Group();
  tiltPivot.position.set(0, 0.34, 0);
  panPivot.add(tiltPivot);

  const headRadius = variant === 'wash' ? 0.18 : 0.13;
  const headDrum = new THREE.Mesh(new THREE.CylinderGeometry(headRadius, headRadius * 1.05, 0.34, 16), bodyMat);
  tiltPivot.add(headDrum);

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0c,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const lensMesh = new THREE.Mesh(new THREE.CircleGeometry(headRadius * 0.84, 20), lensMat);
  lensMesh.rotation.x = -Math.PI / 2;
  lensMesh.position.set(0, 0.175, 0);
  tiltPivot.add(lensMesh);

  const coneLen = variant === 'wash' ? 14.0 : 18.0;
  const topRadius = variant === 'wash' ? 3.2 : 0.85;
  const bottomRadius = variant === 'wash' ? 0.16 : 0.1;
  const coneGeo = new THREE.CylinderGeometry(topRadius, bottomRadius, coneLen, 24, 1, true);
  coneGeo.translate(0, coneLen / 2, 0);
  const beamMat = createVolumetricBeamMaterial(variant === 'wash' ? 1.45 : 2.1);
  const beamCone = new THREE.Mesh(coneGeo, beamMat);
  beamCone.position.set(0, 0.18, 0);
  beamCone.frustumCulled = false;
  beamCone.visible = false;
  beamCone.userData.excludeFromBounds = true;
  tiltPivot.add(beamCone);

  const spotAngle = variant === 'wash' ? Math.PI / 4.2 : Math.PI / 13;
  const spotLight = new THREE.SpotLight(0x00f0ff, 0, 30, spotAngle, variant === 'wash' ? 0.85 : 0.38, 1.35);
  spotLight.position.set(0, 0.2, 0);
  spotLight.userData.excludeFromBounds = true;
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 8, 0);
  spotTarget.userData.excludeFromBounds = true;
  tiltPivot.add(spotLight, spotTarget);
  spotLight.target = spotTarget;

  disposables.push(
    base.geometry,
    yokeCross.geometry,
    armGeo,
    headDrum.geometry,
    lensMat,
    lensMesh.geometry,
    coneGeo,
    beamMat
  );

  let currentPan = 0;
  let currentTilt = 0.65;
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(time, delta, consoleState, audio, primaryColor, secondaryColor, index, totalOfType) {
      if (!consoleState.masterPower || consoleState.masterDimmer <= 0.01) {
        beamCone.visible = false;
        beamMat.uniforms.uIntensity.value = 0;
        lensMat.color.setHex(0x0a0a0c);
        lensMat.emissive.setHex(0x000000);
        lensMat.emissiveIntensity = 0;
        spotLight.intensity = 0;
        return;
      }

      const preset = consoleState.movementPreset;
      const dimmer = consoleState.masterDimmer;
      const speed = (consoleState.bpm / 120) * (1 + audio.mid * 0.95);
      const t = time * speed;
      const phase = (index / Math.max(1, totalOfType)) * Math.PI * 2;
      const symSign = index % 2 === 0 ? 1 : -1;

      let targetPan = 0;
      let targetTilt = 0.72;
      let strobeMult = 1.0;

      if (preset === 'sweep') {
        targetPan = Math.sin(t * 1.15 + symSign * 0.2) * 0.9 * symSign;
        targetTilt = 0.75 + Math.cos(t * 1.15) * 0.45;
      } else if (preset === 'circle') {
        targetPan = Math.cos(t * 1.4 + phase) * 0.8;
        targetTilt = 0.7 + Math.sin(t * 1.4 + phase) * 0.45;
      } else if (preset === 'tilt_wave') {
        targetPan = (index - (totalOfType - 1) / 2) * 0.16;
        targetTilt = 0.68 + Math.sin(t * 2.4 + index * 0.85) * 0.65;
      } else if (preset === 'strobe_blast') {
        const step = Math.floor(t * 3.5);
        targetPan = (((step * 17 + index * 7) % 11) / 11 - 0.5) * 1.4;
        targetTilt = 0.55 + (((step * 13 + index * 5) % 9) / 9) * 0.8;
        const gate = Math.sin(time * (18 + consoleState.bpm * 0.22) + index * 0.6);
        strobeMult = gate > 0.05 || audio.bass > 0.62 ? 1.65 : 0.04;
      } else if (preset === 'center_focus') {
        targetPan = -data.gx * 0.12;
        targetTilt = 0.65 + Math.sin(t * 1.3) * 0.1;
      }

      if (data.gy >= 3) {
        targetTilt = Math.PI - targetTilt * 0.55;
      }
      if (audio.beatPulse > 0.72) strobeMult *= 1.4;

      currentPan = THREE.MathUtils.damp(currentPan, targetPan, 8.5, delta);
      currentTilt = THREE.MathUtils.damp(currentTilt, targetTilt, 8.5, delta);
      panPivot.rotation.y = currentPan;
      tiltPivot.rotation.x = currentTilt;

      if (consoleState.colorPalette === 'rainbow') {
        const hue = (((time * 0.15 + index * 0.14 + audio.high * 0.2) % 1) + 1) % 1;
        _colorTmp.setHSL(hue, 0.95, 0.55);
      } else {
        _colorTmp.copy(index % 2 === 0 ? primaryColor : secondaryColor);
      }

      const audioIntensity = 1 + audio.bass * 0.85 + audio.high * 0.45;
      const finalDim = Math.max(0, dimmer * strobeMult);

      beamCone.visible = finalDim > 0.02;
      beamMat.uniforms.uColor.value.copy(_colorTmp);
      beamMat.uniforms.uIntensity.value = Math.min(0.88, (variant === 'wash' ? 0.24 : 0.42) * finalDim * audioIntensity);
      lensMat.color.copy(_colorTmp);
      lensMat.emissive.copy(_colorTmp);
      lensMat.emissiveIntensity = 2.4 * finalDim * audioIntensity + 0.1;
      spotLight.color.copy(_colorTmp);
      spotLight.intensity = (variant === 'wash' ? 38 : 48) * finalDim * audioIntensity;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 15. Audience Blinder (4-cell warm tungsten parabolic array)
function buildBlinder(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat];

  const frameGeo = new THREE.BoxGeometry(0.86, 0.86, 0.24);
  const frame = new THREE.Mesh(frameGeo, darkMat);
  frame.position.set(0, 0.5, 0);
  frame.castShadow = true;
  root.add(frame);

  const cellMat = new THREE.MeshStandardMaterial({
    color: 0x15120f,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.35,
  });
  const podGeo = new THREE.CylinderGeometry(0.14, 0.1, 0.08, 14);
  podGeo.rotateX(Math.PI / 2);
  for (const [cx, cy] of [[-0.2, 0.3], [0.2, 0.3], [-0.2, 0.7], [0.2, 0.7]]) {
    const pod = new THREE.Mesh(podGeo, cellMat);
    pod.position.set(cx, cy, 0.12);
    root.add(pod);
  }

  const blinderLight = new THREE.SpotLight(0xffb454, 0, 26, Math.PI / 2.6, 0.85, 1.3);
  blinderLight.position.set(0, 0.5, 0.22);
  const tgt = new THREE.Object3D();
  tgt.position.set(0, 0.4, 8);
  root.add(blinderLight, tgt);
  blinderLight.target = tgt;

  disposables.push(frameGeo, cellMat, podGeo);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(time, _d, consoleState, audio, _p, _s, index) {
      if (!consoleState.masterPower || consoleState.masterDimmer <= 0.01) {
        cellMat.color.setHex(0x15120f);
        cellMat.emissive.setHex(0x000000);
        cellMat.emissiveIntensity = 0;
        blinderLight.intensity = 0;
        return;
      }

      const isStrobe = consoleState.movementPreset === 'strobe_blast';
      const pulse = isStrobe
        ? Math.sin(time * 22 + index) > 0 ? 1.5 : 0.1
        : 0.45 + audio.beatPulse * 1.4 + audio.bass * 0.8;
      const lvl = pulse * consoleState.masterDimmer;

      cellMat.color.copy(_warmTungsten);
      cellMat.emissive.copy(_warmTungsten);
      cellMat.emissiveIntensity = 2.8 * lvl;
      blinderLight.intensity = 42 * lvl;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 16. CO2 Cryo Jet
function buildCryoJet(data: VoxelBlock, glowTex: THREE.Texture): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.44), darkMat);
  base.position.set(0, 0.07, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.44, 12), trussMat);
  barrel.position.set(0, 0.34, 0);
  root.add(base, barrel);

  const plumes: Array<{ sp: THREE.Sprite; mat: THREE.SpriteMaterial; phase: number; dx: number; dz: number }> = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xe0f7ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.frustumCulled = false;
    root.add(sp);
    disposables.push(mat);
    plumes.push({ sp, mat, phase: i / 16, dx: (Math.sin(i * 3.1) * 0.28), dz: (Math.cos(i * 2.3) * 0.28) });
  }

  disposables.push(base.geometry, barrel.geometry);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(time, _d, consoleState, audio, primaryColor, _s, idx) {
      if (!consoleState.masterPower || consoleState.masterDimmer <= 0.01) {
        for (const p of plumes) p.sp.visible = false;
        return;
      }
      const burst = Math.max(0.25, audio.beatPulse * 1.1 + audio.bass * 0.9);
      const speed = 1.6 + audio.bass * 1.2;
      for (let i = 0; i < plumes.length; i++) {
        const p = plumes[i];
        p.sp.visible = true;
        const age = (time * speed + p.phase + idx * 0.13) % 1;
        p.sp.position.set(p.dx * age, 0.56 + age * (4.6 + burst * 1.5), p.dz * age);
        const sc = 0.28 + age * 1.85;
        p.sp.scale.set(sc, sc * 1.35, 1);
        p.mat.color.copy(_cryoWhite).lerp(primaryColor, 0.25);
        p.mat.opacity = Math.sin(age * Math.PI) * 0.42 * burst * consoleState.masterDimmer;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 17. Cold Spark Fountain
function buildSparkFountain(data: VoxelBlock, glowTex: THREE.Texture): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat];

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.46), darkMat);
  box.position.set(0, 0.18, 0);
  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 14), bodyMat);
  chute.position.set(0, 0.38, 0);
  root.add(box, chute);

  const sparkLight = new THREE.PointLight(0xffcf56, 0, 9, 1.8);
  sparkLight.position.set(0, 1.2, 0);
  root.add(sparkLight);

  const sparks: Array<{ sp: THREE.Sprite; mat: THREE.SpriteMaterial; phase: number; vx: number; vz: number }> = [];
  for (let i = 0; i < 22; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffcf56,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.frustumCulled = false;
    root.add(sp);
    disposables.push(mat);
    sparks.push({
      sp,
      mat,
      phase: i / 22,
      vx: Math.sin(i * 4.7) * 0.42,
      vz: Math.cos(i * 3.9) * 0.42,
    });
  }

  disposables.push(box.geometry, chute.geometry);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(time, _d, consoleState, audio, _p, _s, idx) {
      if (!consoleState.masterPower || consoleState.masterDimmer <= 0.01) {
        sparkLight.intensity = 0;
        for (const s of sparks) s.sp.visible = false;
        return;
      }

      const heightBoost = 2.6 + audio.bass * 1.4 + audio.beatPulse * 0.9;
      sparkLight.intensity = (6 + audio.bass * 8) * consoleState.masterDimmer;

      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.sp.visible = true;
        const age = (time * 1.45 + s.phase + idx * 0.17) % 1;
        const arcY = 0.42 + (age * (1.4 - age * 0.45)) * heightBoost;
        s.sp.position.set(s.vx * age, arcY, s.vz * age);
        const sc = (0.12 + (1 - age) * 0.16) * (0.9 + audio.high * 0.4);
        s.sp.scale.set(sc, sc * 1.8, 1);
        s.mat.color.copy(_sparkGold);
        s.mat.opacity = (1 - age) * 0.95 * consoleState.masterDimmer;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// 18. Haze Machine (OFF when !masterPower)
function buildHazeMachine(data: VoxelBlock, glowTexture: THREE.Texture): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.y = data.rotY;

  const { bodyMat, darkMat, trussMat } = createMatteConcertMaterials();
  const disposables: Array<{ dispose: () => void }> = [bodyMat, darkMat, trussMat];

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.74), darkMat);
  tank.position.set(0, 0.21, 0);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.24, 14), trussMat);
  nozzle.position.set(0, 0.42, 0.28);
  nozzle.rotation.x = Math.PI / 4;
  root.add(tank, nozzle);

  const puffs: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; phase: number; driftX: number }> = [];
  for (let i = 0; i < 14; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0x94a3b8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.frustumCulled = false;
    root.add(sprite);
    disposables.push(mat);
    puffs.push({ sprite, mat, phase: i / 14, driftX: Math.sin(i * 2.1) * 0.45 });
  }

  disposables.push(tank.geometry, nozzle.geometry);
  const { hitBox, highlightWire } = attachCustomHitbox(root, data.id, 1, 1, 1);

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
    update(time, _delta, consoleState, audio, primaryColor, _sec, index) {
      if (!consoleState.masterPower || consoleState.masterDimmer <= 0.01) {
        for (const p of puffs) p.sprite.visible = false;
        return;
      }
      const dimmer = consoleState.masterDimmer;
      const speed = 0.28 + audio.bass * 0.45 + (consoleState.bpm / 120) * 0.15;
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        p.sprite.visible = true;
        const age = (time * speed + p.phase + index * 0.2) % 1;
        p.sprite.position.set(
          Math.sin(time * 1.1 + i) * 0.25 * age + p.driftX * age,
          0.48 + age * (3.2 + audio.bass * 1.4),
          0.35 + age * 1.25
        );
        const sc = 0.55 + age * (2.6 + audio.bass * 1.2);
        p.sprite.scale.set(sc, sc, 1);
        p.mat.color.copy(primaryColor).lerp(_colorTmp2.setHex(0xcbd5e1), 0.55);
        p.mat.opacity = Math.sin(age * Math.PI) * (0.1 + audio.bass * 0.22) * Math.max(0.2, dimmer);
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createVoxelBlockInstance(
  data: VoxelBlock,
  glowTexture: THREE.Texture
): VoxelBlockInstance {
  if (isTrussType(data.type)) {
    return createTrussBlockInstance(data.type, data);
  }
  switch (data.type) {
    case 'stage_block':
      return buildStageBlock(data);
    case 'led_wall':
      return buildLedWall(data);
    case 'chain_hoist':
      return buildChainHoist(data);
    case 'stage_roof':
      return buildStageRoof(data);
    case 'line_array':
      return buildLineArray(data);
    case 'subwoofer':
      return buildSubwoofer(data);
    case 'monitor_wedge':
      return buildMonitorWedge(data);
    case 'dj_deck':
      return buildDjDeck(data);
    case 'beam_mover':
      return buildMovingHead(data, 'beam');
    case 'wash_mover':
      return buildMovingHead(data, 'wash');
    case 'blinder':
      return buildBlinder(data);
    case 'cryo_jet':
      return buildCryoJet(data, glowTexture);
    case 'spark_fountain':
      return buildSparkFountain(data, glowTexture);
    case 'haze_machine':
      return buildHazeMachine(data, glowTexture);
    default:
      if (isProLaserType(data.type)) {
        return createProLaserInstance(data.type, data);
      }
      return createProLaserInstance('kvant_spectrum', data);
  }
}

// Semi-transparent 3D Ghost Preview reflecting exact solid Box3 bounds & magnetic snap lock
export function createGhostPreviewGroup(): {
  group: THREE.Group;
  setShape: (
    type: BlockType,
    stageCfg: StageBlockConfig,
    ledCfg: LedWallConfig,
    trussCfg?: TrussConfig,
    localBounds?: THREE.Box3
  ) => void;
  setSnapLock: (locked: boolean) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.9,
  });

  const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
  const wireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01));

  const mesh = new THREE.Mesh(cubeGeo, ghostMat);
  mesh.position.set(0, 0.5, 0);
  const wire = new THREE.LineSegments(wireGeo, wireMat);
  wire.position.set(0, 0.5, 0);

  const arrowGeo = new THREE.ConeGeometry(0.14, 0.28, 8);
  arrowGeo.rotateX(Math.PI / 2);
  const arrow = new THREE.Mesh(arrowGeo, ghostMat);
  arrow.position.set(0, 0.5, 0.62);

  group.add(mesh, wire, arrow);

  return {
    group,
    setShape(type, stageCfg, ledCfg, trussCfg, localBounds) {
      if (localBounds && !localBounds.isEmpty()) {
        const w = Math.max(0.12, localBounds.max.x - localBounds.min.x);
        const h = Math.max(0.08, localBounds.max.y - localBounds.min.y);
        const d = Math.max(0.12, localBounds.max.z - localBounds.min.z);
        const cx = (localBounds.min.x + localBounds.max.x) / 2;
        const cy = (localBounds.min.y + localBounds.max.y) / 2;
        const cz = (localBounds.min.z + localBounds.max.z) / 2;
        mesh.scale.set(w * 0.98, h * 0.98, d * 0.98);
        mesh.position.set(cx, cy, cz);
        wire.scale.set(w, h, d);
        wire.position.set(cx, cy, cz);
        arrow.position.set(cx, cy, localBounds.max.z + 0.25);
        arrow.visible = true;
      } else {
        const dims = getBlockDimensions(type, stageCfg, ledCfg, trussCfg);
        mesh.scale.set(dims.w * 0.96, dims.h * 0.96, dims.d * 0.96);
        mesh.position.set(0, dims.h / 2, 0);
        wire.scale.set(dims.w, dims.h, dims.d);
        wire.position.set(0, dims.h / 2, 0);
        arrow.position.set(0, dims.h / 2, dims.d / 2 + 0.25);
        arrow.visible = true;
      }
    },
    setSnapLock(locked) {
      if (locked) {
        ghostMat.color.setHex(0x10b981);
        ghostMat.opacity = 0.44;
        wireMat.color.setHex(0x34d399);
      } else {
        ghostMat.color.setHex(0x22d3ee);
        ghostMat.opacity = 0.34;
        wireMat.color.setHex(0x67e8f9);
      }
    },
    dispose() {
      cubeGeo.dispose();
      wireGeo.dispose();
      arrowGeo.dispose();
      ghostMat.dispose();
      wireMat.dispose();
    },
  };
}
