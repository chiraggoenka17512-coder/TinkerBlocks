import * as THREE from 'three';
import {
  buildFilletedManhattanCurve,
  DUPONT_BOOT_HEIGHT,
  routeManhattanWaypoints,
  WIRE_RADIUS,
  type WireNetSpec,
} from './manhattanRouter';
import { getSocketCoord } from './socketRegistry';

export interface WireMeshHandle {
  spec: WireNetSpec;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  curve: THREE.CurvePath<THREE.Vector3>;
  totalLength: number;
  setXRayMode: (enabled: boolean) => void;
  updateVisualState: (params: {
    hovered: boolean;
    disconnected: boolean;
    energized: boolean;
    delta: number;
  }) => void;
  dispose: () => void;
}

const _upAxis = new THREE.Vector3(0, 1, 0);

/**
 * Gently tones down overly neon hex colors into realistic matte-PVC jumper wire colors
 * (preserves clear red, blue, green, amber, and purple without washing out to grey).
 */
function realisticWireColor(hex: string): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const tunedS = hsl.s > 0.58 ? 0.52 + (hsl.s - 0.58) * 0.2 : hsl.s;
  const tunedL = hsl.l > 0.5 ? 0.47 + (hsl.l - 0.5) * 0.35 : hsl.l;
  c.setHSL(hsl.h, tunedS, tunedL);
  return c;
}

/**
 * Generates crisp, strictly twist-free chamfered polyline points from orthogonal waypoints.
 * Replaces Frenet-twisted TubeGeometry with straight cylinder runs + rounded mitered elbows.
 */
function buildTwistFreeWirePoints(waypoints: THREE.Vector3[], cornerRadius = 0.065): THREE.Vector3[] {
  if (waypoints.length <= 2) return waypoints.map((p) => p.clone());

  const out: THREE.Vector3[] = [waypoints[0].clone()];
  for (let i = 1; i < waypoints.length - 1; i++) {
    const prev = out[out.length - 1];
    const curr = waypoints[i];
    const next = waypoints[i + 1];

    const vIn = new THREE.Vector3().subVectors(curr, prev);
    const vOut = new THREE.Vector3().subVectors(next, curr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 0.004 || lenOut < 0.004) continue;

    const dirIn = vIn.clone().normalize();
    const dirOut = vOut.clone().normalize();
    if (dirIn.dot(dirOut) > 0.996) continue;

    const r = Math.min(cornerRadius, lenIn * 0.36, lenOut * 0.36);
    const pStart = curr.clone().addScaledVector(dirIn, -r);
    const pEnd = curr.clone().addScaledVector(dirOut, r);

    // 3-step smooth quadratic arc around the corner (zero twist, clean specular flow)
    const steps = 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const pt = new THREE.Vector3(
        omt * omt * pStart.x + 2 * omt * t * curr.x + t * t * pEnd.x,
        omt * omt * pStart.y + 2 * omt * t * curr.y + t * t * pEnd.y,
        omt * omt * pStart.z + 2 * omt * t * curr.z + t * t * pEnd.z,
      );
      if (pt.distanceToSquared(out[out.length - 1]) > 0.00001) {
        out.push(pt);
      }
    }
  }

  const last = waypoints[waypoints.length - 1];
  if (last.distanceToSquared(out[out.length - 1]) > 0.00001) {
    out.push(last.clone());
  }
  return out;
}

export function buildManhattanWireMesh(
  spec: WireNetSpec,
  interactiveType: 'wire' | 'student_wire' = 'wire',
): WireMeshHandle {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const waypoints = routeManhattanWaypoints(spec);
  const smoothPts = buildTwistFreeWirePoints(waypoints, 0.068);
  const hitCurve = buildFilletedManhattanCurve(waypoints, 0.065);
  const totalLen = Math.max(0.5, hitCurve.getLength());

  const startCoord = getSocketCoord(spec.fromSocketId);
  const endCoord = getSocketCoord(spec.toSocketId);

  // Pivot around source socket so clicking lifts the wire cleanly
  const group = new THREE.Group();
  group.position.copy(startCoord.pos);

  const wireInner = new THREE.Group();
  wireInner.position.set(-startCoord.pos.x, -startCoord.pos.y, -startCoord.pos.z);
  group.add(wireInner);

  const baseColor = realisticWireColor(spec.color);
  const hoverColor = baseColor.clone().lerp(new THREE.Color('#E2E8F0'), 0.22);
  const openColor = baseColor.clone().lerp(new THREE.Color('#C24844'), 0.35);

  // Authentic matte 22 AWG PVC insulated jumper jacket (non-glossy)
  const insulationMat = track(
    new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.12,
    }),
  );

  // Shared unit cylinder & elbow sphere instanced across every wire segment (zero Frenet twist!)
  const unitCylGeo = track(new THREE.CylinderGeometry(WIRE_RADIUS, WIRE_RADIUS, 1, 14, 1, false));
  const jointGeo = track(new THREE.SphereGeometry(WIRE_RADIUS * 1.005, 12, 10));

  const segCount = Math.max(0, smoothPts.length - 1);
  if (segCount > 0) {
    const segInst = new THREE.InstancedMesh(unitCylGeo, insulationMat, segCount);
    segInst.castShadow = true;
    segInst.receiveShadow = true;

    const jointInst = new THREE.InstancedMesh(
      jointGeo,
      insulationMat,
      Math.max(1, smoothPts.length),
    );
    jointInst.castShadow = true;
    jointInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    for (let i = 0; i < segCount; i++) {
      const a = smoothPts[i];
      const b = smoothPts[i + 1];
      dir.subVectors(b, a);
      const len = dir.length();
      if (len < 0.0005) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        segInst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      mid.addVectors(a, b).multiplyScalar(0.5);
      dir.divideScalar(len);
      quat.setFromUnitVectors(_upAxis, dir);

      dummy.position.copy(mid);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      segInst.setMatrixAt(i, dummy.matrix);
    }

    for (let i = 0; i < smoothPts.length; i++) {
      dummy.position.copy(smoothPts[i]);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      jointInst.setMatrixAt(i, dummy.matrix);
    }

    segInst.instanceMatrix.needsUpdate = true;
    jointInst.instanceMatrix.needsUpdate = true;
    segInst.computeBoundingSphere();
    jointInst.computeBoundingSphere();
    wireInner.add(segInst, jointInst);
  }

  // Authentic Vertical Matte-Black DuPont Male Connector Boots + Straight Rigid Steel Pins
  const dupontHousingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.58,
      metalness: 0.06,
      envMapIntensity: 0.35,
    }),
  );
  const dupontRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x222732,
      roughness: 0.5,
      metalness: 0.08,
    }),
  );
  const steelPinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4dbe4,
      metalness: 0.9,
      roughness: 0.22,
      envMapIntensity: 0.65,
    }),
  );
  const crimpGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9a23b,
      metalness: 0.8,
      roughness: 0.3,
    }),
  );

  const pinGeo = track(new THREE.CylinderGeometry(0.025, 0.022, 0.16, 12));
  const housingGeo = track(new THREE.BoxGeometry(0.145, 0.31, 0.145));
  const gripCollarGeo = track(new THREE.BoxGeometry(0.158, 0.055, 0.158));
  const neckGeo = track(new THREE.CylinderGeometry(WIRE_RADIUS * 1.15, 0.068, 0.08, 12));
  const crimpWinGeo = track(new THREE.BoxGeometry(0.055, 0.09, 0.152));

  const addDuPontBoot = (pos: THREE.Vector3) => {
    const boot = new THREE.Group();
    boot.position.set(pos.x, pos.y, pos.z);

    // 1. Straight exposed rigid steel pin plunging vertically 90° into the socket hole
    const pin = new THREE.Mesh(pinGeo, steelPinMat);
    pin.position.y = 0.03;
    pin.castShadow = true;
    boot.add(pin);

    // 2. Matte-black chamfered square DuPont PVC housing
    const body = new THREE.Mesh(housingGeo, dupontHousingMat);
    body.position.y = 0.225;
    body.castShadow = true;
    body.receiveShadow = true;
    boot.add(body);

    // 3. Subtle metallic crimp lock tab visible in side window
    const crimp = new THREE.Mesh(crimpWinGeo, crimpGoldMat);
    crimp.position.y = 0.22;
    boot.add(crimp);

    // 4. Flared top finger-grip collar
    const collar = new THREE.Mesh(gripCollarGeo, dupontRimMat);
    collar.position.y = 0.375;
    collar.castShadow = true;
    boot.add(collar);

    // 5. Tapered strain-relief neck gripping the vertical insulated wire cleanly at DUPONT_BOOT_HEIGHT
    const neck = new THREE.Mesh(neckGeo, dupontHousingMat);
    neck.position.y = DUPONT_BOOT_HEIGHT - 0.02;
    boot.add(neck);

    wireInner.add(boot);
  };

  addDuPontBoot(startCoord.pos);
  addDuPontBoot(endCoord.pos);

  // Invisible raycast proxy tube for effortless clicking & probing
  const hitSegs = Math.max(12, Math.min(72, Math.round(totalLen * 8)));
  const hitGeo = track(new THREE.TubeGeometry(hitCurve, hitSegs, 0.125, 6, false));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.userData = {
    interactiveType,
    wireId: spec.id,
  };
  wireInner.add(hitMesh);

  let liftProgress = 0;
  let xrayActive = false;

  return {
    spec,
    group,
    hitMesh,
    curve: hitCurve,
    totalLength: totalLen,
    setXRayMode: (enabled: boolean) => {
      if (xrayActive === enabled) return;
      xrayActive = enabled;
      insulationMat.transparent = enabled;
      insulationMat.opacity = enabled ? 0.24 : 1.0;
      insulationMat.depthWrite = !enabled;
      insulationMat.needsUpdate = true;
    },
    updateVisualState: ({ hovered, disconnected, delta }) => {
      const targetLift = disconnected ? 1 : 0;
      liftProgress = THREE.MathUtils.damp(liftProgress, targetLift, 14, delta);

      group.position.y = startCoord.pos.y + liftProgress * 0.36;
      group.rotation.z = liftProgress * 0.055;

      insulationMat.emissiveIntensity = 0;
      if (hovered) {
        insulationMat.color.lerp(hoverColor, Math.min(1, delta * 18));
      } else if (disconnected) {
        insulationMat.color.lerp(openColor, Math.min(1, delta * 14));
      } else {
        insulationMat.color.lerp(baseColor, Math.min(1, delta * 14));
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Builds a crisp, twist-free chamfered orthogonal jumper wire directly in chassis-local coordinates
 * routed along the left/right perimeter cable channels so wires ride rigidly with zero lag in Drive Mode
 * and never clip through the controller board, L298N heatsink, or front ultrasonic bracket.
 */
export function buildChassisLocalWireMesh(params: {
  fromLocal: THREE.Vector3;
  toLocal: THREE.Vector3;
  color: string;
  archHeight?: number;
  laneIndex?: number;
  xrayMode?: boolean;
}): {
  group: THREE.Group;
  curve: THREE.CurvePath<THREE.Vector3>;
  setXRayMode: (enabled: boolean) => void;
  dispose: () => void;
} {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const p0 = params.fromLocal.clone();
  const p3 = params.toLocal.clone();
  const lane = params.laneIndex ?? 0;
  const bootExitH = 0.22;

  const startExit = new THREE.Vector3(p0.x, p0.y + bootExitH, p0.z);
  const endExit = new THREE.Vector3(p3.x, p3.y + bootExitH, p3.z);

  const zMin = Math.min(p0.z, p3.z);
  const zMax = Math.max(p0.z, p3.z);
  const crossesL298NCore = (x1: number, x2: number, zVal: number) =>
    zVal > -2.02 && zVal < -1.16 && Math.min(x1, x2) < 0.56 && Math.max(x1, x2) > -0.56;
  const crossesBoardCore = (x1: number, x2: number, zVal: number) =>
    zVal > -0.68 && zVal < 2.12 && Math.min(x1, x2) < 0.88 && Math.max(x1, x2) > -0.88;

  const sideSign = p0.x + p3.x >= 0 ? 1 : -1;
  const channelX = sideSign * (1.26 + (lane % 4) * 0.055);
  const tierOffset = (lane % 5) * 0.044;

  // Base cruise altitude clears both pins and deck trim cleanly
  let cruiseY = Math.max(startExit.y, endExit.y, 1.32) + 0.08 + tierOffset;

  const distXZ = Math.hypot(p3.x - p0.x, p3.z - p0.z);
  const sameSideShort =
    distXZ < 1.15 &&
    !crossesL298NCore(p0.x, p3.x, (p0.z + p3.z) * 0.5) &&
    !crossesBoardCore(p0.x, p3.x, (p0.z + p3.z) * 0.5);

  const waypoints: THREE.Vector3[] = [p0.clone(), startExit];

  if (sameSideShort) {
    waypoints.push(
      new THREE.Vector3(p0.x, cruiseY, p0.z),
      new THREE.Vector3(p3.x, cruiseY, p0.z),
      new THREE.Vector3(p3.x, cruiseY, p3.z),
    );
  } else {
    // Check if stepping horizontally at p0.z or p3.z crosses the tall L298N heatsink or board body
    if (crossesL298NCore(p0.x, channelX, p0.z) || crossesL298NCore(channelX, p3.x, p3.z)) {
      cruiseY = Math.max(cruiseY, 1.84 + (lane % 3) * 0.048);
    }
    if (crossesBoardCore(p0.x, channelX, p0.z) || crossesBoardCore(channelX, p3.x, p3.z)) {
      cruiseY = Math.max(cruiseY, 1.46 + (lane % 4) * 0.044);
    }
    // If both endpoints lie outside the chassis core along the same flank, keep profile low and sleek
    if (Math.abs(p0.x) > 0.85 && Math.abs(p3.x) > 0.85 && Math.sign(p0.x) === Math.sign(p3.x)) {
      cruiseY = Math.max(startExit.y, endExit.y, 1.24) + 0.06 + tierOffset;
    }
    // Slight Z stagger on the entry/exit spurs so adjacent wires never collide
    const zRunStart = p0.z;
    const zRunEnd = p3.z;
    if (zMax - zMin < 0.06) {
      waypoints.push(
        new THREE.Vector3(p0.x, cruiseY, p0.z),
        new THREE.Vector3(p3.x, cruiseY, p3.z),
      );
    } else {
      waypoints.push(
        new THREE.Vector3(p0.x, cruiseY, zRunStart),
        new THREE.Vector3(channelX, cruiseY, zRunStart),
        new THREE.Vector3(channelX, cruiseY, zRunEnd),
        new THREE.Vector3(p3.x, cruiseY, zRunEnd),
      );
    }
  }
  waypoints.push(endExit, p3.clone());

  const smoothPts = buildTwistFreeWirePoints(waypoints, 0.055);
  const curve = buildFilletedManhattanCurve(waypoints, 0.05);

  const mat = track(
    new THREE.MeshStandardMaterial({
      color: realisticWireColor(params.color),
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.12,
      transparent: Boolean(params.xrayMode),
      opacity: params.xrayMode ? 0.24 : 1.0,
      depthWrite: !params.xrayMode,
    }),
  );

  const group = new THREE.Group();
  const radius = WIRE_RADIUS * 0.88;
  const unitCylGeo = track(new THREE.CylinderGeometry(radius, radius, 1, 12, 1, false));
  const jointGeo = track(new THREE.SphereGeometry(radius * 1.01, 10, 8));

  const segCount = Math.max(0, smoothPts.length - 1);
  if (segCount > 0) {
    const segInst = new THREE.InstancedMesh(unitCylGeo, mat, segCount);
    segInst.castShadow = true;
    const jointInst = new THREE.InstancedMesh(jointGeo, mat, smoothPts.length);
    jointInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    for (let i = 0; i < segCount; i++) {
      const a = smoothPts[i];
      const b = smoothPts[i + 1];
      dir.subVectors(b, a);
      const len = dir.length();
      if (len < 0.0005) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        segInst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      mid.addVectors(a, b).multiplyScalar(0.5);
      dir.divideScalar(len);
      quat.setFromUnitVectors(_upAxis, dir);
      dummy.position.copy(mid);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      segInst.setMatrixAt(i, dummy.matrix);
    }

    for (let i = 0; i < smoothPts.length; i++) {
      dummy.position.copy(smoothPts[i]);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      jointInst.setMatrixAt(i, dummy.matrix);
    }

    segInst.instanceMatrix.needsUpdate = true;
    jointInst.instanceMatrix.needsUpdate = true;
    segInst.computeBoundingSphere();
    jointInst.computeBoundingSphere();
    group.add(segInst, jointInst);
  }

  // Compact vertical DuPont connector boots at both chassis-local ends
  const bootGeo = track(new THREE.BoxGeometry(0.105, 0.19, 0.105));
  const bootMat = track(
    new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.6, metalness: 0.05 }),
  );
  [p0, p3].forEach((pt) => {
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(pt.x, pt.y + 0.09, pt.z);
    group.add(boot);
  });

  return {
    group,
    curve,
    setXRayMode: (enabled: boolean) => {
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.24 : 1.0;
      mat.depthWrite = !enabled;
      mat.needsUpdate = true;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
