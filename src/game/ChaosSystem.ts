import * as THREE from 'three';
import type { AudioSynth } from './AudioSynth';
import type { BuiltCityWorld, DestructibleBuilding } from './CityWorld';
import { CITY_GRID, GAME_CONSTANTS } from './config';
import {
  buildGiantBuildingMaggot,
  buildRoastedMeatMesh,
  type DanglingCableRig,
  type GiantRubbleChunk,
  type GiantSegmentRig,
  type MandibleRig,
} from './GiantMaggotBuilder';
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
  dustTick: number;
  charSparkTick: number;
  alive: boolean;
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
  private matBone = new THREE.MeshStandardMaterial({ color: 0xede6d3, roughness: 0.58 });
  private matTire = new THREE.MeshStandardMaterial({ color: 0x191b20, roughness: 0.88 });

  private geoBox = new THREE.BoxGeometry(1, 1, 1);
  private geoCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  private geoSphere = new THREE.SphereGeometry(0.5, 14, 10);

  private tmpRoastColor = new THREE.Color();
  private tmpCharColor = new THREE.Color(0x3a1808);
  private tmpSootColor = new THREE.Color(0x211b18);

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

    const isGiant = kind === 'giant';
    const g = buildRoastedMeatMesh(kind, spiced, this.matBone);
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
      vy: launchVel ? launchVel[1] : isGiant ? 8.4 : 4.6,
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
   * Shatter a City Building into 56~70 diverse architectural debris assemblies that levitate &
   * magnetically reassemble into a KAIJU-SCALE ARCHITECTURAL MAGGOT (28m~40m long, 5m~7.2m radius)!
   */
  public spawnFromShatteredBuilding(b: DestructibleBuilding): BuildingGiantMaggot {
    // Keep max 5 Kaiju giant building maggots alive at once for crisp 60fps
    if (this.giantMaggots.length >= 5) {
      const old = this.giantMaggots.shift()!;
      old.alive = false;
      this.root.remove(old.group);
    }

    const built = buildGiantBuildingMaggot(b);
    this.root.add(built.group);

    this.audio.playBuildingCollapse();
    // Multi-elevation massive demolition concrete dust plumes
    const dustHeights = [2.5, Math.min(10, b.height * 0.4), Math.min(20, b.height * 0.78)];
    for (const dh of dustHeights) {
      this.particles.emitWallDust(new THREE.Vector3(b.x, dh, b.z), 36, 3.6);
    }

    const yaw = Math.random() * Math.PI * 2;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const groundY = CITY_GRID.SIDEWALK_Y;
    for (let s = 0; s < built.segCount; s++) {
      const u = s / Math.max(1, built.segCount - 1) - 0.5;
      const distAlong = u * built.length;
      built.segWorldPositions[s].set(
        b.x + fwdX * distAlong,
        groundY + built.segmentRigs[s].baseRadiusY * 0.82,
        b.z + fwdZ * distAlong
      );
    }

    const giant: BuildingGiantMaggot = {
      id: this.nextId++,
      group: built.group,
      phase: 'shatter',
      phaseTimer: 0,
      x: b.x,
      y: groundY,
      z: b.z,
      yaw,
      speed: 0.68, // Heavy, ominous Kaiju peristaltic crawl
      radius: built.radius,
      length: built.length,
      cookProgress: 0,
      wigglePhase: Math.random() * Math.PI * 2,
      smokeTick: 0,
      dustTick: 0,
      charSparkTick: 0,
      alive: true,
      chunks: built.chunks,
      segments: built.segments,
      segmentRigs: built.segmentRigs,
      segWorldPositions: built.segWorldPositions,
      segRadii: built.segRadii,
      fleshMats: built.fleshMats,
      shellMats: built.shellMats,
      baseFleshColors: built.baseFleshColors,
      baseShellColors: built.baseShellColors,
      headGroup: built.headGroup,
      mandibles: built.mandibles,
      danglingCables: built.danglingCables,
    };
    this.giantMaggots.push(giant);
    return giant;
  }

  /**
   * Apply flamethrower heat cone to Kaiju Giant Building Maggots!
   * Iterates over every body segment along the 28m~40m spine so torching ANY part
   * (head, flanks, or tail) reliably heats and roasts the monster.
   */
  public applyFlameToGiantMaggots(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    coneCos: number,
    dt: number
  ): void {
    const heatRate = 0.4; // ~2.5s of sustained roasting cooks a Kaiju maggot
    const dirLen = Math.max(0.0001, dir.length());
    const dxNorm = dir.x / dirLen;
    const dyNorm = dir.y / dirLen;
    const dzNorm = dir.z / dirLen;
    const coneSin = Math.sqrt(Math.max(0.02, 1 - coneCos * coneCos));

    for (let i = 0; i < this.giantMaggots.length; i++) {
      const gm = this.giantMaggots[i];
      if (!gm.alive || gm.phase === 'shatter') continue;

      let hitCount = 0;
      let bestHitDist = Infinity;
      let hitSegIdx = -1;

      const segCount = gm.segWorldPositions.length;
      for (let s = 0; s < segCount; s++) {
        const sp = gm.segWorldPositions[s];
        const segR = gm.segRadii[s];
        const vx = sp.x - origin.x;
        const vy = sp.y - origin.y;
        const vz = sp.z - origin.z;
        const dist = Math.hypot(vx, vy, vz);
        if (dist > range + segR + 2.2) continue;

        // Closest point on the finite flame ray [origin, origin + dir * range]
        const proj = Math.max(0, Math.min(range, vx * dxNorm + vy * dyNorm + vz * dzNorm));
        const cx = origin.x + dxNorm * proj;
        const cy = origin.y + dyNorm * proj;
        const cz = origin.z + dzNorm * proj;
        const perpDist = Math.hypot(sp.x - cx, sp.y - cy, sp.z - cz);
        const coneRadiusAtProj = proj * coneSin + 1.15;

        if (perpDist <= segR + coneRadiusAtProj || dist <= segR + 2.4) {
          hitCount++;
          if (dist < bestHitDist) {
            bestHitDist = dist;
            hitSegIdx = s;
          }
        }
      }

      if (hitCount > 0 && hitSegIdx >= 0) {
        const multiBonus = Math.min(1.25, 1.0 + (hitCount - 1) * 0.06);
        gm.cookProgress = Math.min(1.05, gm.cookProgress + heatRate * multiBonus * dt);
        gm.smokeTick -= dt;
        if (gm.smokeTick <= 0) {
          gm.smokeTick = 0.075;
          const hp = gm.segWorldPositions[hitSegIdx];
          const hr = gm.segRadii[hitSegIdx];
          this.particles.emitWhiteSmoke(
            new THREE.Vector3(hp.x, hp.y + hr * 0.55, hp.z),
            7,
            hr * 0.65,
            2.4
          );
          this.particles.emitSparks(
            new THREE.Vector3(hp.x, hp.y + hr * 0.25, hp.z),
            6,
            0xff9f1c
          );
          this.audio.playSizzle();
        }
      }
    }
  }

  /** Explosions sear any Giant Building Maggot whose segments fall inside the blast radius! */
  public applyExplosionHeatToGiantMaggots(x: number, z: number, radius: number, heatAmount: number): void {
    for (let i = 0; i < this.giantMaggots.length; i++) {
      const gm = this.giantMaggots[i];
      if (!gm.alive || gm.phase === 'shatter') continue;

      let closestIdx = -1;
      let closestDist = Infinity;
      for (let s = 0; s < gm.segWorldPositions.length; s++) {
        const sp = gm.segWorldPositions[s];
        const segR = gm.segRadii[s];
        const d = Math.hypot(sp.x - x, sp.z - z);
        if (d < radius + segR && d < closestDist) {
          closestDist = d;
          closestIdx = s;
        }
      }

      if (closestIdx >= 0) {
        gm.cookProgress = Math.min(1.05, gm.cookProgress + heatAmount);
        const hp = gm.segWorldPositions[closestIdx];
        const hr = gm.segRadii[closestIdx];
        this.particles.emitWhiteSmoke(new THREE.Vector3(hp.x, hp.y + hr * 0.6, hp.z), 10, hr * 0.7, 2.6);
        this.particles.emitSparks(new THREE.Vector3(hp.x, hp.y + hr * 0.3, hp.z), 10, 0xff7b00);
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
      const mesh = new THREE.Mesh(
        isWheel ? this.geoCyl : this.geoBox,
        isWheel ? this.matTire : i === 4 ? this.matDarkIron : paintMat
      );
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
    this.applyExplosionHeatToGiantMaggots(x, z, 8.5 * scale, 0.46);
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
      m.group.rotation.y += dt * (m.kind === 'giant' ? 0.45 : 0.95);

      m.steamTick -= dt;
      if (m.steamTick <= 0) {
        m.steamTick = m.kind === 'giant' ? 0.14 : 0.32;
        this.particles.emitWhiteSmoke(
          new THREE.Vector3(m.x, m.y + (m.kind === 'giant' ? 1.85 : 0.55), m.z),
          m.kind === 'giant' ? 4 : 1,
          m.kind === 'giant' ? 1.35 : 0.25,
          m.kind === 'giant' ? 1.7 : 0.55
        );
      }
    }

    // 3. Update Shattered-Building KAIJU Giant Maggots (28m~40m long, 14~16 segments, 56~70 ruins)!
    for (let i = this.giantMaggots.length - 1; i >= 0; i--) {
      const gm = this.giantMaggots[i];
      if (!gm.alive) {
        this.giantMaggots.splice(i, 1);
        continue;
      }
      gm.phaseTimer += dt;
      // Heavy, slow, ominous peristaltic wave (accelerates slightly when roasting in pain)
      const heatAgitate = 1.0 + gm.cookProgress * 0.55;
      gm.wigglePhase += dt * 1.42 * heatAgitate;

      if (gm.phase === 'shatter') {
        gm.dustTick -= dt;
        for (const ch of gm.chunks) {
          ch.vel.y -= 21.5 * dt;
          ch.pos.addScaledVector(ch.vel, dt);
          const gy = world.getGroundHeight(ch.pos.x, ch.pos.z, ch.pos.y) + 0.65;
          if (ch.pos.y < gy) {
            ch.pos.y = gy;
            if (ch.vel.y < -4.0 && gm.dustTick <= 0) {
              this.particles.emitWallDust(ch.pos, 4, 1.8);
              gm.dustTick = 0.06;
            }
            ch.vel.y *= -0.24;
            ch.vel.x *= 0.62;
            ch.vel.z *= 0.62;
            ch.rotVel.multiplyScalar(0.75);
          }
          ch.rot.x += ch.rotVel.x * dt;
          ch.rot.y += ch.rotVel.y * dt;
          ch.rot.z += ch.rotVel.z * dt;
          ch.mesh.position.copy(ch.pos);
          ch.mesh.rotation.copy(ch.rot);
        }
        if (gm.phaseTimer >= 1.55) {
          gm.phase = 'assembling';
          gm.phaseTimer = 0;
          for (const ch of gm.chunks) {
            ch.startAssemblePos.copy(ch.pos);
            ch.startAssembleRot.copy(ch.rot);
          }
          this.particles.emitWallDust(new THREE.Vector3(gm.x, gm.y + 3.5, gm.z), 36, 3.8);
          this.particles.emitSacredBurst(new THREE.Vector3(gm.x, gm.y + 4.0, gm.z), 32);
        }
      } else if (gm.phase === 'assembling') {
        const assembleDur = 2.15;
        const t = Math.min(1, gm.phaseTimer / assembleDur);
        const ease = t * t * (3 - 2 * t);
        const fwdX = Math.sin(gm.yaw);
        const fwdZ = Math.cos(gm.yaw);
        const rightX = Math.cos(gm.yaw);
        const rightZ = -Math.sin(gm.yaw);

        const segCount = gm.segmentRigs.length;
        for (let s = 0; s < segCount; s++) {
          const rig = gm.segmentRigs[s];
          const segReveal = Math.max(0, Math.min(1, (ease - 0.18 - (s / segCount) * 0.16) / 0.58));
          rig.group.visible = segReveal > 0.02;
          const u = s / (segCount - 1) - 0.5;
          const distAlong = u * gm.length;
          const sx = gm.x + fwdX * distAlong;
          const sz = gm.z + fwdZ * distAlong;
          const sy = gm.y + rig.baseRadiusY * 0.8 * Math.max(0.25, segReveal);
          rig.group.position.set(sx, sy, sz);
          rig.group.rotation.set(0, gm.yaw, 0);
          const pop = 0.08 + segReveal * 0.92;
          rig.group.scale.setScalar(pop);
          gm.segWorldPositions[s].set(sx, sy, sz);
        }

        // Staggered magnetic levitation of all 56~70 building ruin chunks onto carapace sockets
        for (const ch of gm.chunks) {
          const localT = Math.max(0, Math.min(1, (t - ch.assembleDelay) / Math.max(0.25, 1 - ch.assembleDelay)));
          const localEase = localT * localT * (3 - 2 * localT);
          const sp = gm.segWorldPositions[ch.segIndex];
          const tx = sp.x + rightX * ch.localOffset.x + fwdX * ch.localOffset.z;
          const ty = sp.y + ch.localOffset.y + Math.sin(localEase * Math.PI) * (4.5 + gm.radius * 0.55);
          const tz = sp.z + rightZ * ch.localOffset.x + fwdZ * ch.localOffset.z;

          ch.mesh.position.set(
            ch.startAssemblePos.x + (tx - ch.startAssemblePos.x) * localEase,
            ch.startAssemblePos.y + (ty - ch.startAssemblePos.y) * localEase,
            ch.startAssemblePos.z + (tz - ch.startAssemblePos.z) * localEase
          );
          const targetYaw = gm.yaw + ch.targetLocalRot.y;
          ch.mesh.rotation.set(
            ch.startAssembleRot.x + (ch.targetLocalRot.x - ch.startAssembleRot.x) * localEase,
            ch.startAssembleRot.y + (targetYaw - ch.startAssembleRot.y) * localEase,
            ch.startAssembleRot.z + (ch.targetLocalRot.z - ch.startAssembleRot.z) * localEase
          );
        }

        // Emerge the Kaiju head near completion
        if (ease > 0.72) {
          const hIdx = segCount - 1;
          const hp = gm.segWorldPositions[hIdx];
          const headScale = Math.min(1, (ease - 0.72) / 0.28);
          gm.headGroup.visible = true;
          gm.headGroup.position.set(
            hp.x + fwdX * gm.segmentRigs[hIdx].baseRadiusZ * 0.55,
            hp.y,
            hp.z + fwdZ * gm.segmentRigs[hIdx].baseRadiusZ * 0.55
          );
          gm.headGroup.rotation.set(0, gm.yaw, 0);
          gm.headGroup.scale.setScalar(0.15 + headScale * 0.85);
        }

        if (t >= 1) {
          gm.phase = 'crawling';
          gm.phaseTimer = 0;
          gm.headGroup.visible = true;
          gm.headGroup.scale.setScalar(1);
          for (const rig of gm.segmentRigs) {
            rig.group.visible = true;
            rig.group.scale.setScalar(1);
          }
          this.particles.emitWallDust(new THREE.Vector3(gm.x, gm.y + 2.0, gm.z), 30, 3.4);
          fb.giantMaggotsAssembled++;
        }
      } else {
        // CRAWLING: Heavy Kaiju peristaltic locomotion across the city!
        const dx = playerPos.x - gm.x;
        const dz = playerPos.z - gm.z;
        const distP = Math.hypot(dx, dz);
        if (distP > gm.radius + 7.5) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - gm.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          gm.yaw += diff * Math.min(1, dt * 0.19); // Heavy, colossal turning radius
        }

        const fwdX = Math.sin(gm.yaw);
        const fwdZ = Math.cos(gm.yaw);
        const rightX = Math.cos(gm.yaw);
        const rightZ = -Math.sin(gm.yaw);

        // Peristaltic inching surge
        const inchPulse = 0.55 + 0.75 * Math.max(0, Math.sin(gm.wigglePhase));
        gm.x += fwdX * gm.speed * inchPulse * dt;
        gm.z += fwdZ * gm.speed * inchPulse * dt;
        const B = CITY_GRID.PLAYABLE_BOUNDS;
        const margin = Math.min(22, gm.length * 0.45);
        gm.x = Math.max(B.minX + margin, Math.min(B.maxX - margin, gm.x));
        gm.z = Math.max(B.minZ + margin, Math.min(B.maxZ - margin, gm.z));
        gm.y = world.getGroundHeight(gm.x, gm.z, gm.y);

        const segCount = gm.segmentRigs.length;
        const segYaws: number[] = new Array(segCount);
        const segRolls: number[] = new Array(segCount);

        for (let s = 0; s < segCount; s++) {
          const rig = gm.segmentRigs[s];
          const u = s / (segCount - 1) - 0.5;
          // Peristaltic contraction wave traveling tail -> head
          const periWave = Math.sin(gm.wigglePhase * 1.35 - s * 0.52);
          const periPulse = Math.max(0, periWave);
          const latWave = Math.sin(gm.wigglePhase * 0.82 - s * 0.44);

          // Axial bunching & vertical hump during peristaltic contraction
          const axialShift = Math.cos(gm.wigglePhase * 1.35 - s * 0.52) * (gm.length / segCount) * 0.16;
          const distAlong = u * gm.length + axialShift;
          const lat = latWave * gm.radius * 0.24;
          const hump = periPulse * rig.baseRadiusY * 0.22;

          const sx = gm.x + fwdX * distAlong + rightX * lat;
          const sz = gm.z + fwdZ * distAlong + rightZ * lat;
          const segGround = world.getGroundHeight(sx, sz, gm.y);
          const sy = segGround + rig.baseRadiusY * 0.8 + hump;

          const segYaw = gm.yaw + latWave * 0.14;
          const segRoll = latWave * 0.08;
          segYaws[s] = segYaw;
          segRolls[s] = segRoll;

          gm.segWorldPositions[s].set(sx, sy, sz);
          rig.group.position.set(sx, sy, sz);
          rig.group.rotation.set(0, segYaw, segRoll);

          // Radial bulge & axial squeeze on body segment
          const radialMult = 1.0 + periWave * 0.095;
          const axialMult = 1.0 - periWave * 0.08;
          rig.group.scale.set(radialMult, 1.0 + periPulse * 0.08, axialMult);

          // Animate ventral stubby prolegs / rubble-crushing pads
          if (rig.leftLeg && rig.rightLeg) {
            const stepL = Math.sin(gm.wigglePhase * 1.35 - s * 0.52);
            const stepR = Math.sin(gm.wigglePhase * 1.35 - s * 0.52 + 0.55);
            rig.leftLeg.rotation.x = stepL * 0.32;
            rig.rightLeg.rotation.x = stepR * 0.32;
          }
        }

        // Heavy ground-crushing dust plumes beneath the crawling Kaiju belly
        gm.dustTick -= dt;
        if (gm.dustTick <= 0) {
          gm.dustTick = 0.17;
          const pickA = Math.floor(Math.random() * segCount);
          const pickB = (pickA + Math.floor(segCount * 0.5)) % segCount;
          for (const idx of [pickA, pickB]) {
            const sp = gm.segWorldPositions[idx];
            const sr = gm.segRadii[idx];
            const side = Math.random() > 0.5 ? 1 : -1;
            this.particles.emitWallDust(
              new THREE.Vector3(sp.x + rightX * side * sr * 0.65, gm.y + 0.35, sp.z + rightZ * side * sr * 0.65),
              5,
              2.2
            );
          }
        }

        // Lock all 56~70 architectural ruin armor pieces onto their flexing segments
        for (const ch of gm.chunks) {
          const s = ch.segIndex;
          const sp = gm.segWorldPositions[s];
          const syaw = segYaws[s];
          const sFwdX = Math.sin(syaw);
          const sFwdZ = Math.cos(syaw);
          const sRightX = Math.cos(syaw);
          const sRightZ = -Math.sin(syaw);

          ch.mesh.position.set(
            sp.x + sRightX * ch.localOffset.x + sFwdX * ch.localOffset.z,
            sp.y + ch.localOffset.y,
            sp.z + sRightZ * ch.localOffset.x + sFwdZ * ch.localOffset.z
          );
          ch.mesh.rotation.set(
            ch.targetLocalRot.x + Math.sin(gm.wigglePhase * 1.35 - s * 0.52) * 0.06,
            syaw + ch.targetLocalRot.y,
            ch.targetLocalRot.z + segRolls[s]
          );
        }

        // Position & animate the realistic Kaiju mandible head at front-most segment
        const hIdx = segCount - 1;
        const hp = gm.segWorldPositions[hIdx];
        const hYaw = segYaws[hIdx];
        const hFwdX = Math.sin(hYaw);
        const hFwdZ = Math.cos(hYaw);
        const headOffsetFwd = gm.segmentRigs[hIdx].baseRadiusZ * 0.58;
        gm.headGroup.position.set(hp.x + hFwdX * headOffsetFwd, hp.y - 0.15, hp.z + hFwdZ * headOffsetFwd);
        gm.headGroup.rotation.set(Math.sin(gm.wigglePhase * 1.1) * 0.06, hYaw, segRolls[hIdx] * 0.8);

        // Rhythmic asymmetric mandible chomping & scraping
        const chompPhase = gm.wigglePhase * 2.35;
        for (const m of gm.mandibles) {
          const swing = Math.sin(chompPhase + m.phaseOffset) * m.swingAmp * m.sign;
          if (m.axis === 'y') {
            m.pivot.rotation.y = m.baseRotY + swing;
            m.pivot.rotation.x = m.baseRotX + Math.cos(chompPhase + m.phaseOffset) * 0.08;
          } else {
            m.pivot.rotation.x = m.baseRotX + swing;
            m.pivot.rotation.y = m.baseRotY + Math.cos(chompPhase + m.phaseOffset) * 0.07;
          }
        }
        // Dangling elevator steel cables sway with movement
        for (const cab of gm.danglingCables) {
          cab.pivot.rotation.z = Math.sin(gm.wigglePhase * 1.9 + cab.phaseOffset) * cab.swayAmp;
          cab.pivot.rotation.x = Math.cos(gm.wigglePhase * 1.5 + cab.phaseOffset) * cab.swayAmp * 0.6;
        }
      }

      // Progressive Realistic Roasting Visuals (active across assembling & crawling whenever heated)
      if (gm.cookProgress > 0.01) {
        const c = Math.min(1, gm.cookProgress);
        const ember = Math.max(0, (c - 0.42) / 0.58);

        for (let fi = 0; fi < gm.fleshMats.length; fi++) {
          const fm = gm.fleshMats[fi];
          const baseCol = gm.baseFleshColors[fi];
          // Caramelize & char flesh from pale bone-ochre -> rich seared brown -> crispy charred mahogany
          this.tmpRoastColor.copy(baseCol).lerp(this.tmpCharColor, Math.pow(c, 0.85) * 0.88);
          fm.color.copy(this.tmpRoastColor);
          // Rendered grease sheen as it cooks
          fm.roughness = Math.max(0.24, 0.68 - c * 0.42);
          // Restrained hot ember glow only in deep roast phase (no neon cartoon glow!)
          fm.emissive.setRGB(0.55 * ember, 0.15 * ember, 0.02 * ember);
          fm.emissiveIntensity = ember * 0.62;
        }

        for (let si = 0; si < gm.shellMats.length; si++) {
          const sm = gm.shellMats[si];
          const baseCol = gm.baseShellColors[si];
          // Concrete & steel blacken with soot + develop hot reddish glow near cook completion
          this.tmpRoastColor.copy(baseCol).lerp(this.tmpSootColor, c * 0.78);
          sm.color.copy(this.tmpRoastColor);
          sm.emissive.setRGB(0.62 * ember, 0.14 * ember, 0.015 * ember);
          sm.emissiveIntensity = ember * 0.68;
        }

        // Multi-segment billowing white smoke & sizzling embers across the 30m+ body
        gm.charSparkTick -= dt;
        if (gm.charSparkTick <= 0) {
          gm.charSparkTick = Math.max(0.08, 0.28 - c * 0.18);
          const emitCount = c > 0.55 ? 3 : 2;
          const segCount = gm.segWorldPositions.length;
          for (let e = 0; e < emitCount; e++) {
            const sIdx = Math.floor(Math.random() * segCount);
            const sp = gm.segWorldPositions[sIdx];
            const sr = gm.segRadii[sIdx];
            this.particles.emitWhiteSmoke(
              new THREE.Vector3(sp.x, sp.y + sr * 0.65, sp.z),
              4 + Math.floor(c * 5),
              sr * 0.7,
              2.1 + c * 1.1
            );
            if (c > 0.35) {
              this.particles.emitSparks(
                new THREE.Vector3(sp.x, sp.y + sr * 0.35, sp.z),
                4 + Math.floor(c * 6),
                0xff8c1a
              );
            }
          }
        }
      }

      // Fully Roasted -> EXPLODE INTO COLOSSAL SAVORY ROASTED GIANT MEAT (超巨型烤巨蛆肉)!
      if (gm.cookProgress >= 1.0 && gm.phase !== 'shatter') {
        gm.alive = false;
        this.root.remove(gm.group);
        this.giantMaggots.splice(i, 1);

        // Colossal centerpiece giant roasted meat
        this.spawnMeat(gm.x, gm.y + 2.8, gm.z, 'giant', true, [0, 8.8, 0]);

        // Scatter 4 savory regular seared meat chunks along the giant carcass spine
        const segCount = gm.segWorldPositions.length;
        const dropIndices = [
          Math.floor(segCount * 0.2),
          Math.floor(segCount * 0.42),
          Math.floor(segCount * 0.62),
          Math.floor(segCount * 0.82),
        ];
        for (let k = 0; k < dropIndices.length; k++) {
          const sp = gm.segWorldPositions[dropIndices[k]] ?? new THREE.Vector3(gm.x, gm.y + 1.5, gm.z);
          const a = (k / dropIndices.length) * Math.PI * 2 + Math.random() * 0.5;
          this.spawnMeat(sp.x, sp.y + 1.2, sp.z, 'regular', true, [
            Math.cos(a) * 4.5,
            6.2 + Math.random() * 2.0,
            Math.sin(a) * 4.5,
          ]);
          this.particles.emitWhiteSmoke(new THREE.Vector3(sp.x, sp.y + 2.2, sp.z), 16, 2.8, 2.8);
          this.particles.emitSparks(new THREE.Vector3(sp.x, sp.y + 1.8, sp.z), 14, 0xff9f1c);
        }

        this.particles.emitWhiteSmoke(new THREE.Vector3(gm.x, gm.y + 4.0, gm.z), 32, 4.2, 3.2);
        this.particles.emitSacredBurst(new THREE.Vector3(gm.x, gm.y + 3.5, gm.z), 48);
        this.audio.playCookDone();
        this.audio.playSacredAscension();
        fb.giantMaggotsCooked++;
        fb.cookedGiantPositions.push(new THREE.Vector3(gm.x, gm.y, gm.z));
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
