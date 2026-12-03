import * as THREE from 'three';
import type { BoardId } from '../../arduino/types';
import {
  ESP32_D,
  ESP32_SILKSCREEN_BOT,
  ESP32_SILKSCREEN_TOP,
  ESP32_W,
  NANO_BOT_PINS,
  NANO_D,
  NANO_TOP_PINS,
  NANO_W,
  PITCH,
  UNO_PCB_BOTTOM_Y,
  UNO_PCB_TOP_Y,
  UNO_POS,
  UNO_THICK,
} from './socketRegistry';
import { createUnoModel3D, type UnoModelHandle } from './unoModel3D';
import { createContactShadowTexture } from './workbenchScene';

export type BoardModelHandle = UnoModelHandle;

const _tmpColor = new THREE.Color();

function createNanoPcbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1536;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const px = (x: number) => ((x + NANO_W / 2) / NANO_W) * W;
  const pz = (z: number) => ((z + NANO_D / 2) / NANO_D) * H;
  const sc = W / NANO_W;

  // Classic Arduino Nano deep royal-teal PCB
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0C5878');
  grad.addColorStop(0.5, '#094966');
  grad.addColorStop(1, '#073B53');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle copper traces
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 15; i++) {
    const x = -((15 - 1) * PITCH) / 2 + i * PITCH;
    ctx.beginPath();
    ctx.moveTo(px(x), pz(-0.78));
    ctx.lineTo(px(x), pz(-0.28));
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(px(x), pz(0.78));
    ctx.lineTo(px(x), pz(0.28));
    ctx.stroke();
  }

  // White silkscreen border
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  // Pin labels
  ctx.fillStyle = '#F1F5F9';
  ctx.font = `700 ${Math.round(0.092 * sc)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const startX = -((NANO_TOP_PINS.length - 1) * PITCH) / 2;
  NANO_TOP_PINS.forEach((pin, idx) => {
    const label =
      pin === 'GND_TOP' ? 'GND' : pin === 'RESET' ? 'RST' : /^\d+$/.test(pin) ? `D${pin}` : pin;
    ctx.save();
    ctx.translate(px(startX + idx * PITCH), pz(-0.5));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  NANO_BOT_PINS.forEach((pin, idx) => {
    const label =
      pin.startsWith('GND') ? 'GND' : /^\d+$/.test(pin) ? `D${pin}` : pin;
    ctx.save();
    ctx.translate(px(startX + idx * PITCH), pz(0.5));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  // Center branding
  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.round(0.2 * sc)}px "Outfit", sans-serif`;
  ctx.fillText('ARDUINO NANO', px(-1.45), pz(-0.08));
  ctx.font = `600 ${Math.round(0.085 * sc)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
  ctx.fillText('V3.0 · ATMEGA328P', px(-1.45), pz(0.14));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createNanoModel3D(
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(res: T) => T,
): BoardModelHandle {
  const group = new THREE.Group();
  group.position.copy(UNO_POS);

  // Soft desk contact shadow
  const contactTex = track(createContactShadowTexture());
  const contactPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.8, 3.2)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      }),
    ),
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.008;
  group.add(contactPlane);

  // Clean acrylic breakout base carrier so Nano sits firmly at tabletop height
  const carrierMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.08 }),
  );
  const carrier = new THREE.Mesh(
    track(new THREE.BoxGeometry(NANO_W + 0.34, UNO_PCB_BOTTOM_Y, NANO_D + 0.3)),
    carrierMat,
  );
  carrier.position.y = UNO_PCB_BOTTOM_Y / 2;
  carrier.castShadow = true;
  carrier.receiveShadow = true;
  group.add(carrier);

  // PCB slab
  const pcbTex = track(createNanoPcbTexture(maxAnisotropy));
  const pcbTopMat = track(
    new THREE.MeshPhysicalMaterial({
      map: pcbTex,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
      roughness: 0.38,
      metalness: 0.06,
      envMapIntensity: 0.45,
    }),
  );
  const pcbSideMat = track(
    new THREE.MeshStandardMaterial({ color: 0x094966, roughness: 0.5, metalness: 0.05 }),
  );
  const pcb = new THREE.Mesh(track(new THREE.BoxGeometry(NANO_W, UNO_THICK, NANO_D)), [
    pcbSideMat,
    pcbSideMat,
    pcbTopMat,
    pcbSideMat,
    pcbSideMat,
    pcbSideMat,
  ]);
  pcb.position.y = UNO_PCB_BOTTOM_Y + UNO_THICK / 2;
  pcb.castShadow = true;
  pcb.receiveShadow = true;
  group.add(pcb);

  const metalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.72, roughness: 0.34 }),
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x151921, roughness: 0.85, metalness: 0.05 }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.78, roughness: 0.3 }),
  );

  // Mini-USB port on left edge
  const miniUsb = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.38, 0.78)), metalMat);
  miniUsb.position.set(-NANO_W / 2 + 0.36, UNO_PCB_TOP_Y + 0.19, 0);
  miniUsb.castShadow = true;
  group.add(miniUsb);

  const usbSlot = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.24, 0.56)), darkMat);
  usbSlot.position.set(-NANO_W / 2 - 0.07, UNO_PCB_TOP_Y + 0.19, 0);
  group.add(usbSlot);

  // 45°-rotated TQFP ATmega328P chip
  const mcu = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.11, 0.68)), darkMat);
  mcu.position.set(0.15, UNO_PCB_TOP_Y + 0.055, 0);
  mcu.rotation.y = Math.PI / 4;
  mcu.castShadow = true;
  group.add(mcu);

  // 6-pin gold ICSP header on right nose
  const icspBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.16, 0.68)), darkMat);
  icspBase.position.set(NANO_W / 2 - 0.36, UNO_PCB_TOP_Y + 0.08, 0);
  group.add(icspBase);
  const pinGeo = track(new THREE.BoxGeometry(0.05, 0.34, 0.05));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const p = new THREE.Mesh(pinGeo, goldMat);
      p.position.set(NANO_W / 2 - 0.48 + c * PITCH, UNO_PCB_TOP_Y + 0.24, -PITCH + r * PITCH);
      group.add(p);
    }
  }

  // Dual 15-pin female header strips matching Nano sockets
  const startX = -((NANO_TOP_PINS.length - 1) * PITCH) / 2;
  const headerW = NANO_TOP_PINS.length * PITCH + 0.08;
  const sockGeo = track(new THREE.BoxGeometry(0.11, 0.06, 0.11));
  const sockMat = track(new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.95 }));
  const rimGeo = track(new THREE.BoxGeometry(0.15, 0.02, 0.15));
  const rimInst = new THREE.InstancedMesh(rimGeo, metalMat, 30);
  const cavInst = new THREE.InstancedMesh(sockGeo, sockMat, 30);
  const dummy = new THREE.Object3D();
  let sIdx = 0;

  [-0.78, 0.78].forEach((zPos) => {
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(headerW, 0.65, 0.25)), darkMat);
    strip.position.set(0, UNO_PCB_TOP_Y + 0.325, zPos);
    strip.castShadow = true;
    strip.receiveShadow = true;
    group.add(strip);

    for (let i = 0; i < 15; i++) {
      const sx = startX + i * PITCH;
      dummy.position.set(sx, UNO_PCB_TOP_Y + 0.655, zPos);
      dummy.updateMatrix();
      rimInst.setMatrixAt(sIdx, dummy.matrix);
      dummy.position.set(sx, UNO_PCB_TOP_Y + 0.64, zPos);
      dummy.updateMatrix();
      cavInst.setMatrixAt(sIdx, dummy.matrix);
      sIdx++;
    }
  });
  rimInst.instanceMatrix.needsUpdate = true;
  cavInst.instanceMatrix.needsUpdate = true;
  group.add(rimInst, cavInst);

  // Central tactile Reset button
  const resetGrp = new THREE.Group();
  resetGrp.position.set(1.05, UNO_PCB_TOP_Y, 0);
  group.add(resetGrp);

  const resetHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.14, 0.34)), metalMat);
  resetHousing.position.y = 0.07;
  resetGrp.add(resetHousing);

  const resetBtnMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.35, clearcoat: 0.4 }),
  );
  const resetBtn = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.12, 0.16, 20)),
    resetBtnMat,
  );
  resetBtn.position.y = 0.18;
  resetBtn.castShadow = true;
  resetGrp.add(resetBtn);

  const resetHitMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.66, 0.42, 0.6)),
    track(new THREE.MeshBasicMaterial({ visible: false })),
  );
  resetHitMesh.position.y = 0.18;
  resetHitMesh.userData = {
    interactiveType: 'uno_reset',
    partLabel: 'Arduino Nano Reset',
    labelWorldPos: new THREE.Vector3(UNO_POS.x + 1.05, UNO_PCB_TOP_Y + 0.4, UNO_POS.z),
  };
  resetGrp.add(resetHitMesh);

  // 4 SMD Status LEDs (PWR, L, TX, RX)
  const makeLed = (x: number, z: number, emissiveHex: number) => {
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: emissiveHex,
        emissiveIntensity: 0,
        roughness: 0.25,
        toneMapped: false,
      }),
    );
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.07, 0.09)), mat);
    mesh.position.set(x, UNO_PCB_TOP_Y + 0.035, z);
    group.add(mesh);
    return mat;
  };
  const pwrMat = makeLed(-0.85, -0.32, 0x22c55e);
  const lMat = makeLed(-0.85, -0.1, 0xf59e0b);
  const txMat = makeLed(-0.85, 0.12, 0x38bdf8);
  makeLed(-0.85, 0.34, 0x334155);

  const led13Light = new THREE.PointLight(0xf59e0b, 0, 1.8, 2);
  led13Light.position.set(-0.85, UNO_PCB_TOP_Y + 0.18, -0.1);
  group.add(led13Light);

  let resetDepth = 0;

  return {
    group,
    resetHitMesh,
    triggerResetPress: () => {
      resetDepth = 0.05;
    },
    updateVisualState: ({ ledPower, led13, ledTX, hoverReset, delta }) => {
      resetDepth = THREE.MathUtils.damp(resetDepth, 0, 14, delta);
      resetBtn.position.y = 0.18 - resetDepth;
      resetBtnMat.emissive.setHex(hoverReset ? 0x334155 : 0x000000);

      pwrMat.emissiveIntensity = THREE.MathUtils.damp(
        pwrMat.emissiveIntensity,
        ledPower ? 3.5 : 0,
        16,
        delta,
      );
      _tmpColor.setHex(ledPower ? 0x86efac : 0x334155);
      pwrMat.color.lerp(_tmpColor, Math.min(1, delta * 14));

      lMat.emissiveIntensity = THREE.MathUtils.damp(
        lMat.emissiveIntensity,
        led13 ? 3.5 : 0,
        20,
        delta,
      );
      _tmpColor.setHex(led13 ? 0xfef08a : 0x334155);
      lMat.color.lerp(_tmpColor, Math.min(1, delta * 18));
      led13Light.intensity = THREE.MathUtils.damp(led13Light.intensity, led13 ? 0.75 : 0, 18, delta);

      txMat.emissiveIntensity = THREE.MathUtils.damp(
        txMat.emissiveIntensity,
        ledTX ? 3.5 : 0,
        20,
        delta,
      );
      _tmpColor.setHex(ledTX ? 0x7dd3fc : 0x334155);
      txMat.color.lerp(_tmpColor, Math.min(1, delta * 18));
    },
  };
}

function createEsp32PcbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1792;
  const H = 980;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const px = (x: number) => ((x + ESP32_W / 2) / ESP32_W) * W;
  const pz = (z: number) => ((z + ESP32_D / 2) / ESP32_D) * H;
  const sc = W / ESP32_W;

  // Matte Charcoal-Black ESP32 DevKit PCB
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1D232E');
  grad.addColorStop(0.5, '#151A23');
  grad.addColorStop(1, '#10141C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Golden PCB Meander Wi-Fi / BLE Antenna on right nose
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 0.06 * sc;
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  const ax = 2.02;
  ctx.moveTo(px(ax), pz(0.45));
  ctx.lineTo(px(ax + 0.56), pz(0.45));
  ctx.lineTo(px(ax + 0.56), pz(0.22));
  ctx.lineTo(px(ax + 0.16), pz(0.22));
  ctx.lineTo(px(ax + 0.16), pz(-0.02));
  ctx.lineTo(px(ax + 0.56), pz(-0.02));
  ctx.lineTo(px(ax + 0.56), pz(-0.26));
  ctx.lineTo(px(ax + 0.16), pz(-0.26));
  ctx.lineTo(px(ax + 0.16), pz(-0.48));
  ctx.lineTo(px(ax + 0.56), pz(-0.48));
  ctx.stroke();

  // Crisp white GPIO pin silkscreen
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 ${Math.round(0.088 * sc)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const startX = -((15 - 1) * PITCH) / 2 + 0.18;
  ESP32_SILKSCREEN_TOP.forEach((lbl, idx) => {
    ctx.save();
    ctx.translate(px(startX + idx * PITCH), pz(-0.84));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });

  ESP32_SILKSCREEN_BOT.forEach((lbl, idx) => {
    ctx.save();
    ctx.translate(px(startX + idx * PITCH), pz(0.84));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });

  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.round(0.14 * sc)}px "Outfit", sans-serif`;
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('ESP32', px(-2.45), pz(-0.52));
  ctx.font = `600 ${Math.round(0.08 * sc)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText('DEVKIT V1 · BLE/WiFi', px(-2.45), pz(0.56));
  ctx.fillText('EN', px(-2.15), pz(-0.34));
  ctx.fillText('BOOT', px(-2.22), pz(0.34));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createEsp32RfShieldTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#B9C2CF');
  grad.addColorStop(0.5, '#9BA5B4');
  grad.addColorStop(1, '#818C9C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic brushing
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 512; y += 4) ctx.fillRect(0, y, 512, 1);

  // Laser-etched Espressif-style branding
  ctx.fillStyle = '#2A3342';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 52px "Outfit", sans-serif';
  ctx.fillText('ESP-WROOM-32', 256, 170);
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.fillText('Wi-Fi + BLE 4.2', 256, 250);
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillStyle = '#3B4657';
  ctx.fillText('240MHz DUAL CORE', 256, 320);

  // Wi-Fi arc emblem
  ctx.strokeStyle = '#2A3342';
  ctx.lineWidth = 8;
  [22, 40, 58].forEach((r) => {
    ctx.beginPath();
    ctx.arc(256, 420, r, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createEsp32Model3D(
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(res: T) => T,
): BoardModelHandle {
  const group = new THREE.Group();
  group.position.copy(UNO_POS);

  // Soft contact shadow
  const contactTex = track(createContactShadowTexture());
  const contactPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(6.8, 4.1)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      }),
    ),
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.008;
  group.add(contactPlane);

  // Standoff carrier
  const carrier = new THREE.Mesh(
    track(new THREE.BoxGeometry(ESP32_W + 0.24, UNO_PCB_BOTTOM_Y, ESP32_D + 0.24)),
    track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8, metalness: 0.08 })),
  );
  carrier.position.y = UNO_PCB_BOTTOM_Y / 2;
  carrier.castShadow = true;
  carrier.receiveShadow = true;
  group.add(carrier);

  // ESP32 Matte-Black PCB
  const pcbTex = track(createEsp32PcbTexture(maxAnisotropy));
  const pcbTopMat = track(
    new THREE.MeshPhysicalMaterial({
      map: pcbTex,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.45,
    }),
  );
  const pcbEdgeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x151a23, roughness: 0.5, metalness: 0.06 }),
  );
  const pcb = new THREE.Mesh(track(new THREE.BoxGeometry(ESP32_W, UNO_THICK, ESP32_D)), [
    pcbEdgeMat,
    pcbEdgeMat,
    pcbTopMat,
    pcbEdgeMat,
    pcbEdgeMat,
    pcbEdgeMat,
  ]);
  pcb.position.y = UNO_PCB_BOTTOM_Y + UNO_THICK / 2;
  pcb.castShadow = true;
  pcb.receiveShadow = true;
  group.add(pcb);

  const metalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.72, roughness: 0.34 }),
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.85, metalness: 0.04 }),
  );

  // Brushed Aluminum ESP-WROOM-32 RF Shield Can
  const shieldTex = track(createEsp32RfShieldTexture(maxAnisotropy));
  const shieldTopMat = track(
    new THREE.MeshStandardMaterial({ map: shieldTex, metalness: 0.65, roughness: 0.36 }),
  );
  const shieldMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.28, 1.48)), [
    metalMat,
    metalMat,
    shieldTopMat,
    metalMat,
    metalMat,
    metalMat,
  ]);
  shieldMesh.position.set(1.02, UNO_PCB_TOP_Y + 0.14, 0);
  shieldMesh.castShadow = true;
  shieldMesh.receiveShadow = true;
  group.add(shieldMesh);

  // Micro-USB Port on left edge
  const microUsb = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.28, 0.76)), metalMat);
  microUsb.position.set(-ESP32_W / 2 + 0.28, UNO_PCB_TOP_Y + 0.14, 0);
  microUsb.castShadow = true;
  group.add(microUsb);

  // CP2102 USB-to-UART Bridge Chip & AMS1117 3.3V Voltage Regulator
  const cp2102 = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.09, 0.46)), darkMat);
  cp2102.position.set(-1.32, UNO_PCB_TOP_Y + 0.045, 0);
  cp2102.castShadow = true;
  group.add(cp2102);

  const reg = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.12, 0.32)), darkMat);
  reg.position.set(-0.55, UNO_PCB_TOP_Y + 0.06, 0.36);
  group.add(reg);

  // Dual 15-pin female header rails
  const startX = -((15 - 1) * PITCH) / 2 + 0.18;
  const headerW = 15 * PITCH + 0.08;
  const sockGeo = track(new THREE.BoxGeometry(0.11, 0.06, 0.11));
  const sockMat = track(new THREE.MeshStandardMaterial({ color: 0x090c11, roughness: 0.95 }));
  const rimGeo = track(new THREE.BoxGeometry(0.15, 0.02, 0.15));
  const rimInst = new THREE.InstancedMesh(rimGeo, metalMat, 30);
  const cavInst = new THREE.InstancedMesh(sockGeo, sockMat, 30);
  const dummy = new THREE.Object3D();
  let sIdx = 0;

  [-1.16, 1.16].forEach((zPos) => {
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(headerW, 0.65, 0.26)), darkMat);
    strip.position.set(0.18, UNO_PCB_TOP_Y + 0.325, zPos);
    strip.castShadow = true;
    strip.receiveShadow = true;
    group.add(strip);

    for (let i = 0; i < 15; i++) {
      const sx = startX + i * PITCH;
      dummy.position.set(sx, UNO_PCB_TOP_Y + 0.655, zPos);
      dummy.updateMatrix();
      rimInst.setMatrixAt(sIdx, dummy.matrix);
      dummy.position.set(sx, UNO_PCB_TOP_Y + 0.64, zPos);
      dummy.updateMatrix();
      cavInst.setMatrixAt(sIdx, dummy.matrix);
      sIdx++;
    }
  });
  rimInst.instanceMatrix.needsUpdate = true;
  cavInst.instanceMatrix.needsUpdate = true;
  group.add(rimInst, cavInst);

  // Dual Tactile Micro-Buttons: EN (Reset) + BOOT
  const bootBtn = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.14, 0.24)), metalMat);
  bootBtn.position.set(-2.02, UNO_PCB_TOP_Y + 0.07, 0.56);
  group.add(bootBtn);
  const bootCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 16)), darkMat);
  bootCap.position.set(-2.02, UNO_PCB_TOP_Y + 0.16, 0.56);
  group.add(bootCap);

  const enGrp = new THREE.Group();
  enGrp.position.set(-2.02, UNO_PCB_TOP_Y, -0.56);
  group.add(enGrp);

  const enBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.14, 0.26)), metalMat);
  enBase.position.y = 0.07;
  enGrp.add(enBase);

  const resetBtnMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.35, clearcoat: 0.45 }),
  );
  const resetBtn = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.09, 0.1, 0.14, 16)),
    resetBtnMat,
  );
  resetBtn.position.y = 0.16;
  enGrp.add(resetBtn);

  const resetHitMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.65, 0.42, 0.58)),
    track(new THREE.MeshBasicMaterial({ visible: false })),
  );
  resetHitMesh.position.y = 0.16;
  resetHitMesh.userData = {
    interactiveType: 'uno_reset',
    partLabel: 'ESP32 EN (Reset)',
    labelWorldPos: new THREE.Vector3(UNO_POS.x - 2.02, UNO_PCB_TOP_Y + 0.42, UNO_POS.z - 0.56),
  };
  enGrp.add(resetHitMesh);

  // ESP32 Status LEDs (Red Power LED + Signature Blue GPIO2 / BLE LED)
  const makeLed = (x: number, z: number, hex: number) => {
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: hex,
        emissiveIntensity: 0,
        roughness: 0.25,
        toneMapped: false,
      }),
    );
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.07, 0.1)), mat);
    mesh.position.set(x, UNO_PCB_TOP_Y + 0.035, z);
    group.add(mesh);
    return mat;
  };
  const pwrMat = makeLed(-1.32, 0.46, 0xef4444);
  const blueLedMat = makeLed(-1.32, -0.46, 0x38bdf8);

  const blueLight = new THREE.PointLight(0x38bdf8, 0, 2.0, 2);
  blueLight.position.set(-1.32, UNO_PCB_TOP_Y + 0.2, -0.46);
  group.add(blueLight);

  let resetDepth = 0;

  return {
    group,
    resetHitMesh,
    triggerResetPress: () => {
      resetDepth = 0.05;
    },
    updateVisualState: ({ ledPower, led13, ledTX, hoverReset, delta }) => {
      resetDepth = THREE.MathUtils.damp(resetDepth, 0, 14, delta);
      resetBtn.position.y = 0.16 - resetDepth;
      resetBtnMat.emissive.setHex(hoverReset ? 0x0284c7 : 0x000000);

      pwrMat.emissiveIntensity = THREE.MathUtils.damp(
        pwrMat.emissiveIntensity,
        ledPower ? 3.4 : 0,
        16,
        delta,
      );
      _tmpColor.setHex(ledPower ? 0xfca5a5 : 0x334155);
      pwrMat.color.lerp(_tmpColor, Math.min(1, delta * 14));

      const blueActive = led13 || ledTX;
      blueLedMat.emissiveIntensity = THREE.MathUtils.damp(
        blueLedMat.emissiveIntensity,
        blueActive ? 3.8 : 0,
        20,
        delta,
      );
      _tmpColor.setHex(blueActive ? 0x7dd3fc : 0x334155);
      blueLedMat.color.lerp(_tmpColor, Math.min(1, delta * 18));
      blueLight.intensity = THREE.MathUtils.damp(
        blueLight.intensity,
        blueActive ? 0.85 : 0,
        18,
        delta,
      );
    },
  };
}

export function createBoardModel3D(
  boardId: BoardId,
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(res: T) => T,
): BoardModelHandle {
  if (boardId === 'nano') {
    return createNanoModel3D(maxAnisotropy, track);
  }
  if (boardId === 'esp32-ble') {
    return createEsp32Model3D(maxAnisotropy, track);
  }
  return createUnoModel3D(maxAnisotropy, track);
}
