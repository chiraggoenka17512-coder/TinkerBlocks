import * as THREE from 'three';
import {
  BB_D,
  BB_LEFT_X,
  BB_LOCAL_Z,
  BB_POS,
  BB_ROWS,
  BB_TOP_Y,
  bbColLocalX,
  bbRailColForIndex,
  getBbCols,
  getBbRailHoleCount,
  getBbWidth,
  PITCH,
  type BreadboardRail,
  type BreadboardRow,
} from './socketRegistry';
import { createContactShadowTexture } from './workbenchScene';

export interface BreadboardModelHandle {
  group: THREE.Group;
  rayTargets: THREE.Object3D[];
  dispose: () => void;
  setRowHighlightState: (params: {
    validRows: BreadboardRow[];
    activeRows: BreadboardRow[];
    hoveredStrip?: { col: number; half: 'top' | 'bottom' } | null;
    powerRailHighlight?: BreadboardRail | null;
    snapPinPositions?: THREE.Vector3[];
  }) => void;
}

/**
 * Generates crisp matte-ivory breadboard top-face texture scaled to bbCols
 * with red/blue power rail stripes, row letters (a-j), and column numbers (1..bbCols).
 */
function createBreadboardTopTexture(maxAnisotropy: number, bbCols: number): THREE.CanvasTexture {
  const bbWidth = getBbWidth(bbCols);
  const TEX_W = Math.min(4096, Math.round((bbWidth / 8.4) * 2048));
  const TEX_H = Math.round((BB_D / bbWidth) * TEX_W);

  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;

  const px = (lx: number) => ((lx + bbWidth / 2) / bbWidth) * TEX_W;
  const pz = (lz: number) => ((lz + BB_D / 2) / BB_D) * TEX_H;
  const sc = TEX_W / bbWidth;

  const halfBbW = bbWidth / 2;
  const innerHalf = ((bbCols - 1) * PITCH) / 2;

  // Warm stone-beige matte ABS plastic base (#CFC9BC)
  const baseGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  baseGrad.addColorStop(0, '#D4CEC2');
  baseGrad.addColorStop(0.5, '#CFC9BC');
  baseGrad.addColorStop(1, '#C7C1B4');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Micro matte ABS grain
  ctx.fillStyle = 'rgba(0, 0, 0, 0.022)';
  const grainCount = Math.round(6500 * (bbWidth / 8.4));
  for (let i = 0; i < grainCount; i++) {
    ctx.fillRect((i * 193) % TEX_W, (i * 317) % TEX_H, 2, 2);
  }

  // Center IC DIP Ravine Groove Shadow
  const ravineTop = pz(-0.18);
  const ravineBot = pz(0.18);
  const ravineGrad = ctx.createLinearGradient(0, ravineTop, 0, ravineBot);
  ravineGrad.addColorStop(0, '#AAA498');
  ravineGrad.addColorStop(0.5, '#B4AEA2');
  ravineGrad.addColorStop(1, '#ACA69A');
  ctx.fillStyle = ravineGrad;
  ctx.fillRect(px(-halfBbW + 0.25), ravineTop, (bbWidth - 0.5) * sc, ravineBot - ravineTop);

  // Power Rail Divider Hairlines
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 0.015 * sc;
  [-1.72, 1.72].forEach((rz) => {
    ctx.beginPath();
    ctx.moveTo(px(-halfBbW + 0.15), pz(rz));
    ctx.lineTo(px(halfBbW - 0.15), pz(rz));
    ctx.stroke();
  });

  // Crisp Red (+5V) and Blue (-GND) Power Rail Stripes
  const drawStripe = (zCm: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.042 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px(-innerHalf - 0.04), pz(zCm));
    ctx.lineTo(px(innerHalf + 0.04), pz(zCm));
    ctx.stroke();
  };

  drawStripe(-2.5, '#DC2626'); // Top + Red
  drawStripe(-1.79, '#2563EB'); // Top - Blue
  drawStripe(1.79, '#2563EB'); // Bottom - Blue
  drawStripe(2.5, '#DC2626'); // Bottom + Red

  // + and - Rail Symbols
  const edgeLabelX = halfBbW - 0.27;
  ctx.font = `800 ${Math.round(0.16 * sc)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#DC2626';
  ctx.fillText('+', px(-edgeLabelX), pz(BB_LOCAL_Z.topVcc));
  ctx.fillText('+', px(edgeLabelX), pz(BB_LOCAL_Z.topVcc));
  ctx.fillText('+', px(-edgeLabelX), pz(BB_LOCAL_Z.botVcc));
  ctx.fillText('+', px(edgeLabelX), pz(BB_LOCAL_Z.botVcc));

  ctx.fillStyle = '#2563EB';
  ctx.fillText('-', px(-edgeLabelX), pz(BB_LOCAL_Z.topGnd));
  ctx.fillText('-', px(edgeLabelX), pz(BB_LOCAL_Z.topGnd));
  ctx.fillText('-', px(-edgeLabelX), pz(BB_LOCAL_Z.botGnd));
  ctx.fillText('-', px(edgeLabelX), pz(BB_LOCAL_Z.botGnd));

  // Row Labels (a-e, f-j)
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(0.125 * sc)}px "JetBrains Mono", monospace`;
  BB_ROWS.forEach((row) => {
    const rz = pz(BB_LOCAL_Z[row]);
    ctx.fillText(row, px(-edgeLabelX + 0.01), rz);
    ctx.fillText(row, px(edgeLabelX - 0.01), rz);
  });

  // Column Labels (1, 5, 10, 15, ... bbCols)
  ctx.fillStyle = '#64748B';
  ctx.font = `700 ${Math.round(0.11 * sc)}px "JetBrains Mono", monospace`;
  for (let col = 0; col < bbCols; col++) {
    if (col === 0 || (col + 1) % 5 === 0) {
      const cx = px(bbColLocalX(col, bbCols));
      ctx.fillText(String(col + 1), cx, pz(-1.62));
      ctx.fillText(String(col + 1), cx, pz(1.62));
    }
  }

  // Subtle chamfered square recess outlines printed underneath each socket hole
  ctx.fillStyle = '#8F897D';
  const pad = 0.145 * sc;
  for (let col = 0; col < bbCols; col++) {
    const cx = px(bbColLocalX(col, bbCols));
    BB_ROWS.forEach((row) => {
      const cz = pz(BB_LOCAL_Z[row]);
      ctx.fillRect(cx - pad / 2, cz - pad / 2, pad, pad);
    });
  }
  const railCount = getBbRailHoleCount(bbCols);
  const rails: BreadboardRail[] = ['topVcc', 'topGnd', 'botGnd', 'botVcc'];
  rails.forEach((rail) => {
    const cz = pz(BB_LOCAL_Z[rail]);
    for (let i = 0; i < railCount; i++) {
      const cx = px(bbColLocalX(bbRailColForIndex(i), bbCols));
      ctx.fillRect(cx - pad / 2, cz - pad / 2, pad, pad);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the beveled matte-ivory solderless breadboard dynamically sized to `bbCols`
 * with instanced dark square tie-point sockets and power rail stripes.
 */
export function createBreadboardModel3D(
  maxAnisotropy: number,
  bbCols = getBbCols(),
): BreadboardModelHandle {
  const localDisposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    localDisposables.push(res);
    return res;
  };

  const bbWidth = getBbWidth(bbCols);
  const railCount = getBbRailHoleCount(bbCols);
  const bbGroup = new THREE.Group();
  bbGroup.position.set(BB_LEFT_X + bbWidth / 2, 0, BB_POS.z);

  // Deep Grounding Contact Shadows directly underneath the breadboard rim
  const contactTex = track(createContactShadowTexture());
  const contactPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(bbWidth + 1.5, BB_D + 1.5)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      }),
    ),
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.008;
  bbGroup.add(contactPlane);

  const rimShadowPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(bbWidth + 0.45, BB_D + 0.45)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    ),
  );
  rimShadowPlane.rotation.x = -Math.PI / 2;
  rimShadowPlane.position.y = 0.011;
  bbGroup.add(rimShadowPlane);

  // Beveled Rounded-Corner Matte-Ivory Body (#CFC9BC)
  const hw = bbWidth / 2;
  const hd = BB_D / 2;
  const r = 0.16;
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-hw + r, -hd);
  bodyShape.lineTo(hw - r, -hd);
  bodyShape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  bodyShape.lineTo(hw, hd - r);
  bodyShape.quadraticCurveTo(hw, hd, hw - r, hd);
  bodyShape.lineTo(-hw + r, hd);
  bodyShape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  bodyShape.lineTo(-hw, -hd + r);
  bodyShape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const bevelSize = 0.04;
  const extrudeDepth = BB_TOP_Y - bevelSize * 2;
  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: bevelSize,
      bevelSize,
      bevelSegments: 3,
    }),
  );
  bodyGeo.rotateX(-Math.PI / 2);

  // Map top-face planar UVs cleanly to the breadboard texture
  const posAttr = bodyGeo.attributes.position;
  const uvAttr = bodyGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    uvAttr.setXY(i, (vx + bbWidth / 2) / bbWidth, 1 - (vz + BB_D / 2) / BB_D);
  }
  uvAttr.needsUpdate = true;
  bodyGeo.computeVertexNormals();

  const topTex = track(createBreadboardTopTexture(maxAnisotropy, bbCols));
  const topMat = track(
    new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
  );
  const sideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbab4a8,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.14,
    }),
  );

  const bodyMesh = new THREE.Mesh(bodyGeo, [topMat, sideMat]);
  bodyMesh.position.y = bevelSize;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bbGroup.add(bodyMesh);

  // Authentic molded ABS side interlock dovetail tabs on breadboard perimeter
  const tabGeoZ = track(new THREE.BoxGeometry(0.46, BB_TOP_Y * 0.72, 0.14));
  [-bbWidth * 0.26, bbWidth * 0.26].forEach((tx) => {
    const tab = new THREE.Mesh(tabGeoZ, sideMat);
    tab.position.set(tx, BB_TOP_Y * 0.42, -BB_D / 2 - 0.06);
    tab.castShadow = true;
    bbGroup.add(tab);
  });
  const tabGeoX = track(new THREE.BoxGeometry(0.14, BB_TOP_Y * 0.72, 0.46));
  const endTab = new THREE.Mesh(tabGeoX, sideMat);
  endTab.position.set(bbWidth / 2 + 0.06, BB_TOP_Y * 0.42, 0);
  endTab.castShadow = true;
  bbGroup.add(endTab);

  // Subtle recessed matte center DIP channel strip for real depth
  const ravineGeo = track(new THREE.BoxGeometry(bbWidth - 0.68, 0.025, 0.34));
  const ravineMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaba599,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.14,
    }),
  );
  const ravineMesh = new THREE.Mesh(ravineGeo, ravineMat);
  ravineMesh.position.set(0, BB_TOP_Y - 0.01, 0);
  ravineMesh.receiveShadow = true;
  bbGroup.add(ravineMesh);

  // Instanced Deep Dark Square Tie-Point Sockets (#14181D) + Subtle Satin Contact Clips
  const holeCount = bbCols * 10 + 4 * railCount;
  const holeGeo = track(new THREE.BoxGeometry(0.118, 0.032, 0.118));
  const holeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14181d,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const holeInst = new THREE.InstancedMesh(holeGeo, holeMat, holeCount);
  holeInst.receiveShadow = true;

  const clipGeo = track(new THREE.BoxGeometry(0.055, 0.01, 0.036));
  const clipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8c96a3,
      metalness: 0.6,
      roughness: 0.45,
      envMapIntensity: 0.4,
    }),
  );
  const clipInst = new THREE.InstancedMesh(clipGeo, clipMat, holeCount);

  const dummy = new THREE.Object3D();
  let idx = 0;

  // Main Strip Holes (a-j x bbCols)
  for (let col = 0; col < bbCols; col++) {
    const lx = bbColLocalX(col, bbCols);
    BB_ROWS.forEach((row) => {
      const lz = BB_LOCAL_Z[row];
      dummy.position.set(lx, BB_TOP_Y - 0.008, lz);
      dummy.updateMatrix();
      holeInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, BB_TOP_Y - 0.002, lz);
      dummy.updateMatrix();
      clipInst.setMatrixAt(idx, dummy.matrix);
      idx++;
    });
  }

  // Power Rail Holes (4 x railCount)
  const rails: BreadboardRail[] = ['topVcc', 'topGnd', 'botGnd', 'botVcc'];
  rails.forEach((rail) => {
    const lz = BB_LOCAL_Z[rail];
    for (let i = 0; i < railCount; i++) {
      const lx = bbColLocalX(bbRailColForIndex(i), bbCols);
      dummy.position.set(lx, BB_TOP_Y - 0.008, lz);
      dummy.updateMatrix();
      holeInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, BB_TOP_Y - 0.002, lz);
      dummy.updateMatrix();
      clipInst.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  });

  holeInst.instanceMatrix.needsUpdate = true;
  clipInst.instanceMatrix.needsUpdate = true;
  holeInst.computeBoundingSphere();
  clipInst.computeBoundingSphere();

  bbGroup.add(holeInst);
  bbGroup.add(clipInst);

  // Faint cyan valid-row highlight strips (a..j) for drag-snap & tie-point hover feedback
  const rowHighlightGeo = track(new THREE.PlaneGeometry(bbWidth - 0.76, 0.21));
  rowHighlightGeo.rotateX(-Math.PI / 2);
  const rowHighlights = new Map<BreadboardRow, THREE.MeshBasicMaterial>();
  BB_ROWS.forEach((row) => {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(rowHighlightGeo, mat);
    mesh.position.set(0, BB_TOP_Y + 0.005, BB_LOCAL_Z[row]);
    mesh.renderOrder = 3;
    mesh.visible = false;
    (mesh as unknown as { _rowMat: THREE.MeshBasicMaterial })._rowMat = mat;
    bbGroup.add(mesh);
    rowHighlights.set(row, mat);
  });

  // Hovered 5-hole vertical terminal strip highlight (shows electrically connected tie-points)
  const stripMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const stripMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.22, 1.18)).rotateX(-Math.PI / 2),
    stripMat,
  );
  stripMesh.position.set(0, BB_TOP_Y + 0.006, 0);
  stripMesh.visible = false;
  stripMesh.renderOrder = 4;
  bbGroup.add(stripMesh);

  // Up to 4 exact tie-point pin snap rings shown during grid-snapping drag
  const pinRingGeo = track(new THREE.RingGeometry(0.085, 0.135, 24));
  pinRingGeo.rotateX(-Math.PI / 2);
  const pinRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const pinRings: THREE.Mesh[] = Array.from({ length: 4 }, () => {
    const ring = new THREE.Mesh(pinRingGeo, pinRingMat);
    ring.visible = false;
    ring.renderOrder = 5;
    bbGroup.add(ring);
    return ring;
  });

  // Hovered horizontal power rail highlight strip (+5V / -GND)
  const railHighlightMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const railHighlightMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(bbWidth - 0.76, 0.22)).rotateX(-Math.PI / 2),
    railHighlightMat,
  );
  railHighlightMesh.position.set(0, BB_TOP_Y + 0.006, 0);
  railHighlightMesh.visible = false;
  railHighlightMesh.renderOrder = 4;
  bbGroup.add(railHighlightMesh);

  // Track row meshes to toggle visibility cleanly
  const rowMeshes = new Map<BreadboardRow, THREE.Mesh>();
  bbGroup.children.forEach((child) => {
    if (child instanceof THREE.Mesh && (child as unknown as { _rowMat?: THREE.MeshBasicMaterial })._rowMat) {
      const entry = Array.from(rowHighlights.entries()).find(
        ([, m]) => m === (child as unknown as { _rowMat?: THREE.MeshBasicMaterial })._rowMat,
      );
      if (entry) rowMeshes.set(entry[0], child);
    }
  });

  const groupCenterX = BB_LEFT_X + bbWidth / 2;

  return {
    group: bbGroup,
    rayTargets: [bodyMesh, ravineMesh],
    dispose: () => {
      localDisposables.forEach((d) => d.dispose());
    },
    setRowHighlightState: ({
      validRows,
      activeRows,
      hoveredStrip,
      powerRailHighlight,
      snapPinPositions,
    }) => {
      const validSet = new Set(validRows);
      const activeSet = new Set(activeRows);
      BB_ROWS.forEach((row) => {
        const mat = rowHighlights.get(row)!;
        const mesh = rowMeshes.get(row)!;
        if (activeSet.has(row)) {
          mat.opacity = 0.28;
          mesh.visible = true;
        } else if (validSet.has(row)) {
          mat.opacity = 0.12;
          mesh.visible = true;
        } else {
          mesh.visible = false;
        }
      });

      if (hoveredStrip) {
        stripMesh.position.set(
          bbColLocalX(hoveredStrip.col, bbCols),
          BB_TOP_Y + 0.006,
          hoveredStrip.half === 'top' ? -0.908 : 0.908,
        );
        stripMesh.visible = true;
      } else {
        stripMesh.visible = false;
      }

      if (powerRailHighlight) {
        railHighlightMesh.position.set(0, BB_TOP_Y + 0.006, BB_LOCAL_Z[powerRailHighlight]);
        railHighlightMat.color.setHex(
          powerRailHighlight.includes('Vcc') ? 0xef4444 : 0x38bdf8,
        );
        railHighlightMesh.visible = true;
      } else {
        railHighlightMesh.visible = false;
      }

      const pins = snapPinPositions ?? [];
      pinRings.forEach((ring, i) => {
        if (i < pins.length) {
          ring.position.set(pins[i].x - groupCenterX, BB_TOP_Y + 0.009, pins[i].z - BB_POS.z);
          ring.visible = true;
        } else {
          ring.visible = false;
        }
      });
    },
  };
}
