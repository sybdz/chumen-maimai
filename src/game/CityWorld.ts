import * as THREE from 'three';
import type { LoadedAssets } from './AssetLoader';
import { CITY_GRID } from './config';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  cameraBlock?: boolean;
  physicsStatic?: boolean;
  disabled?: boolean;
  buildingId?: number;
}

export interface MinimapBlock {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'building' | 'home' | 'mall' | 'park' | 'plaza';
  destroyed?: boolean;
}

export interface OpenableWall {
  id: string;
  label: string;
  pivot: THREE.Group;
  interactPos: THREE.Vector3;
  collider: ColliderBox;
  isOpen: boolean;
  openAngle: number;
  targetAngle: number;
  openSwingAngle: number;
}

export interface DestructibleBuilding {
  id: number;
  kind: 'resA' | 'resB' | 'comA' | 'comB';
  mesh: THREE.Group;
  x: number;
  z: number;
  hx: number;
  hz: number;
  height: number;
  wallColor: number;
  windowColor: number;
  collider: ColliderBox;
  minimapBlock: MinimapBlock;
  intact: boolean;
}

export interface BuiltCityWorld {
  group: THREE.Group;
  colliders: ColliderBox[];
  sidewalkSlabs: ColliderBox[];
  minimapBlocks: MinimapBlock[];
  maimaiTargets: THREE.Vector3[];
  homeSealedDoorPos: THREE.Vector3;
  openableWalls: OpenableWall[];
  destructibleBuildings: DestructibleBuilding[];
  openWall: (wall: OpenableWall) => boolean;
  destroyBuilding: (b: DestructibleBuilding) => boolean;
  resetForDay: () => void;
  updateAnimations: (dt: number) => void;
  getGroundHeight: (x: number, z: number, refY: number) => number;
  isMaggotSpawnBlocked: (x: number, z: number, refY?: number) => boolean;
  isInsideHome2F: (x: number, z: number, y: number) => boolean;
  isOutsideHome: (x: number, z: number) => boolean;
  isInsideMall: (x: number, z: number) => boolean;
  isInsideArcade: (x: number, z: number) => boolean;
  isIndoors: (x: number, z: number) => boolean;
  raycastCamera: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number;
  dispose: () => void;
}

function makeRng(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function createSignTexture(
  text: string,
  subtext: string,
  bgHex: string,
  fgHex: string,
  accentHex?: string,
  w = 512,
  h = 160
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);

  if (accentHex) {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 14, w, 14);
  }

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${subtext ? Math.round(h * 0.34) : Math.round(h * 0.42)}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(text, w * 0.5, subtext ? h * 0.41 : h * 0.52);

  if (subtext) {
    ctx.font = `600 ${Math.round(h * 0.19)}px "Noto Sans SC", system-ui, sans-serif`;
    ctx.globalAlpha = 0.88;
    ctx.fillText(subtext, w * 0.5, h * 0.76);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createFrontDoorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  // Plain residential wooden door
  ctx.fillStyle = '#6d4c36';
  ctx.fillRect(0, 0, 256, 384);

  // Outer door stile border
  ctx.strokeStyle = '#533725';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 364);

  // Upper & lower recessed door panels
  ctx.fillStyle = '#61422e';
  ctx.fillRect(36, 34, 184, 140);
  ctx.fillRect(36, 204, 184, 146);
  ctx.strokeStyle = '#4b3121';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 34, 184, 140);
  ctx.strokeRect(36, 204, 184, 146);

  // Subtle inner panel bevel
  ctx.strokeStyle = 'rgba(255, 235, 210, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 40, 172, 128);
  ctx.strokeRect(42, 210, 172, 134);

  // Small peephole
  ctx.beginPath();
  ctx.arc(128, 114, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#2b241f';
  ctx.fill();
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Simple metallic door handle & lock plate
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(204, 186, 16, 44);
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(184, 198, 30, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawManholeCover(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  // Recessed concrete collar
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#45484d';
  ctx.fill();

  // Cast-iron lid
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#2a2d32';
  ctx.fill();
  ctx.strokeStyle = '#1c1e22';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner concentric ring & cross hatch
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90, 96, 106, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(72, 76, 84, 0.55)';
  ctx.lineWidth = 1.2;
  for (let d = -r * 0.55; d <= r * 0.55; d += 5) {
    ctx.beginPath();
    ctx.moveTo(cx + d, cy - r * 0.55);
    ctx.lineTo(cx + d, cy + r * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.55, cy + d);
    ctx.lineTo(cx + r * 0.55, cy + d);
    ctx.stroke();
  }
  ctx.restore();
}

function createRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(104729);

  // Grounded weathered urban asphalt base
  ctx.fillStyle = '#363a40';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle darkened wheel-track ruts along the 4 traffic lanes
  const laneCenters = [72, 188, 324, 440];
  for (const lx of laneCenters) {
    for (const offset of [-16, 16]) {
      const grad = ctx.createLinearGradient(lx + offset - 14, 0, lx + offset + 14, 0);
      grad.addColorStop(0, 'rgba(20, 22, 26, 0)');
      grad.addColorStop(0.5, 'rgba(20, 22, 26, 0.16)');
      grad.addColorStop(1, 'rgba(20, 22, 26, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(lx + offset - 14, 0, 28, 512);
    }
  }

  // Fine mineral asphalt aggregate grain
  for (let i = 0; i < 9500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 42 + Math.floor(rng() * 30);
    const tint = Math.floor(rng() * 4);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + tint})`;
    ctx.fillRect(x, y, rng() > 0.7 ? 2 : 1.4, rng() > 0.7 ? 2 : 1.4);
  }

  // Subtle asphalt tar repair patch & hairline crack
  ctx.fillStyle = 'rgba(32, 35, 40, 0.42)';
  ctx.fillRect(310, 148, 58, 86);
  ctx.strokeStyle = 'rgba(18, 20, 24, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(86, 60);
  ctx.lineTo(104, 118);
  ctx.lineTo(95, 178);
  ctx.lineTo(116, 234);
  ctx.stroke();

  // Cast-iron manhole cover in outer lane
  drawManholeCover(ctx, 412, 344, 15);

  // Gutter dust accumulation along curb edges
  const leftGutter = ctx.createLinearGradient(0, 0, 24, 0);
  leftGutter.addColorStop(0, 'rgba(125, 122, 116, 0.22)');
  leftGutter.addColorStop(1, 'rgba(125, 122, 116, 0)');
  ctx.fillStyle = leftGutter;
  ctx.fillRect(0, 0, 24, 512);

  const rightGutter = ctx.createLinearGradient(488, 0, 512, 0);
  rightGutter.addColorStop(0, 'rgba(125, 122, 116, 0)');
  rightGutter.addColorStop(1, 'rgba(125, 122, 116, 0.22)');
  ctx.fillStyle = rightGutter;
  ctx.fillRect(488, 0, 24, 512);

  // Slightly weathered off-white edge lines
  ctx.fillStyle = 'rgba(218, 222, 226, 0.68)';
  ctx.fillRect(11, 0, 6, 512);
  ctx.fillRect(495, 0, 6, 512);

  // Grounded ochre-yellow double center line (non-neon)
  ctx.fillStyle = 'rgba(205, 164, 66, 0.84)';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed lane dividers
  ctx.fillStyle = 'rgba(218, 222, 226, 0.60)';
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(128, y, 5, 66);
    ctx.fillRect(379, y, 5, 66);
  }

  // Subtle tire wear speckles over paint lines so paint looks lived-in
  for (let i = 0; i < 650; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    ctx.fillStyle = 'rgba(54, 58, 64, 0.45)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createIntersectionTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(20831);

  ctx.fillStyle = '#34383e';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6800; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 42 + Math.floor(rng() * 28);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  // Weathered Chinese zebra crosswalks (斑马线) + stop lines on all 4 road approaches
  // Pad is 22.4m x 22.4m; inner road intersection is 16m x 16m (px 73..439), outer 0..73 & 439..512 are crosswalk zones
  ctx.fillStyle = 'rgba(216, 220, 224, 0.66)';
  // North & South crosswalks (stripes running N-S across road width px 84..428)
  for (let x = 86; x <= 414; x += 26) {
    ctx.fillRect(x, 10, 13, 52);
    ctx.fillRect(x, 450, 13, 52);
  }
  // West & East crosswalks (stripes running E-W across road width px 84..428)
  for (let y = 86; y <= 414; y += 26) {
    ctx.fillRect(10, y, 52, 13);
    ctx.fillRect(450, y, 52, 13);
  }
  // Stop lines just outside crosswalks
  ctx.fillStyle = 'rgba(216, 220, 224, 0.56)';
  ctx.fillRect(256, 2, 174, 4);
  ctx.fillRect(82, 506, 174, 4);
  ctx.fillRect(2, 82, 4, 174);
  ctx.fillRect(506, 256, 4, 174);

  // Subtle tire wear over crosswalk paint
  for (let i = 0; i < 900; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    ctx.fillStyle = 'rgba(52, 56, 62, 0.36)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Chaotic tire skid marks in lawless intersections
  ctx.strokeStyle = 'rgba(18, 20, 24, 0.48)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 118, 0.3, 2.35);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 256, 102, 0.35, 2.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(272, 242, 126, 3.3, 5.1);
  ctx.stroke();

  // Central utility manhole
  drawManholeCover(ctx, 226, 282, 13);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSidewalkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(7717);

  ctx.fillStyle = '#9a9d9f';
  ctx.fillRect(0, 0, 256, 256);

  // Per-tile muted concrete paver variation (Chinese municipal permeable brick style)
  const tile = 64;
  for (let gx = 0; gx < 256; gx += tile) {
    for (let gy = 0; gy < 256; gy += tile) {
      const shade = 148 + Math.floor((rng() - 0.5) * 18);
      const warm = Math.floor((rng() - 0.4) * 6);
      ctx.fillStyle = `rgb(${shade + warm},${shade},${shade - Math.floor(warm * 0.4)})`;
      ctx.fillRect(gx + 1, gy + 1, tile - 2, tile - 2);

      // Subtle inner paver sub-joint
      ctx.strokeStyle = 'rgba(110, 114, 118, 0.38)';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx + 3, gy + 3, tile - 6, tile - 6);
    }
  }

  // Crisp mortar joints & curbstone seams
  ctx.strokeStyle = '#787c81';
  ctx.lineWidth = 2.5;
  for (let i = 0; i <= 256; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Fine stone aggregate grain & subtle weathering stains
  for (let i = 0; i < 1600; i++) {
    const v = 132 + Math.floor(rng() * 40);
    ctx.fillStyle = `rgba(${v},${v},${v + 2},0.45)`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b48a5c';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#a87d50' : '#bc9264';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = '#845f39';
    ctx.fillRect(0, y + 30, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTileTexture(base = '#dedad2', line = '#bbb5aa'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rng = makeRng(4409);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stone/granite per-tile variation
  for (let gx = 0; gx < 256; gx += 64) {
    for (let gy = 0; gy < 256; gy += 64) {
      const alpha = (rng() - 0.5) * 0.08;
      ctx.fillStyle = alpha > 0 ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(40,38,34,${(-alpha).toFixed(3)})`;
      ctx.fillRect(gx, gy, 64, 64);
    }
  }

  for (let i = 0; i < 900; i++) {
    const dark = rng() > 0.5;
    ctx.fillStyle = dark ? 'rgba(60,58,54,0.08)' : 'rgba(255,255,255,0.10)';
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createArcadeCarpetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1d2e';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(244, 114, 182, 0.28)';
  for (let x = 32; x < 256; x += 64) {
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BUILDING_PALETTE: Record<'resA' | 'resB' | 'comA' | 'comB', { wall: number; win: number }> = {
  resA: { wall: 0xcab69b, win: 0x3b4d5e },
  resB: { wall: 0xc2c6cc, win: 0x3a4a5c },
  comA: { wall: 0xb8967c, win: 0x31495e },
  comB: { wall: 0x7e94ab, win: 0x1e344a },
};

export class CityWorldBuilder {
  public build(assets: LoadedAssets): BuiltCityWorld {
    const group = new THREE.Group();
    const disposables: { dispose: () => void }[] = [];
    const colliders: ColliderBox[] = [];
    const sidewalkSlabs: ColliderBox[] = [];
    const minimapBlocks: MinimapBlock[] = [];
    const openableWalls: OpenableWall[] = [];
    const destructibleBuildings: DestructibleBuilding[] = [];
    const rng = makeRng(2026);
    let nextBuildingId = 1;

    const track = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    const addBoxMesh = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      addCollider = true,
      cameraBlock = true,
      physicsStatic = true
    ): THREE.Mesh => {
      const geo = track(new THREE.BoxGeometry(w, h, d));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      if (addCollider) {
        colliders.push({
          minX: x - w * 0.5,
          maxX: x + w * 0.5,
          minY: y - h * 0.5,
          maxY: y + h * 0.5,
          minZ: z - d * 0.5,
          maxZ: z + d * 0.5,
          cameraBlock,
          physicsStatic,
        });
      }
      return mesh;
    };

    // --- Shared Materials ---
    const roadTex = track(createRoadTexture());
    const interTex = track(createIntersectionTexture());
    const swTex = track(createSidewalkTexture());
    const woodTex = track(createWoodFloorTexture());
    const mallTileTex = track(createTileTexture('#e3dfd6', '#c6bfb2'));
    const plazaStoneTex = track(createTileTexture('#c8c4bc', '#a9a49b'));
    const arcadeCarpetTex = track(createArcadeCarpetTexture());

    const mBaseGround = track(new THREE.MeshStandardMaterial({ color: 0x3e434a, roughness: 0.96 }));
    const mInter = track(new THREE.MeshStandardMaterial({ map: interTex, roughness: 0.88 }));
    const mGrass = track(new THREE.MeshStandardMaterial({ color: 0x4e6e44, roughness: 0.95 }));
    const mBlindStrip = track(new THREE.MeshStandardMaterial({ color: 0xc4a246, roughness: 0.82 }));
    const mCurb = track(new THREE.MeshStandardMaterial({ color: 0x868a90, roughness: 0.9 }));

    // --- 1. Base Earth Plane (Covers 5x5 Expanded Metropolis) ---
    const baseGeo = track(new THREE.PlaneGeometry(760, 760));
    const baseMesh = new THREE.Mesh(baseGeo, mBaseGround);
    baseMesh.rotation.x = -Math.PI / 2;
    baseMesh.position.set(0, -0.04, -80);
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // --- 2. 5x5 Road Network (NO TRAFFIC LIGHTS! Pure Free-For-All City!) ---
    const roadW = CITY_GRID.ROAD_HALF_W * 2;
    const ewSpan = 480;
    const nsSpan = 480;

    for (const rz of CITY_GRID.ROAD_ZS) {
      const tex = track(roadTex.clone());
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.round(ewSpan / 18));
      const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 }));
      const geo = track(new THREE.PlaneGeometry(roadW, ewSpan));
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.PI / 2;
      m.position.set(0, 0.0, rz);
      m.receiveShadow = true;
      group.add(m);
    }

    for (const rx of CITY_GRID.ROAD_XS) {
      const tex = track(roadTex.clone());
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.round(nsSpan / 18));
      const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 }));
      const geo = track(new THREE.PlaneGeometry(roadW, nsSpan));
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(rx, 0.005, -80);
      m.receiveShadow = true;
      group.add(m);
    }

    // 25 Lawless intersection pads with weathered crosswalks & tire skid marks
    const interGeo = track(new THREE.PlaneGeometry(22.4, 22.4));
    for (const ix of CITY_GRID.ROAD_XS) {
      for (const iz of CITY_GRID.ROAD_ZS) {
        const pad = new THREE.Mesh(interGeo, mInter);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(ix, 0.015, iz);
        pad.receiveShadow = true;
        group.add(pad);
      }
    }

    // --- 3. Raised City Block Platforms & Sidewalks (6x6 Grid) ---
    const addSidewalkBlock = (
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      style: 'normal' | 'park' | 'cbd' = 'normal'
    ) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      const baseTex = style === 'cbd' ? plazaStoneTex : swTex;
      const tex = track(baseTex.clone());
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(d / 4)));
      const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: style === 'cbd' ? 0.82 : 0.90 }));

      const geo = track(new THREE.BoxGeometry(w, CITY_GRID.SIDEWALK_Y, d));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, CITY_GRID.SIDEWALK_Y * 0.5, cz);
      mesh.receiveShadow = true;
      group.add(mesh);

      const stripInset = 1.1;
      if (w > 12 && d > 12) {
        const sTop = new THREE.Mesh(track(new THREE.PlaneGeometry(w - 3.6, 0.34)), mBlindStrip);
        sTop.rotation.x = -Math.PI / 2;
        sTop.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.006, minZ + stripInset);
        group.add(sTop);

        const sBot = new THREE.Mesh(track(new THREE.PlaneGeometry(w - 3.6, 0.34)), mBlindStrip);
        sBot.rotation.x = -Math.PI / 2;
        sBot.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.006, maxZ - stripInset);
        group.add(sBot);
      }

      sidewalkSlabs.push({
        minX,
        maxX,
        minY: 0,
        maxY: CITY_GRID.SIDEWALK_Y,
        minZ,
        maxZ,
        cameraBlock: false,
        physicsStatic: true,
      });

      if (style === 'park') {
        const lawnW = w - 8.4;
        const lawnD = d - 8.4;
        const lawnGeo = track(new THREE.PlaneGeometry(lawnW, lawnD));
        const lawn = new THREE.Mesh(lawnGeo, mGrass);
        lawn.rotation.x = -Math.PI / 2;
        lawn.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.012, cz);
        lawn.receiveShadow = true;
        group.add(lawn);

        const pTex = track(plazaStoneTex.clone());
        pTex.needsUpdate = true;
        pTex.repeat.set(2, 12);
        const pathMat = track(new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.86 }));
        const p1 = new THREE.Mesh(track(new THREE.PlaneGeometry(4.6, lawnD + 1.2)), pathMat);
        p1.rotation.x = -Math.PI / 2;
        p1.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.018, cz);
        p1.receiveShadow = true;
        group.add(p1);

        const p2 = new THREE.Mesh(track(new THREE.PlaneGeometry(lawnW + 1.2, 4.6)), pathMat);
        p2.rotation.x = -Math.PI / 2;
        p2.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.018, cz);
        p2.receiveShadow = true;
        group.add(p2);

        const pDiag = new THREE.Mesh(track(new THREE.PlaneGeometry(3.8, lawnW * 1.32)), pathMat);
        pDiag.rotation.x = -Math.PI / 2;
        pDiag.rotation.z = -Math.PI / 4;
        pDiag.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.019, cz);
        pDiag.receiveShadow = true;
        group.add(pDiag);

        // Low granite curb around central pavilion plaza
        const centerPlaza = new THREE.Mesh(track(new THREE.CylinderGeometry(8.2, 8.4, 0.04, 24)), mCurb);
        centerPlaza.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.02, cz);
        centerPlaza.receiveShadow = true;
        group.add(centerPlaza);

        minimapBlocks.push({ minX: minX + 4, maxX: maxX - 4, minZ: minZ + 4, maxZ: maxZ - 4, kind: 'park' });
      }
    };

    const xRanges: [number, number][] = [
      [-212, -160],
      [-144, -84],
      [-68, -8],
      [8, 68],
      [84, 144],
      [160, 212],
    ];
    const zRanges: [number, number][] = [
      [84, 134],
      [8, 68],
      [-68, -8],
      [-144, -84],
      [-220, -160],
      [-294, -236],
    ];

    for (let xi = 0; xi < xRanges.length; xi++) {
      for (let zi = 0; zi < zRanges.length; zi++) {
        const [x0, x1] = xRanges[xi];
        const [z0, z1] = zRanges[zi];
        const isCentralPark = xi === 3 && zi === 2;
        const isEastPark = xi === 4 && zi === 3;
        const isCbd = zi >= 4 && xi >= 1 && xi <= 4;
        addSidewalkBlock(x0, x1, z0, z1, isCentralPark || isEastPark ? 'park' : isCbd ? 'cbd' : 'normal');
      }
    }

    // --- 4. PROTAGONIST'S WALKABLE 2-STORY HOME (100% Preserved!) ---
    this.buildWalkableHome(group, assets, addBoxMesh, track, woodTex, colliders, openableWalls, minimapBlocks);

    // --- 5. OPEN LOT NEXT TO HOME ---
    this.buildOpenPlaza(group, track, minimapBlocks);

    // --- 6. GRAND SHOPPING MALL & ARCADE HALL (North Block Z: -278..-242) ---
    this.buildShoppingMallAndArcade(group, assets, addBoxMesh, track, mallTileTex, arcadeCarpetTex, minimapBlocks);

    // --- 7. POPULATE DESTRUCTIBLE CITY BUILDINGS & STREET PROPS ---
    const placeBuilding = (
      kind: 'resA' | 'resB' | 'comA' | 'comB',
      x: number,
      z: number,
      rotY: number,
      halfW: number,
      halfD: number,
      height: number,
      scaleY = 1.0
    ) => {
      const tpl = assets.buildings[kind];
      const b = tpl.clone(true);
      b.position.set(x, CITY_GRID.SIDEWALK_Y, z);
      b.rotation.y = rotY;
      b.scale.set(1, scaleY, 1);
      group.add(b);

      const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
      const hx = isRotated ? halfD : halfW;
      const hz = isRotated ? halfW : halfD;
      const id = nextBuildingId++;

      const collider: ColliderBox = {
        minX: x - hx,
        maxX: x + hx,
        minY: CITY_GRID.SIDEWALK_Y,
        maxY: CITY_GRID.SIDEWALK_Y + height * scaleY,
        minZ: z - hz,
        maxZ: z + hz,
        cameraBlock: true,
        physicsStatic: true,
        disabled: false,
        buildingId: id,
      };
      colliders.push(collider);

      const minimapBlock: MinimapBlock = {
        minX: x - hx,
        maxX: x + hx,
        minZ: z - hz,
        maxZ: z + hz,
        kind: 'building',
        destroyed: false,
      };
      minimapBlocks.push(minimapBlock);

      const pal = BUILDING_PALETTE[kind];
      destructibleBuildings.push({
        id,
        kind,
        mesh: b,
        x,
        z,
        hx,
        hz,
        height: height * scaleY,
        wallColor: pal.wall,
        windowColor: pal.win,
        collider,
        minimapBlock,
        intact: true,
      });
    };

    const placeProp = (tpl: THREE.Group, x: number, z: number, rotY: number, radius = 0, height = 2.0, scale = 1.0) => {
      const p = tpl.clone(true);
      p.position.set(x, CITY_GRID.SIDEWALK_Y, z);
      p.rotation.y = rotY;
      if (scale !== 1.0) p.scale.setScalar(scale);
      group.add(p);
      if (radius > 0) {
        colliders.push({
          minX: x - radius,
          maxX: x + radius,
          minY: CITY_GRID.SIDEWALK_Y,
          maxY: CITY_GRID.SIDEWALK_Y + height,
          minZ: z - radius,
          maxZ: z + radius,
          cameraBlock: false,
          physicsStatic: true,
        });
      }
    };

    const populatePark = (cx: number, cz: number) => {
      placeProp(assets.parkPavilion, cx, cz, 0, 2.2, 4.5);
      const offsets: [number, number][] = [
        [-20, 20], [-12, 22], [14, 21], [21, 16],
        [-21, -18], [-13, -21], [15, -20], [22, -14],
        [-16, 7], [16, -6], [-8, -11], [10, 12],
      ];
      for (const [ox, oz] of offsets) {
        placeProp(assets.tree, cx + ox, cz + oz, rng() * 6.28, 0.65, 3.8, 0.92 + rng() * 0.28);
      }
      const benchOffsets: [number, number, number][] = [
        [-5, 10, 0], [5, 10, 0], [-5, -10, Math.PI], [5, -10, Math.PI],
        [-10, 0, Math.PI / 2], [10, 0, -Math.PI / 2],
      ];
      for (const [ox, oz, brot] of benchOffsets) {
        placeProp(assets.bench, cx + ox, cz + oz, brot, 0.65, 0.9);
      }
    };

    // =========================================================================
    // A. CORE CENTRAL STRIP (xi = 2, 3) — Home, Parks, Commercial & Core CBD
    // =========================================================================

    // (xi=2, zi=1) Home Block (X: -68..-8, Z: 8..68) — Home & BBQ Plaza preserved!
    placeBuilding('resA', -60, 22, Math.PI, 7.6, 5.4, 19.5, 0.92);
    placeBuilding('resA', -55, 48, Math.PI, 7.6, 5.4, 19.5, 1.0);
    placeBuilding('resB', -26, 48, Math.PI, 8.2, 6.2, 28.0, 0.86);
    placeProp(assets.tree, -42, 44, 0.7, 0.65, 3.6);
    placeProp(assets.tree, -40, 58, 2.1, 0.65, 3.6);
    placeProp(assets.bench, -41, 52, Math.PI / 2, 0.65, 0.9);

    // (xi=3, zi=1) SE-South Old Residential + Street-Front Shops (X: 8..68, Z: 8..68)
    placeBuilding('comA', 24, 21, Math.PI, 9.2, 6.2, 21.0, 0.95);
    placeBuilding('resA', 52, 21, Math.PI, 7.6, 5.4, 19.5, 1.05);
    placeBuilding('resB', 24, 50, 0, 8.2, 6.2, 28.0, 0.96);
    placeBuilding('resA', 52, 50, 0, 7.6, 5.4, 19.5, 0.95);
    placeProp(assets.tree, 38, 35, 1.1, 0.65, 3.6);
    placeProp(assets.bench, 38, 40, 0, 0.65, 0.9);
    placeProp(assets.scooter, 14, 34, Math.PI / 2, 0.45, 1.0);

    // (xi=2, zi=2) Mid-West Mixed Residential & Street Shops (X: -68..-8, Z: -68..-8)
    placeBuilding('resA', -53, -22, 0, 7.6, 5.4, 19.5, 1.0);
    placeBuilding('comA', -24, -22, 0, 9.2, 6.2, 21.0, 0.92);
    placeBuilding('resB', -53, -52, Math.PI, 8.2, 6.2, 28.0, 0.92);
    placeBuilding('comA', -24, -52, Math.PI, 9.2, 6.2, 21.0, 1.04);
    placeProp(assets.bench, -38, -36, 0, 0.7, 0.9);
    placeProp(assets.tree, -44, -37, 0.4, 0.7, 3.5);
    placeProp(assets.tree, -32, -37, 1.8, 0.7, 3.5);
    placeProp(assets.scooter, -14, -33, -Math.PI / 2, 0.45, 1.0);

    // (xi=3, zi=2) Central City Park (X: 8..68, Z: -68..-8)
    populatePark(38, -38);

    // (xi=2, zi=3) Mid-North West Commercial (X: -68..-8, Z: -144..-84)
    placeBuilding('comB', -52, -100, 0, 8.4, 7.2, 36.0, 0.95);
    placeBuilding('comA', -24, -99, 0, 9.2, 6.2, 21.0, 1.05);
    placeBuilding('comB', -52, -128, Math.PI, 8.4, 7.2, 36.0, 1.04);
    placeBuilding('resB', -24, -128, Math.PI, 8.2, 6.2, 28.0, 1.0);
    placeProp(assets.tree, -38, -114, 0.9, 0.65, 3.6);
    placeProp(assets.bench, -38, -110, 0, 0.65, 0.9);

    // (xi=3, zi=3) Mid-North East Commercial Promenade (X: 8..68, Z: -144..-84)
    placeBuilding('comB', 20, -100, Math.PI / 2, 8.4, 7.2, 36.0, 0.88);
    placeBuilding('comA', 56, -100, -Math.PI / 2, 9.2, 6.2, 21.0, 1.0);
    placeBuilding('comA', 20, -129, Math.PI / 2, 9.2, 6.2, 21.0, 0.95);
    placeBuilding('comB', 56, -129, -Math.PI / 2, 8.4, 7.2, 36.0, 1.02);
    for (const pz of [-96, -110, -124, -136]) {
      placeProp(assets.tree, 33, pz, rng() * 6.28, 0.65, 3.6);
      placeProp(assets.tree, 43, pz, rng() * 6.28, 0.65, 3.6);
    }
    placeProp(assets.bench, 34, -103, Math.PI / 2, 0.6, 0.9);
    placeProp(assets.bench, 42, -117, -Math.PI / 2, 0.6, 0.9);

    // (xi=2, zi=4) NEW Core CBD West Skyscrapers (X: -68..-8, Z: -220..-160) — 26m~38m!
    placeBuilding('comB', -52, -176, 0, 8.4, 7.2, 36.0, 0.94);       // 33.8m
    placeBuilding('comB', -24, -176, 0, 8.4, 7.2, 36.0, 1.05);       // 37.8m
    placeBuilding('comB', -52, -204, Math.PI, 8.4, 7.2, 36.0, 1.02); // 36.7m
    placeBuilding('resB', -24, -204, Math.PI, 8.2, 6.2, 28.0, 1.0);  // 28.0m
    placeProp(assets.tree, -38, -190, 0.5, 0.65, 3.6);
    placeProp(assets.bench, -34, -190, -Math.PI / 2, 0.65, 0.9);
    placeProp(assets.scooter, -14, -186, -Math.PI / 2, 0.45, 1.0);

    // (xi=3, zi=4) NEW Core CBD East Mall Boulevard Skyscrapers (X: 8..68, Z: -220..-160) — 24m~38m!
    placeBuilding('comB', 20, -176, Math.PI / 2, 8.4, 7.2, 36.0, 1.04);  // 37.4m
    placeBuilding('comB', 56, -176, -Math.PI / 2, 8.4, 7.2, 36.0, 0.90); // 32.4m
    placeBuilding('comB', 20, -204, Math.PI / 2, 8.4, 7.2, 36.0, 0.96);  // 34.6m
    placeBuilding('comB', 56, -204, -Math.PI / 2, 8.4, 7.2, 36.0, 1.06); // 38.2m
    for (const pz of [-170, -184, -198, -212]) {
      placeProp(assets.tree, 33, pz, rng() * 6.28, 0.65, 3.6);
      placeProp(assets.tree, 43, pz, rng() * 6.28, 0.65, 3.6);
    }
    placeProp(assets.bench, 34, -178, Math.PI / 2, 0.6, 0.9);
    placeProp(assets.bench, 42, -192, -Math.PI / 2, 0.6, 0.9);
    placeProp(assets.bench, 34, -206, Math.PI / 2, 0.6, 0.9);

    // =========================================================================
    // B. WEST WING (xi = 1, X: -144..-84) — Old Residential -> Shops -> West CBD
    // =========================================================================

    // (xi=1, zi=1) West Old Residential Compound (Z: 8..68)
    placeBuilding('resA', -128, 22, Math.PI, 7.6, 5.4, 19.5, 0.95);
    placeBuilding('resA', -100, 22, Math.PI, 7.6, 5.4, 19.5, 1.02);
    placeBuilding('resB', -128, 50, 0, 8.2, 6.2, 28.0, 0.92);
    placeBuilding('resA', -100, 50, 0, 7.6, 5.4, 19.5, 0.96);
    placeProp(assets.tree, -114, 36, 1.2, 0.65, 3.6);
    placeProp(assets.bench, -114, 41, 0, 0.65, 0.9);
    placeProp(assets.scooter, -90, 34, -Math.PI / 2, 0.45, 1.0);

    // (xi=1, zi=2) West Street Shops & Community Courtyard (Z: -68..-8)
    placeBuilding('comA', -128, -22, 0, 9.2, 6.2, 21.0, 0.94);
    placeBuilding('resA', -100, -22, 0, 7.6, 5.4, 19.5, 1.0);
    placeBuilding('resB', -128, -52, Math.PI, 8.2, 6.2, 28.0, 0.95);
    placeBuilding('comA', -100, -52, Math.PI, 9.2, 6.2, 21.0, 0.98);
    placeProp(assets.tree, -118, -37, 0.6, 0.65, 3.6);
    placeProp(assets.tree, -108, -37, 2.3, 0.65, 3.6);
    placeProp(assets.bench, -113, -34, 0, 0.65, 0.9);

    // (xi=1, zi=3) West Commercial & Office Block (Z: -144..-84)
    placeBuilding('comA', -128, -100, 0, 9.2, 6.2, 21.0, 1.04);
    placeBuilding('comB', -100, -100, 0, 8.4, 7.2, 36.0, 0.80);      // 28.8m
    placeBuilding('comB', -128, -128, Math.PI, 8.4, 7.2, 36.0, 0.92); // 33.1m
    placeBuilding('resB', -100, -128, Math.PI, 8.2, 6.2, 28.0, 0.96); // 26.9m
    placeProp(assets.scooter, -90, -114, -Math.PI / 2, 0.45, 1.0);

    // (xi=1, zi=4) West CBD Financial Towers (Z: -220..-160) — 26m~38m!
    placeBuilding('comB', -128, -176, 0, 8.4, 7.2, 36.0, 0.98);      // 35.3m
    placeBuilding('comB', -100, -176, 0, 8.4, 7.2, 36.0, 0.86);      // 31.0m
    placeBuilding('comB', -128, -204, Math.PI, 8.4, 7.2, 36.0, 1.05); // 37.8m
    placeBuilding('comB', -100, -204, Math.PI, 8.4, 7.2, 36.0, 0.92); // 33.1m
    placeProp(assets.tree, -114, -190, 1.7, 0.65, 3.6);
    placeProp(assets.bench, -114, -185, 0, 0.65, 0.9);

    // =========================================================================
    // C. EAST WING (xi = 4, X: 84..144) — Residential -> Retail -> East Park -> East CBD
    // =========================================================================

    // (xi=4, zi=1) East Residential Compound (Z: 8..68)
    placeBuilding('resA', 100, 22, Math.PI, 7.6, 5.4, 19.5, 1.0);
    placeBuilding('resB', 128, 22, Math.PI, 8.2, 6.2, 28.0, 0.88);
    placeBuilding('resA', 100, 50, 0, 7.6, 5.4, 19.5, 0.94);
    placeBuilding('resB', 128, 50, 0, 8.2, 6.2, 28.0, 0.98);
    placeProp(assets.tree, 114, 36, 0.3, 0.65, 3.6);
    placeProp(assets.scooter, 92, 36, Math.PI / 2, 0.45, 1.0);

    // (xi=4, zi=2) East Commercial Avenue & Street Shops (Z: -68..-8)
    placeBuilding('comA', 100, -22, 0, 9.2, 6.2, 21.0, 0.96);
    placeBuilding('comA', 128, -22, 0, 9.2, 6.2, 21.0, 1.06);
    placeBuilding('resB', 100, -52, Math.PI, 8.2, 6.2, 28.0, 0.94);
    placeBuilding('comB', 128, -52, Math.PI, 8.4, 7.2, 36.0, 0.78);   // 28.1m
    placeProp(assets.bench, 114, -37, 0, 0.65, 0.9);
    placeProp(assets.tree, 108, -37, 1.9, 0.65, 3.6);
    placeProp(assets.tree, 120, -37, 3.4, 0.65, 3.6);

    // (xi=4, zi=3) East Civic Park (X: 84..144, Z: -144..-84)
    populatePark(114, -114);

    // (xi=4, zi=4) East CBD Skyscraper Cluster (Z: -220..-160) — 26m~38m!
    placeBuilding('comB', 100, -176, 0, 8.4, 7.2, 36.0, 0.90);       // 32.4m
    placeBuilding('comB', 128, -176, 0, 8.4, 7.2, 36.0, 1.04);       // 37.4m
    placeBuilding('resB', 100, -204, Math.PI, 8.2, 6.2, 28.0, 1.04); // 29.1m
    placeBuilding('comB', 128, -204, Math.PI, 8.4, 7.2, 36.0, 0.96); // 34.6m
    placeProp(assets.tree, 114, -190, 2.4, 0.65, 3.6);
    placeProp(assets.scooter, 92, -188, Math.PI / 2, 0.45, 1.0);

    // =========================================================================
    // D. FAR-SOUTH RESIDENTIAL BELT (zi = 0, Z: 84..134)
    // =========================================================================
    const southCentersX = [-128, -100, -52, -24, 24, 52, 100, 128];
    southCentersX.forEach((sx, idx) => {
      const frontKind = idx % 3 === 1 ? 'comA' : 'resA';
      const backKind = idx % 2 === 0 ? 'resB' : 'resA';
      if (frontKind === 'comA') {
        placeBuilding('comA', sx, 98, Math.PI, 9.2, 6.2, 21.0, 0.92 + (idx % 3) * 0.05);
      } else {
        placeBuilding('resA', sx, 98, Math.PI, 7.6, 5.4, 19.5, 0.94 + (idx % 3) * 0.06);
      }
      if (backKind === 'resB') {
        placeBuilding('resB', sx, 122, 0, 8.2, 6.2, 28.0, 0.88 + (idx % 2) * 0.08);
      } else {
        placeBuilding('resA', sx, 122, 0, 7.6, 5.4, 19.5, 0.96);
      }
    });

    // =========================================================================
    // E. FAR-NORTH SKYLINE BELT (zi = 5, Z: -294..-236, flanking Xintiandi Mall!)
    // =========================================================================
    // (xi=1, zi=5) NW Skyline Towers
    placeBuilding('comB', -128, -252, 0, 8.4, 7.2, 36.0, 0.98);      // 35.3m
    placeBuilding('comB', -100, -252, 0, 8.4, 7.2, 36.0, 1.05);      // 37.8m
    placeBuilding('resB', -114, -278, 0, 8.2, 6.2, 28.0, 1.04);      // 29.1m
    // (xi=2, zi=5) North-Central West Towers (next to Mall!)
    placeBuilding('comB', -52, -252, 0, 8.4, 7.2, 36.0, 1.06);       // 38.2m
    placeBuilding('comA', -24, -252, 0, 9.2, 6.2, 21.0, 1.08);       // 22.7m
    placeBuilding('comB', -38, -278, 0, 8.4, 7.2, 36.0, 0.95);       // 34.2m
    // (xi=4, zi=5) North-East Towers (east of Mall!)
    placeBuilding('comB', 100, -252, 0, 8.4, 7.2, 36.0, 1.02);       // 36.7m
    placeBuilding('comB', 128, -252, 0, 8.4, 7.2, 36.0, 0.92);       // 33.1m
    placeBuilding('resB', 114, -278, 0, 8.2, 6.2, 28.0, 1.05);       // 29.4m

    // =========================================================================
    // F. OUTER WEST & EAST PERIMETER SKYLINE (xi = 0 & xi = 5, also destructible!)
    // =========================================================================
    const rimKinds: ('resA' | 'resB' | 'comA' | 'comB')[] = ['resA', 'resB', 'comA', 'comB'];
    const rimZs = [102, 50, 22, -22, -52, -100, -128, -176, -204, -252];
    for (let i = 0; i < rimZs.length; i++) {
      const rz = rimZs[i];
      const isNorth = rz <= -150;
      const kW1 = isNorth ? (i % 2 === 0 ? 'comB' : 'resB') : rimKinds[i % 4];
      const kW2 = isNorth ? 'comB' : rimKinds[(i + 2) % 4];
      const kE1 = isNorth ? (i % 2 === 0 ? 'comB' : 'comA') : rimKinds[(i + 1) % 4];
      const kE2 = isNorth ? 'comB' : rimKinds[(i + 3) % 4];

      const hFor = (k: 'resA' | 'resB' | 'comA' | 'comB') =>
        k === 'comB' ? 36.0 : k === 'resB' ? 28.0 : k === 'comA' ? 21.0 : 19.5;

      placeBuilding(kW1, -176, rz, Math.PI / 2, 8.4, 6.8, hFor(kW1), 0.85 + rng() * 0.22);
      placeBuilding(kW2, -200, rz, Math.PI / 2, 8.4, 6.8, hFor(kW2), 0.90 + rng() * 0.22);
      placeBuilding(kE1, 176, rz, -Math.PI / 2, 8.4, 6.8, hFor(kE1), 0.85 + rng() * 0.22);
      placeBuilding(kE2, 200, rz, -Math.PI / 2, 8.4, 6.8, hFor(kE2), 0.90 + rng() * 0.22);
    }

    // =========================================================================
    // G. STREETLAMPS, TREES, BUS STOPS, SHARED E-SCOOTERS & TRASH BINS (5x5 Grid)
    // =========================================================================
    const M = CITY_GRID.MALL;
    const lampXs = [-180, -130, -98, -56, -22, 22, 56, 98, 130, 180];
    const treeXs = [-132, -96, -58, 20, 56, 96, 132];

    for (const rz of CITY_GRID.ROAD_ZS) {
      for (const sx of lampXs) {
        // Keep Home front exit & Mall main entrance clear
        const nearHomeFront = rz === 0 && sx >= -52 && sx <= -36;
        const nearMallFront = rz === -228 && sx >= M.minX && sx <= M.maxX;
        if (!nearHomeFront) {
          placeProp(assets.streetlamp, sx, rz + 8.8, -Math.PI / 2, 0.25, 6.0);
        }
        if (!nearMallFront) {
          placeProp(assets.streetlamp, sx, rz - 8.8, Math.PI / 2, 0.25, 6.0);
        }
      }
      for (const tx of treeXs) {
        const blocksHome = rz === 0 && tx >= -60 && tx <= -10;
        const blocksMall = rz === -228 && tx >= M.minX - 2 && tx <= M.maxX + 2;
        if (!blocksHome) {
          placeProp(assets.tree, tx, rz + 10.2, rng() * 6.28, 0.65, 3.8, 0.92);
        }
        if (!blocksMall) {
          placeProp(assets.tree, tx, rz - 10.2, rng() * 6.28, 0.65, 3.8, 0.92);
        }
      }
    }

    const lampZs = [104, 52, 24, -24, -52, -100, -128, -176, -204, -252];
    for (const rx of CITY_GRID.ROAD_XS) {
      for (const sz of lampZs) {
        placeProp(assets.streetlamp, rx - 8.8, sz, 0, 0.25, 6.0);
        placeProp(assets.streetlamp, rx + 8.8, sz, Math.PI, 0.25, 6.0);
      }
    }

    // Bus Stops across the 5x5 network
    const busStops: [number, number, number][] = [
      [-32, -10.5, 0],
      [-114, -10.5, 0],
      [114, -10.5, 0],
      [34, -86.5, 0],
      [-34, -65.5, Math.PI],
      [10.5, -42, Math.PI / 2],
      [-10.5, -112, -Math.PI / 2],
      [-34, -162.5, 0],
      [34, -162.5, 0],
      [86.5, -186, Math.PI / 2],
      [-86.5, -186, -Math.PI / 2],
      [24, -238.5, 0],
    ];
    for (const [bx, bz, brot] of busStops) {
      placeProp(assets.busStop, bx, bz, brot, 1.6, 2.7);
    }

    // Shared E-Scooters (共享电瓶车) parked neatly near residential gates, parks, CBD & Mall
    const scooters: [number, number, number][] = [
      [-34.5, 11.4, Math.PI * 0.82],
      [12.2, -13.5, 0.2],
      [13.6, -13.5, 0.15],
      [-88.5, 11.6, Math.PI * 0.9],
      [-87.0, 11.6, Math.PI * 0.85],
      [88.5, -88.2, 0.25],
      [90.0, -88.2, 0.1],
      [-12.2, -164.0, -0.2],
      [12.2, -164.0, 0.2],
      [26.5, M.maxZ + 2.8, -0.3],
      [28.0, M.maxZ + 2.8, -0.1],
      [56.5, M.maxZ + 2.8, 0.25],
    ];
    for (const [sx, sz, srot] of scooters) {
      placeProp(assets.scooter, sx, sz, srot, 0.45, 1.0);
    }

    // Street Trash Bins (垃圾桶)
    const bins: [number, number, number][] = [
      [-13.2, 11.5, Math.PI],
      [11.5, -11.5, 0],
      [-86.8, -11.5, 0],
      [86.8, -11.5, 0],
      [-11.5, -87.5, 0],
      [11.5, -163.5, 0],
      [86.8, -163.5, 0],
      [-86.8, -163.5, 0],
      [35.5, M.maxZ + 2.2, 0],
      [49.0, M.maxZ + 2.2, 0],
    ];
    for (const [tx, tz, trot] of bins) {
      placeProp(assets.trashBin, tx, tz, trot, 0.45, 1.1);
    }

    // --- 8. Dynamic State Helpers ---
    const openWall = (wall: OpenableWall): boolean => {
      if (wall.isOpen) return false;
      wall.isOpen = true;
      wall.targetAngle = wall.openSwingAngle;
      wall.collider.disabled = true;
      return true;
    };

    const destroyBuilding = (b: DestructibleBuilding): boolean => {
      if (!b.intact) return false;
      b.intact = false;
      b.mesh.visible = false;
      b.collider.disabled = true;
      b.minimapBlock.destroyed = true;
      return true;
    };

    const resetForDay = (): void => {
      for (const w of openableWalls) {
        w.isOpen = false;
        w.openAngle = 0;
        w.targetAngle = 0;
        w.pivot.rotation.y = 0;
        w.collider.disabled = false;
      }
      for (const b of destructibleBuildings) {
        b.intact = true;
        b.mesh.visible = true;
        b.collider.disabled = false;
        b.minimapBlock.destroyed = false;
      }
    };

    const updateAnimations = (dt: number): void => {
      for (let i = 0; i < openableWalls.length; i++) {
        const w = openableWalls[i];
        const diff = w.targetAngle - w.openAngle;
        if (Math.abs(diff) > 0.002) {
          w.openAngle += diff * Math.min(1, dt * 7.5);
          w.pivot.rotation.y = w.openAngle;
        }
      }
    };

    // --- 9. Spatial Query Functions ---
    const H = CITY_GRID.HOME;

    const getGroundHeight = (x: number, z: number, refY: number): number => {
      if (x >= H.minX && x <= H.maxX && z >= H.minZ && z <= H.maxZ) {
        if (x >= H.stairMinX - 0.1 && x <= H.stairMaxX + 0.1 && z >= H.stairBottomZ && z <= H.stairTopZ) {
          const t = (z - H.stairBottomZ) / (H.stairTopZ - H.stairBottomZ);
          return H.floor1Y + Math.max(0, Math.min(1, t)) * (H.floor2Y - H.floor1Y);
        }
        if (refY >= 2.2) {
          if (!(x >= H.stairMinX && x <= H.stairMaxX && z >= H.stairBottomZ && z <= H.stairTopZ)) {
            return H.floor2Y;
          }
        }
        return H.floor1Y;
      }

      for (const rx of CITY_GRID.ROAD_XS) {
        if (Math.abs(x - rx) < CITY_GRID.ROAD_HALF_W) return 0;
      }
      for (const rz of CITY_GRID.ROAD_ZS) {
        if (Math.abs(z - rz) < CITY_GRID.ROAD_HALF_W) return 0;
      }
      return CITY_GRID.SIDEWALK_Y;
    };

    const isMaggotSpawnBlocked = (x: number, z: number, refY = 0.2): boolean => {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.disabled) continue;
        if (c.maxY <= refY + 0.28 || c.minY >= refY + 1.35) continue;
        if (x >= c.minX - 0.32 && x <= c.maxX + 0.32 && z >= c.minZ - 0.32 && z <= c.maxZ + 0.32) {
          return true;
        }
      }
      return false;
    };

    const isInsideHome2F = (x: number, z: number, y: number): boolean =>
      x >= H.minX && x <= H.maxX && z >= H.minZ && z <= H.maxZ && y >= 2.2;

    const isOutsideHome = (x: number, z: number): boolean =>
      z < H.minZ - 0.5 || x < H.minX - 0.5 || x > H.maxX + 0.5 || z > H.maxZ + 0.5;

    const isInsideMall = (x: number, z: number): boolean =>
      x >= M.minX && x <= M.maxX && z >= M.minZ && z <= M.maxZ;

    const isInsideArcade = (x: number, z: number): boolean =>
      x >= M.arcadeMinX && x <= M.arcadeMaxX && z >= M.arcadeMinZ && z <= M.arcadeMaxZ;

    const isIndoors = (x: number, z: number): boolean =>
      (x >= H.minX && x <= H.maxX && z >= H.minZ && z <= H.maxZ) ||
      (x >= M.minX && x <= M.maxX && z >= M.minZ && z <= M.maxZ);

    const raycastCamera = (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number => {
      let best = maxDist;
      const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
      const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
      const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (b.disabled || b.cameraBlock === false) continue;

        const tx1 = (b.minX - origin.x) * invX;
        const tx2 = (b.maxX - origin.x) * invX;
        let tmin = Math.min(tx1, tx2);
        let tmax = Math.max(tx1, tx2);

        const ty1 = (b.minY - origin.y) * invY;
        const ty2 = (b.maxY - origin.y) * invY;
        tmin = Math.max(tmin, Math.min(ty1, ty2));
        tmax = Math.min(tmax, Math.max(ty1, ty2));

        const tz1 = (b.minZ - origin.z) * invZ;
        const tz2 = (b.maxZ - origin.z) * invZ;
        tmin = Math.max(tmin, Math.min(tz1, tz2));
        tmax = Math.min(tmax, Math.max(tz1, tz2));

        if (tmax >= Math.max(0.05, tmin) && tmin > 0.05 && tmin < best) {
          best = tmin;
        }
      }
      return best;
    };

    const maimaiTargets = M.maimaiPositions.map((p) => new THREE.Vector3(p.x, M.floorY, p.z + 1.15));
    const homeSealedDoorPos = new THREE.Vector3(-44.0, H.floor1Y, H.minZ + 0.35);

    return {
      group,
      colliders,
      sidewalkSlabs,
      minimapBlocks,
      maimaiTargets,
      homeSealedDoorPos,
      openableWalls,
      destructibleBuildings,
      openWall,
      destroyBuilding,
      resetForDay,
      updateAnimations,
      getGroundHeight,
      isMaggotSpawnBlocked,
      isInsideHome2F,
      isOutsideHome,
      isInsideMall,
      isInsideArcade,
      isIndoors,
      raycastCamera,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }

  private buildOpenPlaza(
    group: THREE.Group,
    track: <T extends { dispose: () => void }>(d: T) => T,
    minimapBlocks: MinimapBlock[]
  ): void {
    // Open paved lot (X: -30..-11, Z: 11..27)
    const plazaTex = track(createTileTexture('#d7d0c2', '#b9b09f'));
    plazaTex.repeat.set(6, 5);
    const plazaMat = track(new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 }));
    const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(19, 16)), plazaMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(-20.5, CITY_GRID.SIDEWALK_Y + 0.015, 19.0);
    floor.receiveShadow = true;
    group.add(floor);

    minimapBlocks.push({ minX: -30, maxX: -11, minZ: 11, maxZ: 27, kind: 'plaza' });
  }

  private buildWalkableHome(
    group: THREE.Group,
    assets: LoadedAssets,
    addBox: (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      addCollider?: boolean,
      cameraBlock?: boolean,
      physicsStatic?: boolean
    ) => THREE.Mesh,
    track: <T extends { dispose: () => void }>(d: T) => T,
    woodTex: THREE.CanvasTexture,
    colliders: ColliderBox[],
    openableWalls: OpenableWall[],
    minimapBlocks: MinimapBlock[]
  ): void {
    const H = CITY_GRID.HOME;
    const cx = (H.minX + H.maxX) * 0.5; // -44
    const cz = (H.minZ + H.maxZ) * 0.5; // 21
    const w = H.maxX - H.minX; // 16
    const d = H.maxZ - H.minZ; // 14
    const wallT = 0.32;

    const mExt = track(new THREE.MeshStandardMaterial({ color: 0xe6dac8, roughness: 0.82 }));
    const mInWall = track(new THREE.MeshStandardMaterial({ color: 0xf4eee3, roughness: 0.85 }));
    const mRoof = track(new THREE.MeshStandardMaterial({ color: 0x565c66, roughness: 0.78 }));
    const mTrim = track(new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.65 }));
    const mGlass = track(
      new THREE.MeshStandardMaterial({
        color: 0xaad4eb,
        roughness: 0.12,
        transparent: true,
        opacity: 0.32,
      })
    );
    const mRug = track(new THREE.MeshStandardMaterial({ color: 0x5c7c94, roughness: 0.92 }));
    const mAwn = track(new THREE.MeshStandardMaterial({ color: 0xb54836, roughness: 0.7 }));

    const floorTex = track(woodTex.clone());
    floorTex.needsUpdate = true;
    floorTex.repeat.set(6, 5);
    const mWoodFloor = track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68 }));

    // Floors
    addBox(cx, H.floor1Y - 0.04, cz, w, 0.12, d, mWoodFloor, false, false, false);
    addBox(-45.8, H.floor2Y - 0.08, cz, 12.4, 0.16, d, mWoodFloor, true, true, true);
    addBox(-37.8, H.floor2Y - 0.08, 26.5, 3.6, 0.16, 3.0, mWoodFloor, true, true, true);
    addBox(-37.8, H.floor2Y - 0.08, 15.8, 3.6, 0.16, 3.6, mWoodFloor, true, true, true);
    addBox(-37.8, H.floor2Y + 0.55, 17.65, 3.4, 1.05, 0.14, mTrim, true, false, true);

    // Roof
    addBox(cx, H.roofY + 0.18, cz, w + 0.8, 0.36, d + 0.8, mRoof, true, true, false);
    addBox(cx, H.roofY + 0.50, H.minZ - 0.2, w + 0.6, 0.40, 0.3, mExt, false, false, false);

    // Outer perimeter walls (1F + 2F = height 7.3m from y=0.16 to y=7.46)
    const fullH = H.roofY - H.floor1Y;
    const midY = H.floor1Y + fullH * 0.5;
    // Back South wall (Z = 28)
    addBox(cx, midY, H.maxZ, w, fullH, wallT, mExt, true, true, true);
    // West wall (X = -52)
    addBox(H.minX, midY, cz, wallT, fullH, d, mExt, true, true, true);

    // East wall (X = -36): carve an OPENABLE 1F wall segment at Z = 14.8..18.0!
    // South portion of East wall: Z = 18.0..28.0 (len 10)
    addBox(H.maxX, midY, 23.0, wallT, fullH, 10.0, mExt, true, true, true);
    // Tiny north corner pillar Z = 14.0..14.8
    addBox(H.maxX, midY, 14.4, wallT, fullH, 0.8, mExt, true, true, true);
    // Upper portion above East 1F openable wall: Y = 3.16..7.46, Z = 14.8..18.0
    addBox(H.maxX, 5.31, 16.4, wallT, 4.3, 3.2, mExt, true, true, true);

    // Front North wall (Z = 14):
    // 1) Left section X: -52..-45.6 (width 6.4)
    //    - 1F solid: Y = 0.16..3.96
    addBox(-48.8, 2.06, H.minZ, 6.4, 3.8, wallT, mExt, true, true, true);
    //    - 2F left pillar X: -52..-48.8 (width 3.2), Y = 3.96..7.46
    addBox(-50.4, 5.71, H.minZ, 3.2, 3.5, wallT, mExt, true, true, true);
    //    - 2F header above 2F openable wall (X: -48.8..-45.6, Y: 6.96..7.46)
    addBox(-47.2, 7.21, H.minZ, 3.2, 0.5, wallT, mExt, true, true, true);
    //    -> 2F OPENABLE BEDROOM WALL sits at X: -48.8..-45.6, Y: 3.96..6.96, Z = 14!

    // 2) Center Front Doorway X: -45.6..-42.4 -> Plain wooden front door (won't open)
    const doorTex = track(createFrontDoorTexture());
    const mSealedDoor = track(new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.72 }));
    addBox(-44.0, H.floor1Y + 1.38, H.minZ, 3.2, 2.76, 0.24, mSealedDoor, true, true, true);
    // Lintel over front door & 2F glass window
    addBox(-44.0, 3.92, H.minZ, 3.2, 2.04, wallT, mExt, true, true, true);
    addBox(-44.0, 7.15, H.minZ, 3.2, 0.62, wallT, mExt, true, true, true);
    addBox(-44.0, 5.90, H.minZ, 3.2, 1.9, 0.08, mGlass, true, false, false);
    addBox(-44.0, 2.95, H.minZ - 0.65, 4.0, 0.18, 1.3, mAwn, false, false, false);
    addBox(-45.65, 1.50, H.minZ - 0.1, 0.16, 2.7, 0.42, mTrim, false, false, false);
    addBox(-42.35, 1.50, H.minZ - 0.1, 0.16, 2.7, 0.42, mTrim, false, false, false);

    // 3) Right section X: -42.4..-36.0:
    //    -> 1F OPENABLE FRONT WALL sits at X: -42.4..-39.2, Y: 0.16..3.16, Z = 14!
    //    - Upper section above 1F openable wall: X: -42.4..-39.2, Y: 3.16..7.46
    addBox(-40.8, 5.31, H.minZ, 3.2, 4.3, wallT, mExt, true, true, true);
    //    - Far-right solid corner X: -39.2..-36.0 (full height)
    addBox(-37.6, midY, H.minZ, 3.2, fullH, wallT, mExt, true, true, true);

    // --- Helper to build a seamless hinged openable wall section ---
    const addOpenableWallPanel = (opts: {
      id: string;
      label: string;
      hingeX: number;
      hingeY: number;
      hingeZ: number;
      width: number;
      height: number;
      axis: 'x' | 'z'; // 'x' means spans along +X from hinge, 'z' means spans along +Z from hinge
      swingAngle: number;
    }) => {
      const pivot = new THREE.Group();
      pivot.position.set(opts.hingeX, opts.hingeY, opts.hingeZ);
      group.add(pivot);

      const thick = wallT;
      const geo =
        opts.axis === 'x'
          ? track(new THREE.BoxGeometry(opts.width, opts.height, thick))
          : track(new THREE.BoxGeometry(thick, opts.height, opts.width));
      const panel = new THREE.Mesh(geo, mExt);
      panel.castShadow = true;
      panel.receiveShadow = true;

      if (opts.axis === 'x') {
        panel.position.set(opts.width * 0.5, opts.height * 0.5, 0);
      } else {
        panel.position.set(0, opts.height * 0.5, opts.width * 0.5);
      }
      pivot.add(panel);

      const collider: ColliderBox =
        opts.axis === 'x'
          ? {
              minX: opts.hingeX,
              maxX: opts.hingeX + opts.width,
              minY: opts.hingeY,
              maxY: opts.hingeY + opts.height,
              minZ: opts.hingeZ - thick * 0.5,
              maxZ: opts.hingeZ + thick * 0.5,
              cameraBlock: true,
              physicsStatic: true,
              disabled: false,
            }
          : {
              minX: opts.hingeX - thick * 0.5,
              maxX: opts.hingeX + thick * 0.5,
              minY: opts.hingeY,
              maxY: opts.hingeY + opts.height,
              minZ: opts.hingeZ,
              maxZ: opts.hingeZ + opts.width,
              cameraBlock: true,
              physicsStatic: true,
              disabled: false,
            };
      colliders.push(collider);

      const interactPos =
        opts.axis === 'x'
          ? new THREE.Vector3(opts.hingeX + opts.width * 0.5, opts.hingeY + 1.0, opts.hingeZ)
          : new THREE.Vector3(opts.hingeX, opts.hingeY + 1.0, opts.hingeZ + opts.width * 0.5);

      openableWalls.push({
        id: opts.id,
        label: opts.label,
        pivot,
        interactPos,
        collider,
        isOpen: false,
        openAngle: 0,
        targetAngle: 0,
        openSwingAngle: opts.swingAngle,
      });
    };

    // Wall 1: 1F Front Wall
    addOpenableWallPanel({
      id: 'home_1f_front',
      label: '外墙',
      hingeX: -42.4,
      hingeY: H.floor1Y,
      hingeZ: H.minZ,
      width: 3.2,
      height: 3.0,
      axis: 'x',
      swingAngle: Math.PI * 0.58,
    });

    // Wall 2: 2F Bedroom Wall
    addOpenableWallPanel({
      id: 'home_2f_front',
      label: '卧室墙',
      hingeX: -48.8,
      hingeY: H.floor2Y,
      hingeZ: H.minZ,
      width: 3.2,
      height: 3.0,
      axis: 'x',
      swingAngle: Math.PI * 0.58,
    });

    // Wall 3: 1F East Side Wall
    addOpenableWallPanel({
      id: 'home_1f_east',
      label: '东墙',
      hingeX: H.maxX,
      hingeY: H.floor1Y,
      hingeZ: 14.8,
      width: 3.2,
      height: 3.0,
      axis: 'z',
      swingAngle: Math.PI * 0.58,
    });

    // 2F Interior dividing wall & Staircase
    addBox(-39.65, H.floor2Y + 1.75, 19.4, 0.24, 3.5, 10.8, mInWall, true, true, true);
    addBox(-39.65, H.floor2Y + 2.95, 26.3, 0.28, 1.1, 3.0, mInWall, false, true, false);
    addBox(-39.65, H.floor1Y + 1.90, 23.1, 0.24, 3.8, 9.8, mInWall, true, true, true);

    const steps = 16;
    const stepD = (H.stairTopZ - H.stairBottomZ) / steps;
    const stepH = (H.floor2Y - H.floor1Y) / steps;
    for (let i = 0; i < steps; i++) {
      const sy = H.floor1Y + (i + 0.5) * stepH;
      const sz = H.stairBottomZ + (i + 0.5) * stepD;
      addBox(-37.9, sy, sz, 3.2, stepH, stepD + 0.06, mTrim, false, false, false);
    }
    const railLen = Math.hypot(H.stairTopZ - H.stairBottomZ, H.floor2Y - H.floor1Y);
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.10, 0.10, railLen)), mTrim);
    rail.position.set(-39.42, (H.floor1Y + H.floor2Y) * 0.5 + 0.92, (H.stairBottomZ + H.stairTopZ) * 0.5);
    rail.rotation.x = Math.atan2(H.floor2Y - H.floor1Y, H.stairTopZ - H.stairBottomZ);
    group.add(rail);

    // Bedroom 2F Furniture
    const bed = assets.bed.clone(true);
    bed.position.set(H.bedPos.x, H.floor2Y, 26.45);
    bed.rotation.y = Math.PI;
    group.add(bed);
    addBox(H.bedPos.x, H.floor2Y + 0.45, 26.45, 1.9, 0.9, 2.3, mTrim, true, false, true).visible = false;

    const ns = assets.nightstand.clone(true);
    ns.position.set(-51.1, H.floor2Y, 27.1);
    ns.rotation.y = Math.PI / 2;
    group.add(ns);

    const desk = assets.desk.clone(true);
    desk.position.set(-50.2, H.floor2Y, 15.0);
    desk.rotation.y = 0;
    group.add(desk);
    addBox(-50.2, H.floor2Y + 0.5, 15.0, 1.5, 1.0, 1.2, mTrim, true, false, false).visible = false;

    const ward = assets.wardrobe.clone(true);
    ward.position.set(-41.2, H.floor2Y, 15.1);
    ward.rotation.y = 0;
    group.add(ward);
    addBox(-41.2, H.floor2Y + 1.1, 15.1, 1.7, 2.2, 0.75, mTrim, true, false, false).visible = false;

    const rug = new THREE.Mesh(track(new THREE.PlaneGeometry(4.2, 3.2)), mRug);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-45.5, H.floor2Y + 0.015, 21.8);
    rug.receiveShadow = true;
    group.add(rug);

    const bedroomLight = new THREE.PointLight(0xffe6bd, 16, 16, 1.6);
    bedroomLight.position.set(-45.5, H.floor2Y + 2.9, 21.5);
    group.add(bedroomLight);

    const foyerLight = new THREE.PointLight(0xfff1d6, 16, 16, 1.6);
    foyerLight.position.set(-42.5, H.floor1Y + 3.1, 18.0);
    group.add(foyerLight);

    const homeSignTex = track(createSignTexture('安宁路 18 号', '', '#2d3a4b', '#f8fafc', undefined, 256, 96));
    const homeSign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.5, 0.55)),
      track(new THREE.MeshBasicMaterial({ map: homeSignTex }))
    );
    homeSign.position.set(-47.0, 2.35, H.minZ - 0.18);
    homeSign.rotation.y = Math.PI;
    group.add(homeSign);

    minimapBlocks.push({ minX: H.minX, maxX: H.maxX, minZ: H.minZ, maxZ: H.maxZ, kind: 'home' });
  }

  private buildShoppingMallAndArcade(
    group: THREE.Group,
    assets: LoadedAssets,
    addBox: (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      addCollider?: boolean,
      cameraBlock?: boolean,
      physicsStatic?: boolean
    ) => THREE.Mesh,
    track: <T extends { dispose: () => void }>(d: T) => T,
    mallTileTex: THREE.CanvasTexture,
    arcadeCarpetTex: THREE.CanvasTexture,
    minimapBlocks: MinimapBlock[]
  ): void {
    const M = CITY_GRID.MALL;
    const cx = (M.minX + M.maxX) * 0.5;
    const cz = (M.minZ + M.maxZ) * 0.5;
    const w = M.maxX - M.minX;
    const d = M.maxZ - M.minZ;
    const h = M.roofY - M.floorY;
    const midY = M.floorY + h * 0.5;
    const wallT = 0.45;

    const atriumZ = M.maxZ - 7;
    const arcadeWallZ = M.arcadeMaxZ;
    const arcadeCenterZ = M.maxZ - 25;

    const mStone = track(new THREE.MeshStandardMaterial({ color: 0xe0dbd1, roughness: 0.68 }));
    const mAccent = track(new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.45, metalness: 0.35 }));
    const mGlass = track(
      new THREE.MeshStandardMaterial({
        color: 0x9cd2ef,
        roughness: 0.1,
        metalness: 0.3,
        transparent: true,
        opacity: 0.34,
      })
    );
    const mArcadeWall = track(new THREE.MeshStandardMaterial({ color: 0x1c2030, roughness: 0.72 }));
    const mNeonCyan = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    const mNeonPink = track(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xf472b6,
        emissiveIntensity: 1.35,
        roughness: 0.2,
      })
    );

    const mTile = track(mallTileTex.clone());
    mTile.needsUpdate = true;
    mTile.repeat.set(14, 6);
    const matMallFloor = track(new THREE.MeshStandardMaterial({ map: mTile, roughness: 0.38 }));

    const aTile = track(arcadeCarpetTex.clone());
    aTile.needsUpdate = true;
    aTile.repeat.set(11, 7);
    const matArcadeFloor = track(new THREE.MeshStandardMaterial({ map: aTile, roughness: 0.78 }));

    addBox(cx, M.floorY - 0.04, atriumZ, w, 0.12, 14, matMallFloor, false, false, false);
    addBox(cx, M.floorY - 0.04, arcadeCenterZ, w, 0.12, 22, matArcadeFloor, false, false, false);

    addBox(cx, M.roofY + 0.3, cz, w + 1.0, 0.6, d + 1.0, mAccent, true, true, false);
    addBox(cx, M.roofY + 1.6, M.maxZ + 0.1, w - 4, 2.2, 0.6, mStone, false, false, false);

    addBox(cx, midY, M.minZ, w, h, wallT, mArcadeWall, true, true, true);
    addBox(M.minX, midY, cz, wallT, h, d, mStone, true, true, true);
    addBox(M.maxX, midY, cz, wallT, h, d, mStone, true, true, true);

    addBox(27.5, midY, M.maxZ, 19, h, wallT, mStone, true, true, true);
    addBox(27.5, M.floorY + 3.6, M.maxZ + 0.25, 14, 5.4, 0.12, mGlass, false, false, false);
    addBox(56.5, midY, M.maxZ, 19, h, wallT, mStone, true, true, true);
    addBox(56.5, M.floorY + 3.6, M.maxZ + 0.25, 14, 5.4, 0.12, mGlass, false, false, false);
    addBox(cx, 7.9, M.maxZ, 10, 6.2, wallT, mGlass, true, true, false);
    addBox(cx, 4.75, M.maxZ + 1.4, 14, 0.45, 3.2, mAccent, false, true, false);

    const mallSignTex = track(createSignTexture('新天地广场', 'XINTIANDI MALL · 电玩城在 1F 北区', '#1e293b', '#ffffff', '#38bdf8', 768, 180));
    const mallSign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(18, 3.6)),
      track(new THREE.MeshBasicMaterial({ map: mallSignTex }))
    );
    mallSign.position.set(cx, M.roofY + 1.6, M.maxZ + 0.55);
    group.add(mallSign);

    for (const colX of [28, 36, 48, 56]) {
      addBox(colX, midY, atriumZ, 1.0, h, 1.0, mStone, true, true, true);
    }
    const atriumLight = new THREE.PointLight(0xfff6e8, 36, 32, 1.3);
    atriumLight.position.set(cx, M.roofY - 1.2, M.maxZ - 6);
    group.add(atriumLight);

    addBox(26.5, midY, arcadeWallZ, 17, h, 0.4, mArcadeWall, true, true, true);
    addBox(57.5, midY, arcadeWallZ, 17, h, 0.4, mArcadeWall, true, true, true);
    addBox(cx, 7.8, arcadeWallZ, 14, 6.4, 0.45, mArcadeWall, false, true, false);
    addBox(cx, 4.75, arcadeWallZ + 0.3, 14.2, 0.16, 0.25, mNeonCyan, false, false, false);

    const arcSignTex = track(createSignTexture('星河电玩城', 'ARCADE · 舞萌 DX 专区', '#0f172a', '#38bdf8', '#f472b6', 512, 140));
    const arcSign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(8.5, 2.2)),
      track(new THREE.MeshBasicMaterial({ map: arcSignTex }))
    );
    arcSign.position.set(cx, 6.1, arcadeWallZ + 0.3);
    group.add(arcSign);

    addBox(32, M.roofY - 0.3, arcadeCenterZ, 0.25, 0.15, 18, mNeonPink, false, false, false);
    addBox(52, M.roofY - 0.3, arcadeCenterZ, 0.25, 0.15, 18, mNeonCyan, false, false, false);

    const arcLight1 = new THREE.PointLight(0x7dd3fc, 28, 28, 1.4);
    arcLight1.position.set(42, 6.5, M.maxZ - 28);
    group.add(arcLight1);
    const arcLight2 = new THREE.PointLight(0xf9a8d4, 18, 24, 1.5);
    arcLight2.position.set(30, 5.5, M.maxZ - 22);
    group.add(arcLight2);

    for (let i = 0; i < 3; i++) {
      const claw = assets.arcadeClaw.clone(true);
      claw.position.set(22.2, M.floorY, arcadeWallZ - 3.5 - i * 2.2);
      claw.rotation.y = Math.PI / 2;
      group.add(claw);
      addBox(22.2, M.floorY + 1.0, arcadeWallZ - 3.5 - i * 2.2, 1.1, 2.0, 1.1, mArcadeWall, true, false, true).visible = false;

      const racer = assets.arcadeRacer.clone(true);
      racer.position.set(22.8, M.floorY, arcadeWallZ - 11.5 - i * 2.8);
      racer.rotation.y = Math.PI / 2;
      group.add(racer);
      addBox(22.8, M.floorY + 0.9, arcadeWallZ - 11.5 - i * 2.8, 2.2, 1.8, 1.2, mArcadeWall, true, false, true).visible = false;
    }

    for (let i = 0; i < 3; i++) {
      const claw = assets.arcadeClaw.clone(true);
      claw.position.set(61.8, M.floorY, arcadeWallZ - 3.5 - i * 2.2);
      claw.rotation.y = -Math.PI / 2;
      group.add(claw);
      addBox(61.8, M.floorY + 1.0, arcadeWallZ - 3.5 - i * 2.2, 1.1, 2.0, 1.1, mArcadeWall, true, false, true).visible = false;

      const rhy = assets.arcadeRhythm.clone(true);
      rhy.position.set(61.4, M.floorY, arcadeWallZ - 11.5 - i * 2.6);
      rhy.rotation.y = -Math.PI / 2;
      group.add(rhy);
      addBox(61.4, M.floorY + 1.0, arcadeWallZ - 11.5 - i * 2.6, 1.3, 2.0, 1.4, mArcadeWall, true, false, true).visible = false;
    }

    const maiSignTex = track(createSignTexture('maimai DX', '投币出勤 · 2 币 / 局', '#0c4a6e', '#ffffff', '#38bdf8', 512, 128));
    const maiBanner = new THREE.Mesh(
      track(new THREE.PlaneGeometry(14.5, 2.1)),
      track(new THREE.MeshBasicMaterial({ map: maiSignTex }))
    );
    maiBanner.position.set(42.0, 4.35, M.minZ + 0.6);
    group.add(maiBanner);

    const padRingGeo = track(new THREE.RingGeometry(0.65, 0.88, 24));
    const padRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );

    for (const mp of M.maimaiPositions) {
      const mai = assets.arcadeMaimai.clone(true);
      mai.position.set(mp.x, M.floorY, mp.z);
      mai.rotation.y = 0;
      group.add(mai);
      addBox(mp.x, M.floorY + 1.1, mp.z, 1.45, 2.2, 1.15, mArcadeWall, true, false, true).visible = false;

      const ring = new THREE.Mesh(padRingGeo, padRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(mp.x, M.floorY + 0.025, mp.z + 1.35);
      group.add(ring);
    }

    minimapBlocks.push({ minX: M.minX, maxX: M.maxX, minZ: M.minZ, maxZ: M.maxZ, kind: 'mall' });
  }
}
