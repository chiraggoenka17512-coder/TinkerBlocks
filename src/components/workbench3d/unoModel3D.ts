import * as THREE from 'three';
import {
  PITCH,
  UNO_D,
  UNO_PCB_BOTTOM_Y,
  UNO_PCB_TOP_Y,
  UNO_POS,
  UNO_THICK,
  UNO_W,
} from './socketRegistry';
import { createContactShadowTexture } from './workbenchScene';

export interface UnoModelHandle {
  group: THREE.Group;
  resetHitMesh: THREE.Mesh;
  updateVisualState: (params: {
    ledPower: boolean;
    led13: boolean;
    ledTX: boolean;
    hoverReset: boolean;
    delta: number;
  }) => void;
  triggerResetPress: () => void;
}

const _targetColor = new THREE.Color();

function createUnoPcbTextures(maxAnisotropy: number): {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const TEX_W = 2048;
  const TEX_H = 1592;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = TEX_W;
  colorCanvas.height = TEX_H;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = TEX_W;
  bumpCanvas.height = TEX_H;
  const btx = bumpCanvas.getContext('2d')!;

  const px = (x: number) => ((x + UNO_W / 2) / UNO_W) * TEX_W;
  const pz = (z: number) => ((z + UNO_D / 2) / UNO_D) * TEX_H;
  const sc = TEX_W / UNO_W;

  // Deep Ocean Teal Solder Mask (#024954) for crisp white silkscreen contrast
  const pcbGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  pcbGrad.addColorStop(0, '#02535F');
  pcbGrad.addColorStop(0.5, '#024954');
  pcbGrad.addColorStop(1, '#013B44');
  ctx.fillStyle = pcbGrad;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Subtle FR4 fiberglass weave
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let i = 0; i < TEX_W; i += 8) ctx.fillRect(i, 0, 2, TEX_H);
  for (let j = 0; j < TEX_H; j += 8) ctx.fillRect(0, j, TEX_W, 2);

  btx.fillStyle = '#505050';
  btx.fillRect(0, 0, TEX_W, TEX_H);

  const drawTrace = (pts: [number, number][], widthCm = 0.04) => {
    if (pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(22, 163, 178, 0.42)';
    ctx.lineWidth = widthCm * sc;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(px(pts[0][0]), pz(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i][0]), pz(pts[i][1]));
    ctx.stroke();
    ctx.restore();

    btx.save();
    btx.strokeStyle = '#C8C8C8';
    btx.lineWidth = widthCm * sc;
    btx.lineCap = 'round';
    btx.lineJoin = 'round';
    btx.beginPath();
    btx.moveTo(px(pts[0][0]), pz(pts[0][1]));
    for (let i = 1; i < pts.length; i++) btx.lineTo(px(pts[i][0]), pz(pts[i][1]));
    btx.stroke();
    btx.restore();
  };

  for (let i = 0; i < 14; i++) {
    const icX = -0.9 + i * PITCH;
    const topPinX = i < 6 ? -0.635 + i * PITCH : 1.04 + (i - 6) * PITCH;
    drawTrace(
      [
        [icX, 0.26],
        [icX, -0.35 - (i % 4) * 0.14],
        [topPinX, -1.35],
        [topPinX, -2.28],
      ],
      0.036,
    );
  }
  for (let i = 0; i < 6; i++) {
    const icX = 1.15 + i * PITCH;
    const anaX = 1.3 + i * PITCH;
    drawTrace(
      [
        [icX, 1.18],
        [icX, 1.62 + (i % 3) * 0.08],
        [anaX, 1.92],
        [anaX, 2.28],
      ],
      0.036,
    );
  }
  drawTrace(
    [
      [-2.35, -1.18],
      [-1.8, -1.18],
      [-1.55, -0.75],
      [-0.65, -0.75],
      [-0.65, 0.26],
    ],
    0.048,
  );
  drawTrace(
    [
      [-2.1, 1.58],
      [-0.3, 1.58],
      [-0.1, 1.95],
      [-0.1, 2.28],
    ],
    0.065,
  );
  drawTrace(
    [
      [-0.635, -2.28],
      [-0.635, -1.65],
      [-0.08, -1.4],
    ],
    0.04,
  );

  const drawVia = (x: number, z: number, outerR = 0.06, innerR = 0.025) => {
    ctx.beginPath();
    ctx.arc(px(x), pz(z), outerR * sc, 0, Math.PI * 2);
    ctx.fillStyle = '#D4AF37';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px(x), pz(z), innerR * sc, 0, Math.PI * 2);
    ctx.fillStyle = '#0B1318';
    ctx.fill();

    btx.beginPath();
    btx.arc(px(x), pz(z), outerR * sc, 0, Math.PI * 2);
    btx.fillStyle = '#E8E8E8';
    btx.fill();
  };

  [
    [-0.635, -1.72],
    [-0.381, -1.72],
    [0.2, -1.55],
    [0.85, -1.45],
    [1.45, -1.55],
    [1.95, 1.65],
    [-0.45, 1.7],
    [-1.15, 0.3],
    [2.6, 0.85],
  ].forEach(([vx, vz]) => drawVia(vx, vz));

  [
    [-2.03, -2.18],
    [3.02, -1.85],
    [3.02, 1.85],
    [-1.9, 2.18],
  ].forEach(([mx, mz]) => drawVia(mx, mz, 0.23, 0.145));

  // Crisp White Silkscreen Labels (#EAEFF5 calibrated well below 1.15 bloom threshold)
  ctx.fillStyle = '#EAEFF5';
  ctx.strokeStyle = '#EAEFF5';
  btx.fillStyle = '#DCDCDC';

  const topLeftPins = ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '~11', '~10', '~9', '8'];
  ctx.font = `700 ${Math.round(0.11 * sc)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  topLeftPins.forEach((lbl, idx) => {
    const x = -1.651 + idx * PITCH;
    ctx.save();
    ctx.translate(px(x), pz(-1.9));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });

  const topRightPins = ['7', '~6', '~5', '4', '~3', '2', 'TX>1', 'RX<0'];
  topRightPins.forEach((lbl, idx) => {
    const x = 1.04 + idx * PITCH;
    ctx.save();
    ctx.translate(px(x), pz(-1.9));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });

  ctx.font = `700 ${Math.round(0.105 * sc)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('DIGITAL (PWM ~)', px(1.05), pz(-1.54));

  const powerPins = ['NC', 'IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN'];
  ctx.font = `700 ${Math.round(0.102 * sc)}px "JetBrains Mono", monospace`;
  powerPins.forEach((lbl, idx) => {
    const x = -0.88 + idx * PITCH;
    ctx.save();
    ctx.translate(px(x), pz(1.88));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });
  ctx.font = `700 ${Math.round(0.102 * sc)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('POWER', px(0.0), pz(1.5));

  const analogPins = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  ctx.font = `700 ${Math.round(0.105 * sc)}px "JetBrains Mono", monospace`;
  analogPins.forEach((lbl, idx) => {
    const x = 1.3 + idx * PITCH;
    ctx.save();
    ctx.translate(px(x), pz(1.9));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });
  ctx.font = `700 ${Math.round(0.102 * sc)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('ANALOG IN', px(1.94), pz(1.5));

  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.round(0.32 * sc)}px "Outfit", sans-serif`;
  ctx.fillText('UNO', px(0.65), pz(-0.58));

  ctx.lineWidth = 0.045 * sc;
  ctx.strokeRect(px(-0.22), pz(-0.76), 0.72 * sc, 0.34 * sc);
  ctx.font = `800 ${Math.round(0.15 * sc)}px "Outfit", sans-serif`;
  ctx.fillText('ARDUINO', px(-0.14), pz(-0.59));

  ctx.font = `600 ${Math.round(0.095 * sc)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = 'rgba(234, 239, 245, 0.85)';
  ctx.fillText('TINKERBLOCKS R3', px(0.66), pz(-0.34));

  ctx.fillStyle = '#EAEFF5';
  ctx.font = `700 ${Math.round(0.115 * sc)}px "JetBrains Mono", monospace`;
  ctx.fillText('L', px(0.18), pz(-1.28));
  ctx.fillText('TX', px(-0.18), pz(-1.02));
  ctx.fillText('RX', px(-0.18), pz(-0.76));
  ctx.fillText('ON', px(2.5), pz(-0.98));
  ctx.fillText('RESET', px(-2.65), pz(-1.66));
  ctx.fillText('ICSP', px(2.74), pz(-0.42));

  btx.font = `800 ${Math.round(0.32 * sc)}px "Outfit", sans-serif`;
  btx.fillText('UNO', px(0.65), pz(-0.58));

  const albedoMap = new THREE.CanvasTexture(colorCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.minFilter = THREE.LinearMipmapLinearFilter;
  albedoMap.magFilter = THREE.LinearFilter;
  albedoMap.anisotropy = maxAnisotropy;
  albedoMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { albedoMap, bumpMap };
}

function createChipLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181C22';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = '#0B0E12';
  ctx.beginPath();
  ctx.arc(0, 128, 48, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(88, 184, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 60px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ATMEGA328P-PU', 530, 112);

  ctx.fillStyle = '#64748B';
  ctx.font = '600 36px "JetBrains Mono", monospace';
  ctx.fillText('ATMEL · 35473D', 530, 184);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 80 + ((y * 37) % 45);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createUnoModel3D(
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(res: T) => T,
): UnoModelHandle {
  const unoGroup = new THREE.Group();
  unoGroup.position.copy(UNO_POS);

  // Soft contact shadow directly beneath the Uno PCB
  const contactTex = track(createContactShadowTexture());
  const contactGeo = track(new THREE.PlaneGeometry(8.2, 6.6));
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    }),
  );
  const contactPlane = new THREE.Mesh(contactGeo, contactMat);
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.008;
  unoGroup.add(contactPlane);

  // 4 Standoff Feet
  const standoffGeo = track(new THREE.CylinderGeometry(0.16, 0.18, UNO_PCB_BOTTOM_Y, 20));
  const standoffMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.2 }),
  );
  [
    [-2.03, -2.18],
    [3.02, -1.85],
    [3.02, 1.85],
    [-1.9, 2.18],
  ].forEach(([sx, sz]) => {
    const foot = new THREE.Mesh(standoffGeo, standoffMat);
    foot.position.set(sx, UNO_PCB_BOTTOM_Y / 2, sz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    unoGroup.add(foot);
  });

  // Notched Uno R3 PCB Silhouette
  const hw = UNO_W / 2;
  const hd = UNO_D / 2;
  const pcbShape = new THREE.Shape();
  pcbShape.moveTo(-hw, -hd);
  pcbShape.lineTo(hw - 0.28, -hd);
  pcbShape.lineTo(hw, -hd + 0.28);
  pcbShape.lineTo(hw, -1.1);
  pcbShape.lineTo(hw - 0.14, -0.96);
  pcbShape.lineTo(hw - 0.14, 1.32);
  pcbShape.lineTo(hw, 1.46);
  pcbShape.lineTo(hw, hd - 0.28);
  pcbShape.lineTo(hw - 0.28, hd);
  pcbShape.lineTo(-hw, hd);
  pcbShape.closePath();

  [
    [-2.03, -2.18],
    [3.02, -1.85],
    [3.02, 1.85],
    [-1.9, 2.18],
  ].forEach(([hx, hz]) => {
    const hole = new THREE.Path();
    hole.absarc(hx, -hz, 0.145, 0, Math.PI * 2, true);
    pcbShape.holes.push(hole);
  });

  const pcbGeo = track(
    new THREE.ExtrudeGeometry(pcbShape, {
      depth: UNO_THICK - 0.02,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.012,
      bevelSegments: 2,
    }),
  );
  pcbGeo.rotateX(-Math.PI / 2);

  const posAttr = pcbGeo.attributes.position;
  const uvAttr = pcbGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    uvAttr.setXY(i, (vx + UNO_W / 2) / UNO_W, 1 - (vz + UNO_D / 2) / UNO_D);
  }
  uvAttr.needsUpdate = true;
  pcbGeo.computeVertexNormals();

  const { albedoMap, bumpMap } = createUnoPcbTextures(maxAnisotropy);
  track(albedoMap);
  track(bumpMap);

  const pcbTopMat = track(
    new THREE.MeshPhysicalMaterial({
      map: albedoMap,
      bumpMap,
      bumpScale: 0.016,
      clearcoat: 0.5,
      clearcoatRoughness: 0.24,
      roughness: 0.36,
      metalness: 0.05,
      envMapIntensity: 0.45,
    }),
  );
  const pcbEdgeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x024954,
      clearcoat: 0.5,
      clearcoatRoughness: 0.24,
      roughness: 0.36,
      metalness: 0.05,
      envMapIntensity: 0.45,
    }),
  );

  const pcbMesh = new THREE.Mesh(pcbGeo, [pcbTopMat, pcbEdgeMat]);
  pcbMesh.position.y = UNO_PCB_BOTTOM_Y + 0.01;
  pcbMesh.castShadow = true;
  pcbMesh.receiveShadow = true;
  unoGroup.add(pcbMesh);

  // Satin Brushed-Steel USB-B Port (zero glare / never crosses bloom threshold)
  const brushedRoughTex = track(createBrushedMetalTexture(maxAnisotropy));
  const usbMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8c96a3,
      metalness: 0.6,
      roughness: 0.45,
      roughnessMap: brushedRoughTex,
      emissive: 0x000000,
      emissiveIntensity: 0,
      envMapIntensity: 0.48,
    }),
  );
  const darkPlasticMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.85, metalness: 0.04 }),
  );
  const whitePlasticMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65, envMapIntensity: 0.3 }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc99f3c,
      metalness: 0.72,
      roughness: 0.38,
      envMapIntensity: 0.55,
    }),
  );

  const usbGroup = new THREE.Group();
  usbGroup.position.set(-2.98, UNO_PCB_TOP_Y, -1.18);
  unoGroup.add(usbGroup);

  const usbBody = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 1.08, 1.2)), usbMetalMat);
  usbBody.position.set(0, 0.54, 0);
  usbBody.castShadow = true;
  usbBody.receiveShadow = true;
  usbGroup.add(usbBody);

  const usbBezel = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.14, 1.26)), usbMetalMat);
  usbBezel.position.set(-0.78, 0.54, 0);
  usbBezel.castShadow = true;
  usbGroup.add(usbBezel);

  const usbCavity = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.8, 0.88)), darkPlasticMat);
  usbCavity.position.set(-0.8, 0.54, 0);
  usbGroup.add(usbCavity);

  const usbTongue = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.24, 0.44)), whitePlasticMat);
  usbTongue.position.set(-0.77, 0.54, 0);
  usbGroup.add(usbTongue);

  // Black Barrel Power Jack
  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(-2.85, UNO_PCB_TOP_Y, 1.58);
  unoGroup.add(barrelGroup);

  const barrelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x151920, roughness: 0.7, metalness: 0.06 }),
  );
  const barrelBody = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 1.08, 0.9)), barrelMat);
  barrelBody.position.set(0, 0.54, 0);
  barrelBody.castShadow = true;
  barrelBody.receiveShadow = true;
  barrelGroup.add(barrelBody);

  const barrelHoleGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 20));
  barrelHoleGeo.rotateZ(Math.PI / 2);
  const barrelHole = new THREE.Mesh(barrelHoleGeo, darkPlasticMat);
  barrelHole.position.set(-0.68, 0.54, 0);
  barrelGroup.add(barrelHole);

  const brassPinGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 20));
  brassPinGeo.rotateZ(Math.PI / 2);
  const barrelCenterPin = new THREE.Mesh(brassPinGeo, goldMat);
  barrelCenterPin.position.set(-0.56, 0.54, 0);
  barrelGroup.add(barrelCenterPin);

  // ATmega328P-PU 28-Pin DIP IC + Socket + 28 Instanced Metallic Legs
  const icGroup = new THREE.Group();
  icGroup.position.set(0.75, UNO_PCB_TOP_Y, 0.72);
  unoGroup.add(icGroup);

  const socketMesh = new THREE.Mesh(track(new THREE.BoxGeometry(3.64, 0.22, 0.96)), darkPlasticMat);
  socketMesh.position.set(0, 0.11, 0);
  socketMesh.castShadow = true;
  socketMesh.receiveShadow = true;
  icGroup.add(socketMesh);

  const chipLabelTex = track(createChipLabelTexture(maxAnisotropy));
  const chipSideMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.85, metalness: 0.04 }),
  );
  const chipTopMat = track(
    new THREE.MeshStandardMaterial({ map: chipLabelTex, roughness: 0.85, metalness: 0.04 }),
  );
  const icBody = new THREE.Mesh(track(new THREE.BoxGeometry(3.48, 0.24, 0.74)), [
    chipSideMat,
    chipSideMat,
    chipTopMat,
    chipSideMat,
    chipSideMat,
    chipSideMat,
  ]);
  icBody.position.set(0, 0.34, 0);
  icBody.castShadow = true;
  icBody.receiveShadow = true;
  icGroup.add(icBody);

  const legGeo = track(new THREE.BoxGeometry(0.08, 0.26, 0.12));
  const legMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8c96a3,
      metalness: 0.6,
      roughness: 0.45,
      emissiveIntensity: 0,
      envMapIntensity: 0.5,
    }),
  );
  const legsInst = new THREE.InstancedMesh(legGeo, legMat, 28);
  legsInst.castShadow = true;
  legsInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let legIdx = 0;
  for (let i = 0; i < 14; i++) {
    const lx = -1.65 + i * PITCH;
    dummy.position.set(lx, 0.19, -0.46);
    dummy.rotation.set(0.25, 0, 0);
    dummy.updateMatrix();
    legsInst.setMatrixAt(legIdx++, dummy.matrix);

    dummy.position.set(lx, 0.19, 0.46);
    dummy.rotation.set(-0.25, 0, 0);
    dummy.updateMatrix();
    legsInst.setMatrixAt(legIdx++, dummy.matrix);
  }
  legsInst.instanceMatrix.needsUpdate = true;
  legsInst.computeBoundingSphere();
  icGroup.add(legsInst);

  // Recessed Female Pin Headers (32 sockets)
  const headerSpecs = [
    { startX: -1.651, count: 10, z: -2.28 },
    { startX: 1.04, count: 8, z: -2.28 },
    { startX: -0.88, count: 8, z: 2.28 },
    { startX: 1.3, count: 6, z: 2.28 },
  ];
  const totalSockets = headerSpecs.reduce((acc, s) => acc + s.count, 0);
  const sockCavityGeo = track(new THREE.BoxGeometry(0.11, 0.08, 0.11));
  const sockCavityMat = track(new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.95 }));
  const sockRimGeo = track(new THREE.BoxGeometry(0.15, 0.02, 0.15));
  const sockRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8c96a3,
      metalness: 0.6,
      roughness: 0.45,
      emissiveIntensity: 0,
    }),
  );
  const sockCavities = new THREE.InstancedMesh(sockCavityGeo, sockCavityMat, totalSockets);
  const sockRims = new THREE.InstancedMesh(sockRimGeo, sockRimMat, totalSockets);
  sockRims.receiveShadow = true;

  let sockIdx = 0;
  headerSpecs.forEach((spec) => {
    const w = spec.count * PITCH + 0.08;
    const cx = spec.startX + ((spec.count - 1) * PITCH) / 2;
    const bodyMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(w, 0.72, 0.26)),
      darkPlasticMat,
    );
    bodyMesh.position.set(cx, UNO_PCB_TOP_Y + 0.36, spec.z);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    unoGroup.add(bodyMesh);

    for (let i = 0; i < spec.count; i++) {
      const px = spec.startX + i * PITCH;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(px, UNO_PCB_TOP_Y + 0.725, spec.z);
      dummy.updateMatrix();
      sockRims.setMatrixAt(sockIdx, dummy.matrix);

      dummy.position.set(px, UNO_PCB_TOP_Y + 0.705, spec.z);
      dummy.updateMatrix();
      sockCavities.setMatrixAt(sockIdx, dummy.matrix);
      sockIdx++;
    }
  });
  sockRims.instanceMatrix.needsUpdate = true;
  sockCavities.instanceMatrix.needsUpdate = true;
  sockRims.computeBoundingSphere();
  sockCavities.computeBoundingSphere();
  unoGroup.add(sockRims);
  unoGroup.add(sockCavities);

  // Secondary Components (16MHz Crystal, ATmega16U2, Capacitors, ICSP)
  const crystalGeo = track(new THREE.CapsuleGeometry(0.14, 0.42, 8, 20));
  crystalGeo.rotateZ(Math.PI / 2);
  const crystalMesh = new THREE.Mesh(crystalGeo, usbMetalMat);
  crystalMesh.position.set(-1.35, UNO_PCB_TOP_Y + 0.14, -0.15);
  crystalMesh.castShadow = true;
  unoGroup.add(crystalMesh);

  const qfpMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.1, 0.55)), darkPlasticMat);
  qfpMesh.position.set(-1.6, UNO_PCB_TOP_Y + 0.05, -1.18);
  qfpMesh.rotation.y = Math.PI / 4;
  qfpMesh.castShadow = true;
  unoGroup.add(qfpMesh);

  const capBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e242c,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
    }),
  );
  const capGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 20));
  const capTopGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 20));
  [
    [-1.72, 1.32],
    [-1.12, 1.32],
  ].forEach(([cx, cz]) => {
    const cap = new THREE.Mesh(capGeo, capBodyMat);
    cap.position.set(cx, UNO_PCB_TOP_Y + 0.31, cz);
    cap.castShadow = true;
    unoGroup.add(cap);

    const capTop = new THREE.Mesh(capTopGeo, usbMetalMat);
    capTop.position.set(cx, UNO_PCB_TOP_Y + 0.625, cz);
    unoGroup.add(capTop);
  });

  const icspBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.18, 0.78)), darkPlasticMat);
  icspBase.position.set(2.92, UNO_PCB_TOP_Y + 0.09, 0.1);
  icspBase.castShadow = true;
  unoGroup.add(icspBase);

  const goldPinGeo = track(new THREE.BoxGeometry(0.055, 0.38, 0.055));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const pin = new THREE.Mesh(goldPinGeo, goldMat);
      pin.position.set(2.79 + c * PITCH, UNO_PCB_TOP_Y + 0.28, -0.154 + r * PITCH);
      pin.castShadow = true;
      unoGroup.add(pin);
    }
  }

  // Clickable Red Reset Button
  const resetGroup = new THREE.Group();
  resetGroup.position.set(-2.66, UNO_PCB_TOP_Y, -2.08);
  unoGroup.add(resetGroup);

  const swBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.16, 0.42)), whitePlasticMat);
  swBase.position.y = 0.08;
  swBase.castShadow = true;
  resetGroup.add(swBase);

  const swMetal = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.05, 0.46)), usbMetalMat);
  swMetal.position.y = 0.16;
  resetGroup.add(swMetal);

  const resetBtnMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: 0x000000,
      roughness: 0.34,
      clearcoat: 0.5,
      clearcoatRoughness: 0.18,
    }),
  );
  const resetBtnMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.15, 0.18, 20)),
    resetBtnMat,
  );
  resetBtnMesh.position.y = 0.22;
  resetBtnMesh.castShadow = true;
  resetGroup.add(resetBtnMesh);

  const resetHitMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.8, 0.48, 0.7)),
    track(new THREE.MeshBasicMaterial({ visible: false })),
  );
  resetHitMesh.position.y = 0.22;
  resetHitMesh.userData = {
    interactiveType: 'uno_reset',
    partLabel: 'Arduino Reset',
    labelWorldPos: new THREE.Vector3(UNO_POS.x - 2.66, UNO_PCB_TOP_Y + 0.45, UNO_POS.z - 2.08),
  };
  resetGroup.add(resetHitMesh);

  // HDR Selective-Bloom SMD LEDs (emissiveIntensity > 1.15 threshold when lit)
  const makeSmdLed = (x: number, z: number, colorHex: number) => {
    const ledGrp = new THREE.Group();
    ledGrp.position.set(x, UNO_PCB_TOP_Y, z);
    unoGroup.add(ledGrp);

    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.04, 0.13)), whitePlasticMat);
    pad.position.y = 0.02;
    ledGrp.add(pad);

    const coreMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: colorHex,
        emissiveIntensity: 0,
        roughness: 0.25,
        toneMapped: false,
      }),
    );
    const core = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.08, 0.1)), coreMat);
    core.position.y = 0.06;
    ledGrp.add(core);
    return coreMat;
  };

  const onLedMat = makeSmdLed(2.35, -1.02, 0x22c55e);
  const lLedMat = makeSmdLed(-0.08, -1.35, 0xf59e0b);
  const txLedMat = makeSmdLed(-0.36, -1.04, 0xf97316);
  makeSmdLed(-0.36, -0.78, 0x334155);

  const led13Light = new THREE.PointLight(0xf59e0b, 0, 2.0, 2);
  led13Light.position.set(-0.08, UNO_PCB_TOP_Y + 0.18, -1.35);
  unoGroup.add(led13Light);

  let resetPressDepth = 0;

  return {
    group: unoGroup,
    resetHitMesh,
    triggerResetPress: () => {
      resetPressDepth = 0.06;
    },
    updateVisualState: ({ ledPower, led13, ledTX, hoverReset, delta }) => {
      resetPressDepth = THREE.MathUtils.damp(resetPressDepth, 0, 14, delta);
      resetBtnMesh.position.y = 0.22 - resetPressDepth;
      resetBtnMat.emissive.setHex(hoverReset ? 0x450a0a : 0x000000);

      onLedMat.emissiveIntensity = THREE.MathUtils.damp(
        onLedMat.emissiveIntensity,
        ledPower ? 3.5 : 0,
        16,
        delta,
      );
      _targetColor.setHex(ledPower ? 0x86efac : 0x334155);
      onLedMat.color.lerp(_targetColor, Math.min(1, delta * 14));

      lLedMat.emissiveIntensity = THREE.MathUtils.damp(
        lLedMat.emissiveIntensity,
        led13 ? 3.5 : 0,
        20,
        delta,
      );
      _targetColor.setHex(led13 ? 0xfef08a : 0x334155);
      lLedMat.color.lerp(_targetColor, Math.min(1, delta * 18));
      led13Light.intensity = THREE.MathUtils.damp(led13Light.intensity, led13 ? 0.85 : 0, 18, delta);

      txLedMat.emissiveIntensity = THREE.MathUtils.damp(
        txLedMat.emissiveIntensity,
        ledTX ? 3.5 : 0,
        22,
        delta,
      );
      _targetColor.setHex(ledTX ? 0xfdba74 : 0x334155);
      txLedMat.color.lerp(_targetColor, Math.min(1, delta * 18));
    },
  };
}
