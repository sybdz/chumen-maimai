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
  cameraBlock?: boolean; // default true
  physicsStatic?: boolean; // default true for maggot cannon-es collision
}

export interface SignalMeshGroup {
  red: THREE.Mesh[];
  yellow: THREE.Mesh[];
  green: THREE.Mesh[];
}

export interface PedSignalMeshGroup {
  red: THREE.Mesh[];
  green: THREE.Mesh[];
}

export interface IntersectionSignals {
  ix: number;
  iz: number;
  // Road traffic lights for cars traveling East-West vs North-South
  ewTraffic: SignalMeshGroup;
  nsTraffic: SignalMeshGroup;
  // Pedestrian crosswalk signals:
  // crossEW = pedestrians walking N/S across the East-West road (safe during NS_GREEN!)
  // crossNS = pedestrians walking E/W across the North-South road (safe during EW_GREEN!)
  pedCrossEW: PedSignalMeshGroup;
  pedCrossNS: PedSignalMeshGroup;
}

export interface MinimapBlock {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'building' | 'home' | 'shop' | 'mall' | 'park';
}

export interface BuiltCityWorld {
  group: THREE.Group;
  colliders: ColliderBox[];
  sidewalkSlabs: ColliderBox[];
  intersections: IntersectionSignals[];
  minimapBlocks: MinimapBlock[];
  maimaiTargets: THREE.Vector3[];
  shopCounterPos: THREE.Vector3;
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
  ctx.font = `700 ${subtext ? Math.round(h * 0.36) : Math.round(h * 0.44)}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(text, w * 0.5, subtext ? h * 0.42 : h * 0.52);

  if (subtext) {
    ctx.font = `600 ${Math.round(h * 0.19)}px "Noto Sans SC", system-ui, sans-serif`;
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtext, w * 0.5, h * 0.76);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#32363d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 42 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Solid outer edge white lines
  ctx.fillStyle = 'rgba(235,238,242,0.82)';
  ctx.fillRect(10, 0, 7, 512);
  ctx.fillRect(495, 0, 7, 512);

  // Double yellow centerline (4-lane road)
  ctx.fillStyle = '#e5b838';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed white lane separators at 1/4 and 3/4 width
  ctx.fillStyle = 'rgba(235,238,242,0.78)';
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(128, y, 6, 68);
    ctx.fillRect(378, y, 6, 68);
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

  ctx.fillStyle = '#31353c';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 42 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Zebra crosswalk stripes on all 4 edges (maps onto 22m x 22m intersection pad!)
  ctx.fillStyle = 'rgba(238,240,242,0.88)';
  const stripeCount = 10;
  const start = 90;
  const end = 422;
  const step = (end - start) / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const pos = start + i * step + 5;
    // Top & bottom crosswalks (for crossing NS roads)
    ctx.fillRect(pos, 18, step * 0.56, 54);
    ctx.fillRect(pos, 440, step * 0.56, 54);
    // Left & right crosswalks (for crossing EW roads)
    ctx.fillRect(18, pos, 54, step * 0.56);
    ctx.fillRect(440, pos, 54, step * 0.56);
  }

  // Crisp stop lines right outside crosswalks (on approaching right-hand side!)
  // Canvas top = -Z (North), bottom = +Z (South), left = -X (West), right = +X (East)
  ctx.fillStyle = 'rgba(244,246,248,0.92)';
  ctx.fillRect(80, 4, 172, 8);    // Southbound cars approaching from North (-Z) on West (-X) lanes
  ctx.fillRect(260, 500, 172, 8); // Northbound cars approaching from South (+Z) on East (+X) lanes
  ctx.fillRect(4, 260, 8, 172);   // Eastbound cars approaching from West (-X) on South (+Z) lanes
  ctx.fillRect(500, 80, 8, 172);  // Westbound cars approaching from East (+X) on North (-Z) lanes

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
  ctx.fillStyle = '#a2a5aa';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#858990';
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
  // Subtle paving speckle
  for (let i = 0; i < 800; i++) {
    const v = 148 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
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

function createTileTexture(base = '#eaecef', line = '#cfd4dc'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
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

function cloneSignalMeshes(root: THREE.Group, isPed: boolean): {
  clone: THREE.Group;
  red: THREE.Mesh[];
  yellow: THREE.Mesh[];
  green: THREE.Mesh[];
} {
  const clone = root.clone(true);
  const red: THREE.Mesh[] = [];
  const yellow: THREE.Mesh[] = [];
  const green: THREE.Mesh[] = [];
  clone.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (isPed) {
      if (o.name.includes('PedRed')) {
        o.material = (o.material as THREE.Material).clone();
        red.push(o);
      } else if (o.name.includes('PedGreen')) {
        o.material = (o.material as THREE.Material).clone();
        green.push(o);
      }
    } else {
      if (o.name.includes('LampRed')) {
        o.material = (o.material as THREE.Material).clone();
        red.push(o);
      } else if (o.name.includes('LampYellow')) {
        o.material = (o.material as THREE.Material).clone();
        yellow.push(o);
      } else if (o.name.includes('LampGreen')) {
        o.material = (o.material as THREE.Material).clone();
        green.push(o);
      }
    }
  });
  return { clone, red, yellow, green };
}

export class CityWorldBuilder {
  public build(assets: LoadedAssets): BuiltCityWorld {
    const group = new THREE.Group();
    const disposables: { dispose: () => void }[] = [];
    const colliders: ColliderBox[] = [];
    const sidewalkSlabs: ColliderBox[] = [];
    const minimapBlocks: MinimapBlock[] = [];
    const rng = makeRng(2026);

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
    const shopTileTex = track(createTileTexture('#f2f4f6', '#d8dde4'));
    const mallTileTex = track(createTileTexture('#ebe7df', '#d1cabd'));
    const arcadeCarpetTex = track(createArcadeCarpetTexture());

    const mBaseGround = track(new THREE.MeshStandardMaterial({ color: 0x464b52, roughness: 0.95 }));
    const mInter = track(new THREE.MeshStandardMaterial({ map: interTex, roughness: 0.85 }));
    const mCurb = track(new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.82 }));
    const mGrass = track(new THREE.MeshStandardMaterial({ color: 0x4f7d46, roughness: 0.94 }));
    const mBlindStrip = track(new THREE.MeshStandardMaterial({ color: 0xd9b23a, roughness: 0.78 }));

    // --- 1. Base Earth Plane ---
    const baseGeo = track(new THREE.PlaneGeometry(520, 520));
    const baseMesh = new THREE.Mesh(baseGeo, mBaseGround);
    baseMesh.rotation.x = -Math.PI / 2;
    baseMesh.position.set(0, -0.04, -76);
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // --- 2. Road Network (3 East-West Avenues + 3 North-South Avenues) ---
    const roadW = CITY_GRID.ROAD_HALF_W * 2; // 16m
    const ewSpan = 380; // X from -190 to +190
    const nsSpan = 350; // Z from -250 to +100

    for (const rz of CITY_GRID.ROAD_ZS) {
      const tex = track(roadTex.clone());
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.round(ewSpan / 18));
      const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86 }));
      const geo = track(new THREE.PlaneGeometry(roadW, ewSpan));
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.PI / 2; // orient along X axis
      m.position.set(0, 0.0, rz);
      m.receiveShadow = true;
      group.add(m);
    }

    for (const rx of CITY_GRID.ROAD_XS) {
      const tex = track(roadTex.clone());
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.round(nsSpan / 18));
      const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86 }));
      const geo = track(new THREE.PlaneGeometry(roadW, nsSpan));
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(rx, 0.005, -75);
      m.receiveShadow = true;
      group.add(m);
    }

    // --- 3. 9 Signalized Intersections (Zebra Crosswalks + Cantilever Traffic Lights + Ped Signals) ---
    const intersections: IntersectionSignals[] = [];
    const interGeo = track(new THREE.PlaneGeometry(21.6, 21.6));

    for (const ix of CITY_GRID.ROAD_XS) {
      for (const iz of CITY_GRID.ROAD_ZS) {
        const pad = new THREE.Mesh(interGeo, mInter);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(ix, 0.015, iz);
        pad.receiveShadow = true;
        group.add(pad);

        const ewTraffic: SignalMeshGroup = { red: [], yellow: [], green: [] };
        const nsTraffic: SignalMeshGroup = { red: [], yellow: [], green: [] };
        const pedCrossEW: PedSignalMeshGroup = { red: [], green: [] };
        const pedCrossNS: PedSignalMeshGroup = { red: [], green: [] };

        // 4 cantilevered vehicle traffic lights positioned on the far-right sidewalk corner of each approach!
        // Note: prop_traffic_light faces +Z at rotY=0 and arm extends +X (to the left when facing +Z).
        // Let's place poles on the 4 corners (±9.2, ±9.2) rotated cleanly to face oncoming lanes:
        const vehicleCorners: { x: number; z: number; rotY: number; axis: 'ew' | 'ns' }[] = [
          // Facing South (+Z) for Northbound cars (-Z) on East side: pole at (+9.2, -9.2), arm extends -X into road?
          // Wait: at rotY=0, faces +Z, arm extends +X. So pole on WEST side (-9.2) extends arm +X over road!
          // Let's check each approach:
          // 1) Northbound cars (moving -Z, on +X side of road) look North (-Z), so signal faces South (+Z, rotY=0) -> wait: arm goes +X, so pole at (+9.2, -9.2) with rotY=0 would put arm at +14 (off road)!
          // Better: pole at (ix - 9.2, iz - 9.2), rotY = 0 -> faces +Z (visible to Northbound cars!), arm reaches +X from -9.2 to -4.0? Wait: pole at (+9.2, +9.2), rotY = Math.PI -> faces -Z (visible to Southbound cars!), arm extends -X from +9.2 to +4.0!
          // Let's verify local (+X, 0, 0) rotated by rotY:
          // rotY = 0:      front = (0,0,+1) South, arm = (+1,0,0) East -> place at SW or NW corner (ix - 9.0, iz - 9.2) -> arm goes East into road, faces South (+Z) toward Northbound cars!
          // rotY = PI:     front = (0,0,-1) North, arm = (-1,0,0) West -> place at SE corner (ix + 9.0, iz + 9.2) -> arm goes West into road, faces North (-Z) toward Southbound cars!
          // rotY = -PI/2:  front = (-1,0,0) West,  arm = (0,0,+1) South -> place at NE corner (ix + 9.2, iz - 9.0) -> arm goes South into road, faces West (-X) toward Eastbound cars!
          // rotY = +PI/2:  front = (+1,0,0) East,  arm = (0,0,-1) North -> place at SW corner (ix - 9.2, iz + 9.0) -> arm goes North into road, faces East (+X) toward Westbound cars!
          { x: ix - 9.0, z: iz - 9.2, rotY: 0, axis: 'ns' },
          { x: ix + 9.0, z: iz + 9.2, rotY: Math.PI, axis: 'ns' },
          { x: ix + 9.2, z: iz - 9.0, rotY: -Math.PI / 2, axis: 'ew' },
          { x: ix - 9.2, z: iz + 9.0, rotY: Math.PI / 2, axis: 'ew' },
        ];

        for (const vc of vehicleCorners) {
          const sig = cloneSignalMeshes(assets.trafficLight, false);
          sig.clone.position.set(vc.x, CITY_GRID.SIDEWALK_Y, vc.z);
          sig.clone.rotation.y = vc.rotY;
          group.add(sig.clone);
          const target = vc.axis === 'ew' ? ewTraffic : nsTraffic;
          target.red.push(...sig.red);
          target.yellow.push(...sig.yellow);
          target.green.push(...sig.green);
        }

        // 4 Pedestrian crosswalk signals at corners so player clearly sees walk/don't-walk!
        const pedPlacements: { x: number; z: number; rotY: number; kind: 'crossEW' | 'crossNS' }[] = [
          // Crossing East-West road (walking N/S): look across road at opposite corner
          { x: ix + 8.9, z: iz - 9.8, rotY: 0, kind: 'crossEW' },
          { x: ix - 8.9, z: iz + 9.8, rotY: Math.PI, kind: 'crossEW' },
          // Crossing North-South road (walking E/W): look across road
          { x: ix + 9.8, z: iz + 8.9, rotY: -Math.PI / 2, kind: 'crossNS' },
          { x: ix - 9.8, z: iz - 8.9, rotY: Math.PI / 2, kind: 'crossNS' },
        ];
        for (const pp of pedPlacements) {
          const ps = cloneSignalMeshes(assets.pedSignal, true);
          ps.clone.position.set(pp.x, CITY_GRID.SIDEWALK_Y, pp.z);
          ps.clone.rotation.y = pp.rotY;
          group.add(ps.clone);
          const target = pp.kind === 'crossEW' ? pedCrossEW : pedCrossNS;
          target.red.push(...ps.red);
          target.green.push(...ps.green);
        }

        intersections.push({ ix, iz, ewTraffic, nsTraffic, pedCrossEW, pedCrossNS });
      }
    }

    // --- 4. Raised City Block Platforms & Sidewalks ---
    // Define every block rectangle between avenues (each avenue is 16m wide: road ±8m, sidewalk starts at ±8m!)
    const addSidewalkBlock = (minX: number, maxX: number, minZ: number, maxZ: number, isPark = false) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      const tex = track(swTex.clone());
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(d / 4)));
      const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 }));

      const geo = track(new THREE.BoxGeometry(w, CITY_GRID.SIDEWALK_Y, d));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, CITY_GRID.SIDEWALK_Y * 0.5, cz);
      mesh.receiveShadow = true;
      group.add(mesh);

      // Subtle yellow blind-guide tactile edge strips along perimeter sidewalks
      const stripInset = 1.1;
      if (w > 10 && d > 10) {
        const sTop = new THREE.Mesh(track(new THREE.PlaneGeometry(w - 3, 0.36)), mBlindStrip);
        sTop.rotation.x = -Math.PI / 2;
        sTop.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.006, minZ + stripInset);
        group.add(sTop);

        const sBot = new THREE.Mesh(track(new THREE.PlaneGeometry(w - 3, 0.36)), mBlindStrip);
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

      if (isPark) {
        // Lush inner grass lawn leaving 3.8m outer sidewalks + cross & diagonal walkways!
        const lawnW = w - 8.4;
        const lawnD = d - 8.4;
        const lawnGeo = track(new THREE.PlaneGeometry(lawnW, lawnD));
        const lawn = new THREE.Mesh(lawnGeo, mGrass);
        lawn.rotation.x = -Math.PI / 2;
        lawn.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.012, cz);
        lawn.receiveShadow = true;
        group.add(lawn);

        // Stone paved walking paths cutting through the park (N-S, E-W, and NE diagonal!)
        const pathMat = track(new THREE.MeshStandardMaterial({ color: 0xc2beb5, roughness: 0.85 }));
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

        const pDiag = new THREE.Mesh(track(new THREE.PlaneGeometry(4.0, lawnW * 1.32)), pathMat);
        pDiag.rotation.x = -Math.PI / 2;
        pDiag.rotation.z = -Math.PI / 4;
        pDiag.position.set(cx, CITY_GRID.SIDEWALK_Y + 0.019, cz);
        pDiag.receiveShadow = true;
        group.add(pDiag);

        minimapBlocks.push({ minX: minX + 4, maxX: maxX - 4, minZ: minZ + 4, maxZ: maxZ - 4, kind: 'park' });
      }
    };

    // Interior & perimeter city blocks around the 3x3 avenues (road half-width = 8m)
    const xRanges: [number, number][] = [
      [-150, -84],
      [-68, -8],
      [8, 68],
      [84, 150],
    ];
    const zRanges: [number, number][] = [
      [8, 54],       // South rim (Home & Shop sit in [-68,-8] x [8,54])
      [-68, -8],     // Mid-south (SW residential, SE Central City Park!)
      [-144, -84],   // Mid-north (NW Commercial, NE Midtown Promenade)
      [-216, -160],  // North rim (Grand Shopping Mall sits in [8,68] x [-216,-160]!)
    ];

    for (let xi = 0; xi < xRanges.length; xi++) {
      for (let zi = 0; zi < zRanges.length; zi++) {
        const [x0, x1] = xRanges[xi];
        const [z0, z1] = zRanges[zi];
        const isPark = xi === 2 && zi === 1; // Block SE: Central City Park!
        addSidewalkBlock(x0, x1, z0, z1, isPark);
      }
    }

    // --- 5. PROTAGONIST'S WALKABLE 2-STORY HOME (Bedroom Upstairs -> Stairs -> 1F Foyer -> Street!) ---
    this.buildWalkableHome(group, assets, addBoxMesh, track, woodTex, minimapBlocks);

    // --- 6. WALK-IN CORNER CONVENIENCE STORE (好邻便利店) ---
    this.buildConvenienceStore(group, assets, addBoxMesh, track, shopTileTex, minimapBlocks);

    // --- 7. GRAND SHOPPING MALL & ARCADE HALL (新天地广场 · 电玩城 · 舞萌 DX!) ---
    this.buildShoppingMallAndArcade(group, assets, addBoxMesh, track, mallTileTex, arcadeCarpetTex, minimapBlocks);

    // --- 8. POPULATE CITY BLOCKS, PARK, STREETLAMPS, TREES, BUS STOPS & SCOOTERS ---
    const placeBuilding = (
      tpl: THREE.Group,
      x: number,
      z: number,
      rotY: number,
      halfW: number,
      halfD: number,
      height: number,
      scaleY = 1.0
    ) => {
      const b = tpl.clone(true);
      b.position.set(x, CITY_GRID.SIDEWALK_Y, z);
      b.rotation.y = rotY;
      b.scale.set(1, scaleY, 1);
      group.add(b);
      const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
      const hx = isRotated ? halfD : halfW;
      const hz = isRotated ? halfW : halfD;
      colliders.push({
        minX: x - hx,
        maxX: x + hx,
        minY: CITY_GRID.SIDEWALK_Y,
        maxY: CITY_GRID.SIDEWALK_Y + height * scaleY,
        minZ: z - hz,
        maxZ: z + hz,
        cameraBlock: true,
        physicsStatic: true,
      });
      minimapBlocks.push({
        minX: x - hx,
        maxX: x + hx,
        minZ: z - hz,
        maxZ: z + hz,
        kind: 'building',
      });
    };

    // Helper for small decorative street props with small physical collider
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

    // Block SW-South (around Home & Shop): West neighbor apartment + back residential blocks
    placeBuilding(assets.buildings.resA, -60, 22, Math.PI, 7.6, 5.4, 19.5, 0.92);
    placeBuilding(assets.buildings.resA, -56, 40, Math.PI, 7.6, 5.4, 19.5, 1.0);
    placeBuilding(assets.buildings.resB, -28, 41, Math.PI, 8.2, 6.2, 28.0, 0.85);

    // Block SE-South (X: 8..68, Z: 8..54)
    placeBuilding(assets.buildings.comA, 24, 20, Math.PI, 9.2, 6.2, 21.0, 0.95);
    placeBuilding(assets.buildings.resA, 50, 20, Math.PI, 7.6, 5.4, 19.5, 1.05);
    placeBuilding(assets.buildings.resB, 25, 40, Math.PI, 8.2, 6.2, 28.0, 1.0);
    placeBuilding(assets.buildings.resA, 52, 40, 0, 7.6, 5.4, 19.5, 0.95);

    // Block Mid-West (X: -68..-8, Z: -68..-8) — Residential & street shops with cut-through alleyway!
    placeBuilding(assets.buildings.resA, -53, -22, 0, 7.6, 5.4, 19.5, 1.0);
    placeBuilding(assets.buildings.comA, -24, -22, 0, 9.2, 6.2, 21.0, 0.92);
    placeBuilding(assets.buildings.resB, -53, -52, Math.PI, 8.2, 6.2, 28.0, 0.92);
    placeBuilding(assets.buildings.comA, -24, -52, Math.PI, 9.2, 6.2, 21.0, 1.04);
    // Cozy alley props between north/south buildings
    placeProp(assets.bench, -38, -36, 0, 0.7, 0.9);
    placeProp(assets.tree, -44, -37, 0.4, 0.7, 3.5);
    placeProp(assets.tree, -32, -37, 1.8, 0.7, 3.5);
    placeProp(assets.scooter, -14, -33, -Math.PI / 2, 0.45, 1.0);

    // Block Mid-East: CENTRAL CITY PARK (X: 8..68, Z: -68..-8)
    placeProp(assets.parkPavilion, 38, -38, 0, 2.2, 4.5);
    const parkTrees: [number, number][] = [
      [18, -18], [26, -16], [52, -17], [59, -22],
      [17, -56], [25, -59], [53, -58], [60, -52],
      [22, -31], [54, -44], [30, -49], [48, -26],
    ];
    for (const [tx, tz] of parkTrees) {
      placeProp(assets.tree, tx, tz, rng() * 6.28, 0.65, 3.8, 0.95 + rng() * 0.28);
    }
    const parkBenches: [number, number, number][] = [
      [33, -28, 0], [43, -28, 0], [33, -48, Math.PI], [43, -48, Math.PI],
      [28, -38, Math.PI / 2], [48, -38, -Math.PI / 2],
    ];
    for (const [bx, bz, brot] of parkBenches) {
      placeProp(assets.bench, bx, bz, brot, 0.65, 0.9);
    }

    // Block North-West (X: -68..-8, Z: -144..-84) — Commercial & Glass Office District
    placeBuilding(assets.buildings.comB, -52, -100, 0, 8.4, 7.2, 36.0, 0.95);
    placeBuilding(assets.buildings.comA, -24, -99, 0, 9.2, 6.2, 21.0, 1.05);
    placeBuilding(assets.buildings.comB, -52, -128, Math.PI, 8.4, 7.2, 36.0, 1.12);
    placeBuilding(assets.buildings.resB, -24, -128, Math.PI, 8.2, 6.2, 28.0, 1.0);

    // Block North-East (X: 8..68, Z: -144..-84) — Midtown Commercial Promenade leading straight to Mall!
    placeBuilding(assets.buildings.comB, 20, -100, Math.PI / 2, 8.4, 7.2, 36.0, 0.90);
    placeBuilding(assets.buildings.comA, 56, -100, -Math.PI / 2, 9.2, 6.2, 21.0, 1.0);
    placeBuilding(assets.buildings.comA, 20, -129, Math.PI / 2, 9.2, 6.2, 21.0, 0.95);
    placeBuilding(assets.buildings.comB, 56, -129, -Math.PI / 2, 8.4, 7.2, 36.0, 1.05);
    // Open central pedestrian promenade along X = 38 with planters, benches & trees
    for (const pz of [-96, -110, -124, -136]) {
      placeProp(assets.tree, 33, pz, rng() * 6.28, 0.65, 3.6);
      placeProp(assets.tree, 43, pz, rng() * 6.28, 0.65, 3.6);
    }
    placeProp(assets.bench, 34, -103, Math.PI / 2, 0.6, 0.9);
    placeProp(assets.bench, 42, -117, -Math.PI / 2, 0.6, 0.9);

    // Perimeter Skyline Framing Blocks (West of X=-84, East of X=+84, North of Z=-160 outside Mall)
    const rimTemplates = [assets.buildings.resA, assets.buildings.resB, assets.buildings.comA, assets.buildings.comB];
    // West skyline
    for (const rz of [22, -22, -52, -100, -128, -176]) {
      const tpl = rimTemplates[Math.abs(Math.round(rz)) % rimTemplates.length];
      placeBuilding(tpl, -98, rz, Math.PI / 2, 8.5, 7.0, 26.0, 0.85 + rng() * 0.45);
      placeBuilding(rimTemplates[(Math.abs(Math.round(rz)) + 2) % 4], -124, rz, Math.PI / 2, 8.5, 7.0, 30.0, 0.95 + rng() * 0.5);
    }
    // East skyline
    for (const rz of [22, -22, -52, -100, -128, -176]) {
      const tpl = rimTemplates[(Math.abs(Math.round(rz)) + 1) % rimTemplates.length];
      placeBuilding(tpl, 98, rz, -Math.PI / 2, 8.5, 7.0, 26.0, 0.85 + rng() * 0.45);
      placeBuilding(rimTemplates[(Math.abs(Math.round(rz)) + 3) % 4], 124, rz, -Math.PI / 2, 8.5, 7.0, 30.0, 0.95 + rng() * 0.5);
    }
    // North-West skyline (west of Mall across Jianshe Rd)
    placeBuilding(assets.buildings.comB, -52, -176, 0, 8.4, 7.2, 36.0, 1.05);
    placeBuilding(assets.buildings.comA, -24, -176, 0, 9.2, 6.2, 21.0, 1.1);
    placeBuilding(assets.buildings.resB, -40, -200, 0, 8.2, 6.2, 28.0, 1.15);

    // Streetlamps, Trees, Bus Stops, Scooters & Trash Bins lining the avenues!
    for (const rz of CITY_GRID.ROAD_ZS) {
      for (const sx of [-58, -38, -22, 22, 38, 58, -104, 104]) {
        // North sidewalk edge of road
        placeProp(assets.streetlamp, sx, rz - 8.8, Math.PI / 2, 0.25, 6.0);
        // South sidewalk edge of road
        placeProp(assets.streetlamp, sx, rz + 8.8, -Math.PI / 2, 0.25, 6.0);
      }
      // Street trees along avenue sidewalks (carefully skipping Home/Shop/Mall entrances!)
      for (const tx of [-56, 20, 56]) {
        if (!(rz === 0 && tx < 0)) {
          placeProp(assets.tree, tx, rz + 10.2, rng() * 6.28, 0.65, 3.8, 0.92);
        }
        if (!(rz === -152 && tx > 15 && tx < 65)) {
          placeProp(assets.tree, tx, rz - 10.2, rng() * 6.28, 0.65, 3.8, 0.92);
        }
      }
    }

    for (const rx of CITY_GRID.ROAD_XS) {
      for (const sz of [-24, -48, -102, -126]) {
        placeProp(assets.streetlamp, rx - 8.8, sz, 0, 0.25, 6.0);
        placeProp(assets.streetlamp, rx + 8.8, sz, Math.PI, 0.25, 6.0);
      }
    }

    // Authentic City Bus Stops!
    placeProp(assets.busStop, -32, -10.5, 0, 1.6, 2.7);
    placeProp(assets.busStop, 34, -86.5, 0, 1.6, 2.7);
    placeProp(assets.busStop, -34, -65.5, Math.PI, 1.6, 2.7);
    placeProp(assets.busStop, 10.5, -42, Math.PI / 2, 1.6, 2.7);
    placeProp(assets.busStop, -10.5, -112, -Math.PI / 2, 1.6, 2.7);

    // Street life details: parked electric scooters & dual trash bins
    placeProp(assets.scooter, -35.2, 11.4, Math.PI * 0.82, 0.45, 1.0); // parked outside home/shop!
    placeProp(assets.scooter, -14.8, 11.2, Math.PI * 0.95, 0.45, 1.0);
    placeProp(assets.scooter, 12.2, -13.5, 0.2, 0.45, 1.0);
    placeProp(assets.scooter, 26.5, -163.2, -0.3, 0.45, 1.0);
    placeProp(assets.scooter, 28.0, -163.2, -0.1, 0.45, 1.0);

    placeProp(assets.trashBin, -13.2, 11.5, Math.PI, 0.45, 1.1);
    placeProp(assets.trashBin, 11.5, -11.5, 0, 0.45, 1.1);
    placeProp(assets.trashBin, 35.5, -163.8, 0, 0.45, 1.1);
    placeProp(assets.trashBin, 49.0, -163.8, 0, 0.45, 1.1);

    // --- 9. Spatial Query Functions ---
    const H = CITY_GRID.HOME;
    const S = CITY_GRID.SHOP;
    const M = CITY_GRID.MALL;

    const getGroundHeight = (x: number, z: number, refY: number): number => {
      // Inside protagonist's 2-story home?
      if (x >= H.minX && x <= H.maxX && z >= H.minZ && z <= H.maxZ) {
        // On staircase ramp zone?
        if (x >= H.stairMinX - 0.1 && x <= H.stairMaxX + 0.1 && z >= H.stairBottomZ && z <= H.stairTopZ) {
          const t = (z - H.stairBottomZ) / (H.stairTopZ - H.stairBottomZ);
          return H.floor1Y + Math.max(0, Math.min(1, t)) * (H.floor2Y - H.floor1Y);
        }
        // On 2F bedroom or upper landing?
        if (refY >= 2.2) {
          // Over stairwell void (front side of stairs Z in 17.8..25.0)? handled above; else 2F floor!
          if (!(x >= H.stairMinX && x <= H.stairMaxX && z >= H.stairBottomZ && z <= H.stairTopZ)) {
            return H.floor2Y;
          }
        }
        return H.floor1Y;
      }

      // Check if on any road asphalt strip (y = 0)
      for (const rx of CITY_GRID.ROAD_XS) {
        if (Math.abs(x - rx) < CITY_GRID.ROAD_HALF_W) return 0;
      }
      for (const rz of CITY_GRID.ROAD_ZS) {
        if (Math.abs(z - rz) < CITY_GRID.ROAD_HALF_W) return 0;
      }
      return CITY_GRID.SIDEWALK_Y;
    };

    const isMaggotSpawnBlocked = (x: number, z: number, refY = 0.2): boolean => {
      // Allow maggots to spawn ANYWHERE the protagonist walks (bedroom, stairs, shop, streets, mall, arcade!)
      // Only block points buried inside solid walls or tall furniture at the current floor elevation!
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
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
      (x >= S.minX && x <= S.maxX && z >= S.minZ && z <= S.maxZ) ||
      (x >= M.minX && x <= M.maxX && z >= M.minZ && z <= M.maxZ);

    // Fast slab raycast against all camera-blocking boxes so indoor camera never clips walls!
    const raycastCamera = (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number => {
      let best = maxDist;
      const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
      const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
      const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (b.cameraBlock === false) continue;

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
    const shopCounterPos = new THREE.Vector3(
      S.counterInteractPos.x,
      S.counterInteractPos.y,
      S.counterInteractPos.z
    );

    return {
      group,
      colliders,
      sidewalkSlabs,
      intersections,
      minimapBlocks,
      maimaiTargets,
      shopCounterPos,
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

    // 1F floor & 2F floor slabs (with stairwell opening at X:-39.6..-36.2, Z:17.8..25.0!)
    addBox(cx, H.floor1Y - 0.04, cz, w, 0.12, d, mWoodFloor, false, false, false);
    // 2F Main Bedroom Slab (X: -52..-39.6)
    addBox(-45.8, H.floor2Y - 0.08, cz, 12.4, 0.16, d, mWoodFloor, true, true, true);
    // 2F Upper Stair Landing behind stairs (X: -39.6..-36, Z: 25.0..28.0)
    addBox(-37.8, H.floor2Y - 0.08, 26.5, 3.6, 0.16, 3.0, mWoodFloor, true, true, true);
    // 2F Front Balcony Strip in front of stairs (X: -39.6..-36, Z: 14.0..17.6)
    addBox(-37.8, H.floor2Y - 0.08, 15.8, 3.6, 0.16, 3.6, mWoodFloor, true, true, true);
    // Safety handrail on 2F front balcony edge so player won't fall off!
    addBox(-37.8, H.floor2Y + 0.55, 17.65, 3.4, 1.05, 0.14, mTrim, true, false, true);

    // Roof slab + parapet trim
    addBox(cx, H.roofY + 0.18, cz, w + 0.8, 0.36, d + 0.8, mRoof, true, true, false);
    addBox(cx, H.roofY + 0.50, H.minZ - 0.2, w + 0.6, 0.40, 0.3, mExt, false, false, false);

    // Outer perimeter walls (1F + 2F = height 7.3m from y=0.16 to y=7.46)
    const fullH = H.roofY - H.floor1Y;
    const midY = H.floor1Y + fullH * 0.5;
    // Back South wall (Z = 28)
    addBox(cx, midY, H.maxZ, w, fullH, wallT, mExt, true, true, true);
    // West wall (X = -52)
    addBox(H.minX, midY, cz, wallT, fullH, d, mExt, true, true, true);
    // East wall (X = -36)
    addBox(H.maxX, midY, cz, wallT, fullH, d, mExt, true, true, true);

    // Front North wall (Z = 14) with OPEN front doorway (X: -45.6..-42.4, Y: 0.16..2.85) & wide 2F bedroom window!
    // Left section X: -52 .. -45.6 (width 6.4)
    addBox(-48.8, midY, H.minZ, 6.4, fullH, wallT, mExt, true, true, true);
    // Right section X: -42.4 .. -36.0 (width 6.4)
    addBox(-39.2, midY, H.minZ, 6.4, fullH, wallT, mExt, true, true, true);
    // Lintel over front door (X: -45.6..-42.4, Y: 2.85..4.95) + big bright 2F window above (Y: 4.95..6.85) + top header
    addBox(-44.0, 3.90, H.minZ, 3.2, 2.1, wallT, mExt, true, true, true);
    addBox(-44.0, 7.15, H.minZ, 3.2, 0.62, wallT, mExt, true, true, true);
    // Translucent glass pane in 2F window (blocks walking out window, lets daylight pour in!)
    addBox(-44.0, 5.90, H.minZ, 3.2, 1.9, 0.08, mGlass, true, false, false);
    // Doorframe & cute striped porch awning
    addBox(-44.0, 2.95, H.minZ - 0.65, 4.0, 0.18, 1.3, mAwn, false, false, false);
    addBox(-45.65, 1.50, H.minZ - 0.1, 0.16, 2.7, 0.42, mTrim, false, false, false);
    addBox(-42.35, 1.50, H.minZ - 0.1, 0.16, 2.7, 0.42, mTrim, false, false, false);

    // 2F Interior dividing wall separating Bedroom (X < -39.6) from Stairwell (X > -39.6)
    // Solid from Z=14 to Z=24.8, leaving wide OPEN bedroom doorway from Z=24.8 to Z=27.7!
    addBox(-39.65, H.floor2Y + 1.75, 19.4, 0.24, 3.5, 10.8, mInWall, true, true, true);
    // Doorframe trim at bedroom exit
    addBox(-39.65, H.floor2Y + 2.95, 26.3, 0.28, 1.1, 3.0, mInWall, false, true, false);
    // 1F Under-stair enclosure wall (prevents walking sideways into the stairs from 1F living area; enter stairs cleanly from bottom at Z <= 18.0!)
    addBox(-39.65, H.floor1Y + 1.90, 23.1, 0.24, 3.8, 9.8, mInWall, true, true, true);

    // 16 Real Wooden Stair Steps descending from Z=25.0 (Y=3.96) to Z=18.0 (Y=0.16)
    const steps = 16;
    const stepD = (H.stairTopZ - H.stairBottomZ) / steps;
    const stepH = (H.floor2Y - H.floor1Y) / steps;
    for (let i = 0; i < steps; i++) {
      const sy = H.floor1Y + (i + 0.5) * stepH;
      const sz = H.stairBottomZ + (i + 0.5) * stepD;
      addBox(-37.9, sy, sz, 3.2, stepH, stepD + 0.06, mTrim, false, false, false);
    }
    // Handrail running cleanly along the left edge of the staircase
    const railLen = Math.hypot(H.stairTopZ - H.stairBottomZ, H.floor2Y - H.floor1Y);
    const railGeo = track(new THREE.BoxGeometry(0.10, 0.10, railLen));
    const rail = new THREE.Mesh(railGeo, mTrim);
    rail.position.set(-39.42, (H.floor1Y + H.floor2Y) * 0.5 + 0.92, (H.stairBottomZ + H.stairTopZ) * 0.5);
    rail.rotation.x = Math.atan2(H.floor2Y - H.floor1Y, H.stairTopZ - H.stairBottomZ);
    group.add(rail);

    // --- Bedroom 2F Furniture (Detailed Blender GLBs!) ---
    // Bed placed flush against South wall (Z=28), headboard at Z~27.6, footboard toward center of room!
    const bed = assets.bed.clone(true);
    bed.position.set(H.bedPos.x, H.floor2Y, 26.45);
    bed.rotation.y = Math.PI; // headboard toward south wall Z=28
    group.add(bed);
    addBox(H.bedPos.x, H.floor2Y + 0.45, 26.45, 1.9, 0.9, 2.3, mTrim, true, false, true).visible = false;

    const ns = assets.nightstand.clone(true);
    ns.position.set(-51.1, H.floor2Y, 27.1);
    ns.rotation.y = Math.PI / 2;
    group.add(ns);

    const desk = assets.desk.clone(true);
    desk.position.set(-49.2, H.floor2Y, 15.0);
    desk.rotation.y = 0; // monitor back toward north wall Z=14, chair facing +Z into bedroom!
    group.add(desk);
    addBox(-49.2, H.floor2Y + 0.5, 15.0, 1.6, 1.0, 1.2, mTrim, true, false, false).visible = false;

    const ward = assets.wardrobe.clone(true);
    ward.position.set(-41.2, H.floor2Y, 15.1);
    ward.rotation.y = 0; // faces +Z into bedroom
    group.add(ward);
    addBox(-41.2, H.floor2Y + 1.1, 15.1, 1.7, 2.2, 0.75, mTrim, true, false, false).visible = false;

    // Cozy bedroom rug
    const rug = new THREE.Mesh(track(new THREE.PlaneGeometry(4.2, 3.2)), mRug);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-45.5, H.floor2Y + 0.015, 21.8);
    rug.receiveShadow = true;
    group.add(rug);

    // Warm indoor lights (2F bedroom + 1F entryway)
    const bedroomLight = new THREE.PointLight(0xffe6bd, 16, 16, 1.6);
    bedroomLight.position.set(-45.5, H.floor2Y + 2.9, 21.5);
    group.add(bedroomLight);

    const foyerLight = new THREE.PointLight(0xfff1d6, 14, 15, 1.6);
    foyerLight.position.set(-42.5, H.floor1Y + 3.1, 18.0);
    group.add(foyerLight);

    // Subtle home plaque sign outside front door
    const homeSignTex = track(createSignTexture('安宁路 18 号', '自家小楼', '#2d3a4b', '#f8fafc', undefined, 256, 96));
    const homeSign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.5, 0.55)),
      track(new THREE.MeshBasicMaterial({ map: homeSignTex }))
    );
    homeSign.position.set(-47.0, 2.35, H.minZ - 0.18);
    homeSign.rotation.y = Math.PI; // faces -Z toward Anning Rd!
    group.add(homeSign);

    minimapBlocks.push({ minX: H.minX, maxX: H.maxX, minZ: H.minZ, maxZ: H.maxZ, kind: 'home' });
  }

  private buildConvenienceStore(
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
    shopTileTex: THREE.CanvasTexture,
    minimapBlocks: MinimapBlock[]
  ): void {
    const S = CITY_GRID.SHOP;
    const cx = (S.minX + S.maxX) * 0.5; // -20.5
    const cz = (S.minZ + S.maxZ) * 0.5; // 19.0
    const w = S.maxX - S.minX; // 13
    const d = S.maxZ - S.minZ; // 12
    const h = S.roofY - S.floorY; // 4.0
    const midY = S.floorY + h * 0.5;
    const wallT = 0.28;

    const mWall = track(new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.78 }));
    const mRoof = track(new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.80 }));
    const mGlass = track(
      new THREE.MeshStandardMaterial({
        color: 0xd8f1ff,
        roughness: 0.08,
        transparent: true,
        opacity: 0.24,
      })
    );
    const mFrame = track(new THREE.MeshStandardMaterial({ color: 0x26825b, roughness: 0.42 }));

    const tile = track(shopTileTex.clone());
    tile.needsUpdate = true;
    tile.repeat.set(5, 5);
    const mTile = track(new THREE.MeshStandardMaterial({ map: tile, roughness: 0.48 }));

    // Floor & ceiling/roof
    addBox(cx, S.floorY - 0.04, cz, w, 0.10, d, mTile, false, false, false);
    addBox(cx, S.roofY + 0.2, cz, w + 0.5, 0.40, d + 0.5, mRoof, true, true, false);

    // Back, West, East solid walls
    addBox(cx, midY, S.maxZ, w, h, wallT, mWall, true, true, true);
    addBox(S.minX, midY, cz, wallT, h, d, mWall, true, true, true);
    addBox(S.maxX, midY, cz, wallT, h, d, mWall, true, true, true);

    // Front Glass Storefront (Z = 13) with wide OPEN doorway X: -22.6 .. -18.4 (4.2m wide!)
    // Left window pane X: -27 .. -22.6 (width 4.4)
    addBox(-24.8, S.floorY + 0.45, S.minZ, 4.4, 0.9, wallT, mWall, true, true, true);
    addBox(-24.8, S.floorY + 2.0, S.minZ, 4.4, 2.2, 0.08, mGlass, true, false, true);
    // Right window pane X: -18.4 .. -14 (width 4.4)
    addBox(-16.2, S.floorY + 0.45, S.minZ, 4.4, 0.9, wallT, mWall, true, true, true);
    addBox(-16.2, S.floorY + 2.0, S.minZ, 4.4, 2.2, 0.08, mGlass, true, false, true);
    // Upper fascia signboard spanning whole storefront!
    addBox(cx, S.roofY - 0.35, S.minZ - 0.18, w + 0.4, 1.05, 0.32, mFrame, false, true, false);

    const signTex = track(createSignTexture('好邻便利店 24H', '零食 · 饮料 · 日用劳保', '#ffffff', '#166534', '#f97316', 512, 140));
    const signMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(w + 0.1, 0.96)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    signMesh.position.set(cx, S.roofY - 0.35, S.minZ - 0.36);
    signMesh.rotation.y = Math.PI; // faces North (-Z) toward Anning Rd!
    group.add(signMesh);

    // Interior Stocked Snack Shelves (Left & Right aisles)
    const shelfCoords: [number, number, number][] = [
      [-25.4, 17.0, Math.PI / 2],
      [-25.4, 20.5, Math.PI / 2],
      [-15.6, 17.0, -Math.PI / 2],
      [-15.6, 20.5, -Math.PI / 2],
    ];
    for (const [sx, sz, srot] of shelfCoords) {
      const sh = assets.shelf.clone(true);
      sh.position.set(sx, S.floorY, sz);
      sh.rotation.y = srot;
      group.add(sh);
      addBox(sx, S.floorY + 0.95, sz, 0.8, 1.9, 2.4, mWall, true, false, true).visible = false;
    }

    // Glowing Cold Drink Fridges along Back Wall
    for (const fx of [-23.6, -17.4]) {
      const fr = assets.fridge.clone(true);
      fr.position.set(fx, S.floorY, 24.1);
      fr.rotation.y = Math.PI; // faces -Z toward customers
      group.add(fr);
    }

    // Checkout Counter + Sausage Roller + Gas Mask Display + Shopkeeper Clerk!
    const counter = assets.counter.clone(true);
    counter.position.set(-20.5, S.floorY, 20.4);
    counter.rotation.y = Math.PI; // faces -Z toward entrance
    group.add(counter);
    addBox(-20.5, S.floorY + 0.55, 20.4, 3.5, 1.1, 0.95, mWall, true, false, true).visible = false;

    const clerk = assets.clerk.clone(true);
    clerk.position.set(-20.5, S.floorY, 21.5);
    clerk.rotation.y = Math.PI;
    group.add(clerk);

    // Subtle floor stand mat in front of checkout counter
    const matGeo = track(new THREE.RingGeometry(0.65, 0.85, 24));
    const matMat = track(
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    const standRing = new THREE.Mesh(matGeo, matMat);
    standRing.rotation.x = -Math.PI / 2;
    standRing.position.set(S.counterInteractPos.x, S.floorY + 0.02, S.counterInteractPos.z);
    group.add(standRing);

    // Bright clean convenience store lighting
    const shopLight = new THREE.PointLight(0xf6fbff, 22, 18, 1.4);
    shopLight.position.set(cx, S.roofY - 0.5, cz - 1.0);
    group.add(shopLight);

    minimapBlocks.push({ minX: S.minX, maxX: S.maxX, minZ: S.minZ, maxZ: S.maxZ, kind: 'shop' });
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
    const cx = (M.minX + M.maxX) * 0.5; // 42
    const cz = (M.minZ + M.maxZ) * 0.5; // -184
    const w = M.maxX - M.minX; // 48
    const d = M.maxZ - M.minZ; // 36
    const h = M.roofY - M.floorY; // 10.84
    const midY = M.floorY + h * 0.5;
    const wallT = 0.45;

    const mStone = track(new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.65 }));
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
        emissiveIntensity: 1.6,
        roughness: 0.2,
      })
    );
    const mNeonPink = track(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xf472b6,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );

    const mTile = track(mallTileTex.clone());
    mTile.needsUpdate = true;
    mTile.repeat.set(14, 6);
    const matMallFloor = track(new THREE.MeshStandardMaterial({ map: mTile, roughness: 0.36 }));

    const aTile = track(arcadeCarpetTex.clone());
    aTile.needsUpdate = true;
    aTile.repeat.set(11, 7);
    const matArcadeFloor = track(new THREE.MeshStandardMaterial({ map: aTile, roughness: 0.78 }));

    // Floors: Bright Marble Atrium (Z: -180..-166) + Dark Vibrant Arcade Hall (Z: -202..-180)
    addBox(cx, M.floorY - 0.04, -173, w, 0.12, 14, matMallFloor, false, false, false);
    addBox(cx, M.floorY - 0.04, -191, w, 0.12, 22, matArcadeFloor, false, false, false);

    // High Mall Roof & Skylight Crown
    addBox(cx, M.roofY + 0.3, cz, w + 1.0, 0.6, d + 1.0, mAccent, true, true, false);
    addBox(cx, M.roofY + 1.6, M.maxZ + 0.1, w - 4, 2.2, 0.6, mStone, false, false, false);

    // Perimeter Walls: North back wall (Z=-202), West wall (X=18), East wall (X=66)
    addBox(cx, midY, M.minZ, w, h, wallT, mArcadeWall, true, true, true);
    addBox(M.minX, midY, cz, wallT, h, d, mStone, true, true, true);
    addBox(M.maxX, midY, cz, wallT, h, d, mStone, true, true, true);

    // Front South Mall Facade (Z = -166) facing +Z toward Chaoyang North Rd!
    // Wide open entrance X: 37..47 (10m wide!)
    // Left facade wing X: 18..37 (width 19)
    addBox(27.5, midY, M.maxZ, 19, h, wallT, mStone, true, true, true);
    addBox(27.5, M.floorY + 3.6, M.maxZ + 0.25, 14, 5.4, 0.12, mGlass, false, false, false);
    // Right facade wing X: 47..66 (width 19)
    addBox(56.5, midY, M.maxZ, 19, h, wallT, mStone, true, true, true);
    addBox(56.5, M.floorY + 3.6, M.maxZ + 0.25, 14, 5.4, 0.12, mGlass, false, false, false);
    // Grand Entrance Canopy & Upper Glass Atrium Overhang (Y: 4.8..11.0 above entrance)
    addBox(cx, 7.9, M.maxZ, 10, 6.2, wallT, mGlass, true, true, false);
    addBox(cx, 4.75, M.maxZ + 1.4, 14, 0.45, 3.2, mAccent, false, true, false);

    // Illuminated Rooftop Mall Signboard ("新天地广场")
    const mallSignTex = track(createSignTexture('新天地广场', 'XINTIANDI MALL · 电玩城在 1F 北区', '#1e293b', '#ffffff', '#38bdf8', 768, 180));
    const mallSign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(18, 3.6)),
      track(new THREE.MeshBasicMaterial({ map: mallSignTex }))
    );
    mallSign.position.set(cx, M.roofY + 1.6, M.maxZ + 0.55);
    group.add(mallSign);

    // Mall Atrium Columns & Interior Planters
    for (const colX of [28, 36, 48, 56]) {
      addBox(colX, midY, -173, 1.0, h, 1.0, mStone, true, true, true);
    }
    const atriumLight = new THREE.PointLight(0xfff6e8, 36, 32, 1.3);
    atriumLight.position.set(cx, M.roofY - 1.2, -172);
    group.add(atriumLight);

    // Partition Wall & Glowing Portal Archway separating Mall Atrium from Arcade Hall (Z = -180)
    // Wide open arcade entrance X: 35..49 (14m wide!)
    addBox(26.5, midY, -180, 17, h, 0.4, mArcadeWall, true, true, true);
    addBox(57.5, midY, -180, 17, h, 0.4, mArcadeWall, true, true, true);
    addBox(cx, 7.8, -180, 14, 6.4, 0.45, mArcadeWall, false, true, false);
    // Glowing Neon Trim & Arcade Signboard over the Archway!
    addBox(cx, 4.75, -179.7, 14.2, 0.16, 0.25, mNeonCyan, false, false, false);
    const arcSignTex = track(createSignTexture('星河电玩城', 'ARCADE · 舞萌 DX 专区', '#0f172a', '#38bdf8', '#f472b6', 512, 140));
    const arcSign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(8.5, 2.2)),
      track(new THREE.MeshBasicMaterial({ map: arcSignTex }))
    );
    arcSign.position.set(cx, 6.1, -179.7);
    group.add(arcSign);

    // --- ARCADE HALL CABINETS ---
    // Ceiling neon strips inside arcade
    addBox(32, M.roofY - 0.3, -191, 0.25, 0.15, 18, mNeonPink, false, false, false);
    addBox(52, M.roofY - 0.3, -191, 0.25, 0.15, 18, mNeonCyan, false, false, false);

    const arcLight1 = new THREE.PointLight(0x7dd3fc, 28, 28, 1.4);
    arcLight1.position.set(42, 6.5, -194);
    group.add(arcLight1);
    const arcLight2 = new THREE.PointLight(0xf9a8d4, 18, 24, 1.5);
    arcLight2.position.set(30, 5.5, -188);
    group.add(arcLight2);

    // Left Wing: 3 Claw Machines + 3 Seated Racers
    for (let i = 0; i < 3; i++) {
      const claw = assets.arcadeClaw.clone(true);
      claw.position.set(22.2, M.floorY, -183.5 - i * 2.2);
      claw.rotation.y = Math.PI / 2;
      group.add(claw);
      addBox(22.2, M.floorY + 1.0, -183.5 - i * 2.2, 1.1, 2.0, 1.1, mArcadeWall, true, false, true).visible = false;

      const racer = assets.arcadeRacer.clone(true);
      racer.position.set(22.8, M.floorY, -191.5 - i * 2.8);
      racer.rotation.y = Math.PI / 2;
      group.add(racer);
      addBox(22.8, M.floorY + 0.9, -191.5 - i * 2.8, 2.2, 1.8, 1.2, mArcadeWall, true, false, true).visible = false;
    }

    // Right Wing: 3 Claw Machines + 3 Rhythm / Taiko Cabinets
    for (let i = 0; i < 3; i++) {
      const claw = assets.arcadeClaw.clone(true);
      claw.position.set(61.8, M.floorY, -183.5 - i * 2.2);
      claw.rotation.y = -Math.PI / 2;
      group.add(claw);
      addBox(61.8, M.floorY + 1.0, -183.5 - i * 2.2, 1.1, 2.0, 1.1, mArcadeWall, true, false, true).visible = false;

      const rhy = assets.arcadeRhythm.clone(true);
      rhy.position.set(61.4, M.floorY, -191.5 - i * 2.6);
      rhy.rotation.y = -Math.PI / 2;
      group.add(rhy);
      addBox(61.4, M.floorY + 1.0, -191.5 - i * 2.6, 1.3, 2.0, 1.4, mArcadeWall, true, false, true).visible = false;
    }

    // STAR ATTRACTION: 4 Gleaming maimai DX Cabinets along the Back Center Stage!
    const maiSignTex = track(createSignTexture('maimai DX', '投币出勤 · 2 币 / 局', '#0c4a6e', '#ffffff', '#38bdf8', 512, 128));
    const maiBanner = new THREE.Mesh(
      track(new THREE.PlaneGeometry(14.5, 2.1)),
      track(new THREE.MeshBasicMaterial({ map: maiSignTex }))
    );
    maiBanner.position.set(42.0, 4.35, -201.4);
    group.add(maiBanner);

    const padRingGeo = track(new THREE.RingGeometry(0.65, 0.88, 24));
    const padRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );

    for (const mp of M.maimaiPositions) {
      const mai = assets.arcadeMaimai.clone(true);
      mai.position.set(mp.x, M.floorY, mp.z);
      mai.rotation.y = 0; // faces +Z toward approaching player!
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
