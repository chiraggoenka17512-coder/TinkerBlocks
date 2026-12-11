import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHASSIS_AXLE_Z,
  CHASSIS_DECK_Y,
  CHASSIS_HALF_TRACK,
  CHASSIS_WHEEL_HALF_WIDTH,
  CHASSIS_WHEEL_RADIUS,
  createRobotChassisAssembly3D,
  type RobotChassisAssemblyHandle,
} from './roboticsChassis3D';

export interface ArenaObstacleProp {
  id: string;
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  halfExtents: { x: number; y: number; z: number };
  isVirtualHand?: boolean;
}

export interface RoboticsArenaStepOutput {
  sonarDistanceCm: number;
  sonarEchoUs: number;
  obstacleDetected: boolean;
  roverSpeedCmS: number;
}

export interface RoboticsArenaHandle {
  group: THREE.Group;
  chassis: RobotChassisAssemblyHandle;
  draggablePropMeshes: THREE.Mesh[];
  ready: boolean;
  setDriveMode: (driving: boolean) => void;
  setSonarConeVisible: (visible: boolean) => void;
  moveDraggableProp: (propId: string, worldX: number, worldZ: number) => void;
  resetRoverAndObstacles: () => void;
  step: (params: {
    delta: number;
    driveMode: boolean;
    leftMotorRpm: number;
    rightMotorRpm: number;
    hasUltrasonic: boolean;
  }) => RoboticsArenaStepOutput;
  dispose: () => void;
}

let rapierInitPromise: Promise<void> | null = null;
function ensureRapierInitialized(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

function createArenaFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Calm matte cool-slate robotics test arena mat
  ctx.fillStyle = '#3a4957';
  ctx.fillRect(0, 0, size, size);

  // Fine anti-slip rubber micro-grain
  for (let i = 0; i < 9000; i++) {
    const x = (i * 197) % size;
    const y = (i * 353) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 10cm minor calibration grid
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.09)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // 50cm major calibration grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i <= size; i += 256) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Precision crosshairs at major intersections
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
  ctx.lineWidth = 2;
  for (let x = 256; x < size; x += 256) {
    for (let y = 256; y < size; y += 256) {
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x + 10, y);
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x, y + 10);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full Rapier.js (`@dimforge/rapier3d-compat`) + Three.js 3D Robotics Arena.
 * - Differential drive chassis with Rapier revolute wheel joints driven by L298N RPM.
 * - Dark non-glare robotics track floor, perimeter bumper walls, movable obstacle blocks, and draggable "Virtual Hand / Box" prop.
 * - 7-ray full-width HC-SR04 ultrasonic sweep + instant zero-latency analytical ray-AABB checks against moved blocks!
 */
export async function createRoboticsArena3D(
  maxAnisotropy: number,
): Promise<RoboticsArenaHandle> {
  await ensureRapierInitialized();

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const group = new THREE.Group();
  const chassis = createRobotChassisAssembly3D();
  group.add(chassis.root, chassis.leftWheelGroup, chassis.rightWheelGroup);

  // Rapier Physics World (cm-ish scale with tuned gravity so robot drives crisply)
  const world = new RAPIER.World({ x: 0, y: -16.0, z: 0 });
  const ARENA_HALF = 13.5;

  // 1. Arena Floor Mesh + Static Collider
  const floorTex = track(createArenaFloorTexture(maxAnisotropy));
  const floorMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(ARENA_HALF * 2, ARENA_HALF * 2)),
    track(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.96,
        metalness: 0.01,
        envMapIntensity: 0.1,
      }),
    ),
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Painted Start-Box outline around rover spawn (x=0, z=2.5)
  const startBoxGeo = track(new THREE.RingGeometry(2.65, 2.8, 4));
  startBoxGeo.rotateX(-Math.PI / 2);
  startBoxGeo.rotateY(Math.PI / 4);
  const startBox = new THREE.Mesh(
    startBoxGeo,
    track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      }),
    ),
  );
  startBox.position.set(0, 0.015, 2.5);
  group.add(startBox);

  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(ARENA_HALF, 0.5, ARENA_HALF).setFriction(2.0),
    floorBody,
  );

  // 2. Arena Perimeter Bumper Walls (visual + Rapier static colliders — zero coplanar faces!)
  const wallMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.62, metalness: 0.12 }),
  );
  const wallStripMat = track(
    new THREE.MeshStandardMaterial({ color: 0x4b7d9a, roughness: 0.48, metalness: 0.14 }),
  );
  const wallSpecs: Array<{ x: number; z: number; hx: number; hz: number }> = [
    { x: 0, z: -ARENA_HALF, hx: ARENA_HALF, hz: 0.35 },
    { x: 0, z: ARENA_HALF, hx: ARENA_HALF, hz: 0.35 },
    { x: -ARENA_HALF, z: 0, hx: 0.35, hz: ARENA_HALF },
    { x: ARENA_HALF, z: 0, hx: 0.35, hz: ARENA_HALF },
  ];
  for (const ws of wallSpecs) {
    // Non-overlapping base wall (y = 0..1.34) + separate top rail cap (y = 1.34..1.50)
    const wMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(ws.hx * 2, 1.34, ws.hz * 2)),
      wallMat,
    );
    wMesh.position.set(ws.x, 0.67, ws.z);
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    group.add(wMesh);

    const stripe = new THREE.Mesh(
      track(new THREE.BoxGeometry(ws.hx * 2 + 0.04, 0.16, ws.hz * 2 + 0.04)),
      wallStripMat,
    );
    stripe.position.set(ws.x, 1.42, ws.z);
    stripe.castShadow = true;
    stripe.receiveShadow = true;
    group.add(stripe);

    const wb = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(ws.x, 1.5, ws.z),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(ws.hx, 1.5, ws.hz), wb);
  }

  // 3. Dynamic Chassis + Left/Right Wheel Rigid Bodies + Rapier Revolute Joints
  const CHASSIS_START_POS = { x: 0, y: 0.92, z: 2.5 };

  const chassisBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(CHASSIS_START_POS.x, CHASSIS_START_POS.y, CHASSIS_START_POS.z)
      .enabledTranslations(true, false, true)
      .enabledRotations(false, true, false)
      .setLinearDamping(0.48)
      .setAngularDamping(0.36),
  );
  // Chassis deck collider covering full front-bumper to rear-battery footprint + flush caster ball
  const chassisCollider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(1.36, 0.28, 2.95)
      .setTranslation(0, 0.14, 0.28)
      .setDensity(2.2)
      .setFriction(0.22)
      .setRestitution(0.0),
    chassisBody,
  );
  const casterCollider = world.createCollider(
    RAPIER.ColliderDesc.ball(0.28)
      .setTranslation(0, -0.64, -1.85)
      .setFriction(0.02)
      .setRestitution(0.0),
    chassisBody,
  );

  // Left & Right motorized wheel rigid bodies
  const leftWheelBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(
        CHASSIS_START_POS.x - CHASSIS_HALF_TRACK,
        CHASSIS_WHEEL_RADIUS,
        CHASSIS_START_POS.z + CHASSIS_AXLE_Z,
      )
      .setAngularDamping(0.05),
  );
  const leftWheelCollider = world.createCollider(
    RAPIER.ColliderDesc.cylinder(CHASSIS_WHEEL_HALF_WIDTH, CHASSIS_WHEEL_RADIUS)
      .setRotation({ x: 0, y: 0, z: Math.sin(Math.PI / 4), w: Math.cos(Math.PI / 4) })
      .setFriction(3.2)
      .setDensity(1.5),
    leftWheelBody,
  );

  const rightWheelBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(
        CHASSIS_START_POS.x + CHASSIS_HALF_TRACK,
        CHASSIS_WHEEL_RADIUS,
        CHASSIS_START_POS.z + CHASSIS_AXLE_Z,
      )
      .setAngularDamping(0.05),
  );
  const rightWheelCollider = world.createCollider(
    RAPIER.ColliderDesc.cylinder(CHASSIS_WHEEL_HALF_WIDTH, CHASSIS_WHEEL_RADIUS)
      .setRotation({ x: 0, y: 0, z: Math.sin(Math.PI / 4), w: Math.cos(Math.PI / 4) })
      .setFriction(3.2)
      .setDensity(1.5),
    rightWheelBody,
  );

  // Attach wheels to chassis using Rapier Revolute (hinge) joints around local X axis!
  const leftJointData = RAPIER.JointData.revolute(
    { x: -CHASSIS_HALF_TRACK, y: -0.04, z: CHASSIS_AXLE_Z },
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 0, z: 0 },
  );
  const rightJointData = RAPIER.JointData.revolute(
    { x: CHASSIS_HALF_TRACK, y: -0.04, z: CHASSIS_AXLE_Z },
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 0, z: 0 },
  );
  const leftJoint = world.createImpulseJoint(
    leftJointData,
    chassisBody,
    leftWheelBody,
    true,
  ) as RAPIER.RevoluteImpulseJoint;
  const rightJoint = world.createImpulseJoint(
    rightJointData,
    chassisBody,
    rightWheelBody,
    true,
  ) as RAPIER.RevoluteImpulseJoint;

  const robotColliderHandles = new Set<number>([
    chassisCollider.handle,
    casterCollider.handle,
    leftWheelCollider.handle,
    rightWheelCollider.handle,
  ]);

  // 4. Movable Arena Obstacles & Draggable "Virtual Hand / Box" Prop (calm matte hues, ZERO Z-fighting!)
  const initialPropSpecs = [
    {
      id: 'virtual-hand-box',
      label: 'Virtual Hand / Box (Drag Me!)',
      x: 0,
      z: -4.2,
      hx: 1.05,
      hy: 1.1,
      hz: 0.65,
      color: 0xc97b4b,
      isVirtualHand: true,
    },
    {
      id: 'obstacle-wall-left',
      label: 'Arena Obstacle Block A',
      x: -5.4,
      z: -3.2,
      hx: 1.4,
      hy: 0.95,
      hz: 0.95,
      color: 0x4682a4,
    },
    {
      id: 'obstacle-wall-right',
      label: 'Arena Obstacle Block B',
      x: 5.2,
      z: -2.0,
      hx: 1.1,
      hy: 0.95,
      hz: 1.65,
      color: 0x4d8b6b,
    },
    {
      id: 'obstacle-pillar-far',
      label: 'Arena Obstacle Block C',
      x: -2.2,
      z: -8.6,
      hx: 2.1,
      hy: 1.05,
      hz: 0.75,
      color: 0x75669a,
    },
  ];

  const props: ArenaObstacleProp[] = [];
  const draggablePropMeshes: THREE.Mesh[] = [];
  const blockCapMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.12 }),
  );

  for (const spec of initialPropSpecs) {
    const capH = 0.14;
    const bodyH = spec.hy * 2 - capH;
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.86,
        metalness: 0.01,
        envMapIntensity: 0.12,
      }),
    );
    // Main colored block body shifted down by capH/2 so its top stops strictly BELOW the dark cap (zero coplanar Z-fighting!)
    const bodyGeo = track(new THREE.BoxGeometry(spec.hx * 2, bodyH, spec.hz * 2));
    bodyGeo.translate(0, -capH / 2, 0);
    const mesh = new THREE.Mesh(bodyGeo, mat);

    // Separate non-overlapping beveled dark top cap resting cleanly on top of the colored body
    const capMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(spec.hx * 2 + 0.04, capH, spec.hz * 2 + 0.04)),
      blockCapMat,
    );
    capMesh.position.y = spec.hy - capH / 2;
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    mesh.add(capMesh);

    mesh.position.set(spec.x, spec.hy, spec.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      interactiveType: 'arena_prop',
      propId: spec.id,
      partLabel: spec.label,
      labelWorldPos: mesh.position,
    };
    group.add(mesh);
    draggablePropMeshes.push(mesh);

    // Kinematic position-based body so students can smoothly drag obstacles anywhere in front of sonar!
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spec.x, spec.hy, spec.z),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz), body);
    props.push({
      id: spec.id,
      mesh,
      body,
      halfExtents: { x: spec.hx, y: spec.hy, z: spec.hz },
      isVirtualHand: spec.isVirtualHand,
    });
  }

  let isDriveMode = false;
  let sonarConeVisible = true;
  let physicsAccum = 0;

  // Zero-GC scratch objects reused every animation frame
  const _chassisPos = new THREE.Vector3();
  const _chassisQuat = new THREE.Quaternion();
  const _rayOrigin = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _localOriginScratch = new THREE.Vector3();
  const _localForward = new THREE.Vector3(0, 0, -1);
  const _rayAngleQuat = new THREE.Quaternion();
  const _upAxis = new THREE.Vector3(0, 1, 0);

  // 7-ray wide-coverage transducer sweep spanning full rover wheel-track clearance (±27°)
  const _sonarRaySpecs: Array<{ offsetX: number; angleRad: number }> = [
    { offsetX: -0.78, angleRad: 0.46 },
    { offsetX: -0.58, angleRad: 0.28 },
    { offsetX: -0.32, angleRad: 0.13 },
    { offsetX: 0.0, angleRad: 0.0 },
    { offsetX: 0.32, angleRad: -0.13 },
    { offsetX: 0.58, angleRad: -0.28 },
    { offsetX: 0.78, angleRad: -0.46 },
  ];

  // Analytical ray-vs-AABB intersection against live prop mesh positions (zero physics latency mid-drag!)
  const rayIntersectAabb = (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    maxDist: number,
  ): number | null => {
    let tMin = 0;
    let tMax = maxDist;
    const invX = Math.abs(dx) > 1e-6 ? 1 / dx : Infinity;
    const invY = Math.abs(dy) > 1e-6 ? 1 / dy : Infinity;
    const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : Infinity;

    if (invX === Infinity) {
      if (ox < minX || ox > maxX) return null;
    } else {
      let t1 = (minX - ox) * invX;
      let t2 = (maxX - ox) * invX;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
    if (invY === Infinity) {
      if (oy < minY || oy > maxY) return null;
    } else {
      let t1 = (minY - oy) * invY;
      let t2 = (maxY - oy) * invY;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
    if (invZ === Infinity) {
      if (oz < minZ || oz > maxZ) return null;
    } else {
      let t1 = (minZ - oz) * invZ;
      let t2 = (maxZ - oz) * invZ;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
    return tMin >= 0 && tMin <= maxDist ? tMin : null;
  };

  const syncVisualTransforms = () => {
    const ct = chassisBody.translation();
    const cr = chassisBody.rotation();
    // Chassis visual origin sits at floor (y = 0) when body center is at y = 0.92
    chassis.root.position.set(ct.x, ct.y - 0.92, ct.z);
    chassis.root.quaternion.set(cr.x, cr.y, cr.z, cr.w);

    const lt = leftWheelBody.translation();
    const lr = leftWheelBody.rotation();
    chassis.leftWheelGroup.position.set(lt.x, lt.y, lt.z);
    chassis.leftWheelGroup.quaternion.set(lr.x, lr.y, lr.z, lr.w);

    const rt = rightWheelBody.translation();
    const rr = rightWheelBody.rotation();
    chassis.rightWheelGroup.position.set(rt.x, rt.y, rt.z);
    chassis.rightWheelGroup.quaternion.set(rr.x, rr.y, rr.z, rr.w);
  };

  const resetRoverAndObstacles = () => {
    chassisBody.setTranslation(CHASSIS_START_POS, true);
    chassisBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    leftWheelBody.setTranslation(
      {
        x: CHASSIS_START_POS.x - CHASSIS_HALF_TRACK,
        y: CHASSIS_WHEEL_RADIUS,
        z: CHASSIS_START_POS.z + CHASSIS_AXLE_Z,
      },
      true,
    );
    leftWheelBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    leftWheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    leftWheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    rightWheelBody.setTranslation(
      {
        x: CHASSIS_START_POS.x + CHASSIS_HALF_TRACK,
        y: CHASSIS_WHEEL_RADIUS,
        z: CHASSIS_START_POS.z + CHASSIS_AXLE_Z,
      },
      true,
    );
    rightWheelBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    rightWheelBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    rightWheelBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    props.forEach((p, i) => {
      const s = initialPropSpecs[i];
      p.body.setNextKinematicTranslation({ x: s.x, y: s.hy, z: s.z });
      p.body.setTranslation({ x: s.x, y: s.hy, z: s.z }, true);
      p.mesh.position.set(s.x, s.hy, s.z);
    });

    syncVisualTransforms();
  };

  syncVisualTransforms();

  return {
    group,
    chassis,
    draggablePropMeshes,
    ready: true,
    setDriveMode: (driving) => {
      isDriveMode = driving;
      if (!driving) {
        leftJoint.configureMotorVelocity(0, 12.0);
        rightJoint.configureMotorVelocity(0, 12.0);
        chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
        chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    },
    setSonarConeVisible: (visible) => {
      sonarConeVisible = visible;
    },
    moveDraggableProp: (propId, worldX, worldZ) => {
      const prop = props.find((p) => p.id === propId);
      if (!prop) return;
      const cx = Math.max(-ARENA_HALF + prop.halfExtents.x + 0.5, Math.min(ARENA_HALF - prop.halfExtents.x - 0.5, worldX));
      const cz = Math.max(-ARENA_HALF + prop.halfExtents.z + 0.5, Math.min(ARENA_HALF - prop.halfExtents.z - 0.5, worldZ));
      prop.body.setNextKinematicTranslation({ x: cx, y: prop.halfExtents.y, z: cz });
      prop.body.setTranslation({ x: cx, y: prop.halfExtents.y, z: cz }, true);
      prop.mesh.position.set(cx, prop.halfExtents.y, cz);
    },
    resetRoverAndObstacles,
    step: ({ delta, driveMode, leftMotorRpm, rightMotorRpm, hasUltrasonic }) => {
      const clampedDt = Math.min(0.05, Math.max(0.001, delta));
      isDriveMode = driveMode;

      // Convert signed motor RPM -> wheel hinge angular velocity (rad/s)
      // Negative X rotation rolls forward along -Z!
      const leftRadSec = driveMode ? -(leftMotorRpm / 60) * Math.PI * 2 * 0.72 : 0;
      const rightRadSec = driveMode ? -(rightMotorRpm / 60) * Math.PI * 2 * 0.72 : 0;

      leftJoint.configureMotorVelocity(leftRadSec, driveMode ? 24.0 : 32.0);
      rightJoint.configureMotorVelocity(rightRadSec, driveMode ? 24.0 : 32.0);

      if (driveMode) {
        chassisBody.wakeUp();
        leftWheelBody.wakeUp();
        rightWheelBody.wakeUp();

        // Crisp differential yaw assist so counter-rotating wheels pivot decisively (~125°/s)
        // while keeping chassis strictly planted flat on the arena floor (zero pitch/roll/lift!)
        const rpmDiff = rightMotorRpm - leftMotorRpm;
        if (Math.abs(rpmDiff) > 12) {
          const targetYawRate = THREE.MathUtils.clamp((rpmDiff / 330) * 2.35, -2.55, 2.55);
          const curAng = chassisBody.angvel();
          const blendedYaw = THREE.MathUtils.lerp(curAng.y, targetYawRate, Math.min(1, clampedDt * 9.5));
          chassisBody.setAngvel({ x: 0, y: blendedYaw, z: 0 }, true);
        }
      }

      // Fixed 60Hz sub-stepping for smooth, deterministic Rapier physics
      physicsAccum += clampedDt;
      const fixedStep = 1 / 60;
      let subSteps = 0;
      while (physicsAccum >= fixedStep && subSteps < 3) {
        world.step();
        physicsAccum -= fixedStep;
        subSteps++;
      }

      syncVisualTransforms();

      // Cast 7-ray wide-coverage ultrasonic sweep across full wheel-track width!
      // Combines Rapier colliders AND direct live prop mesh AABBs so moving any block
      // mid-movement is sensed instantaneously with ZERO latency!
      let nearestWorldDist = 20.0; // 200 cm max range (1 world unit = 10 cm in Arena)
      if (hasUltrasonic) {
        const ct = chassisBody.translation();
        const cr = chassisBody.rotation();
        _chassisPos.set(ct.x, ct.y - 0.92, ct.z);
        _chassisQuat.set(cr.x, cr.y, cr.z, cr.w);

        for (let i = 0; i < _sonarRaySpecs.length; i++) {
          const spec = _sonarRaySpecs[i];
          _localOriginScratch.set(spec.offsetX, CHASSIS_DECK_Y + 0.16, -2.65);
          _rayOrigin.copy(_localOriginScratch).applyQuaternion(_chassisQuat).add(_chassisPos);

          _rayAngleQuat.setFromAxisAngle(_upAxis, spec.angleRad);
          _rayDir
            .copy(_localForward)
            .applyQuaternion(_rayAngleQuat)
            .applyQuaternion(_chassisQuat)
            .normalize();

          // 1) Rapier collider raycast (arena walls + obstacles)
          const ray = new RAPIER.Ray(
            { x: _rayOrigin.x, y: _rayOrigin.y, z: _rayOrigin.z },
            { x: _rayDir.x, y: _rayDir.y, z: _rayDir.z },
          );
          const hit = world.castRay(
            ray,
            20.0,
            true,
            undefined,
            undefined,
            undefined,
            undefined,
            (col) => !robotColliderHandles.has(col.handle),
          );
          if (hit && hit.timeOfImpact < nearestWorldDist) {
            nearestWorldDist = hit.timeOfImpact;
          }

          // 2) Live analytical AABB check against every movable prop's instantaneous mesh position
          //    (adds 0.15 wheel-clearance margin around each block for safe obstacle avoidance!)
          for (let pIdx = 0; pIdx < props.length; pIdx++) {
            const p = props[pIdx];
            const px = p.mesh.position.x;
            const py = p.mesh.position.y;
            const pz = p.mesh.position.z;
            const pad = 0.14;
            const tHit = rayIntersectAabb(
              _rayOrigin.x,
              _rayOrigin.y,
              _rayOrigin.z,
              _rayDir.x,
              _rayDir.y,
              _rayDir.z,
              px - p.halfExtents.x - pad,
              px + p.halfExtents.x + pad,
              py - p.halfExtents.y,
              py + p.halfExtents.y + 0.35,
              pz - p.halfExtents.z - pad,
              pz + p.halfExtents.z + pad,
              nearestWorldDist,
            );
            if (tHit !== null && tHit < nearestWorldDist) {
              nearestWorldDist = tHit;
            }
          }
        }
      }

      const sonarDistanceCm = Math.max(2, Math.min(200, Math.round(nearestWorldDist * 10)));
      const sonarEchoUs = Math.round(sonarDistanceCm * 58); // Standard HC-SR04 pulseIn() formula!
      const obstacleDetected = hasUltrasonic && sonarDistanceCm < 44;

      chassis.setSonarVisual(hasUltrasonic && sonarConeVisible, sonarDistanceCm, obstacleDetected);

      const lv = chassisBody.linvel();
      const roverSpeedCmS = Math.round(Math.hypot(lv.x, lv.z) * 10);

      return {
        sonarDistanceCm,
        sonarEchoUs,
        obstacleDetected,
        roverSpeedCmS,
      };
    },
    dispose: () => {
      chassis.dispose();
      disposables.forEach((d) => d.dispose());
      world.free();
    },
  };
}
