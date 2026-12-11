import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const DEFAULT_CAM_POS = new THREE.Vector3(7.4, 13.8, 16.2);
export const DEFAULT_CAM_TARGET = new THREE.Vector3(-0.35, 0.35, 0.15);

export type CameraPreset = 'iso' | 'top' | 'front' | 'closeup';

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  iso: {
    pos: DEFAULT_CAM_POS.clone(),
    target: DEFAULT_CAM_TARGET.clone(),
  },
  top: {
    pos: new THREE.Vector3(0.0, 22.0, 2.6),
    target: new THREE.Vector3(0.2, 0.25, 0.15),
  },
  front: {
    pos: new THREE.Vector3(0.0, 6.2, 18.4),
    target: new THREE.Vector3(0.0, 0.7, 0.0),
  },
  closeup: {
    pos: new THREE.Vector3(-1.4, 6.8, 7.8),
    target: new THREE.Vector3(-2.6, 0.45, 0.15),
  },
};

export interface WorkbenchSceneHandle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  composer: EffectComposer | null;
  bloomPass: UnrealBloomPass | null;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  track: <T extends { dispose: () => void }>(res: T) => T;
  setShadowBounds: (rightWorldX: number) => void;
  triggerCameraReset: () => void;
  triggerCameraPreset: (preset: CameraPreset) => void;
  setCameraResettingCancelled: () => void;
  updateCameraReset: (delta: number) => void;
  renderFrame: () => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates the dark slate-navy (#141E26) blueprint grid texture for the outer workbench tabletop.
 */
function createBlueprintDeskTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const SIZE = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#384754';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Subtle matte workbench grain
  for (let i = 0; i < 6500; i++) {
    const x = (i * 211) % SIZE;
    const y = (i * 389) % SIZE;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor grid lines
  const step = SIZE / 16;
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.065)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, SIZE);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(SIZE, p);
    ctx.stroke();
  }

  // Major blueprint accents
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 16; i += 4) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, SIZE);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(SIZE, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-resolution ESD Anti-Static Silicone Soldering Mat texture with
 * precision millimeter/centimeter rulers, alignment crosshairs, and technical markings.
 */
function createEsdMatTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 2048;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Calm matte cool-slate silicone base (matches earlier soft matte lab desk)
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.45, 120, W * 0.5, H * 0.5, W * 0.65);
  grad.addColorStop(0, '#465867');
  grad.addColorStop(0.65, '#3E4F5E');
  grad.addColorStop(1, '#354452');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle silicone micro-pebble grain
  for (let i = 0; i < 14000; i++) {
    const x = (i * 313) % W;
    const y = (i * 541) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer recessed perimeter border line
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // Fine technical work-area grid inside mat
  const gx0 = 96;
  const gy0 = 96;
  const gx1 = W - 96;
  const gy1 = H - 118;
  const cell = 64;

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.08)';
  ctx.lineWidth = 1;
  for (let x = gx0; x <= gx1; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, gy0);
    ctx.lineTo(x, gy1);
    ctx.stroke();
  }
  for (let y = gy0; y <= gy1; y += cell) {
    ctx.beginPath();
    ctx.moveTo(gx0, y);
    ctx.lineTo(gx1, y);
    ctx.stroke();
  }

  // Major 4-cell blueprint crosshairs
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.6;
  for (let x = gx0; x <= gx1; x += cell * 4) {
    for (let y = gy0; y <= gy1; y += cell * 4) {
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.lineTo(x + 8, y);
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x, y + 8);
      ctx.stroke();
    }
  }

  // Front centimeter ruler scale along bottom edge (+Z)
  const rulerY = H - 78;
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
  ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(gx0, rulerY);
  ctx.lineTo(gx1, rulerY);
  ctx.stroke();

  let cm = 0;
  for (let x = gx0; x <= gx1; x += cell / 2) {
    const isMajor = cm % 2 === 0;
    ctx.lineWidth = isMajor ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, rulerY);
    ctx.lineTo(x, rulerY - (isMajor ? 18 : 10));
    ctx.stroke();
    if (isMajor && cm % 4 === 0) {
      ctx.fillText(`${cm / 2}`, x, rulerY + 6);
    }
    cm++;
  }
  ctx.textAlign = 'right';
  ctx.fillText('cm', gx1 + 34, rulerY + 6);

  // Subtle ESD Safe technical stamp in top-left & top-right corners
  ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ESD SAFE · 10⁶–10⁹ Ω · HEAT RESISTANT 500°C', 74, 66);

  ctx.textAlign = 'right';
  ctx.fillText('3D ELECTRONICS LAB WORKBENCH', W - 74, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Initializes the Three.js scene, studio PBR lighting, selective LED UnrealBloomPass,
 * dark slate-navy blueprint desk + physical ESD silicone soldering mat, and damped OrbitControls.
 */
export function createWorkbenchScene(container: HTMLElement): WorkbenchSceneHandle {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(container.clientWidth, 240);
  const height = Math.max(container.clientHeight, 220);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Soft ACES Filmic rolloff keeps colors calm and matte without neon oversaturation
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 2;
  bgCanvas.height = 256;
  const bgCtx = bgCanvas.getContext('2d');
  if (bgCtx) {
    const grad = bgCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1D272E');
    grad.addColorStop(0.55, '#28363F');
    grad.addColorStop(1, '#30404A');
    bgCtx.fillStyle = grad;
    bgCtx.fillRect(0, 0, 2, 256);
  }
  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;
  scene.fog = new THREE.Fog('#28363F', 52, 130);

  // Subtle Studio Softbox PMREM Environment (low intensity so plastics stay matte, not glossy)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const roomEnv = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  pmremGenerator.dispose();

  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.14;

  const disposables: { dispose: () => void }[] = [envRT];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Elevated 3/4 Isometric Perspective Camera
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 95);
  camera.position.copy(DEFAULT_CAM_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_CAM_TARGET);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.minDistance = 5.2;
  controls.maxDistance = 36;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.update();

  let isResettingCamera = false;
  const desiredCamPos = DEFAULT_CAM_POS.clone();
  const desiredCamTarget = DEFAULT_CAM_TARGET.clone();
  controls.addEventListener('start', () => {
    isResettingCamera = false;
  });

  // High-DPI WebGL2 MSAA EffectComposer Pipeline + Selective Optical LED/Filament Bloom
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  if (!isSoftwareGl) {
    const msaaSamples = Math.min(4, renderer.capabilities.maxSamples || 4);
    const renderTarget = track(
      new THREE.WebGLRenderTarget(width, height, {
        samples: msaaSamples,
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      }),
    );
    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width * dpr, height * dpr),
      0.16, // gentle optical glow on lit LEDs only
      0.2,  // tight radius — zero haze washout
      2.15, // high threshold so shiny metal, white silkscreen & floors never bloom
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  // Soft Even Matte Studio Lighting Rig (High Hemisphere Fill + Gentle Key -> zero glossy glare)
  const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x475569, 1.12);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffaf2, 0.86);
  keyLight.position.set(8.4, 15.0, 8.6);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 52;
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 18;
  keyLight.shadow.camera.top = 15;
  keyLight.shadow.camera.bottom = -15;
  keyLight.shadow.bias = -0.00028;
  keyLight.shadow.normalBias = 0.018;
  keyLight.shadow.radius = 2.4;
  scene.add(keyLight);

  // Soft neutral overhead fill so colors stay calm, matte, and readable
  const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.48);
  fillLight.position.set(-6.0, 12.0, 8.0);
  scene.add(fillLight);

  // Gentle rim backlight for silhouettes without shiny highlights
  const rimLight = new THREE.DirectionalLight(0xcbd5e1, 0.22);
  rimLight.position.set(-9.5, 6.2, -9.2);
  scene.add(rimLight);

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  // Outer Matte Slate Blueprint Desk
  const deskTex = track(createBlueprintDeskTexture(maxAnisotropy));
  const deskGeo = track(new THREE.PlaneGeometry(76, 68));
  deskGeo.rotateX(-Math.PI / 2);
  const deskMat = track(
    new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.1,
    }),
  );
  const deskMesh = new THREE.Mesh(deskGeo, deskMat);
  deskMesh.position.set(2.0, -0.045, 0);
  deskMesh.receiveShadow = true;
  scene.add(deskMesh);

  // Physical ESD Anti-Static Silicone Workbench Mat (matte anti-glare silicone)
  const matW = 36.5;
  const matD = 18.6;
  const matCenterX = 2.6;
  const matCenterZ = 0.1;
  const matTex = track(createEsdMatTexture(maxAnisotropy));
  const matTopMat = track(
    new THREE.MeshStandardMaterial({
      map: matTex,
      roughness: 0.94,
      metalness: 0.01,
      envMapIntensity: 0.1,
    }),
  );
  const matSideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d222d,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: 0.3,
    }),
  );
  const esdMatBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(matW, 0.044, matD)),
    [matSideMat, matSideMat, matTopMat, matSideMat, matSideMat, matSideMat],
  );
  esdMatBody.position.set(matCenterX, -0.024, matCenterZ);
  esdMatBody.receiveShadow = true;
  scene.add(esdMatBody);

  // Raised silicone perimeter lip around the ESD mat
  const lipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e2a36,
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: 0.35,
    }),
  );
  const lipT = 0.22;
  const lipH = 0.075;
  const frontBackLipGeo = track(new THREE.BoxGeometry(matW + lipT * 2, lipH, lipT));
  const leftRightLipGeo = track(new THREE.BoxGeometry(lipT, lipH, matD));

  const backLip = new THREE.Mesh(frontBackLipGeo, lipMat);
  backLip.position.set(matCenterX, -0.008, matCenterZ - matD / 2 - lipT / 2);
  backLip.receiveShadow = true;
  scene.add(backLip);

  const frontLip = new THREE.Mesh(frontBackLipGeo, lipMat);
  frontLip.position.set(matCenterX, -0.008, matCenterZ + matD / 2 + lipT / 2);
  frontLip.receiveShadow = true;
  scene.add(frontLip);

  const leftLip = new THREE.Mesh(leftRightLipGeo, lipMat);
  leftLip.position.set(matCenterX - matW / 2 - lipT / 2, -0.008, matCenterZ);
  leftLip.receiveShadow = true;
  scene.add(leftLip);

  const rightLip = new THREE.Mesh(leftRightLipGeo, lipMat);
  rightLip.position.set(matCenterX + matW / 2 + lipT / 2, -0.008, matCenterZ);
  rightLip.receiveShadow = true;
  scene.add(rightLip);

  // Brushed anodized aluminum trim rails along front & back edges of the ESD mat
  const trimMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.28,
      envMapIntensity: 1.0,
    }),
  );
  const trimRailGeo = track(new THREE.BoxGeometry(matW + 0.56, 0.045, 0.08));
  const frontTrim = new THREE.Mesh(trimRailGeo, trimMetalMat);
  frontTrim.position.set(matCenterX, 0.015, matCenterZ + matD / 2 + lipT + 0.04);
  frontTrim.receiveShadow = true;
  const backTrim = new THREE.Mesh(trimRailGeo, trimMetalMat);
  backTrim.position.set(matCenterX, 0.015, matCenterZ - matD / 2 - lipT - 0.04);
  backTrim.receiveShadow = true;
  scene.add(frontTrim, backTrim);

  // Molded silicone hardware screw/component organizer pockets along far back edge (-Z)
  const pocketDividerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x13303e,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const pocketBackZ = matCenterZ - matD / 2 + 0.78;
  const pocketFrontWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(16.0, 0.09, 0.1)),
    pocketDividerMat,
  );
  pocketFrontWall.position.set(matCenterX, 0.025, pocketBackZ + 0.52);
  pocketFrontWall.receiveShadow = true;
  scene.add(pocketFrontWall);

  const pocketDivGeo = track(new THREE.BoxGeometry(0.1, 0.09, 1.05));
  for (let i = 0; i <= 8; i++) {
    const px = matCenterX - 8.0 + i * 2.0;
    const div = new THREE.Mesh(pocketDivGeo, pocketDividerMat);
    div.position.set(px, 0.025, pocketBackZ);
    div.receiveShadow = true;
    scene.add(div);
  }

  // Brushed-steel ESD grounding snap stud + coiled ground cord on far top-left corner
  const esdStudX = matCenterX - matW / 2 + 0.65;
  const esdStudZ = matCenterZ - matD / 2 + 0.65;
  const esdStud = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.18, 0.21, 0.06, 18)),
    track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.2 })),
  );
  esdStud.position.set(esdStudX, 0.025, esdStudZ);
  esdStud.castShadow = true;
  scene.add(esdStud);

  const esdSnapCap = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16)),
    track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })),
  );
  esdSnapCap.position.set(esdStudX, 0.065, esdStudZ);
  scene.add(esdSnapCap);

  const esdCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(esdStudX, 0.055, esdStudZ),
    new THREE.Vector3(esdStudX - 0.85, 0.05, esdStudZ - 0.35),
    new THREE.Vector3(esdStudX - 1.8, 0.04, esdStudZ - 1.1),
    new THREE.Vector3(esdStudX - 3.2, 0.02, esdStudZ - 2.6),
  ]);
  const esdCord = new THREE.Mesh(
    track(new THREE.TubeGeometry(esdCordCurve, 24, 0.04, 10, false)),
    track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 })),
  );
  esdCord.castShadow = true;
  scene.add(esdCord);

  const triggerCameraPreset = (preset: CameraPreset) => {
    const targetCfg = CAMERA_PRESETS[preset] ?? CAMERA_PRESETS.iso;
    desiredCamPos.copy(targetCfg.pos);
    desiredCamTarget.copy(targetCfg.target);
    isResettingCamera = true;
  };

  return {
    renderer,
    scene,
    camera,
    controls,
    composer,
    bloomPass,
    isSoftwareGl,
    maxAnisotropy,
    track,
    setShadowBounds: (rightWorldX: number) => {
      if (!keyLight.castShadow) return;
      const neededRight = Math.max(16.0, rightWorldX + 4.5);
      if (Math.abs(keyLight.shadow.camera.right - neededRight) > 0.25) {
        keyLight.shadow.camera.right = neededRight;
        keyLight.shadow.camera.updateProjectionMatrix();
      }
    },
    triggerCameraReset: () => triggerCameraPreset('iso'),
    triggerCameraPreset,
    setCameraResettingCancelled: () => {
      isResettingCamera = false;
    },
    updateCameraReset: (delta: number) => {
      if (!isResettingCamera) return;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 8, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 8, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 8, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredCamTarget.x, 8, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredCamTarget.y, 8, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredCamTarget.z, 8, delta);
      if (
        camera.position.distanceTo(desiredCamPos) < 0.025 &&
        controls.target.distanceTo(desiredCamTarget) < 0.025
      ) {
        camera.position.copy(desiredCamPos);
        controls.target.copy(desiredCamTarget);
        isResettingCamera = false;
      }
    },
    renderFrame: () => {
      // Ensure every non-metallic opaque material across all boards, parts, wires, and robot chassis
      // stays genuinely matte and non-glossy (runs once per material via WeakSet).
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m || m.userData.__matteNormalized) continue;
          m.userData.__matteNormalized = true;
          if (m instanceof THREE.MeshPhysicalMaterial) {
            const isGlassOrLens = m.transparent && m.opacity < 0.88;
            if (!isGlassOrLens && m.metalness < 0.45) {
              m.clearcoat = 0;
              m.clearcoatRoughness = 1;
              m.roughness = Math.max(m.roughness, 0.74);
              m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.14);
              m.needsUpdate = true;
            } else if (m.metalness >= 0.45) {
              m.roughness = Math.max(m.roughness, 0.34);
              m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.55);
              m.needsUpdate = true;
            }
          } else if (m instanceof THREE.MeshStandardMaterial) {
            const isGlassOrLens = m.transparent && m.opacity < 0.88;
            if (!isGlassOrLens && m.metalness < 0.45) {
              m.roughness = Math.max(m.roughness, 0.72);
              m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.14);
              m.needsUpdate = true;
            } else if (m.metalness >= 0.45) {
              m.roughness = Math.max(m.roughness, 0.34);
              m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.55);
              m.needsUpdate = true;
            }
          }
        }
      });

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },
    resize: (w: number, h: number) => {
      const safeW = Math.max(w, 200);
      const safeH = Math.max(h, 200);
      const nextDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = safeW / safeH;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(safeW, safeH);
      if (composer) {
        composer.setPixelRatio(nextDpr);
        composer.setSize(safeW, safeH);
      }
    },
    dispose: () => {
      controls.dispose();
      composer?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
