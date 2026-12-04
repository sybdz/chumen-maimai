import * as THREE from 'three';
import type { LoadedAssets } from './AssetLoader';
import type { AudioSynth } from './AudioSynth';
import type { ChaosSystem } from './ChaosSystem';
import type { BuiltCityWorld, DestructibleBuilding } from './CityWorld';
import { CITY_GRID, type DayConfig } from './config';
import type { ParticleSystem } from './ParticleSystem';
import {
  applyTransformerMorph,
  buildTransformerRig,
  type TransformerRig,
} from './TransformerBuilder';

export type VehicleKind = 'sedan' | 'taxi' | 'suv' | 'bus' | 'van';
export type AgentMode =
  | 'car'
  | 'transforming_to_bot'
  | 'transformer'
  | 'transforming_to_car'
  | 'fleeing_car'
  | 'wrecked';

export type { TransformerRig };

export interface TrafficVehicle {
  id: number;
  kind: VehicleKind;
  name: string;
  paintHex: number;
  mode: AgentMode;
  modeTimer: number;
  morphT: number;
  morphSparkStage: number;
  root: THREE.Group;
  carMesh: THREE.Group;
  bot: TransformerRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  targetYaw: number;
  speed: number;
  cruiseSpeed: number;
  halfLen: number;
  halfWid: number;
  steerTimer: number;
  honkCooldown: number;
  hitCooldown: number;
  punchCooldown: number;
  punchAnim: number;
  stunTimer: number;
  flameTimer: number;
  flameCooldown: number;
  walkPhase: number;
  respawnTimer: number;
  // Compatibility helpers for MaggotPhysicsSystem car-punt
  axis: 'x' | 'z';
  dir: 1 | -1;
}

export interface TrafficFlameCone {
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  range: number;
  sourceId: number;
}

export interface TrafficFeedback {
  hitByCar: boolean;
  punchedByBot: boolean;
  launchX: number;
  launchY: number;
  launchZ: number;
  cameraShake: number;
  isHeavyVehicle: boolean;
  shatteredBuildings: DestructibleBuilding[];
  carsWrecked: number;
  transformersActivated: number;
  transformersFled: number;
  transformersExploded: number;
  botAteMeat: boolean;
  botExplodedByBot: boolean;
  explosionCenters: THREE.Vector3[];
  activeBotFlames: TrafficFlameCone[];
}

const VEHICLE_SPECS: Record<
  VehicleKind,
  { halfLen: number; halfWid: number; speed: number; botScale: number; label: string; defaultColor: number }
> = {
  sedan: { halfLen: 2.32, halfWid: 0.96, speed: 29.0, botScale: 1.0, label: '轿车', defaultColor: 0x3a5570 },
  taxi: { halfLen: 2.32, halfWid: 0.96, speed: 34.0, botScale: 1.02, label: '出租车', defaultColor: 0xcfa01c },
  suv: { halfLen: 2.38, halfWid: 1.04, speed: 27.5, botScale: 1.15, label: '越野车', defaultColor: 0x34404d },
  van: { halfLen: 2.82, halfWid: 1.08, speed: 25.0, botScale: 1.25, label: '面包车', defaultColor: 0xcfd5dc },
  bus: { halfLen: 4.75, halfWid: 1.28, speed: 23.0, botScale: 1.65, label: '公交车', defaultColor: 0x225c47 },
};

// Realistic low-saturation automotive factory paint palette
const SEDAN_PALETTE = [0xc8ced6, 0x2c3440, 0x8f2424, 0x2b4c7e, 0xa65d28, 0x245955];

export class TrafficSystem {
  private group = new THREE.Group();
  private assets: LoadedAssets;
  private audio: AudioSynth;
  private particles: ParticleSystem;
  private vehicles: TrafficVehicle[] = [];
  private speedScale = 1.0;

  constructor(scene: THREE.Scene, assets: LoadedAssets, audio: AudioSynth, particles: ParticleSystem) {
    this.assets = assets;
    this.audio = audio;
    this.particles = particles;
    scene.add(this.group);
  }

  public initForDay(dayCfg: DayConfig): void {
    this.clear();
    this.speedScale = dayCfg.carSpeedScale;

    const kindPool: VehicleKind[] = ['sedan', 'taxi', 'suv', 'sedan', 'van', 'taxi', 'bus', 'suv'];
    const count = dayCfg.trafficCount;

    for (let i = 0; i < count; i++) {
      const kind = kindPool[(i * 3 + dayCfg.day) % kindPool.length];
      const sp = VEHICLE_SPECS[kind];
      const carMesh = this.assets.cars[kind].clone(true);
      let paintHex = sp.defaultColor;

      if (kind === 'sedan') {
        paintHex = SEDAN_PALETTE[i % SEDAN_PALETTE.length];
        carMesh.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const mat = o.material as THREE.MeshStandardMaterial;
            if (mat && mat.name && mat.name.includes('CarPaint')) {
              const cloned = mat.clone();
              cloned.color.setHex(paintHex);
              o.material = cloned;
            }
          }
        });
      }

      const root = new THREE.Group();
      root.add(carMesh);

      const hasFlame = i % 5 !== 0; // ~80% of bots carry flamethrowers for chain-explosion chaos
      const bot = buildTransformerRig(paintHex, sp.botScale, hasFlame, kind);
      applyTransformerMorph(bot, 0);
      root.add(bot.root);
      this.group.add(root);

      const pos = this.pickFreeSpawnPos(i);
      const yaw = Math.random() * Math.PI * 2;
      root.position.set(pos.x, 0, pos.z);
      root.rotation.y = yaw;

      this.vehicles.push({
        id: i + 1,
        kind,
        name: sp.label,
        paintHex,
        mode: 'car',
        modeTimer: 0,
        morphT: 0,
        morphSparkStage: 0,
        root,
        carMesh,
        bot,
        x: pos.x,
        y: 0,
        z: pos.z,
        vx: Math.sin(yaw) * sp.speed * 0.6,
        vz: Math.cos(yaw) * sp.speed * 0.6,
        yaw,
        targetYaw: yaw,
        speed: sp.speed * 0.65 * this.speedScale,
        cruiseSpeed: sp.speed * (0.85 + ((i * 17) % 24) * 0.015) * this.speedScale,
        halfLen: sp.halfLen,
        halfWid: sp.halfWid,
        steerTimer: 0.6 + Math.random() * 2.5,
        honkCooldown: 0,
        hitCooldown: 0,
        punchCooldown: 0,
        punchAnim: 0,
        stunTimer: 0,
        flameTimer: 0,
        flameCooldown: 0.5 + Math.random() * 1.4,
        walkPhase: Math.random() * Math.PI * 2,
        respawnTimer: 0,
        axis: 'x',
        dir: 1,
      });
    }
  }

  /** Dynamically pick a spawn position along any N×N CITY_GRID road network within PLAYABLE_BOUNDS */
  private pickFreeSpawnPos(seed: number): { x: number; z: number } {
    const roadXs = CITY_GRID.ROAD_XS;
    const roadZs = CITY_GRID.ROAD_ZS;
    const B = CITY_GRID.PLAYABLE_BOUNDS;
    const margin = 14;
    const minX = B.minX + margin;
    const maxX = B.maxX - margin;
    const minZ = B.minZ + margin;
    const maxZ = B.maxZ - margin;
    const spanX = Math.max(20, maxX - minX);
    const spanZ = Math.max(20, maxZ - minZ);
    const laneJitter = CITY_GRID.ROAD_HALF_W * 1.15;

    for (let attempt = 0; attempt < 16; attempt++) {
      let x: number;
      let z: number;
      if ((seed + attempt) % 2 === 0 && roadZs.length > 0) {
        z = roadZs[(seed + attempt) % roadZs.length] + (Math.random() - 0.5) * laneJitter;
        x = minX + Math.random() * spanX;
      } else if (roadXs.length > 0) {
        x = roadXs[(seed + attempt) % roadXs.length] + (Math.random() - 0.5) * laneJitter;
        z = minZ + Math.random() * spanZ;
      } else {
        x = minX + Math.random() * spanX;
        z = minZ + Math.random() * spanZ;
      }
      x = Math.max(minX, Math.min(maxX, x));
      z = Math.max(minZ, Math.min(maxZ, z));
      if (this.isInsideSafeBuilding(x, z, 6.5)) continue;
      return { x, z };
    }
    return {
      x: (B.minX + B.maxX) * 0.5,
      z: roadZs.length > 0 ? roadZs[0] : (B.minZ + B.maxZ) * 0.5,
    };
  }

  private isInsideSafeBuilding(x: number, z: number, pad: number): boolean {
    const H = CITY_GRID.HOME;
    const M = CITY_GRID.MALL;
    if (x > H.minX - pad && x < H.maxX + pad && z > H.minZ - pad && z < H.maxZ + pad) return true;
    if (x > M.minX - pad && x < M.maxX + pad && z > M.minZ - pad && z < M.maxZ + pad) return true;
    return false;
  }

  public clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.vehicles.length = 0;
  }

  public reset(): void {
    this.clear();
  }

  public getVehicles(): readonly TrafficVehicle[] {
    return this.vehicles;
  }

  public getActiveTransformerCount(): number {
    let n = 0;
    for (const v of this.vehicles) {
      if (v.mode === 'transformer' || v.mode === 'transforming_to_bot') n++;
    }
    return n;
  }

  /** Shatter a car into flying spare parts (tires, doors, engine) */
  private wreckVehicle(v: TrafficVehicle, chaos: ChaosSystem, blastMult = 1.0): void {
    if (v.mode === 'wrecked') return;
    const isHeavy = v.kind === 'bus' || v.kind === 'van';
    chaos.spawnCarWreckParts(v.x, v.y, v.z, v.paintHex, isHeavy, blastMult);
    this.audio.playCarCrash();
    v.mode = 'wrecked';
    v.speed = 0;
    v.vx = 0;
    v.vz = 0;
    v.root.visible = false;
    v.respawnTimer = 4.2 + Math.random() * 2.5;
  }

  /**
   * INSTANT EXPLOSION when ANY Transformer touches fire (Player flamethrower,
   * Rival Transformer flamethrower, lit Stove burner, or chain-reaction blast)!
   */
  public explodeTransformer(
    v: TrafficVehicle,
    chaos: ChaosSystem,
    world: BuiltCityWorld,
    fb: TrafficFeedback,
    byBot = false
  ): void {
    if (v.mode === 'wrecked') return;
    const isHeavy = v.kind === 'bus' || v.kind === 'van';
    const scale = isHeavy ? 1.45 : 1.05;

    v.mode = 'wrecked';
    v.speed = 0;
    v.vx = 0;
    v.vz = 0;
    v.root.visible = false;
    v.respawnTimer = 5.0 + Math.random() * 2.5;

    chaos.spawnExplosion(v.x, v.y, v.z, scale);
    chaos.spawnCarWreckParts(v.x, v.y, v.z, v.paintHex, isHeavy, 1.65);

    fb.transformersExploded++;
    if (byBot) fb.botExplodedByBot = true;
    fb.cameraShake = Math.max(fb.cameraShake, isHeavy ? 0.95 : 0.68);
    fb.explosionCenters.push(new THREE.Vector3(v.x, v.y, v.z));

    // Blast can shatter nearby destructible buildings into Giant Slow Maggots!
    for (let bi = 0; bi < world.destructibleBuildings.length; bi++) {
      const b = world.destructibleBuildings[bi];
      if (!b.intact) continue;
      if (Math.hypot(b.x - v.x, b.z - v.z) < Math.max(b.hx, b.hz) + 7.5 * scale) {
        if (world.destroyBuilding(b)) {
          fb.shatteredBuildings.push(b);
        }
      }
    }

    // CHAIN REACTION! Ignite & detonate neighboring Transformers in blast radius!
    const chainR = 8.2 * scale;
    for (let j = 0; j < this.vehicles.length; j++) {
      const other = this.vehicles[j];
      if (other === v || other.mode === 'wrecked') continue;
      if (
        (other.mode === 'transformer' || other.mode === 'transforming_to_bot') &&
        Math.hypot(other.x - v.x, other.z - v.z) < chainR
      ) {
        this.explodeTransformer(other, chaos, world, fb, true);
      }
    }
  }

  /** Check player's flamethrower cone against active Transformers -> INSTANT BOOM! */
  public applyPlayerFlame(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    coneCos: number,
    chaos: ChaosSystem,
    world: BuiltCityWorld
  ): TrafficFeedback {
    const fb = this.makeEmptyFeedback();
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.mode !== 'transformer' && v.mode !== 'transforming_to_bot') continue;
      const dx = v.x - origin.x;
      const dy = v.y + v.bot.height * 0.45 - origin.y;
      const dz = v.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range + 1.4) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / Math.max(0.01, dist);
      if (dot >= coneCos - 0.08 || dist < 2.2) {
        this.explodeTransformer(v, chaos, world, fb, false);
      }
    }
    return fb;
  }

  private makeEmptyFeedback(): TrafficFeedback {
    return {
      hitByCar: false,
      punchedByBot: false,
      launchX: 0,
      launchY: 0,
      launchZ: 0,
      cameraShake: 0,
      isHeavyVehicle: false,
      shatteredBuildings: [],
      carsWrecked: 0,
      transformersActivated: 0,
      transformersFled: 0,
      transformersExploded: 0,
      botAteMeat: false,
      botExplodedByBot: false,
      explosionCenters: [],
      activeBotFlames: [],
    };
  }

  public update(
    dt: number,
    world: BuiltCityWorld,
    chaos: ChaosSystem,
    playerPos: THREE.Vector3,
    playerIsGiantMaggot: boolean,
    allowChaos = true
  ): TrafficFeedback {
    const fb = this.makeEmptyFeedback();
    const meats = allowChaos ? chaos.getMeats() : [];
    const hasMeat = meats.length > 0;
    const hasMegaMeat = meats.some((m) => m.kind === 'giant' || m.spiced);
    const B = CITY_GRID.PLAYABLE_BOUNDS;
    const cityDiag = Math.hypot(B.maxX - B.minX, B.maxZ - B.minZ);
    const aggroRange = hasMegaMeat ? Math.max(250, cityDiag) : 95;
    let activeBots = this.getActiveTransformerCount();
    const maxBots = 14;
    const giantMaggots = chaos.getGiantMaggots();

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.honkCooldown > 0) v.honkCooldown -= dt;
      if (v.hitCooldown > 0) v.hitCooldown -= dt;
      if (v.punchCooldown > 0) v.punchCooldown -= dt;
      if (v.punchAnim > 0) v.punchAnim = Math.max(0, v.punchAnim - dt * 4.0);
      if (v.stunTimer > 0) v.stunTimer = Math.max(0, v.stunTimer - dt);
      if (v.flameCooldown > 0) v.flameCooldown -= dt;

      // 0. Wrecked -> Respawn fresh maniac driver along the city grid!
      if (v.mode === 'wrecked') {
        v.respawnTimer -= dt;
        if (v.respawnTimer <= 0) {
          const sp = this.pickFreeSpawnPos(v.id + Math.floor(performance.now() * 0.01));
          v.x = sp.x;
          v.z = sp.z;
          v.y = world.getGroundHeight(v.x, v.z, 0.2);
          v.yaw = Math.random() * Math.PI * 2;
          v.targetYaw = v.yaw;
          v.speed = v.cruiseSpeed * 0.7;
          v.mode = 'car';
          v.morphT = 0;
          v.morphSparkStage = 0;
          v.carMesh.visible = true;
          v.carMesh.position.set(0, 0, 0);
          v.carMesh.rotation.set(0, 0, 0);
          v.carMesh.scale.setScalar(1);
          v.bot.root.visible = false;
          v.bot.root.scale.setScalar(1);
          applyTransformerMorph(v.bot, 0);
          v.root.visible = true;
          v.root.position.set(v.x, v.y, v.z);
          v.root.rotation.set(0, v.yaw, 0);
        }
        continue;
      }

      // 1. Check Meat Presence -> Transform into Transformer OR Transform Back & Flee!
      if (hasMeat && (v.mode === 'car' || v.mode === 'fleeing_car') && activeBots < maxBots) {
        const nearest = chaos.findNearestMeat(v.x, v.z, aggroRange);
        if (nearest) {
          v.mode = 'transforming_to_bot';
          v.modeTimer = 0;
          v.morphT = 0;
          v.morphSparkStage = 0;
          activeBots++;
          fb.transformersActivated++;
          this.audio.playTransform(true);
          this.particles.emitSparks(new THREE.Vector3(v.x, v.y + 1.1, v.z), 14, 0xffb347);
        }
      } else if (!hasMeat && (v.mode === 'transformer' || v.mode === 'transforming_to_bot')) {
        v.mode = 'transforming_to_car';
        v.modeTimer = 0;
        v.morphSparkStage = 0;
        v.flameTimer = 0;
        fb.transformersFled++;
        this.audio.playTransform(false);
        this.particles.emitSparks(new THREE.Vector3(v.x, v.y + 1.5, v.z), 12, 0xffd27d);
      }

      // 2. Staged Mechanical Transformation Animations (Car <-> Mech via morphT)
      if (v.mode === 'transforming_to_bot') {
        v.modeTimer += dt;
        const duration = 0.62;
        const t = Math.min(1, v.modeTimer / duration);
        v.morphT = t;

        // Car body lifts & collapses inward during stage 1 as endoskeleton & chassis unfold
        v.carMesh.visible = t < 0.46;
        if (v.carMesh.visible) {
          const ct = t / 0.46;
          v.carMesh.position.y = ct * 0.48 * v.bot.scale;
          v.carMesh.rotation.x = -ct * 0.24;
          v.carMesh.scale.set(1 - ct * 0.32, 1 + ct * 0.35, 1 - ct * 0.55);
        }

        // Articulated Transformer rig emerges early and unfolds mechanically stage-by-stage
        v.bot.root.visible = t > 0.05;
        const emergeScale = THREE.MathUtils.clamp((t - 0.05) / 0.22, 0.32, 1.0);
        v.bot.root.scale.setScalar(emergeScale);
        applyTransformerMorph(v.bot, t);

        // Emit metallic lock-in sparks at key mechanical assembly beats
        if (v.morphSparkStage === 0 && t >= 0.36) {
          v.morphSparkStage = 1;
          this.particles.emitSparks(new THREE.Vector3(v.x, v.y + 1.4 * v.bot.scale, v.z), 10, 0xffa940);
        } else if (v.morphSparkStage === 1 && t >= 0.74) {
          v.morphSparkStage = 2;
          this.particles.emitSparks(new THREE.Vector3(v.x, v.y + 2.3 * v.bot.scale, v.z), 12, 0xffd27d);
        }

        // Smooth deceleration while transforming
        v.speed *= Math.max(0, 1 - dt * 5.5);
        v.x = Math.max(B.minX + 2, Math.min(B.maxX - 2, v.x + Math.sin(v.yaw) * v.speed * dt));
        v.z = Math.max(B.minZ + 2, Math.min(B.maxZ - 2, v.z + Math.cos(v.yaw) * v.speed * dt));
        v.root.position.set(v.x, v.y, v.z);

        if (t >= 1) {
          v.mode = 'transformer';
          v.morphT = 1;
          v.carMesh.visible = false;
          v.carMesh.position.set(0, 0, 0);
          v.carMesh.rotation.set(0, 0, 0);
          v.carMesh.scale.setScalar(1);
          v.bot.root.visible = true;
          v.bot.root.scale.setScalar(1);
          applyTransformerMorph(v.bot, 1);
          v.speed = 0;
        }
        continue;
      }

      if (v.mode === 'transforming_to_car') {
        v.modeTimer += dt;
        const duration = 0.48;
        const t = Math.min(1, v.modeTimer / duration);
        const revMorph = Math.max(0, 1 - t);
        v.morphT = revMorph;

        // Fold head, arms, door wings & legs back into compact chassis
        v.bot.root.visible = t < 0.86;
        if (v.bot.root.visible) {
          const shrinkScale = t > 0.65 ? THREE.MathUtils.lerp(1, 0.35, (t - 0.65) / 0.21) : 1;
          v.bot.root.scale.setScalar(shrinkScale);
          applyTransformerMorph(v.bot, revMorph);
        }

        // Car shell re-locks around folded chassis in final half
        v.carMesh.visible = t > 0.46;
        if (v.carMesh.visible) {
          const ct = (t - 0.46) / 0.54;
          v.carMesh.position.y = (1 - ct) * 0.42 * v.bot.scale;
          v.carMesh.rotation.x = -(1 - ct) * 0.2;
          v.carMesh.scale.set(0.7 + ct * 0.3, 1.28 - ct * 0.28, 0.52 + ct * 0.48);
        }

        if (v.morphSparkStage === 0 && t >= 0.52) {
          v.morphSparkStage = 1;
          this.particles.emitSparks(new THREE.Vector3(v.x, v.y + 1.2 * v.bot.scale, v.z), 10, 0xffb347);
        }

        if (t >= 1) {
          v.mode = 'fleeing_car';
          v.modeTimer = 4.5; // 4.5 seconds of turbo escape
          v.morphT = 0;
          v.bot.root.visible = false;
          v.bot.root.scale.setScalar(1);
          applyTransformerMorph(v.bot, 0);
          v.carMesh.visible = true;
          v.carMesh.position.set(0, 0, 0);
          v.carMesh.rotation.set(0, 0, 0);
          v.carMesh.scale.setScalar(1);
          // Point radially AWAY from player for glorious "火速逃离"!
          const awayYaw = Math.atan2(v.x - playerPos.x, v.z - playerPos.z) + (Math.random() - 0.5) * 0.5;
          v.yaw = awayYaw;
          v.targetYaw = awayYaw;
          v.speed = v.cruiseSpeed * 1.95;
          this.audio.playCarHorn(v.kind === 'bus' || v.kind === 'van');
        }
        continue;
      }

      // 3. TRANSFORMER MODE: Brawl Player & Other Bots, Shoot Flamethrowers, Eat Maggot Meat!
      if (v.mode === 'transformer') {
        // Check if stepping onto a lit stove burner -> INSTANT EXPLOSION!
        if (chaos.isTouchingLitStove(v.x, v.z, 1.55)) {
          this.explodeTransformer(v, chaos, world, fb, true);
          continue;
        }

        const meat = chaos.findNearestMeat(v.x, v.z, Math.max(280, cityDiag));
        if (!meat) continue;

        const distMeat = Math.hypot(meat.x - v.x, meat.z - v.z);
        const distPlayer = Math.hypot(playerPos.x - v.x, playerPos.z - v.z);

        // Find nearest rival Transformer competing nearby!
        let rival: TrafficVehicle | null = null;
        let rivalDist = 13.5;
        for (let j = 0; j < this.vehicles.length; j++) {
          const o = this.vehicles[j];
          if (o === v || o.mode !== 'transformer') continue;
          const d = Math.hypot(o.x - v.x, o.z - v.z);
          if (d < rivalDist) {
            rivalDist = d;
            rival = o;
          }
        }

        // Pick immediate target: brawl player if protecting meat, brawl rival bot, or rush meat!
        let aimX = meat.x;
        let aimZ = meat.z;
        const playerNearMeat = Math.hypot(playerPos.x - meat.x, playerPos.z - meat.z) < 9.0;

        if (distPlayer < 7.5 && playerNearMeat && distMeat > 2.4) {
          aimX = playerPos.x;
          aimZ = playerPos.z;
        } else if (rival && rivalDist < 6.0 && distMeat > 2.6) {
          aimX = rival.x;
          aimZ = rival.z;
        }

        const desiredYaw = Math.atan2(aimX - v.x, aimZ - v.z);
        let yDiff = desiredYaw - v.yaw;
        while (yDiff > Math.PI) yDiff -= Math.PI * 2;
        while (yDiff < -Math.PI) yDiff += Math.PI * 2;
        v.yaw += yDiff * Math.min(1, dt * 6.5);

        const moveSpd = v.stunTimer > 0 ? 1.5 : (v.kind === 'bus' ? 9.5 : 12.2) * this.speedScale;
        if (v.stunTimer <= 0) {
          v.vx = Math.sin(v.yaw) * moveSpd;
          v.vz = Math.cos(v.yaw) * moveSpd;
        } else {
          v.vx *= Math.max(0, 1 - dt * 5);
          v.vz *= Math.max(0, 1 - dt * 5);
        }

        const nextX = Math.max(B.minX + 2, Math.min(B.maxX - 2, v.x + v.vx * dt));
        const nextZ = Math.max(B.minZ + 2, Math.min(B.maxZ - 2, v.z + v.vz * dt));
        if (!this.isInsideSafeBuilding(nextX, nextZ, 1.5)) {
          v.x = nextX;
          v.z = nextZ;
        }
        v.y = world.getGroundHeight(v.x, v.z, v.y);
        v.root.position.set(v.x, v.y, v.z);
        v.root.rotation.set(0, v.yaw, 0);

        // Heavy stomping articulated mech walk + knee bend + wing vibration + punching!
        v.walkPhase += dt * (v.stunTimer > 0 ? 2 : 9.2);
        const s = v.bot.scale;
        const legSwing = Math.sin(v.walkPhase) * 0.62;
        const bounce = Math.abs(Math.sin(v.walkPhase));

        v.bot.legL.rotation.x = legSwing;
        v.bot.legR.rotation.x = -legSwing;
        v.bot.shinL.rotation.x = Math.max(0, -legSwing * 0.68);
        v.bot.shinR.rotation.x = Math.max(0, legSwing * 0.68);

        v.bot.pelvis.position.y = v.bot.basePelvisY + bounce * 0.1 * s;
        v.bot.pelvis.rotation.z = Math.sin(v.walkPhase) * 0.045;
        v.bot.torso.position.y = v.bot.baseTorsoY + bounce * 0.13 * s;
        v.bot.torso.rotation.x = 0.06 + (v.stunTimer > 0 ? -0.18 : 0);
        v.bot.torso.rotation.y = Math.sin(v.walkPhase) * 0.08 + v.punchAnim * 0.25;

        // Subtle mechanical flutter on car-door wings
        const wingJitter = bounce * 0.07;
        v.bot.doorWingL.rotation.y = v.bot.wingBaseYaw + wingJitter;
        v.bot.doorWingR.rotation.y = -v.bot.wingBaseYaw - wingJitter;

        // Articulated arms & forearms
        v.bot.armL.rotation.x = -legSwing * 0.65 - v.punchAnim * 1.35;
        v.bot.forearmL.rotation.x = -0.36 - v.punchAnim * 0.45;
        if (v.flameTimer > 0) {
          v.bot.armR.rotation.x = -1.45;
          v.bot.forearmR.rotation.x = -0.12;
        } else {
          v.bot.armR.rotation.x = legSwing * 0.65 - v.punchAnim * 1.55;
          v.bot.forearmR.rotation.x = -0.36 - v.punchAnim * 0.45;
        }

        // EAT MEAT if close enough!
        if (distMeat < 2.4 && v.stunTimer <= 0) {
          chaos.consumeMeat(meat);
          this.audio.playEatSnack();
          this.particles.emitSparks(new THREE.Vector3(meat.x, meat.y + 0.6, meat.z), 14, 0xfbbf24);
          fb.botAteMeat = true;
          v.punchAnim = 0.6;
        }

        // PUNCH PLAYER if close!
        if (distPlayer < 3.4 && v.punchCooldown <= 0 && v.stunTimer <= 0) {
          v.punchCooldown = 1.25;
          v.punchAnim = 1.0;
          this.audio.playMechPunch();
          this.particles.emitSparks(new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z), 16);
          if (playerIsGiantMaggot) {
            // Player is SUPER INVINCIBLE GIANT MAGGOT — Transformer bounces off stunned!
            const rx = (v.x - playerPos.x) / Math.max(0.1, distPlayer);
            const rz = (v.z - playerPos.z) / Math.max(0.1, distPlayer);
            v.vx = rx * 14;
            v.vz = rz * 14;
            v.stunTimer = 1.1;
          } else {
            const nx = (playerPos.x - v.x) / Math.max(0.1, distPlayer);
            const nz = (playerPos.z - v.z) / Math.max(0.1, distPlayer);
            fb.punchedByBot = true;
            fb.launchX += nx * 16.5;
            fb.launchZ += nz * 16.5;
            fb.launchY = Math.max(fb.launchY, 8.5);
            fb.cameraShake = Math.max(fb.cameraShake, 0.55);
          }
        }

        // PUNCH RIVAL TRANSFORMER!
        if (rival && rivalDist < 3.7 && v.punchCooldown <= 0 && v.stunTimer <= 0) {
          v.punchCooldown = 1.1;
          v.punchAnim = 1.0;
          this.audio.playMechPunch();
          const nx = (rival.x - v.x) / Math.max(0.1, rivalDist);
          const nz = (rival.z - v.z) / Math.max(0.1, rivalDist);
          rival.vx = nx * 13;
          rival.vz = nz * 13;
          rival.stunTimer = 0.65;
          this.particles.emitSparks(new THREE.Vector3((v.x + rival.x) * 0.5, v.y + 2.0, (v.z + rival.z) * 0.5), 18);
        }

        // FLAMETHROWER BRAWL! Armed Transformers spray fire at rivals (causing hilarious chain explosions!)
        if (v.bot.hasFlamethrower && v.stunTimer <= 0) {
          if (v.flameTimer <= 0 && v.flameCooldown <= 0) {
            const hasFireTarget =
              (rival && rivalDist < 10.5 && rivalDist > 2.2) ||
              (distPlayer < 9.5 && playerNearMeat);
            if (hasFireTarget) {
              v.flameTimer = 0.85 + Math.random() * 0.55;
              v.flameCooldown = 2.4 + Math.random() * 2.0;
            }
          }
          if (v.flameTimer > 0) {
            v.flameTimer -= dt;
            const nozzleWorld = new THREE.Vector3();
            v.bot.nozzleTip.getWorldPosition(nozzleWorld);
            const fDir = new THREE.Vector3(Math.sin(v.yaw), -0.1, Math.cos(v.yaw)).normalize();
            this.particles.emitFlameJet(nozzleWorld, fDir, 4, 15.0, 1.1);
            this.audio.playFlameJet();

            const cone: TrafficFlameCone = {
              origin: nozzleWorld,
              dir: fDir,
              range: 8.6,
              sourceId: v.id,
            };
            fb.activeBotFlames.push(cone);

            // Check if this Transformer's flamethrower torched ANY OTHER Transformer -> INSTANT BOOM!!
            for (let j = 0; j < this.vehicles.length; j++) {
              const other = this.vehicles[j];
              if (other === v || (other.mode !== 'transformer' && other.mode !== 'transforming_to_bot')) continue;
              const ox = other.x - nozzleWorld.x;
              const oy = other.y + other.bot.height * 0.45 - nozzleWorld.y;
              const oz = other.z - nozzleWorld.z;
              const od = Math.hypot(ox, oy, oz);
              if (od < cone.range) {
                const dot = (ox * fDir.x + oy * fDir.y + oz * fDir.z) / Math.max(0.01, od);
                if (dot > 0.82) {
                  this.explodeTransformer(other, chaos, world, fb, true);
                  if (v.mode !== 'transformer') break;
                }
              }
            }
          }
        }
        continue;
      }

      // 4. FREE-ROAM CAR & TURBO FLEEING CAR MODES (DRIVE IN ANY DIRECTION! NO TRAFFIC LIGHTS!)
      const isFleeing = v.mode === 'fleeing_car';
      if (isFleeing) {
        v.modeTimer -= dt;
        if (Math.random() < 0.65) {
          const tail = new THREE.Vector3(
            v.x - Math.sin(v.yaw) * (v.halfLen + 0.3),
            v.y + 0.5,
            v.z - Math.cos(v.yaw) * (v.halfLen + 0.3)
          );
          const backDir = new THREE.Vector3(-Math.sin(v.yaw), 0.15, -Math.cos(v.yaw));
          this.particles.emitFlameJet(tail, backDir, 2, 7.5, 0.7);
        }
        if (v.modeTimer <= 0) {
          v.mode = 'car';
        }
      } else {
        v.steerTimer -= dt;
        if (v.steerTimer <= 0) {
          v.steerTimer = 1.1 + Math.random() * 2.6;
          const roll = Math.random();
          if (roll < 0.35 && allowChaos && world.destructibleBuildings.length > 0) {
            const intactList = world.destructibleBuildings.filter(
              (b) => b.intact && Math.hypot(b.x - v.x, b.z - v.z) < 72
            );
            if (intactList.length > 0) {
              const targetB = intactList[Math.floor(Math.random() * intactList.length)];
              v.targetYaw = Math.atan2(targetB.x - v.x, targetB.z - v.z) + (Math.random() - 0.5) * 0.28;
            } else {
              v.targetYaw = Math.random() * Math.PI * 2;
            }
          } else if (roll < 0.8) {
            v.targetYaw = v.yaw + (Math.random() - 0.5) * Math.PI * 1.4;
          } else {
            v.targetYaw = Math.random() * Math.PI * 2;
          }
        }
      }

      // Keep inside playable city bounds smoothly (fully dynamic with PLAYABLE_BOUNDS)
      if (v.x < B.minX + 10) v.targetYaw = Math.PI * 0.5 + (Math.random() - 0.5) * 0.7;
      else if (v.x > B.maxX - 10) v.targetYaw = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.7;
      if (v.z < B.minZ + 10) v.targetYaw = (Math.random() - 0.5) * 0.7;
      else if (v.z > B.maxZ - 10) v.targetYaw = Math.PI + (Math.random() - 0.5) * 0.7;

      let yawDiff = v.targetYaw - v.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      v.yaw += yawDiff * Math.min(1, dt * (isFleeing ? 3.5 : 2.6));

      const targetSpd = isFleeing ? v.cruiseSpeed * 2.05 : v.cruiseSpeed;
      v.speed += (targetSpd - v.speed) * Math.min(1, dt * 3.2);

      const prevX = v.x;
      const prevZ = v.z;
      v.vx = Math.sin(v.yaw) * v.speed;
      v.vz = Math.cos(v.yaw) * v.speed;
      v.x += v.vx * dt;
      v.z += v.vz * dt;
      v.y = world.getGroundHeight(v.x, v.z, 0.2);

      // Update axis/dir hints for maggot punting
      if (Math.abs(v.vx) >= Math.abs(v.vz)) {
        v.axis = 'x';
        v.dir = v.vx >= 0 ? 1 : -1;
      } else {
        v.axis = 'z';
        v.dir = v.vz >= 0 ? 1 : -1;
      }

      // Protect Player's Home & Mall interiors (cars bounce off Home/Mall walls!)
      if (this.isInsideSafeBuilding(v.x, v.z, v.halfWid + 0.8)) {
        v.x = prevX;
        v.z = prevZ;
        v.yaw += Math.PI * 0.75 + (Math.random() - 0.5) * 0.6;
        v.targetYaw = v.yaw;
        v.speed *= 0.5;
      }

      v.root.position.set(v.x, v.y, v.z);
      v.root.rotation.set(0, v.yaw, 0);

      // 5. CAR vs DESTRUCTIBLE BUILDING -> SMASH BUILDING TO PIECES + WRECK CAR!
      if (allowChaos) {
        let wreckedThisFrame = false;
        for (let bi = 0; bi < world.destructibleBuildings.length; bi++) {
          const b = world.destructibleBuildings[bi];
          if (!b.intact) continue;
          if (
            Math.abs(v.x - b.x) < b.hx + v.halfLen * 0.72 &&
            Math.abs(v.z - b.z) < b.hz + v.halfLen * 0.72
          ) {
            if (v.speed > 13.5) {
              if (world.destroyBuilding(b)) {
                fb.shatteredBuildings.push(b);
                fb.cameraShake = Math.max(
                  fb.cameraShake,
                  Math.hypot(b.x - playerPos.x, b.z - playerPos.z) < 42 ? 0.75 : 0.22
                );
              }
              this.wreckVehicle(v, chaos, 1.35);
              fb.carsWrecked++;
              wreckedThisFrame = true;
            } else {
              v.x = prevX;
              v.z = prevZ;
              v.yaw += Math.PI * 0.85;
              v.targetYaw = v.yaw;
            }
            break;
          }
        }
        if (wreckedThisFrame) continue;

        // 6. CAR vs GIANT BUILDING MAGGOT -> Car shatters itself against the Kaiju Maggot!
        for (let gi = 0; gi < giantMaggots.length; gi++) {
          const gm = giantMaggots[gi];
          if (!gm.alive || gm.phase !== 'crawling') continue;
          if (Math.hypot(v.x - gm.x, v.z - gm.z) < gm.radius + v.halfLen * 0.8) {
            this.wreckVehicle(v, chaos, 1.15);
            fb.carsWrecked++;
            wreckedThisFrame = true;
            break;
          }
        }
        if (wreckedThisFrame) continue;

        // 7. CAR vs CAR HIGH-SPEED COLLISION -> SHATTER THEMSELVES APART!
        for (let j = i + 1; j < this.vehicles.length; j++) {
          const o = this.vehicles[j];
          if (o.mode !== 'car' && o.mode !== 'fleeing_car') continue;
          const d = Math.hypot(v.x - o.x, v.z - o.z);
          const minD = (v.halfLen + o.halfLen) * 0.62;
          if (d < minD) {
            const relSpd = Math.hypot(v.vx - o.vx, v.vz - o.vz);
            if (relSpd > 16.0) {
              this.wreckVehicle(v, chaos, 1.2);
              this.wreckVehicle(o, chaos, 1.2);
              fb.carsWrecked += 2;
              wreckedThisFrame = true;
              break;
            } else {
              const inv = d > 0.01 ? 1 / d : 1;
              const nx = (v.x - o.x) * inv;
              const nz = (v.z - o.z) * inv;
              v.x += nx * 0.6;
              v.z += nz * 0.6;
              o.x -= nx * 0.6;
              o.z -= nz * 0.6;
            }
          }
        }
        if (wreckedThisFrame) continue;
      }

      // 8. CAR vs PLAYER COLLISION (Invincible Giant Maggot shatters cars; Human goes flying!)
      const pRad = playerIsGiantMaggot ? 1.85 : 0.48;
      if (playerPos.y < v.y + 2.2) {
        const dx = playerPos.x - v.x;
        const dz = playerPos.z - v.z;
        const dist = Math.hypot(dx, dz);
        const hitR = v.halfLen * 0.78 + pRad;

        if (dist < hitR + 6.0 && v.speed > 8 && v.honkCooldown <= 0 && !playerIsGiantMaggot) {
          v.honkCooldown = 1.6;
          this.audio.playCarHorn(v.kind === 'bus' || v.kind === 'van');
        }

        if (dist < hitR && v.hitCooldown <= 0) {
          if (playerIsGiantMaggot) {
            this.wreckVehicle(v, chaos, 1.55);
            fb.carsWrecked++;
            fb.cameraShake = Math.max(fb.cameraShake, 0.38);
          } else if (v.speed > 3.0) {
            v.hitCooldown = 0.95;
            const isHeavy = v.kind === 'bus' || v.kind === 'van';
            const horizLaunch = Math.min(36.0, (isHeavy ? 17.0 : 13.5) + v.speed * 0.55);
            const upLaunch = Math.min(19.0, (isHeavy ? 14.0 : 11.0) + v.speed * 0.22);
            const dirX = Math.sin(v.yaw);
            const dirZ = Math.cos(v.yaw);

            fb.hitByCar = true;
            fb.isHeavyVehicle = isHeavy;
            fb.launchX += dirX * horizLaunch + (Math.random() - 0.5) * 6;
            fb.launchZ += dirZ * horizLaunch + (Math.random() - 0.5) * 6;
            fb.launchY = Math.max(fb.launchY, upLaunch);
            fb.cameraShake = Math.max(fb.cameraShake, isHeavy ? 0.9 : 0.72);
            this.audio.playCarCrash();
          }
        }
      }
    }

    return fb;
  }
}
