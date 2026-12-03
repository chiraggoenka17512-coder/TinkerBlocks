import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BOARD_PROFILES,
  type AnalogPinName,
  type BoardId,
  type DisplaySimState,
  type PinSimulationState,
} from '../../arduino/types';
import type { CircuitAssemblyPlan } from './autoAssembler';
import { createBoardModel3D, type BoardModelHandle } from './boardModels3D';
import { createBreadboardModel3D, type BreadboardModelHandle } from './breadboardModel3D';
import type { CircuitChallenge } from './circuitChallenges';
import {
  evaluateCircuitContinuity,
  type CircuitContinuityReport,
} from './circuitContinuity';
import {
  createDcFan3D,
  createDht113D,
  createLcd16023D,
  createLdr3D,
  createOled128x643D,
  createSevenSeg3D,
  createSlideSwitch3D,
  type DcFan3DHandle,
  type Dht113DHandle,
  type Lcd16023DHandle,
  type Ldr3DHandle,
  type Oled3DHandle,
  type SevenSeg3DHandle,
  type SlideSwitch3DHandle,
} from './extraParts3D';
import { createHoverLabelSprite } from './hoverLabelSprite';
import {
  createInteractionManager3D,
  type HoverStatePayload,
  type InteractionManagerHandle,
} from './interactionManager3D';
import {
  routeCircuitWiresWithAvoidance,
  type ComponentObstacle,
  type WireNetSpec,
} from './manhattanRouter';
import {
  createAxialResistor3D,
  createBuzzer3D,
  createLed3D,
  createPotentiometer3D,
  createPushbutton3D,
  createRgbLed3D,
  createServo3D,
  createUltrasonic3D,
  formatResistorLabel,
  type Part3DHandle,
} from './parts3D';
import {
  CUSTOM_PART_DRAG_MIME,
  type CustomPartDragPayload,
  type CustomPlacedPart,
} from './PartsTray';
import { ScopeHud } from './ScopeHud';
import {
  BB_POS,
  BB_TOP_Y,
  bbColLocalX,
  bbHoleId,
  checkPartFootprintCollision,
  formatSocketShortLabel,
  getBbCols,
  getBbRightX,
  getMinRequiredBbCols,
  getSocketCoord,
  isBenchMountKind,
  setActiveBoardId,
  setBreadboardColumns,
  snapPartToBreadboardGrid,
  unregisterOffboardSocketsWithPrefix,
  type BreadboardRail,
  type BreadboardRow,
} from './socketRegistry';
import type {
  BuildSubMode,
  BuildTool,
  ElectricalNetSolveResult,
  StudentPart,
  StudentWire,
  WorkbenchMode,
} from './studentCircuitTypes';
import { buildManhattanWireMesh, type WireMeshHandle } from './wireMeshes3D';
import { createWorkbenchScene, type WorkbenchSceneHandle } from './workbenchScene';

export type AnyPart3DHandle =
  | Part3DHandle
  | Lcd16023DHandle
  | Oled3DHandle
  | Ldr3DHandle
  | Dht113DHandle
  | SevenSeg3DHandle
  | SlideSwitch3DHandle
  | DcFan3DHandle;

export interface LiveSimulationSnapshot {
  isRunning: boolean;
  workbenchMode: WorkbenchMode;
  pinStates: Record<number, PinSimulationState>;
  pressedButtons: Record<number, boolean>;
  customPressedButtons: Record<string, boolean>;
  customLedLit: Record<string, boolean>;
  customPotValues: Record<string, number>;
  slideSwitchStates: Record<string, boolean>;
  analogValues: Record<AnalogPinName, number>;
  ultrasonicCm: number;
  ambientLightPct: number;
  dhtTempC: number;
  dhtHumidityPct: number;
  displaySimState: DisplaySimState;
  txFlash: boolean;
  buzzerActive: boolean;
  rgbState: { active: boolean; rPin: number; gPin: number; bPin: number; r: number; g: number; b: number };
  motorState: { active: boolean; dirPin: number; pwmPin: number; speed: number; direction?: 'FORWARD' | 'BACKWARD' };
  motorAngle: number;
  solveResult: ElectricalNetSolveResult;
}

export interface Workbench3DCanvasProps {
  boardId: BoardId;
  onBoardChange?: (boardId: BoardId) => void;
  standaloneBuildMode?: boolean;
  workbenchMode: WorkbenchMode;
  onWorkbenchModeChange: (mode: WorkbenchMode) => void;
  buildTool: BuildTool;
  onBuildToolChange: (tool: BuildTool) => void;
  wireColor: string;
  onWireColorChange: (hex: string) => void;
  pendingWireStartSocketId: string | null;
  onSocketClick: (socketId: string) => void;
  onCancelPendingWire: () => void;
  studentWires: StudentWire[];
  onDeleteStudentWire: (wireId: string) => void;
  canUndo: boolean;
  onUndo: () => void;
  onClearBuildBench: () => void;
  selectedPartId: string | null;
  onSelectPart: (id: string | null) => void;
  onFlipPartPolarity: (id: string) => void;
  onRotateResistor: (id: string) => void;
  onUpdateStudentPart: (id: string, patch: Partial<StudentPart>) => void;
  buildSubMode: BuildSubMode;
  onBuildSubModeChange: (sub: BuildSubMode) => void;
  activeChallengeId: string;
  onSelectChallenge: (id: string) => void;
  completedChallengeIds: string[];
  stepResults: boolean[];
  guidedTargetSockets: string[];
  solveResult: ElectricalNetSolveResult;
  onLoadChallengeBlocks: (challenge: CircuitChallenge) => void;
  bbCols: number;
  onBbColsChange: (cols: number) => void;
  assemblyPlan: CircuitAssemblyPlan;
  showAllKit: boolean;
  stepLabel: string;
  pressedButtons: Record<number, boolean>;
  analogValues: Record<AnalogPinName, number>;
  ultrasonicCm: number;
  ambientLightPct: number;
  onAmbientLightChange: (pct: number) => void;
  dhtTempC: number;
  onDhtTempChange: (tempC: number) => void;
  dhtHumidityPct: number;
  onDhtHumidityChange: (humPct: number) => void;
  slideSwitchStates: Record<string, boolean>;
  onToggleSlideSwitch: (idOrPin: string) => void;
  customParts: CustomPlacedPart[];
  customLedLit: Record<string, boolean>;
  customPressedButtons: Record<string, boolean>;
  customPotValues: Record<string, number>;
  simRef: React.MutableRefObject<LiveSimulationSnapshot>;
  pinStatesRef: React.MutableRefObject<Record<number, PinSimulationState>>;
  analogValuesRef: React.MutableRefObject<Record<AnalogPinName, number>>;
  isRunningRef: React.MutableRefObject<boolean>;
  isRunning: boolean;
  disconnectedWireIds: Set<string>;
  savedCircuitName?: string;
  hasUnsavedChanges?: boolean;
  manualPinStates?: Record<number, { mode: 'digital' | 'pwm'; value: number }>;
  onManualPinChange?: (pin: number, next: { mode: 'digital' | 'pwm'; value: number }) => void;
  onSaveCircuit?: () => void;
  onOpenCircuitLibrary?: () => void;
  onOpenSchematic?: () => void;
  onOpenInBlocksCoder?: () => void;
  onToggleWire: (wireId: string, label: string) => void;
  onReconnectAllWires: () => void;
  onToggleRun: () => void;
  onStopReset: () => void;
  onResetRestart: () => void;
  onToggleAllKit: () => void;
  onBackToBlocks: () => void;
  onPlaceCustomPart: (part: CustomPlacedPart) => void;
  onRemoveCustomPart: (id: string) => void;
  onClearCustomParts: () => void;
  onToggleCustomLed: (id: string) => void;
  onCustomButtonChange: (id: string, pressed: boolean) => void;
  onCustomPotChange: (id: string, value: number) => void;
  onButtonChange: (pin: number, pressed: boolean) => void;
  onPotChange: (analogPin: AnalogPinName, value: number) => void;
  onUltrasonicDistanceChange: (cm: number) => void;
}

interface CustomPartRuntime {
  part: CustomPlacedPart;
  handle: AnyPart3DHandle;
  extraDisposables: { dispose: () => void }[];
}

const _dragNdc = new THREE.Vector2();
const _dragRaycaster = new THREE.Raycaster();
const _bbPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BB_TOP_Y);
const _planeHit = new THREE.Vector3();

function raycastBreadboardSurface(
  clientX: number,
  clientY: number,
  domElement: HTMLElement,
  camera: THREE.PerspectiveCamera,
  rayTargets: THREE.Object3D[] | undefined,
): THREE.Vector3 | null {
  const rect = domElement.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  _dragNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  _dragNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  _dragRaycaster.setFromCamera(_dragNdc, camera);
  if (rayTargets && rayTargets.length > 0) {
    const hits = _dragRaycaster.intersectObjects(rayTargets, false);
    if (hits.length > 0) {
      return hits[0].point.clone();
    }
  }
  return _dragRaycaster.ray.intersectPlane(_bbPlane, _planeHit) ? _planeHit.clone() : null;
}

function buildStudentPartObstacles(parts: CustomPlacedPart[]): ComponentObstacle[] {
  const obs: ComponentObstacle[] = [];
  for (const p of parts) {
    if (p.kind === 'servo') {
      obs.push({
        id: `ob-${p.id}`,
        minX: p.worldPos.x - 0.65,
        maxX: p.worldPos.x + 0.72,
        minZ: p.worldPos.z - 1.55,
        maxZ: p.worldPos.z + 1.55,
        topY: 2.75,
        preferDetourXZ: true,
      });
      continue;
    }
    if (p.kind === 'dcmotor') {
      obs.push({
        id: `ob-${p.id}`,
        minX: p.worldPos.x - 0.65,
        maxX: p.worldPos.x + 0.72,
        minZ: p.worldPos.z - 0.85,
        maxZ: p.worldPos.z + 1.05,
        topY: 1.55,
        preferDetourXZ: true,
      });
      continue;
    }
    if (p.kind === 'lcd1602') {
      obs.push({
        id: `ob-${p.id}`,
        minX: p.worldPos.x - 2.1,
        maxX: p.worldPos.x + 2.1,
        minZ: p.worldPos.z - 0.9,
        maxZ: p.worldPos.z + 0.78,
        topY: 1.55,
        preferDetourXZ: true,
      });
      continue;
    }
    if (p.kind === 'oled') {
      obs.push({
        id: `ob-${p.id}`,
        minX: p.worldPos.x - 1.1,
        maxX: p.worldPos.x + 1.1,
        minZ: p.worldPos.z - 0.75,
        maxZ: p.worldPos.z + 0.62,
        topY: 1.45,
        preferDetourXZ: true,
      });
      continue;
    }

    if (!p.socketIds || p.socketIds.length === 0) continue;
    const pts = p.socketIds.map((id) => getSocketCoord(id).pos);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    pts.forEach((pt) => {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.z < minZ) minZ = pt.z;
      if (pt.z > maxZ) maxZ = pt.z;
    });

    if (p.kind === 'ultrasonic') {
      obs.push({
        id: `ob-${p.id}`,
        minX: minX - 0.75,
        maxX: maxX + 0.75,
        minZ: minZ - 0.25,
        maxZ: maxZ + 0.85,
        topY: BB_TOP_Y + 1.4,
        preferDetourXZ: true,
      });
    } else if (p.kind === 'button') {
      obs.push({
        id: `ob-${p.id}`,
        minX: minX - 0.36,
        maxX: maxX + 0.36,
        minZ: minZ - 0.22,
        maxZ: maxZ + 0.22,
        topY: BB_TOP_Y + 0.64,
      });
    } else if (p.kind === 'pot' || p.kind === 'dht11') {
      obs.push({
        id: `ob-${p.id}`,
        minX: minX - 0.22,
        maxX: maxX + 0.22,
        minZ: minZ - 0.34,
        maxZ: maxZ + 0.34,
        topY: BB_TOP_Y + 0.92,
      });
    } else if (p.kind === 'buzzer' || p.kind === 'sevenseg') {
      obs.push({
        id: `ob-${p.id}`,
        minX: minX - 0.24,
        maxX: maxX + 0.24,
        minZ: minZ - 0.42,
        maxZ: maxZ + 0.42,
        topY: BB_TOP_Y + 0.62,
      });
    } else if (p.kind === 'led' || p.kind === 'rgb') {
      obs.push({
        id: `ob-${p.id}`,
        minX: minX - 0.16,
        maxX: maxX + 0.16,
        minZ: minZ - 0.2,
        maxZ: maxZ + 0.2,
        topY: BB_TOP_Y + 0.88,
      });
    } else {
      obs.push({
        id: `ob-${p.id}`,
        minX: minX - 0.14,
        maxX: maxX + 0.14,
        minZ: minZ - 0.16,
        maxZ: maxZ + 0.16,
        topY: BB_TOP_Y + 0.46,
      });
    }
  }
  return obs;
}

export function Workbench3DCanvas({
  boardId,
  onBoardChange,
  standaloneBuildMode = false,
  workbenchMode,
  onWorkbenchModeChange,
  buildTool,
  onBuildToolChange,
  wireColor,
  onWireColorChange,
  pendingWireStartSocketId,
  onSocketClick,
  onCancelPendingWire,
  studentWires,
  onDeleteStudentWire,
  canUndo,
  onUndo,
  onClearBuildBench,
  selectedPartId,
  onSelectPart,
  onFlipPartPolarity,
  onRotateResistor,
  onUpdateStudentPart,
  buildSubMode,
  onBuildSubModeChange,
  activeChallengeId,
  onSelectChallenge,
  completedChallengeIds,
  stepResults,
  guidedTargetSockets,
  solveResult,
  onLoadChallengeBlocks,
  bbCols,
  onBbColsChange,
  assemblyPlan,
  showAllKit,
  stepLabel,
  pressedButtons,
  analogValues,
  ultrasonicCm,
  ambientLightPct,
  onAmbientLightChange,
  dhtTempC,
  onDhtTempChange,
  dhtHumidityPct,
  onDhtHumidityChange,
  slideSwitchStates,
  onToggleSlideSwitch,
  customParts,
  customLedLit,
  customPressedButtons,
  customPotValues,
  simRef,
  pinStatesRef,
  analogValuesRef,
  isRunningRef,
  isRunning,
  disconnectedWireIds,
  savedCircuitName,
  hasUnsavedChanges,
  manualPinStates,
  onManualPinChange,
  onSaveCircuit,
  onOpenCircuitLibrary,
  onOpenSchematic,
  onOpenInBlocksCoder,
  onToggleWire,
  onReconnectAllWires,
  onToggleRun,
  onStopReset,
  onResetRestart,
  onToggleAllKit,
  onBackToBlocks,
  onPlaceCustomPart,
  onRemoveCustomPart,
  onClearCustomParts,
  onToggleCustomLed,
  onCustomButtonChange,
  onCustomPotChange,
  onButtonChange,
  onPotChange,
  onUltrasonicDistanceChange,
}: Workbench3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<{ label: string; blocked: boolean } | null>(null);
  const [hoverTarget, setHoverTarget] = useState<{
    wireId: string | null;
    studentWireId: string | null;
    socketId: string | null;
    customLedId: string | null;
    customButtonId: string | null;
    customPotId: string | null;
    slideSwitchId: string | null;
    hoverReset: boolean;
    x: number;
    y: number;
  } | null>(null);
  const [, setHoverLiveTick] = useState(0);

  const sceneHandleRef = useRef<WorkbenchSceneHandle | null>(null);
  const boardRootRef = useRef<THREE.Group | null>(null);
  const boardModelRef = useRef<{
    handle: BoardModelHandle;
    disposables: { dispose: () => void }[];
  } | null>(null);
  const breadboardRootRef = useRef<THREE.Group | null>(null);
  const breadboardModelRef = useRef<BreadboardModelHandle | null>(null);
  const interactionRef = useRef<InteractionManagerHandle | null>(null);
  const circuitRootRef = useRef<THREE.Group | null>(null);
  const customRootRef = useRef<THREE.Group | null>(null);
  const studentWiresRootRef = useRef<THREE.Group | null>(null);

  const wirePreviewRef = useRef<{
    line: THREE.Line;
    positions: Float32Array;
    material: THREE.LineBasicMaterial;
    anchorRing: THREE.Mesh;
    hoverRing: THREE.Mesh;
    selectedRing: THREE.Mesh;
    targetRings: THREE.Mesh[];
    hazardRings: THREE.Mesh[];
  } | null>(null);

  const dragGhostRef = useRef<{
    group: THREE.Group;
    material: THREE.MeshBasicMaterial;
    led: THREE.Mesh;
    resistor: THREE.Mesh;
    button: THREE.Mesh;
    pot: THREE.Group;
    buzzer: THREE.Mesh;
    rgb: THREE.Mesh;
    servo: THREE.Mesh;
    ultrasonic: THREE.Mesh;
    genericBox: THREE.Mesh;
  } | null>(null);

  const activeDragPayloadRef = useRef<CustomPartDragPayload | null>(null);
  const isDraggingPartRef = useRef(false);
  const unoResetMeshRef = useRef<THREE.Mesh | null>(null);
  const unoTriggerPressRef = useRef<(() => void) | null>(null);
  const partsRef = useRef<AnyPart3DHandle[]>([]);
  const customHandlesRef = useRef<CustomPartRuntime[]>([]);
  const wiresRef = useRef<WireMeshHandle[]>([]);
  const studentWireHandlesRef = useRef<WireMeshHandle[]>([]);
  const mainTargetsRef = useRef<THREE.Object3D[]>([]);
  const customTargetsRef = useRef<THREE.Object3D[]>([]);
  const studentWireTargetsRef = useRef<THREE.Object3D[]>([]);

  const workbenchModeRef = useRef(workbenchMode);
  workbenchModeRef.current = workbenchMode;
  const buildToolRef = useRef(buildTool);
  buildToolRef.current = buildTool;
  const wireColorRef = useRef(wireColor);
  wireColorRef.current = wireColor;
  const pendingWireStartRef = useRef(pendingWireStartSocketId);
  pendingWireStartRef.current = pendingWireStartSocketId;
  const selectedPartIdRef = useRef(selectedPartId);
  selectedPartIdRef.current = selectedPartId;
  const customPartsRef = useRef(customParts);
  customPartsRef.current = customParts;
  const guidedTargetSocketsRef = useRef(guidedTargetSockets);
  guidedTargetSocketsRef.current = guidedTargetSockets;

  const continuityReport = useMemo<CircuitContinuityReport>(
    () => evaluateCircuitContinuity(assemblyPlan, disconnectedWireIds),
    [assemblyPlan, disconnectedWireIds],
  );
  const continuityRef = useRef(continuityReport);
  continuityRef.current = continuityReport;

  const disconnectedRef = useRef(disconnectedWireIds);
  disconnectedRef.current = disconnectedWireIds;

  const minBbCols = useMemo(
    () => (workbenchMode === 'build' ? getMinRequiredBbCols(customParts) : 30),
    [workbenchMode, customParts],
  );

  const hoverStateRef = useRef<HoverStatePayload>({
    hoverReset: false,
    hoveredWireId: null,
    hoveredStudentWireId: null,
    hoveredStudentPartId: null,
    hoveredButtonPin: null,
    hoveredCustomButtonId: null,
    hoveredCustomLedId: null,
    hoveredCustomPotId: null,
    hoveredSlideSwitchId: null,
    hoveredPotPin: null,
    hoveredUltrasonic: false,
    hoveredSocketId: null,
    hoveredPartLabel: null,
    hoveredPartPos: null,
    cursorWorldPos: null,
    pointerClient: null,
  });

  const callbacksRef = useRef({
    onResetRestart,
    onButtonChange,
    onCustomButtonChange,
    onToggleCustomLed,
    onCustomPotChange,
    onToggleSlideSwitch,
    onPotChange,
    onUltrasonicDistanceChange,
    onToggleWire,
    onSocketClick,
    onSelectPart,
    onRemoveCustomPart,
    onDeleteStudentWire,
  });
  callbacksRef.current = {
    onResetRestart,
    onButtonChange,
    onCustomButtonChange,
    onToggleCustomLed,
    onCustomPotChange,
    onToggleSlideSwitch,
    onPotChange,
    onUltrasonicDistanceChange,
    onToggleWire,
    onSocketClick,
    onSelectPart,
    onRemoveCustomPart,
    onDeleteStudentWire,
  };

  const assemblyPlanRef = useRef(assemblyPlan);
  assemblyPlanRef.current = assemblyPlan;

  // STRICT MODE ISOLATION: Auto-Wire mode NEVER includes customTargetsRef!
  const syncActiveInteractionTargets = () => {
    const interaction = interactionRef.current;
    if (!interaction) return;
    const base = unoResetMeshRef.current ? [unoResetMeshRef.current] : [];
    if (workbenchModeRef.current === 'build') {
      interaction.setInteractiveTargets([
        ...base,
        ...customTargetsRef.current,
        ...studentWireTargetsRef.current,
      ]);
    } else {
      interaction.setInteractiveTargets([...base, ...mainTargetsRef.current]);
    }
  };

  // 1. Initialize Three.js Scene, Board Root, Breadboard Root, Wire Overlays, Interaction & Render Loop Once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const wb = createWorkbenchScene(container);
    sceneHandleRef.current = wb;

    const boardRoot = new THREE.Group();
    wb.scene.add(boardRoot);
    boardRootRef.current = boardRoot;

    const breadboardRoot = new THREE.Group();
    wb.scene.add(breadboardRoot);
    breadboardRootRef.current = breadboardRoot;

    const hoverLabelSprite = createHoverLabelSprite(wb.maxAnisotropy);
    wb.scene.add(hoverLabelSprite.sprite);

    const circuitRoot = new THREE.Group();
    wb.scene.add(circuitRoot);
    circuitRootRef.current = circuitRoot;

    const customRoot = new THREE.Group();
    wb.scene.add(customRoot);
    customRootRef.current = customRoot;

    const studentWiresRoot = new THREE.Group();
    wb.scene.add(studentWiresRoot);
    studentWiresRootRef.current = studentWiresRoot;

    const PREVIEW_POINTS = 24;
    const previewPositions = new Float32Array(PREVIEW_POINTS * 3);
    const previewGeo = wb.track(new THREE.BufferGeometry());
    previewGeo.setAttribute('position', new THREE.BufferAttribute(previewPositions, 3));
    const previewMat = wb.track(new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    const previewLine = new THREE.Line(previewGeo, previewMat);
    previewLine.visible = false;
    previewLine.frustumCulled = false;
    previewLine.renderOrder = 10;
    wb.scene.add(previewLine);

    const makeFlatRing = (innerR: number, outerR: number, hex: number, opacity: number) => {
      const geo = wb.track(new THREE.RingGeometry(innerR, outerR, 24));
      geo.rotateX(-Math.PI / 2);
      const mat = wb.track(
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 8;
      wb.scene.add(mesh);
      return mesh;
    };

    const anchorRing = makeFlatRing(0.085, 0.16, 0x38bdf8, 0.95);
    const hoverRing = makeFlatRing(0.08, 0.145, 0x7dd3fc, 0.9);
    const selectedRing = makeFlatRing(0.42, 0.52, 0x38bdf8, 0.85);
    const targetRings = Array.from({ length: 6 }, () => makeFlatRing(0.09, 0.175, 0x22c55e, 0.88));
    const hazardRings = Array.from({ length: 6 }, () => makeFlatRing(0.095, 0.19, 0xef4444, 0.92));

    wirePreviewRef.current = {
      line: previewLine,
      positions: previewPositions,
      material: previewMat,
      anchorRing,
      hoverRing,
      selectedRing,
      targetRings,
      hazardRings,
    };

    // Translucent snap-ghost (tints cyan when valid, crimson when physically blocked)
    const ghostGroup = new THREE.Group();
    const ghostMat = wb.track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    const ghostRingGeo = wb.track(new THREE.RingGeometry(0.26, 0.36, 28));
    ghostRingGeo.rotateX(-Math.PI / 2);
    const ghostRing = new THREE.Mesh(ghostRingGeo, ghostMat);
    ghostRing.position.y = 0.015;
    ghostGroup.add(ghostRing);

    const ghostLed = new THREE.Mesh(
      wb.track(new THREE.CapsuleGeometry(0.22, 0.35, 8, 20)),
      ghostMat,
    );
    ghostLed.position.y = 0.42;
    ghostGroup.add(ghostLed);

    const ghostResGeo = wb.track(new THREE.CylinderGeometry(0.17, 0.17, 0.85, 20));
    ghostResGeo.rotateZ(Math.PI / 2);
    const ghostRes = new THREE.Mesh(ghostResGeo, ghostMat);
    ghostRes.position.y = 0.24;
    ghostGroup.add(ghostRes);

    const ghostBtn = new THREE.Mesh(wb.track(new THREE.BoxGeometry(0.96, 0.46, 0.96)), ghostMat);
    ghostBtn.position.y = 0.24;
    ghostGroup.add(ghostBtn);

    const ghostPot = new THREE.Group();
    const ghostPotBase = new THREE.Mesh(wb.track(new THREE.BoxGeometry(0.74, 0.26, 0.74)), ghostMat);
    ghostPotBase.position.y = 0.18;
    const ghostPotKnob = new THREE.Mesh(
      wb.track(new THREE.CylinderGeometry(0.24, 0.26, 0.34, 20)),
      ghostMat,
    );
    ghostPotKnob.position.y = 0.52;
    ghostPot.add(ghostPotBase, ghostPotKnob);
    ghostGroup.add(ghostPot);

    const ghostBuzzer = new THREE.Mesh(
      wb.track(new THREE.CylinderGeometry(0.41, 0.41, 0.42, 24)),
      ghostMat,
    );
    ghostBuzzer.position.y = 0.21;
    ghostGroup.add(ghostBuzzer);

    const ghostRgb = new THREE.Mesh(
      wb.track(new THREE.CapsuleGeometry(0.24, 0.38, 8, 20)),
      ghostMat,
    );
    ghostRgb.position.y = 0.42;
    ghostGroup.add(ghostRgb);

    const ghostServo = new THREE.Mesh(wb.track(new THREE.BoxGeometry(1.25, 2.15, 2.25)), ghostMat);
    ghostServo.position.y = 1.08;
    ghostGroup.add(ghostServo);

    const ghostUltrasonic = new THREE.Mesh(
      wb.track(new THREE.BoxGeometry(2.08, 1.12, 0.55)),
      ghostMat,
    );
    ghostUltrasonic.position.set(0, 0.72, 0.16);
    ghostGroup.add(ghostUltrasonic);

    const ghostGenericBox = new THREE.Mesh(wb.track(new THREE.BoxGeometry(1.0, 0.72, 0.72)), ghostMat);
    ghostGenericBox.position.y = 0.38;
    ghostGroup.add(ghostGenericBox);

    ghostGroup.visible = false;
    wb.scene.add(ghostGroup);
    dragGhostRef.current = {
      group: ghostGroup,
      material: ghostMat,
      led: ghostLed,
      resistor: ghostRes,
      button: ghostBtn,
      pot: ghostPot,
      buzzer: ghostBuzzer,
      rgb: ghostRgb,
      servo: ghostServo,
      ultrasonic: ghostUltrasonic,
      genericBox: ghostGenericBox,
    };

    const interaction = createInteractionManager3D({
      domElement: wb.renderer.domElement,
      camera: wb.camera,
      controls: wb.controls,
      callbacks: {
        onUnoResetClick: () => {
          unoTriggerPressRef.current?.();
          callbacksRef.current.onResetRestart();
        },
        onButtonChange: (pin, pressed) => callbacksRef.current.onButtonChange(pin, pressed),
        onCustomButtonChange: (customId, pressed) =>
          callbacksRef.current.onCustomButtonChange(customId, pressed),
        onCustomLedToggle: (customId) => callbacksRef.current.onToggleCustomLed(customId),
        onCustomPotChange: (customId, val) => callbacksRef.current.onCustomPotChange(customId, val),
        onSlideSwitchToggle: (idOrPin) => callbacksRef.current.onToggleSlideSwitch(idOrPin),
        onPotChange: (pin, val) => callbacksRef.current.onPotChange(pin, val),
        onUltrasonicDistanceChange: (cm) => callbacksRef.current.onUltrasonicDistanceChange(cm),
        onWireToggle: (wireId) => {
          const wire = assemblyPlanRef.current.wires.find((w) => w.id === wireId);
          callbacksRef.current.onToggleWire(wireId, wire?.label ?? wireId);
        },
        onSocketClick: (socketId) => callbacksRef.current.onSocketClick(socketId),
        onSelectStudentPart: (partId) => callbacksRef.current.onSelectPart(partId),
        onDeleteStudentPart: (partId) => callbacksRef.current.onRemoveCustomPart(partId),
        onDeleteStudentWire: (wireId) => callbacksRef.current.onDeleteStudentWire(wireId),
        onHoverStateChange: (nextHover) => {
          hoverStateRef.current = nextHover;
          setHoveredWireId((prev) =>
            prev === nextHover.hoveredWireId ? prev : nextHover.hoveredWireId,
          );

          if (!isDraggingPartRef.current && breadboardModelRef.current) {
            const sockToHighlight =
              nextHover.hoveredSocketId ??
              (workbenchModeRef.current === 'build' ? pendingWireStartRef.current : null);
            const mainMatch = sockToHighlight
              ? /^bb:([a-j]):(\d+)$/.exec(sockToHighlight)
              : null;
            const railMatch = sockToHighlight
              ? /^bb:(topVcc|topGnd|botVcc|botGnd):(\d+)$/.exec(sockToHighlight)
              : null;

            if (mainMatch) {
              const row = mainMatch[1] as BreadboardRow;
              const col = Number(mainMatch[2]);
              breadboardModelRef.current.setRowHighlightState({
                validRows: [],
                activeRows: [row],
                hoveredStrip: { col, half: row <= 'e' ? 'top' : 'bottom' },
                powerRailHighlight: null,
                snapPinPositions: [],
              });
            } else if (railMatch) {
              breadboardModelRef.current.setRowHighlightState({
                validRows: [],
                activeRows: [],
                hoveredStrip: null,
                powerRailHighlight: railMatch[1] as BreadboardRail,
                snapPinPositions: [],
              });
            } else {
              breadboardModelRef.current.setRowHighlightState({
                validRows: [],
                activeRows: [],
                hoveredStrip: null,
                powerRailHighlight: null,
                snapPinPositions: [],
              });
            }
          }

          const hasTooltip =
            nextHover.pointerClient &&
            (nextHover.hoveredWireId ||
              nextHover.hoveredStudentWireId ||
              nextHover.hoveredSocketId ||
              nextHover.hoveredCustomLedId ||
              nextHover.hoveredCustomButtonId ||
              nextHover.hoveredCustomPotId ||
              nextHover.hoveredSlideSwitchId ||
              nextHover.hoverReset);
          if (!hasTooltip || !nextHover.pointerClient) {
            setHoverTarget((prev) => (prev === null ? prev : null));
          } else {
            const nextVal = {
              wireId: nextHover.hoveredWireId,
              studentWireId: nextHover.hoveredStudentWireId,
              socketId: nextHover.hoveredSocketId,
              customLedId: nextHover.hoveredCustomLedId,
              customButtonId: nextHover.hoveredCustomButtonId,
              customPotId: nextHover.hoveredCustomPotId,
              slideSwitchId: nextHover.hoveredSlideSwitchId,
              hoverReset: nextHover.hoverReset,
              x: Math.round(nextHover.pointerClient.x),
              y: Math.round(nextHover.pointerClient.y),
            };
            setHoverTarget((prev) => {
              if (
                prev &&
                prev.wireId === nextVal.wireId &&
                prev.studentWireId === nextVal.studentWireId &&
                prev.socketId === nextVal.socketId &&
                prev.customLedId === nextVal.customLedId &&
                prev.customButtonId === nextVal.customButtonId &&
                prev.customPotId === nextVal.customPotId &&
                prev.slideSwitchId === nextVal.slideSwitchId &&
                prev.hoverReset === nextVal.hoverReset &&
                Math.abs(prev.x - nextVal.x) < 6 &&
                Math.abs(prev.y - nextVal.y) < 6
              ) {
                return prev;
              }
              return nextVal;
            });
          }
        },
      },
    });
    interactionRef.current = interaction;

    if (!wb.isSoftwareGl) {
      wb.renderer.compile(wb.scene, wb.camera);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    wb.renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    wb.renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      wb.resize(entry.contentRect.width, entry.contentRect.height);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    const _arcStart = new THREE.Vector3();
    const _arcMid = new THREE.Vector3();
    const _arcEnd = new THREE.Vector3();

    function afterDraw(cb: () => void) {
      const gl = wb.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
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

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      wb.updateCameraReset(delta);
      wb.controls.update();

      const sim = simRef.current;
      const cont = continuityRef.current;
      const hov = hoverStateRef.current;
      const disc = disconnectedRef.current;
      const isBuild = sim.workbenchMode === 'build';

      // Update active microcontroller board onboard LEDs & Reset spring
      const pin13 = sim.pinStates[13];
      const pin13High =
        sim.isRunning &&
        (!isBuild || !sim.solveResult.hasShortCircuit) &&
        Boolean(
          pin13 &&
            ((pin13.mode === 'digital' && pin13.value === 1) ||
              (pin13.mode === 'pwm' && pin13.value > 12) ||
              (pin13.mode === 'buzzer' && sim.buzzerActive)),
        );

      boardModelRef.current?.handle.updateVisualState({
        ledPower: sim.isRunning && (!isBuild || !sim.solveResult.hasShortCircuit),
        led13: pin13High,
        ledTX: sim.txFlash,
        hoverReset: hov.hoverReset,
        delta,
      });

      // Update Auto-Assembled 3D Parts (Auto-Wire Mode ONLY)
      if (!isBuild) {
        for (const part of partsRef.current) {
          switch (part.kind) {
            case 'led': {
              const st = sim.pinStates[part.pin];
              const raw =
                st?.mode === 'digital'
                  ? st.value
                  : st?.mode === 'pwm'
                    ? st.value / 255
                    : st?.mode === 'buzzer' && sim.buzzerActive
                      ? 1
                      : 0;
              const ok = cont.ledOk[part.pin] ?? false;
              part.update(sim.isRunning && ok ? raw : 0, delta);
              break;
            }
            case 'rgb': {
              const r = sim.isRunning && cont.rgbOk.r ? sim.rgbState.r : 0;
              const g = sim.isRunning && cont.rgbOk.g ? sim.rgbState.g : 0;
              const b = sim.isRunning && cont.rgbOk.b ? sim.rgbState.b : 0;
              part.update(r, g, b, delta);
              break;
            }
            case 'button': {
              const pressed = Boolean(sim.pressedButtons[part.pin]);
              part.update(pressed, hov.hoveredButtonPin === part.pin, delta);
              break;
            }
            case 'slideswitch': {
              const isOn = Boolean(sim.slideSwitchStates[`pin:${part.pin}`]);
              part.update(isOn, hov.hoveredSlideSwitchId === `pin:${part.pin}`, delta);
              break;
            }
            case 'pot': {
              const val = sim.analogValues[part.analogPin] ?? 512;
              interaction.syncAnalogValue(part.analogPin, val);
              part.update(val, hov.hoveredPotPin === part.analogPin, delta);
              break;
            }
            case 'ldr': {
              part.update(sim.ambientLightPct, delta);
              break;
            }
            case 'dht11': {
              part.update(sim.dhtTempC, sim.dhtHumidityPct, delta);
              break;
            }
            case 'servo': {
              const st = sim.pinStates[part.pin];
              const angle = st?.mode === 'servo' ? st.value : 0;
              part.update(angle, sim.isRunning && cont.servoOk, delta);
              break;
            }
            case 'ultrasonic': {
              part.update(
                sim.ultrasonicCm,
                hov.hoveredUltrasonic,
                sim.isRunning && cont.ultrasonicOk,
                delta,
              );
              break;
            }
            case 'buzzer': {
              part.update(sim.isRunning && sim.buzzerActive && cont.buzzerOk, delta);
              break;
            }
            case 'dcmotor': {
              const speedNorm =
                sim.isRunning && sim.motorState.active && cont.motorOk
                  ? Math.max(0, Math.min(1, sim.motorState.speed / 255))
                  : 0;
              part.update(speedNorm, sim.motorState.direction !== 'BACKWARD', delta);
              break;
            }
            case 'lcd1602': {
              part.update(sim.displaySimState.lcdLines, sim.isRunning && cont.lcdOk, delta);
              break;
            }
            case 'oled': {
              part.update(sim.displaySimState.oledCommands, sim.isRunning && cont.oledOk, delta);
              break;
            }
            case 'sevenseg': {
              part.update(sim.displaySimState.sevenSegDigit, sim.isRunning && cont.sevenSegOk, delta);
              break;
            }
          }
        }

        // Update Auto-Wire Jumper Wires
        for (const wire of wiresRef.current) {
          const isDisc = disc.has(wire.spec.id);
          const pk = wire.spec.pinKey;
          let energized = false;
          if (!isDisc && sim.isRunning && pk) {
            if (pk === '5V') energized = cont.has5vTop;
            else if (pk.startsWith('A')) energized = true;
            else if (pk !== 'GND') {
              const st = sim.pinStates[parseInt(pk, 10)];
              energized = Boolean(st && st.value > 0);
            }
          }
          wire.updateVisualState({
            hovered: hov.hoveredWireId === wire.spec.id,
            disconnected: isDisc,
            energized,
            delta,
          });
        }
      }

      // Update Student-Placed Parts & Wires (Build Mode ONLY)
      if (isBuild) {
        for (const item of customHandlesRef.current) {
          const binding = sim.solveResult.partBindings[item.part.id];
          switch (item.handle.kind) {
            case 'led':
              item.handle.update(binding?.kind === 'led' ? binding.brightness : 0, delta);
              break;
            case 'rgb':
              if (binding?.kind === 'rgb') {
                item.handle.update(binding.r, binding.g, binding.b, delta);
              } else {
                item.handle.update(0, 0, 0, delta);
              }
              break;
            case 'button':
              item.handle.update(
                Boolean(sim.customPressedButtons[item.part.id]),
                hov.hoveredCustomButtonId === item.part.id,
                delta,
              );
              break;
            case 'slideswitch':
              item.handle.update(
                Boolean(sim.slideSwitchStates[item.part.id]),
                hov.hoveredSlideSwitchId === item.part.id,
                delta,
              );
              break;
            case 'pot': {
              const val = sim.customPotValues[item.part.id] ?? 512;
              interaction.syncCustomPotValue(item.part.id, val);
              item.handle.update(val, hov.hoveredCustomPotId === item.part.id, delta);
              break;
            }
            case 'ldr':
              item.handle.update(sim.ambientLightPct, delta);
              break;
            case 'dht11':
              item.handle.update(sim.dhtTempC, sim.dhtHumidityPct, delta);
              break;
            case 'buzzer':
              item.handle.update(binding?.kind === 'buzzer' ? binding.active : false, delta);
              break;
            case 'servo':
              item.handle.update(
                binding?.kind === 'servo' ? binding.angle : 0,
                binding?.kind === 'servo' ? binding.energized : false,
                delta,
              );
              break;
            case 'ultrasonic':
              item.handle.update(
                sim.ultrasonicCm,
                hov.hoveredUltrasonic,
                sim.isRunning && binding?.kind === 'ultrasonic' && binding.valid,
                delta,
              );
              break;
            case 'lcd1602':
              item.handle.update(
                sim.displaySimState.lcdLines,
                binding?.kind === 'lcd1602' && binding.active,
                delta,
              );
              break;
            case 'oled':
              item.handle.update(
                sim.displaySimState.oledCommands,
                binding?.kind === 'oled' && binding.active,
                delta,
              );
              break;
            case 'sevenseg':
              item.handle.update(
                binding?.kind === 'sevenseg' ? binding.digit : '',
                binding?.kind === 'sevenseg' && binding.active,
                delta,
              );
              break;
            case 'dcmotor':
              item.handle.update(
                binding?.kind === 'dcmotor' && binding.active ? binding.speed / 255 : 0,
                binding?.kind === 'dcmotor' ? binding.direction !== 'BACKWARD' : true,
                delta,
              );
              break;
          }
        }

        for (const wire of studentWireHandlesRef.current) {
          const isHov = hov.hoveredStudentWireId === wire.spec.id;
          wire.updateVisualState({
            hovered: isHov,
            disconnected: isHov && buildToolRef.current === 'delete',
            energized: sim.solveResult.energizedWireIds.has(wire.spec.id),
            delta,
          });
        }
      }

      // Update Live 3D Wire Drawing Preview Curve & World-Space Highlight Rings
      const wp = wirePreviewRef.current;
      if (wp) {
        const pendingStart = isBuild ? pendingWireStartRef.current : null;
        if (pendingStart) {
          const startCoord = getSocketCoord(pendingStart);
          wp.anchorRing.position.set(startCoord.pos.x, startCoord.pos.y + 0.015, startCoord.pos.z);
          wp.anchorRing.visible = true;

          const endPos = hov.hoveredSocketId
            ? getSocketCoord(hov.hoveredSocketId).pos
            : hov.cursorWorldPos;
          if (endPos) {
            _arcStart.set(startCoord.pos.x, startCoord.pos.y + 0.14, startCoord.pos.z);
            _arcEnd.set(endPos.x, endPos.y + 0.14, endPos.z);
            const dist = _arcStart.distanceTo(_arcEnd);
            _arcMid
              .addVectors(_arcStart, _arcEnd)
              .multiplyScalar(0.5)
              .setY(Math.max(_arcStart.y, _arcEnd.y) + Math.min(2.1, 0.45 + dist * 0.18));

            const posAttr = wp.line.geometry.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < PREVIEW_POINTS; i++) {
              const t = i / (PREVIEW_POINTS - 1);
              const inv = 1 - t;
              const x = inv * inv * _arcStart.x + 2 * inv * t * _arcMid.x + t * t * _arcEnd.x;
              const y = inv * inv * _arcStart.y + 2 * inv * t * _arcMid.y + t * t * _arcEnd.y;
              const z = inv * inv * _arcStart.z + 2 * inv * t * _arcMid.z + t * t * _arcEnd.z;
              posAttr.setXYZ(i, x, y, z);
            }
            posAttr.needsUpdate = true;
            wp.material.color.set(wireColorRef.current);
            wp.line.visible = true;
          } else {
            wp.line.visible = false;
          }
        } else {
          wp.anchorRing.visible = false;
          wp.line.visible = false;
        }

        if (isBuild && hov.hoveredSocketId && !isDraggingPartRef.current) {
          const hc = getSocketCoord(hov.hoveredSocketId);
          wp.hoverRing.position.set(hc.pos.x, hc.pos.y + 0.016, hc.pos.z);
          wp.hoverRing.visible = true;
        } else {
          wp.hoverRing.visible = false;
        }

        const selId = isBuild ? selectedPartIdRef.current : null;
        const selPart = selId ? customPartsRef.current.find((p) => p.id === selId) : null;
        if (selPart) {
          wp.selectedRing.position.set(
            selPart.worldPos.x,
            selPart.placementMode === 'bench' ? 0.04 : BB_TOP_Y + 0.014,
            selPart.worldPos.z,
          );
          const scale =
            selPart.kind === 'lcd1602'
              ? 3.2
              : selPart.kind === 'servo' ||
                  selPart.kind === 'ultrasonic' ||
                  selPart.kind === 'oled' ||
                  selPart.kind === 'dcmotor'
                ? 2.1
                : 1.05;
          wp.selectedRing.scale.set(scale, scale, scale);
          wp.selectedRing.visible = true;
        } else {
          wp.selectedRing.visible = false;
        }

        const targets = isBuild ? guidedTargetSocketsRef.current : [];
        wp.targetRings.forEach((ring, idx) => {
          if (idx < targets.length) {
            const c = getSocketCoord(targets[idx]);
            ring.position.set(c.pos.x, c.pos.y + 0.018, c.pos.z);
            ring.visible = true;
          } else {
            ring.visible = false;
          }
        });

        const hazards =
          isBuild && sim.solveResult.hasShortCircuit ? sim.solveResult.shortSocketIds : [];
        wp.hazardRings.forEach((ring, idx) => {
          if (idx < hazards.length) {
            const c = getSocketCoord(hazards[idx]);
            ring.position.set(c.pos.x, c.pos.y + 0.02, c.pos.z);
            ring.visible = true;
          } else {
            ring.visible = false;
          }
        });
      }

      hoverLabelSprite.update(hov.hoveredPartLabel, hov.hoveredPartPos, delta);
      wb.renderFrame();

      if (wb.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      wb.renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      wb.renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      partsRef.current.forEach((p) => p.dispose());
      customHandlesRef.current.forEach((c) => {
        c.handle.dispose();
        c.extraDisposables.forEach((d) => d.dispose());
      });
      wiresRef.current.forEach((w) => w.dispose());
      studentWireHandlesRef.current.forEach((w) => w.dispose());
      partsRef.current = [];
      customHandlesRef.current = [];
      wiresRef.current = [];
      studentWireHandlesRef.current = [];

      if (boardModelRef.current) {
        boardModelRef.current.disposables.forEach((d) => d.dispose());
        boardModelRef.current = null;
      }

      hoverLabelSprite.dispose();
      breadboardModelRef.current?.dispose();
      interaction.dispose();
      wb.dispose();
      sceneHandleRef.current = null;
      boardRootRef.current = null;
      breadboardRootRef.current = null;
      breadboardModelRef.current = null;
      interactionRef.current = null;
      circuitRootRef.current = null;
      customRootRef.current = null;
      studentWiresRootRef.current = null;
      wirePreviewRef.current = null;
      dragGhostRef.current = null;
    };
  }, [simRef]);

  // 1a. Switchable 3D Microcontroller Board (Arduino Uno R3 | Arduino Nano | ESP32 DevKit)
  useEffect(() => {
    const wb = sceneHandleRef.current;
    const bRoot = boardRootRef.current;
    if (!wb || !bRoot) return;

    setActiveBoardId(boardId);

    if (boardModelRef.current) {
      bRoot.remove(boardModelRef.current.handle.group);
      boardModelRef.current.disposables.forEach((d) => d.dispose());
      boardModelRef.current = null;
    }

    const boardDisposables: { dispose: () => void }[] = [];
    const boardTrack = <T extends { dispose: () => void }>(res: T): T => {
      boardDisposables.push(res);
      return res;
    };

    const nextBoard = createBoardModel3D(boardId, wb.maxAnisotropy, boardTrack);
    bRoot.add(nextBoard.group);
    boardModelRef.current = { handle: nextBoard, disposables: boardDisposables };
    unoResetMeshRef.current = nextBoard.resetHitMesh;
    unoTriggerPressRef.current = nextBoard.triggerResetPress;
    syncActiveInteractionTargets();
  }, [boardId]);

  // 1b. STRICT MODE ISOLATION: Show ONLY active mode's 3D roots & interaction targets
  useEffect(() => {
    if (circuitRootRef.current) {
      circuitRootRef.current.visible = workbenchMode === 'autowire';
    }
    if (customRootRef.current) {
      customRootRef.current.visible = workbenchMode === 'build';
    }
    if (studentWiresRootRef.current) {
      studentWiresRootRef.current.visible = workbenchMode === 'build';
    }
    interactionRef.current?.setInteractionMode(workbenchMode, buildTool);
    syncActiveInteractionTargets();
  }, [workbenchMode, buildTool]);

  // 1c. Build or Resize Solderless Breadboard Mesh & Shadow Coverage Whenever bbCols Changes
  useEffect(() => {
    const wb = sceneHandleRef.current;
    const bbRoot = breadboardRootRef.current;
    if (!wb || !bbRoot) return;

    setBreadboardColumns(bbCols);
    if (breadboardModelRef.current) {
      bbRoot.remove(breadboardModelRef.current.group);
      breadboardModelRef.current.dispose();
      breadboardModelRef.current = null;
    }

    const nextBreadboard = createBreadboardModel3D(wb.maxAnisotropy, bbCols);
    bbRoot.add(nextBreadboard.group);
    breadboardModelRef.current = nextBreadboard;
    wb.setShadowBounds(getBbRightX(bbCols) + 3.4);
  }, [bbCols]);

  // 2. Rebuild Auto-Wire 3D Parts & Wire Harness Whenever Assembly Plan or Board Changes
  useEffect(() => {
    const root = circuitRootRef.current;
    const interaction = interactionRef.current;
    if (!root || !interaction) return;

    setActiveBoardId(boardId);

    partsRef.current.forEach((p) => {
      root.remove(p.group);
      p.dispose();
    });
    wiresRef.current.forEach((w) => {
      root.remove(w.group);
      w.dispose();
    });
    partsRef.current = [];
    wiresRef.current = [];

    const nextParts: AnyPart3DHandle[] = [];
    const nextWires: WireMeshHandle[] = [];
    const interactiveTargets: THREE.Object3D[] = [];

    const maxAniso = sceneHandleRef.current?.maxAnisotropy ?? 8;

    assemblyPlan.leds.forEach((ledSpec, idx) => {
      const led = createLed3D({
        pin: ledSpec.pin,
        colorName: ledSpec.colorName,
        anodeSocketId: ledSpec.anodeSocketId,
        cathodeSocketId: ledSpec.cathodeSocketId,
        enablePointLight: idx < 4,
      });
      nextParts.push(led);
      root.add(led.group);
      interactiveTargets.push(led.labelHitMesh);

      const res = createAxialResistor3D({
        fromSocketId: ledSpec.resFromSocketId,
        toSocketId: ledSpec.resToSocketId,
        maxAnisotropy: maxAniso,
      });
      nextParts.push(res);
      root.add(res.group);
      interactiveTargets.push(res.labelHitMesh);
    });

    if (assemblyPlan.rgb) {
      const rgb = createRgbLed3D({ socketIds: assemblyPlan.rgb.socketIds });
      nextParts.push(rgb);
      root.add(rgb.group);
      interactiveTargets.push(rgb.labelHitMesh);

      assemblyPlan.rgb.resPairs.forEach(([fromId, toId]) => {
        const res = createAxialResistor3D({
          fromSocketId: fromId,
          toSocketId: toId,
          maxAnisotropy: maxAniso,
        });
        nextParts.push(res);
        root.add(res.group);
        interactiveTargets.push(res.labelHitMesh);
      });
    }

    if (assemblyPlan.pot) {
      const pot = createPotentiometer3D({
        analogPin: assemblyPlan.pot.analogPin,
        legSocketIds: assemblyPlan.pot.legSocketIds,
      });
      nextParts.push(pot);
      root.add(pot.group);
      interactiveTargets.push(pot.hitMesh);
    }

    if (assemblyPlan.ldr) {
      const ldr = createLdr3D({
        analogPin: assemblyPlan.ldr.analogPin,
        legSocketIds: assemblyPlan.ldr.legSocketIds,
        maxAnisotropy: maxAniso,
      });
      nextParts.push(ldr);
      root.add(ldr.group);
      interactiveTargets.push(ldr.labelHitMesh);
    }

    if (assemblyPlan.dht11) {
      const dht = createDht113D({
        pin: assemblyPlan.dht11.pin,
        legSocketIds: assemblyPlan.dht11.legSocketIds,
        maxAnisotropy: maxAniso,
      });
      nextParts.push(dht);
      root.add(dht.group);
      interactiveTargets.push(dht.labelHitMesh);
    }

    if (assemblyPlan.button) {
      const btn = createPushbutton3D({
        pin: assemblyPlan.button.pin,
        legSocketIds: assemblyPlan.button.legSocketIds,
      });
      nextParts.push(btn);
      root.add(btn.group);
      interactiveTargets.push(btn.hitMesh);
    }

    if (assemblyPlan.slideSwitch) {
      const sw = createSlideSwitch3D({
        pin: assemblyPlan.slideSwitch.pin,
        legSocketIds: assemblyPlan.slideSwitch.legSocketIds,
      });
      nextParts.push(sw);
      root.add(sw.group);
      interactiveTargets.push(sw.hitMesh);
    }

    if (assemblyPlan.sevenSeg) {
      const seg = createSevenSeg3D({
        pin: assemblyPlan.sevenSeg.pin,
        legSocketIds: assemblyPlan.sevenSeg.legSocketIds,
      });
      nextParts.push(seg);
      root.add(seg.group);
      interactiveTargets.push(seg.labelHitMesh);
    }

    if (assemblyPlan.buzzer) {
      const buz = createBuzzer3D({
        pin: assemblyPlan.buzzer.pin,
        legSocketIds: assemblyPlan.buzzer.legSocketIds,
      });
      nextParts.push(buz);
      root.add(buz.group);
      interactiveTargets.push(buz.labelHitMesh);
    }

    if (assemblyPlan.ultrasonic) {
      const us = createUltrasonic3D({
        trigPin: assemblyPlan.ultrasonic.trigPin,
        echoPin: assemblyPlan.ultrasonic.echoPin,
        legSocketIds: assemblyPlan.ultrasonic.legSocketIds,
      });
      nextParts.push(us);
      root.add(us.group);
      interactiveTargets.push(us.targetHitMesh, us.labelHitMesh);
      if (workbenchModeRef.current === 'autowire') {
        interaction.setUltrasonicRailBounds(us.railOriginZ, us.railLength);
      }
    }

    if (assemblyPlan.servo) {
      const srv = createServo3D({
        pin: assemblyPlan.servo.pin,
        worldPos: assemblyPlan.servo.worldPos,
      });
      nextParts.push(srv);
      root.add(srv.group);
      interactiveTargets.push(srv.labelHitMesh);
    }

    if (assemblyPlan.motor) {
      const fan = createDcFan3D({
        dirPin: assemblyPlan.motor.dirPin,
        pwmPin: assemblyPlan.motor.pwmPin,
        worldPos: assemblyPlan.motor.worldPos,
      });
      nextParts.push(fan);
      root.add(fan.group);
      interactiveTargets.push(fan.labelHitMesh);
    }

    if (assemblyPlan.lcd) {
      const lcd = createLcd16023D({
        worldPos: assemblyPlan.lcd.worldPos,
        maxAnisotropy: maxAniso,
      });
      nextParts.push(lcd);
      root.add(lcd.group);
      interactiveTargets.push(lcd.labelHitMesh);
    }

    if (assemblyPlan.oled) {
      const oled = createOled128x643D({
        worldPos: assemblyPlan.oled.worldPos,
        maxAnisotropy: maxAniso,
      });
      nextParts.push(oled);
      root.add(oled.group);
      interactiveTargets.push(oled.labelHitMesh);
    }

    assemblyPlan.wires.forEach((wireSpec) => {
      const wire = buildManhattanWireMesh(wireSpec, 'wire');
      nextWires.push(wire);
      root.add(wire.group);
      interactiveTargets.push(wire.hitMesh);
    });

    partsRef.current = nextParts;
    wiresRef.current = nextWires;
    mainTargetsRef.current = interactiveTargets;
    syncActiveInteractionTargets();
  }, [assemblyPlan, boardId]);

  // 3. Rebuild Build Mode Student Parts (All 15 Component Families) & Student-Drawn Wires
  useEffect(() => {
    const customRoot = customRootRef.current;
    const studentWiresRoot = studentWiresRootRef.current;
    const interaction = interactionRef.current;
    if (!customRoot || !studentWiresRoot || !interaction) return;

    setActiveBoardId(boardId);

    customHandlesRef.current.forEach((item) => {
      customRoot.remove(item.handle.group);
      item.handle.dispose();
      item.extraDisposables.forEach((d) => d.dispose());
    });
    customHandlesRef.current = [];
    unregisterOffboardSocketsWithPrefix('offboard:student_servo_');
    unregisterOffboardSocketsWithPrefix('offboard:custom-');

    studentWireHandlesRef.current.forEach((w) => {
      studentWiresRoot.remove(w.group);
      w.dispose();
    });
    studentWireHandlesRef.current = [];

    const nextRuntimes: CustomPartRuntime[] = [];
    const nextCustomTargets: THREE.Object3D[] = [];
    const maxAniso = sceneHandleRef.current?.maxAnisotropy ?? 8;
    const cols = getBbCols();

    customParts.forEach((part, idx) => {
      const col = Math.min(cols - 2, part.bbCol ?? Math.floor(cols / 2));

      if (part.kind === 'led') {
        const extraDisposables: { dispose: () => void }[] = [];
        const row = part.bbRow ?? (part.bbHalf === 'bottom' ? 'g' : 'd');
        const raw0 = part.socketIds?.[0] ?? bbHoleId(row, col);
        const raw1 = part.socketIds?.[1] ?? bbHoleId(row, Math.min(cols - 1, col + 1));
        const anodeId = part.reversed ? raw1 : raw0;
        const cathodeId = part.reversed ? raw0 : raw1;

        const led = createLed3D({
          pin: 100 + idx,
          colorName: part.colorName ?? 'red',
          anodeSocketId: anodeId,
          cathodeSocketId: cathodeId,
          enablePointLight: idx < 6,
        });

        const hitGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.9, 16);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        extraDisposables.push(hitGeo, hitMat);
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        const p0 = getSocketCoord(anodeId).pos;
        const p1 = getSocketCoord(cathodeId).pos;
        const centerX = (p0.x + p1.x) / 2;
        const centerZ = (p0.z + p1.z) / 2;
        const cname =
          (part.colorName ?? 'red').charAt(0).toUpperCase() + (part.colorName ?? 'red').slice(1);
        hitMesh.position.set(centerX, BB_TOP_Y + 0.42, centerZ);
        hitMesh.userData = {
          interactiveType: 'custom_led',
          customId: part.id,
          partLabel: `${cname} LED (${part.reversed ? 'Flipped' : '+/-'})`,
          labelWorldPos: new THREE.Vector3(centerX, BB_TOP_Y + 0.96, centerZ),
        };
        led.group.add(hitMesh);

        customRoot.add(led.group);
        nextCustomTargets.push(hitMesh);
        nextRuntimes.push({ part, handle: led, extraDisposables });
      } else if (part.kind === 'resistor') {
        const fromId = part.socketIds?.[0] ?? bbHoleId('d', col);
        const toId = part.socketIds?.[1] ?? bbHoleId('g', col);
        const res = createAxialResistor3D({
          fromSocketId: fromId,
          toSocketId: toId,
          ohms: part.resistorOhms ?? 220,
          maxAnisotropy: maxAniso,
        });
        res.labelHitMesh.userData.interactiveType = 'student_part';
        res.labelHitMesh.userData.customId = part.id;
        customRoot.add(res.group);
        nextCustomTargets.push(res.labelHitMesh);
        nextRuntimes.push({ part, handle: res, extraDisposables: [] });
      } else if (part.kind === 'button') {
        const sockets: [string, string, string, string] =
          part.socketIds && part.socketIds.length >= 4
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2], part.socketIds[3]]
            : [
                bbHoleId('e', col),
                bbHoleId('e', Math.min(cols - 1, col + 1)),
                bbHoleId('f', col),
                bbHoleId('f', Math.min(cols - 1, col + 1)),
              ];
        const btn = createPushbutton3D({
          pin: 200 + idx,
          customId: part.id,
          legSocketIds: sockets,
        });
        customRoot.add(btn.group);
        nextCustomTargets.push(btn.hitMesh);
        nextRuntimes.push({ part, handle: btn, extraDisposables: [] });
      } else if (part.kind === 'slideswitch') {
        const row = part.bbRow ?? 'd';
        const c = Math.min(cols - 3, col);
        const sockets: [string, string, string] =
          part.socketIds && part.socketIds.length >= 3
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2]]
            : [bbHoleId(row, c), bbHoleId(row, c + 1), bbHoleId(row, c + 2)];
        const sw = createSlideSwitch3D({
          pin: 250 + idx,
          customId: part.id,
          legSocketIds: sockets,
        });
        sw.hitMesh.userData.interactiveType = 'custom_slideswitch';
        sw.hitMesh.userData.customId = part.id;
        customRoot.add(sw.group);
        nextCustomTargets.push(sw.hitMesh);
        nextRuntimes.push({ part, handle: sw, extraDisposables: [] });
      } else if (part.kind === 'pot') {
        const row = part.bbRow ?? 'h';
        const c = Math.min(cols - 3, col);
        const sockets: [string, string, string] =
          part.socketIds && part.socketIds.length >= 3
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2]]
            : [bbHoleId(row, c), bbHoleId(row, c + 1), bbHoleId(row, c + 2)];
        const pot = createPotentiometer3D({
          customId: part.id,
          legSocketIds: sockets,
        });
        customRoot.add(pot.group);
        nextCustomTargets.push(pot.hitMesh);
        nextRuntimes.push({ part, handle: pot, extraDisposables: [] });
      } else if (part.kind === 'ldr') {
        const row = part.bbRow ?? 'c';
        const sockets: [string, string] =
          part.socketIds && part.socketIds.length >= 2
            ? [part.socketIds[0], part.socketIds[1]]
            : [bbHoleId(row, col), bbHoleId(row, Math.min(cols - 1, col + 1))];
        const ldr = createLdr3D({
          analogPin: 'A0',
          legSocketIds: sockets,
          maxAnisotropy: maxAniso,
          customId: part.id,
        });
        ldr.labelHitMesh.userData.interactiveType = 'student_part';
        ldr.labelHitMesh.userData.customId = part.id;
        customRoot.add(ldr.group);
        nextCustomTargets.push(ldr.labelHitMesh);
        nextRuntimes.push({ part, handle: ldr, extraDisposables: [] });
      } else if (part.kind === 'dht11') {
        const row = part.bbRow ?? 'c';
        const c = Math.min(cols - 3, col);
        const sockets: [string, string, string] =
          part.socketIds && part.socketIds.length >= 3
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2]]
            : [bbHoleId(row, c), bbHoleId(row, c + 1), bbHoleId(row, c + 2)];
        const dht = createDht113D({
          pin: 7,
          legSocketIds: sockets,
          maxAnisotropy: maxAniso,
          customId: part.id,
        });
        dht.labelHitMesh.userData.interactiveType = 'student_part';
        dht.labelHitMesh.userData.customId = part.id;
        customRoot.add(dht.group);
        nextCustomTargets.push(dht.labelHitMesh);
        nextRuntimes.push({ part, handle: dht, extraDisposables: [] });
      } else if (part.kind === 'sevenseg') {
        const c = Math.min(cols - 4, col);
        const sockets: [string, string, string, string] =
          part.socketIds && part.socketIds.length >= 4
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2], part.socketIds[3]]
            : [bbHoleId('e', c), bbHoleId('e', c + 2), bbHoleId('f', c), bbHoleId('f', c + 2)];
        const seg = createSevenSeg3D({
          pin: 8,
          legSocketIds: sockets,
          customId: part.id,
        });
        seg.labelHitMesh.userData.interactiveType = 'student_part';
        seg.labelHitMesh.userData.customId = part.id;
        customRoot.add(seg.group);
        nextCustomTargets.push(seg.labelHitMesh);
        nextRuntimes.push({ part, handle: seg, extraDisposables: [] });
      } else if (part.kind === 'buzzer') {
        const row = part.bbRow ?? 'd';
        const c = Math.min(cols - 3, col);
        const raw0 = part.socketIds?.[0] ?? bbHoleId(row, c);
        const raw1 = part.socketIds?.[1] ?? bbHoleId(row, c + 2);
        const sockets: [string, string] = part.reversed ? [raw1, raw0] : [raw0, raw1];
        const buz = createBuzzer3D({
          pin: 300 + idx,
          legSocketIds: sockets,
          customId: part.id,
        });
        customRoot.add(buz.group);
        nextCustomTargets.push(buz.labelHitMesh);
        nextRuntimes.push({ part, handle: buz, extraDisposables: [] });
      } else if (part.kind === 'rgb') {
        const row = part.bbRow ?? 'd';
        const c = Math.min(cols - 4, col);
        const sockets: [string, string, string, string] =
          part.socketIds && part.socketIds.length >= 4
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2], part.socketIds[3]]
            : [bbHoleId(row, c), bbHoleId(row, c + 1), bbHoleId(row, c + 2), bbHoleId(row, c + 3)];
        const rgb = createRgbLed3D({ socketIds: sockets });
        rgb.labelHitMesh.userData.interactiveType = 'student_part';
        rgb.labelHitMesh.userData.customId = part.id;
        rgb.labelHitMesh.userData.partLabel = 'RGB LED (R · - · G · B)';
        customRoot.add(rgb.group);
        nextCustomTargets.push(rgb.labelHitMesh);
        nextRuntimes.push({ part, handle: rgb, extraDisposables: [] });
      } else if (part.kind === 'servo') {
        const sx = getBbRightX(cols) + 2.15;
        const sz = part.worldPos.z;
        const srv = createServo3D({
          pin: 400 + idx,
          worldPos: new THREE.Vector3(sx, 0, sz),
          socketPrefix: `offboard:student_servo_${part.id}`,
          customId: part.id,
        });
        customRoot.add(srv.group);
        nextCustomTargets.push(srv.labelHitMesh);
        nextRuntimes.push({ part, handle: srv, extraDisposables: [] });
      } else if (part.kind === 'dcmotor') {
        const sx = getBbRightX(cols) + 2.15;
        const sz = part.worldPos.z;
        const fan = createDcFan3D({
          dirPin: 4,
          pwmPin: 5,
          worldPos: new THREE.Vector3(sx, 0, sz),
          customId: part.id,
        });
        customRoot.add(fan.group);
        nextCustomTargets.push(fan.labelHitMesh);
        nextRuntimes.push({ part, handle: fan, extraDisposables: [] });
      } else if (part.kind === 'lcd1602') {
        const lcd = createLcd16023D({
          worldPos: new THREE.Vector3(part.worldPos.x, 0, part.worldPos.z),
          maxAnisotropy: maxAniso,
          customId: part.id,
        });
        customRoot.add(lcd.group);
        nextCustomTargets.push(lcd.labelHitMesh);
        nextRuntimes.push({ part, handle: lcd, extraDisposables: [] });
      } else if (part.kind === 'oled') {
        const oled = createOled128x643D({
          worldPos: new THREE.Vector3(part.worldPos.x, 0, part.worldPos.z),
          maxAnisotropy: maxAniso,
          customId: part.id,
        });
        customRoot.add(oled.group);
        nextCustomTargets.push(oled.labelHitMesh);
        nextRuntimes.push({ part, handle: oled, extraDisposables: [] });
      } else if (part.kind === 'ultrasonic') {
        const c = Math.max(2, Math.min(cols - 6, col));
        const sockets: [string, string, string, string] =
          part.socketIds && part.socketIds.length >= 4
            ? [part.socketIds[0], part.socketIds[1], part.socketIds[2], part.socketIds[3]]
            : [bbHoleId('j', c), bbHoleId('j', c + 1), bbHoleId('j', c + 2), bbHoleId('j', c + 3)];
        const us = createUltrasonic3D({
          trigPin: 9,
          echoPin: 10,
          legSocketIds: sockets,
        });
        us.labelHitMesh.userData.interactiveType = 'student_part';
        us.labelHitMesh.userData.customId = part.id;
        us.labelHitMesh.userData.partLabel = 'HC-SR04 (VCC·TRIG·ECHO·GND)';
        customRoot.add(us.group);
        nextCustomTargets.push(us.targetHitMesh, us.labelHitMesh);
        if (workbenchModeRef.current === 'build') {
          interaction.setUltrasonicRailBounds(us.railOriginZ, us.railLength);
        }
        nextRuntimes.push({ part, handle: us, extraDisposables: [] });
      }
    });

    // Route all student wires using the 3D Grid Lane-Reservation A* router with vertical DuPont boots
    const nextStudentWires: WireMeshHandle[] = [];
    const nextStudentWireTargets: THREE.Object3D[] = [];
    if (studentWires.length > 0) {
      const obstacles = buildStudentPartObstacles(customParts);
      const rawSpecs: WireNetSpec[] = studentWires.map((w, i) => ({
        id: w.id,
        fromSocketId: w.fromSocketId,
        toSocketId: w.toSocketId,
        color: w.color,
        label:
          w.label ??
          `${formatSocketShortLabel(w.fromSocketId)} → ${formatSocketShortLabel(w.toSocketId)}`,
        lane: i,
      }));
      const routed = routeCircuitWiresWithAvoidance(rawSpecs, obstacles);
      routed.forEach((spec) => {
        const meshHandle = buildManhattanWireMesh(spec, 'student_wire');
        nextStudentWires.push(meshHandle);
        studentWiresRoot.add(meshHandle.group);
        nextStudentWireTargets.push(meshHandle.hitMesh);
      });
    }

    customHandlesRef.current = nextRuntimes;
    customTargetsRef.current = nextCustomTargets;
    studentWireHandlesRef.current = nextStudentWires;
    studentWireTargetsRef.current = nextStudentWireTargets;
    syncActiveInteractionTargets();
  }, [customParts, studentWires, bbCols, boardId]);

  const hasActiveHover = Boolean(hoverTarget);
  useEffect(() => {
    if (!hasActiveHover) return;
    const id = window.setInterval(() => setHoverLiveTick((t) => (t + 1) & 255), 140);
    return () => window.clearInterval(id);
  }, [hasActiveHover]);

  const clearDragOverlay = () => {
    isDraggingPartRef.current = false;
    if (dragGhostRef.current) dragGhostRef.current.group.visible = false;
    breadboardModelRef.current?.setRowHighlightState({
      validRows: [],
      activeRows: [],
      hoveredStrip: null,
      powerRailHighlight: null,
      snapPinPositions: [],
    });
    setDragPreview((prev) => (prev === null ? prev : null));
  };

  const handleCanvasDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (workbenchModeRef.current !== 'build') return;
    const hasCustomPart =
      e.dataTransfer.types.includes(CUSTOM_PART_DRAG_MIME) ||
      e.dataTransfer.types.includes('text/plain');
    if (!hasCustomPart) return;
    e.preventDefault();
    isDraggingPartRef.current = true;

    const wb = sceneHandleRef.current;
    if (!wb) return;
    const hitPoint = raycastBreadboardSurface(
      e.clientX,
      e.clientY,
      wb.renderer.domElement,
      wb.camera,
      breadboardModelRef.current?.rayTargets,
    );
    if (!hitPoint) {
      clearDragOverlay();
      return;
    }

    const activePayload = activeDragPayloadRef.current;
    const kind = activePayload?.kind ?? 'led';
    const snap = snapPartToBreadboardGrid(
      hitPoint.x,
      hitPoint.z,
      kind,
      activePayload?.colorName,
    );

    const candidateForCheck = {
      kind,
      centerWorldPos: snap.centerWorldPos,
      vertical: kind === 'resistor' && snap.bbHalf === 'center',
      bbHalf: snap.bbHalf,
      socketIds: snap.socketIds,
    };
    const collision = snap.valid
      ? checkPartFootprintCollision(candidateForCheck, customPartsRef.current)
      : { blocked: false };

    const isBlocked = collision.blocked;
    e.dataTransfer.dropEffect = isBlocked ? 'none' : 'copy';

    if (dragGhostRef.current) {
      const ghost = dragGhostRef.current;
      ghost.group.visible = snap.valid;
      ghost.material.color.setHex(isBlocked ? 0xef4444 : 0x38bdf8);
      if (snap.valid) {
        ghost.group.position.set(
          snap.centerWorldPos.x,
          isBenchMountKind(kind) ? 0 : BB_TOP_Y,
          snap.centerWorldPos.z,
        );
        ghost.led.visible = kind === 'led';
        ghost.resistor.visible = kind === 'resistor';
        ghost.resistor.rotation.y = snap.bbHalf === 'center' ? Math.PI / 2 : 0;
        ghost.button.visible = kind === 'button';
        ghost.pot.visible = kind === 'pot';
        ghost.buzzer.visible = kind === 'buzzer';
        ghost.rgb.visible = kind === 'rgb';
        ghost.servo.visible = kind === 'servo' || kind === 'dcmotor';
        ghost.ultrasonic.visible = kind === 'ultrasonic';
        ghost.genericBox.visible =
          kind === 'lcd1602' ||
          kind === 'oled' ||
          kind === 'ldr' ||
          kind === 'dht11' ||
          kind === 'sevenseg' ||
          kind === 'slideswitch';
      }
    }

    breadboardModelRef.current?.setRowHighlightState({
      validRows: isBlocked ? [] : snap.validRows,
      activeRows: isBlocked ? [] : snap.activeRows,
      hoveredStrip: null,
      powerRailHighlight: null,
      snapPinPositions: isBlocked ? [] : snap.pinPositions,
    });

    const nextLabel = isBlocked
      ? `Space blocked — overlaps existing ${collision.reason ?? 'part'}`
      : snap.label;
    setDragPreview((prev) =>
      prev && prev.label === nextLabel && prev.blocked === isBlocked
        ? prev
        : { label: nextLabel, blocked: isBlocked },
    );
  };

  const buildSocketIdsForPlacedPart = (
    id: string,
    kind: CustomPlacedPart['kind'],
    snapSockets: string[],
  ): string[] => {
    if (kind === 'servo') {
      return [
        `offboard:student_servo_${id}:vcc`,
        `offboard:student_servo_${id}:gnd`,
        `offboard:student_servo_${id}:sig`,
      ];
    }
    if (kind === 'dcmotor') {
      return [`offboard:${id}:dir`, `offboard:${id}:pwm`, `offboard:${id}:gnd`];
    }
    if (kind === 'lcd1602') {
      return [
        `offboard:${id}:vcc`,
        `offboard:${id}:gnd`,
        `offboard:${id}:sda`,
        `offboard:${id}:scl`,
      ];
    }
    if (kind === 'oled') {
      return [
        `offboard:${id}:vcc`,
        `offboard:${id}:gnd`,
        `offboard:${id}:scl`,
        `offboard:${id}:sda`,
      ];
    }
    return snapSockets;
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (workbenchModeRef.current !== 'build') return;
    const raw =
      e.dataTransfer.getData(CUSTOM_PART_DRAG_MIME) || e.dataTransfer.getData('text/plain');
    clearDragOverlay();
    activeDragPayloadRef.current = null;
    if (!raw) return;

    let payload: CustomPartDragPayload | null = null;
    try {
      payload = JSON.parse(raw) as CustomPartDragPayload;
    } catch {
      return;
    }
    if (!payload || !payload.kind) return;

    e.preventDefault();
    const wb = sceneHandleRef.current;
    if (!wb) return;
    const hitPoint = raycastBreadboardSurface(
      e.clientX,
      e.clientY,
      wb.renderer.domElement,
      wb.camera,
      breadboardModelRef.current?.rayTargets,
    );
    if (!hitPoint) return;

    const snap = snapPartToBreadboardGrid(
      hitPoint.x,
      hitPoint.z,
      payload.kind,
      payload.colorName,
    );
    if (!snap.valid) return;

    const collision = checkPartFootprintCollision(
      {
        kind: payload.kind,
        centerWorldPos: snap.centerWorldPos,
        vertical: payload.kind === 'resistor' && snap.bbHalf === 'center',
        bbHalf: snap.bbHalf,
        socketIds: snap.socketIds,
      },
      customPartsRef.current,
    );
    if (collision.blocked) return;

    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onPlaceCustomPart({
      id,
      kind: payload.kind,
      colorName: payload.colorName,
      resistorOhms: payload.kind === 'resistor' ? payload.resistorOhms ?? 220 : undefined,
      placementMode: isBenchMountKind(payload.kind) ? 'bench' : 'breadboard',
      bbCol: snap.bbCol,
      bbRow: snap.bbRow,
      bbHalf: snap.bbHalf,
      vertical: payload.kind === 'resistor' && snap.bbHalf === 'center',
      socketIds: buildSocketIdsForPlacedPart(id, payload.kind, snap.socketIds),
      worldPos: snap.centerWorldPos,
    });
  };

  const handleQuickAddCustomPart = (payload: CustomPartDragPayload) => {
    const cols = getBbCols();
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Bench-mounted parts: find an open bench slot without overlapping existing bench parts
    if (isBenchMountKind(payload.kind)) {
      const candidatePositions: Array<{ x: number; y: number; z: number }> =
        payload.kind === 'lcd1602'
          ? [
              { x: BB_POS.x - 1.4, y: 0, z: -4.25 },
              { x: BB_POS.x + 3.2, y: 0, z: -4.25 },
              { x: BB_POS.x - 5.6, y: 0, z: -4.25 },
            ]
          : payload.kind === 'oled'
            ? [
                { x: BB_POS.x + 2.4, y: 0, z: -4.2 },
                { x: BB_POS.x - 1.2, y: 0, z: -4.2 },
                { x: BB_POS.x + 5.2, y: 0, z: -4.2 },
              ]
            : [
                { x: getBbRightX(cols) + 2.15, y: 0, z: -1.1 },
                { x: getBbRightX(cols) + 2.15, y: 0, z: 1.55 },
                { x: getBbRightX(cols) + 2.15, y: 0, z: -3.2 },
              ];

      const chosen =
        candidatePositions.find(
          (pos) =>
            !checkPartFootprintCollision(
              { kind: payload.kind, centerWorldPos: pos, socketIds: [] },
              customParts,
            ).blocked,
        ) ?? candidatePositions[0];

      onPlaceCustomPart({
        id,
        kind: payload.kind,
        placementMode: 'bench',
        socketIds: buildSocketIdsForPlacedPart(id, payload.kind, []),
        worldPos: chosen,
      });
      return;
    }

    // Breadboard-mounted parts: scan columns & preferred Z rows for the first collision-free slot
    const preferredZs =
      payload.kind === 'button' || payload.kind === 'resistor' || payload.kind === 'sevenseg'
        ? [BB_POS.z]
        : payload.kind === 'ultrasonic'
          ? [BB_POS.z + 1.416]
          : payload.kind === 'pot'
            ? [BB_POS.z + 0.908, BB_POS.z - 0.908]
            : [BB_POS.z - 0.654, BB_POS.z + 0.654, BB_POS.z - 1.162, BB_POS.z + 1.162];

    let bestSnap: ReturnType<typeof snapPartToBreadboardGrid> | null = null;
    outer: for (const tz of preferredZs) {
      for (let col = 2; col < cols - 4; col += 2) {
        const snap = snapPartToBreadboardGrid(
          BB_POS.x + bbColLocalX(col, cols),
          tz,
          payload.kind,
          payload.colorName,
        );
        if (!snap.valid) continue;
        const coll = checkPartFootprintCollision(
          {
            kind: payload.kind,
            centerWorldPos: snap.centerWorldPos,
            vertical: payload.kind === 'resistor' && snap.bbHalf === 'center',
            bbHalf: snap.bbHalf,
            socketIds: snap.socketIds,
          },
          customParts,
        );
        if (!coll.blocked) {
          bestSnap = snap;
          break outer;
        }
      }
    }

    if (!bestSnap) {
      bestSnap = snapPartToBreadboardGrid(
        BB_POS.x + bbColLocalX(Math.min(cols - 5, 3), cols),
        preferredZs[0],
        payload.kind,
        payload.colorName,
      );
    }

    onPlaceCustomPart({
      id,
      kind: payload.kind,
      colorName: payload.colorName,
      resistorOhms: payload.kind === 'resistor' ? payload.resistorOhms ?? 220 : undefined,
      placementMode: 'breadboard',
      bbCol: bestSnap.bbCol,
      bbHalf: bestSnap.bbHalf,
      bbRow: bestSnap.bbRow,
      vertical: payload.kind === 'resistor' && bestSnap.bbHalf === 'center',
      socketIds: bestSnap.socketIds,
      worldPos: bestSnap.centerWorldPos,
    });
  };

  // Mode-isolated socket role map (Auto-Wire never shows Build Mode part roles and vice versa)
  const socketRoleMap = useMemo(() => {
    const exact = new Map<string, string>();
    const strip = new Map<string, string>();

    const stripKeyFor = (socketId: string): string | null => {
      const m = /^bb:([a-j]):(\d+)$/.exec(socketId);
      if (!m) return null;
      return `${m[2]}:${m[1] <= 'e' ? 'top' : 'bot'}`;
    };

    const setRole = (socketId: string, desc: string) => {
      if (!exact.has(socketId)) exact.set(socketId, desc);
      const sk = stripKeyFor(socketId);
      if (sk && !strip.has(sk)) strip.set(sk, desc);
    };

    if (workbenchMode === 'autowire') {
      assemblyPlan.leds.forEach((l) => {
        const cname = l.colorName.charAt(0).toUpperCase() + l.colorName.slice(1);
        setRole(l.anodeSocketId, `${cname} LED Anode (+)`);
        setRole(l.cathodeSocketId, `${cname} LED Cathode (-)`);
        setRole(l.resFromSocketId, `220Ω Resistor · LED D${l.pin}`);
        setRole(l.resToSocketId, `220Ω Resistor · LED D${l.pin}`);
        exact.set(`uno:${l.pin}`, `${cname} LED Signal`);
      });

      if (assemblyPlan.rgb) {
        setRole(assemblyPlan.rgb.socketIds[0], 'RGB LED Red');
        setRole(assemblyPlan.rgb.socketIds[1], 'RGB LED Common Cathode');
        setRole(assemblyPlan.rgb.socketIds[2], 'RGB LED Green');
        setRole(assemblyPlan.rgb.socketIds[3], 'RGB LED Blue');
      }

      if (assemblyPlan.button) {
        assemblyPlan.button.legSocketIds.forEach((id) =>
          setRole(id, `Pushbutton D${assemblyPlan.button!.pin}`),
        );
      }
      if (assemblyPlan.pot) {
        setRole(assemblyPlan.pot.legSocketIds[0], 'Potentiometer +5V');
        setRole(assemblyPlan.pot.legSocketIds[1], `Potentiometer Wiper (${assemblyPlan.pot.analogPin})`);
        setRole(assemblyPlan.pot.legSocketIds[2], 'Potentiometer GND');
      }
      if (assemblyPlan.buzzer) {
        setRole(assemblyPlan.buzzer.legSocketIds[0], `Piezo Buzzer (+) D${assemblyPlan.buzzer.pin}`);
        setRole(assemblyPlan.buzzer.legSocketIds[1], 'Piezo Buzzer (-)');
      }
      if (assemblyPlan.ultrasonic) {
        setRole(assemblyPlan.ultrasonic.legSocketIds[0], 'HC-SR04 VCC (+5V)');
        setRole(assemblyPlan.ultrasonic.legSocketIds[1], `HC-SR04 TRIG (D${assemblyPlan.ultrasonic.trigPin})`);
        setRole(assemblyPlan.ultrasonic.legSocketIds[2], `HC-SR04 ECHO (D${assemblyPlan.ultrasonic.echoPin})`);
        setRole(assemblyPlan.ultrasonic.legSocketIds[3], 'HC-SR04 GND');
      }

      assemblyPlan.wires.forEach((w) => {
        if (!disconnectedWireIds.has(w.id)) {
          setRole(w.fromSocketId, w.label);
          setRole(w.toSocketId, w.label);
        }
      });
    } else {
      customParts.forEach((p) => {
        if (p.kind === 'led' && p.socketIds.length >= 2) {
          const cname =
            (p.colorName ?? 'red').charAt(0).toUpperCase() + (p.colorName ?? 'red').slice(1);
          setRole(p.reversed ? p.socketIds[1] : p.socketIds[0], `${cname} LED Anode (+)`);
          setRole(p.reversed ? p.socketIds[0] : p.socketIds[1], `${cname} LED Cathode (-)`);
        } else if (p.kind === 'resistor' && p.socketIds.length >= 2) {
          const lbl = formatResistorLabel(p.resistorOhms ?? 220);
          setRole(p.socketIds[0], `${lbl} Lead`);
          setRole(p.socketIds[1], `${lbl} Lead`);
        } else if (p.kind === 'button') {
          p.socketIds.forEach((sid, i) =>
            setRole(sid, i < 2 ? 'Pushbutton Side A' : 'Pushbutton Side B'),
          );
        } else if (p.kind === 'slideswitch' && p.socketIds.length >= 3) {
          setRole(p.socketIds[0], 'Slide Switch OFF Throw');
          setRole(p.socketIds[1], 'Slide Switch Common');
          setRole(p.socketIds[2], 'Slide Switch ON Throw');
        } else if (p.kind === 'pot' && p.socketIds.length >= 3) {
          setRole(p.socketIds[0], 'Potentiometer Outer Pin');
          setRole(p.socketIds[1], 'Potentiometer Wiper (Signal)');
          setRole(p.socketIds[2], 'Potentiometer Outer Pin');
        } else if (p.kind === 'ldr' && p.socketIds.length >= 2) {
          setRole(p.socketIds[0], 'LDR Light Sensor Leg A');
          setRole(p.socketIds[1], 'LDR Light Sensor Leg B');
        } else if (p.kind === 'dht11' && p.socketIds.length >= 3) {
          setRole(p.socketIds[0], 'DHT11 VCC');
          setRole(p.socketIds[1], 'DHT11 DATA');
          setRole(p.socketIds[2], 'DHT11 GND');
        } else if (p.kind === 'buzzer' && p.socketIds.length >= 2) {
          setRole(p.reversed ? p.socketIds[1] : p.socketIds[0], 'Piezo Buzzer (+)');
          setRole(p.reversed ? p.socketIds[0] : p.socketIds[1], 'Piezo Buzzer (-)');
        } else if (p.kind === 'rgb' && p.socketIds.length >= 4) {
          setRole(p.socketIds[0], 'RGB LED Red (R)');
          setRole(p.socketIds[1], 'RGB Common Cathode (-)');
          setRole(p.socketIds[2], 'RGB LED Green (G)');
          setRole(p.socketIds[3], 'RGB LED Blue (B)');
        } else if (p.kind === 'ultrasonic' && p.socketIds.length >= 4) {
          setRole(p.socketIds[0], 'HC-SR04 VCC (+5V)');
          setRole(p.socketIds[1], 'HC-SR04 TRIG');
          setRole(p.socketIds[2], 'HC-SR04 ECHO');
          setRole(p.socketIds[3], 'HC-SR04 GND');
        } else if (p.kind === 'servo' && p.socketIds.length >= 3) {
          exact.set(p.socketIds[0], 'SG90 Servo +5V (VCC)');
          exact.set(p.socketIds[1], 'SG90 Servo GND');
          exact.set(p.socketIds[2], 'SG90 Servo Signal (SIG)');
        } else if (p.kind === 'dcmotor' && p.socketIds.length >= 3) {
          exact.set(p.socketIds[0], 'DC Fan DIR');
          exact.set(p.socketIds[1], 'DC Fan PWM Speed');
          exact.set(p.socketIds[2], 'DC Fan GND');
        } else if ((p.kind === 'lcd1602' || p.kind === 'oled') && p.socketIds.length >= 4) {
          const name = p.kind === 'lcd1602' ? '16×2 LCD' : 'OLED';
          p.socketIds.forEach((sid) => {
            const suf = sid.split(':').pop()?.toUpperCase() ?? 'PIN';
            exact.set(sid, `${name} ${suf}`);
          });
        } else if (p.kind === 'sevenseg' && p.socketIds.length >= 2) {
          setRole(p.socketIds[0], '7-Segment Data');
          setRole(p.socketIds[1], '7-Segment GND');
        }
      });
    }

    return { exact, strip };
  }, [workbenchMode, assemblyPlan, customParts, disconnectedWireIds]);

  const boardShort = (BOARD_PROFILES[boardId] ?? BOARD_PROFILES['uno-hc05']).shortLabel.toUpperCase();
  const logicV = (BOARD_PROFILES[boardId] ?? BOARD_PROFILES['uno-hc05']).logicVoltage;

  const formatPinVoltage = (pinKey: string | undefined): string => {
    if (!pinKey) return 'READY';
    if (pinKey === '5V') return '5.0V';
    if (pinKey === '3.3V') return '3.3V';
    if (pinKey === 'SDA' || pinKey === 'SCL') return 'I2C BUS';
    if (pinKey.startsWith('GND')) return '0.0V';
    if (pinKey.startsWith('A')) {
      const adc = analogValuesRef.current[pinKey as AnalogPinName] ?? 0;
      return `${((adc / 1023) * logicV).toFixed(1)}V`;
    }
    const num = parseInt(pinKey, 10);
    if (!Number.isNaN(num)) {
      const st = pinStatesRef.current[num];
      if (!isRunningRef.current || !st || st.mode === 'idle') return '0.0V LOW';
      if (st.mode === 'digital' || st.mode === 'input')
        return st.value ? `${logicV.toFixed(1)}V HIGH` : '0.0V LOW';
      if (st.mode === 'pwm') return `PWM ${Math.round((st.value / 255) * 100)}%`;
      if (st.mode === 'servo') return `${st.value}°`;
      if (st.mode === 'buzzer') return `${st.value}Hz`;
    }
    return 'READY';
  };

  const activeChannels = useMemo(() => {
    const ch = new Set<string>();
    if (workbenchMode === 'build') {
      Object.values(solveResult.partBindings).forEach((b) => {
        if (b.kind === 'led' && typeof b.signalPin === 'number') ch.add(String(b.signalPin));
        if (b.kind === 'button' && b.signalPin !== null) ch.add(String(b.signalPin));
        if (b.kind === 'slideswitch' && b.signalPin !== null) ch.add(String(b.signalPin));
        if (b.kind === 'pot' && b.analogPin) ch.add(b.analogPin);
        if (b.kind === 'ldr' && b.analogPin) ch.add(b.analogPin);
        if (b.kind === 'dht11' && b.dataPin !== null) ch.add(String(b.dataPin));
        if (b.kind === 'buzzer' && b.signalPin !== null) ch.add(String(b.signalPin));
        if (b.kind === 'servo' && b.signalPin !== null) ch.add(String(b.signalPin));
        if (b.kind === 'dcmotor' && typeof b.pwmPin === 'number') ch.add(String(b.pwmPin));
        if (b.kind === 'ultrasonic' && b.trigPin !== null) ch.add(String(b.trigPin));
        if (b.kind === 'rgb') {
          if (typeof b.rPin === 'number') ch.add(String(b.rPin));
          if (typeof b.gPin === 'number') ch.add(String(b.gPin));
          if (typeof b.bPin === 'number') ch.add(String(b.bPin));
        }
      });
    } else {
      assemblyPlan.leds.forEach((l) => ch.add(String(l.pin)));
      if (assemblyPlan.rgb) {
        ch.add(String(assemblyPlan.rgb.rPin));
        ch.add(String(assemblyPlan.rgb.gPin));
        ch.add(String(assemblyPlan.rgb.bPin));
      }
      if (assemblyPlan.button) ch.add(String(assemblyPlan.button.pin));
      if (assemblyPlan.pot) ch.add(assemblyPlan.pot.analogPin);
      if (assemblyPlan.ldr) ch.add(assemblyPlan.ldr.analogPin);
      if (assemblyPlan.dht11) ch.add(String(assemblyPlan.dht11.pin));
      if (assemblyPlan.buzzer) ch.add(String(assemblyPlan.buzzer.pin));
      if (assemblyPlan.servo) ch.add(String(assemblyPlan.servo.pin));
      if (assemblyPlan.ultrasonic) ch.add(String(assemblyPlan.ultrasonic.trigPin));
    }
    if (ch.size === 0) ch.add('13');
    return Array.from(ch);
  }, [workbenchMode, assemblyPlan, solveResult]);

  const probeText = useMemo(() => {
    if (!hoveredWireId || workbenchMode !== 'autowire') return null;
    const wire = assemblyPlan.wires.find((w) => w.id === hoveredWireId);
    if (!wire) return null;
    if (disconnectedWireIds.has(wire.id)) {
      return `${wire.label} · OPEN (Click to replug)`;
    }
    return `${wire.label} · ${formatPinVoltage(wire.pinKey)} (Click to unplug)`;
  }, [hoveredWireId, workbenchMode, assemblyPlan.wires, disconnectedWireIds]);

  let floatingPill: { primary: string; secondary: string; dotColor: string } | null = null;
  if (hoverTarget && !dragPreview) {
    if (hoverTarget.hoverReset) {
      floatingPill = {
        primary: 'RESET',
        secondary: `Restart ${boardShort} Sketch`,
        dotColor: '#EF4444',
      };
    } else if (workbenchMode === 'build' && hoverTarget.studentWireId) {
      const wire = studentWires.find((w) => w.id === hoverTarget.studentWireId);
      if (wire) {
        floatingPill = {
          primary: `${formatSocketShortLabel(wire.fromSocketId)} → ${formatSocketShortLabel(wire.toSocketId)}`,
          secondary: buildTool === 'delete' ? 'Click to unplug wire' : 'Jumper Wire',
          dotColor: buildTool === 'delete' ? '#EF4444' : wire.color,
        };
      }
    } else if (workbenchMode === 'autowire' && hoverTarget.wireId) {
      const wire = assemblyPlan.wires.find((w) => w.id === hoverTarget.wireId);
      if (wire) {
        const isOpen = disconnectedWireIds.has(wire.id);
        floatingPill = {
          primary: wire.label,
          secondary: isOpen ? 'OPEN (Click to replug)' : formatPinVoltage(wire.pinKey),
          dotColor: isOpen ? '#EF4444' : wire.color,
        };
      }
    } else if (hoverTarget.slideSwitchId) {
      const isOn = Boolean(slideSwitchStates[hoverTarget.slideSwitchId]);
      floatingPill = {
        primary: 'Slide Switch',
        secondary: isOn ? 'ON — Click to switch OFF' : 'OFF — Click to switch ON',
        dotColor: isOn ? '#06B6D4' : '#94A3B8',
      };
    } else if (hoverTarget.socketId) {
      const sid = hoverTarget.socketId;
      const wireHint =
        workbenchMode === 'build'
          ? pendingWireStartSocketId
            ? 'Click to connect wire'
            : buildTool === 'wire'
              ? 'Click to start wire'
              : null
          : null;

      if (sid.startsWith('uno:')) {
        const pinName = sid.slice(4);
        const displayPin = /^\d+$/.test(pinName)
          ? `${boardShort} D${pinName}`
          : pinName.startsWith('GND')
            ? `${boardShort} GND`
            : `${boardShort} ${pinName}`;
        const role = socketRoleMap.exact.get(sid);
        const stateStr = formatPinVoltage(pinName);
        floatingPill = {
          primary: displayPin,
          secondary: wireHint ? `${stateStr} · ${wireHint}` : role ? `${stateStr} · ${role}` : stateStr,
          dotColor: stateStr.includes('HIGH') || stateStr.includes('5.0V') || stateStr.includes('3.3V') ? '#22C55E' : '#38BDF8',
        };
      } else if (sid.startsWith('offboard:')) {
        const role = socketRoleMap.exact.get(sid) ?? formatSocketShortLabel(sid);
        floatingPill = {
          primary: formatSocketShortLabel(sid),
          secondary: wireHint ? `${role} · ${wireHint}` : role,
          dotColor: sid.endsWith(':vcc') ? '#DC2626' : sid.endsWith(':gnd') ? '#64748B' : '#F59E0B',
        };
      } else if (sid.startsWith('bb:')) {
        const parts = sid.split(':');
        const rowOrRail = parts[1];
        const idxNum = Number(parts[2]);
        if (rowOrRail.includes('Vcc')) {
          const powered =
            workbenchMode === 'build' ? solveResult.has5vRail : !disconnectedWireIds.has('pwr_5v');
          floatingPill = {
            primary: 'BB +Power Rail',
            secondary: wireHint
              ? `${powered ? `${logicV}V` : 'Unpowered'} · ${wireHint}`
              : powered
                ? `${logicV}V Power`
                : 'Unpowered (Wire from 5V/3.3V)',
            dotColor: '#DC2626',
          };
        } else if (rowOrRail.includes('Gnd')) {
          const grounded = workbenchMode === 'build' ? solveResult.hasGndRail : true;
          floatingPill = {
            primary: 'BB GND Rail',
            secondary: wireHint
              ? `${grounded ? '0.0V' : 'Unconnected'} · ${wireHint}`
              : grounded
                ? '0.0V Ground'
                : 'Unconnected (Wire from GND)',
            dotColor: '#64748B',
          };
        } else {
          const stripKey = `${idxNum}:${rowOrRail <= 'e' ? 'top' : 'bot'}`;
          const role = socketRoleMap.exact.get(sid) ?? socketRoleMap.strip.get(stripKey);
          floatingPill = {
            primary: `BB ${rowOrRail}${idxNum + 1}`,
            secondary: wireHint
              ? role
                ? `${role} · ${wireHint}`
                : wireHint
              : role
                ? role
                : `5-Hole Strip (${rowOrRail <= 'e' ? 'a–e' : 'f–j'}${idxNum + 1})`,
            dotColor: role ? '#38BDF8' : '#94A3B8',
          };
        }
      }
    } else if (workbenchMode === 'build' && hoverTarget.customLedId) {
      const p = customParts.find((c) => c.id === hoverTarget.customLedId);
      if (p) {
        const cname =
          (p.colorName ?? 'red').charAt(0).toUpperCase() + (p.colorName ?? 'red').slice(1);
        const b = solveResult.partBindings[p.id];
        const status =
          b?.kind === 'led'
            ? b.reversed
              ? 'Reversed Polarity — Click Flip +/-'
              : b.signalPin !== null && b.grounded
                ? b.hasResistor
                  ? `Wired to ${b.signalPin === '5V' ? '5V' : `D${b.signalPin}`} (${b.resistorOhms ?? 220}Ω)`
                  : 'Missing Series Resistor!'
                : 'Unwired — Use Wire Tool (W)'
            : 'Unwired';
        floatingPill = {
          primary: `${cname} LED`,
          secondary: buildTool === 'delete' ? 'Click to delete' : status,
          dotColor: b?.kind === 'led' && b.energized ? '#22C55E' : '#38BDF8',
        };
      }
    } else if (workbenchMode === 'build' && hoverTarget.customButtonId) {
      const pressed = Boolean(customPressedButtons[hoverTarget.customButtonId]);
      floatingPill = {
        primary: 'Pushbutton',
        secondary: buildTool === 'delete' ? 'Click to delete' : pressed ? 'PRESSED' : 'Hold to press',
        dotColor: pressed ? '#38BDF8' : '#94A3B8',
      };
    } else if (workbenchMode === 'build' && hoverTarget.customPotId) {
      const val = customPotValues[hoverTarget.customPotId] ?? 512;
      floatingPill = {
        primary: 'Potentiometer',
        secondary: buildTool === 'delete' ? 'Click to delete' : `Value ${val} (Drag left/right)`,
        dotColor: '#F59E0B',
      };
    }
  }

  const containerW = mountRef.current?.clientWidth ?? 900;
  const tooltipLeft = hoverTarget
    ? Math.max(12, Math.min(containerW - 260, hoverTarget.x + 14))
    : 0;
  const tooltipTop = hoverTarget ? Math.max(54, hoverTarget.y - 36) : 0;

  return (
    <div
      className="relative w-full h-full min-h-[340px] bg-[#141E26] overflow-hidden select-none"
      onDragOver={handleCanvasDragOver}
      onDragLeave={clearDragOverlay}
      onDrop={handleCanvasDrop}
    >
      <div ref={mountRef} className="w-full h-full" />

      {dragPreview && (
        <div
          className={`pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-[6px] bg-[#0F172A] border text-[11px] font-mono font-semibold shadow-md ${
            dragPreview.blocked
              ? 'border-[#EF4444] text-[#FCA5A5]'
              : 'border-[#38BDF8] text-[#7DD3FC]'
          }`}
        >
          {dragPreview.label}
        </div>
      )}

      {floatingPill && hoverTarget && (
        <div
          className="pointer-events-none absolute z-30 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#0B121D] border border-[#38BDF8]/55 text-[11px] font-mono text-white shadow-md whitespace-nowrap"
          style={{ left: tooltipLeft, top: tooltipTop }}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: floatingPill.dotColor }}
            aria-hidden="true"
          />
          <span className="font-bold text-[#E2E8F0]">{floatingPill.primary}</span>
          <span className="text-[#64748B]">•</span>
          <span className="text-[#7DD3FC]">{floatingPill.secondary}</span>
        </div>
      )}

      <ScopeHud
        boardId={boardId}
        onBoardChange={onBoardChange}
        standaloneBuildMode={standaloneBuildMode}
        workbenchMode={workbenchMode}
        onWorkbenchModeChange={onWorkbenchModeChange}
        buildTool={buildTool}
        onBuildToolChange={onBuildToolChange}
        wireColor={wireColor}
        onWireColorChange={onWireColorChange}
        pendingWireStartSocketId={pendingWireStartSocketId}
        onCancelPendingWire={onCancelPendingWire}
        canUndo={canUndo}
        onUndo={onUndo}
        onClearBuildBench={onClearBuildBench}
        selectedPartId={selectedPartId}
        onSelectPart={onSelectPart}
        onFlipPartPolarity={onFlipPartPolarity}
        onRotateResistor={onRotateResistor}
        onUpdateStudentPart={onUpdateStudentPart}
        buildSubMode={buildSubMode}
        onBuildSubModeChange={onBuildSubModeChange}
        activeChallengeId={activeChallengeId}
        onSelectChallenge={onSelectChallenge}
        completedChallengeIds={completedChallengeIds}
        stepResults={stepResults}
        solveResult={solveResult}
        studentWires={studentWires}
        onLoadChallengeBlocks={onLoadChallengeBlocks}
        bbCols={bbCols}
        minBbCols={minBbCols}
        onBbColsChange={onBbColsChange}
        isRunning={isRunning}
        showAllKit={showAllKit}
        stepLabel={stepLabel}
        probeText={probeText}
        disconnectedCount={disconnectedWireIds.size}
        activePins={activeChannels}
        assemblyPlan={assemblyPlan}
        pressedButtons={pressedButtons}
        analogValues={analogValues}
        ultrasonicCm={ultrasonicCm}
        ambientLightPct={ambientLightPct}
        onAmbientLightChange={onAmbientLightChange}
        dhtTempC={dhtTempC}
        onDhtTempChange={onDhtTempChange}
        dhtHumidityPct={dhtHumidityPct}
        onDhtHumidityChange={onDhtHumidityChange}
        slideSwitchStates={slideSwitchStates}
        onToggleSlideSwitch={onToggleSlideSwitch}
        customParts={customParts}
        customLedLit={customLedLit}
        customPressedButtons={customPressedButtons}
        customPotValues={customPotValues}
        pinStatesRef={pinStatesRef}
        analogValuesRef={analogValuesRef}
        isRunningRef={isRunningRef}
        savedCircuitName={savedCircuitName}
        hasUnsavedChanges={hasUnsavedChanges}
        manualPinStates={manualPinStates}
        onManualPinChange={onManualPinChange}
        onSaveCircuit={onSaveCircuit}
        onOpenCircuitLibrary={onOpenCircuitLibrary}
        onOpenSchematic={onOpenSchematic}
        onOpenInBlocksCoder={onOpenInBlocksCoder}
        onBackToBlocks={onBackToBlocks}
        onToggleRun={onToggleRun}
        onStopReset={onStopReset}
        onResetRestart={() => {
          unoTriggerPressRef.current?.();
          onResetRestart();
        }}
        onToggleAllKit={onToggleAllKit}
        onResetCamera={() => sceneHandleRef.current?.triggerCameraReset()}
        onReconnectAllWires={onReconnectAllWires}
        onQuickAddCustomPart={handleQuickAddCustomPart}
        onRemoveCustomPart={onRemoveCustomPart}
        onClearCustomParts={onClearCustomParts}
        onToggleCustomLed={onToggleCustomLed}
        onCustomButtonChange={onCustomButtonChange}
        onCustomPotChange={onCustomPotChange}
        onButtonChange={onButtonChange}
        onPotChange={onPotChange}
        onUltrasonicDistanceChange={onUltrasonicDistanceChange}
        onDragPayloadChange={(payload) => {
          activeDragPayloadRef.current = payload;
          if (!payload) clearDragOverlay();
        }}
      />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#141E26] text-[#E2E8F0] p-4 text-center">
          <div className="text-xs font-bold">3D Workbench Paused</div>
          <div className="text-[11px] text-[#94A3B8] mt-1">
            WebGL context interrupted — restoring scene.
          </div>
        </div>
      )}
    </div>
  );
}
