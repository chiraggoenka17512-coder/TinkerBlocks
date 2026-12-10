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

  const baseColor = new THREE.Color(spec.color);
  const hoverColor = baseColor.clone().lerp(new THREE.Color('#FFFFFF'), 0.25);
  const openColor = baseColor.clone().lerp(new THREE.Color('#EF4444'), 0.35);

  // Glossy PVC 22 AWG insulated jacket with calibrated clearcoat
  const insulationMat = track(
    new THREE.MeshPhysicalMaterial({
      color: baseColor.clone(),
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.42,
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
 * Builds a smooth Catmull-Rom jumper wire directly in chassis-local coordinates so that
 * when switching to Robotics Drive / Arena Mode, all wires parent rigidly to the robot chassis
 * with zero lag or world-space desynchronization.
 */
export function buildChassisLocalWireMesh(params: {
  fromLocal: THREE.Vector3;
  toLocal: THREE.Vector3;
  color: string;
  archHeight?: number;
  xrayMode?: boolean;
}): { group: THREE.Group; curve: THREE.CatmullRomCurve3; setXRayMode: (enabled: boolean) => void; dispose: () => void } {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const arch = params.archHeight ?? 0.52;
  const p0 = params.fromLocal.clone();
  const p3 = params.toLocal.clone();
  const liftY = Math.max(p0.y, p3.y) + arch;
  const p1 = p0.clone().lerp(p3, 0.22);
  p1.y = liftY;
  const p2 = p0.clone().lerp(p3, 0.78);
  p2.y = liftY;

  const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
  const geo = track(new THREE.TubeGeometry(curve, 24, WIRE_RADIUS * 0.92, 10, false));
  const mat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(params.color),
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.5,
      transparent: Boolean(params.xrayMode),
      opacity: params.xrayMode ? 0.24 : 1.0,
      depthWrite: !params.xrayMode,
    }),
  );

  const group = new THREE.Group();
  const wireMesh = new THREE.Mesh(geo, mat);
  wireMesh.castShadow = true;
  group.add(wireMesh);

  // Compact DuPont connector collars at both chassis-local ends
  const bootGeo = track(new THREE.BoxGeometry(0.13, 0.22, 0.13));
  const bootMat = track(new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.6 }));
  [p0, p3].forEach((pt) => {
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(pt.x, pt.y + 0.08, pt.z);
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
