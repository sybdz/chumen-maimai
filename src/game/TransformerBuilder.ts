import * as THREE from 'three';

export type TransformerVehicleKind = 'sedan' | 'taxi' | 'suv' | 'bus' | 'van';

export interface TransformerRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  chestL: THREE.Group;
  chestR: THREE.Group;
  doorWingL: THREE.Group;
  doorWingR: THREE.Group;
  backpack: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  nozzleTip: THREE.Object3D;
  hasFlamethrower: boolean;
  scale: number;
  height: number;
  baseTorsoY: number;
  basePelvisY: number;
  baseHeadY: number;
  armBaseX: number;
  armBaseY: number;
  wingBaseYaw: number;
  wingBaseRoll: number;
}

/** Deterministic PRNG for procedural metallic grain, scratches & rivets */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared procedural textures, BufferGeometries, and PBR Materials.
 * Allocated once and reused across all Transformers to sustain 60fps with 14+ active mechs.
 */
class TransformerSharedBank {
  // Procedural textures
  public readonly paintBumpMap: THREE.CanvasTexture | null;
  public readonly paintRoughnessMap: THREE.CanvasTexture | null;
  public readonly metalBumpMap: THREE.CanvasTexture | null;
  public readonly metalRoughnessMap: THREE.CanvasTexture | null;
  public readonly tireBumpMap: THREE.CanvasTexture | null;
  public readonly plateMap: THREE.CanvasTexture | null;
  public readonly hazardMap: THREE.CanvasTexture | null;
  public readonly taxiSignMap: THREE.CanvasTexture | null;
  public readonly busSignMap: THREE.CanvasTexture | null;

  // Shared PBR materials
  public readonly matEndoSteel: THREE.MeshStandardMaterial;
  public readonly matDarkMachinery: THREE.MeshStandardMaterial;
  public readonly matMattePlastic: THREE.MeshStandardMaterial;
  public readonly matChrome: THREE.MeshStandardMaterial;
  public readonly matBrushedAlloy: THREE.MeshStandardMaterial;
  public readonly matHydraulicHose: THREE.MeshStandardMaterial;
  public readonly matBrassFitting: THREE.MeshStandardMaterial;
  public readonly matTireRubber: THREE.MeshStandardMaterial;
  public readonly matBrakeCaliper: THREE.MeshStandardMaterial;
  public readonly matBrakeRotor: THREE.MeshStandardMaterial;
  public readonly matLaminatedGlass: THREE.MeshStandardMaterial;
  public readonly matHeadlightBowl: THREE.MeshStandardMaterial;
  public readonly matHeadlightBulb: THREE.MeshStandardMaterial;
  public readonly matHeadlightLens: THREE.MeshStandardMaterial;
  public readonly matTurnSignal: THREE.MeshStandardMaterial;
  public readonly matExhaustSoot: THREE.MeshStandardMaterial;
  public readonly matOpticHousing: THREE.MeshStandardMaterial;
  public readonly matOpticLens: THREE.MeshStandardMaterial;
  public readonly matFuelTank: THREE.MeshStandardMaterial;
  public readonly matPilotIgniter: THREE.MeshStandardMaterial;
  public readonly matPlate: THREE.MeshStandardMaterial;
  public readonly matHazard: THREE.MeshStandardMaterial;
  public readonly matTaxiSign: THREE.MeshStandardMaterial;
  public readonly matBusSign: THREE.MeshStandardMaterial;

  // Cached automotive paint materials keyed by hex color
  private paintCache = new Map<number, THREE.MeshStandardMaterial>();

  // Shared reusable BufferGeometries
  public readonly geoBox = new THREE.BoxGeometry(1, 1, 1);
  public readonly geoCyl8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  public readonly geoCyl12 = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  public readonly geoCyl16 = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
  public readonly geoSphere10 = new THREE.SphereGeometry(0.5, 10, 8);
  public readonly geoTorusTire = new THREE.TorusGeometry(0.36, 0.145, 10, 18);
  public readonly geoBevelPlate: THREE.BufferGeometry;
  public readonly geoFenderArch: THREE.BufferGeometry;
  public readonly geoCoilSpring: THREE.BufferGeometry;
  public readonly geoFuelHose: THREE.BufferGeometry;
  public readonly geoWaistCable: THREE.BufferGeometry;

  constructor() {
    const paintMaps = this.buildPaintMaps();
    this.paintBumpMap = paintMaps.bump;
    this.paintRoughnessMap = paintMaps.rough;

    const metalMaps = this.buildMetalMaps();
    this.metalBumpMap = metalMaps.bump;
    this.metalRoughnessMap = metalMaps.rough;

    this.tireBumpMap = this.buildTireTreadMap();
    this.plateMap = this.buildLicensePlateMap();
    this.hazardMap = this.buildHazardMap();
    this.taxiSignMap = this.buildTaxiSignMap();
    this.busSignMap = this.buildBusSignMap();

    this.matEndoSteel = new THREE.MeshStandardMaterial({
      color: 0x303640,
      metalness: 0.84,
      roughness: 0.4,
      bumpMap: this.metalBumpMap,
      bumpScale: 0.016,
      roughnessMap: this.metalRoughnessMap,
    });

    this.matDarkMachinery = new THREE.MeshStandardMaterial({
      color: 0x1c2026,
      metalness: 0.72,
      roughness: 0.5,
      bumpMap: this.metalBumpMap,
      bumpScale: 0.014,
      roughnessMap: this.metalRoughnessMap,
    });

    this.matMattePlastic = new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      metalness: 0.08,
      roughness: 0.86,
      bumpMap: this.metalBumpMap,
      bumpScale: 0.005,
    });

    this.matChrome = new THREE.MeshStandardMaterial({
      color: 0xd8dfe8,
      metalness: 0.96,
      roughness: 0.13,
    });

    this.matBrushedAlloy = new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      metalness: 0.88,
      roughness: 0.27,
      roughnessMap: this.metalRoughnessMap,
    });

    this.matHydraulicHose = new THREE.MeshStandardMaterial({
      color: 0x201e1d,
      metalness: 0.18,
      roughness: 0.78,
    });

    this.matBrassFitting = new THREE.MeshStandardMaterial({
      color: 0x8f6b3e,
      metalness: 0.85,
      roughness: 0.34,
    });

    this.matTireRubber = new THREE.MeshStandardMaterial({
      color: 0x16171a,
      metalness: 0.04,
      roughness: 0.92,
      bumpMap: this.tireBumpMap,
      bumpScale: 0.032,
    });

    this.matBrakeCaliper = new THREE.MeshStandardMaterial({
      color: 0x7c2620,
      metalness: 0.45,
      roughness: 0.44,
    });

    this.matBrakeRotor = new THREE.MeshStandardMaterial({
      color: 0x737b86,
      metalness: 0.88,
      roughness: 0.32,
    });

    // Realistic automotive laminated windshield glass (deep grey-green tint, NO neon cyan)
    this.matLaminatedGlass = new THREE.MeshStandardMaterial({
      color: 0x1b2b2c,
      metalness: 0.82,
      roughness: 0.12,
      emissive: 0x091415,
      emissiveIntensity: 0.14,
    });

    this.matHeadlightBowl = new THREE.MeshStandardMaterial({
      color: 0xcad2dc,
      metalness: 0.95,
      roughness: 0.1,
    });

    this.matHeadlightBulb = new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: 0xffd79a,
      emissiveIntensity: 0.72,
      metalness: 0.1,
      roughness: 0.2,
    });

    this.matHeadlightLens = new THREE.MeshStandardMaterial({
      color: 0xd5dfe6,
      metalness: 0.2,
      roughness: 0.08,
      transparent: true,
      opacity: 0.36,
    });

    this.matTurnSignal = new THREE.MeshStandardMaterial({
      color: 0xb86214,
      emissive: 0x6e3508,
      emissiveIntensity: 0.22,
      metalness: 0.2,
      roughness: 0.28,
    });

    this.matExhaustSoot = new THREE.MeshStandardMaterial({
      color: 0x101113,
      metalness: 0.25,
      roughness: 0.95,
    });

    this.matOpticHousing = new THREE.MeshStandardMaterial({
      color: 0x111317,
      metalness: 0.65,
      roughness: 0.4,
    });

    // Deep-set realistic optical sensor lens (subtle warm crimson-amber, not a neon block)
    this.matOpticLens = new THREE.MeshStandardMaterial({
      color: 0x521814,
      emissive: 0xd43d1a,
      emissiveIntensity: 0.95,
      metalness: 0.55,
      roughness: 0.14,
    });

    this.matFuelTank = new THREE.MeshStandardMaterial({
      color: 0x862b22,
      metalness: 0.44,
      roughness: 0.46,
      bumpMap: this.paintBumpMap,
      bumpScale: 0.014,
      roughnessMap: this.paintRoughnessMap,
    });

    this.matPilotIgniter = new THREE.MeshStandardMaterial({
      color: 0xe68a1e,
      emissive: 0xc2410c,
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.35,
    });

    this.matPlate = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.plateMap,
      metalness: 0.3,
      roughness: 0.45,
    });

    this.matHazard = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.hazardMap,
      metalness: 0.2,
      roughness: 0.62,
    });

    this.matTaxiSign = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.taxiSignMap,
      emissive: 0x7c5812,
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });

    this.matBusSign = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.busSignMap,
      emissive: 0x4a3410,
      emissiveIntensity: 0.32,
      roughness: 0.32,
    });

    this.geoBevelPlate = this.buildBevelPlateGeometry();
    this.geoFenderArch = this.buildFenderArchGeometry();
    this.geoCoilSpring = this.buildCoilSpringGeometry();
    this.geoFuelHose = this.buildCurvedTubeGeometry([
      new THREE.Vector3(0.0, 0.0, 0.0),
      new THREE.Vector3(0.08, 0.06, 0.12),
      new THREE.Vector3(0.04, -0.02, 0.28),
      new THREE.Vector3(-0.08, -0.05, 0.36),
    ], 0.028);
    this.geoWaistCable = this.buildCurvedTubeGeometry([
      new THREE.Vector3(0.0, 0.28, -0.05),
      new THREE.Vector3(0.11, 0.14, 0.08),
      new THREE.Vector3(0.09, -0.04, 0.05),
      new THREE.Vector3(0.0, -0.22, -0.04),
    ], 0.026);
  }

  /** Retrieve or create realistic automotive metallic clearcoat paint material */
  public getPaintMaterial(paintHex: number): THREE.MeshStandardMaterial {
    const existing = this.paintCache.get(paintHex);
    if (existing) return existing;

    // Ground the paint slightly into realistic industrial/automotive saturation
    const col = new THREE.Color(paintHex);
    const hsl = { h: 0, s: 0, l: 0 };
    col.getHSL(hsl);
    hsl.s = Math.min(hsl.s, 0.62);
    hsl.l = THREE.MathUtils.clamp(hsl.l, 0.18, 0.72);
    col.setHSL(hsl.h, hsl.s, hsl.l);

    const mat = new THREE.MeshStandardMaterial({
      color: col,
      metalness: 0.66,
      roughness: 0.31,
      bumpMap: this.paintBumpMap,
      bumpScale: 0.018,
      roughnessMap: this.paintRoughnessMap,
    });
    this.paintCache.set(paintHex, mat);
    return mat;
  }

  /** Procedural car-paint bump & roughness maps: fine metallic flake, panel seams, rivets, edge wear/grime */
  private buildPaintMaps(): { bump: THREE.CanvasTexture | null; rough: THREE.CanvasTexture | null } {
    const size = 256;
    const bPair = createCanvas(size, size);
    const rPair = createCanvas(size, size);
    if (!bPair || !rPair) return { bump: null, rough: null };

    const [bCanvas, bCtx] = bPair;
    const [rCanvas, rCtx] = rPair;
    const rand = makeRng(4207);

    // Base smooth clearcoat
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#484848'; // ~0.28 roughness base
    rCtx.fillRect(0, 0, size, size);

    // Micro-brushed grain & metallic clearcoat flake
    for (let i = 0; i < 950; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 6 + rand() * 26;
      const v = 122 + Math.floor(rand() * 14);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, len, 1);

      const rv = 62 + Math.floor(rand() * 28);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, len, 1);
    }

    // Stamped automotive panel seam lines
    const drawSeam = (x1: number, y1: number, x2: number, y2: number) => {
      bCtx.strokeStyle = '#282828';
      bCtx.lineWidth = 2.5;
      bCtx.beginPath();
      bCtx.moveTo(x1, y1);
      bCtx.lineTo(x2, y2);
      bCtx.stroke();

      // Subtle bevel highlight next to seam
      bCtx.strokeStyle = '#a4a4a4';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(x1 + 1.5, y1 + 1.5);
      bCtx.lineTo(x2 + 1.5, y2 + 1.5);
      bCtx.stroke();

      // Grime & matte roughness inside seam
      rCtx.strokeStyle = '#c8c8c8';
      rCtx.lineWidth = 4;
      rCtx.beginPath();
      rCtx.moveTo(x1, y1);
      rCtx.lineTo(x2, y2);
      rCtx.stroke();
    };

    drawSeam(0, 128, size, 128);
    drawSeam(128, 0, 128, size);
    drawSeam(12, 12, size - 12, 12);
    drawSeam(12, size - 12, size - 12, size - 12);

    // Rivets along panel seams
    const drawRivet = (rx: number, ry: number) => {
      bCtx.fillStyle = '#363636';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 2.4, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.fillStyle = '#bcbcbc';
      bCtx.beginPath();
      bCtx.arc(rx - 0.5, ry - 0.5, 1.4, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = '#9a9a9a';
      rCtx.beginPath();
      rCtx.arc(rx, ry, 3.0, 0, Math.PI * 2);
      rCtx.fill();
    };

    for (let k = 24; k < size; k += 32) {
      drawRivet(k, 22);
      drawRivet(k, size - 22);
      drawRivet(k, 118);
      drawRivet(22, k);
    }

    // Subtle edge wear & road oil/grime smudges
    for (let i = 0; i < 45; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gr = 6 + rand() * 18;
      const grad = rCtx.createRadialGradient(gx, gy, 1, gx, gy, gr);
      grad.addColorStop(0, 'rgba(185,185,185,0.45)');
      grad.addColorStop(1, 'rgba(185,185,185,0)');
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.arc(gx, gy, gr, 0, Math.PI * 2);
      rCtx.fill();
    }

    return {
      bump: finalizeTexture(bCanvas, 1, 1, false),
      rough: finalizeTexture(rCanvas, 1, 1, false),
    };
  }

  /** Procedural forged steel & machined endoskeleton maps */
  private buildMetalMaps(): { bump: THREE.CanvasTexture | null; rough: THREE.CanvasTexture | null } {
    const size = 128;
    const bPair = createCanvas(size, size);
    const rPair = createCanvas(size, size);
    if (!bPair || !rPair) return { bump: null, rough: null };

    const [bCanvas, bCtx] = bPair;
    const [rCanvas, rCtx] = rPair;
    const rand = makeRng(9137);

    bCtx.fillStyle = '#7c7c7c';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, size, size);

    // Directional machined steel brushing
    for (let y = 0; y < size; y++) {
      const v = 112 + Math.floor(rand() * 28);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(0, y, size, 1);

      const rv = 84 + Math.floor(rand() * 44);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, size, 1);
    }

    // Structural ribs & recessed bolts
    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 2;
    bCtx.strokeRect(4, 4, size - 8, size - 8);
    bCtx.beginPath();
    bCtx.moveTo(0, 64);
    bCtx.lineTo(size, 64);
    bCtx.stroke();

    for (let x = 16; x < size; x += 32) {
      bCtx.fillStyle = '#c8c8c8';
      bCtx.fillRect(x - 2, 10, 4, 4);
      bCtx.fillRect(x - 2, size - 14, 4, 4);
      rCtx.fillStyle = '#b4b4b4';
      rCtx.fillRect(x - 3, 9, 6, 6);
    }

    return {
      bump: finalizeTexture(bCanvas, 2, 2, false),
      rough: finalizeTexture(rCanvas, 2, 2, false),
    };
  }

  /** Procedural vulcanized rubber tire tread bump map */
  private buildTireTreadMap(): THREE.CanvasTexture | null {
    const pair = createCanvas(128, 128);
    if (!pair) return null;
    const [canvas, ctx] = pair;
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, 0, 128, 128);

    // Directional chevron tread blocks
    ctx.fillStyle = '#d4d4d4';
    for (let y = 0; y < 128; y += 16) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(56, y + 6);
      ctx.lineTo(56, y + 13);
      ctx.lineTo(8, y + 7);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(120, y);
      ctx.lineTo(72, y + 6);
      ctx.lineTo(72, y + 13);
      ctx.lineTo(120, y + 7);
      ctx.closePath();
      ctx.fill();
    }
    return finalizeTexture(canvas, 4, 2, false);
  }

  /** Miniature automotive license plate texture for waist bumper skirt */
  private buildLicensePlateMap(): THREE.CanvasTexture | null {
    const pair = createCanvas(128, 48);
    if (!pair) return null;
    const [canvas, ctx] = pair;
    ctx.fillStyle = '#1b498a';
    ctx.fillRect(0, 0, 128, 48);
    ctx.strokeStyle = '#dce4ee';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 120, 40);
    ctx.fillStyle = '#e5edf5';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A·8M291', 64, 25);
    // Subtle weathering
    ctx.fillStyle = 'rgba(30,28,24,0.16)';
    ctx.fillRect(0, 34, 128, 14);
    return finalizeTexture(canvas, 1, 1, true);
  }

  /** Weathered industrial hazard stripe texture for flamethrower fuel tank bands */
  private buildHazardMap(): THREE.CanvasTexture | null {
    const pair = createCanvas(128, 64);
    if (!pair) return null;
    const [canvas, ctx] = pair;
    ctx.fillStyle = '#b98618';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#1d1e20';
    for (let x = -64; x < 192; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 14, 0);
      ctx.lineTo(x - 14, 64);
      ctx.lineTo(x - 28, 64);
      ctx.closePath();
      ctx.fill();
    }
    return finalizeTexture(canvas, 2, 1, true);
  }

  /** Taxi roof sign texture */
  private buildTaxiSignMap(): THREE.CanvasTexture | null {
    const pair = createCanvas(128, 48);
    if (!pair) return null;
    const [canvas, ctx] = pair;
    ctx.fillStyle = '#d9a520';
    ctx.fillRect(0, 0, 128, 48);
    ctx.strokeStyle = '#1e2024';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 122, 42);
    ctx.fillStyle = '#181a1d';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAXI', 64, 25);
    return finalizeTexture(canvas, 1, 1, true);
  }

  /** City bus route lightbox texture */
  private buildBusSignMap(): THREE.CanvasTexture | null {
    const pair = createCanvas(256, 64);
    if (!pair) return null;
    const [canvas, ctx] = pair;
    ctx.fillStyle = '#15181c';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#47505c';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = '#d98a2b';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('808  MAI-PLAZA', 128, 33);
    return finalizeTexture(canvas, 1, 1, true);
  }

  /** Chamfered stamped armor plate (1x1x0.16 centered) */
  private buildBevelPlateGeometry(): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    const hw = 0.46;
    const hh = 0.46;
    const cut = 0.08;
    shape.moveTo(-hw + cut, -hh);
    shape.lineTo(hw - cut, -hh);
    shape.lineTo(hw, -hh + cut);
    shape.lineTo(hw, hh - cut);
    shape.lineTo(hw - cut, hh);
    shape.lineTo(-hw + cut, hh);
    shape.lineTo(-hw, hh - cut);
    shape.lineTo(-hw, -hh + cut);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    geo.center();
    geo.scale(1, 1, 1 / 0.2);
    return geo;
  }

  /** Curved wheel-arch fender guard geometry */
  private buildFenderArchGeometry(): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    const outerR = 0.58;
    const innerR = 0.44;
    const segs = 12;
    for (let i = 0; i <= segs; i++) {
      const a = -0.18 + (i / segs) * (Math.PI + 0.36);
      const x = Math.cos(a) * outerR;
      const y = Math.sin(a) * outerR;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    for (let i = segs; i >= 0; i--) {
      const a = -0.18 + (i / segs) * (Math.PI + 0.36);
      shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.02,
      bevelThickness: 0.02,
    });
    geo.center();
    return geo;
  }

  /** Helical shock absorber coil spring */
  private buildCoilSpringGeometry(): THREE.BufferGeometry {
    const pts: THREE.Vector3[] = [];
    const turns = 4.5;
    const steps = 36;
    const radius = 0.085;
    const height = 0.46;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(angle) * radius, (t - 0.5) * height, Math.sin(angle) * radius));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 32, 0.018, 6, false);
  }

  private buildCurvedTubeGeometry(points: THREE.Vector3[], radius: number): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3(points);
    return new THREE.TubeGeometry(curve, 12, radius, 6, false);
  }
}

let sharedBank: TransformerSharedBank | null = null;
function getBank(): TransformerSharedBank {
  if (!sharedBank) {
    sharedBank = new TransformerSharedBank();
  }
  return sharedBank;
}

/** Helper to create a scaled, positioned mesh cleanly */
function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  castShadow = false
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  if (castShadow) m.castShadow = true;
  parent.add(m);
  return m;
}

/**
 * Multi-part automotive wheel assembly:
 * treaded rubber tire + recessed dish + 5-spoke aluminum alloy rim + chrome hub + brake rotor & caliper
 */
function buildWheelAssembly(bank: TransformerSharedBank, wheelScale: number, side: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  const s = wheelScale;

  // Rubber outer tire (oriented so wheel axle runs along local X)
  const tire = new THREE.Mesh(bank.geoTorusTire, bank.matTireRubber);
  tire.rotation.y = Math.PI / 2;
  tire.scale.set(s, s, s * 1.15);
  tire.castShadow = true;
  g.add(tire);

  // Recessed rim barrel
  addPart(g, bank.geoCyl16, bank.matDarkMachinery, 0.52 * s, 0.22 * s, 0.52 * s, 0, 0, 0, 0, 0, Math.PI / 2);

  // Brake rotor disc tucked slightly inward
  addPart(g, bank.geoCyl12, bank.matBrakeRotor, 0.42 * s, 0.05 * s, 0.42 * s, -side * 0.03 * s, 0, 0, 0, 0, Math.PI / 2);

  // Red-oxide brake caliper gripping upper-rear rotor
  addPart(g, bank.geoBox, bank.matBrakeCaliper, 0.09 * s, 0.16 * s, 0.11 * s, side * 0.02 * s, 0.14 * s, -0.09 * s);

  // 5-spoke brushed alloy wheel face
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(bank.geoBox, bank.matBrushedAlloy);
    spoke.scale.set(0.035 * s, 0.24 * s, 0.052 * s);
    spoke.position.set(side * 0.075 * s, Math.cos(a) * 0.11 * s, Math.sin(a) * 0.11 * s);
    spoke.rotation.x = a;
    g.add(spoke);
  }

  // Outer alloy rim lip
  addPart(g, bank.geoCyl16, bank.matBrushedAlloy, 0.56 * s, 0.03 * s, 0.56 * s, side * 0.09 * s, 0, 0, 0, 0, Math.PI / 2);

  // Center chrome hub & lug cap
  addPart(g, bank.geoCyl8, bank.matChrome, 0.14 * s, 0.08 * s, 0.14 * s, side * 0.085 * s, 0, 0, 0, 0, Math.PI / 2);

  return g;
}

/** Real automotive headlight assembly: chrome reflector bowl + warm halogen bulb + clear lens + amber turn signal */
function buildHeadlightAssembly(bank: TransformerSharedBank, s: number, side: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  // Matte housing bezel
  addPart(g, bank.geoBox, bank.matMattePlastic, 0.32 * s, 0.16 * s, 0.1 * s);
  // Chrome reflector bowl
  addPart(g, bank.geoBox, bank.matHeadlightBowl, 0.24 * s, 0.11 * s, 0.06 * s, -side * 0.015 * s, 0, 0.032 * s);
  // Dual warm-white halogen filaments/projectors
  addPart(g, bank.geoCyl12, bank.matHeadlightBulb, 0.075 * s, 0.04 * s, 0.075 * s, -side * 0.05 * s, 0, 0.052 * s, Math.PI / 2);
  addPart(g, bank.geoCyl12, bank.matHeadlightBulb, 0.06 * s, 0.04 * s, 0.06 * s, side * 0.04 * s, 0, 0.052 * s, Math.PI / 2);
  // Subtle amber outer turn signal
  addPart(g, bank.geoBox, bank.matTurnSignal, 0.055 * s, 0.1 * s, 0.05 * s, side * 0.125 * s, 0, 0.035 * s);
  // Outer clear lens cover
  addPart(g, bank.geoBox, bank.matHeadlightLens, 0.3 * s, 0.14 * s, 0.025 * s, 0, 0, 0.068 * s);
  return g;
}

/** Articulated Car Door "Wing" with window frame, B-pillar, glass, side mirror & door handle */
function buildCarDoorWing(
  bank: TransformerSharedBank,
  paintMat: THREE.Material,
  s: number,
  side: -1 | 1,
  kind: TransformerVehicleKind
): THREE.Group {
  const wing = new THREE.Group();
  const isVan = kind === 'van';
  const isBus = kind === 'bus';
  const doorLen = (isVan ? 1.28 : isBus ? 1.18 : 1.05) * s;
  const lowerH = (isVan || isBus ? 0.52 : 0.44) * s;
  const upperH = (isVan ? 0.44 : 0.38) * s;

  // Hinge pivot bracket
  addPart(wing, bank.geoCyl8, bank.matEndoSteel, 0.12 * s, 0.28 * s, 0.12 * s, 0, 0, 0);

  // Lower stamped car-door panel (extends outward along +side*X)
  const midX = side * (doorLen * 0.5 + 0.06 * s);
  addPart(wing, bank.geoBevelPlate, paintMat, doorLen, lowerH, 0.095 * s, midX, 0, 0, 0, 0, 0, true);

  // Lower matte rub-strip molding
  addPart(wing, bank.geoBox, bank.matMattePlastic, doorLen * 0.94, 0.065 * s, 0.12 * s, midX, -lowerH * 0.28, 0.015 * s);

  // Recessed door handle
  addPart(wing, bank.geoBox, bank.matMattePlastic, 0.15 * s, 0.045 * s, 0.06 * s, side * (doorLen * 0.72), lowerH * 0.26, 0.06 * s);
  addPart(wing, bank.geoBox, bank.matChrome, 0.11 * s, 0.022 * s, 0.04 * s, side * (doorLen * 0.72), lowerH * 0.26, 0.08 * s);

  // Window frame: top rail, B-pillar & A-pillar
  const winY = lowerH * 0.5 + upperH * 0.5;
  addPart(wing, bank.geoBox, paintMat, doorLen * 0.88, 0.06 * s, 0.08 * s, midX - side * 0.04 * s, lowerH * 0.5 + upperH, 0);
  // B-pillar vertical divider
  addPart(wing, bank.geoBox, bank.matMattePlastic, 0.07 * s, upperH, 0.075 * s, side * (doorLen * 0.88), winY, 0);
  // Front A-pillar angled strut
  addPart(wing, bank.geoBox, paintMat, 0.07 * s, upperH * 1.12, 0.075 * s, side * (doorLen * 0.16), winY, 0, 0, 0, side * 0.26);

  // Laminated side window glass
  addPart(wing, bank.geoBox, bank.matLaminatedGlass, doorLen * 0.7, upperH * 0.84, 0.035 * s, side * (doorLen * 0.54), winY, 0);

  // Wing mirror on front corner of door
  addPart(wing, bank.geoBox, bank.matMattePlastic, 0.09 * s, 0.05 * s, 0.06 * s, side * (doorLen * 0.18), lowerH * 0.45, 0.08 * s);
  addPart(wing, bank.geoBox, paintMat, 0.14 * s, 0.1 * s, 0.11 * s, side * (doorLen * 0.16), lowerH * 0.49, 0.15 * s);

  // Van sliding-door rail track detail
  if (isVan) {
    addPart(wing, bank.geoBox, bank.matBrushedAlloy, doorLen * 0.86, 0.035 * s, 0.05 * s, midX, 0.02 * s, 0.07 * s);
  }
  // Taxi subtle hazard/checker side trim
  if (kind === 'taxi') {
    addPart(wing, bank.geoBox, bank.matHazard, doorLen * 0.88, 0.075 * s, 0.04 * s, midX, -0.02 * s, 0.065 * s);
  }

  return wing;
}

/** Heavy industrial arm-mounted flamethrower: dual fuel tanks, pressure gauge, perforated barrel shroud, pilot nozzle & fuel hose */
function buildFlamethrowerCannon(bank: TransformerSharedBank, s: number, side: -1 | 1): { grp: THREE.Group; tip: THREE.Object3D } {
  const g = new THREE.Group();

  // Heavy weapon mounting rail clamped to outer forearm
  addPart(g, bank.geoBox, bank.matDarkMachinery, 0.22 * s, 0.18 * s, 0.85 * s, 0, 0, 0.2 * s);

  // Main inner chrome fuel barrel + outer dark gunmetal perforated heat shroud
  addPart(g, bank.geoCyl12, bank.matChrome, 0.12 * s, 1.24 * s, 0.12 * s, 0, 0, 0.58 * s, Math.PI / 2);
  addPart(g, bank.geoCyl12, bank.matEndoSteel, 0.2 * s, 0.92 * s, 0.2 * s, 0, 0, 0.54 * s, Math.PI / 2, 0, 0, true);

  // Cooling vent slots / ribs along barrel shroud
  for (let k = 0; k < 5; k++) {
    const zOff = 0.24 * s + k * 0.15 * s;
    addPart(g, bank.geoCyl12, bank.matDarkMachinery, 0.225 * s, 0.04 * s, 0.225 * s, 0, 0, zOff, Math.PI / 2);
  }

  // Flared muzzle cone & ignition pilot bracket
  addPart(g, bank.geoCyl12, bank.matDarkMachinery, 0.24 * s, 0.14 * s, 0.24 * s, 0, 0, 1.14 * s, Math.PI / 2);
  addPart(g, bank.geoBox, bank.matBrushedAlloy, 0.045 * s, 0.09 * s, 0.2 * s, 0, -0.13 * s, 1.12 * s);
  addPart(g, bank.geoSphere10, bank.matPilotIgniter, 0.075 * s, 0.075 * s, 0.075 * s, 0, -0.1 * s, 1.24 * s);

  // Dual pressurized fuel cylinders mounted side-by-side on outer bracket
  for (const dz of [-0.14, 0.14]) {
    const tx = side * 0.22 * s;
    const ty = 0.12 * s;
    const tz = 0.18 * s + dz * s;
    addPart(g, bank.geoCyl12, bank.matFuelTank, 0.18 * s, 0.56 * s, 0.18 * s, tx, ty, tz, Math.PI / 2, 0, 0, true);
    // Hemispherical end caps
    addPart(g, bank.geoSphere10, bank.matFuelTank, 0.18 * s, 0.18 * s, 0.18 * s, tx, ty, tz + 0.28 * s);
    addPart(g, bank.geoSphere10, bank.matFuelTank, 0.18 * s, 0.18 * s, 0.18 * s, tx, ty, tz - 0.28 * s);
    // Clamping straps + hazard warning band
    addPart(g, bank.geoCyl12, bank.matHazard, 0.195 * s, 0.08 * s, 0.195 * s, tx, ty, tz, Math.PI / 2);
    addPart(g, bank.geoCyl12, bank.matMattePlastic, 0.2 * s, 0.04 * s, 0.2 * s, tx, ty, tz + 0.16 * s, Math.PI / 2);
    addPart(g, bank.geoCyl12, bank.matMattePlastic, 0.2 * s, 0.04 * s, 0.2 * s, tx, ty, tz - 0.16 * s, Math.PI / 2);
  }

  // Brass pressure gauge & valve manifold
  addPart(g, bank.geoCyl8, bank.matBrassFitting, 0.08 * s, 0.06 * s, 0.08 * s, side * 0.16 * s, 0.24 * s, 0.32 * s);
  addPart(g, bank.geoCyl8, bank.matChrome, 0.06 * s, 0.025 * s, 0.06 * s, side * 0.16 * s, 0.27 * s, 0.32 * s);

  // Braided fuel feed hose from tank manifold into barrel breech
  const hose = new THREE.Mesh(bank.geoFuelHose, bank.matHydraulicHose);
  hose.scale.set(side * s, s, s);
  hose.position.set(side * 0.14 * s, 0.1 * s, 0.12 * s);
  g.add(hose);

  const tip = new THREE.Object3D();
  tip.position.set(0, 0, 1.32 * s);
  g.add(tip);

  return { grp: g, tip };
}

/**
 * Build a detailed, modular, automotive-part-assembled Transformer Mech rig!
 * Supports vehicle-type differentiation (sedan / taxi / suv / van / bus) and staged morph animation.
 */
export function buildTransformerRig(
  paintHex: number,
  scale: number,
  hasFlamethrower: boolean,
  kind: TransformerVehicleKind
): TransformerRig {
  const bank = getBank();
  const paintMat = bank.getPaintMaterial(paintHex);
  const s = scale;
  const isBus = kind === 'bus';
  const isSuv = kind === 'suv';
  const isVan = kind === 'van';
  const isTaxi = kind === 'taxi';

  const wMult = isBus ? 1.18 : isVan ? 1.08 : isSuv ? 1.06 : 1.0;
  const wheelScale = (isSuv ? 1.18 : isBus ? 1.12 : 1.0) * s;

  const root = new THREE.Group();

  // ============================================================
  // 1. PELVIS & WAIST BUMPER SKIRT (with License Plate & Hydraulics)
  // ============================================================
  const basePelvisY = 1.46 * s;
  const pelvis = new THREE.Group();
  pelvis.position.set(0, basePelvisY, 0);
  root.add(pelvis);

  // Forged steel hip block + universal waist gimbal
  addPart(pelvis, bank.geoBox, bank.matEndoSteel, 0.96 * wMult * s, 0.36 * s, 0.56 * s, 0, 0, 0, 0, 0, 0, true);
  addPart(pelvis, bank.geoCyl12, bank.matDarkMachinery, 0.36 * s, 0.28 * s, 0.36 * s, 0, 0.24 * s, 0);
  // Chrome hip axle shaft
  addPart(pelvis, bank.geoCyl12, bank.matChrome, 0.16 * s, 1.12 * wMult * s, 0.16 * s, 0, -0.04 * s, 0, 0, 0, Math.PI / 2);

  // Dual lumbar hydraulic pistons connecting pelvis to torso
  for (const side of [-1, 1] as const) {
    // Dark lower cylinder
    addPart(pelvis, bank.geoCyl8, bank.matDarkMachinery, 0.1 * s, 0.32 * s, 0.1 * s, side * 0.26 * wMult * s, 0.24 * s, 0.08 * s, 0, 0, -side * 0.14);
    // Chrome upper piston rod
    addPart(pelvis, bank.geoCyl8, bank.matChrome, 0.06 * s, 0.34 * s, 0.06 * s, side * 0.29 * wMult * s, 0.42 * s, 0.08 * s, 0, 0, -side * 0.14);
    // Exposed waist hydraulic cable
    const cable = new THREE.Mesh(bank.geoWaistCable, bank.matHydraulicHose);
    cable.scale.set(side * s, s, s);
    cable.position.set(side * 0.34 * wMult * s, 0.22 * s, 0.02 * s);
    pelvis.add(cable);
  }

  // Front waist skirt = folded automotive bumper + miniature license plate!
  addPart(pelvis, bank.geoBevelPlate, paintMat, 0.88 * wMult * s, 0.22 * s, 0.18 * s, 0, -0.02 * s, 0.34 * s, 0.12);
  addPart(pelvis, bank.geoBox, bank.matMattePlastic, 0.94 * wMult * s, 0.12 * s, 0.14 * s, 0, -0.14 * s, 0.36 * s);
  addPart(pelvis, bank.geoBox, bank.matPlate, 0.34 * s, 0.12 * s, 0.03 * s, 0, -0.04 * s, 0.425 * s, 0.12);

  // SUV bull-bar push bumper accent on waist
  if (isSuv) {
    addPart(pelvis, bank.geoCyl8, bank.matDarkMachinery, 0.055 * s, 0.72 * s, 0.055 * s, 0, -0.04 * s, 0.48 * s, 0, 0, Math.PI / 2);
    for (const side of [-1, 1] as const) {
      addPart(pelvis, bank.geoCyl8, bank.matDarkMachinery, 0.05 * s, 0.26 * s, 0.05 * s, side * 0.24 * s, -0.04 * s, 0.46 * s);
    }
  }

  // Side hip rocker-panel skirts & rear bumper skirt
  for (const side of [-1, 1] as const) {
    addPart(pelvis, bank.geoBevelPlate, paintMat, 0.16 * s, 0.34 * s, 0.52 * s, side * 0.56 * wMult * s, -0.06 * s, 0.02 * s, 0, 0, -side * 0.16);
  }
  addPart(pelvis, bank.geoBox, bank.matMattePlastic, 0.86 * wMult * s, 0.22 * s, 0.14 * s, 0, -0.06 * s, -0.32 * s);

  // ============================================================
  // 2. UPPER TORSO (Endoskeleton + Split Hood Chest + Grille + Headlights + Windshield)
  // ============================================================
  const baseTorsoY = 2.16 * s;
  const torso = new THREE.Group();
  torso.position.set(0, baseTorsoY, 0);
  root.add(torso);

  // Inner forged steel ribcage & vertebral hydraulic spine
  addPart(torso, bank.geoBox, bank.matEndoSteel, 1.18 * wMult * s, 0.94 * s, 0.66 * s, 0, 0.02 * s, -0.02 * s, 0, 0, 0, true);
  addPart(torso, bank.geoCyl12, bank.matChrome, 0.14 * s, 0.72 * s, 0.14 * s, 0, -0.22 * s, -0.26 * s);
  for (let r = 0; r < 3; r++) {
    addPart(torso, bank.geoBox, bank.matDarkMachinery, 0.34 * s, 0.09 * s, 0.18 * s, 0, -0.4 * s + r * 0.16 * s, -0.28 * s);
  }

  // Clavicle linkage struts connecting sternum to shoulder sockets
  for (const side of [-1, 1] as const) {
    addPart(torso, bank.geoCyl8, bank.matBrushedAlloy, 0.08 * s, 0.58 * wMult * s, 0.08 * s, side * 0.58 * wMult * s, 0.44 * s, 0.06 * s, 0, 0, side * 1.25);
    // Shoulder ball-socket housing
    addPart(torso, bank.geoSphere10, bank.matDarkMachinery, 0.36 * s, 0.36 * s, 0.36 * s, side * 0.82 * wMult * s, 0.34 * s, 0);
  }

  // Symmetrical Split Angled Car Hood Chest Armor (chestL & chestR)
  const buildChestHalf = (side: -1 | 1): THREE.Group => {
    const half = new THREE.Group();
    half.position.set(side * 0.39 * wMult * s, 0.12 * s, 0.35 * s);
    half.rotation.y = -side * 0.14;
    half.rotation.x = 0.08;

    // Main stamped car-hood panel
    addPart(half, bank.geoBevelPlate, paintMat, 0.72 * wMult * s, 0.78 * s, 0.24 * s, 0, 0, 0, 0, 0, 0, true);
    // Stamped hood character rib / crease line
    addPart(half, bank.geoBox, paintMat, 0.09 * s, 0.64 * s, 0.06 * s, side * 0.12 * s, 0.04 * s, 0.12 * s, 0, 0, -side * 0.08);
    // Angled laminated windshield glass chest plate (deep grey-green, NOT cyan)
    addPart(half, bank.geoBox, bank.matMattePlastic, 0.54 * wMult * s, 0.34 * s, 0.06 * s, -side * 0.02 * s, 0.18 * s, 0.13 * s, -0.18);
    addPart(half, bank.geoBox, bank.matLaminatedGlass, 0.48 * wMult * s, 0.28 * s, 0.045 * s, -side * 0.02 * s, 0.18 * s, 0.148 * s, -0.18);
    // Windshield wiper blade detail
    addPart(half, bank.geoBox, bank.matMattePlastic, 0.32 * s, 0.022 * s, 0.025 * s, -side * 0.04 * s, 0.07 * s, 0.175 * s, -0.18, 0, side * 0.22);

    // Real automotive headlight assembly on outer chest corner
    const headlight = buildHeadlightAssembly(bank, s, side);
    headlight.position.set(side * 0.22 * wMult * s, -0.16 * s, 0.13 * s);
    headlight.rotation.y = side * 0.12;
    half.add(headlight);

    return half;
  };

  const chestL = buildChestHalf(-1);
  const chestR = buildChestHalf(1);
  torso.add(chestL);
  torso.add(chestR);

  // Radiator Grille with REAL Multi-Slat Louvers (abs / lower sternum)
  const grilleW = (isBus ? 0.96 : 0.76) * wMult * s;
  const grilleH = (isBus ? 0.54 : 0.42) * s;
  const grilleY = -0.3 * s;
  const grilleZ = 0.38 * s;
  addPart(torso, bank.geoBox, bank.matMattePlastic, grilleW, grilleH, 0.14 * s, 0, grilleY, grilleZ);
  // Chrome grille surround frame
  addPart(torso, bank.geoBox, bank.matBrushedAlloy, grilleW + 0.05 * s, 0.035 * s, 0.16 * s, 0, grilleY + grilleH * 0.5, grilleZ + 0.01 * s);
  addPart(torso, bank.geoBox, bank.matBrushedAlloy, grilleW + 0.05 * s, 0.035 * s, 0.16 * s, 0, grilleY - grilleH * 0.5, grilleZ + 0.01 * s);
  // Vertical center grille bar
  addPart(torso, bank.geoBox, bank.matEndoSteel, 0.055 * s, grilleH, 0.16 * s, 0, grilleY, grilleZ + 0.015 * s);
  // Horizontal real louver slats (6 slats; 8 for double-tier bus grille)
  const slatCount = isBus ? 7 : 5;
  for (let k = 0; k < slatCount; k++) {
    const frac = (k + 0.5) / slatCount - 0.5;
    addPart(
      torso,
      bank.geoBox,
      bank.matChrome,
      grilleW * 0.92,
      0.022 * s,
      0.05 * s,
      0,
      grilleY + frac * grilleH * 0.84,
      grilleZ + 0.068 * s,
      0.24
    );
  }

  // Bus route destination lightbox across upper chest brow
  if (isBus) {
    addPart(torso, bank.geoBox, bank.matMattePlastic, 1.06 * s, 0.24 * s, 0.14 * s, 0, 0.56 * s, 0.42 * s, -0.08);
    addPart(torso, bank.geoBox, bank.matBusSign, 0.96 * s, 0.18 * s, 0.03 * s, 0, 0.56 * s, 0.49 * s, -0.08);
  }

  // ============================================================
  // 3. BACKPACK (Folded Roof/Trunk + Twin Smoked Exhaust Pipes + Kind Mods)
  // ============================================================
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.1 * s, -0.44 * s);
  torso.add(backpack);

  if (isVan) {
    // Squared-off commercial cargo-box backpack with rear double-door seam
    addPart(backpack, bank.geoBevelPlate, paintMat, 1.18 * s, 1.08 * s, 0.54 * s, 0, 0.05 * s, -0.14 * s, 0, 0, 0, true);
    addPart(backpack, bank.geoBox, bank.matMattePlastic, 0.035 * s, 0.96 * s, 0.06 * s, 0, 0.05 * s, -0.41 * s);
    addPart(backpack, bank.geoBox, bank.matBrushedAlloy, 0.18 * s, 0.04 * s, 0.05 * s, 0.16 * s, -0.06 * s, -0.42 * s);
  } else if (isBus) {
    // Heavy twin engine-bay pods
    addPart(backpack, bank.geoBevelPlate, paintMat, 1.38 * s, 1.12 * s, 0.56 * s, 0, 0.06 * s, -0.16 * s, 0, 0, 0, true);
    for (const side of [-1, 1] as const) {
      addPart(backpack, bank.geoBox, bank.matDarkMachinery, 0.44 * s, 0.62 * s, 0.18 * s, side * 0.36 * s, -0.08 * s, -0.42 * s);
    }
  } else {
    // Folded car roof & trunk decklid
    addPart(backpack, bank.geoBevelPlate, paintMat, 1.06 * s, 0.88 * s, 0.38 * s, 0, 0.04 * s, -0.08 * s, 0.06, 0, 0, true);
    addPart(backpack, bank.geoBox, bank.matLaminatedGlass, 0.78 * s, 0.32 * s, 0.05 * s, 0, 0.22 * s, -0.27 * s, 0.12);
    if (kind === 'sedan') {
      // Low-profile trunk spoiler lip
      addPart(backpack, bank.geoBox, bank.matMattePlastic, 1.12 * s, 0.06 * s, 0.18 * s, 0, 0.48 * s, -0.24 * s, -0.18);
    }
  }

  // Twin upward-angled exhaust stacks with smoked-soot tips
  for (const side of [-1, 1] as const) {
    const exX = side * 0.46 * wMult * s;
    addPart(backpack, bank.geoCyl12, bank.matChrome, 0.11 * s, 0.92 * s, 0.11 * s, exX, 0.38 * s, -0.24 * s, -0.12, 0, -side * 0.06);
    // Perforated heat shield sleeve
    addPart(backpack, bank.geoCyl12, bank.matDarkMachinery, 0.14 * s, 0.44 * s, 0.14 * s, exX, 0.28 * s, -0.23 * s, -0.12, 0, -side * 0.06);
    // Smoked exhaust tip interior
    addPart(backpack, bank.geoCyl8, bank.matExhaustSoot, 0.085 * s, 0.08 * s, 0.085 * s, exX + side * 0.03 * s, 0.84 * s, -0.29 * s, -0.12, 0, -side * 0.06);
  }

  // Taxi roof light sign mounted above collar/backpack
  if (isTaxi) {
    addPart(backpack, bank.geoBox, bank.matMattePlastic, 0.62 * s, 0.06 * s, 0.22 * s, 0, 0.56 * s, -0.02 * s);
    addPart(backpack, bank.geoBox, bank.matTaxiSign, 0.54 * s, 0.2 * s, 0.18 * s, 0, 0.68 * s, -0.02 * s);
  }

  // SUV rugged roof luggage rack folded onto upper backpack
  if (isSuv) {
    for (const side of [-1, 1] as const) {
      addPart(backpack, bank.geoBox, bank.matMattePlastic, 0.06 * s, 0.88 * s, 0.07 * s, side * 0.48 * s, 0.14 * s, -0.32 * s);
    }
    for (const cy of [-0.16, 0.14, 0.42]) {
      addPart(backpack, bank.geoBox, bank.matMattePlastic, 0.96 * s, 0.05 * s, 0.05 * s, 0, cy * s, -0.34 * s);
    }
  }

  // ============================================================
  // 4. CAR DOOR "WINGS" (Left & Right, animated during morph!)
  // ============================================================
  const wingBaseYaw = 0.52;
  const wingBaseRoll = 0.22;

  const doorWingL = buildCarDoorWing(bank, paintMat, s, -1, kind);
  doorWingL.position.set(-0.56 * wMult * s, 0.26 * s, -0.34 * s);
  doorWingL.rotation.set(0, wingBaseYaw, -wingBaseRoll);
  torso.add(doorWingL);

  const doorWingR = buildCarDoorWing(bank, paintMat, s, 1, kind);
  doorWingR.position.set(0.56 * wMult * s, 0.26 * s, -0.34 * s);
  doorWingR.rotation.set(0, -wingBaseYaw, wingBaseRoll);
  torso.add(doorWingR);

  // ============================================================
  // 5. HEAD ASSEMBLY (Hydraulic Neck + Layered Helmet + Deep-Set Optic Lenses)
  // ============================================================
  const baseHeadY = 0.72 * s;
  const head = new THREE.Group();
  head.position.set(0, baseHeadY, 0.06 * s);
  torso.add(head);

  // Articulated neck hydraulic column + side pistons
  addPart(head, bank.geoCyl12, bank.matEndoSteel, 0.22 * s, 0.24 * s, 0.22 * s, 0, -0.1 * s, 0);
  for (const side of [-1, 1] as const) {
    addPart(head, bank.geoCyl8, bank.matChrome, 0.045 * s, 0.22 * s, 0.045 * s, side * 0.13 * s, -0.1 * s, 0.04 * s, 0, 0, -side * 0.18);
  }

  // Forged steel inner cranium
  addPart(head, bank.geoBox, bank.matEndoSteel, 0.44 * s, 0.42 * s, 0.46 * s, 0, 0.16 * s, 0, 0, 0, 0, true);

  // Deep-set optic sensor recess under brow shade
  addPart(head, bank.geoBox, bank.matOpticHousing, 0.36 * s, 0.13 * s, 0.1 * s, 0, 0.19 * s, 0.21 * s);
  // Twin precision optical sensor lenses (subtle warm crimson-amber, NOT a neon block)
  for (const side of [-1, 1] as const) {
    addPart(head, bank.geoCyl8, bank.matChrome, 0.08 * s, 0.03 * s, 0.08 * s, side * 0.095 * s, 0.19 * s, 0.252 * s, Math.PI / 2);
    addPart(head, bank.geoCyl8, bank.matOpticLens, 0.062 * s, 0.035 * s, 0.062 * s, side * 0.095 * s, 0.19 * s, 0.258 * s, Math.PI / 2);
  }

  // Painted brow visor hood (眉骨遮光罩) & crown helmet plates
  addPart(head, bank.geoBevelPlate, paintMat, 0.52 * s, 0.18 * s, 0.54 * s, 0, 0.36 * s, 0.02 * s, 0.08);
  addPart(head, bank.geoBox, paintMat, 0.48 * s, 0.075 * s, 0.14 * s, 0, 0.275 * s, 0.245 * s, 0.22);
  // Central forehead crest
  addPart(head, bank.geoBox, bank.matBrushedAlloy, 0.08 * s, 0.18 * s, 0.48 * s, 0, 0.44 * s, 0.02 * s);

  // Cheek guards & articulated jaw/chin armor (下颌护甲)
  for (const side of [-1, 1] as const) {
    addPart(head, bank.geoBox, paintMat, 0.1 * s, 0.28 * s, 0.42 * s, side * 0.24 * s, 0.12 * s, 0.02 * s, 0, 0, -side * 0.1);
    // Side comms antennae & cooling fins
    addPart(head, bank.geoBox, bank.matDarkMachinery, 0.06 * s, 0.18 * s, 0.16 * s, side * 0.28 * s, 0.18 * s, -0.02 * s);
    addPart(head, bank.geoBox, bank.matBrushedAlloy, 0.04 * s, 0.34 * s, 0.08 * s, side * 0.3 * s, 0.38 * s, -0.04 * s, -0.18, 0, -side * 0.18);
  }
  addPart(head, bank.geoBox, bank.matBrushedAlloy, 0.26 * s, 0.12 * s, 0.14 * s, 0, 0.05 * s, 0.22 * s, -0.12);
  addPart(head, bank.geoBox, paintMat, 0.16 * s, 0.08 * s, 0.1 * s, 0, -0.01 * s, 0.24 * s);

  // ============================================================
  // 6. ARTICULATED ARMS (Shoulder Tire + Fender Pauldron + Hydraulics + Mechanical Hand)
  // ============================================================
  const armBaseX = 1.06 * wMult * s;
  const armBaseY = 0.38 * s;

  const buildArm = (
    side: -1 | 1,
    withFlame: boolean
  ): { arm: THREE.Group; forearm: THREE.Group; tip: THREE.Object3D } => {
    const arm = new THREE.Group();
    arm.position.set(side * armBaseX, armBaseY, 0);
    torso.add(arm);

    // Shoulder endoskeleton pivot & upper pauldron
    addPart(arm, bank.geoBox, bank.matEndoSteel, 0.38 * s, 0.36 * s, 0.42 * s, 0, 0.02 * s, 0);
    addPart(arm, bank.geoBevelPlate, paintMat, 0.54 * s, 0.24 * s, 0.58 * s, side * 0.06 * s, 0.24 * s, 0, 0, 0, -side * 0.18, true);

    // Curved fender / wheel-arch guard over outer shoulder tire
    const fender = new THREE.Mesh(bank.geoFenderArch, paintMat);
    fender.rotation.y = Math.PI / 2;
    fender.scale.set(wheelScale * 0.96, wheelScale * 0.96, wheelScale * 0.88);
    fender.position.set(side * 0.22 * s, 0.06 * s, 0);
    arm.add(fender);

    // Multi-part automotive wheel embedded in outer shoulder
    const shoulderWheel = buildWheelAssembly(bank, wheelScale * 0.92, side);
    shoulderWheel.position.set(side * 0.26 * s, 0.02 * s, 0);
    arm.add(shoulderWheel);

    // Upper arm forged steel humerus + parallel chrome hydraulic piston
    addPart(arm, bank.geoBox, bank.matEndoSteel, 0.26 * s, 0.68 * s, 0.28 * s, 0, -0.46 * s, 0, 0, 0, 0, true);
    addPart(arm, bank.geoCyl8, bank.matDarkMachinery, 0.09 * s, 0.32 * s, 0.09 * s, side * 0.15 * s, -0.34 * s, -0.06 * s);
    addPart(arm, bank.geoCyl8, bank.matChrome, 0.055 * s, 0.36 * s, 0.055 * s, side * 0.15 * s, -0.56 * s, -0.06 * s);

    // Dual-hinge elbow joint
    addPart(arm, bank.geoCyl12, bank.matDarkMachinery, 0.28 * s, 0.34 * s, 0.28 * s, 0, -0.82 * s, 0, 0, 0, Math.PI / 2);
    addPart(arm, bank.geoCyl8, bank.matChrome, 0.12 * s, 0.38 * s, 0.12 * s, 0, -0.82 * s, 0, 0, 0, Math.PI / 2);

    // Articulated forearm group (pivots at elbow)
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.82 * s, 0);
    forearm.rotation.x = -0.36;
    arm.add(forearm);

    // Inner forearm endoskeleton
    addPart(forearm, bank.geoBox, bank.matEndoSteel, 0.28 * s, 0.72 * s, 0.3 * s, 0, -0.38 * s, 0);
    // Outer forearm armor = repurposed lower door-skirt & bumper guard
    addPart(forearm, bank.geoBevelPlate, paintMat, 0.38 * s, 0.66 * s, 0.34 * s, side * 0.06 * s, -0.36 * s, 0.04 * s, 0, 0, 0, true);
    addPart(forearm, bank.geoBox, bank.matMattePlastic, 0.42 * s, 0.56 * s, 0.1 * s, side * 0.06 * s, -0.36 * s, -0.15 * s);
    // Wrist hydraulic cuff
    addPart(forearm, bank.geoCyl12, bank.matBrushedAlloy, 0.24 * s, 0.12 * s, 0.24 * s, 0, -0.76 * s, 0);

    // Mechanical hand: armored palm + articulated thumb + segmented finger block
    addPart(forearm, bank.geoBox, bank.matEndoSteel, 0.26 * s, 0.22 * s, 0.2 * s, 0, -0.9 * s, 0.02 * s);
    // Knuckle guard
    addPart(forearm, bank.geoBox, bank.matBrushedAlloy, 0.28 * s, 0.08 * s, 0.08 * s, 0, -0.96 * s, 0.12 * s);
    // Segmented fingers (3 distinct mechanical finger blocks)
    for (let f = -1; f <= 1; f++) {
      addPart(forearm, bank.geoBox, bank.matDarkMachinery, 0.068 * s, 0.18 * s, 0.1 * s, f * 0.082 * s, -1.06 * s, 0.06 * s, 0.32);
    }
    // Opposable mechanical thumb
    addPart(forearm, bank.geoBox, bank.matBrushedAlloy, 0.08 * s, 0.16 * s, 0.08 * s, -side * 0.16 * s, -0.94 * s, 0.1 * s, 0.25, 0, side * 0.45);

    let tip = new THREE.Object3D();
    tip.position.set(0, -0.92 * s, 0.45 * s);

    if (withFlame) {
      const cannon = buildFlamethrowerCannon(bank, s, side);
      cannon.grp.position.set(side * 0.22 * s, -0.38 * s, 0.18 * s);
      // Point along forward-down axis matching forearm pose so when arm raises (-1.45 rad) barrel aims straight forward!
      cannon.grp.rotation.x = Math.PI * 0.5;
      forearm.add(cannon.grp);
      tip = cannon.tip;
    } else {
      forearm.add(tip);
    }

    return { arm, forearm, tip };
  };

  const leftArm = buildArm(-1, false);
  const rightArm = buildArm(1, hasFlamethrower);

  // ============================================================
  // 7. ARTICULATED LEGS (Thigh + Knee Hinge + Calf Wheel + Coil Shock + Split Mech Foot)
  // ============================================================
  const buildLeg = (side: -1 | 1): { leg: THREE.Group; shin: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.44 * wMult * s, 1.42 * s, 0);
    root.add(leg);

    // Hip ball-joint
    addPart(leg, bank.geoSphere10, bank.matDarkMachinery, 0.3 * s, 0.3 * s, 0.3 * s, 0, -0.02 * s, 0);

    // Thigh endoskeleton truss + side hydraulic cylinder + front armor plate
    addPart(leg, bank.geoBox, bank.matEndoSteel, 0.32 * s, 0.64 * s, 0.34 * s, 0, -0.36 * s, 0, 0, 0, 0, true);
    addPart(leg, bank.geoBevelPlate, paintMat, 0.36 * s, 0.52 * s, 0.14 * s, 0, -0.34 * s, 0.2 * s, -0.06);
    addPart(leg, bank.geoCyl8, bank.matChrome, 0.065 * s, 0.52 * s, 0.065 * s, side * 0.18 * s, -0.36 * s, -0.04 * s);

    // Dual-hinge mechanical knee joint + kneecap bumper guard
    addPart(leg, bank.geoCyl12, bank.matDarkMachinery, 0.3 * s, 0.38 * s, 0.3 * s, 0, -0.7 * s, 0, 0, 0, Math.PI / 2);
    addPart(leg, bank.geoCyl8, bank.matChrome, 0.12 * s, 0.42 * s, 0.12 * s, 0, -0.7 * s, 0, 0, 0, Math.PI / 2);
    addPart(leg, bank.geoBox, bank.matMattePlastic, 0.32 * s, 0.22 * s, 0.14 * s, 0, -0.68 * s, 0.22 * s, 0.12);

    // Articulated shin/calf group (pivots at knee)
    const shin = new THREE.Group();
    shin.position.set(0, -0.7 * s, 0);
    leg.add(shin);

    // Inner shin steel frame
    addPart(shin, bank.geoBox, bank.matEndoSteel, 0.3 * s, 0.62 * s, 0.32 * s, 0, -0.32 * s, -0.02 * s);
    // Front quarter-panel shin armor
    addPart(shin, bank.geoBevelPlate, paintMat, 0.44 * s, 0.58 * s, 0.22 * s, 0, -0.3 * s, 0.16 * s, 0.05, 0, 0, true);

    // Outer calf wheel-arch fender guard + multi-part automotive wheel!
    const calfFender = new THREE.Mesh(bank.geoFenderArch, paintMat);
    calfFender.rotation.y = Math.PI / 2;
    calfFender.scale.set(wheelScale * 0.94, wheelScale * 0.94, wheelScale * 0.84);
    calfFender.position.set(side * 0.22 * s, -0.28 * s, -0.08 * s);
    shin.add(calfFender);

    const calfWheel = buildWheelAssembly(bank, wheelScale * 0.9, side);
    calfWheel.position.set(side * 0.27 * s, -0.3 * s, -0.08 * s);
    shin.add(calfWheel);

    // Rear calf shock absorber: helical coil spring + inner chrome damper rod
    addPart(shin, bank.geoCyl8, bank.matChrome, 0.06 * s, 0.52 * s, 0.06 * s, 0, -0.28 * s, -0.24 * s, -0.14);
    const spring = new THREE.Mesh(bank.geoCoilSpring, bank.matBrushedAlloy);
    spring.scale.setScalar(s);
    spring.position.set(0, -0.28 * s, -0.24 * s);
    spring.rotation.x = -0.14;
    shin.add(spring);

    // Ankle joint
    addPart(shin, bank.geoCyl12, bank.matDarkMachinery, 0.24 * s, 0.3 * s, 0.24 * s, 0, -0.62 * s, 0, 0, 0, Math.PI / 2);

    // Split mechanical foot (dual front toes + matte rubber treads + rear heel stabilizer spur)
    // Foot bottom rests cleanly at local y = -0.72 * s (world y = 1.42 - 0.70 - 0.72 = 0.0!)
    for (const toeSide of [-1, 1] as const) {
      addPart(shin, bank.geoBox, bank.matEndoSteel, 0.2 * s, 0.14 * s, 0.48 * s, toeSide * 0.14 * s, -0.65 * s, 0.22 * s, 0, toeSide * 0.08, 0, true);
      addPart(shin, bank.geoBox, bank.matMattePlastic, 0.21 * s, 0.05 * s, 0.5 * s, toeSide * 0.14 * s, -0.7 * s, 0.22 * s, 0, toeSide * 0.08, 0);
    }
    // Bridge plate & rear heel stabilizer spur
    addPart(shin, bank.geoBox, bank.matDarkMachinery, 0.38 * s, 0.12 * s, 0.24 * s, 0, -0.63 * s, 0.02 * s);
    addPart(shin, bank.geoBox, bank.matEndoSteel, 0.22 * s, 0.12 * s, 0.34 * s, 0, -0.66 * s, -0.22 * s, -0.08);
    addPart(shin, bank.geoBox, bank.matMattePlastic, 0.24 * s, 0.05 * s, 0.26 * s, 0, -0.7 * s, -0.26 * s);

    return { leg, shin };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  root.visible = false;

  return {
    root,
    pelvis,
    torso,
    head,
    chestL,
    chestR,
    doorWingL,
    doorWingR,
    backpack,
    armL: leftArm.arm,
    armR: rightArm.arm,
    forearmL: leftArm.forearm,
    forearmR: rightArm.forearm,
    legL: leftLeg.leg,
    legR: rightLeg.leg,
    shinL: leftLeg.shin,
    shinR: rightLeg.shin,
    nozzleTip: rightArm.tip,
    hasFlamethrower,
    scale: s,
    height: 3.65 * s,
    baseTorsoY,
    basePelvisY,
    baseHeadY,
    armBaseX,
    armBaseY,
    wingBaseYaw,
    wingBaseRoll,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Drive multi-stage mechanical transformation pose from morphT in [0, 1]:
 *   0.0 -> Compact folded car-chassis configuration
 *   0.0..0.42 -> Legs unfold & chassis lifts upward
 *   0.25..0.78 -> Car-door wings sweep open, split hood chest locks, arms swing out from flanks
 *   0.58..1.00 -> Head elevates from hood cavity & torso snaps into combat stance
 */
export function applyTransformerMorph(rig: TransformerRig, morphT: number): void {
  const t = THREE.MathUtils.clamp(morphT, 0, 1);
  const s = rig.scale;

  const legStage = smoothstep(0.0, 0.48, t);
  const wingStage = smoothstep(0.22, 0.78, t);
  const armStage = smoothstep(0.28, 0.84, t);
  const headStage = smoothstep(0.56, 1.0, t);

  // 1. Chassis lift & leg unfolding
  const liftOffset = (1 - legStage) * -0.78 * s;
  rig.pelvis.position.y = rig.basePelvisY + liftOffset;
  rig.torso.position.y = rig.baseTorsoY + liftOffset * 1.12;
  rig.torso.rotation.x = (1 - legStage) * 0.42;

  const kneeFold = (1 - legStage) * 1.15;
  rig.legL.position.y = 1.42 * s + liftOffset;
  rig.legR.position.y = 1.42 * s + liftOffset;
  rig.legL.rotation.x = -kneeFold * 0.58;
  rig.legR.rotation.x = -kneeFold * 0.58;
  rig.shinL.rotation.x = kneeFold;
  rig.shinR.rotation.x = kneeFold;

  // 2. Split car-hood chest halves fold from flat car hood into angled V-chest lock
  const chestFlat = 1 - wingStage;
  rig.chestL.rotation.y = 0.14 * wingStage;
  rig.chestR.rotation.y = -0.14 * wingStage;
  rig.chestL.rotation.x = 0.08 + chestFlat * 0.35;
  rig.chestR.rotation.x = 0.08 + chestFlat * 0.35;

  // 3. Car-door wings sweep outward from folded flush against chassis
  rig.doorWingL.rotation.y = THREE.MathUtils.lerp(1.48, rig.wingBaseYaw, wingStage);
  rig.doorWingR.rotation.y = THREE.MathUtils.lerp(-1.48, -rig.wingBaseYaw, wingStage);
  rig.doorWingL.rotation.z = THREE.MathUtils.lerp(0.05, -rig.wingBaseRoll, wingStage);
  rig.doorWingR.rotation.z = THREE.MathUtils.lerp(-0.05, rig.wingBaseRoll, wingStage);

  // Backpack settles into upper-back lock
  rig.backpack.position.z = (-0.28 - 0.16 * wingStage) * s;
  rig.backpack.rotation.x = (1 - wingStage) * 0.38;

  // 4. Arms swing out from tucked flanks and lock forward
  const armInward = (1 - armStage) * 0.42 * s;
  rig.armL.position.set(-rig.armBaseX + armInward, rig.armBaseY - (1 - armStage) * 0.18 * s, (1 - armStage) * 0.14 * s);
  rig.armR.position.set(rig.armBaseX - armInward, rig.armBaseY - (1 - armStage) * 0.18 * s, (1 - armStage) * 0.14 * s);
  rig.armL.rotation.z = (1 - armStage) * -0.45;
  rig.armR.rotation.z = (1 - armStage) * 0.45;
  rig.armL.rotation.x = (1 - armStage) * 0.95;
  rig.armR.rotation.x = (1 - armStage) * 0.95;
  rig.forearmL.rotation.x = THREE.MathUtils.lerp(-1.35, -0.36, armStage);
  rig.forearmR.rotation.x = THREE.MathUtils.lerp(-1.35, -0.36, armStage);

  // 5. Head rises out of hood cavity & snaps upright
  rig.head.position.y = rig.baseHeadY - (1 - headStage) * 0.56 * s;
  rig.head.scale.setScalar(0.35 + 0.65 * headStage);
  rig.head.rotation.x = (1 - headStage) * 0.45;
}
