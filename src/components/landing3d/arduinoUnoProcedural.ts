import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { SharedMaterialLibrary } from './materials';

/**
 * Animatable component assembly on the Arduino Uno R3.
 * Each assembly has a solid PBR group + a matching wireframe twin,
 * plus deterministic Bézier fly-in control points and scroll-exit lift vectors.
 * Structured so a loaded GLB hierarchy can populate the same interface later.
 */
export interface UnoComponentAssembly {
  id: string;
  label: string;
  solidGroup: THREE.Group;
  wireframeGroup: THREE.Group;
  wireframeMat: LineMaterial;
  restPos: THREE.Vector3;
  startPos: THREE.Vector3;
  controlPos: THREE.Vector3;
  startRot: THREE.Euler;
  exitOffset: THREE.Vector3;
  exitRot: THREE.Euler;
  riseStart: number; // seconds in 7s intro timeline
  flyStart: number;
  flyEnd: number;
  snapped: boolean;
}

export interface HeaderPinEntry {
  xOrder: number; // left-to-right sort key
  baseMesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  glowMat: THREE.MeshBasicMaterial;
}

export interface ArduinoUnoHandle {
  root: THREE.Group;
  pcbSolidGroup: THREE.Group;
  pcbWireframeGroup: THREE.Group;
  pcbWireframeMat: LineMaterial;
  baseHaloGroup: THREE.Group;
  baseHaloMat: THREE.MeshBasicMaterial;
  baseHaloCoreMat: THREE.MeshBasicMaterial;
  seamGlowGroup: THREE.Group;
  silkscreenMat: THREE.MeshPhysicalMaterial;
  components: UnoComponentAssembly[];
  headerPins: HeaderPinEntry[];
  setBaseHaloIntensity: (intensity: number) => void;
  setPcbWireframeOpacity: (opacity: number) => void;
  setSeamGlowIntensity: (intensity: number) => void;
  setPinSweepProgress: (progress01: number, elapsedSeconds: number) => void;
  setDissolve: (dissolve01: number) => void;
  dispose: () => void;
}

const PCB_LEN = 6.86; // X dimension (cm)
const PCB_WID = 5.34; // Z dimension (cm)
const PCB_THICK = 0.16; // Y thickness (cm)
const PCB_TOP_Y = PCB_THICK;

function createEdgesLine2(
  geometry: THREE.BufferGeometry,
  material: LineMaterial,
  thresholdAngle = 18,
): LineSegments2 {
  const edges = new THREE.EdgesGeometry(geometry, thresholdAngle);
  const posAttr = edges.attributes.position;
  const segGeo = new LineSegmentsGeometry();
  segGeo.setPositions(posAttr.array as Float32Array);
  edges.dispose();
  const lines = new LineSegments2(segGeo, material);
  lines.computeLineDistances();
  return lines;
}

/**
 * Generates synchronized 2048x2048 procedural Albedo, Grayscale Bump, and Roughness maps
 * for the top surface of the Arduino Uno R3 PCB:
 * - Deep emerald green solder mask (#0B5D36) with subtle FR4 fiberglass weave
 * - Dozens of 45-degree routed metallic-green copper traces (#15804B), raised in bump map
 * - Dark dented zone separation grooves & 0.15 cm inset perimeter channel
 * - 48 gold-ringed via holes (#E5A93C) with dark center drills
 * - Crisp pure white (#FFFFFF) silkscreen labels, component outlines, UNO R3 & TINKERBLOCKS marks
 * - Baked contact Ambient Occlusion shadows under USB-B, barrel jack, ATmega socket, and headers
 */
function createPcbSurfaceMaps(maxAnisotropy: number): {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 2048;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Coordinate mappers from PCB local cm (-PCB_LEN/2..+PCB_LEN/2, -PCB_WID/2..+PCB_WID/2) -> 2048x2048 UV pixels
  const bx = (cmX: number) => ((cmX + PCB_LEN / 2) / PCB_LEN) * size;
  const bz = (cmZ: number) => ((cmZ + PCB_WID / 2) / PCB_WID) * size;
  const bw = (cmW: number) => (cmW / PCB_LEN) * size;
  const bh = (cmH: number) => (cmH / PCB_WID) * size;

  // 1) Base Emerald Green Solder Mask (#0B5D36), mid-grey neutral bump (128), roughness base (98 ~ 0.38)
  aCtx.fillStyle = '#0B5D36';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#626262';
  rCtx.fillRect(0, 0, size, size);

  // Subtle copper ground-plane pour zones under smooth solder mask
  const drawCopperPour = (xCm: number, zCm: number, wCm: number, hCm: number) => {
    const px = bx(xCm);
    const pz = bz(zCm);
    const pw = bw(wCm);
    const ph = bh(hCm);
    aCtx.fillStyle = 'rgba(21, 128, 75, 0.34)';
    aCtx.fillRect(px, pz, pw, ph);
    bCtx.fillStyle = 'rgba(150, 150, 150, 0.25)';
    bCtx.fillRect(px, pz, pw, ph);
    rCtx.fillStyle = 'rgba(78, 78, 78, 0.35)';
    rCtx.fillRect(px, pz, pw, ph);
  };
  drawCopperPour(-2.95, -0.05, 1.8, 1.35);
  drawCopperPour(-0.4, -1.78, 3.1, 1.12);
  drawCopperPour(-0.2, 1.36, 2.95, 0.72);

  // 2) Dozens of Realistic 45-Degree Routed Etched Copper Traces (#15804B, raised in bump map)
  const tracePaths: Array<Array<[number, number]>> = [];

  // 14 Digital header bus lines fanning from ATmega328P top row out to Digital 0..13 headers
  for (let i = 0; i < 14; i++) {
    const icX = -0.58 + i * 0.22;
    const headerGap = i >= 8 ? 0.16 : 0;
    const hdrX = -0.94 + i * 0.254 + headerGap;
    const elbowZ = -0.25 - (i % 5) * 0.22;
    const diagDelta = hdrX - icX;
    const midZ = Math.max(-2.02, elbowZ - Math.abs(diagDelta) * 0.68);
    tracePaths.push([
      [icX, 0.45],
      [icX, elbowZ],
      [hdrX, midZ],
      [hdrX, -2.35],
    ]);
  }

  // 6 Analog bus lines from ATmega328P bottom-right pins out to A0..A5 headers
  for (let i = 0; i < 6; i++) {
    const icX = 1.15 + i * 0.22;
    const hdrX = 1.4 + i * 0.254;
    const elbowZ = 1.48 + (i % 3) * 0.14;
    tracePaths.push([
      [icX, 1.3],
      [icX, elbowZ],
      [hdrX, elbowZ + Math.abs(hdrX - icX) * 0.72],
      [hdrX, 2.35],
    ]);
  }

  // Power & Ground routing buses from Barrel Jack / VR1 / Electrolytic Caps to Power Header & IC
  tracePaths.push(
    [[-2.34, 0.52], [-1.78, 0.52], [-1.3, 1.0], [-1.3, 1.65], [-0.45, 2.35]],
    [[-2.34, 0.34], [-1.52, 0.34], [-0.95, 0.91], [-0.95, 1.85], [-0.2, 2.35]],
    [[-2.15, 1.65], [-1.55, 1.65], [-0.92, 2.28], [0.06, 2.28]],
    [[-1.78, 1.56], [-1.78, 2.04], [-0.62, 2.04], [-0.32, 2.35]],
    [[-1.06, 1.56], [-0.46, 1.56], [-0.12, 1.9], [0.32, 2.35]],
    // Crystal Y1 & ATmega16U2 clock/serial traces
    [[-1.38, -0.18], [-0.85, -0.18], [-0.45, 0.22], [-0.45, 0.52]],
    [[-1.38, -0.32], [-0.72, -0.32], [-0.25, 0.15], [-0.25, 0.52]],
    [[-2.25, -0.82], [-1.82, -0.82], [-1.58, -1.06], [-1.38, -1.16]],
    [[-2.25, -0.96], [-1.76, -0.96], [-1.52, -1.2], [-1.38, -1.2]],
    [[-1.38, -1.16], [-0.98, -1.16], [-0.68, -0.86]],
    [[-1.38, -1.0], [-0.98, -1.0], [-0.68, -0.7]],
    // Reset button trace to ATmega328P pin 1
    [[-2.72, -2.06], [-2.12, -2.06], [-1.15, -1.09], [-1.15, 0.55], [-0.65, 0.55]],
    // ICSP SPI bus traces (MOSI, MISO, SCK, RESET)
    [[2.74, -0.2], [2.36, -0.2], [1.96, 0.2], [1.96, 0.45]],
    [[2.74, 0.04], [2.44, 0.04], [2.14, 0.34], [2.14, 0.45]],
    [[2.74, 0.28], [2.46, 0.28], [2.32, 0.42], [2.32, 0.45]],
    [[2.98, -0.2], [2.98, -0.82], [2.42, -1.38], [2.42, -2.35]],
  );

  const drawTraceLine = (
    ctx: CanvasRenderingContext2D,
    pts: Array<[number, number]>,
    color: string,
    lineWidthPx: number,
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidthPx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, z], idx) => {
      if (idx === 0) ctx.moveTo(bx(x), bz(z));
      else ctx.lineTo(bx(x), bz(z));
    });
    ctx.stroke();
  };

  for (let i = 0; i < tracePaths.length; i++) {
    const pts = tracePaths[i];
    const widthPx = i >= 20 && i < 25 ? 8.5 : 5.5;
    // Slight dark edge contrast + lighter metallic-green trace core (#15804B)
    drawTraceLine(aCtx, pts, '#074627', widthPx + 3.5);
    drawTraceLine(aCtx, pts, '#15804B', widthPx);
    // Raised bright ridge in bump map so light glints off every copper trace
    drawTraceLine(bCtx, pts, '#E2E2E2', widthPx + 1.5);
    // Glossier lower roughness on raised solder-masked copper traces
    drawTraceLine(rCtx, pts, '#444444', widthPx + 1.0);
  }

  // 3) Dented Separation Lines & Recessed Perimeter Groove (0.15 cm inset from PCB edge)
  const drawRecessedGroove = (pts: Array<[number, number]>, widthPx = 6.5) => {
    // Dark etched shadow groove in albedo
    drawTraceLine(aCtx, pts, '#042A17', widthPx);
    // Highlighted shoulder edge beside groove
    aCtx.strokeStyle = 'rgba(32, 165, 98, 0.35)';
    aCtx.lineWidth = 1.8;
    aCtx.beginPath();
    pts.forEach(([x, z], idx) => {
      if (idx === 0) aCtx.moveTo(bx(x) + 3, bz(z) + 3);
      else aCtx.lineTo(bx(x) + 3, bz(z) + 3);
    });
    aCtx.stroke();

    // Deep dark indentation in bump map (physically dented into PCB!)
    drawTraceLine(bCtx, pts, '#101010', widthPx + 2.5);
    // Slightly matte inside carved groove
    drawTraceLine(rCtx, pts, '#9C9C9C', widthPx + 1.0);
  };

  // Perimeter border groove inset 0.15 cm from outer edge
  const inset = 0.15;
  const hx = PCB_LEN / 2 - inset;
  const hz = PCB_WID / 2 - inset;
  drawRecessedGroove(
    [
      [-hx, -hz],
      [hx - 0.22, -hz],
      [hx - 0.02, -hz + 0.2],
      [hx - 0.02, -hz + 0.96],
      [hx, -hz + 1.18],
      [hx, hz - 1.18],
      [hx - 0.18, hz - 0.96],
      [hx - 0.18, hz - 0.14],
      [hx - 0.32, hz],
      [-hx, hz],
      [-hx, -hz],
    ],
    7.5,
  );

  // Recessed zone separation grooves dividing Power, Analog, and Digital sectors
  drawRecessedGroove(
    [
      [-3.18, 0.04],
      [-1.12, 0.04],
      [-0.78, 0.38],
      [-0.78, 2.48],
    ],
    5.5,
  );
  drawRecessedGroove(
    [
      [1.18, 1.54],
      [1.18, 2.48],
    ],
    5.5,
  );
  drawRecessedGroove(
    [
      [-1.92, -1.68],
      [2.86, -1.68],
    ],
    4.8,
  );

  // 4) 48 Tiny Gold-Ringed Via Holes (#E5A93C) with Dark Center Drills
  const viaCoords: Array<[number, number]> = [
    [-2.05, -1.48], [-1.72, -1.48], [-1.35, -1.52], [-0.95, -1.52], [-0.42, -1.52],
    [0.05, -1.52], [0.55, -1.52], [1.05, -1.52], [1.55, -1.52], [2.05, -1.52],
    [2.52, -1.52], [-1.88, -0.38], [-1.62, -0.38], [-1.05, -0.42], [-0.52, -0.58],
    [-0.12, -0.58], [0.38, -0.62], [0.88, -0.62], [1.38, -0.62], [1.88, -0.62],
    [2.38, -0.55], [-2.12, 0.18], [-1.78, 0.22], [-1.42, 0.22], [-1.08, 0.18],
    [-0.65, 0.18], [-0.28, 0.18], [0.18, 0.18], [0.68, 0.18], [1.18, 0.18],
    [1.68, 0.18], [2.18, 0.18], [2.52, 0.72], [-2.18, 1.24], [-1.52, 1.28],
    [-0.82, 1.38], [-0.42, 1.48], [0.02, 1.48], [0.48, 1.48], [0.92, 1.48],
    [1.38, 1.56], [1.72, 1.56], [2.08, 1.56], [2.42, 1.56], [2.72, 1.56],
    [-2.58, -1.56], [-2.32, -1.78], [2.74, -0.96],
  ];

  for (const [vx, vz] of viaCoords) {
    const px = bx(vx);
    const pz = bz(vz);
    // Gold copper annular ring (#E5A93C)
    aCtx.fillStyle = '#E5A93C';
    aCtx.beginPath();
    aCtx.arc(px, pz, 10.5, 0, Math.PI * 2);
    aCtx.fill();

    // Dark drilled center hole
    aCtx.fillStyle = '#050809';
    aCtx.beginPath();
    aCtx.arc(px, pz, 4.8, 0, Math.PI * 2);
    aCtx.fill();

    // Raised metallic ring + deep dark hole in bump map
    bCtx.fillStyle = '#EAEAEA';
    bCtx.beginPath();
    bCtx.arc(px, pz, 10.5, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.fillStyle = '#080808';
    bCtx.beginPath();
    bCtx.arc(px, pz, 5.2, 0, Math.PI * 2);
    bCtx.fill();

    // Shiny metallic low roughness on gold ring
    rCtx.fillStyle = '#383838';
    rCtx.beginPath();
    rCtx.arc(px, pz, 10.5, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 5) Baked Contact Ambient Occlusion under USB-B, Barrel Jack, ATmega Socket & Headers
  const drawContactAO = (xCm: number, zCm: number, wCm: number, hCm: number, alpha = 0.62) => {
    const px = bx(xCm);
    const pz = bz(zCm);
    const pw = bw(wCm);
    const ph = bh(hCm);
    aCtx.save();
    aCtx.shadowColor = `rgba(2, 10, 6, ${alpha})`;
    aCtx.shadowBlur = 32;
    aCtx.fillStyle = `rgba(2, 12, 7, ${alpha * 0.88})`;
    aCtx.fillRect(px - pw / 2, pz - ph / 2, pw, ph);
    aCtx.restore();
  };
  drawContactAO(-2.92, -0.86, 1.66, 1.32, 0.74); // USB-B
  drawContactAO(-2.8, 1.72, 1.54, 1.04, 0.74);   // Barrel Jack
  drawContactAO(0.92, 0.88, 3.68, 1.0, 0.68);    // ATmega328P DIP-28 socket
  drawContactAO(-0.62, -2.38, 2.74, 0.42, 0.72); // Digital Hi Header
  drawContactAO(1.82, -2.38, 2.22, 0.42, 0.72);  // Digital Lo Header
  drawContactAO(0.06, 2.38, 2.2, 0.42, 0.72);    // Power Header
  drawContactAO(2.04, 2.38, 1.72, 0.42, 0.72);   // Analog Header
  drawContactAO(-2.34, 0.48, 0.84, 0.64, 0.56);  // Voltage regulator

  // 6) Crisp Pure White (#FFFFFF) Silkscreen: Component Outlines, Pin Numbers, UNO R3 & TINKERBLOCKS
  aCtx.strokeStyle = '#FFFFFF';
  aCtx.fillStyle = '#FFFFFF';
  aCtx.lineWidth = 3.2;

  const drawOutlineBox = (cx: number, cz: number, wCm: number, hCm: number) => {
    const px = bx(cx - wCm / 2);
    const pz = bz(cz - hCm / 2);
    aCtx.strokeRect(px, pz, bw(wCm), bh(hCm));
    bCtx.strokeStyle = '#B8B8B8';
    bCtx.lineWidth = 2.5;
    bCtx.strokeRect(px, pz, bw(wCm), bh(hCm));
  };

  drawOutlineBox(0.92, 0.88, 3.64, 0.96);   // U1 ATmega328P
  drawOutlineBox(-1.38, -0.18, 1.05, 0.42); // Y1 16MHz Crystal
  drawOutlineBox(-1.38, -1.16, 0.86, 0.86); // U2 ATmega16U2
  drawOutlineBox(-2.34, 0.46, 0.82, 0.62);  // VR1 Regulator
  drawOutlineBox(-2.72, -2.06, 0.66, 0.54); // RESET Button
  drawOutlineBox(2.86, 0.04, 0.68, 0.92);   // ICSP 2x3 Header

  // Circular capacitor footprints with '+' polarity markers
  const capOutlines: Array<[number, number, number]> = [
    [-1.78, 1.56, 0.34],
    [-1.06, 1.56, 0.34],
    [-2.02, 0.94, 0.24],
    [-0.68, -1.48, 0.22],
  ];
  for (const [cx, cz, rCm] of capOutlines) {
    aCtx.beginPath();
    aCtx.arc(bx(cx), bz(cz), bw(rCm), 0, Math.PI * 2);
    aCtx.stroke();
  }

  // Board branding & title typography (crisp pure white #FFFFFF)
  aCtx.textAlign = 'left';
  aCtx.textBaseline = 'middle';
  aCtx.font = '800 66px "Outfit", "JetBrains Mono", sans-serif';
  aCtx.fillText('UNO R3', bx(-0.48), bz(-0.56));

  // Slightly raised silkscreen ink in bump map
  bCtx.fillStyle = '#C0C0C0';
  bCtx.textAlign = 'left';
  bCtx.textBaseline = 'middle';
  bCtx.font = '800 66px "Outfit", "JetBrains Mono", sans-serif';
  bCtx.fillText('UNO R3', bx(-0.48), bz(-0.56));

  aCtx.font = '700 28px "JetBrains Mono", monospace';
  aCtx.fillText('TINKERBLOCKS', bx(-0.46), bz(-0.14));
  aCtx.strokeStyle = '#FFFFFF';
  aCtx.lineWidth = 2.6;
  aCtx.strokeRect(bx(-0.54), bz(-0.27), bw(1.62), bh(0.26));

  aCtx.font = '700 23px "JetBrains Mono", monospace';
  aCtx.fillText('DIGITAL (PWM~)', bx(-0.46), bz(-1.82));
  aCtx.fillText('POWER', bx(-0.52), bz(1.82));
  aCtx.fillText('ANALOG IN', bx(1.42), bz(1.82));

  // Top Digital Pin Labels (SCL, SDA, AREF, GND, 13..0)
  const topLabels = ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '~11', '~10', '~9', '8', '7', '~6', '~5', '4', '~3', '2', 'TX1', 'RX0'];
  aCtx.font = '700 20px "JetBrains Mono", monospace';
  aCtx.textAlign = 'center';
  topLabels.forEach((lbl, i) => {
    const gap = i >= 10 ? 0.16 : 0;
    const cmX = -1.78 + i * 0.254 + gap;
    aCtx.fillText(lbl, bx(cmX), bz(-2.02));
  });

  // Bottom Power & Analog Pin Labels (IOREF, RESET, 3.3V, 5V, GND, GND, VIN, A0..A5)
  const botLabels = ['IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  botLabels.forEach((lbl, i) => {
    const gap = i >= 7 ? 0.34 : 0;
    const cmX = -0.82 + i * 0.254 + gap;
    aCtx.fillText(lbl, bx(cmX), bz(2.02));
  });

  // LED & component designators
  aCtx.textAlign = 'left';
  aCtx.font = '700 22px "JetBrains Mono", monospace';
  aCtx.fillText('ON', bx(2.28), bz(-0.72));
  aCtx.fillText('L', bx(-0.46), bz(-1.26));
  aCtx.fillText('TX', bx(-0.46), bz(-0.96));
  aCtx.fillText('RX', bx(-0.46), bz(-0.66));

  aCtx.font = '600 18px "JetBrains Mono", monospace';
  aCtx.fillText('U1', bx(-0.88), bz(0.56));
  aCtx.fillText('Y1 16MHz', bx(-1.78), bz(0.14));
  aCtx.fillText('C1', bx(-1.86), bz(1.12));
  aCtx.fillText('C2', bx(-1.14), bz(1.12));
  aCtx.fillText('VR1', bx(-2.62), bz(0.06));
  aCtx.fillText('RESET', bx(-3.04), bz(-1.66));
  aCtx.fillText('ICSP', bx(2.6), bz(0.62));

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = Math.min(16, maxAnisotropy);
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = Math.min(16, maxAnisotropy);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = Math.min(16, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return { albedoMap, bumpMap, roughnessMap };
}

/**
 * Generates crisp ATmega328P-PU laser-etched top label texture for the DIP-28 chip.
 */
function createChipTopTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0D0E10';
  ctx.fillRect(0, 0, 512, 128);

  // Subtle recessed pin-1 dot on left
  ctx.fillStyle = '#1E2228';
  ctx.beginPath();
  ctx.arc(46, 94, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(218, 224, 232, 0.72)';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ATMEGA328P-PU', 268, 52);

  ctx.fillStyle = 'rgba(180, 188, 200, 0.48)';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('AVR · 16MHz · 2608', 268, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft luminous radial glow texture for the Reference 1 base halo
 * beneath the central Arduino Uno wireframe silhouette.
 */
function createBaseHaloTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(236, 245, 255, 0.82)');
  grad.addColorStop(0.62, 'rgba(210, 228, 252, 0.28)');
  grad.addColorStop(1.0, 'rgba(195, 212, 240, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared Uno R3 PCB footprint shape with authentic right-edge bevel notches & 4 mounting holes.
 */
function createUnoBoardShape(): THREE.Shape {
  const hx = PCB_LEN / 2;
  const hz = PCB_WID / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hx, -hz);
  shape.lineTo(hx - 0.25, -hz);
  shape.lineTo(hx - 0.02, -hz + 0.23);
  shape.lineTo(hx - 0.02, -hz + 1.02);
  shape.lineTo(hx, -hz + 1.24);
  shape.lineTo(hx, hz - 1.24);
  shape.lineTo(hx - 0.22, hz - 1.02);
  shape.lineTo(hx - 0.22, hz - 0.16);
  shape.lineTo(hx - 0.36, hz);
  shape.lineTo(-hx, hz);
  shape.closePath();

  // 4 authentic Uno mounting holes
  const holeCoords: Array<[number, number]> = [
    [-hx + 1.4, -hz + 0.28],
    [-hx + 1.52, hz - 0.28],
    [hx - 0.48, -hz + 1.52],
    [hx - 0.48, hz - 0.74],
  ];
  for (const [x, y] of holeCoords) {
    const hole = new THREE.Path();
    hole.absarc(x, y, 0.15, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  return shape;
}

function createUnoPcbGeometry(): THREE.ExtrudeGeometry {
  const shape = createUnoBoardShape();
  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: PCB_THICK - 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 16,
  });

  extrude.rotateX(Math.PI / 2);
  extrude.translate(0, PCB_THICK - 0.015, 0);
  extrude.computeVertexNormals();
  return extrude;
}

/**
 * Creates a flat ShapeGeometry matching the exact Uno notched outline & 4 mounting holes
 * with clean normalized [0..1] UVs so the 2048x2048 Albedo + Bump + Roughness maps align 1:1.
 */
function createUnoTopFaceGeometry(): THREE.ShapeGeometry {
  const shape = createUnoBoardShape();
  const geo = new THREE.ShapeGeometry(shape, 16);

  // Normalize UVs directly from board XY coordinates BEFORE rotating into XZ
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // After rotateX(PI/2), shape +y maps to world +z, matching canvas top-to-bottom bz(z)!
    uv[i * 2] = (x + PCB_LEN / 2) / PCB_LEN;
    uv[i * 2 + 1] = 1 - (y + PCB_WID / 2) / PCB_WID;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  // Flip winding so normal points +Y upward after rotateX(PI/2)
  geo.rotateX(Math.PI / 2);
  // Flip triangle winding so FrontSide faces +Y
  const idx = geo.index;
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      idx.setX(i + 1, c);
      idx.setX(i + 2, b);
    }
    idx.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a wireframe twin matching major meshes inside a solid component group.
 */
function buildWireframeTwinFromGroup(
  solidGroup: THREE.Group,
  wireMat: LineMaterial,
): THREE.Group {
  const wfGroup = new THREE.Group();
  solidGroup.updateMatrixWorld(true);

  solidGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh) && obj.geometry) {
      if (obj.userData.skipWireframe) return;
      const line = createEdgesLine2(obj.geometry, wireMat, 22);
      line.position.copy(obj.position);
      line.rotation.copy(obj.rotation);
      line.scale.copy(obj.scale);
      wfGroup.add(line);
    }
  });

  return wfGroup;
}

/**
 * Builds the hyper-detailed procedural Arduino Uno R3 (6.86 x 5.34 x 0.16 cm):
 * - Deep emerald green PCB (#0B5D36) with 2048x2048 Albedo + Bump (0.018) + Roughness maps
 * - Recessed header pin-hole sockets + chamfered gold pins
 * - True recessed cavities on USB-B port (with stamped seam) & DC barrel jack
 * - DIP-28 ATmega328P with semicircular notch & 28 silver metallic bent legs
 * - Navy-black polarity-striped electrolytic capacitors with brushed aluminum tops
 * - 16 instanced SMD resistors & ceramic capacitors with silver end-caps
 */
export function buildProceduralArduinoUno(
  materials: SharedMaterialLibrary,
  maxAnisotropy: number,
): ArduinoUnoHandle {
  const root = new THREE.Group();
  root.name = 'ArduinoUnoR3Root';

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  // --- 1) PCB Base (Beveled Green FR4 Body + 2048x2048 Albedo/Bump/Roughness Top Surface) ---
  const pcbSolidGroup = new THREE.Group();
  pcbSolidGroup.name = 'UnoPCB';

  const pcbGeo = trackGeo(createUnoPcbGeometry());
  const pcbMesh = new THREE.Mesh(pcbGeo, materials.solderMask);
  pcbMesh.castShadow = true;
  pcbMesh.receiveShadow = true;
  pcbSolidGroup.add(pcbMesh);

  // High-resolution 2048x2048 PCB Top Surface (Albedo + Bump 0.018 + Roughness)
  const { albedoMap, bumpMap, roughnessMap } = createPcbSurfaceMaps(maxAnisotropy);
  ownedTextures.push(albedoMap, bumpMap, roughnessMap);

  const pcbTopMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: albedoMap,
      bumpMap,
      bumpScale: 0.018,
      roughnessMap,
      roughness: 1.0, // Driven per-pixel by roughnessMap
      metalness: 0.08,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.55,
      transparent: true,
      opacity: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: false,
      toneMapped: false,
    }),
  );
  materials.applyBoardRevealShader(pcbTopMat, 'tinkerblocks_green_pcb_top_2048_v2');

  const pcbTopGeo = trackGeo(createUnoTopFaceGeometry());
  const pcbTopMesh = new THREE.Mesh(pcbTopGeo, pcbTopMat);
  pcbTopMesh.position.y = PCB_TOP_Y + 0.0025;
  pcbTopMesh.receiveShadow = true;
  pcbSolidGroup.add(pcbTopMesh);

  // Exposed gold-copper mounting rings (#E5A93C) around the 4 PCB mounting holes
  const ringGeo = trackGeo(new THREE.RingGeometry(0.155, 0.255, 24));
  const holePositions: Array<[number, number]> = [
    [-PCB_LEN / 2 + 1.4, -PCB_WID / 2 + 0.28],
    [-PCB_LEN / 2 + 1.52, PCB_WID / 2 - 0.28],
    [PCB_LEN / 2 - 0.48, -PCB_WID / 2 + 1.52],
    [PCB_LEN / 2 - 0.48, PCB_WID / 2 - 0.74],
  ];
  for (const [hx, hz] of holePositions) {
    const ring = new THREE.Mesh(ringGeo, materials.exposedCopper);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hx, PCB_TOP_Y + 0.006, hz);
    pcbSolidGroup.add(ring);
  }

  // Subtle ambient seam group kept understated so physical AO & etched traces dominate
  const seamGlowGroup = new THREE.Group();
  const fineCopperTraces: Array<{ x: number; z: number; w: number; d: number; rot?: number }> = [
    { x: 0.45, z: -1.12, w: 2.2, d: 0.028 },
    { x: 0.95, z: -0.92, w: 1.8, d: 0.025 },
    { x: 0.72, z: 1.56, w: 2.0, d: 0.026 },
  ];
  for (const tr of fineCopperTraces) {
    const cGeo = trackGeo(new THREE.BoxGeometry(tr.w, 0.007, tr.d));
    const cMesh = new THREE.Mesh(cGeo, materials.etchedCopper);
    cMesh.position.set(tr.x, PCB_TOP_Y + 0.004, tr.z);
    if (tr.rot) cMesh.rotation.y = tr.rot;
    pcbSolidGroup.add(cMesh);
  }
  pcbSolidGroup.add(seamGlowGroup);
  root.add(pcbSolidGroup);

  // PCB Wireframe Outline + Intense Soft White Additive Base Halo (Reference 1 — unchanged)
  const pcbWireframeGroup = new THREE.Group();
  const pcbWireframeMat = materials.createWireframeMaterial(0.0, 1.8, 0xf2f7ff);
  const pcbEdges = createEdgesLine2(pcbGeo, pcbWireframeMat, 14);
  pcbEdges.position.y = 0.004;
  pcbWireframeGroup.add(pcbEdges);

  const diagMat = materials.createWireframeMaterial(0.0, 1.1, 0xe8f0ff);
  const diagPts: number[] = [];
  const cols = 7;
  const rows = 5;
  for (let i = 0; i <= cols; i++) {
    const x = -PCB_LEN / 2 + (i / cols) * PCB_LEN;
    diagPts.push(x, PCB_TOP_Y + 0.005, -PCB_WID / 2, x, PCB_TOP_Y + 0.005, PCB_WID / 2);
  }
  for (let j = 0; j <= rows; j++) {
    const z = -PCB_WID / 2 + (j / rows) * PCB_WID;
    diagPts.push(-PCB_LEN / 2, PCB_TOP_Y + 0.005, z, PCB_LEN / 2, PCB_TOP_Y + 0.005, z);
  }
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x0 = -PCB_LEN / 2 + (i / cols) * PCB_LEN;
      const x1 = -PCB_LEN / 2 + ((i + 1) / cols) * PCB_LEN;
      const z0 = -PCB_WID / 2 + (j / rows) * PCB_WID;
      const z1 = -PCB_WID / 2 + ((j + 1) / rows) * PCB_WID;
      diagPts.push(x0, PCB_TOP_Y + 0.005, z0, x1, PCB_TOP_Y + 0.005, z1);
    }
  }
  const diagGeo = trackGeo(new LineSegmentsGeometry());
  diagGeo.setPositions(diagPts);
  const diagLines = new LineSegments2(diagGeo, diagMat);
  pcbWireframeGroup.add(diagLines);
  root.add(pcbWireframeGroup);

  // Reference 1 additive base bloom halo
  const baseHaloGroup = new THREE.Group();
  const haloTex = createBaseHaloTexture();
  ownedTextures.push(haloTex);

  const baseHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: haloTex,
      color: new THREE.Color('#FFFFFF').multiplyScalar(1.9),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const outerHaloGeo = trackGeo(new THREE.PlaneGeometry(PCB_LEN * 1.95, PCB_WID * 2.15));
  const outerHaloMesh = new THREE.Mesh(outerHaloGeo, baseHaloMat);
  outerHaloMesh.rotation.x = -Math.PI / 2;
  outerHaloMesh.position.y = 0.014;
  outerHaloMesh.renderOrder = 4;
  baseHaloGroup.add(outerHaloMesh);

  const baseHaloCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FFFFFF').multiplyScalar(2.4),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const rimSkirtGeo = trackGeo(new THREE.PlaneGeometry(PCB_LEN + 0.28, PCB_WID + 0.28));
  const rimSkirt = new THREE.Mesh(rimSkirtGeo, baseHaloCoreMat);
  rimSkirt.rotation.x = -Math.PI / 2;
  rimSkirt.position.y = 0.018;
  rimSkirt.renderOrder = 5;
  baseHaloGroup.add(rimSkirt);

  root.add(baseHaloGroup);

  // --- 2) Helper to Register Animatable Hardware Component Assemblies ---
  const components: UnoComponentAssembly[] = [];
  const headerPins: HeaderPinEntry[] = [];

  const registerComponent = (
    id: string,
    label: string,
    solidGroup: THREE.Group,
    restPos: THREE.Vector3,
    flyOffset: THREE.Vector3,
    startRot: THREE.Euler,
    exitOffset: THREE.Vector3,
    riseStart: number,
    flyStart: number,
    flyEnd: number,
  ) => {
    solidGroup.position.copy(restPos);
    solidGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (!o.userData.noShadow) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      }
    });

    const wfMat = materials.createWireframeMaterial(0.0, 1.35, 0xe8f0ff);
    const wireframeGroup = buildWireframeTwinFromGroup(solidGroup, wfMat);
    wireframeGroup.position.copy(restPos);

    const startPos = restPos.clone().add(flyOffset);
    const controlPos = restPos
      .clone()
      .lerp(startPos, 0.5)
      .add(new THREE.Vector3(flyOffset.x * 0.22, Math.abs(flyOffset.y) * 0.55 + 1.4, flyOffset.z * 0.22));

    solidGroup.visible = false;
    wireframeGroup.visible = false;

    root.add(solidGroup);
    root.add(wireframeGroup);

    components.push({
      id,
      label,
      solidGroup,
      wireframeGroup,
      wireframeMat: wfMat,
      restPos: restPos.clone(),
      startPos,
      controlPos,
      startRot,
      exitOffset,
      exitRot: new THREE.Euler(
        (Math.random() - 0.5) * 0.35,
        (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.35,
      ),
      riseStart,
      flyStart,
      flyEnd,
      snapped: false,
    });
  };

  // --- 3) Component Builders ---

  // A) DIP-28 ATmega328P Microcontroller + Dark Socket + Semicircular Notch + 28 Bent Silver Legs
  {
    const group = new THREE.Group();

    // Matte charcoal DIP-28 socket base with center cutout trough
    const socketWallGeo = trackGeo(new THREE.BoxGeometry(3.56, 0.19, 0.22));
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(socketWallGeo, materials.blackPlastic);
      wall.position.set(0, 0.095, side * 0.31);
      group.add(wall);
    }
    const socketEndGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.19, 0.84));
    for (const endX of [-1.69, 1.69]) {
      const endBar = new THREE.Mesh(socketEndGeo, materials.blackPlastic);
      endBar.position.set(endX, 0.095, 0);
      group.add(endBar);
    }

    // Satin-black epoxy ATmega328P body
    const chipGeo = trackGeo(new THREE.BoxGeometry(3.42, 0.23, 0.72));
    const chipMesh = new THREE.Mesh(chipGeo, materials.blackEpoxy);
    chipMesh.position.y = 0.295;
    group.add(chipMesh);

    // Laser-etched ATMEGA328P-PU top face decal
    const chipTopTex = createChipTopTexture(maxAnisotropy);
    ownedTextures.push(chipTopTex);
    const chipTopMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: chipTopTex,
        roughness: 0.42,
        metalness: 0.04,
        clearcoat: 0.15,
        fog: false,
        toneMapped: false,
      }),
    );
    const chipTopGeo = trackGeo(new THREE.PlaneGeometry(3.36, 0.68));
    const chipTop = new THREE.Mesh(chipTopGeo, chipTopMat);
    chipTop.rotation.x = -Math.PI / 2;
    chipTop.position.y = 0.413;
    chipTop.userData.skipWireframe = true;
    group.add(chipTop);

    // Semicircular orientation notch carved cleanly on left end of DIP-28
    const notchOuterGeo = trackGeo(
      new THREE.CylinderGeometry(0.135, 0.135, 0.075, 18, 1, false, -Math.PI / 2, Math.PI),
    );
    const notchMesh = new THREE.Mesh(notchOuterGeo, materials.recessDark);
    notchMesh.position.set(-1.71, 0.382, 0);
    group.add(notchMesh);

    // 14 silver metallic bent legs along each long side (28 total) entering the socket
    const shoulderGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.045, 0.13));
    const legUpperGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.15, 0.042));
    const legLowerGeo = trackGeo(new THREE.BoxGeometry(0.044, 0.16, 0.036));
    for (let i = 0; i < 14; i++) {
      const px = -1.56 + i * 0.24;
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Mesh(shoulderGeo, materials.tinPlate);
        shoulder.position.set(px, 0.295, side * 0.38);
        shoulder.userData.skipWireframe = true;
        group.add(shoulder);

        const upperLeg = new THREE.Mesh(legUpperGeo, materials.tinPlate);
        upperLeg.position.set(px, 0.22, side * 0.425);
        upperLeg.userData.skipWireframe = true;
        group.add(upperLeg);

        const lowerLeg = new THREE.Mesh(legLowerGeo, materials.tinPlate);
        lowerLeg.position.set(px, 0.1, side * 0.425);
        lowerLeg.userData.skipWireframe = true;
        group.add(lowerLeg);
      }
    }

    registerComponent(
      'atmega328p',
      'U1 ATmega328P',
      group,
      new THREE.Vector3(0.92, PCB_TOP_Y, 0.88),
      new THREE.Vector3(0.9, 4.4, 1.4),
      new THREE.Euler(0.35, -0.45, 0.2),
      new THREE.Vector3(0.4, 2.8, 0.7),
      4.0,
      4.22,
      4.86,
    );
  }

  // B) USB-B Metal Port: Brushed silver multi-wall shell + deep recessed cavity + stamped seam line
  {
    const group = new THREE.Group();
    const len = 1.56;
    const h = 1.08;
    const wid = 1.2;
    const wallT = 0.11;

    // Rear solid block behind cavity
    const backBodyGeo = trackGeo(new THREE.BoxGeometry(len - 0.56, h, wid));
    const backBody = new THREE.Mesh(backBodyGeo, materials.tinPlate);
    backBody.position.set(0.28, h / 2, 0);
    group.add(backBody);

    // 4 front surround walls forming a true deep dark recessed cavity on the front (-X) face
    const frontLen = 0.58;
    const frontCenterX = -len / 2 + frontLen / 2;

    const topWallGeo = trackGeo(new THREE.BoxGeometry(frontLen, wallT, wid));
    const topWall = new THREE.Mesh(topWallGeo, materials.tinPlate);
    topWall.position.set(frontCenterX, h - wallT / 2, 0);
    group.add(topWall);

    const botWall = new THREE.Mesh(topWallGeo, materials.tinPlate);
    botWall.position.set(frontCenterX, wallT / 2, 0);
    group.add(botWall);

    const sideWallGeo = trackGeo(new THREE.BoxGeometry(frontLen, h - wallT * 2, wallT));
    const leftWall = new THREE.Mesh(sideWallGeo, materials.tinPlate);
    leftWall.position.set(frontCenterX, h / 2, -wid / 2 + wallT / 2);
    group.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, materials.tinPlate);
    rightWall.position.set(frontCenterX, h / 2, wid / 2 - wallT / 2);
    group.add(rightWall);

    // Dark recessed interior back & inner cavity lining
    const innerBackGeo = trackGeo(new THREE.BoxGeometry(0.06, h - wallT * 2, wid - wallT * 2));
    const innerBack = new THREE.Mesh(innerBackGeo, materials.recessDark);
    innerBack.position.set(-len / 2 + frontLen - 0.02, h / 2, 0);
    innerBack.userData.skipWireframe = true;
    group.add(innerBack);

    const innerFloorGeo = trackGeo(new THREE.BoxGeometry(frontLen - 0.04, 0.02, wid - wallT * 2));
    const innerFloor = new THREE.Mesh(innerFloorGeo, materials.recessDark);
    innerFloor.position.set(frontCenterX, wallT + 0.01, 0);
    innerFloor.userData.skipWireframe = true;
    group.add(innerFloor);

    // Recessed inner white USB-B tongue + 4 gold contacts
    const tongueGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.44));
    const tongue = new THREE.Mesh(tongueGeo, materials.silkscreen);
    tongue.position.set(-len / 2 + 0.32, h / 2, 0);
    tongue.userData.skipWireframe = true;
    group.add(tongue);

    const contactGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.035, 0.075));
    for (const cy of [h / 2 - 0.17, h / 2 + 0.17]) {
      for (const cz of [-0.11, 0.11]) {
        const contact = new THREE.Mesh(contactGeo, materials.exposedCopper);
        contact.position.set(-len / 2 + 0.32, cy, cz);
        contact.userData.skipWireframe = true;
        group.add(contact);
      }
    }

    // Subtle stamped interlocking seam line across top & sides of USB-B metal shell
    const seamTopGeo = trackGeo(new THREE.BoxGeometry(len - 0.04, 0.014, 0.022));
    const seamTop = new THREE.Mesh(seamTopGeo, materials.recessDark);
    seamTop.position.set(0.01, h + 0.002, 0);
    seamTop.userData.skipWireframe = true;
    group.add(seamTop);

    const seamNotchGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.014, 0.14));
    const seamNotch = new THREE.Mesh(seamNotchGeo, materials.recessDark);
    seamNotch.position.set(-0.08, h + 0.002, 0.06);
    seamNotch.userData.skipWireframe = true;
    group.add(seamNotch);

    // Flanged front bezel lip
    const flangeTopGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.06, wid + 0.08));
    const flangeTop = new THREE.Mesh(flangeTopGeo, materials.tinPlate);
    flangeTop.position.set(-len / 2 - 0.01, h + 0.01, 0);
    flangeTop.userData.skipWireframe = true;
    group.add(flangeTop);

    registerComponent(
      'usb_b',
      'J1 USB-B',
      group,
      new THREE.Vector3(-2.96, PCB_TOP_Y, -0.86),
      new THREE.Vector3(-3.8, 3.6, -1.5),
      new THREE.Euler(-0.3, 0.5, -0.35),
      new THREE.Vector3(-1.8, 2.2, -0.8),
      4.08,
      4.34,
      4.96,
    );
  }

  // C) DC Barrel Jack: Matte charcoal-black body with true deep dark recessed cylindrical cavity
  {
    const group = new THREE.Group();
    const len = 1.42;
    const h = 1.06;
    const wid = 0.9;

    // Rear housing behind circular front bore
    const rearGeo = trackGeo(new THREE.BoxGeometry(len - 0.42, h, wid));
    const rear = new THREE.Mesh(rearGeo, materials.blackPlastic);
    rear.position.set(0.21, h / 2, 0);
    group.add(rear);

    // Front face surround with extruded circular hole so cavity is genuinely recessed
    const frontFaceShape = new THREE.Shape();
    frontFaceShape.moveTo(-wid / 2, 0);
    frontFaceShape.lineTo(wid / 2, 0);
    frontFaceShape.lineTo(wid / 2, h);
    frontFaceShape.lineTo(-wid / 2, h);
    frontFaceShape.closePath();

    const boreHole = new THREE.Path();
    boreHole.absarc(0, h * 0.52, 0.31, 0, Math.PI * 2, true);
    frontFaceShape.holes.push(boreHole);

    const frontFaceGeo = trackGeo(
      new THREE.ExtrudeGeometry(frontFaceShape, {
        depth: 0.42,
        bevelEnabled: false,
        curveSegments: 20,
      }),
    );
    frontFaceGeo.rotateY(Math.PI / 2);
    const frontFace = new THREE.Mesh(frontFaceGeo, materials.blackPlastic);
    frontFace.position.set(-len / 2, 0, 0);
    group.add(frontFace);

    // Deep pitch-black inner bore cylinder wall + back disc
    const boreLinerGeo = trackGeo(new THREE.CylinderGeometry(0.305, 0.305, 0.44, 20, 1, true));
    const boreLiner = new THREE.Mesh(boreLinerGeo, materials.recessDark);
    boreLiner.rotation.z = Math.PI / 2;
    boreLiner.position.set(-len / 2 + 0.22, h * 0.52, 0);
    boreLiner.userData.skipWireframe = true;
    group.add(boreLiner);

    const boreBackGeo = trackGeo(new THREE.CircleGeometry(0.305, 20));
    const boreBack = new THREE.Mesh(boreBackGeo, materials.recessDark);
    boreBack.rotation.y = -Math.PI / 2;
    boreBack.position.set(-len / 2 + 0.41, h * 0.52, 0);
    boreBack.userData.skipWireframe = true;
    group.add(boreBack);

    // Recessed brushed-silver center positive pin
    const centerPinGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 14));
    const centerPin = new THREE.Mesh(centerPinGeo, materials.tinPlate);
    centerPin.rotation.z = Math.PI / 2;
    centerPin.position.set(-len / 2 + 0.25, h * 0.52, 0);
    centerPin.userData.skipWireframe = true;
    group.add(centerPin);

    registerComponent(
      'barrel_jack',
      'J2 DC 7-12V',
      group,
      new THREE.Vector3(-2.82, PCB_TOP_Y, 1.72),
      new THREE.Vector3(-3.4, 3.2, 2.2),
      new THREE.Euler(0.32, -0.4, 0.28),
      new THREE.Vector3(-1.6, 2.0, 1.1),
      4.16,
      4.46,
      5.06,
    );
  }

  // D) Pin Header Builder: Matte Charcoal Strips + Recessed Dark Square Sockets + Chamfered Gold Pins
  const buildHeaderAssembly = (
    id: string,
    label: string,
    pinCount: number,
    restPos: THREE.Vector3,
    flyOffset: THREE.Vector3,
    riseStart: number,
    flyStart: number,
    flyEnd: number,
  ) => {
    const group = new THREE.Group();
    const pitch = 0.254;
    const stripLen = pinCount * pitch + 0.08;
    const stripH = 0.84;

    // Lower solid body + beveled dark matte charcoal top rail
    const housingGeo = trackGeo(new THREE.BoxGeometry(stripLen, stripH, 0.26));
    const housing = new THREE.Mesh(housingGeo, materials.blackPlastic);
    housing.position.y = stripH / 2;
    group.add(housing);

    // Shared recessed square pin-hole socket + chamfered metallic gold pin tip seated inside
    const socketRimGeo = trackGeo(new THREE.BoxGeometry(0.165, 0.025, 0.165));
    const socketHoleGeo = trackGeo(new THREE.BoxGeometry(0.125, 0.02, 0.125));
    // Chamfered 4-sided metallic gold contact pin seated neatly inside each dark square socket
    const chamferPinGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.048, 0.075, 4));
    chamferPinGeo.rotateY(Math.PI / 4);
    const glowCapGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.028, 0.1));

    const startX = -((pinCount - 1) * pitch) / 2;
    for (let i = 0; i < pinCount; i++) {
      const lx = startX + i * pitch;

      // Subtle beveled top collar around socket hole
      const rim = new THREE.Mesh(socketRimGeo, materials.blackPlastic);
      rim.position.set(lx, stripH + 0.008, 0);
      rim.userData.skipWireframe = true;
      group.add(rim);

      // Deep dark recessed square pin-hole opening
      const hole = new THREE.Mesh(socketHoleGeo, materials.recessDark);
      hole.position.set(lx, stripH + 0.016, 0);
      hole.userData.skipWireframe = true;
      group.add(hole);

      // Small chamfered metallic gold pin contact seated inside socket (no glowing block!)
      const pinMesh = new THREE.Mesh(chamferPinGeo, materials.enigGold);
      pinMesh.position.set(lx, stripH + 0.012, 0);
      pinMesh.userData.skipWireframe = true;
      group.add(pinMesh);

      // Restrained sweep highlight only active during the 5.6s-6.4s intro pin sweep
      const glowMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#E5A93C'),
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          toneMapped: false,
        }),
      );
      const glowMesh = new THREE.Mesh(glowCapGeo, glowMat);
      glowMesh.position.set(lx, stripH + 0.042, 0);
      glowMesh.userData.skipWireframe = true;
      glowMesh.userData.noShadow = true;
      group.add(glowMesh);

      headerPins.push({
        xOrder: restPos.x + lx,
        baseMesh: pinMesh,
        glowMesh,
        glowMat,
      });
    }

    registerComponent(
      id,
      label,
      group,
      restPos,
      flyOffset,
      new THREE.Euler(0.24, 0.25, -0.2),
      new THREE.Vector3(flyOffset.x * 0.25, 2.6, flyOffset.z * 0.35),
      riseStart,
      flyStart,
      flyEnd,
    );
  };

  // Top Digital Headers (10-pin + 8-pin)
  buildHeaderAssembly(
    'header_digital_hi',
    'Digital 8–13',
    10,
    new THREE.Vector3(-0.62, PCB_TOP_Y, -2.38),
    new THREE.Vector3(-0.9, 4.2, -2.6),
    4.22,
    4.52,
    5.12,
  );
  buildHeaderAssembly(
    'header_digital_lo',
    'Digital 0–7',
    8,
    new THREE.Vector3(1.82, PCB_TOP_Y, -2.38),
    new THREE.Vector3(1.8, 4.0, -2.5),
    4.28,
    4.6,
    5.18,
  );

  // Bottom Power (8-pin) + Analog (6-pin) Headers
  buildHeaderAssembly(
    'header_power',
    'Power Pins',
    8,
    new THREE.Vector3(0.06, PCB_TOP_Y, 2.38),
    new THREE.Vector3(-0.4, 3.9, 2.7),
    4.34,
    4.68,
    5.26,
  );
  buildHeaderAssembly(
    'header_analog',
    'Analog A0–A5',
    6,
    new THREE.Vector3(2.04, PCB_TOP_Y, 2.38),
    new THREE.Vector3(2.2, 3.8, 2.5),
    4.4,
    4.76,
    5.34,
  );

  // E) ICSP 2x3 Male Pin Header + ATmega16U2 QFP Chip + 16 MHz Crystal + Voltage Regulator
  {
    const group = new THREE.Group();

    // 2x3 ICSP Chamfered Gold Male Header on right edge
    const icspBaseGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.22, 0.8));
    const icspBase = new THREE.Mesh(icspBaseGeo, materials.blackPlastic);
    icspBase.position.set(2.86, 0.11, 0.04);
    group.add(icspBase);

    const icspPinGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.56, 4));
    icspPinGeo.rotateY(Math.PI / 4);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const p = new THREE.Mesh(icspPinGeo, materials.enigGold);
        p.position.set(2.74 + r * 0.24, 0.34, -0.2 + c * 0.24);
        p.userData.skipWireframe = true;
        group.add(p);
      }
    }

    // 16 MHz HC-49S Brushed Silver Crystal Can (#DCE2EB) with metallic base flange
    const xtalFlangeGeo = trackGeo(new THREE.BoxGeometry(0.96, 0.05, 0.36));
    const xtalFlange = new THREE.Mesh(xtalFlangeGeo, materials.crystalCan);
    xtalFlange.position.set(-1.38, 0.025, -0.18);
    group.add(xtalFlange);

    const xtalGeo = trackGeo(new THREE.CapsuleGeometry(0.15, 0.56, 8, 16));
    const xtal = new THREE.Mesh(xtalGeo, materials.crystalCan);
    xtal.rotation.z = Math.PI / 2;
    xtal.scale.set(1, 1, 0.72);
    xtal.position.set(-1.38, 0.17, -0.18);
    group.add(xtal);

    // ATmega16U2 QFP-32 Satin Black IC + fine silver perimeter leads
    const u2Geo = trackGeo(new THREE.BoxGeometry(0.68, 0.12, 0.68));
    const u2 = new THREE.Mesh(u2Geo, materials.blackEpoxy);
    u2.rotation.y = Math.PI / 4;
    u2.position.set(-1.38, 0.06, -1.16);
    group.add(u2);

    const u2LeadsGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.04, 0.52));
    const u2LeadsA = new THREE.Mesh(u2LeadsGeo, materials.tinPlate);
    u2LeadsA.rotation.y = Math.PI / 4;
    u2LeadsA.position.set(-1.38, 0.025, -1.16);
    u2LeadsA.userData.skipWireframe = true;
    group.add(u2LeadsA);

    const u2LeadsB = new THREE.Mesh(u2LeadsGeo, materials.tinPlate);
    u2LeadsB.rotation.y = -Math.PI / 4;
    u2LeadsB.position.set(-1.38, 0.025, -1.16);
    u2LeadsB.userData.skipWireframe = true;
    group.add(u2LeadsB);

    // Voltage Regulator (SOT-223 satin black body + brushed silver heatsink tab & 3 leads)
    const vrBodyGeo = trackGeo(new THREE.BoxGeometry(0.64, 0.16, 0.38));
    const vrBody = new THREE.Mesh(vrBodyGeo, materials.blackEpoxy);
    vrBody.position.set(-2.34, 0.08, 0.42);
    group.add(vrBody);

    const vrTabGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.06, 0.24));
    const vrTab = new THREE.Mesh(vrTabGeo, materials.tinPlate);
    vrTab.position.set(-2.34, 0.04, 0.7);
    group.add(vrTab);

    const vrPinGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.05, 0.16));
    for (const dx of [-0.21, 0, 0.21]) {
      const vp = new THREE.Mesh(vrPinGeo, materials.tinPlate);
      vp.position.set(-2.34 + dx, 0.03, 0.18);
      vp.userData.skipWireframe = true;
      group.add(vp);
    }

    registerComponent(
      'clock_vr_icsp',
      'Y1 16MHz · VR1 · ICSP',
      group,
      new THREE.Vector3(0, PCB_TOP_Y, 0),
      new THREE.Vector3(0.2, 4.6, -1.2),
      new THREE.Euler(-0.18, 0.2, 0.16),
      new THREE.Vector3(0.6, 3.1, -0.5),
      4.46,
      4.84,
      5.42,
    );
  }

  // F) 4 Electrolytic Capacitors (Dark Navy-Black Sleeve + Brushed Aluminum Top + Vertical Silver Polarity Stripe)
  //    + 16 Instanced SMD Resistors & Ceramic Capacitors with Silver End-Caps
  {
    const group = new THREE.Group();
    const capSpecs: Array<{ x: number; z: number; r: number; h: number }> = [
      { x: -1.78, z: 1.56, r: 0.29, h: 0.68 },
      { x: -1.06, z: 1.56, r: 0.29, h: 0.68 },
      { x: -2.02, z: 0.94, r: 0.2, h: 0.48 },
      { x: -0.68, z: -1.48, r: 0.18, h: 0.44 },
    ];

    for (const c of capSpecs) {
      // Matte charcoal SMD base pad
      const baseGeo = trackGeo(new THREE.BoxGeometry(c.r * 2.15, 0.07, c.r * 2.15));
      const base = new THREE.Mesh(baseGeo, materials.blackPlastic);
      base.position.set(c.x, 0.035, c.z);
      group.add(base);

      // Dark navy-black sleeve (#141B29)
      const canGeo = trackGeo(new THREE.CylinderGeometry(c.r, c.r, c.h, 24));
      const can = new THREE.Mesh(canGeo, materials.electrolyticCan);
      can.position.set(c.x, 0.07 + c.h / 2, c.z);
      group.add(can);

      // Vertical silver polarity stripe along outer sleeve
      const stripeGeo = trackGeo(
        new THREE.CylinderGeometry(
          c.r + 0.005,
          c.r + 0.005,
          c.h * 0.92,
          8,
          1,
          true,
          Math.PI * 0.12,
          Math.PI * 0.24,
        ),
      );
      const stripe = new THREE.Mesh(stripeGeo, materials.electrolyticStripe);
      stripe.position.set(c.x, 0.07 + c.h / 2, c.z);
      stripe.userData.skipWireframe = true;
      group.add(stripe);

      // Bright brushed aluminum top (#E2E7F0) + cross-scored safety vent
      const topGeo = trackGeo(new THREE.CylinderGeometry(c.r * 0.93, c.r * 0.97, 0.035, 24));
      const top = new THREE.Mesh(topGeo, materials.electrolyticTop);
      top.position.set(c.x, 0.07 + c.h + 0.015, c.z);
      group.add(top);

      const scoreGeo = trackGeo(new THREE.BoxGeometry(c.r * 1.45, 0.008, 0.016));
      const scoreA = new THREE.Mesh(scoreGeo, materials.recessDark);
      scoreA.position.set(c.x, 0.07 + c.h + 0.034, c.z);
      scoreA.userData.skipWireframe = true;
      group.add(scoreA);

      const scoreB = new THREE.Mesh(scoreGeo, materials.recessDark);
      scoreB.rotation.y = Math.PI / 2;
      scoreB.position.set(c.x, 0.07 + c.h + 0.034, c.z);
      scoreB.userData.skipWireframe = true;
      group.add(scoreB);
    }

    // 16 Instanced Tiny SMD Resistors (8 dark charcoal) & Ceramic Capacitors (8 warm tan) + 32 Silver End-Caps
    const smdResCoords: Array<{ x: number; z: number; rotY: number }> = [
      { x: -1.04, z: -1.26, rotY: 0 },
      { x: -1.04, z: -0.96, rotY: 0 },
      { x: -1.04, z: -0.66, rotY: 0 },
      { x: 1.72, z: -0.72, rotY: 0 },
      { x: -2.02, z: -1.88, rotY: Math.PI / 2 },
      { x: -1.78, z: -1.88, rotY: Math.PI / 2 },
      { x: -1.88, z: -0.35, rotY: 0 },
      { x: -0.82, z: -0.35, rotY: 0 },
    ];
    const smdCapCoords: Array<{ x: number; z: number; rotY: number }> = [
      { x: -1.16, z: 0.22, rotY: 0 },
      { x: -0.88, z: 0.22, rotY: 0 },
      { x: -1.68, z: -0.62, rotY: Math.PI / 2 },
      { x: -1.94, z: -0.62, rotY: Math.PI / 2 },
      { x: -2.38, z: -0.02, rotY: 0 },
      { x: 0.12, z: 0.22, rotY: 0 },
      { x: 1.88, z: 0.14, rotY: Math.PI / 2 },
      { x: 2.24, z: -0.28, rotY: 0 },
    ];

    const smdBodyGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.068, 0.092));
    const smdCapEndGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.072, 0.098));

    const resInst = new THREE.InstancedMesh(smdBodyGeo, materials.smdResistor, smdResCoords.length);
    const cerInst = new THREE.InstancedMesh(smdBodyGeo, materials.ceramicCapacitor, smdCapCoords.length);
    const endCapInst = new THREE.InstancedMesh(
      smdCapEndGeo,
      materials.tinPlate,
      (smdResCoords.length + smdCapCoords.length) * 2,
    );

    const dummy = new THREE.Object3D();
    let endIdx = 0;

    const placeSmdInstances = (
      list: Array<{ x: number; z: number; rotY: number }>,
      bodyInst: THREE.InstancedMesh,
    ) => {
      list.forEach((item, idx) => {
        dummy.position.set(item.x, 0.036, item.z);
        dummy.rotation.set(0, item.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(idx, dummy.matrix);

        // Two silver metallic end-caps per SMD chip
        const cos = Math.cos(item.rotY);
        const sin = Math.sin(item.rotY);
        for (const side of [-1, 1]) {
          const offset = side * 0.072;
          dummy.position.set(item.x + cos * offset, 0.036, item.z - sin * offset);
          dummy.rotation.set(0, item.rotY, 0);
          dummy.updateMatrix();
          endCapInst.setMatrixAt(endIdx++, dummy.matrix);
        }
      });
      bodyInst.instanceMatrix.needsUpdate = true;
      bodyInst.computeBoundingSphere();
      bodyInst.castShadow = true;
      bodyInst.receiveShadow = true;
    };

    placeSmdInstances(smdResCoords, resInst);
    placeSmdInstances(smdCapCoords, cerInst);
    endCapInst.instanceMatrix.needsUpdate = true;
    endCapInst.computeBoundingSphere();
    endCapInst.castShadow = true;
    endCapInst.receiveShadow = true;

    group.add(resInst, cerInst, endCapInst);

    registerComponent(
      'electrolytic_caps',
      'C1–C4 · 16 SMD Parts',
      group,
      new THREE.Vector3(0, PCB_TOP_Y, 0),
      new THREE.Vector3(-1.4, 4.1, 2.0),
      new THREE.Euler(0.28, -0.3, -0.22),
      new THREE.Vector3(-0.9, 2.9, 0.9),
      4.52,
      4.94,
      5.5,
    );
  }

  // G) Vivid Red Tactile Reset Button (charcoal-black base) + 4 Localized SMD LEDs (PWR green, L amber, TX/RX orange)
  {
    const group = new THREE.Group();

    // Matte charcoal-black reset button base (#111316) + brushed silver bezel + vivid red cap (#E62222)
    const btnBaseGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.16, 0.44));
    const btnBase = new THREE.Mesh(btnBaseGeo, materials.blackPlastic);
    btnBase.position.set(-2.72, 0.08, -2.06);
    group.add(btnBase);

    const btnBezelGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.07, 0.46));
    const btnBezel = new THREE.Mesh(btnBezelGeo, materials.tinPlate);
    btnBezel.position.set(-2.72, 0.18, -2.06);
    group.add(btnBezel);

    const btnCapGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.155, 0.18, 20));
    const btnCap = new THREE.Mesh(btnCapGeo, materials.resetButtonCap);
    btnCap.position.set(-2.72, 0.27, -2.06);
    group.add(btnCap);

    // 4 SMD LED Packages (PWR #22FF66, L #FFCC00, TX #FF7700, RX #FF7700)
    const ledHousingGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.075, 0.13));
    const ledDieGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.04, 0.085));
    const ledLensGeo = trackGeo(new THREE.BoxGeometry(0.145, 0.068, 0.115));

    const ledSpecs: Array<{
      x: number;
      z: number;
      dieMat: THREE.MeshBasicMaterial;
      lensMat: THREE.MeshPhysicalMaterial;
    }> = [
      { x: 2.08, z: -0.72, dieMat: materials.leds.pwr.material, lensMat: materials.leds.pwr.lensMaterial },
      { x: -0.68, z: -1.26, dieMat: materials.leds.l.material, lensMat: materials.leds.l.lensMaterial },
      { x: -0.68, z: -0.96, dieMat: materials.leds.tx.material, lensMat: materials.leds.tx.lensMaterial },
      { x: -0.68, z: -0.66, dieMat: materials.leds.rx.material, lensMat: materials.leds.rx.lensMaterial },
    ];

    for (const l of ledSpecs) {
      const hMesh = new THREE.Mesh(ledHousingGeo, materials.silkscreen);
      hMesh.position.set(l.x, 0.038, l.z);
      group.add(hMesh);

      const dMesh = new THREE.Mesh(ledDieGeo, l.dieMat);
      dMesh.position.set(l.x, 0.086, l.z);
      dMesh.userData.skipWireframe = true;
      dMesh.userData.noShadow = true;
      group.add(dMesh);

      const lensMesh = new THREE.Mesh(ledLensGeo, l.lensMat);
      lensMesh.position.set(l.x, 0.098, l.z);
      lensMesh.userData.skipWireframe = true;
      lensMesh.userData.noShadow = true;
      group.add(lensMesh);
    }

    registerComponent(
      'reset_and_leds',
      'RESET · PWR/L/TX/RX',
      group,
      new THREE.Vector3(0, PCB_TOP_Y, 0),
      new THREE.Vector3(-0.6, 3.8, -1.8),
      new THREE.Euler(-0.22, 0.18, 0.2),
      new THREE.Vector3(-0.4, 3.3, -1.2),
      4.58,
      5.04,
      5.6,
    );
  }

  // Sort header pins strictly left-to-right for the 5.6s - 6.4s sweep animation
  headerPins.sort((a, b) => a.xOrder - b.xOrder);

  // --- Control Methods ---
  const setBaseHaloIntensity = (intensity: number) => {
    const clamped = Math.max(0, Math.min(1.6, intensity));
    baseHaloMat.opacity = clamped * 0.82;
    baseHaloCoreMat.opacity = clamped * 0.42;
    baseHaloGroup.visible = clamped > 0.005;
  };

  const setPcbWireframeOpacity = (opacity: number) => {
    const clamped = Math.max(0, Math.min(1, opacity));
    pcbWireframeMat.opacity = clamped;
    diagMat.opacity = clamped * 0.58;
    pcbWireframeGroup.visible = clamped > 0.005;
  };

  const setSeamGlowIntensity = (intensity: number) => {
    const clamped = Math.max(0, Math.min(1.5, intensity));
    materials.seamGlow.opacity = clamped * 0.12;
    materials.traceGlow.opacity = clamped * 0.18;
    seamGlowGroup.visible = clamped > 0.005;
  };

  const setPinSweepProgress = (progress01: number, _elapsedSeconds: number) => {
    const total = headerPins.length;
    if (total === 0) return;

    // Restrained gold sweep highlight during 5.6-6.4s only; zero idle glow so pins never over-bloom
    if (progress01 <= 0 || progress01 >= 1) {
      for (const p of headerPins) p.glowMat.opacity = 0;
      return;
    }

    for (let i = 0; i < total; i++) {
      const pinNorm = i / Math.max(1, total - 1);
      const dist = progress01 - pinNorm;
      if (dist >= 0 && dist < 0.24) {
        const wave = Math.sin((dist / 0.24) * Math.PI);
        headerPins[i].glowMat.opacity = wave * 0.36;
      } else {
        headerPins[i].glowMat.opacity = 0;
      }
    }
  };

  const setDissolve = (dissolve01: number) => {
    const d = Math.max(0, Math.min(1, dissolve01));
    materials.solderMaskUniforms.uDissolve.value = d;
    pcbTopMat.opacity = 1 - d;
    pcbSolidGroup.visible = d < 0.99;
  };

  const dispose = () => {
    ownedGeometries.forEach((g) => g.dispose());
    ownedMaterials.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
  };

  return {
    root,
    pcbSolidGroup,
    pcbWireframeGroup,
    pcbWireframeMat,
    baseHaloGroup,
    baseHaloMat,
    baseHaloCoreMat,
    seamGlowGroup,
    silkscreenMat: pcbTopMat,
    components,
    headerPins,
    setBaseHaloIntensity,
    setPcbWireframeOpacity,
    setSeamGlowIntensity,
    setPinSweepProgress,
    setDissolve,
    dispose,
  };
}
