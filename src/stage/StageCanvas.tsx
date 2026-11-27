import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  COLOR_PALETTES,
  GRID_HALF_EXTENT,
  isProLaserType,
  isTrussType,
  type AppMode,
  type AudioMetrics,
  type BlockType,
  type CameraPresetId,
  type ConsoleState,
  type LedWallConfig,
  type StageBlockConfig,
  type TrussConfig,
  type VoxelBlock,
} from '../types/stage';
import { buildStageEnvironment } from './stageEnvironment';
import { createGlowSpriteTexture } from './stageTextures';
import {
  computeSolidWorldBox,
  createGhostPreviewGroup,
  createVoxelBlockInstance,
  type VoxelBlockInstance,
} from './fixtureBuilders';
import { getTrussLocalPorts } from './trussBuilders';
import type { AudioEngine } from '../audio/AudioEngine';
import type { LedMediaManager } from './LedMediaManager';

interface StageCanvasProps {
  mode: AppMode;
  blocks: VoxelBlock[];
  selectedBlockType: BlockType;
  stageConfig: StageBlockConfig;
  ledConfig: LedWallConfig;
  trussConfig: TrussConfig;
  workLightEnabled: boolean;
  smartSnapEnabled: boolean;
  buildRotY: number;
  eraserMode: boolean;
  selectMode: boolean;
  selectedBlockIds: string[];
  consoleState: ConsoleState;
  cameraPresetRequest: { id: CameraPresetId; seq: number } | null;
  audioEngine: AudioEngine;
  ledMediaManager: LedMediaManager;
  onPlaceBlock: (gx: number, gy: number, gz: number) => void;
  onDeleteBlock: (id: string) => void;
  onToggleSelectBlock: (id: string) => void;
  onAudioMetricsFrame: (metrics: AudioMetrics) => void;
  paused?: boolean;
  displayPureMode?: boolean;
  remoteAudioRef?: React.MutableRefObject<{ metrics: AudioMetrics; receivedAt: number } | null>;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _primaryColor = new THREE.Color();
const _secondaryColor = new THREE.Color();
const _pointer = new THREE.Vector2();
const _normal = new THREE.Vector3();
const _existingBox = new THREE.Box3();
const _unrotatedPreviewBox = new THREE.Box3();
const _exWorldPos = new THREE.Vector3();
const _exWorldNorm = new THREE.Vector3();
const _newRotPos = new THREE.Vector3();
const _newRotNorm = new THREE.Vector3();
const _cursorPt = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

type HighlightKind = 'none' | 'eraser' | 'select_hover' | 'selected';

function applyInstanceHighlight(inst: VoxelBlockInstance, kind: HighlightKind) {
  const wireMat = inst.highlightWire.material as THREE.LineBasicMaterial;
  const hitMat = inst.hitBox.material as THREE.MeshBasicMaterial;

  if (kind === 'eraser') {
    wireMat.color.setHex(0xf43f5e);
    inst.highlightWire.visible = true;
    hitMat.visible = false;
  } else if (kind === 'selected') {
    wireMat.color.setHex(0x22d3ee);
    inst.highlightWire.visible = true;
    hitMat.color.setHex(0x06b6d4);
    hitMat.transparent = true;
    hitMat.opacity = 0.16;
    hitMat.depthWrite = false;
    hitMat.visible = true;
  } else if (kind === 'select_hover') {
    wireMat.color.setHex(0x67e8f9);
    inst.highlightWire.visible = true;
    hitMat.color.setHex(0x22d3ee);
    hitMat.transparent = true;
    hitMat.opacity = 0.08;
    hitMat.depthWrite = false;
    hitMat.visible = true;
  } else {
    inst.highlightWire.visible = false;
    hitMat.visible = false;
  }
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  mode,
  blocks,
  selectedBlockType,
  stageConfig,
  ledConfig,
  trussConfig,
  workLightEnabled,
  smartSnapEnabled,
  buildRotY,
  eraserMode,
  selectMode,
  selectedBlockIds,
  consoleState,
  cameraPresetRequest,
  audioEngine,
  ledMediaManager,
  onPlaceBlock,
  onDeleteBlock,
  onToggleSelectBlock,
  onAudioMetricsFrame,
  paused = false,
  displayPureMode = false,
  remoteAudioRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const modeRef = useRef(mode);
  const blocksRef = useRef(blocks);
  const selectedTypeRef = useRef(selectedBlockType);
  const stageCfgRef = useRef(stageConfig);
  const ledCfgRef = useRef(ledConfig);
  const trussCfgRef = useRef(trussConfig);
  const workLightRef = useRef(workLightEnabled);
  const smartSnapRef = useRef(smartSnapEnabled);
  const buildRotYRef = useRef(buildRotY);
  const eraserModeRef = useRef(eraserMode);
  const selectModeRef = useRef(selectMode);
  const selectedIdSetRef = useRef<Set<string>>(new Set(selectedBlockIds));
  const pausedRef = useRef(paused);
  const displayPureRef = useRef(displayPureMode);
  const remoteAudioPropRef = useRef(remoteAudioRef);
  const consoleRef = useRef(consoleState);
  const audioEngineRef = useRef(audioEngine);
  const ledMediaRef = useRef(ledMediaManager);
  const callbacksRef = useRef({
    onPlaceBlock,
    onDeleteBlock,
    onToggleSelectBlock,
    onAudioMetricsFrame,
  });

  modeRef.current = mode;
  blocksRef.current = blocks;
  selectedTypeRef.current = selectedBlockType;
  stageCfgRef.current = stageConfig;
  ledCfgRef.current = ledConfig;
  trussCfgRef.current = trussConfig;
  workLightRef.current = workLightEnabled;
  smartSnapRef.current = smartSnapEnabled;
  buildRotYRef.current = buildRotY;
  eraserModeRef.current = eraserMode;
  selectModeRef.current = selectMode;
  selectedIdSetRef.current = new Set(selectedBlockIds);
  pausedRef.current = paused;
  displayPureRef.current = displayPureMode;
  remoteAudioPropRef.current = remoteAudioRef;
  consoleRef.current = consoleState;
  audioEngineRef.current = audioEngine;
  ledMediaRef.current = ledMediaManager;
  callbacksRef.current = {
    onPlaceBlock,
    onDeleteBlock,
    onToggleSelectBlock,
    onAudioMetricsFrame,
  };

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    pos: CAMERA_PRESETS.front.position,
    target: CAMERA_PRESETS.front.target,
  });

  useEffect(() => {
    if (!cameraPresetRequest) return;
    const preset = CAMERA_PRESETS[cameraPresetRequest.id];
    cameraGoalRef.current = {
      active: true,
      pos: preset.position,
      target: preset.target,
    };
  }, [cameraPresetRequest]);

  const syncBlocksFnRef = useRef<(() => void) | null>(null);
  const syncGhostShapeFnRef = useRef<(() => void) | null>(null);
  const resumeLoopFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncBlocksFnRef.current?.();
  }, [blocks, mode, eraserMode, selectMode, selectedBlockIds, displayPureMode]);

  useEffect(() => {
    syncGhostShapeFnRef.current?.();
  }, [selectedBlockType, stageConfig, ledConfig, trussConfig, buildRotY, mode, eraserMode, selectMode, displayPureMode]);

  useEffect(() => {
    if (!paused) {
      resumeLoopFnRef.current?.();
    }
  }, [paused]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Pitch-dark concert hall base with subtle procedural studio PMREM env map ONLY active under Builder Work-Light
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030305);
    scene.fog = new THREE.FogExp2(0x030305, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 450);
    camera.position.set(...CAMERA_PRESETS.front.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.front.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.zoomSpeed = 1.5;
    controls.rotateSpeed = 0.85;
    controls.screenSpacePanning = true;
    controls.enablePan = true;
    controls.panSpeed = 0.9;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.minDistance = 1.5;
    controls.maxDistance = 150;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();

    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Builder Work-Light (intensity: 0.6 active only in Builder mode with Work-Light ON & Power OFF)
    const workHemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.6);
    const workKey = new THREE.DirectionalLight(0xf8fafc, 0.55);
    workKey.position.set(12, 24, 16);
    if (!isSoftwareGl) {
      workKey.castShadow = true;
      workKey.shadow.mapSize.set(1024, 1024);
      workKey.shadow.camera.left = -24;
      workKey.shadow.camera.right = 24;
      workKey.shadow.camera.top = 24;
      workKey.shadow.camera.bottom = -24;
      workKey.shadow.bias = -0.0005;
    }
    scene.add(workHemi, workKey);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const stageEnv = buildStageEnvironment(maxAniso);
    scene.add(stageEnv.group);

    const glowTexture = createGlowSpriteTexture();

    const ghost = createGhostPreviewGroup();
    const cachedPreviewBox = new THREE.Box3();

    const computePreviewBounds = (): THREE.Box3 => {
      const tmp = createVoxelBlockInstance(
        {
          id: '__preview__',
          type: selectedTypeRef.current,
          gx: 0,
          gy: 0,
          gz: 0,
          rotY: 0,
          shape: stageCfgRef.current.shape,
          scaleW: stageCfgRef.current.scaleW,
          scaleH: stageCfgRef.current.scaleH,
          ledW: ledCfgRef.current.width,
          ledH: ledCfgRef.current.height,
          trussLen: trussCfgRef.current.spanLength,
          whiteCanopy: trussCfgRef.current.whiteCanopy,
        },
        glowTexture
      );
      computeSolidWorldBox(tmp.root, _unrotatedPreviewBox);
      tmp.root.rotation.y = buildRotYRef.current;
      computeSolidWorldBox(tmp.root, cachedPreviewBox);
      tmp.dispose();
      return _unrotatedPreviewBox;
    };

    const initialUnrot = computePreviewBounds();
    ghost.setShape(
      selectedTypeRef.current,
      stageCfgRef.current,
      ledCfgRef.current,
      trussCfgRef.current,
      initialUnrot
    );
    ghost.group.visible = false;
    scene.add(ghost.group);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        consoleRef.current.bloomStrength,
        0.52,
        0.35
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    const blockMap = new Map<string, VoxelBlockInstance>();
    const blocksGroup = new THREE.Group();
    scene.add(blocksGroup);

    const syncBlocks = () => {
      const nextList = blocksRef.current;
      const nextIds = new Set(nextList.map((b) => b.id));
      const inBuilder = modeRef.current === 'builder' && !displayPureRef.current;
      const selectedSet = selectedIdSetRef.current;

      for (const [id, inst] of blockMap.entries()) {
        if (!nextIds.has(id)) {
          blocksGroup.remove(inst.root);
          inst.dispose();
          blockMap.delete(id);
        }
      }

      for (const item of nextList) {
        let inst = blockMap.get(item.id);
        if (!inst) {
          inst = createVoxelBlockInstance(item, glowTexture);
          blocksGroup.add(inst.root);
          blockMap.set(item.id, inst);
        } else {
          inst.data = item;
          inst.root.position.set(item.gx, item.gy, item.gz);
          inst.root.rotation.y = item.rotY;
        }
        applyInstanceHighlight(inst, inBuilder && selectedSet.has(item.id) ? 'selected' : 'none');
      }

      stageEnv.setGridVisible(inBuilder);
      if (!inBuilder || eraserModeRef.current || selectModeRef.current) {
        ghost.group.visible = false;
      }
    };

    const syncGhostShape = () => {
      const unrot = computePreviewBounds();
      ghost.setShape(
        selectedTypeRef.current,
        stageCfgRef.current,
        ledCfgRef.current,
        trussCfgRef.current,
        unrot
      );
      ghost.group.rotation.y = buildRotYRef.current;
      if (modeRef.current !== 'builder' || displayPureRef.current || eraserModeRef.current || selectModeRef.current) {
        ghost.group.visible = false;
      }
    };

    syncBlocksFnRef.current = syncBlocks;
    syncGhostShapeFnRef.current = syncGhostShape;
    syncBlocks();

    const raycaster = new THREE.Raycaster();
    const activePointers = new Set<number>();
    let multiTouchGesture = false;
    let pointerDownState = { x: 0, y: 0, time: 0, pointerId: -1 };
    let hoveredBlockId: string | null = null;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const resolveVoxelTarget = (
      clientX: number,
      clientY: number
    ): {
      hitBlockId: string | null;
      placePos: [number, number, number] | null;
      snapLocked: boolean;
    } => {
      updatePointer(clientX, clientY);
      raycaster.setFromCamera(_pointer, camera);

      const hitBoxes = Array.from(blockMap.values()).map((b) => b.hitBox);
      const blockHits = raycaster.intersectObjects(hitBoxes, false);
      const floorHits = blockHits.length === 0 ? raycaster.intersectObject(stageEnv.floorTarget, false) : [];

      if (blockHits.length === 0 && floorHits.length === 0) {
        return { hitBlockId: null, placePos: null, snapLocked: false };
      }

      const hasBlockHit = blockHits.length > 0;
      const hit = hasBlockHit ? blockHits[0] : null;
      const hitId = hit ? (hit.object.userData.blockId as string) : null;
      const hitInst = hitId ? blockMap.get(hitId) ?? null : null;
      _cursorPt.copy(hit ? hit.point : floorHits[0].point);

      const hasHitFace = Boolean(hit && hit.face);
      if (hit && hit.face) {
        _normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
      }

      // 1. Truss-to-Truss End-Point Magnetic Snap (when Smart Snap is ON)
      if (smartSnapRef.current && isTrussType(selectedTypeRef.current)) {
        const newPorts = getTrussLocalPorts(selectedTypeRef.current, trussCfgRef.current.spanLength);
        const rotY = buildRotYRef.current;
        let bestSnap: { x: number; y: number; z: number; score: number } | null = null;

        for (const exInst of blockMap.values()) {
          if (!isTrussType(exInst.data.type)) continue;
          const isHitInst = hitInst === exInst;
          const maxDist = isHitInst ? 2.8 : 1.7;
          const exPorts = getTrussLocalPorts(exInst.data.type, exInst.data.trussLen ?? 1);

          for (let i = 0; i < exPorts.length; i++) {
            const ep = exPorts[i];
            _exWorldPos
              .set(ep.pos[0], ep.pos[1], ep.pos[2])
              .applyAxisAngle(_yAxis, exInst.data.rotY)
              .add(exInst.root.position);
            _exWorldNorm
              .set(ep.normal[0], ep.normal[1], ep.normal[2])
              .applyAxisAngle(_yAxis, exInst.data.rotY)
              .normalize();

            const dist = _exWorldPos.distanceTo(_cursorPt);
            if (dist > maxDist) continue;
            const faceAlign = hasHitFace ? _exWorldNorm.dot(_normal) : 0;

            for (let j = 0; j < newPorts.length; j++) {
              const np = newPorts[j];
              _newRotNorm
                .set(np.normal[0], np.normal[1], np.normal[2])
                .applyAxisAngle(_yAxis, rotY)
                .normalize();
              if (_exWorldNorm.dot(_newRotNorm) > -0.75) continue;

              _newRotPos
                .set(np.pos[0], np.pos[1], np.pos[2])
                .applyAxisAngle(_yAxis, rotY);

              const nx = Number((_exWorldPos.x - _newRotPos.x).toFixed(4));
              const ny = Number((_exWorldPos.y - _newRotPos.y).toFixed(4));
              const nz = Number((_exWorldPos.z - _newRotPos.z).toFixed(4));

              if (
                Math.abs(nx) > GRID_HALF_EXTENT ||
                Math.abs(nz) > GRID_HALF_EXTENT ||
                ny + cachedPreviewBox.min.y < -0.02 ||
                ny > 18
              ) {
                continue;
              }

              const occupied = blocksRef.current.some(
                (b) =>
                  Math.abs(b.gx - nx) < 0.08 &&
                  Math.abs(b.gy - ny) < 0.08 &&
                  Math.abs(b.gz - nz) < 0.08
              );
              if (occupied) continue;

              let score = dist;
              if (isHitInst && faceAlign > 0.65) score -= 2.0;
              else if (isHitInst) score -= 0.4;
              if (ep.kind === 'end' && np.kind === 'end') score -= 0.35;

              if (!bestSnap || score < bestSnap.score) {
                bestSnap = { x: nx, y: ny, z: nz, score };
              }
            }
          }
        }

        if (bestSnap) {
          return {
            hitBlockId: hitId,
            placePos: [bestSnap.x, bestSnap.y, bestSnap.z],
            snapLocked: true,
          };
        }
      }

      // 2. Exact THREE.Box3 Stacking & Side-by-Side Alignment
      if (hit && hitInst && hasHitFace) {
        computeSolidWorldBox(hitInst.root, _existingBox);

        const ax = Math.abs(_normal.x);
        const ay = Math.abs(_normal.y);
        const az = Math.abs(_normal.z);
        let rx = 0;
        let ry = 0;
        let rz = 0;
        if (ay >= ax && ay >= az) ry = _normal.y >= 0 ? 1 : -1;
        else if (ax >= az) rx = _normal.x >= 0 ? 1 : -1;
        else rz = _normal.z >= 0 ? 1 : -1;

        const exCenterX = (_existingBox.min.x + _existingBox.max.x) / 2;
        const exCenterZ = (_existingBox.min.z + _existingBox.max.z) / 2;
        const exW = _existingBox.max.x - _existingBox.min.x;
        const exD = _existingBox.max.z - _existingBox.min.z;
        const newW = cachedPreviewBox.max.x - cachedPreviewBox.min.x;
        const newD = cachedPreviewBox.max.z - cachedPreviewBox.min.z;
        const newOffX = (cachedPreviewBox.min.x + cachedPreviewBox.max.x) / 2;
        const newOffZ = (cachedPreviewBox.min.z + cachedPreviewBox.max.z) / 2;
        const stepFactorX = newW <= 1.2 ? 2 : 1;
        const stepFactorZ = newD <= 1.2 ? 2 : 1;
        const minFloorY = Number((-cachedPreviewBox.min.y).toFixed(4));

        let nx = hitInst.data.gx;
        let ny = hitInst.data.gy;
        let nz = hitInst.data.gz;

        if (ry > 0) {
          ny = Number((_existingBox.max.y - cachedPreviewBox.min.y).toFixed(4));
          nx =
            exW > 1.15
              ? Number(
                  (
                    exCenterX +
                    Math.round((hit.point.x - exCenterX) * stepFactorX) / stepFactorX -
                    newOffX
                  ).toFixed(4)
                )
              : Number((exCenterX - newOffX).toFixed(4));
          nz =
            exD > 1.15
              ? Number(
                  (
                    exCenterZ +
                    Math.round((hit.point.z - exCenterZ) * stepFactorZ) / stepFactorZ -
                    newOffZ
                  ).toFixed(4)
                )
              : Number((exCenterZ - newOffZ).toFixed(4));
        } else if (ry < 0) {
          ny = Math.max(
            minFloorY,
            Number((_existingBox.min.y - cachedPreviewBox.max.y).toFixed(4))
          );
          nx = Number((exCenterX - newOffX).toFixed(4));
          nz = Number((exCenterZ - newOffZ).toFixed(4));
        } else if (rx !== 0) {
          nx =
            rx > 0
              ? Number((_existingBox.max.x - cachedPreviewBox.min.x).toFixed(4))
              : Number((_existingBox.min.x - cachedPreviewBox.max.x).toFixed(4));
          ny = Math.max(
            minFloorY,
            Number((_existingBox.min.y - cachedPreviewBox.min.y).toFixed(4))
          );
          nz =
            exD > 1.15
              ? Number(
                  (
                    exCenterZ +
                    Math.round((hit.point.z - exCenterZ) * stepFactorZ) / stepFactorZ -
                    newOffZ
                  ).toFixed(4)
                )
              : Number((exCenterZ - newOffZ).toFixed(4));
        } else if (rz !== 0) {
          nz =
            rz > 0
              ? Number((_existingBox.max.z - cachedPreviewBox.min.z).toFixed(4))
              : Number((_existingBox.min.z - cachedPreviewBox.max.z).toFixed(4));
          ny = Math.max(
            minFloorY,
            Number((_existingBox.min.y - cachedPreviewBox.min.y).toFixed(4))
          );
          nx =
            exW > 1.15
              ? Number(
                  (
                    exCenterX +
                    Math.round((hit.point.x - exCenterX) * stepFactorX) / stepFactorX -
                    newOffX
                  ).toFixed(4)
                )
              : Number((exCenterX - newOffX).toFixed(4));
        }

        const valid =
          Math.abs(nx) <= GRID_HALF_EXTENT &&
          Math.abs(nz) <= GRID_HALF_EXTENT &&
          ny + cachedPreviewBox.min.y >= -0.02 &&
          ny <= 18;
        return {
          hitBlockId: hitId,
          placePos: valid ? [nx, ny, nz] : null,
          snapLocked: false,
        };
      }

      if (hitId) {
        return { hitBlockId: hitId, placePos: null, snapLocked: false };
      }

      // 3. Floor Placement (exact Box3 bottom flush to y = 0.00)
      if (floorHits.length > 0) {
        const pt = floorHits[0].point;
        const gx = Math.round(pt.x);
        const gz = Math.round(pt.z);
        const gy = Number((-cachedPreviewBox.min.y).toFixed(4));
        if (Math.abs(gx) <= GRID_HALF_EXTENT && Math.abs(gz) <= GRID_HALF_EXTENT) {
          return { hitBlockId: null, placePos: [gx, gy, gz], snapLocked: false };
        }
      }

      return { hitBlockId: null, placePos: null, snapLocked: false };
    };

    const restoreBlockHighlight = (id: string) => {
      const inst = blockMap.get(id);
      if (!inst) return;
      const isSelected = modeRef.current === 'builder' && selectedIdSetRef.current.has(id);
      applyInstanceHighlight(inst, isSelected ? 'selected' : 'none');
    };

    const updateHoverVisuals = (clientX: number, clientY: number) => {
      if (modeRef.current !== 'builder' || displayPureRef.current) {
        ghost.group.visible = false;
        if (hoveredBlockId) {
          restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = null;
        }
        return;
      }

      const { hitBlockId, placePos, snapLocked } = resolveVoxelTarget(clientX, clientY);

      if (eraserModeRef.current) {
        ghost.group.visible = false;
        if (hoveredBlockId !== hitBlockId) {
          if (hoveredBlockId) restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = hitBlockId;
          if (hoveredBlockId) {
            const inst = blockMap.get(hoveredBlockId);
            if (inst) applyInstanceHighlight(inst, 'eraser');
          }
        }
        renderer.domElement.style.cursor = hitBlockId ? 'not-allowed' : 'grab';
      } else if (selectModeRef.current) {
        ghost.group.visible = false;
        if (hoveredBlockId !== hitBlockId) {
          if (hoveredBlockId) restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = hitBlockId;
          if (hoveredBlockId) {
            const inst = blockMap.get(hoveredBlockId);
            if (inst) {
              const isSelected = selectedIdSetRef.current.has(hoveredBlockId);
              applyInstanceHighlight(inst, isSelected ? 'selected' : 'select_hover');
            }
          }
        }
        renderer.domElement.style.cursor = hitBlockId ? 'pointer' : 'grab';
      } else {
        if (hoveredBlockId) {
          restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = null;
        }
        if (placePos) {
          ghost.group.visible = true;
          ghost.setSnapLock(snapLocked);
          ghost.group.position.set(placePos[0], placePos[1], placePos[2]);
          ghost.group.rotation.y = buildRotYRef.current;
          renderer.domElement.style.cursor = 'crosshair';
        } else {
          ghost.group.visible = false;
          renderer.domElement.style.cursor = 'grab';
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) {
        multiTouchGesture = true;
        return;
      }
      if (e.isPrimary) {
        multiTouchGesture = false;
        pointerDownState = {
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
          pointerId: e.pointerId,
        };
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) multiTouchGesture = false;
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      const wasMulti = multiTouchGesture;
      if (activePointers.size === 0) multiTouchGesture = false;

      if (modeRef.current !== 'builder' || displayPureRef.current) return;
      if (wasMulti || !e.isPrimary || e.pointerId !== pointerDownState.pointerId) return;

      const moveDist = Math.hypot(e.clientX - pointerDownState.x, e.clientY - pointerDownState.y);
      const duration = performance.now() - pointerDownState.time;
      if (moveDist >= 8 || duration >= 250) return;

      const { hitBlockId, placePos } = resolveVoxelTarget(e.clientX, e.clientY);

      if (eraserModeRef.current) {
        if (hitBlockId) {
          callbacksRef.current.onDeleteBlock(hitBlockId);
        }
        return;
      }

      if (selectModeRef.current) {
        if (hitBlockId) {
          callbacksRef.current.onToggleSelectBlock(hitBlockId);
        }
        return;
      }

      if (placePos) {
        callbacksRef.current.onPlaceBlock(placePos[0], placePos[1], placePos[2]);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || activePointers.size > 1) return;
      updateHoverVisuals(e.clientX, e.clientY);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      bloomPass?.resolution.set(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let loopRunning = false;
    let disposed = false;
    const clock = new THREE.Clock();
    let metricsThrottle = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed || pausedRef.current) {
        loopRunning = false;
        return;
      }
      loopRunning = true;

      const delta = Math.min(0.1, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const cState = consoleRef.current;

      // Builder Mode Work-Light + Procedural Studio PMREM Environment:
      // Active (intensity: 0.6) ONLY in 1. BUILDER mode when Work-Light is ON and Master Power is OFF (and not pure Stage Display).
      const workActive =
        modeRef.current === 'builder' &&
        !displayPureRef.current &&
        !cState.masterPower &&
        workLightRef.current;
      workHemi.intensity = workActive ? 0.6 : 0.0;
      workKey.intensity = workActive ? 0.55 : 0.0;
      scene.environmentIntensity = workActive ? 0.55 : 0.0;

      const remotePacket = remoteAudioPropRef.current?.current;
      const audioMetrics =
        remotePacket && performance.now() - remotePacket.receivedAt < 450
          ? remotePacket.metrics
          : audioEngineRef.current.getMetrics(delta);

      metricsThrottle += delta;
      if (metricsThrottle >= 0.05) {
        metricsThrottle = 0;
        callbacksRef.current.onAudioMetricsFrame(audioMetrics);
      }

      if (cameraGoalRef.current.active) {
        _camTargetPos.set(...cameraGoalRef.current.pos);
        _camTargetLook.set(...cameraGoalRef.current.target);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.5, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetLook.x, 5.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetLook.y, 5.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetLook.z, 5.5, delta);

        if (
          camera.position.distanceToSquared(_camTargetPos) < 0.004 &&
          controls.target.distanceToSquared(_camTargetLook) < 0.004
        ) {
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();

      if (cState.colorPalette === 'rainbow') {
        const h1 = (elapsed * (0.14 + audioMetrics.high * 0.2)) % 1;
        const h2 = (h1 + 0.45) % 1;
        _primaryColor.setHSL(h1, 1.0, 0.54);
        _secondaryColor.setHSL(h2, 1.0, 0.54);
      } else if (cState.colorPalette === 'custom') {
        _primaryColor.set(cState.customColor || '#00f0ff');
        _secondaryColor.copy(_primaryColor).offsetHSL(0.18, 0, 0);
      } else {
        const palette = COLOR_PALETTES[cState.colorPalette];
        _primaryColor.set(palette.primary);
        _secondaryColor.set(palette.secondary);
      }

      const laserModelTotals = new Map<string, number>();
      const laserModelCursor = new Map<string, number>();
      let moverCount = 0;
      let blinderCount = 0;
      for (const inst of blockMap.values()) {
        const t = inst.data.type;
        if (isProLaserType(t)) {
          laserModelTotals.set(t, (laserModelTotals.get(t) ?? 0) + 1);
        } else if (t === 'beam_mover' || t === 'wash_mover') moverCount++;
        else if (t === 'blinder') blinderCount++;
      }

      let mIdx = 0;
      let bIdx = 0;
      let oIdx = 0;
      const ledTex = ledMediaRef.current.getTexture();
      const useLedMedia = ledCfgRef.current.useMedia;

      for (const inst of blockMap.values()) {
        const t = inst.data.type;
        if (isProLaserType(t)) {
          const cur = laserModelCursor.get(t) ?? 0;
          laserModelCursor.set(t, cur + 1);
          inst.update(
            elapsed,
            delta,
            cState,
            audioMetrics,
            _primaryColor,
            _secondaryColor,
            cur,
            laserModelTotals.get(t) ?? 1,
            ledTex,
            useLedMedia
          );
        } else if (t === 'beam_mover' || t === 'wash_mover') {
          inst.update(elapsed, delta, cState, audioMetrics, _primaryColor, _secondaryColor, mIdx++, moverCount, ledTex, useLedMedia);
        } else if (t === 'blinder') {
          inst.update(elapsed, delta, cState, audioMetrics, _primaryColor, _secondaryColor, bIdx++, blinderCount, ledTex, useLedMedia);
        } else {
          inst.update(elapsed, delta, cState, audioMetrics, _primaryColor, _secondaryColor, oIdx++, 1, ledTex, useLedMedia);
        }
      }

      if (bloomPass) {
        bloomPass.strength = cState.masterPower
          ? cState.bloomStrength + audioMetrics.beatPulse * 0.3
          : 0.0;
      }

      if (isSoftwareGl || !composer) {
        renderer.render(scene, camera);
        afterDraw(tick);
      } else {
        composer.render();
        frameId = requestAnimationFrame(tick);
      }
    }

    const startLoop = () => {
      if (disposed || loopRunning || pausedRef.current) return;
      clock.getDelta();
      if (isSoftwareGl) {
        tick();
      } else {
        loopRunning = true;
        frameId = requestAnimationFrame(tick);
      }
    };
    resumeLoopFnRef.current = startLoop;
    startLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      for (const inst of blockMap.values()) inst.dispose();
      blockMap.clear();
      ghost.dispose();
      stageEnv.dispose();
      glowTexture.dispose();
      envRT.dispose();
      controls.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative bg-[#030305] touch-none"
      aria-label="3D Concert Production Stage Viewport"
    />
  );
};
