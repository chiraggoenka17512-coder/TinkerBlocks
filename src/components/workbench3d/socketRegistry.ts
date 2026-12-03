import * as THREE from 'three';
import type { BoardId } from '../../arduino/types';
import type { StudentPart, StudentPartKind } from './studentCircuitTypes';

export const PITCH = 0.254; // Standard 2.54mm breadboard & header pitch in cm

// Board Anchor Dimensions & Placement
export const UNO_POS = new THREE.Vector3(-4.65, 0, 0);
export const UNO_W = 6.86;
export const UNO_D = 5.33;
export const UNO_THICK = 0.16;
export const UNO_PCB_BOTTOM_Y = 0.12;
export const UNO_PCB_TOP_Y = UNO_PCB_BOTTOM_Y + UNO_THICK; // 0.28
export const UNO_SOCKET_TOP_Y = UNO_PCB_TOP_Y + 0.725; // 1.005

// Compact Nano & ESP32 board envelope dimensions (centered at UNO_POS)
export const NANO_W = 4.7;
export const NANO_D = 2.25;
export const NANO_SOCKET_TOP_Y = UNO_PCB_TOP_Y + 0.66; // 0.94

export const ESP32_W = 5.6;
export const ESP32_D = 3.05;
export const ESP32_SOCKET_TOP_Y = UNO_PCB_TOP_Y + 0.66; // 0.94

// Standard Solderless Breadboard Dimensions & Placement
export const BB_MIN_COLS = 30;
export const BB_MAX_COLS = 60;
export const BB_LEFT_X = -0.35;
export const BB_D = 5.56;
export const BB_TOP_Y = 0.86;

let currentBbCols = 30;
let currentBoardId: BoardId = 'uno-hc05';

export function getActiveBoardId(): BoardId {
  return currentBoardId;
}

export function getBbCols(): number {
  return currentBbCols;
}

export function getBbWidth(cols = currentBbCols): number {
  return (cols - 1) * PITCH + 1.034; // 8.40 cm at 30 cols
}

export function getBbRightX(cols = currentBbCols): number {
  return BB_LEFT_X + getBbWidth(cols);
}

export function getBbRailHoleCount(cols = currentBbCols): number {
  let count = 0;
  while (bbRailColForIndex(count) < cols) {
    count++;
  }
  return count;
}

export let BB_W = getBbWidth(currentBbCols);
export const BB_POS = new THREE.Vector3(BB_LEFT_X + BB_W / 2, 0, 0);

export type BreadboardRow = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j';
export type BreadboardRail = 'topVcc' | 'topGnd' | 'botGnd' | 'botVcc';

export const BB_ROWS: BreadboardRow[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

// Local Z coordinates on the solderless breadboard
export const BB_LOCAL_Z: Record<BreadboardRow | BreadboardRail, number> = {
  topVcc: -2.28,
  topGnd: -1.98,
  a: -1.416,
  b: -1.162,
  c: -0.908,
  d: -0.654,
  e: -0.4,
  f: 0.4,
  g: 0.654,
  h: 0.908,
  i: 1.162,
  j: 1.416,
  botGnd: 1.98,
  botVcc: 2.28,
};

export function bbColLocalX(col: number, cols = currentBbCols): number {
  return -(((cols - 1) * PITCH) / 2) + col * PITCH;
}

export function bbRailColForIndex(railIdx: number): number {
  const group = Math.floor(railIdx / 5);
  const offset = railIdx % 5;
  return 1 + group * 6 + offset;
}

export interface SocketCoord {
  id: string;
  pos: THREE.Vector3;
  zone:
    | 'uno_top'
    | 'uno_bot'
    | 'bb_top_rail'
    | 'bb_main_top'
    | 'bb_main_bot'
    | 'bb_bot_rail'
    | 'offboard';
  col?: number;
}

// Uno Pin Mapping (matches physical Uno R3 header spacing)
const UNO_TOP_LEFT_PINS = ['SCL', 'SDA', 'AREF', 'GND_TOP', '13', '12', '11', '10', '9', '8'] as const;
const UNO_TOP_RIGHT_PINS = ['7', '6', '5', '4', '3', '2', '1', '0'] as const;
const UNO_POWER_PINS = ['NC', 'IOREF', 'RESET', '3.3V', '5V', 'GND_BOT', 'GND_BOT2', 'VIN'] as const;
const UNO_ANALOG_PINS = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'] as const;

// Nano 15-pin top & bottom header layouts (logical IDs kept compatible with `uno:*` net solver!)
export const NANO_TOP_PINS = [
  '12',
  '11',
  '10',
  '9',
  '8',
  '7',
  '6',
  '5',
  '4',
  '3',
  '2',
  'GND_TOP',
  'RESET',
  '0',
  '1',
] as const;

export const NANO_BOT_PINS = [
  '13',
  '3.3V',
  'AREF',
  'A0',
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'SDA',
  'SCL',
  '5V',
  'GND_BOT2',
  'GND_BOT',
  'VIN',
] as const;

// ESP32 DevKit 15-pin dual-row layout (mapped cleanly to logical pin IDs with real GPIO display labels)
export const ESP32_TOP_PINS = [
  'GND_TOP',
  '13',
  '12',
  '11',
  '10',
  '9',
  '8',
  '7',
  '6',
  '5',
  '4',
  '3',
  '2',
  'SDA',
  'SCL',
] as const;

export const ESP32_BOT_PINS = [
  '3.3V',
  'RESET',
  'A0',
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  '0',
  '1',
  'AREF',
  'GND_BOT2',
  'GND_BOT',
  '5V',
  'VIN',
] as const;

export const ESP32_SILKSCREEN_TOP = [
  'GND',
  'G13',
  'G12',
  'G14',
  'G27',
  'G26',
  'G25',
  'G19',
  'G18',
  'G5',
  'G17',
  'G16',
  'G4',
  'G21',
  'G22',
] as const;

export const ESP32_SILKSCREEN_BOT = [
  '3V3',
  'EN',
  'VP',
  'VN',
  'G34',
  'G35',
  'G32',
  'G33',
  'RX0',
  'TX0',
  'G15',
  'GND',
  'GND',
  '5V',
  'VIN',
] as const;

const REGISTRY = new Map<string, SocketCoord>();

function registerBoardSockets(): void {
  if (currentBoardId === 'nano') {
    const startX = -((NANO_TOP_PINS.length - 1) * PITCH) / 2;
    const topZ = -0.78;
    const botZ = 0.78;
    NANO_TOP_PINS.forEach((pin, idx) => {
      const id = `uno:${pin}`;
      REGISTRY.set(id, {
        id,
        pos: new THREE.Vector3(UNO_POS.x + startX + idx * PITCH, NANO_SOCKET_TOP_Y, UNO_POS.z + topZ),
        zone: 'uno_top',
      });
    });
    NANO_BOT_PINS.forEach((pin, idx) => {
      const id = `uno:${pin}`;
      REGISTRY.set(id, {
        id,
        pos: new THREE.Vector3(UNO_POS.x + startX + idx * PITCH, NANO_SOCKET_TOP_Y, UNO_POS.z + botZ),
        zone: 'uno_bot',
      });
    });
    return;
  }

  if (currentBoardId === 'esp32-ble') {
    const startX = -((ESP32_TOP_PINS.length - 1) * PITCH) / 2 + 0.18;
    const topZ = -1.16;
    const botZ = 1.16;
    ESP32_TOP_PINS.forEach((pin, idx) => {
      const id = `uno:${pin}`;
      REGISTRY.set(id, {
        id,
        pos: new THREE.Vector3(
          UNO_POS.x + startX + idx * PITCH,
          ESP32_SOCKET_TOP_Y,
          UNO_POS.z + topZ,
        ),
        zone: 'uno_top',
      });
    });
    ESP32_BOT_PINS.forEach((pin, idx) => {
      const id = `uno:${pin}`;
      REGISTRY.set(id, {
        id,
        pos: new THREE.Vector3(
          UNO_POS.x + startX + idx * PITCH,
          ESP32_SOCKET_TOP_Y,
          UNO_POS.z + botZ,
        ),
        zone: 'uno_bot',
      });
    });
    return;
  }

  // Default: Arduino Uno R3
  UNO_TOP_LEFT_PINS.forEach((pin, idx) => {
    const lx = -1.651 + idx * PITCH;
    const lz = -2.28;
    const id = `uno:${pin}`;
    REGISTRY.set(id, {
      id,
      pos: new THREE.Vector3(UNO_POS.x + lx, UNO_SOCKET_TOP_Y, UNO_POS.z + lz),
      zone: 'uno_top',
    });
  });

  UNO_TOP_RIGHT_PINS.forEach((pin, idx) => {
    const lx = 1.04 + idx * PITCH;
    const lz = -2.28;
    const id = `uno:${pin}`;
    REGISTRY.set(id, {
      id,
      pos: new THREE.Vector3(UNO_POS.x + lx, UNO_SOCKET_TOP_Y, UNO_POS.z + lz),
      zone: 'uno_top',
    });
  });

  UNO_POWER_PINS.forEach((pin, idx) => {
    const lx = -0.88 + idx * PITCH;
    const lz = 2.28;
    const id = `uno:${pin}`;
    REGISTRY.set(id, {
      id,
      pos: new THREE.Vector3(UNO_POS.x + lx, UNO_SOCKET_TOP_Y, UNO_POS.z + lz),
      zone: 'uno_bot',
    });
  });

  UNO_ANALOG_PINS.forEach((pin, idx) => {
    const lx = 1.3 + idx * PITCH;
    const lz = 2.28;
    const id = `uno:${pin}`;
    REGISTRY.set(id, {
      id,
      pos: new THREE.Vector3(UNO_POS.x + lx, UNO_SOCKET_TOP_Y, UNO_POS.z + lz),
      zone: 'uno_bot',
    });
  });
}

function buildRegistry(forceRebuild = false) {
  if (REGISTRY.size > 0 && !forceRebuild) return;

  const offboardEntries: SocketCoord[] = [];
  if (forceRebuild) {
    for (const coord of REGISTRY.values()) {
      if (coord.zone === 'offboard') offboardEntries.push(coord);
    }
    REGISTRY.clear();
  }

  registerBoardSockets();

  for (let col = 0; col < currentBbCols; col++) {
    const wx = BB_POS.x + bbColLocalX(col, currentBbCols);
    BB_ROWS.forEach((row) => {
      const wz = BB_POS.z + BB_LOCAL_Z[row];
      const id = `bb:${row}:${col}`;
      REGISTRY.set(id, {
        id,
        pos: new THREE.Vector3(wx, BB_TOP_Y, wz),
        zone: row <= 'e' ? 'bb_main_top' : 'bb_main_bot',
        col,
      });
    });
  }

  const railCount = getBbRailHoleCount(currentBbCols);
  const rails: BreadboardRail[] = ['topVcc', 'topGnd', 'botGnd', 'botVcc'];
  rails.forEach((rail) => {
    const wz = BB_POS.z + BB_LOCAL_Z[rail];
    const zone = rail.startsWith('top') ? 'bb_top_rail' : 'bb_bot_rail';
    for (let i = 0; i < railCount; i++) {
      const col = bbRailColForIndex(i);
      const wx = BB_POS.x + bbColLocalX(col, currentBbCols);
      const id = `bb:${rail}:${i}`;
      REGISTRY.set(id, {
        id,
        pos: new THREE.Vector3(wx, BB_TOP_Y, wz),
        zone,
        col,
      });
    }
  });

  offboardEntries.forEach((entry) => {
    REGISTRY.set(entry.id, entry);
  });
}

buildRegistry();

export function setActiveBoardId(boardId: BoardId): void {
  if (boardId === currentBoardId && REGISTRY.size > 0) return;
  currentBoardId = boardId;
  buildRegistry(true);
}

export function setBreadboardColumns(cols: number): void {
  const clamped = Math.max(BB_MIN_COLS, Math.min(BB_MAX_COLS, Math.round(cols)));
  if (clamped === currentBbCols && REGISTRY.size > 0) return;
  currentBbCols = clamped;
  BB_W = getBbWidth(clamped);
  BB_POS.set(BB_LEFT_X + BB_W / 2, 0, 0);
  buildRegistry(true);
}

export function getSocketCoord(socketId: string): SocketCoord {
  const found = REGISTRY.get(socketId);
  if (found) return found;
  return {
    id: socketId,
    pos: new THREE.Vector3(BB_POS.x, BB_TOP_Y, BB_POS.z),
    zone: 'bb_main_top',
  };
}

export function bbHoleId(row: BreadboardRow, col: number): string {
  const clamped = Math.max(0, Math.min(currentBbCols - 1, Math.round(col)));
  return `bb:${row}:${clamped}`;
}

export function unoPinId(pinKey: string): string {
  return `uno:${pinKey}`;
}

export function nearestRailSocketId(
  rail: BreadboardRail,
  targetCol: number,
  offsetSteps = 0,
): string {
  const railCount = getBbRailHoleCount(currentBbCols);
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < railCount; i++) {
    const dist = Math.abs(bbRailColForIndex(i) - targetCol);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  const shifted = Math.max(0, Math.min(railCount - 1, bestIdx + offsetSteps));
  return `bb:${rail}:${shifted}`;
}

export function registerOffboardSocket(id: string, pos: THREE.Vector3): SocketCoord {
  const coord: SocketCoord = {
    id,
    pos: pos.clone(),
    zone: 'offboard',
  };
  REGISTRY.set(id, coord);
  return coord;
}

export function unregisterOffboardSocketsWithPrefix(prefix: string): void {
  for (const key of Array.from(REGISTRY.keys())) {
    if (key.startsWith(prefix)) {
      REGISTRY.delete(key);
    }
  }
}

export function formatSocketShortLabel(socketId: string): string {
  if (socketId.startsWith('uno:')) {
    const pin = socketId.slice(4);
    const boardPrefix =
      currentBoardId === 'nano' ? 'NANO' : currentBoardId === 'esp32-ble' ? 'ESP32' : 'UNO';
    if (/^\d+$/.test(pin)) return `${boardPrefix} D${pin}`;
    if (pin.startsWith('GND')) return `${boardPrefix} GND`;
    return `${boardPrefix} ${pin}`;
  }
  const mainMatch = /^bb:([a-j]):(\d+)$/.exec(socketId);
  if (mainMatch) {
    return `BB ${mainMatch[1]}${Number(mainMatch[2]) + 1}`;
  }
  const railMatch = /^bb:(topVcc|topGnd|botVcc|botGnd):(\d+)$/.exec(socketId);
  if (railMatch) {
    const rail = railMatch[1];
    return rail.includes('Vcc') ? 'BB +5V Rail' : 'BB GND Rail';
  }
  const offMatch = /^offboard:([^:]+):(.+)$/.exec(socketId);
  if (offMatch) {
    const raw = offMatch[1].toLowerCase();
    const label = raw.includes('servo')
      ? 'Servo'
      : raw.includes('lcd')
        ? 'LCD'
        : raw.includes('oled')
          ? 'OLED'
          : raw.includes('motor') || raw.includes('fan')
            ? 'DC Fan'
            : 'Module';
    return `${label} ${offMatch[2].toUpperCase()}`;
  }
  return socketId;
}

export function findNearestSocketAtPoint(
  unoHit: THREE.Vector3 | null,
  bbHit: THREE.Vector3 | null,
  offboardHit?: THREE.Vector3 | null,
): SocketCoord | null {
  let best: SocketCoord | null = null;
  let bestDistSq = Infinity;

  if (unoHit) {
    const maxR2 = 0.175 * 0.175;
    for (const coord of REGISTRY.values()) {
      if (coord.zone !== 'uno_top' && coord.zone !== 'uno_bot') continue;
      const dx = coord.pos.x - unoHit.x;
      const dz = coord.pos.z - unoHit.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= maxR2 && d2 < bestDistSq) {
        bestDistSq = d2;
        best = coord;
      }
    }
    if (best) return best;
  }

  if (offboardHit) {
    const maxR2 = 0.25 * 0.25;
    for (const coord of REGISTRY.values()) {
      if (coord.zone !== 'offboard') continue;
      const dx = coord.pos.x - offboardHit.x;
      const dz = coord.pos.z - offboardHit.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= maxR2 && d2 < bestDistSq) {
        bestDistSq = d2;
        best = coord;
      }
    }
    if (best) return best;
  }

  if (bbHit) {
    const maxR2 = 0.155 * 0.155;
    for (const coord of REGISTRY.values()) {
      if (
        coord.zone !== 'bb_main_top' &&
        coord.zone !== 'bb_main_bot' &&
        coord.zone !== 'bb_top_rail' &&
        coord.zone !== 'bb_bot_rail'
      ) {
        continue;
      }
      const dx = coord.pos.x - bbHit.x;
      const dz = coord.pos.z - bbHit.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= maxR2 && d2 < bestDistSq) {
        bestDistSq = d2;
        best = coord;
      }
    }
  }

  return best;
}

// ============================================================================
// Unified 3D Physical Footprint Anti-Intersection Engine
// ============================================================================

export interface FootprintBounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

/**
 * Returns the physical 3D world-space footprint envelope for any placed or previewed component.
 * Used by Build Mode drop-checks, resistor rotation guards, and the 3D wire router obstacle map.
 */
export function getPartFootprintBounds(spec: {
  kind: StudentPartKind;
  centerWorldPos: { x: number; y: number; z: number };
  vertical?: boolean;
  bbHalf?: 'top' | 'bottom' | 'center';
  socketIds?: string[];
}): FootprintBounds2D {
  const { x: cx, y: cy, z: cz } = spec.centerWorldPos;
  const baseY = cy || BB_TOP_Y;

  switch (spec.kind) {
    case 'led':
      return { minX: cx - 0.26, maxX: cx + 0.26, minZ: cz - 0.25, maxZ: cz + 0.25, maxY: baseY + 0.85 };
    case 'rgb':
      return { minX: cx - 0.44, maxX: cx + 0.44, minZ: cz - 0.27, maxZ: cz + 0.27, maxY: baseY + 0.88 };
    case 'resistor': {
      const isVert = Boolean(spec.vertical || spec.bbHalf === 'center');
      if (isVert) {
        return { minX: cx - 0.14, maxX: cx + 0.14, minZ: cz - 0.64, maxZ: cz + 0.64, maxY: baseY + 0.42 };
      }
      return { minX: cx - 0.52, maxX: cx + 0.52, minZ: cz - 0.14, maxZ: cz + 0.14, maxY: baseY + 0.42 };
    }
    case 'button':
      return { minX: cx - 0.34, maxX: cx + 0.34, minZ: cz - 0.46, maxZ: cz + 0.46, maxY: baseY + 0.56 };
    case 'slideswitch':
      return { minX: cx - 0.42, maxX: cx + 0.42, minZ: cz - 0.22, maxZ: cz + 0.22, maxY: baseY + 0.46 };
    case 'pot':
      return { minX: cx - 0.38, maxX: cx + 0.38, minZ: cz - 0.38, maxZ: cz + 0.38, maxY: baseY + 1.02 };
    case 'buzzer':
      return { minX: cx - 0.40, maxX: cx + 0.40, minZ: cz - 0.40, maxZ: cz + 0.40, maxY: baseY + 0.68 };
    case 'ldr':
      return { minX: cx - 0.26, maxX: cx + 0.26, minZ: cz - 0.22, maxZ: cz + 0.22, maxY: baseY + 0.54 };
    case 'dht11':
      return { minX: cx - 0.54, maxX: cx + 0.54, minZ: cz - 0.32, maxZ: cz + 0.32, maxY: baseY + 1.05 };
    case 'sevenseg':
      return { minX: cx - 0.58, maxX: cx + 0.58, minZ: cz - 0.72, maxZ: cz + 0.72, maxY: baseY + 0.64 };
    case 'ultrasonic':
      return { minX: cx - 1.04, maxX: cx + 1.04, minZ: cz - 0.24, maxZ: cz + 0.96, maxY: baseY + 1.15 };
    case 'servo':
      return { minX: cx - 1.18, maxX: cx + 1.18, minZ: cz - 0.74, maxZ: cz + 0.74, maxY: 1.5 };
    case 'dcmotor':
      return { minX: cx - 1.12, maxX: cx + 1.12, minZ: cz - 0.84, maxZ: cz + 0.84, maxY: 1.55 };
    case 'lcd1602':
      return { minX: cx - 2.15, maxX: cx + 2.15, minZ: cz - 1.05, maxZ: cz + 1.05, maxY: 1.35 };
    case 'oled':
      return { minX: cx - 1.18, maxX: cx + 1.18, minZ: cz - 0.88, maxZ: cz + 0.88, maxY: 1.05 };
  }
}

export function footprintsOverlap(a: FootprintBounds2D, b: FootprintBounds2D, margin = 0.02): boolean {
  return (
    a.minX < b.maxX - margin &&
    a.maxX > b.minX + margin &&
    a.minZ < b.maxZ - margin &&
    a.maxZ > b.minZ + margin
  );
}

export function checkPartFootprintCollision(
  candidate: {
    kind: StudentPartKind;
    centerWorldPos: { x: number; y: number; z: number };
    vertical?: boolean;
    bbHalf?: 'top' | 'bottom' | 'center';
    socketIds: string[];
  },
  existingParts: StudentPart[],
  ignorePartId?: string,
): { blocked: boolean; reason?: string } {
  const candBounds = getPartFootprintBounds(candidate);
  const candSockets = new Set(candidate.socketIds);

  for (const part of existingParts) {
    if (ignorePartId && part.id === ignorePartId) continue;

    // 1. Exact socket conflict
    for (const sid of part.socketIds) {
      if (candSockets.has(sid)) {
        return { blocked: true, reason: 'Pin hole already occupied' };
      }
    }

    // 2. Physical 3D body overlap conflict
    const partBounds = getPartFootprintBounds({
      kind: part.kind,
      centerWorldPos: part.worldPos,
      vertical: part.vertical,
      bbHalf: part.bbHalf,
      socketIds: part.socketIds,
    });
    if (footprintsOverlap(candBounds, partBounds, 0.025)) {
      return { blocked: true, reason: 'Space blocked by nearby component' };
    }
  }

  return { blocked: false };
}

/**
 * Computes the minimum breadboard column count required so no placed Build Mode part overhangs.
 */
export function getMinRequiredBbCols(parts: StudentPart[]): number {
  let maxColUsed = 0;
  for (const p of parts) {
    if (p.placementMode !== 'breadboard') continue;
    for (const sid of p.socketIds) {
      const m = /^bb:[a-j]:(\d+)$/.exec(sid);
      if (m) {
        maxColUsed = Math.max(maxColUsed, Number(m[1]) + 1);
      }
    }
    if (typeof p.bbCol === 'number') {
      const span =
        p.kind === 'ultrasonic'
          ? 6
          : p.kind === 'resistor' && !p.vertical
            ? 5
            : p.kind === 'rgb' || p.kind === 'sevenseg'
              ? 4
              : 3;
      maxColUsed = Math.max(maxColUsed, p.bbCol + span);
    }
  }
  return Math.max(BB_MIN_COLS, Math.min(BB_MAX_COLS, maxColUsed));
}

export interface BreadboardGridSnap {
  valid: boolean;
  blocked?: boolean;
  blockReason?: string;
  placementMode?: 'breadboard' | 'bench';
  bbCol: number;
  bbRow: BreadboardRow;
  bbHalf: 'top' | 'bottom' | 'center';
  socketIds: string[];
  pinPositions: THREE.Vector3[];
  validRows: BreadboardRow[];
  activeRows: BreadboardRow[];
  centerWorldPos: { x: number; y: number; z: number };
  label: string;
}

export type SnapPartKind = StudentPartKind;

export function isBenchMountKind(kind: StudentPartKind): boolean {
  return kind === 'servo' || kind === 'lcd1602' || kind === 'oled' || kind === 'dcmotor';
}

export function snapPartToBreadboardGrid(
  worldX: number,
  worldZ: number,
  kind: SnapPartKind,
  colorName?: string,
): BreadboardGridSnap {
  // Tabletop offboard modules snap neatly to dedicated desk docks around the breadboard
  if (kind === 'servo') {
    const sx = getBbRightX(currentBbCols) + 2.15;
    const sz = Math.max(-2.1, Math.min(2.1, worldZ));
    return {
      valid: true,
      placementMode: 'bench',
      bbCol: currentBbCols - 1,
      bbRow: 'e',
      bbHalf: 'center',
      socketIds: [],
      pinPositions: [],
      validRows: [],
      activeRows: [],
      centerWorldPos: { x: sx, y: 0, z: sz },
      label: 'SG90 Micro Servo -> Tabletop Mount (VCC · GND · SIG)',
    };
  }

  if (kind === 'dcmotor') {
    const sx = getBbRightX(currentBbCols) + 2.15;
    const sz = Math.max(-2.2, Math.min(2.2, worldZ));
    return {
      valid: true,
      placementMode: 'bench',
      bbCol: currentBbCols - 1,
      bbRow: 'e',
      bbHalf: 'center',
      socketIds: [],
      pinPositions: [],
      validRows: [],
      activeRows: [],
      centerWorldPos: { x: sx, y: 0, z: sz },
      label: 'Mini DC Fan/Motor -> Tabletop Mount (PWM · DIR · GND)',
    };
  }

  if (kind === 'lcd1602') {
    const sx = Math.max(BB_LEFT_X + 2.2, Math.min(getBbRightX(currentBbCols) - 2.0, worldX));
    const sz = -4.15;
    return {
      valid: true,
      placementMode: 'bench',
      bbCol: 10,
      bbRow: 'a',
      bbHalf: 'top',
      socketIds: [],
      pinPositions: [],
      validRows: [],
      activeRows: [],
      centerWorldPos: { x: sx, y: 0, z: sz },
      label: '16×2 I2C LCD Screen -> Desk Dock (VCC · GND · SDA · SCL)',
    };
  }

  if (kind === 'oled') {
    const sx = Math.max(BB_LEFT_X + 1.2, Math.min(getBbRightX(currentBbCols) - 1.2, worldX));
    const sz = -4.0;
    return {
      valid: true,
      placementMode: 'bench',
      bbCol: 20,
      bbRow: 'a',
      bbHalf: 'top',
      socketIds: [],
      pinPositions: [],
      validRows: [],
      activeRows: [],
      centerWorldPos: { x: sx, y: 0, z: sz },
      label: '128×64 OLED Display -> Desk Dock (VCC · GND · SCL · SDA)',
    };
  }

  const inBounds =
    Math.abs(worldX - BB_POS.x) <= BB_W / 2 + 0.75 &&
    Math.abs(worldZ - BB_POS.z) <= BB_D / 2 + 0.75;

  if (!inBounds) {
    return {
      valid: false,
      placementMode: 'breadboard',
      bbCol: 0,
      bbRow: 'd',
      bbHalf: 'top',
      socketIds: [],
      pinPositions: [],
      validRows: [],
      activeRows: [],
      centerWorldPos: { x: BB_POS.x, y: BB_TOP_Y, z: BB_POS.z },
      label: 'Drag onto Breadboard tie-points',
    };
  }

  const localX = worldX - BB_POS.x;
  const localZ = worldZ - BB_POS.z;

  let nearestRow: BreadboardRow = 'd';
  let bestRowDist = Infinity;
  for (const row of BB_ROWS) {
    const d = Math.abs(localZ - BB_LOCAL_Z[row]);
    if (d < bestRowDist) {
      bestRowDist = d;
      nearestRow = row;
    }
  }

  const cols = currentBbCols;
  const maxColIdx = cols - 1;
  const rawCol = Math.round((localX + (maxColIdx * PITCH) / 2) / PITCH);

  if (kind === 'button') {
    const col = Math.max(0, Math.min(cols - 2, rawCol));
    const socketIds = [
      bbHoleId('e', col),
      bbHoleId('e', col + 1),
      bbHoleId('f', col),
      bbHoleId('f', col + 1),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const cx = BB_POS.x + bbColLocalX(col, cols) + PITCH * 0.5;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: 'e',
      bbHalf: 'center',
      socketIds,
      pinPositions,
      validRows: ['e', 'f'],
      activeRows: ['e', 'f'],
      centerWorldPos: { x: cx, y: BB_TOP_Y, z: BB_POS.z },
      label: `Pushbutton -> e${col + 1}-f${col + 2}`,
    };
  }

  if (kind === 'sevenseg') {
    const col = Math.max(1, Math.min(cols - 5, rawCol - 1));
    const socketIds = [
      bbHoleId('e', col),
      bbHoleId('e', col + 3),
      bbHoleId('f', col),
      bbHoleId('f', col + 3),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const cx = (pinPositions[0].x + pinPositions[1].x) / 2;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: 'e',
      bbHalf: 'center',
      socketIds,
      pinPositions,
      validRows: ['e', 'f'],
      activeRows: ['e', 'f'],
      centerWorldPos: { x: cx, y: BB_TOP_Y, z: BB_POS.z },
      label: `7-Segment Display (SIG e${col + 1} · GND f${col + 1})`,
    };
  }

  if (kind === 'slideswitch') {
    const col = Math.max(0, Math.min(cols - 3, rawCol - 1));
    const socketIds = [
      bbHoleId(nearestRow, col),
      bbHoleId(nearestRow, col + 1),
      bbHoleId(nearestRow, col + 2),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: {
        x: pinPositions[1].x,
        y: BB_TOP_Y,
        z: BB_POS.z + BB_LOCAL_Z[nearestRow],
      },
      label: `Slide Switch -> ${nearestRow}${col + 1}-${nearestRow}${col + 3}`,
    };
  }

  if (kind === 'ldr') {
    const col = Math.max(0, Math.min(cols - 2, rawCol));
    const socketIds = [bbHoleId(nearestRow, col), bbHoleId(nearestRow, col + 1)];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const midX = (pinPositions[0].x + pinPositions[1].x) / 2;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: { x: midX, y: BB_TOP_Y, z: BB_POS.z + BB_LOCAL_Z[nearestRow] },
      label: `Photoresistor (LDR) -> ${nearestRow}${col + 1}-${nearestRow}${col + 2}`,
    };
  }

  if (kind === 'dht11') {
    const col = Math.max(1, Math.min(cols - 4, rawCol - 1));
    const socketIds = [
      bbHoleId(nearestRow, col),
      bbHoleId(nearestRow, col + 1),
      bbHoleId(nearestRow, col + 2),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: {
        x: pinPositions[1].x,
        y: BB_TOP_Y,
        z: BB_POS.z + BB_LOCAL_Z[nearestRow],
      },
      label: `DHT11 (VCC·DATA·GND) -> ${nearestRow}${col + 1}-${nearestRow}${col + 3}`,
    };
  }

  if (kind === 'pot') {
    const col = Math.max(0, Math.min(cols - 3, rawCol - 1));
    const socketIds = [
      bbHoleId(nearestRow, col),
      bbHoleId(nearestRow, col + 1),
      bbHoleId(nearestRow, col + 2),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: {
        x: pinPositions[1].x,
        y: BB_TOP_Y,
        z: BB_POS.z + BB_LOCAL_Z[nearestRow],
      },
      label: `Potentiometer -> ${nearestRow}${col + 1}-${nearestRow}${col + 3}`,
    };
  }

  if (kind === 'buzzer') {
    const col = Math.max(0, Math.min(cols - 3, rawCol - 1));
    const socketIds = [bbHoleId(nearestRow, col), bbHoleId(nearestRow, col + 2)];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const midX = (pinPositions[0].x + pinPositions[1].x) / 2;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: { x: midX, y: BB_TOP_Y, z: BB_POS.z + BB_LOCAL_Z[nearestRow] },
      label: `Piezo Buzzer (+) ${nearestRow}${col + 1} · (-) ${nearestRow}${col + 3}`,
    };
  }

  if (kind === 'rgb') {
    const col = Math.max(0, Math.min(cols - 4, rawCol - 1));
    const socketIds = [
      bbHoleId(nearestRow, col),
      bbHoleId(nearestRow, col + 1),
      bbHoleId(nearestRow, col + 2),
      bbHoleId(nearestRow, col + 3),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const midX = (pinPositions[0].x + pinPositions[3].x) / 2;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: { x: midX, y: BB_TOP_Y, z: BB_POS.z + BB_LOCAL_Z[nearestRow] },
      label: `RGB LED (R, -, G, B) -> ${nearestRow}${col + 1}-${nearestRow}${col + 4}`,
    };
  }

  if (kind === 'ultrasonic') {
    const col = Math.max(2, Math.min(cols - 6, rawCol - 1));
    const socketIds = [
      bbHoleId('j', col),
      bbHoleId('j', col + 1),
      bbHoleId('j', col + 2),
      bbHoleId('j', col + 3),
    ];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const midX = (pinPositions[0].x + pinPositions[3].x) / 2;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: 'j',
      bbHalf: 'bottom',
      socketIds,
      pinPositions,
      validRows: ['j'],
      activeRows: ['j'],
      centerWorldPos: { x: midX, y: BB_TOP_Y, z: BB_POS.z + BB_LOCAL_Z.j },
      label: `HC-SR04 (VCC·TRIG·ECHO·GND) -> j${col + 1}-j${col + 4}`,
    };
  }

  if (kind === 'resistor') {
    if (Math.abs(localZ) < 0.45) {
      const col = Math.max(0, Math.min(maxColIdx, rawCol));
      const socketIds = [bbHoleId('d', col), bbHoleId('g', col)];
      const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
      return {
        valid: true,
        placementMode: 'breadboard',
        bbCol: col,
        bbRow: 'd',
        bbHalf: 'center',
        socketIds,
        pinPositions,
        validRows: [...BB_ROWS],
        activeRows: ['d', 'g'],
        centerWorldPos: { x: BB_POS.x + bbColLocalX(col, cols), y: BB_TOP_Y, z: BB_POS.z },
        label: `220Ω Resistor -> d${col + 1}-g${col + 1}`,
      };
    }

    const col = Math.max(0, Math.min(cols - 5, rawCol - 2));
    const socketIds = [bbHoleId(nearestRow, col), bbHoleId(nearestRow, col + 4)];
    const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
    const midX = (pinPositions[0].x + pinPositions[1].x) / 2;
    return {
      valid: true,
      placementMode: 'breadboard',
      bbCol: col,
      bbRow: nearestRow,
      bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
      socketIds,
      pinPositions,
      validRows: [...BB_ROWS],
      activeRows: [nearestRow],
      centerWorldPos: { x: midX, y: BB_TOP_Y, z: BB_POS.z + BB_LOCAL_Z[nearestRow] },
      label: `220Ω Resistor -> ${nearestRow}${col + 1}-${nearestRow}${col + 5}`,
    };
  }

  // LED
  const col = Math.max(0, Math.min(cols - 2, rawCol));
  const socketIds = [bbHoleId(nearestRow, col), bbHoleId(nearestRow, col + 1)];
  const pinPositions = socketIds.map((id) => getSocketCoord(id).pos.clone());
  const midX = (pinPositions[0].x + pinPositions[1].x) / 2;
  const cLabel = colorName ? colorName.charAt(0).toUpperCase() + colorName.slice(1) : 'Red';
  return {
    valid: true,
    placementMode: 'breadboard',
    bbCol: col,
    bbRow: nearestRow,
    bbHalf: nearestRow <= 'e' ? 'top' : 'bottom',
    socketIds,
    pinPositions,
    validRows: [...BB_ROWS],
    activeRows: [nearestRow],
    centerWorldPos: { x: midX, y: BB_TOP_Y, z: BB_POS.z + BB_LOCAL_Z[nearestRow] },
    label: `${cLabel} LED (+) ${nearestRow}${col + 1} · (-) ${nearestRow}${col + 2}`,
  };
}
