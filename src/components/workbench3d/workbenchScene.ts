import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const DEFAULT_CAM_POS = new THREE.Vector3(7.4, 13.8, 16.2);
export const DEFAULT_CAM_TARGET = new THREE.Vector3(-0.35, 0.35, 0.15);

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
 * Generates the dark slate-navy (#141E26) blueprint grid texture for the workbench tabletop.
 */
function createBlueprintDeskTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const SIZE = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141E26';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Subtle dark-slate blueprint paper grain
  for (let i = 0; i < 6500; i++) {
    const x = (i * 211) % SIZE;
    const y = (i * 389) % SIZE;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor 1cm grid lines (16 subdivisions per tile)
  const step = SIZE / 16;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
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

  // Major 4cm blueprint accents
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.13)';
  ctx.lineWidth = 1.5;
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

  // Corner intersection crosshairs
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= 16; x += 4) {
    for (let y = 0; y <= 16; y += 4) {
      const cx = x * step;
      const cy = y * step;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy + 5);
      ctx.stroke();
    }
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
 * dark slate-navy blueprint tabletop, and damped isometric OrbitControls.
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
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141E26');
  scene.fog = new THREE.Fog('#141E26', 24, 48);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.45;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const disposables: { dispose: () => void }[] = [envRT];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Elevated 3/4 Isometric Perspective Camera
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 90);
  camera.position.copy(DEFAULT_CAM_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_CAM_TARGET);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.minDistance = 6.0;
  controls.maxDistance = 36;
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.update();

  let isResettingCamera = false;
  controls.addEventListener('start', () => {
    isResettingCamera = false;
  });

  // High-DPI WebGL2 MSAA EffectComposer Pipeline + Selective LED Bloom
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
      0.35, // strength
      0.25, // radius
      1.6, // threshold (only emissive HDR LEDs bloom)
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  // Calibrated High-Contrast Studio 3-Point Lighting Rig with Tight ±10 Grounded Shadow Frustum
  const hemiLight = new THREE.HemisphereLight(0xcfe8ff, 0x0c131a, 0.25);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.9);
  keyLight.position.set(7.5, 13.0, 6.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 36;
  keyLight.shadow.camera.left = -10;
  keyLight.shadow.camera.right = 10;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -10;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 1.4;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45);
  rimLight.position.set(-8.5, 5.5, -7.5);
  scene.add(rimLight);

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  // Dark Slate-Navy Blueprint Tabletop (#141E26)
  const deskTex = track(createBlueprintDeskTexture(maxAnisotropy));
  const deskGeo = track(new THREE.PlaneGeometry(52, 52));
  deskGeo.rotateX(-Math.PI / 2);
  const deskMat = track(
    new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.25,
    }),
  );
  const deskMesh = new THREE.Mesh(deskGeo, deskMat);
  deskMesh.position.y = 0;
  deskMesh.receiveShadow = true;
  scene.add(deskMesh);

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
      const neededRight = Math.max(11.5, rightWorldX + 2.4);
      if (Math.abs(keyLight.shadow.camera.right - neededRight) > 0.25) {
        keyLight.shadow.camera.right = neededRight;
        keyLight.shadow.camera.updateProjectionMatrix();
      }
    },
    triggerCameraReset: () => {
      isResettingCamera = true;
    },
    setCameraResettingCancelled: () => {
      isResettingCamera = false;
    },
    updateCameraReset: (delta: number) => {
      if (!isResettingCamera) return;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, DEFAULT_CAM_POS.x, 8, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, DEFAULT_CAM_POS.y, 8, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, DEFAULT_CAM_POS.z, 8, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, DEFAULT_CAM_TARGET.x, 8, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, DEFAULT_CAM_TARGET.y, 8, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, DEFAULT_CAM_TARGET.z, 8, delta);
      if (
        camera.position.distanceTo(DEFAULT_CAM_POS) < 0.025 &&
        controls.target.distanceTo(DEFAULT_CAM_TARGET) < 0.025
      ) {
        camera.position.copy(DEFAULT_CAM_POS);
        controls.target.copy(DEFAULT_CAM_TARGET);
        isResettingCamera = false;
      }
    },
    renderFrame: () => {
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
