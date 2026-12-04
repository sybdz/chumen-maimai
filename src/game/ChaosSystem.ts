import * as THREE from 'three';
import type { AudioSynth } from './AudioSynth';
import type { BuiltCityWorld, DestructibleBuilding } from './CityWorld';
import { CITY_GRID, GAME_CONSTANTS } from './config';
import type { ParticleSystem } from './ParticleSystem';

export interface CookingStove {
  id: number;
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  groundY: number;
  dropVelY: number;
  landed: boolean;
  flameMesh: THREE.Mesh;
  flameLight: THREE.PointLight;
  panContents: THREE.Group;
  cooking: boolean;
  cookProgress: number;
  maggotCount: number;
  spiced: boolean;
  smokeTick: number;
}

export interface MaggotMeat {
  id: number;
  kind: 'regular' | 'giant';
  spiced: boolean;
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  age: number;
  life: number;
  steamTick: number;
  alive: boolean;
}

interface RubbleChunk {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  startAssemblePos: THREE.Vector3;
  segIndex: number;
  localOffset: THREE.Vector3;
}

export interface BuildingGiantMaggot {
  id: number;
  group: THREE.Group;
  phase: 'shatter' | 'assembling' | 'crawling';
  phaseTimer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  radius: number;
  length: number;
  cookProgress: number;
  wigglePhase: number;
  smokeTick: number;
  alive: boolean;
  chunks: RubbleChunk[];
  segments: THREE.Mesh[];
  fleshMats: THREE.MeshStandardMaterial[];
  shellMats: THREE.MeshStandardMaterial[];
  headGroup: THREE.Group;
}

interface WreckPart {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
  smokeTick: number;
}

interface FireShockwave {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  maxScale: number;
}

export interface ChaosUpdateFeedback {
  meatsCookedOnStove: number;
  spicedCooked: boolean;
  giantMaggotsCooked: number;
  giantMaggotsAssembled: number;
  cookedGiantPositions: THREE.Vector3[];
  cookedStovePositions: THREE.Vector3[];
}

export class ChaosSystem {
  private scene: THREE.Scene;
  private audio: AudioSynth;
  private particles: ParticleSystem;
  private root = new THREE.Group();

  private stoves: CookingStove[] = [];
  private meats: MaggotMeat[] = [];
  private giantMaggots: BuildingGiantMaggot[] = [];
  private wreckParts: WreckPart[] = [];
  private shockwaves: FireShockwave[] = [];
  private nextId = 1;

  // Shared geometries & materials
  private matMetal = new THREE.MeshStandardMaterial({ color: 0x3b414a, metalness: 0.72, roughness: 0.35 });
  private matDarkIron = new THREE.MeshStandardMaterial({ color: 0x1b1d22, metalness: 0.65, roughness: 0.42 });
  private matPropane = new THREE.MeshStandardMaterial({ color: 0xd93829, metalness: 0.25, roughness: 0.4 });
  private matBrass = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.8, roughness: 0.25 });
  private matBone = new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: 0.5 });
  private matTire = new THREE.MeshStandardMaterial({ color: 0x191b20, roughness: 0.88 });
  private matRebar = new THREE.MeshStandardMaterial({ color: 0x573b2c, metalness: 0.7, roughness: 0.55 });

  private geoBox = new THREE.BoxGeometry(1, 1, 1);
  private geoCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  private geoSphere = new THREE.SphereGeometry(0.5, 14, 10);

  constructor(scene: THREE.Scene, audio: AudioSynth, particles: ParticleSystem) {
    this.scene = scene;
    this.audio = audio;
    this.particles = particles;
    this.scene.add(this.root);
  }

  public clear(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.stoves.length = 0;
    this.meats.length = 0;
    this.giantMaggots.length = 0;
    this.wreckParts.length = 0;
    this.shockwaves.length = 0;
  }

  public getStoves(): readonly CookingStove[] {
    return this.stoves;
  }

  public getMeats(): readonly MaggotMeat[] {
    return this.meats;
  }

  public getGiantMaggots(): readonly BuildingGiantMaggot[] {
    return this.giantMaggots;
  }

  /** Summon a Sacred Gas Stove + Cast-Iron Frying Pan right in front of the player! */
  public summonStove(x: number, groundY: number, z: number): CookingStove {
    // Cap active stoves at 8 (remove oldest cleanly if more)
    if (this.stoves.length >= 8) {
      const old = this.stoves.shift()!;
      this.root.remove(old.group);
    }

    const g = new THREE.Group();
    const startY = groundY + 8.5;
    g.position.set(x, startY, z);

    // Stove frame / table (height 0.88m)
    const top = new THREE.Mesh(this.geoBox, this.matMetal);
    top.scale.set(1.25, 0.12, 1.05);
    top.position.set(0, 0.86, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    // 4 sturdy legs
    for (const [lx, lz] of [
      [-0.52, -0.42],
      [0.52, -0.42],
      [-0.52, 0.42],
      [0.52, 0.42],
    ]) {
      const leg = new THREE.Mesh(this.geoCyl, this.matMetal);
      leg.scale.set(0.08, 0.84, 0.08);
      leg.position.set(lx, 0.42, lz);
      g.add(leg);
    }

    // Lower shelf + Red Propane Gas Tank!
    const tank = new THREE.Mesh(this.geoCyl, this.matPropane);
    tank.scale.set(0.42, 0.68, 0.42);
    tank.position.set(-0.34, 0.36, 0);
    tank.castShadow = true;
    g.add(tank);

    const valve = new THREE.Mesh(this.geoCyl, this.matBrass);
    valve.scale.set(0.14, 0.14, 0.14);
    valve.position.set(-0.34, 0.74, 0);
    g.add(valve);

    // Burner control knob on front
    const knob = new THREE.Mesh(this.geoCyl, this.matPropane);
    knob.rotation.x = Math.PI / 2;
    knob.scale.set(0.11, 0.08, 0.11);
    knob.position.set(0.32, 0.84, 0.54);
    g.add(knob);

    // Cast-iron burner grate
    const burner = new THREE.Mesh(this.geoCyl, this.matDarkIron);
    burner.scale.set(0.56, 0.08, 0.56);
    burner.position.set(0.14, 0.96, 0);
    g.add(burner);

    // Animated blue-orange gas flame ring (hidden until cooking!)
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });
    const flameMesh = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.065, 8, 18), flameMat);
    flameMesh.rotation.x = Math.PI / 2;
    flameMesh.position.set(0.14, 1.0, 0);
    flameMesh.visible = false;
    g.add(flameMesh);

    const flameLight = new THREE.PointLight(0xff8c24, 0, 9, 1.5);
    flameLight.position.set(0.14, 1.35, 0);
    g.add(flameLight);

    // Big Heavy Cast-Iron Frying Pan (平底锅!)
    const panBase = new THREE.Mesh(this.geoCyl, this.matDarkIron);
    panBase.scale.set(0.92, 0.14, 0.92);
    panBase.position.set(0.14, 1.06, 0);
    panBase.castShadow = true;
    g.add(panBase);

    const panRim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 8, 22), this.matDarkIron);
    panRim.rotation.x = Math.PI / 2;
    panRim.position.set(0.14, 1.13, 0);
    g.add(panRim);

    const panHandle = new THREE.Mesh(this.geoBox, this.matDarkIron);
    panHandle.scale.set(0.36, 0.055, 0.11);
    panHandle.position.set(0.72, 1.14, 0);
    panHandle.rotation.z = 0.12;
    g.add(panHandle);

    const panGrip = new THREE.Mesh(
      this.geoCyl,
      new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.68 })
    );
    panGrip.rotation.z = Math.PI / 2 - 0.12;
    panGrip.scale.set(0.085, 0.38, 0.085);
    panGrip.position.set(1.02, 1.18, 0);
    g.add(panGrip);

    const tankCollar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 16), this.matPropane);
    tankCollar.rotation.x = Math.PI / 2;
    tankCollar.position.set(-0.34, 0.72, 0);
    g.add(tankCollar);

    // Sizzling maggots visual cluster inside the frying pan
    const panContents = new THREE.Group();
    panContents.position.set(0.14, 1.14, 0);
    panContents.visible = false;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.18;
      const worm = new THREE.Mesh(
        this.geoSphere,
        new THREE.MeshStandardMaterial({ color: 0xf0e8c8, roughness: 0.35 })
      );
      worm.scale.set(0.14, 0.11, 0.32);
      worm.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
      worm.rotation.y = a + 0.7;
      panContents.add(worm);
    }
    g.add(panContents);

    this.root.add(g);

    const stove: CookingStove = {
      id: this.nextId++,
      group: g,
      x,
      y: startY,
      z,
      groundY,
      dropVelY: -18,
      landed: false,
      flameMesh,
      flameLight,
      panContents,
      cooking: false,
      cookProgress: 0,
      maggotCount: 0,
      spiced: false,
      smokeTick: 0,
    };
    this.stoves.push(stove);
    return stove;
  }

  /** Toss captured maggots onto a stove -> AUTO-IGNITES & starts billowing WHITE SMOKE! */
  public addMaggotsToStove(stove: CookingStove, count: number, spiced: boolean): void {
    if (count <= 0) return;
    stove.maggotCount += count;
    stove.spiced = stove.spiced || spiced;
    if (!stove.cooking) {
      stove.cooking = true;
      stove.cookProgress = 0;
    } else {
      // Slightly extend cook time if adding fresh batch mid-fry
      stove.cookProgress = Math.max(0, stove.cookProgress - 0.25);
    }
    stove.flameMesh.visible = true;
    stove.panContents.visible = true;
    this.audio.playSizzle();
    this.particles.emitWhiteSmoke(new THREE.Vector3(stove.x, stove.groundY + 1.25, stove.z), 8, 0.45, 1.1);
  }

  /** Find nearest summoned stove within radius */
  public findNearestStove(x: number, y: number, z: number, maxDist: number): CookingStove | null {
    let best: CookingStove | null = null;
    let bestD = maxDist;
    for (let i = 0; i < this.stoves.length; i++) {
      const s = this.stoves[i];
      if (!s.landed) continue;
      if (Math.abs(s.groundY - y) > 2.2) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  /** Check if a position is standing right on a lit stove fire! */
  public isTouchingLitStove(x: number, z: number, radius = 1.65): boolean {
    for (let i = 0; i < this.stoves.length; i++) {
      const s = this.stoves[i];
      if (!s.cooking) continue;
      if (Math.hypot(s.x - x, s.z - z) < radius) return true;
    }
    return false;
  }

  /** Spawn a steaming, glistening chunk of Cooked Maggot Meat (大块蛆肉 or 超级大肉)! */
  public spawnMeat(
    x: number,
    y: number,
    z: number,
    kind: 'regular' | 'giant',
    spiced = false,
    launchVel?: [number, number, number]
  ): MaggotMeat {
    // Cap total meat chunks on field to 28
    if (this.meats.length >= 28) {
      const old = this.meats.shift()!;
      old.alive = false;
      this.root.remove(old.group);
    }

    const g = new THREE.Group();
    const isGiant = kind === 'giant';
    const scale = isGiant ? 2.5 : 1.0;

    // Glossy seared golden-brown meat chunk!
    const meatMat = new THREE.MeshStandardMaterial({
      color: spiced ? 0xf59e0b : isGiant ? 0xb8521c : 0xc96228,
      emissive: spiced ? 0x92400e : isGiant ? 0x5c1d06 : 0x3b1204,
      emissiveIntensity: spiced ? 0.65 : isGiant ? 0.45 : 0.25,
      roughness: 0.22,
      metalness: 0.08,
    });

    // Plump segmented roast silhouette
    const segs = isGiant ? 4 : 3;
    for (let i = 0; i < segs; i++) {
      const t = (i / (segs - 1) - 0.5) * 0.72 * scale;
      const r = (0.34 - Math.abs(i - (segs - 1) * 0.5) * 0.05) * scale;
      const chunk = new THREE.Mesh(this.geoSphere, meatMat);
      chunk.scale.set(r * 2.1, r * 1.55, r * 1.9);
      chunk.position.set(t, 0.34 * scale, 0);
      chunk.castShadow = true;
      g.add(chunk);
    }

    // Dark sear grill stripes across the top
    const charMat = new THREE.MeshStandardMaterial({ color: 0x3a1808, roughness: 0.85 });
    for (const sx of [-0.24, 0, 0.24]) {
      const stripe = new THREE.Mesh(this.geoBox, charMat);
      stripe.scale.set(0.06 * scale, 0.04 * scale, 0.58 * scale);
      stripe.position.set(sx * scale, 0.56 * scale, 0);
      stripe.rotation.y = 0.25;
      g.add(stripe);
    }

    // Iconic cartoon roast bone sticking out both ends!
    const boneShaft = new THREE.Mesh(this.geoCyl, this.matBone);
    boneShaft.rotation.z = Math.PI / 2;
    boneShaft.scale.set(0.12 * scale, 1.38 * scale, 0.12 * scale);
    boneShaft.position.set(0, 0.34 * scale, 0);
    g.add(boneShaft);

    for (const side of [-1, 1]) {
      for (const oy of [-0.055, 0.055]) {
        const knob = new THREE.Mesh(this.geoSphere, this.matBone);
        knob.scale.setScalar(0.14 * scale);
        knob.position.set(side * 0.7 * scale, (0.34 + oy) * scale, 0);
        g.add(knob);
      }
    }

    // Glowing golden pickup halo ring on the ground
    const ringMat = new THREE.MeshBasicMaterial({
      color: isGiant ? 0xfbbf24 : spiced ? 0xfde047 : 0xfb923c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isGiant ? 0.72 : 0.48,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45 * scale, 0.62 * scale, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    g.position.set(x, y, z);
    this.root.add(g);

    const meat: MaggotMeat = {
      id: this.nextId++,
      kind,
      spiced,
      group: g,
      x,
      y,
      z,
      vx: launchVel ? launchVel[0] : (Math.random() - 0.5) * 3.0,
      vy: launchVel ? launchVel[1] : isGiant ? 7.2 : 4.6,
      vz: launchVel ? launchVel[2] : (Math.random() - 0.5) * 3.0,
      grounded: false,
      age: 0,
      life: isGiant ? 95 : 68,
      steamTick: 0,
      alive: true,
    };
    this.meats.push(meat);
    return meat;
  }

  public findNearestMeat(x: number, z: number, maxDist = Infinity): MaggotMeat | null {
    let best: MaggotMeat | null = null;
    let bestD = maxDist;
    for (let i = 0; i < this.meats.length; i++) {
      const m = this.meats[i];
      if (!m.alive) continue;
      const d = Math.hypot(m.x - x, m.z - z);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  public consumeMeat(meat: MaggotMeat): { hunger: number; coins: number; isGiant: boolean; spiced: boolean } {
    if (!meat.alive) return { hunger: 0, coins: 0, isGiant: false, spiced: false };
    meat.alive = false;
    this.root.remove(meat.group);
    const idx = this.meats.indexOf(meat);
    if (idx !== -1) this.meats.splice(idx, 1);

    const hunger =
      meat.kind === 'giant'
        ? GAME_CONSTANTS.MEAT_HUNGER_GIANT
        : meat.spiced
          ? GAME_CONSTANTS.MEAT_HUNGER_SPICED
          : GAME_CONSTANTS.MEAT_HUNGER_REGULAR;
    const coins = meat.kind === 'giant' ? 10 : meat.spiced ? 3 : 1;
    return { hunger, coins, isGiant: meat.kind === 'giant', spiced: meat.spiced };
  }

  /**
   * Shatter a City Building into concrete/window debris chunks that levitate &
   * magnetically reassemble into an ULTRA-SLOW GIANT ARCHITECTURAL MAGGOT!
   */
  public spawnFromShatteredBuilding(b: DestructibleBuilding): BuildingGiantMaggot {
    // Keep max 6 giant building maggots alive at once for crisp 60fps
    if (this.giantMaggots.length >= 6) {
      const old = this.giantMaggots.shift()!;
      old.alive = false;
      this.root.remove(old.group);
    }

    const g = new THREE.Group();
    this.root.add(g);

    this.audio.playBuildingCollapse();
    this.particles.emitWallDust(new THREE.Vector3(b.x, 3.0, b.z), 42, 2.4);
    this.particles.emitWallDust(new THREE.Vector3(b.x, 8.0, b.z), 32, 2.8);

    const segCount = 9;
    const length = 10.6;
    const chunks: RubbleChunk[] = [];
    const segments: THREE.Mesh[] = [];
    const fleshMats: THREE.MeshStandardMaterial[] = [];
    const shellMats: THREE.MeshStandardMaterial[] = [];

    const wallMat = new THREE.MeshStandardMaterial({ color: b.wallColor, roughness: 0.82 });
    const winMat = new THREE.MeshStandardMaterial({ color: b.windowColor, roughness: 0.25, metalness: 0.45 });
    shellMats.push(wallMat, winMat);

    // 1. Spawn 24 shattering rubble blocks from the building volume
    for (let i = 0; i < 24; i++) {
      const isWin = i % 3 === 1;
      const mat = (isWin ? winMat : wallMat).clone();
      shellMats.push(mat);
      const mesh = new THREE.Mesh(this.geoBox, mat);
      const sx = 1.1 + Math.random() * 1.4;
      const sy = 0.8 + Math.random() * 1.2;
      const sz = 1.1 + Math.random() * 1.4;
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const rx = b.x + (Math.random() - 0.5) * b.hx * 1.6;
      const ry = 1.2 + Math.random() * Math.min(14, b.height * 0.65);
      const rz = b.z + (Math.random() - 0.5) * b.hz * 1.6;
      mesh.position.set(rx, ry, rz);
      g.add(mesh);

      const ang = Math.atan2(rz - b.z, rx - b.x) + (Math.random() - 0.5) * 0.6;
      const spd = 4.5 + Math.random() * 9.5;
      const segIdx = i % segCount;
      chunks.push({
        mesh,
        pos: new THREE.Vector3(rx, ry, rz),
        vel: new THREE.Vector3(Math.cos(ang) * spd, 4.5 + Math.random() * 8.5, Math.sin(ang) * spd),
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6),
        startAssemblePos: new THREE.Vector3(),
        segIndex: segIdx,
        localOffset: new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          0.6 + Math.random() * 1.5,
          (Math.random() - 0.5) * 0.9
        ),
      });
    }

    // 2. Build the glowing fleshy inner-core segments (appear as rubble snaps together!)
    for (let s = 0; s < segCount; s++) {
      const u = s / (segCount - 1); // 0 = tail, 1 = head
      const taper = 0.65 + Math.sin(u * Math.PI) * 0.52;
      const fleshMat = new THREE.MeshStandardMaterial({
        color: 0xe8d9b4,
        emissive: 0x3b2608,
        emissiveIntensity: 0.2,
        roughness: 0.32,
      });
      fleshMats.push(fleshMat);
      const seg = new THREE.Mesh(this.geoSphere, fleshMat);
      seg.scale.set(2.4 * taper, 2.0 * taper, 1.95 * taper);
      seg.visible = false;
      seg.castShadow = true;
      g.add(seg);
      segments.push(seg);
    }

    // 3. Architectural Maggot Head (glowing amber eyes + twisted steel rebar mandibles!)
    const headGroup = new THREE.Group();
    headGroup.visible = false;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.geoSphere, eyeMat);
      eye.scale.setScalar(0.46);
      eye.position.set(side * 0.68, 0.55, 0.95);
      headGroup.add(eye);

      const rebar = new THREE.Mesh(this.geoCyl, this.matRebar);
      rebar.scale.set(0.14, 1.45, 0.14);
      rebar.position.set(side * 0.52, -0.1, 1.35);
      rebar.rotation.set(Math.PI * 0.42, 0, side * -0.35);
      headGroup.add(rebar);
    }
    g.add(headGroup);

    const giant: BuildingGiantMaggot = {
      id: this.nextId++,
      group: g,
      phase: 'shatter',
      phaseTimer: 0,
      x: b.x,
      y: CITY_GRID.SIDEWALK_Y,
      z: b.z,
      yaw: Math.random() * Math.PI * 2,
      speed: 0.52, // ULTRA-SLOW MAJESTIC BUILDING MAGGOT!
      radius: 2.35,
      length,
      cookProgress: 0,
      wigglePhase: Math.random() * Math.PI * 2,
      smokeTick: 0,
      alive: true,
      chunks,
      segments,
      fleshMats,
      shellMats,
      headGroup,
    };
    this.giantMaggots.push(giant);
    return giant;
  }

  /** Apply flamethrower heat cone to Giant Building Maggots! */
  public applyFlameToGiantMaggots(origin: THREE.Vector3, dir: THREE.Vector3, range: number, coneCos: number, dt: number): void {
    const heatRate = 0.42; // ~2.4s of roaring fire roasts a whole building maggot into Giant Meat!
    for (let i = 0; i < this.giantMaggots.length; i++) {
      const gm = this.giantMaggots[i];
      if (!gm.alive || gm.phase === 'shatter') continue;
      const dx = gm.x - origin.x;
      const dy = gm.y + 1.4 - origin.y;
      const dz = gm.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range + gm.radius + 1.5) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / Math.max(0.01, dist);
      if (dot >= coneCos - 0.12 || dist < gm.radius + 1.8) {
        gm.cookProgress = Math.min(1.05, gm.cookProgress + heatRate * dt);
        gm.smokeTick -= dt;
        if (gm.smokeTick <= 0) {
          gm.smokeTick = 0.08;
          this.particles.emitWhiteSmoke(new THREE.Vector3(gm.x, gm.y + 2.2, gm.z), 5, 1.8, 1.9);
          this.audio.playSizzle();
        }
      }
    }
  }

  /** Explosions also sear nearby Giant Building Maggots! */
  public applyExplosionHeatToGiantMaggots(x: number, z: number, radius: number, heatAmount: number): void {
    for (let i = 0; i < this.giantMaggots.length; i++) {
      const gm = this.giantMaggots[i];
      if (!gm.alive || gm.phase === 'shatter') continue;
      if (Math.hypot(gm.x - x, gm.z - z) < radius + gm.radius) {
        gm.cookProgress = Math.min(1.05, gm.cookProgress + heatAmount);
        this.particles.emitWhiteSmoke(new THREE.Vector3(gm.x, gm.y + 2.4, gm.z), 8, 2.0, 2.2);
      }
    }
  }

  /** Shatter a car or exploded Transformer into flying tires, hood, doors & sparks! */
  public spawnCarWreckParts(x: number, y: number, z: number, paintHex: number, isHeavy: boolean, blastMult = 1.0): void {
    // Cap total wreck parts to 95
    while (this.wreckParts.length > 85) {
      const old = this.wreckParts.shift()!;
      this.root.remove(old.mesh);
    }

    const paintMat = new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.45, metalness: 0.35 });
    const count = isHeavy ? 10 : 7;
    for (let i = 0; i < count; i++) {
      const isWheel = i < 4;
      const mesh = new THREE.Mesh(isWheel ? this.geoCyl : this.geoBox, isWheel ? this.matTire : i === 4 ? this.matDarkIron : paintMat);
      if (isWheel) {
        mesh.scale.set(0.75, 0.32, 0.75);
      } else if (i === 4) {
        mesh.scale.set(1.1, 0.75, 1.2); // Engine block
      } else {
        mesh.scale.set(1.3 + Math.random() * 0.9, 0.18 + Math.random() * 0.35, 0.9 + Math.random() * 0.8);
      }
      mesh.castShadow = true;

      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const spd = (5.5 + Math.random() * 10.5) * blastMult;
      const pos = new THREE.Vector3(x + (Math.random() - 0.5) * 1.2, y + 0.7 + Math.random() * 0.9, z + (Math.random() - 0.5) * 1.2);
      mesh.position.copy(pos);
      this.root.add(mesh);

      this.wreckParts.push({
        mesh,
        pos,
        vel: new THREE.Vector3(Math.cos(ang) * spd, (5.5 + Math.random() * 8.5) * blastMult, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        age: 0,
        life: 5.5 + Math.random() * 2.5,
        smokeTick: 0,
      });
    }
    this.particles.emitSparks(new THREE.Vector3(x, y + 0.8, z), 20);
  }

  /** Spawn expanding fiery explosion shockwave + particles + sound! */
  public spawnExplosion(x: number, y: number, z: number, scale = 1.0): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.geoSphere, mat);
    mesh.position.set(x, y + 1.0, z);
    mesh.scale.setScalar(0.5);
    this.root.add(mesh);

    this.shockwaves.push({
      mesh,
      x,
      y: y + 1.0,
      z,
      age: 0,
      life: 0.48,
      maxScale: 9.5 * scale,
    });

    this.particles.emitExplosion(new THREE.Vector3(x, y, z), scale);
    this.audio.playExplosion(scale);
    this.applyExplosionHeatToGiantMaggots(x, z, 7.5 * scale, 0.48);
  }

  public update(dt: number, world: BuiltCityWorld, playerPos: THREE.Vector3): ChaosUpdateFeedback {
    const fb: ChaosUpdateFeedback = {
      meatsCookedOnStove: 0,
      spicedCooked: false,
      giantMaggotsCooked: 0,
      giantMaggotsAssembled: 0,
      cookedGiantPositions: [],
      cookedStovePositions: [],
    };
    const now = performance.now() * 0.001;

    // 1. Update Summoned Stoves & Auto-Cooking Pans
    for (let i = 0; i < this.stoves.length; i++) {
      const s = this.stoves[i];
      if (!s.landed) {
        s.dropVelY -= 32 * dt;
        s.y += s.dropVelY * dt;
        if (s.y <= s.groundY) {
          s.y = s.groundY;
          s.landed = true;
          this.audio.playStoveDrop();
          this.particles.emitWallDust(new THREE.Vector3(s.x, s.groundY + 0.1, s.z), 12, 0.65);
        }
        s.group.position.y = s.y;
      }

      if (s.cooking) {
        s.cookProgress += dt / 2.65;
        // Flicker gas flame & warm light!
        const flick = 0.85 + Math.sin(now * 38 + s.id) * 0.22;
        s.flameMesh.scale.set(flick, flick, 0.9 + Math.cos(now * 44) * 0.25);
        const fmat = s.flameMesh.material as THREE.MeshBasicMaterial;
        fmat.color.setHex(Math.sin(now * 28 + s.id) > 0 ? 0x38bdf8 : 0xff9f1c);
        s.flameLight.intensity = 14 * flick;

        // Wriggle & caramelize maggots inside frying pan!
        const brownt = Math.min(1, s.cookProgress);
        s.panContents.rotation.y += dt * 3.5;
        s.panContents.children.forEach((c, idx) => {
          c.position.y = 0.02 + Math.abs(Math.sin(now * 16 + idx * 1.4)) * 0.09 * (1 - brownt * 0.6);
          const mm = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mm.color.setRGB(0.94 - brownt * 0.16, 0.91 - brownt * 0.52, 0.78 - brownt * 0.62);
        });

        // Continuous thick WHITE SMOKE (白烟!)
        s.smokeTick -= dt;
        if (s.smokeTick <= 0) {
          s.smokeTick = 0.09;
          this.particles.emitWhiteSmoke(new THREE.Vector3(s.x + 0.14, s.groundY + 1.25, s.z), 4, 0.36, 1.15);
          this.audio.playSizzle();
        }

        if (s.cookProgress >= 1.0) {
          // DING!! Pop out a pile of steaming 大块蛆肉!
          const meatCount = Math.max(2, Math.min(6, Math.ceil(s.maggotCount * 0.75) + 1));
          const spiced = s.spiced;
          s.cooking = false;
          s.cookProgress = 0;
          s.maggotCount = 0;
          s.spiced = false;
          s.flameMesh.visible = false;
          s.flameLight.intensity = 0;
          s.panContents.visible = false;

          for (let m = 0; m < meatCount; m++) {
            const ang = (m / meatCount) * Math.PI * 2 + Math.random() * 0.4;
            const spd = 2.0 + Math.random() * 2.2;
            this.spawnMeat(s.x + 0.14, s.groundY + 1.25, s.z, 'regular', spiced, [
              Math.cos(ang) * spd,
              4.2 + Math.random() * 2.0,
              Math.sin(ang) * spd,
            ]);
          }
          this.particles.emitWhiteSmoke(new THREE.Vector3(s.x + 0.14, s.groundY + 1.4, s.z), 14, 0.7, 1.5);
          this.particles.emitSacredBurst(new THREE.Vector3(s.x + 0.14, s.groundY + 1.2, s.z), 18);
          this.audio.playCookDone();
          fb.meatsCookedOnStove += meatCount;
          if (spiced) fb.spicedCooked = true;
          fb.cookedStovePositions.push(new THREE.Vector3(s.x, s.groundY, s.z));
        }
      }
    }

    // 2. Update Cooked Maggot Meat Chunks (physics bounce + savory steam!)
    for (let i = this.meats.length - 1; i >= 0; i--) {
      const m = this.meats[i];
      if (!m.alive) {
        this.meats.splice(i, 1);
        continue;
      }
      m.age += dt;
      if (m.age >= m.life) {
        m.alive = false;
        this.root.remove(m.group);
        this.meats.splice(i, 1);
        continue;
      }

      if (!m.grounded) {
        m.vy -= 17.5 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.z += m.vz * dt;
        const gy = world.getGroundHeight(m.x, m.z, m.y);
        if (m.y <= gy) {
          m.y = gy;
          if (Math.abs(m.vy) > 2.2) {
            m.vy = Math.abs(m.vy) * 0.34;
            m.vx *= 0.55;
            m.vz *= 0.55;
          } else {
            m.vy = 0;
            m.vx = 0;
            m.vz = 0;
            m.grounded = true;
          }
        }
      }
      m.group.position.set(m.x, m.y + (m.grounded ? Math.sin(now * 3.5 + m.id) * 0.06 : 0), m.z);
      m.group.rotation.y += dt * (m.kind === 'giant' ? 0.55 : 0.95);

      m.steamTick -= dt;
      if (m.steamTick <= 0) {
        m.steamTick = m.kind === 'giant' ? 0.14 : 0.32;
        this.particles.emitWhiteSmoke(
          new THREE.Vector3(m.x, m.y + (m.kind === 'giant' ? 1.4 : 0.55), m.z),
          m.kind === 'giant' ? 3 : 1,
          m.kind === 'giant' ? 1.0 : 0.25,
          m.kind === 'giant' ? 1.4 : 0.55
        );
      }
    }

    // 3. Update Shattered-Building Giant Ultra-Slow Maggots!
    for (let i = this.giantMaggots.length - 1; i >= 0; i--) {
      const gm = this.giantMaggots[i];
      if (!gm.alive) {
        this.giantMaggots.splice(i, 1);
        continue;
      }
      gm.phaseTimer += dt;
      gm.wigglePhase += dt * 1.65; // Heavy, slow, ominous undulation!

      if (gm.phase === 'shatter') {
        for (const ch of gm.chunks) {
          ch.vel.y -= 20.0 * dt;
          ch.pos.addScaledVector(ch.vel, dt);
          const gy = world.getGroundHeight(ch.pos.x, ch.pos.z, ch.pos.y) + 0.45;
          if (ch.pos.y < gy) {
            ch.pos.y = gy;
            ch.vel.y *= -0.28;
            ch.vel.x *= 0.65;
            ch.vel.z *= 0.65;
          }
          ch.rot.x += ch.rotVel.x * dt;
          ch.rot.y += ch.rotVel.y * dt;
          ch.rot.z += ch.rotVel.z * dt;
          ch.mesh.position.copy(ch.pos);
          ch.mesh.rotation.copy(ch.rot);
        }
        if (gm.phaseTimer >= 1.25) {
          gm.phase = 'assembling';
          gm.phaseTimer = 0;
          for (const ch of gm.chunks) {
            ch.startAssemblePos.copy(ch.pos);
          }
          this.particles.emitSacredBurst(new THREE.Vector3(gm.x, gm.y + 1.8, gm.z), 28);
        }
      } else if (gm.phase === 'assembling') {
        const t = Math.min(1, gm.phaseTimer / 1.65);
        const ease = t * t * (3 - 2 * t);
        const fwdX = Math.sin(gm.yaw);
        const fwdZ = Math.cos(gm.yaw);
        const rightX = Math.cos(gm.yaw);
        const rightZ = -Math.sin(gm.yaw);

        const segCount = gm.segments.length;
        for (let s = 0; s < segCount; s++) {
          const seg = gm.segments[s];
          seg.visible = ease > 0.35;
          const u = s / (segCount - 1) - 0.5;
          const distAlong = u * gm.length;
          const sx = gm.x + fwdX * distAlong;
          const sz = gm.z + fwdZ * distAlong;
          const sy = gm.y + 1.25;
          seg.position.set(sx, sy, sz);
          const pop = Math.max(0.05, (ease - 0.35) / 0.65);
          const taper = 0.65 + Math.sin((s / (segCount - 1)) * Math.PI) * 0.52;
          seg.scale.set(2.4 * taper * pop, 2.0 * taper * pop, 1.95 * taper * pop);
        }

        for (const ch of gm.chunks) {
          const u = ch.segIndex / (segCount - 1) - 0.5;
          const distAlong = u * gm.length;
          const tx = gm.x + fwdX * distAlong + rightX * ch.localOffset.x;
          const ty = gm.y + ch.localOffset.y + Math.sin(ease * Math.PI) * 3.0;
          const tz = gm.z + fwdZ * distAlong + rightZ * ch.localOffset.x;
          ch.mesh.position.set(
            ch.startAssemblePos.x + (tx - ch.startAssemblePos.x) * ease,
            ch.startAssemblePos.y + (ty - ch.startAssemblePos.y) * ease,
            ch.startAssemblePos.z + (tz - ch.startAssemblePos.z) * ease
          );
          ch.mesh.rotation.x *= 1 - ease * 0.1;
          ch.mesh.rotation.y = gm.yaw;
        }

        if (t >= 1) {
          gm.phase = 'crawling';
          gm.phaseTimer = 0;
          gm.headGroup.visible = true;
          fb.giantMaggotsAssembled++;
        }
      } else {
        // CRAWLING: agonizingly, comically, majestically SLOW! (~0.52 m/s)
        const dx = playerPos.x - gm.x;
        const dz = playerPos.z - gm.z;
        const distP = Math.hypot(dx, dz);
        if (distP > 8.0) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - gm.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          gm.yaw += diff * Math.min(1, dt * 0.25); // glacially slow turn!
        }

        const fwdX = Math.sin(gm.yaw);
        const fwdZ = Math.cos(gm.yaw);
        const rightX = Math.cos(gm.yaw);
        const rightZ = -Math.sin(gm.yaw);

        // Peristaltic inching pulse
        const inchPulse = 0.65 + 0.55 * Math.max(0, Math.sin(gm.wigglePhase));
        gm.x += fwdX * gm.speed * inchPulse * dt;
        gm.z += fwdZ * gm.speed * inchPulse * dt;
        const B = CITY_GRID.PLAYABLE_BOUNDS;
        gm.x = Math.max(B.minX + 6, Math.min(B.maxX - 6, gm.x));
        gm.z = Math.max(B.minZ + 6, Math.min(B.maxZ - 6, gm.z));
        gm.y = world.getGroundHeight(gm.x, gm.z, gm.y);

        // Position undulating concrete+flesh body segments
        const segCount = gm.segments.length;
        const segPosX: number[] = [];
        const segPosY: number[] = [];
        const segPosZ: number[] = [];

        for (let s = 0; s < segCount; s++) {
          const u = s / (segCount - 1) - 0.5;
          const wave = Math.sin(gm.wigglePhase * 1.4 - s * 0.68);
          const hump = Math.max(0, Math.sin(gm.wigglePhase - s * 0.55)) * 0.55;
          const distAlong = u * gm.length;
          const lat = wave * 0.72;
          const sx = gm.x + fwdX * distAlong + rightX * lat;
          const sy = gm.y + 1.2 + hump;
          const sz = gm.z + fwdZ * distAlong + rightZ * lat;
          segPosX.push(sx);
          segPosY.push(sy);
          segPosZ.push(sz);
          gm.segments[s].position.set(sx, sy, sz);
          gm.segments[s].rotation.y = gm.yaw + wave * 0.2;
        }

        // Attach rubble architectural armor blocks riding on their segments!
        for (const ch of gm.chunks) {
          const s = ch.segIndex;
          ch.mesh.position.set(
            segPosX[s] + rightX * ch.localOffset.x,
            segPosY[s] + (ch.localOffset.y - 1.1),
            segPosZ[s] + rightZ * ch.localOffset.x
          );
          ch.mesh.rotation.set(0, gm.yaw, Math.sin(gm.wigglePhase + s) * 0.14);
        }

        // Head at front-most segment (segCount - 1)
        const hIdx = segCount - 1;
        gm.headGroup.position.set(segPosX[hIdx], segPosY[hIdx], segPosZ[hIdx]);
        gm.headGroup.rotation.y = gm.yaw;

        // Visual roasting sear glow when hit by fire!
        if (gm.cookProgress > 0.01) {
          const c = Math.min(1, gm.cookProgress);
          for (const fm of gm.fleshMats) {
            fm.color.setRGB(0.91 - c * 0.14, 0.85 - c * 0.52, 0.71 - c * 0.58);
            fm.emissive.setRGB(0.85 * c, 0.28 * c, 0.04 * c);
            fm.emissiveIntensity = 0.25 + c * 1.6;
          }
          for (const sm of gm.shellMats) {
            sm.emissive.setRGB(0.75 * c, 0.22 * c, 0.02 * c);
            sm.emissiveIntensity = c * 0.95;
          }
        }

        // Fully Roasted -> TRANSFORM INTO COLOSSAL GIANT MEAT (大肉)!
        if (gm.cookProgress >= 1.0) {
          gm.alive = false;
          this.root.remove(gm.group);
          this.giantMaggots.splice(i, 1);

          this.spawnMeat(gm.x, gm.y + 1.8, gm.z, 'giant', false, [0, 7.5, 0]);
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * Math.PI * 2;
            this.spawnMeat(gm.x + Math.cos(a) * 1.5, gm.y + 1.2, gm.z + Math.sin(a) * 1.5, 'regular', false, [
              Math.cos(a) * 3.5,
              5.5,
              Math.sin(a) * 3.5,
            ]);
          }
          this.particles.emitWhiteSmoke(new THREE.Vector3(gm.x, gm.y + 2.5, gm.z), 26, 2.5, 2.4);
          this.particles.emitSacredBurst(new THREE.Vector3(gm.x, gm.y + 2.2, gm.z), 42);
          this.audio.playCookDone();
          this.audio.playSacredAscension();
          fb.giantMaggotsCooked++;
          fb.cookedGiantPositions.push(new THREE.Vector3(gm.x, gm.y, gm.z));
        }
      }
    }

    // 4. Update Shattered Car / Robot Wreckage Debris
    for (let i = this.wreckParts.length - 1; i >= 0; i--) {
      const p = this.wreckParts[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.root.remove(p.mesh);
        this.wreckParts.splice(i, 1);
        continue;
      }
      p.vel.y -= 19.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const gy = world.getGroundHeight(p.pos.x, p.pos.z, p.pos.y) + 0.16;
      if (p.pos.y < gy) {
        p.pos.y = gy;
        p.vel.y *= -0.35;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
        p.rotVel.multiplyScalar(0.76);
      }
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      if (p.age > p.life - 1.2) {
        const s = Math.max(0.01, (p.life - p.age) / 1.2);
        p.mesh.scale.multiplyScalar(0.95 + s * 0.05);
      }
      p.smokeTick -= dt;
      if (p.age < 2.5 && p.smokeTick <= 0) {
        p.smokeTick = 0.25;
        this.particles.emitWallDust(p.pos, 1, 0.35);
      }
    }

    // 5. Update Explosion Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.life) {
        this.root.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const f = sw.age / sw.life;
      const sc = 0.8 + Math.pow(f, 0.55) * sw.maxScale;
      sw.mesh.scale.setScalar(sc);
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.75 * (1 - f);
      mat.color.setHex(f < 0.25 ? 0xfff59d : f < 0.6 ? 0xff7b00 : 0xd62828);
    }

    return fb;
  }
}
