import * as THREE from 'three';
import type { DestructibleBuilding } from './CityWorld';

export type DebrisPartKind =
  | 'facade_wall'
  | 'ibeam_rebar'
  | 'ac_balcony'
  | 'column_stairs'
  | 'rooftop_superstructure';

export interface GiantRubbleChunk {
  mesh: THREE.Object3D;
  kind: DebrisPartKind;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  startAssemblePos: THREE.Vector3;
  startAssembleRot: THREE.Euler;
  targetLocalRot: THREE.Euler;
  assembleDelay: number;
  segIndex: number;
  localOffset: THREE.Vector3;
}

export interface GiantSegmentRig {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  ringMesh: THREE.Mesh | null;
  leftLeg: THREE.Mesh | null;
  rightLeg: THREE.Mesh | null;
  baseRadiusX: number;
  baseRadiusY: number;
  baseRadiusZ: number;
  u: number;
}

export interface MandibleRig {
  pivot: THREE.Group;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
  swingAmp: number;
  phaseOffset: number;
  axis: 'y' | 'x';
  sign: number;
}

export interface DanglingCableRig {
  pivot: THREE.Group;
  phaseOffset: number;
  swayAmp: number;
}

export interface BuiltGiantMaggotRig {
  group: THREE.Group;
  length: number;
  radius: number;
  segCount: number;
  chunks: GiantRubbleChunk[];
  segments: THREE.Mesh[];
  segmentRigs: GiantSegmentRig[];
  segWorldPositions: THREE.Vector3[];
  segRadii: number[];
  fleshMats: THREE.MeshStandardMaterial[];
  shellMats: THREE.MeshStandardMaterial[];
  baseFleshColors: THREE.Color[];
  baseShellColors: THREE.Color[];
  headGroup: THREE.Group;
  mandibles: MandibleRig[];
  danglingCables: DanglingCableRig[];
}

interface TextureBundle {
  fleshMap: THREE.CanvasTexture;
  fleshBump: THREE.CanvasTexture;
  fleshRough: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  facadeMap: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  steelMap: THREE.CanvasTexture;
  steelBump: THREE.CanvasTexture;
  roastMap: THREE.CanvasTexture;
  roastSpicedMap: THREE.CanvasTexture;
  roastBump: THREE.CanvasTexture;
}

let cachedTextures: TextureBundle | null = null;
let cachedWrinkledSegGeo: THREE.BufferGeometry | null = null;
let cachedRingFoldGeo: THREE.BufferGeometry | null = null;
let cachedProlegGeo: THREE.BufferGeometry | null = null;
let cachedRoastSegGeo: THREE.BufferGeometry | null = null;

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates shared procedural realistic CanvasTextures:
 * 1) Larval flesh (muted bone/ochre/muddy skin with annular creases, subcutaneous veins, damp grime)
 * 2) Spalled reinforced concrete with cracks & soot
 * 3) Fractured curtain-wall facade with mullions & dark glass
 * 4) Weathered rusted structural steel
 * 5) Seared roast meat with Maillard crust & cumin/chili speckles
 */
function getSharedTextures(): TextureBundle {
  if (cachedTextures) return cachedTextures;

  const rng = seededRand(88421);

  // --- 1. Maggot Flesh Albedo + Bump + Roughness ---
  const [fCanvas, fCtx] = makeCanvas(512, 512);
  const [fbCanvas, fbCtx] = makeCanvas(512, 512);
  const [frCanvas, frCtx] = makeCanvas(512, 512);

  // Base muted bone-grey-ochre gradient (low saturation, zero cartoon yellow)
  const baseGrad = fCtx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, '#a69b84');
  baseGrad.addColorStop(0.35, '#bfb69f');
  baseGrad.addColorStop(0.65, '#9d9179');
  baseGrad.addColorStop(1, '#7c705b');
  fCtx.fillStyle = baseGrad;
  fCtx.fillRect(0, 0, 512, 512);

  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 512, 512);

  frCtx.fillStyle = '#a8a8a8';
  frCtx.fillRect(0, 0, 512, 512);

  // Annular skin folds & creases
  for (let y = 0; y < 512; y += 16) {
    const jitter = (rng() - 0.5) * 3;
    const fy = y + jitter;
    // Crease shadow
    fCtx.fillStyle = 'rgba(54, 45, 34, 0.34)';
    fCtx.fillRect(0, fy, 512, 4);
    // Damp highlight ridge
    fCtx.fillStyle = 'rgba(222, 214, 194, 0.24)';
    fCtx.fillRect(0, fy + 4, 512, 6);

    fbCtx.fillStyle = '#383838';
    fbCtx.fillRect(0, fy, 512, 4);
    fbCtx.fillStyle = '#d4d4d4';
    fbCtx.fillRect(0, fy + 4, 512, 7);

    // Glossy grease on raised ridges, matte dirt inside folds
    frCtx.fillStyle = '#d8d8d8';
    frCtx.fillRect(0, fy, 512, 4);
    frCtx.fillStyle = '#6c6c6c';
    frCtx.fillRect(0, fy + 4, 512, 7);
  }

  // Mottled subcutaneous patches & muddy grime
  for (let i = 0; i < 240; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 8 + rng() * 28;
    const g = fCtx.createRadialGradient(x, y, 1, x, y, r);
    const dark = rng() > 0.45;
    g.addColorStop(0, dark ? 'rgba(72, 63, 49, 0.22)' : 'rgba(198, 190, 168, 0.2)');
    g.addColorStop(1, 'rgba(72, 63, 49, 0)');
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(x, y, r, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Subcutaneous capillary veins (muted olive-purple / muddy brown)
  fCtx.lineCap = 'round';
  for (let v = 0; v < 46; v++) {
    let vx = rng() * 512;
    let vy = rng() * 512;
    fCtx.strokeStyle = rng() > 0.5 ? 'rgba(92, 66, 56, 0.26)' : 'rgba(78, 82, 62, 0.24)';
    fCtx.lineWidth = 0.8 + rng() * 1.8;
    fCtx.beginPath();
    fCtx.moveTo(vx, vy);
    const steps = 6 + Math.floor(rng() * 8);
    for (let s = 0; s < steps; s++) {
      vx += (rng() - 0.5) * 32;
      vy += (rng() - 0.5) * 26;
      fCtx.lineTo(vx, vy);
    }
    fCtx.stroke();
  }

  // Organic pores & grit
  for (let p = 0; p < 1800; p++) {
    const px = rng() * 512;
    const py = rng() * 512;
    const pr = 0.7 + rng() * 1.9;
    fCtx.fillStyle = rng() > 0.5 ? 'rgba(48, 42, 32, 0.16)' : 'rgba(218, 212, 196, 0.12)';
    fCtx.fillRect(px, py, pr, pr);
    fbCtx.fillStyle = rng() > 0.5 ? 'rgba(40,40,40,0.28)' : 'rgba(215,215,215,0.22)';
    fbCtx.fillRect(px, py, pr + 0.5, pr + 0.5);
  }

  // --- 2. Spalled Reinforced Concrete Albedo + Bump ---
  const [cCanvas, cCtx] = makeCanvas(512, 512);
  const [cbCanvas, cbCtx] = makeCanvas(512, 512);
  cCtx.fillStyle = '#999792';
  cCtx.fillRect(0, 0, 512, 512);
  cbCtx.fillStyle = '#888888';
  cbCtx.fillRect(0, 0, 512, 512);

  // Aggregate speckles & concrete formwork bands
  for (let y = 0; y < 512; y += 64) {
    cCtx.fillStyle = 'rgba(42, 42, 40, 0.16)';
    cCtx.fillRect(0, y, 512, 3);
    cbCtx.fillStyle = '#404040';
    cbCtx.fillRect(0, y, 512, 3);
  }
  for (let i = 0; i < 4200; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const sz = 1 + rng() * 3.5;
    const shade = 75 + Math.floor(rng() * 110);
    cCtx.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 5}, 0.25)`;
    cCtx.fillRect(x, y, sz, sz);
    cbCtx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.35)`;
    cbCtx.fillRect(x, y, sz, sz);
  }
  // Smoke/soot smears & rust drips
  for (let i = 0; i < 36; i++) {
    const sx = rng() * 512;
    const sy = rng() * 512;
    const sw = 18 + rng() * 68;
    const sh = 24 + rng() * 95;
    cCtx.fillStyle = rng() > 0.28 ? 'rgba(32, 30, 28, 0.22)' : 'rgba(116, 66, 36, 0.18)';
    cCtx.fillRect(sx, sy, sw, sh);
  }
  // Jagged fracture cracks
  for (let c = 0; c < 28; c++) {
    let cx = rng() * 512;
    let cy = rng() * 512;
    cCtx.strokeStyle = 'rgba(24, 24, 24, 0.72)';
    cCtx.lineWidth = 1.2 + rng() * 2.2;
    cbCtx.strokeStyle = '#151515';
    cbCtx.lineWidth = cCtx.lineWidth + 0.8;
    cCtx.beginPath();
    cbCtx.beginPath();
    cCtx.moveTo(cx, cy);
    cbCtx.moveTo(cx, cy);
    const segs = 5 + Math.floor(rng() * 7);
    for (let s = 0; s < segs; s++) {
      cx += (rng() - 0.5) * 48;
      cy += (rng() - 0.5) * 48;
      cCtx.lineTo(cx, cy);
      cbCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
    cbCtx.stroke();
  }

  // --- 3. Fractured Facade Curtain Wall + Windows ---
  const [wCanvas, wCtx] = makeCanvas(512, 512);
  const [wbCanvas, wbCtx] = makeCanvas(512, 512);
  wCtx.drawImage(cCanvas, 0, 0);
  wbCtx.drawImage(cbCanvas, 0, 0);

  const cols = 4;
  const rows = 4;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c * cellW + 12;
      const y0 = r * cellH + 14;
      const ww = cellW - 24;
      const wh = cellH - 28;

      // Dark aluminum window frame
      wCtx.fillStyle = '#2d333b';
      wCtx.fillRect(x0 - 4, y0 - 4, ww + 8, wh + 8);
      wbCtx.fillStyle = '#c8c8c8';
      wbCtx.fillRect(x0 - 4, y0 - 4, ww + 8, wh + 8);

      // Glass pane (dark dusty slate, some shattered black interiors)
      const shattered = rng() > 0.62;
      if (shattered) {
        wCtx.fillStyle = '#111418';
        wCtx.fillRect(x0, y0, ww, wh);
      } else {
        const gGrad = wCtx.createLinearGradient(x0, y0, x0 + ww, y0 + wh);
        gGrad.addColorStop(0, '#2b3d4f');
        gGrad.addColorStop(0.55, '#1b2733');
        gGrad.addColorStop(1, '#121922');
        wCtx.fillStyle = gGrad;
        wCtx.fillRect(x0, y0, ww, wh);
      }
      wbCtx.fillStyle = '#262626';
      wbCtx.fillRect(x0, y0, ww, wh);

      // Mullion crossbar
      wCtx.fillStyle = '#363d47';
      wCtx.fillRect(x0 + ww * 0.5 - 2, y0, 4, wh);
      wCtx.fillRect(x0, y0 + wh * 0.55 - 2, ww, 4);
      wbCtx.fillStyle = '#b4b4b4';
      wbCtx.fillRect(x0 + ww * 0.5 - 2, y0, 4, wh);
      wbCtx.fillRect(x0, y0 + wh * 0.55 - 2, ww, 4);

      // Spiderweb crack on glass
      if (!shattered && rng() > 0.35) {
        const ix = x0 + ww * (0.25 + rng() * 0.5);
        const iy = y0 + wh * (0.25 + rng() * 0.5);
        wCtx.strokeStyle = 'rgba(205, 220, 232, 0.45)';
        wCtx.lineWidth = 1;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + rng() * 0.4;
          wCtx.beginPath();
          wCtx.moveTo(ix, iy);
          wCtx.lineTo(ix + Math.cos(a) * (18 + rng() * 28), iy + Math.sin(a) * (18 + rng() * 28));
          wCtx.stroke();
        }
      }
    }
  }

  // --- 4. Weathered Rusted Structural Steel ---
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  const [sbCanvas, sbCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#3c3e42';
  sCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const w = 3 + rng() * 18;
    const h = 2 + rng() * 12;
    const isRust = rng() > 0.42;
    sCtx.fillStyle = isRust ? 'rgba(122, 62, 34, 0.34)' : 'rgba(28, 30, 34, 0.32)';
    sCtx.fillRect(x, y, w, h);
    sbCtx.fillStyle = isRust ? '#565656' : '#9c9c9c';
    sbCtx.fillRect(x, y, w, h);
  }

  // --- 5. Seared Roasted Meat (Regular & Cumin-Spiced) ---
  const [rCanvas, rCtx] = makeCanvas(256, 256);
  const [rsCanvas, rsCtx] = makeCanvas(256, 256);
  const [rbCanvas, rbCtx] = makeCanvas(256, 256);

  const roastGrad = rCtx.createLinearGradient(0, 0, 0, 256);
  roastGrad.addColorStop(0, '#6e2c10');
  roastGrad.addColorStop(0.45, '#9c4519');
  roastGrad.addColorStop(0.75, '#7a3111');
  roastGrad.addColorStop(1, '#4a1b08');
  rCtx.fillStyle = roastGrad;
  rCtx.fillRect(0, 0, 256, 256);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 256, 256);

  // Grill sear bands & caramelized fat streaks
  for (let y = 0; y < 256; y += 32) {
    rCtx.fillStyle = 'rgba(38, 14, 5, 0.55)';
    rCtx.fillRect(0, y, 256, 7);
    rCtx.fillStyle = 'rgba(196, 112, 46, 0.28)';
    rCtx.fillRect(0, y + 9, 256, 8);
    rbCtx.fillStyle = '#363636';
    rbCtx.fillRect(0, y, 256, 7);
    rbCtx.fillStyle = '#c8c8c8';
    rbCtx.fillRect(0, y + 9, 256, 8);
  }
  for (let i = 0; i < 900; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const sz = 1 + rng() * 2.5;
    rCtx.fillStyle = rng() > 0.5 ? 'rgba(42, 16, 6, 0.35)' : 'rgba(214, 136, 62, 0.25)';
    rCtx.fillRect(x, y, sz, sz);
    rbCtx.fillStyle = rng() > 0.5 ? '#555555' : '#b8b8b8';
    rbCtx.fillRect(x, y, sz, sz);
  }

  // Spiced variant: rich cumin seeds + red chili flakes + toasted sesame!
  rsCtx.drawImage(rCanvas, 0, 0);
  for (let i = 0; i < 520; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const kind = rng();
    if (kind < 0.52) {
      // Cumin seed grain
      rsCtx.fillStyle = '#a87c32';
      rsCtx.fillRect(x, y, 3.2, 1.4);
    } else if (kind < 0.82) {
      // Crushed red chili flake
      rsCtx.fillStyle = '#b91c1c';
      rsCtx.fillRect(x, y, 2.6, 2.2);
    } else {
      // Toasted sesame
      rsCtx.fillStyle = '#ead8a6';
      rsCtx.fillRect(x, y, 2.0, 1.4);
    }
  }

  cachedTextures = {
    fleshMap: finalizeTexture(fCanvas, 2, 2, true),
    fleshBump: finalizeTexture(fbCanvas, 2, 2, false),
    fleshRough: finalizeTexture(frCanvas, 2, 2, false),
    concreteMap: finalizeTexture(cCanvas, 1, 1, true),
    concreteBump: finalizeTexture(cbCanvas, 1, 1, false),
    facadeMap: finalizeTexture(wCanvas, 1, 1, true),
    facadeBump: finalizeTexture(wbCanvas, 1, 1, false),
    steelMap: finalizeTexture(sCanvas, 1, 1, true),
    steelBump: finalizeTexture(sbCanvas, 1, 1, false),
    roastMap: finalizeTexture(rCanvas, 1, 1, true),
    roastSpicedMap: finalizeTexture(rsCanvas, 1, 1, true),
    roastBump: finalizeTexture(rbCanvas, 1, 1, false),
  };
  return cachedTextures;
}

/**
 * Custom high-subdivision wrinkled organic body segment geometry:
 * - Annular circumferential folds along Z (body axis)
 * - Longitudinal muscular flutes
 * - Flattened heavy ventral belly (y < 0) so it hugs the street
 */
function getWrinkledSegmentGeometry(): THREE.BufferGeometry {
  if (cachedWrinkledSegGeo) return cachedWrinkledSegGeo;
  const geo = new THREE.SphereGeometry(1, 26, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const theta = Math.atan2(y, x);
    // Annular ridges along length (z) + longitudinal muscle bands
    const annular = Math.sin(z * Math.PI * 5.0) * 0.055;
    const flute = Math.sin(theta * 9.0 + z * 2.5) * 0.028;
    const dorsalArch = y > 0 ? Math.sin(theta) * 0.06 : 0;
    const radialScale = 1 + annular + flute + dorsalArch;

    x *= radialScale;
    y *= radialScale;
    // Flatten underside for heavy ground-hugging Kaiju mass
    if (y < -0.15) {
      y = -0.15 + (y + 0.15) * 0.68;
    }
    z *= 1 + Math.cos(theta * 4.0) * 0.025;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  cachedWrinkledSegGeo = geo;
  return geo;
}

/** Inter-segmental constricting skin-fold ring */
function getRingFoldGeometry(): THREE.BufferGeometry {
  if (cachedRingFoldGeo) return cachedRingFoldGeo;
  const geo = new THREE.TorusGeometry(0.84, 0.18, 12, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(y, x);
    const ripple = 1 + Math.sin(a * 12) * 0.045;
    x *= ripple;
    y *= ripple;
    if (y < -0.25) y = -0.25 + (y + 0.25) * 0.65;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  cachedRingFoldGeo = geo;
  return geo;
}

/** Stubby fleshy ventral proleg / rubble-crushing pad */
function getProlegGeometry(): THREE.BufferGeometry {
  if (cachedProlegGeo) return cachedProlegGeo;
  const geo = new THREE.CylinderGeometry(0.42, 0.56, 1.0, 10, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const bulge = 1 + Math.sin((y + 0.5) * Math.PI * 3.0) * 0.1;
    x *= bulge;
    z *= bulge * 1.15;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  cachedProlegGeo = geo;
  return geo;
}

/** Wrinkled roast meat segment geometry */
function getRoastSegGeometry(): THREE.BufferGeometry {
  if (cachedRoastSegGeo) return cachedRoastSegGeo;
  const geo = new THREE.SphereGeometry(0.5, 18, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const a = Math.atan2(y, z);
    const ripple = 1 + Math.sin(x * 16) * 0.06 + Math.cos(a * 6) * 0.04;
    x *= ripple;
    y *= ripple;
    z *= ripple;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  cachedRoastSegGeo = geo;
  return geo;
}

/**
 * Helper to construct a realistic 3-part structural steel I-beam girder
 */
function buildIBeam(length: number, width: number, depth: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const flangeT = depth * 0.18;
  const webT = width * 0.22;

  const topFlange = new THREE.Mesh(new THREE.BoxGeometry(width, flangeT, length), mat);
  topFlange.position.y = (depth - flangeT) * 0.5;
  topFlange.castShadow = true;
  g.add(topFlange);

  const botFlange = new THREE.Mesh(new THREE.BoxGeometry(width, flangeT, length), mat);
  botFlange.position.y = -(depth - flangeT) * 0.5;
  botFlange.castShadow = true;
  g.add(botFlange);

  const web = new THREE.Mesh(new THREE.BoxGeometry(webT, depth - flangeT * 1.8, length), mat);
  web.castShadow = true;
  g.add(web);

  return g;
}

/**
 * Builds one of 5 distinct, richly detailed architectural ruin debris chunks
 * (no bare single BoxGeometry!)
 */
function buildArchitecturalDebrisChunk(
  kind: DebrisPartKind,
  scaleMult: number,
  concreteMat: THREE.MeshStandardMaterial,
  facadeMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  rebarMat: THREE.MeshStandardMaterial,
  acMat: THREE.MeshStandardMaterial,
  rng: () => number
): THREE.Group {
  const g = new THREE.Group();
  const s = scaleMult * (0.85 + rng() * 0.42);

  if (kind === 'facade_wall') {
    // Fractured exterior wall panel with recessed window mullions & protruding rebar
    const w = (2.8 + rng() * 1.8) * s;
    const h = (2.1 + rng() * 1.4) * s;
    const d = (0.48 + rng() * 0.24) * s;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Recessed window frame lip & dark glass inset
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.56, d * 0.35), steelMat);
    frame.position.z = d * 0.44;
    g.add(frame);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, h * 0.48, d * 0.18), glassMat);
    glass.position.z = d * 0.56;
    g.add(glass);

    // Mullion divider bar
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, h * 0.52, d * 0.24), steelMat);
    mullion.position.z = d * 0.58;
    g.add(mullion);

    // Jagged broken concrete side chunk
    const spall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.34, d * 1.12), concreteMat);
    spall.position.set((rng() - 0.5) * w * 0.45, h * 0.42, 0);
    spall.rotation.z = (rng() - 0.5) * 0.45;
    g.add(spall);

    // Snapped rebar rods jutting out of broken edge
    for (let r = 0; r < 3; r++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.045 * s, (0.9 + rng() * 0.8) * s, 6), rebarMat);
      rod.rotation.z = Math.PI * 0.5 + (rng() - 0.5) * 0.4;
      rod.position.set(w * 0.55, (r - 1) * h * 0.26, (rng() - 0.5) * d * 0.4);
      g.add(rod);
    }
  } else if (kind === 'ibeam_rebar') {
    // Twisted structural I-beam + bent rebar cage + concrete footing chunk
    const beamLen = (3.4 + rng() * 2.2) * s;
    const beam = buildIBeam(beamLen, 0.52 * s, 0.68 * s, steelMat);
    beam.rotation.set((rng() - 0.5) * 0.35, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.35);
    g.add(beam);

    // Concrete chunk still clinging to one end
    const lump = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.85 * s, 0),
      concreteMat
    );
    lump.scale.set(1.2, 0.8, 1.0);
    lump.position.set(0, 0, -beamLen * 0.36);
    lump.castShadow = true;
    g.add(lump);

    // Cluster of bent rebar rods
    for (let r = 0; r < 5; r++) {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042 * s, 0.042 * s, (1.6 + rng() * 1.4) * s, 6),
        rebarMat
      );
      rod.position.set((rng() - 0.5) * 0.65 * s, (rng() - 0.5) * 0.55 * s, (rng() - 0.5) * beamLen * 0.4);
      rod.rotation.set(Math.PI * 0.5 + (rng() - 0.5) * 0.7, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6);
      g.add(rod);
    }
  } else if (kind === 'ac_balcony') {
    // Broken concrete balcony slab + bent guardrail + outdoor AC condenser unit
    const bw = (2.6 + rng() * 1.2) * s;
    const bd = (1.5 + rng() * 0.6) * s;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.34 * s, bd), concreteMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Bent metal balcony railing posts + top rail
    for (const px of [-bw * 0.4, 0, bw * 0.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.95 * s, 0.08 * s), steelMat);
      post.position.set(px, 0.56 * s, bd * 0.42);
      post.rotation.z = (rng() - 0.5) * 0.32;
      g.add(post);
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.86, 0.08 * s, 0.08 * s), steelMat);
    topRail.position.set(0, 1.0 * s, bd * 0.42);
    topRail.rotation.z = (rng() - 0.5) * 0.16;
    g.add(topRail);

    // Outdoor AC condenser unit
    const acW = 1.05 * s;
    const acH = 0.78 * s;
    const acD = 0.48 * s;
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(acW, acH, acD), acMat);
    acBox.position.set(-bw * 0.18, 0.56 * s, -bd * 0.08);
    acBox.rotation.y = (rng() - 0.5) * 0.45;
    acBox.castShadow = true;
    g.add(acBox);

    // Dark recessed circular fan grille on AC unit
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 0.08 * s, 12), glassMat);
    grille.rotation.x = Math.PI * 0.5;
    grille.position.set(-bw * 0.18 - acW * 0.16, 0.56 * s, -bd * 0.08 + acD * 0.5);
    g.add(grille);
  } else if (kind === 'column_stairs') {
    if (rng() > 0.48) {
      // Snapped reinforced concrete structural column with exposed rebar crown
      const colH = (2.8 + rng() * 1.6) * s;
      const colW = (0.95 + rng() * 0.45) * s;
      const col = new THREE.Mesh(new THREE.BoxGeometry(colW, colH, colW), concreteMat);
      col.castShadow = true;
      col.receiveShadow = true;
      g.add(col);

      // Capital / collar fracture ring
      const collar = new THREE.Mesh(new THREE.BoxGeometry(colW * 1.24, 0.36 * s, colW * 1.24), concreteMat);
      collar.position.y = -colH * 0.38;
      g.add(collar);

      // 4 longitudinal rebar bars poking out the sheared top
      for (const [rx, rz] of [
        [-0.3, -0.3],
        [0.3, -0.3],
        [-0.3, 0.3],
        [0.3, 0.3],
      ]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * s, 0.048 * s, 1.15 * s, 6), rebarMat);
        rod.position.set(rx * colW, colH * 0.5 + 0.4 * s, rz * colW);
        rod.rotation.set((rng() - 0.5) * 0.35, 0, (rng() - 0.5) * 0.35);
        g.add(rod);
      }
    } else {
      // Broken precast concrete staircase flight (5 stepped treads!)
      const stepW = (1.8 + rng() * 0.7) * s;
      for (let st = 0; st < 5; st++) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.36 * s, 0.58 * s), concreteMat);
        tread.position.set(0, (st - 2) * 0.32 * s, (st - 2) * 0.44 * s);
        tread.castShadow = true;
        tread.receiveShadow = true;
        g.add(tread);
      }
      // Underside sloped stringer beam
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(stepW * 0.94, 0.34 * s, 2.75 * s), concreteMat);
      stringer.position.set(0, -0.26 * s, 0);
      stringer.rotation.x = -0.62;
      g.add(stringer);
    }
  } else {
    // rooftop_superstructure: Water tank, lattice antenna tower, or skewed billboard steel frame!
    const sub = rng();
    if (sub < 0.36) {
      // Rooftop cylindrical steel water tank on bent legs
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * s, 1.05 * s, 2.15 * s, 14), acMat);
      tank.position.y = 1.45 * s;
      tank.castShadow = true;
      g.add(tank);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.08 * s, 0.42 * s, 14), steelMat);
      cap.position.y = 2.72 * s;
      g.add(cap);

      for (const [lx, lz] of [
        [-0.68, -0.68],
        [0.68, -0.68],
        [-0.68, 0.68],
        [0.68, 0.68],
      ]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 1.35 * s, 0.14 * s), steelMat);
        leg.position.set(lx * s, 0.32 * s, lz * s);
        g.add(leg);
      }
    } else if (sub < 0.72) {
      // Tapered rooftop antenna mast / lattice tower
      const mastH = (4.2 + rng() * 1.8) * s;
      for (let legIdx = 0; legIdx < 4; legIdx++) {
        const a = (legIdx / 4) * Math.PI * 2 + Math.PI * 0.25;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.095 * s, mastH, 6), steelMat);
        leg.position.set(Math.cos(a) * 0.48 * s, mastH * 0.48, Math.sin(a) * 0.48 * s);
        leg.rotation.z = Math.cos(a) * 0.12;
        leg.rotation.x = -Math.sin(a) * 0.12;
        leg.castShadow = true;
        g.add(leg);
      }
      // Cross braces
      for (let b = 0; b < 4; b++) {
        const by = (0.7 + b * 0.95) * s;
        const span = (0.98 - b * 0.16) * s;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(span, 0.08 * s, span), steelMat);
        brace.position.y = by;
        g.add(brace);
      }
      // Top spire + dish
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.06 * s, 1.6 * s, 6), rebarMat);
      spire.position.y = mastH + 0.6 * s;
      g.add(spire);

      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.65 * s, 0.18 * s, 0.26 * s, 12), acMat);
      dish.rotation.z = Math.PI * 0.35;
      dish.position.set(0.52 * s, mastH * 0.78, 0);
      g.add(dish);
    } else {
      // Skewed rooftop billboard steel truss frame
      const fw = (3.4 + rng() * 1.2) * s;
      const fh = (1.8 + rng() * 0.6) * s;
      // Outer truss rails
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.16 * s, 0.18 * s), steelMat);
      topBar.position.y = fh * 0.95;
      g.add(topBar);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.16 * s, 0.18 * s), steelMat);
      botBar.position.y = fh * 0.15;
      g.add(botBar);
      for (let p = -2; p <= 2; p++) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, fh * 0.95, 0.14 * s), steelMat);
        strut.position.set((p / 2) * fw * 0.46, fh * 0.55, 0);
        g.add(strut);
      }
      // Torn partial sheet metal sign backing
      const panel = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.58, fh * 0.72, 0.08 * s), acMat);
      panel.position.set(-fw * 0.14, fh * 0.55, 0.11 * s);
      panel.rotation.z = 0.08;
      panel.castShadow = true;
      g.add(panel);
    }
  }

  return g;
}

/**
 * Builds the Kaiju-grade realistic architectural-organic head:
 * - Multi-layered shattered elevator-shaft concrete collars + dangling steel cables
 * - Deep damp pharyngeal maw lined with jagged broken-staircase teeth
 * - 6 asymmetric articulated mandibles (twisted I-beams + reinforced concrete jaws)
 * - Recessed dark shattered-glass sensory pits inside armor crevices (NO glowing yellow eyes!)
 */
function buildKaijuHead(
  maxRadius: number,
  concreteMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  rebarMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
  rng: () => number
): {
  headGroup: THREE.Group;
  mandibles: MandibleRig[];
  danglingCables: DanglingCableRig[];
  extraFleshMats: THREE.MeshStandardMaterial[];
} {
  const headGroup = new THREE.Group();
  const mandibles: MandibleRig[] = [];
  const danglingCables: DanglingCableRig[] = [];
  const extraFleshMats: THREE.MeshStandardMaterial[] = [];

  const hr = maxRadius * 0.76; // Massive head radius (~3.8m - 5.5m)

  // 1. Multi-layered constricting shattered elevator-shaft concrete collar (3 telescoping rings)
  for (let layer = 0; layer < 3; layer++) {
    const lr = hr * (1.06 - layer * 0.12);
    const lz = -hr * 0.35 + layer * hr * 0.38;
    const panelCount = 8;
    for (let p = 0; p < panelCount; p++) {
      const ang = (p / panelCount) * Math.PI * 2 + layer * 0.32;
      const pw = (lr * Math.PI * 2) / panelCount * 0.88;
      const ph = hr * (0.28 - layer * 0.03);
      const pd = hr * 0.34;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), concreteMat);
      plate.position.set(Math.cos(ang) * lr * 0.88, Math.sin(ang) * lr * 0.82, lz);
      plate.rotation.z = ang + Math.PI * 0.5;
      plate.rotation.x = 0.16 + (rng() - 0.5) * 0.18;
      plate.castShadow = true;
      plate.receiveShadow = true;
      headGroup.add(plate);

      // Steel elevator guide-rail rib on alternating plates
      if (p % 2 === layer % 2) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.18, ph * 1.22, pd * 1.15), steelMat);
        rail.position.copy(plate.position);
        rail.rotation.copy(plate.rotation);
        headGroup.add(rail);
      }
    }
  }

  // 2. Dangling snapped steel elevator cables hanging from the collar rim
  for (let c = 0; c < 8; c++) {
    const side = c < 4 ? -1 : 1;
    const idx = c % 4;
    const pivot = new THREE.Group();
    const ang = side * (0.45 + idx * 0.32);
    pivot.position.set(
      Math.sin(ang) * hr * 0.94,
      -Math.abs(Math.cos(ang)) * hr * 0.42 - hr * 0.18,
      hr * (0.1 + (idx - 1.5) * 0.18)
    );
    const cableLen = hr * (0.55 + rng() * 0.45);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, cableLen, 6), steelMat);
    cable.position.y = -cableLen * 0.5;
    cable.rotation.z = (rng() - 0.5) * 0.22;
    pivot.add(cable);
    headGroup.add(pivot);
    danglingCables.push({
      pivot,
      phaseOffset: rng() * Math.PI * 2,
      swayAmp: 0.16 + rng() * 0.14,
    });
  }

  // 3. Damp, dark pharyngeal oral cavity (deep recessed throat + broken-staircase teeth)
  const throatMat = new THREE.MeshStandardMaterial({
    color: 0x261613,
    roughness: 0.24,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  extraFleshMats.push(throatMat);

  const mawRim = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.62, hr * 0.16, 12, 22), throatMat);
  mawRim.position.set(0, -hr * 0.04, hr * 0.62);
  headGroup.add(mawRim);

  const throatDepth = new THREE.Mesh(
    new THREE.CylinderGeometry(hr * 0.56, hr * 0.26, hr * 0.95, 16, 1, true),
    throatMat
  );
  throatDepth.rotation.x = Math.PI * 0.5;
  throatDepth.position.set(0, -hr * 0.04, hr * 0.22);
  headGroup.add(throatDepth);

  const throatBack = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.28, 12), throatMat);
  throatBack.position.set(0, -hr * 0.04, -hr * 0.24);
  headGroup.add(throatBack);

  // Inner ring of broken concrete stair-step teeth & snapped rebar fangs pointing inward
  const toothCount = 12;
  for (let t = 0; t < toothCount; t++) {
    const a = (t / toothCount) * Math.PI * 2;
    const isRebarFang = t % 3 === 0;
    const tooth = new THREE.Mesh(
      isRebarFang
        ? new THREE.ConeGeometry(hr * 0.075, hr * 0.36, 6)
        : new THREE.BoxGeometry(hr * 0.16, hr * 0.24, hr * 0.18),
      isRebarFang ? rebarMat : concreteMat
    );
    tooth.position.set(
      Math.cos(a) * hr * 0.52,
      -hr * 0.04 + Math.sin(a) * hr * 0.48,
      hr * (0.58 + (t % 2) * 0.08)
    );
    tooth.rotation.z = a + Math.PI * 0.5;
    tooth.rotation.x = -0.45;
    headGroup.add(tooth);
  }

  // 4. 6 Asymmetric, Articulated Kaiju Mandibles (twisted I-beams + jagged concrete jaws)
  const mandibleSpecs: Array<{
    angle: number;
    lengthMult: number;
    widthMult: number;
    axis: 'y' | 'x';
    sign: number;
    amp: number;
    phase: number;
  }> = [
    // Two huge primary lateral jaws (asymmetric sizes!)
    { angle: 0.12, lengthMult: 1.12, widthMult: 1.05, axis: 'y', sign: 1, amp: 0.34, phase: 0.0 },
    { angle: Math.PI - 0.18, lengthMult: 0.98, widthMult: 0.95, axis: 'y', sign: -1, amp: 0.32, phase: 0.55 },
    // Two upper-oblique crushing mandibles
    { angle: 0.88, lengthMult: 0.84, widthMult: 0.82, axis: 'y', sign: 1, amp: 0.28, phase: 1.2 },
    { angle: Math.PI - 0.82, lengthMult: 0.9, widthMult: 0.86, axis: 'y', sign: -1, amp: 0.3, phase: 1.9 },
    // Two lower scraping/scooping mandibles
    { angle: -0.78, lengthMult: 0.78, widthMult: 0.88, axis: 'x', sign: 1, amp: 0.26, phase: 2.5 },
    { angle: -Math.PI + 0.72, lengthMult: 0.86, widthMult: 0.8, axis: 'x', sign: 1, amp: 0.28, phase: 3.1 },
  ];

  for (const spec of mandibleSpecs) {
    const pivot = new THREE.Group();
    const px = Math.cos(spec.angle) * hr * 0.68;
    const py = -hr * 0.04 + Math.sin(spec.angle) * hr * 0.62;
    pivot.position.set(px, py, hr * 0.62);

    const mLen = hr * 0.96 * spec.lengthMult;
    const mW = hr * 0.2 * spec.widthMult;

    // Twisted I-beam core of the mandible
    const girder = buildIBeam(mLen, mW, mW * 1.15, steelMat);
    girder.position.z = mLen * 0.45;
    girder.rotation.z = spec.angle;
    pivot.add(girder);

    // Fractured concrete armor sleeve clamping the base of the mandible
    const jawSleeve = new THREE.Mesh(
      new THREE.BoxGeometry(mW * 1.55, mW * 1.35, mLen * 0.48),
      concreteMat
    );
    jawSleeve.position.z = mLen * 0.22;
    jawSleeve.rotation.z = spec.angle + 0.15;
    jawSleeve.castShadow = true;
    pivot.add(jawSleeve);

    // Inward-curving rebar fang tip
    const tip = new THREE.Mesh(new THREE.ConeGeometry(mW * 0.48, mLen * 0.42, 6), rebarMat);
    tip.rotation.x = Math.PI * 0.5;
    tip.rotation.z = spec.sign * 0.36;
    tip.position.set(-Math.cos(spec.angle) * mW * 0.5, -Math.sin(spec.angle) * mW * 0.4, mLen * 0.95);
    pivot.add(tip);

    const baseRotY = -Math.cos(spec.angle) * 0.24;
    const baseRotX = Math.sin(spec.angle) * 0.2;
    pivot.rotation.set(baseRotX, baseRotY, 0);
    headGroup.add(pivot);

    mandibles.push({
      pivot,
      baseRotX,
      baseRotY,
      baseRotZ: 0,
      swingAmp: spec.amp,
      phaseOffset: spec.phase,
      axis: spec.axis,
      sign: spec.sign,
    });
  }

  // 5. Recessed dark shattered-glass sensory pits tucked inside armor crevices (NO glowing orbs!)
  const sensoryGlassMat = new THREE.MeshStandardMaterial({
    color: 0x162028,
    roughness: 0.16,
    metalness: 0.62,
  });
  for (const side of [-1, 1]) {
    // Deep armored brow hood shadowing the sensory pit
    const brow = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.46, hr * 0.24, hr * 0.56), concreteMat);
    brow.position.set(side * hr * 0.68, hr * 0.44, hr * 0.42);
    brow.rotation.set(0.22, side * 0.35, side * -0.26);
    brow.castShadow = true;
    headGroup.add(brow);

    // Cluster of 3 small dark fractured glass facets deep inside the crevice
    for (let k = 0; k < 3; k++) {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(hr * (0.11 - k * 0.018), 0),
        k === 0 ? sensoryGlassMat : glassMat
      );
      shard.scale.set(1.1, 0.72, 0.55);
      shard.position.set(
        side * hr * (0.62 + k * 0.07),
        hr * (0.28 - k * 0.06),
        hr * (0.52 - k * 0.12)
      );
      shard.rotation.set(k * 0.5, side * 0.4, k * 0.3);
      headGroup.add(shard);
    }
  }

  return { headGroup, mandibles, danglingCables, extraFleshMats };
}

/**
 * Main factory: Constructs a Kaiju-scale BuildingGiantMaggot (28m~40m long, 5.0m~7.2m trunk radius)
 * with 14~16 multi-layered biological segments, 55~70 diverse architectural debris chunks,
 * and a realistic articulated mandible head.
 */
export function buildGiantBuildingMaggot(b: DestructibleBuilding): BuiltGiantMaggotRig {
  const tex = getSharedTextures();
  const rng = seededRand(b.id * 9301 + 49297);
  const group = new THREE.Group();

  // 1. Dynamic Kaiju scaling from actual building height & footprint
  const footprintRadius = Math.sqrt(b.hx * b.hz);
  const length = clamp(28.0 + (b.height - 18.0) * 0.48 + (footprintRadius - 6.2) * 1.15, 28.0, 40.0);
  const maxRadius = clamp(5.0 + (b.height - 18.0) * 0.068 + (footprintRadius - 6.2) * 0.38, 5.0, 7.2);
  const segCount = clamp(Math.round(14 + ((length - 28.0) / 12.0) * 2), 14, 16);

  const chunks: GiantRubbleChunk[] = [];
  const segments: THREE.Mesh[] = [];
  const segmentRigs: GiantSegmentRig[] = [];
  const segWorldPositions: THREE.Vector3[] = [];
  const segRadii: number[] = [];
  const fleshMats: THREE.MeshStandardMaterial[] = [];
  const shellMats: THREE.MeshStandardMaterial[] = [];
  const baseFleshColors: THREE.Color[] = [];
  const baseShellColors: THREE.Color[] = [];

  // Desaturate building wall color slightly for realistic dust-covered rubble
  const wallTint = new THREE.Color(b.wallColor).lerp(new THREE.Color(0x8a867e), 0.38);
  const winTint = new THREE.Color(b.windowColor).lerp(new THREE.Color(0x1f2832), 0.55);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: wallTint,
    map: tex.concreteMap,
    bumpMap: tex.concreteBump,
    bumpScale: 0.35,
    roughness: 0.88,
    metalness: 0.04,
  });
  const facadeMat = new THREE.MeshStandardMaterial({
    color: wallTint.clone().lerp(new THREE.Color(0xffffff), 0.15),
    map: tex.facadeMap,
    bumpMap: tex.facadeBump,
    bumpScale: 0.28,
    roughness: 0.72,
    metalness: 0.12,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: winTint,
    roughness: 0.22,
    metalness: 0.52,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x585c62,
    map: tex.steelMap,
    bumpMap: tex.steelBump,
    bumpScale: 0.22,
    roughness: 0.56,
    metalness: 0.74,
  });
  const rebarMat = new THREE.MeshStandardMaterial({
    color: 0x6b432d,
    map: tex.steelMap,
    roughness: 0.68,
    metalness: 0.62,
  });
  const acMat = new THREE.MeshStandardMaterial({
    color: 0xb8b6ae,
    map: tex.concreteMap,
    roughness: 0.62,
    metalness: 0.28,
  });

  const sharedShellMats = [concreteMat, facadeMat, glassMat, steelMat, rebarMat, acMat];
  for (const sm of sharedShellMats) {
    shellMats.push(sm);
    baseShellColors.push(sm.color.clone());
  }

  // 2. Build 14~16 multi-layered larval segments (wrinkled trunk + inter-segmental ring fold + paired ventral prolegs)
  const segGeo = getWrinkledSegmentGeometry();
  const ringGeo = getRingFoldGeometry();
  const prolegGeo = getProlegGeometry();

  // Share 3 subtly varied flesh materials across segments (fast draw & smooth roasting color transitions)
  const fleshTints = [0xd8cfba, 0xc9be9f, 0xb8aa8b];
  const sharedFleshPool: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < fleshTints.length; i++) {
    const fm = new THREE.MeshStandardMaterial({
      color: fleshTints[i],
      map: tex.fleshMap,
      bumpMap: tex.fleshBump,
      bumpScale: 0.42,
      roughnessMap: tex.fleshRough,
      roughness: 0.64,
      metalness: 0.04,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    });
    sharedFleshPool.push(fm);
    fleshMats.push(fm);
    baseFleshColors.push(fm.color.clone());
  }

  const ringFoldMat = new THREE.MeshStandardMaterial({
    color: 0x877a63,
    map: tex.fleshMap,
    bumpMap: tex.fleshBump,
    bumpScale: 0.5,
    roughness: 0.78,
    metalness: 0.03,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });
  fleshMats.push(ringFoldMat);
  baseFleshColors.push(ringFoldMat.color.clone());

  const prolegMat = new THREE.MeshStandardMaterial({
    color: 0x6f634f,
    map: tex.fleshMap,
    bumpMap: tex.fleshBump,
    bumpScale: 0.48,
    roughness: 0.84,
    metalness: 0.02,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });
  fleshMats.push(prolegMat);
  baseFleshColors.push(prolegMat.color.clone());

  const segSpacing = length / Math.max(1, segCount - 1);

  for (let s = 0; s < segCount; s++) {
    const u = s / (segCount - 1); // 0 = tail, 1 = head
    // Realistic grub silhouette: plump mid-posterior, tapered tail, stout muscular anterior
    const taper =
      0.46 +
      Math.sin(Math.pow(u, 0.82) * Math.PI) * 0.56 +
      (u > 0.75 ? (u - 0.75) * 0.22 : 0);

    const rx = maxRadius * taper;
    const ry = maxRadius * taper * 0.92;
    const rz = Math.max(segSpacing * 0.76, maxRadius * taper * 0.64);

    const segGroup = new THREE.Group();
    segGroup.visible = false;

    const bodyMesh = new THREE.Mesh(segGeo, sharedFleshPool[s % sharedFleshPool.length]);
    bodyMesh.scale.set(rx, ry, rz);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    segGroup.add(bodyMesh);

    // Inter-segmental constriction ring fold (all segments except tail tip)
    let ringMesh: THREE.Mesh | null = null;
    if (s > 0) {
      ringMesh = new THREE.Mesh(ringGeo, ringFoldMat);
      ringMesh.scale.set(rx * 0.96, ry * 0.92, segSpacing * 0.42);
      ringMesh.position.z = -segSpacing * 0.46;
      ringMesh.castShadow = true;
      segGroup.add(ringMesh);
    }

    // Paired ventral stubby prolegs / rubble-crushing pads
    let leftLeg: THREE.Mesh | null = null;
    let rightLeg: THREE.Mesh | null = null;
    if (s >= 1 && s <= segCount - 2) {
      const legR = rx * 0.24;
      const legH = ry * 0.44;
      leftLeg = new THREE.Mesh(prolegGeo, prolegMat);
      leftLeg.scale.set(legR, legH, legR * 1.15);
      leftLeg.position.set(-rx * 0.62, -ry * 0.68, 0);
      leftLeg.rotation.z = 0.34;
      leftLeg.castShadow = true;
      segGroup.add(leftLeg);

      rightLeg = new THREE.Mesh(prolegGeo, prolegMat);
      rightLeg.scale.set(legR, legH, legR * 1.15);
      rightLeg.position.set(rx * 0.62, -ry * 0.68, 0);
      rightLeg.rotation.z = -0.34;
      rightLeg.castShadow = true;
      segGroup.add(rightLeg);
    }

    group.add(segGroup);
    segments.push(bodyMesh);
    segmentRigs.push({
      group: segGroup,
      bodyMesh,
      ringMesh,
      leftLeg,
      rightLeg,
      baseRadiusX: rx,
      baseRadiusY: ry,
      baseRadiusZ: rz,
      u,
    });
    segWorldPositions.push(new THREE.Vector3(b.x, 0, b.z));
    segRadii.push(rx);
  }

  // 3. Spawn 56 ~ 70 diverse architectural debris chunks from the shattered building
  const chunkCount = clamp(Math.round(56 + ((length - 28.0) / 12.0) * 14), 56, 70);
  const scaleMult = clamp(maxRadius / 5.4, 0.92, 1.38);

  for (let i = 0; i < chunkCount; i++) {
    let kind: DebrisPartKind;
    // Ensure rich, balanced mix of all 5 architectural ruin types
    if (i < 6) {
      kind = 'rooftop_superstructure';
    } else {
      const r = rng();
      if (r < 0.34) kind = 'facade_wall';
      else if (r < 0.58) kind = 'ibeam_rebar';
      else if (r < 0.78) kind = 'ac_balcony';
      else kind = 'column_stairs';
    }

    const mesh = buildArchitecturalDebrisChunk(
      kind,
      scaleMult,
      concreteMat,
      facadeMat,
      glassMat,
      steelMat,
      rebarMat,
      acMat,
      rng
    );

    // Initial shatter position inside actual building volume
    const rx = b.x + (rng() - 0.5) * b.hx * 1.85;
    const ry = 1.4 + rng() * Math.max(10, b.height * 0.85);
    const rz = b.z + (rng() - 0.5) * b.hz * 1.85;
    mesh.position.set(rx, ry, rz);
    group.add(mesh);

    const ang = Math.atan2(rz - b.z, rx - b.x) + (rng() - 0.5) * 0.7;
    const spd = 6.5 + rng() * 14.5;

    // Assign to a segment (rooftop superstructures jam asymmetrically into dorsal mid-ridge!)
    const segIdx =
      kind === 'rooftop_superstructure'
        ? clamp(Math.floor(segCount * (0.28 + rng() * 0.48)), 2, segCount - 3)
        : clamp(Math.floor((i / chunkCount) * (segCount - 1)) + (rng() > 0.5 ? 1 : 0), 0, segCount - 1);

    const segRig = segmentRigs[segIdx];
    const srX = segRig.baseRadiusX;
    const srY = segRig.baseRadiusY;

    // Compute snug armor socket offset on dorsal/lateral carapace of assigned segment
    let localOffset: THREE.Vector3;
    let targetLocalRot: THREE.Euler;

    if (kind === 'rooftop_superstructure') {
      // Skewed rooftop tank / antenna / billboard jammed asymmetrically into dorsal ridge
      const side = rng() > 0.5 ? 1 : -1;
      localOffset = new THREE.Vector3(
        side * srX * (0.14 + rng() * 0.28),
        srY * (0.76 + rng() * 0.16),
        (rng() - 0.5) * segSpacing * 0.45
      );
      targetLocalRot = new THREE.Euler(
        (rng() - 0.5) * 0.55,
        (rng() - 0.5) * 1.4,
        side * -(0.22 + rng() * 0.42)
      );
    } else {
      // Distribute around upper 210° carapace arc (dorsal + upper flanks)
      const arcAngle = (rng() - 0.5) * Math.PI * 1.18; // -106° .. +106° from straight up
      const embedDepth = 0.84 + rng() * 0.16;
      localOffset = new THREE.Vector3(
        Math.sin(arcAngle) * srX * embedDepth,
        Math.cos(arcAngle) * srY * embedDepth,
        (rng() - 0.5) * segSpacing * 0.65
      );
      targetLocalRot = new THREE.Euler(
        (rng() - 0.5) * 0.45,
        (rng() - 0.5) * 0.8,
        -arcAngle * 0.85 + (rng() - 0.5) * 0.35
      );
    }

    // Staggered wave delay during assembly (0.0 .. 0.38)
    const assembleDelay = (segIdx / segCount) * 0.24 + rng() * 0.14;

    chunks.push({
      mesh,
      kind,
      pos: new THREE.Vector3(rx, ry, rz),
      vel: new THREE.Vector3(Math.cos(ang) * spd, 6.5 + rng() * 12.5, Math.sin(ang) * spd),
      rot: new THREE.Euler(rng() * 6.28, rng() * 6.28, rng() * 6.28),
      rotVel: new THREE.Vector3((rng() - 0.5) * 5.2, (rng() - 0.5) * 5.2, (rng() - 0.5) * 5.2),
      startAssemblePos: new THREE.Vector3(),
      startAssembleRot: new THREE.Euler(),
      targetLocalRot,
      assembleDelay,
      segIndex: segIdx,
      localOffset,
    });
  }

  // 4. Build the realistic Kaiju mandible head
  const { headGroup, mandibles, danglingCables, extraFleshMats } = buildKaijuHead(
    maxRadius,
    concreteMat,
    steelMat,
    rebarMat,
    glassMat,
    rng
  );
  for (const ef of extraFleshMats) {
    fleshMats.push(ef);
    baseFleshColors.push(ef.color.clone());
  }
  headGroup.visible = false;
  group.add(headGroup);

  return {
    group,
    length,
    radius: maxRadius,
    segCount,
    chunks,
    segments,
    segmentRigs,
    segWorldPositions,
    segRadii,
    fleshMats,
    shellMats,
    baseFleshColors,
    baseShellColors,
    headGroup,
    mandibles,
    danglingCables,
  };
}

/**
 * Builds a realistic, appetizing seared roast maggot meat mesh (regular or giant):
 * - Segmented wrinkled roast silhouette with procedural Maillard sear + cumin/chili texture
 * - Crisp char grill marks, glistening low-roughness rendered fat (NO cheap emissive glow!)
 * - Roasted marrow bone + subtle grounded pickup indicator ring
 */
export function buildRoastedMeatMesh(
  kind: 'regular' | 'giant',
  spiced: boolean,
  matBone: THREE.Material
): THREE.Group {
  const tex = getSharedTextures();
  const g = new THREE.Group();
  const isGiant = kind === 'giant';
  const scale = isGiant ? 3.2 : 1.0;

  const meatMat = new THREE.MeshStandardMaterial({
    color: spiced ? 0xebccb0 : isGiant ? 0xdcb492 : 0xe4be9c,
    map: spiced || isGiant ? tex.roastSpicedMap : tex.roastMap,
    bumpMap: tex.roastBump,
    bumpScale: isGiant ? 0.16 : 0.08,
    roughness: 0.28,
    metalness: 0.05,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const segGeo = getRoastSegGeometry();
  const segs = isGiant ? 5 : 3;
  for (let i = 0; i < segs; i++) {
    const u = segs > 1 ? i / (segs - 1) - 0.5 : 0;
    const t = u * 0.88 * scale;
    const r = (0.36 - Math.abs(u) * 0.14) * scale;
    const chunk = new THREE.Mesh(segGeo, meatMat);
    chunk.scale.set(r * 2.05, r * 1.48, r * 1.85);
    chunk.position.set(t, 0.34 * scale, 0);
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    g.add(chunk);
  }

  // Dark crispy grill char stripes + cumin/herb crust crumbs
  const charMat = new THREE.MeshStandardMaterial({ color: 0x261006, roughness: 0.82 });
  const stripePositions = isGiant ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.22, 0, 0.22];
  for (const sx of stripePositions) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055 * scale, 0.035 * scale, 0.56 * scale), charMat);
    stripe.position.set(sx * scale, 0.56 * scale, 0);
    stripe.rotation.y = 0.22;
    g.add(stripe);
  }

  // Roasted marrow bone running through the roast
  const boneShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.06 * scale, 1.48 * scale, 10), matBone);
  boneShaft.rotation.z = Math.PI * 0.5;
  boneShaft.position.set(0, 0.34 * scale, 0);
  boneShaft.castShadow = true;
  g.add(boneShaft);

  const knobGeo = new THREE.SphereGeometry(0.08 * scale, 10, 8);
  for (const side of [-1, 1]) {
    for (const oy of [-0.055, 0.055]) {
      const knob = new THREE.Mesh(knobGeo, matBone);
      knob.position.set(side * 0.75 * scale, (0.34 + oy) * scale, 0);
      g.add(knob);
    }
  }

  // Subtle grounded pickup ring (restrained, non-blinding)
  const ringMat = new THREE.MeshBasicMaterial({
    color: isGiant ? 0xd97706 : spiced ? 0xeab308 : 0xc26d2d,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isGiant ? 0.52 : 0.38,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.48 * scale, 0.62 * scale, 28), ringMat);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.03;
  g.add(ring);

  return g;
}
