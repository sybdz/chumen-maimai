import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import type { LoadedAssets } from './AssetLoader';
import type { AudioSynth } from './AudioSynth';
import type { BuiltCityWorld, ColliderBox } from './CityWorld';
import { CITY_GRID, type DayConfig, GAME_CONSTANTS, type MaggotType } from './config';
import type { ParticleSystem } from './ParticleSystem';
import type { TrafficVehicle } from './TrafficSystem';
import { patchWormMaterial, type WormShaderUniforms } from './WormShader';

interface PendingTelegraph {
  type: MaggotType;
  x: number;
  y: number;
  z: number;
  elapsed: number;
  duration: number;
  ringMesh: THREE.Mesh;
  domeMesh: THREE.Mesh;
}

interface MaggotEntity {
  id: number;
  type: MaggotType;
  alive: boolean;
  captured: boolean;
  orbitAngle: number;
  orbitRadius: number;
  orbitHeight: number;
  burnProgress: number;
  body: CANNON.Body;
  bodyInWorld: boolean;
  radius: number;
  stompRadius: number;
  baseScale: number;
  scale: number;
  phase: number;
  wiggleSpeed: number;
  wiggleAmp: number;
  pulse: number;
  age: number;
  hopTimer: number;
  hitCooldown: number;
  yaw: number;
  // Used when orbiting player in captured state
  cx: number;
  cy: number;
  cz: number;
}

interface SplatDecal {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  targetScale: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  isStickyGoo: boolean;
  isToxicCloud: boolean;
  effectRadius: number;
  particleTick: number;
}

interface TypePool {
  meshes: THREE.InstancedMesh[];
  paramAttr: THREE.InstancedBufferAttribute;
  paramArray: Float32Array;
  maxCount: number;
  activeList: MaggotEntity[];
}

export interface MaggotUpdateResult {
  stompedCount: number;
  coinsEarned: number;
  stinkHungerDrain: number;
  inStickyGoo: boolean;
  jumperHitKnockX: number;
  jumperHitKnockZ: number;
  cameraShake: number;
  stompTypes: MaggotType[];
  newlyCaptured: number;
}

const MAGGOT_TYPES: MaggotType[] = ['basic', 'fat', 'jumper', 'stink'];

export class MaggotPhysicsSystem {
  private scene: THREE.Scene;
  private audio: AudioSynth;
  private particles: ParticleSystem;
  private uniforms: WormShaderUniforms = { uTime: { value: 0 } };

  private physWorld: CANNON.World;
  private maggotMat: CANNON.Material;
  private worldMat: CANNON.Material;
  private staticBodies: CANNON.Body[] = [];
  private colliderBodyMap = new Map<ColliderBox, CANNON.Body>();

  private pools: Record<MaggotType, TypePool>;
  private activeMaggots: MaggotEntity[] = [];
  private nextId = 1;

  private pendingSpawns: PendingTelegraph[] = [];
  private telegraphRingGeo: THREE.RingGeometry;
  private telegraphDomeGeo: THREE.SphereGeometry;
  private telegraphRingMat: THREE.MeshBasicMaterial;
  private telegraphDomeMat: THREE.MeshStandardMaterial;

  private stinkRings: THREE.Mesh[] = [];
  private splatPool: SplatDecal[] = [];
  private splatCursor = 0;

  private walkDistAccum = 0;
  public totalStompedToday = 0;

  private dummyPos = new THREE.Vector3();
  private dummyQuat = new THREE.Quaternion();
  private dummyScale = new THREE.Vector3();
  private dummyMat = new THREE.Matrix4();
  private uprightQuat = new THREE.Quaternion();
  private yAxis = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, assets: LoadedAssets, audio: AudioSynth, particles: ParticleSystem) {
    this.scene = scene;
    this.audio = audio;
    this.particles = particles;

    this.physWorld = new CANNON.World();
    this.physWorld.gravity.set(0, -18.5, 0);
    this.physWorld.broadphase = new CANNON.SAPBroadphase(this.physWorld);
    this.physWorld.allowSleep = false;

    this.maggotMat = new CANNON.Material('maggot');
    this.worldMat = new CANNON.Material('world');

    this.physWorld.addContactMaterial(
      new CANNON.ContactMaterial(this.worldMat, this.maggotMat, {
        friction: 0.52,
        restitution: 0.28,
      })
    );
    this.physWorld.addContactMaterial(
      new CANNON.ContactMaterial(this.maggotMat, this.maggotMat, {
        friction: 0.35,
        restitution: 0.38,
      })
    );

    const groundBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      material: this.worldMat,
    });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.physWorld.addBody(groundBody);

    const pulseColors: Record<MaggotType, number> = {
      basic: 0xff9f1c,
      fat: 0xff7b00,
      jumper: 0xffd24c,
      stink: 0x62f238,
    };
    const poolCaps: Record<MaggotType, number> = {
      basic: 160,
      fat: 60,
      jumper: 60,
      stink: 50,
    };

    const poolsObj = {} as Record<MaggotType, TypePool>;
    for (const t of MAGGOT_TYPES) {
      const maxCount = poolCaps[t];
      const parts = assets.maggots[t];
      const paramArray = new Float32Array(maxCount * 4);
      const paramAttr = new THREE.InstancedBufferAttribute(paramArray, 4);
      paramAttr.setUsage(THREE.DynamicDrawUsage);

      const meshes: THREE.InstancedMesh[] = [];
      for (const part of parts) {
        const geo = part.geometry.clone();
        geo.setAttribute('aWormParams', paramAttr);
        const mat = patchWormMaterial(part.material, this.uniforms, {
          lengthScale: part.lengthSpan,
          emissivePulseColor: new THREE.Color(pulseColors[t]),
        });
        const inst = new THREE.InstancedMesh(geo, mat, maxCount);
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        inst.frustumCulled = false;
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.count = 0;
        scene.add(inst);
        meshes.push(inst);
      }

      poolsObj[t] = { meshes, paramAttr, paramArray, maxCount, activeList: [] };
    }
    this.pools = poolsObj;

    this.telegraphRingGeo = new THREE.RingGeometry(0.18, 0.38, 20);
    this.telegraphDomeGeo = new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.telegraphRingMat = new THREE.MeshBasicMaterial({
      color: 0xd9c28a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.telegraphDomeMat = new THREE.MeshStandardMaterial({
      color: 0xeae1c0,
      roughness: 0.3,
      transparent: true,
      opacity: 0.78,
    });

    const auraGeo = new THREE.RingGeometry(2.65, 2.95, 32);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x56e034,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 16; i++) {
      const ring = new THREE.Mesh(auraGeo, auraMat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      scene.add(ring);
      this.stinkRings.push(ring);
    }

    const splatTex = this.createSplatTexture();
    const splatGeo = new THREE.PlaneGeometry(1.0, 1.0);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshStandardMaterial({
        map: splatTex,
        color: 0xe6dfb8,
        roughness: 0.12,
        metalness: 0.06,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(splatGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.splatPool.push({
        mesh,
        age: 0,
        life: 14,
        targetScale: 1,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        isStickyGoo: false,
        isToxicCloud: false,
        effectRadius: 0,
        particleTick: 0,
      });
    }
  }

  private createSplatTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 64, 30, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.2;
      const dist = 24 + (i % 3) * 10;
      const r = 9 + (i % 4) * 3.5;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * dist, 64 + Math.sin(a) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.5;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50, 4 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public syncStaticWorld(world: BuiltCityWorld): void {
    for (const b of this.staticBodies) {
      this.physWorld.removeBody(b);
    }
    this.staticBodies.length = 0;
    this.colliderBodyMap.clear();

    for (const s of world.sidewalkSlabs) {
      const hx = (s.maxX - s.minX) * 0.5;
      const hy = (s.maxY - s.minY) * 0.5;
      const hz = (s.maxZ - s.minZ) * 0.5;
      const body = new CANNON.Body({
        type: CANNON.Body.STATIC,
        material: this.worldMat,
        position: new CANNON.Vec3((s.minX + s.maxX) * 0.5, (s.minY + s.maxY) * 0.5, (s.minZ + s.maxZ) * 0.5),
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
      this.physWorld.addBody(body);
      this.staticBodies.push(body);
    }

    for (const c of world.colliders) {
      if (c.physicsStatic === false || c.disabled) continue;
      if (c.minY > 7.6 || c.maxY < 0.25) continue;
      const hx = Math.max(0.05, (c.maxX - c.minX) * 0.5);
      const hy = Math.max(0.06, (c.maxY - c.minY) * 0.5);
      const hz = Math.max(0.05, (c.maxZ - c.minZ) * 0.5);
      const body = new CANNON.Body({
        type: CANNON.Body.STATIC,
        material: this.worldMat,
        position: new CANNON.Vec3((c.minX + c.maxX) * 0.5, (c.minY + c.maxY) * 0.5, (c.minZ + c.maxZ) * 0.5),
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
      this.physWorld.addBody(body);
      this.staticBodies.push(body);
      this.colliderBodyMap.set(c, body);
    }

    const H = CITY_GRID.HOME;
    const runZ = H.stairTopZ - H.stairBottomZ;
    const riseY = H.floor2Y - H.floor1Y;
    const slopeLen = Math.hypot(runZ, riseY);
    const slopeAngle = Math.atan2(riseY, runZ);
    const rampBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      material: this.worldMat,
      position: new CANNON.Vec3(
        (H.stairMinX + H.stairMaxX) * 0.5,
        (H.floor1Y + H.floor2Y) * 0.5 - 0.14,
        (H.stairBottomZ + H.stairTopZ) * 0.5
      ),
    });
    rampBody.addShape(new CANNON.Box(new CANNON.Vec3((H.stairMaxX - H.stairMinX) * 0.5, 0.14, slopeLen * 0.5)));
    rampBody.quaternion.setFromEuler(-slopeAngle, 0, 0);
    this.physWorld.addBody(rampBody);
    this.staticBodies.push(rampBody);
  }

  public disableColliderBody(c: ColliderBox): void {
    const body = this.colliderBodyMap.get(c);
    if (body) {
      this.physWorld.removeBody(body);
      this.colliderBodyMap.delete(c);
    }
  }

  public resetDay(): void {
    for (const m of this.activeMaggots) {
      if (m.bodyInWorld) this.physWorld.removeBody(m.body);
    }
    this.activeMaggots.length = 0;
    for (const t of MAGGOT_TYPES) {
      this.pools[t].activeList.length = 0;
      for (const mesh of this.pools[t].meshes) mesh.count = 0;
    }

    for (const tg of this.pendingSpawns) {
      this.scene.remove(tg.ringMesh);
      this.scene.remove(tg.domeMesh);
    }
    this.pendingSpawns.length = 0;

    for (const r of this.stinkRings) r.visible = false;
    for (const sp of this.splatPool) {
      sp.active = false;
      sp.mesh.visible = false;
    }

    this.walkDistAccum = 0;
    this.totalStompedToday = 0;
  }

  public getActiveCount(): number {
    return this.activeMaggots.length;
  }

  public getCapturedCount(): number {
    let n = 0;
    for (let i = 0; i < this.activeMaggots.length; i++) {
      if (this.activeMaggots[i].alive && this.activeMaggots[i].captured) n++;
    }
    return n;
  }

  /** Toss all Q-captured orbiting maggots (plus any nearby loose maggots) onto a frying pan! */
  public tossCapturedToStove(stovePos: THREE.Vector3, playerPos: THREE.Vector3): number {
    let tossed = 0;
    for (let i = 0; i < this.activeMaggots.length; i++) {
      const m = this.activeMaggots[i];
      if (!m.alive) continue;
      const nearbyLoose =
        !m.captured && Math.hypot(m.body.position.x - playerPos.x, m.body.position.z - playerPos.z) < 5.5 && tossed < 8;

      if (m.captured || nearbyLoose) {
        const from = m.captured
          ? new THREE.Vector3(m.cx, m.cy, m.cz)
          : new THREE.Vector3(m.body.position.x, m.body.position.y, m.body.position.z);
        this.particles.emitSuctionWisp(from, new THREE.Vector3(stovePos.x, stovePos.y + 1.2, stovePos.z));
        m.alive = false;
        m.captured = false;
        if (m.bodyInWorld) {
          this.physWorld.removeBody(m.body);
          m.bodyInWorld = false;
        }
        tossed++;
      }
    }
    return tossed;
  }

  /** Roast free-roaming maggots inside a Flamethrower cone -> returns positions where cooked 蛆肉 pops out! */
  public roastMaggotsInCone(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
    coneCos: number,
    dt: number
  ): { roastedPositions: THREE.Vector3[]; coinsEarned: number } {
    const roastedPositions: THREE.Vector3[] = [];
    let coinsEarned = 0;
    for (let i = 0; i < this.activeMaggots.length; i++) {
      const m = this.activeMaggots[i];
      if (!m.alive || m.captured) continue;
      const bp = m.body.position;
      const dx = bp.x - origin.x;
      const dy = bp.y + 0.15 - origin.y;
      const dz = bp.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range + 0.6) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / Math.max(0.01, dist);
      if (dot >= coneCos - 0.12 || dist < 1.8) {
        m.burnProgress += dt * 2.5;
        m.pulse = Math.min(1, 0.35 + m.burnProgress * 0.75);
        if (Math.random() < 0.25) {
          this.particles.emitWhiteSmoke(new THREE.Vector3(bp.x, bp.y + 0.2, bp.z), 1, 0.2, 0.65);
        }
        if (m.burnProgress >= 1.0) {
          m.alive = false;
          if (m.bodyInWorld) {
            this.physWorld.removeBody(m.body);
            m.bodyInWorld = false;
          }
          roastedPositions.push(new THREE.Vector3(bp.x, bp.y + 0.2, bp.z));
          coinsEarned += GAME_CONSTANTS.MAGGOT_COIN_REWARD[m.type];
          this.totalStompedToday++;
          this.particles.emitWhiteSmoke(new THREE.Vector3(bp.x, bp.y + 0.3, bp.z), 5, 0.35, 0.9);
          this.audio.playSizzle();
        }
      }
    }
    return { roastedPositions, coinsEarned };
  }

  /** Explosions instantly roast maggots caught in the fireball into tasty meat! */
  public roastMaggotsInRadius(center: THREE.Vector3, radius: number): { roastedPositions: THREE.Vector3[]; coinsEarned: number } {
    const roastedPositions: THREE.Vector3[] = [];
    let coinsEarned = 0;
    for (let i = 0; i < this.activeMaggots.length; i++) {
      const m = this.activeMaggots[i];
      if (!m.alive || m.captured) continue;
      const bp = m.body.position;
      if (Math.hypot(bp.x - center.x, bp.z - center.z) < radius) {
        m.alive = false;
        if (m.bodyInWorld) {
          this.physWorld.removeBody(m.body);
          m.bodyInWorld = false;
        }
        if (roastedPositions.length < 4) {
          roastedPositions.push(new THREE.Vector3(bp.x, bp.y + 0.3, bp.z));
        }
        coinsEarned += GAME_CONSTANTS.MAGGOT_COIN_REWARD[m.type];
        this.totalStompedToday++;
      }
    }
    return { roastedPositions, coinsEarned };
  }

  private rollType(dayCfg: DayConfig): MaggotType {
    const w = dayCfg.typeWeights;
    const total = w.basic + w.fat + w.jumper + w.stink;
    let r = Math.random() * total;
    if ((r -= w.basic) <= 0) return 'basic';
    if ((r -= w.fat) <= 0) return 'fat';
    if ((r -= w.jumper) <= 0) return 'jumper';
    return 'stink';
  }

  private queueTelegraphSpawn(type: MaggotType, x: number, y: number, z: number): void {
    const ringMesh = new THREE.Mesh(this.telegraphRingGeo, this.telegraphRingMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(x, y + 0.025, z);
    ringMesh.scale.setScalar(0.15);
    this.scene.add(ringMesh);

    const domeMesh = new THREE.Mesh(this.telegraphDomeGeo, this.telegraphDomeMat);
    domeMesh.position.set(x, y, z);
    domeMesh.scale.set(0.15, 0.08, 0.15);
    this.scene.add(domeMesh);

    this.pendingSpawns.push({
      type,
      x,
      y,
      z,
      elapsed: 0,
      duration: GAME_CONSTANTS.TELEGRAPH_SEC,
      ringMesh,
      domeMesh,
    });
  }

  private spawnPhysicsMaggot(
    type: MaggotType,
    x: number,
    groundY: number,
    z: number,
    playerPos: THREE.Vector3,
    initVel?: [number, number, number],
    scaleMult = 1.0
  ): void {
    const pool = this.pools[type];
    if (pool.activeList.length >= pool.maxCount) {
      const oldest = pool.activeList.shift()!;
      oldest.alive = false;
      if (oldest.bodyInWorld) {
        this.physWorld.removeBody(oldest.body);
        oldest.bodyInWorld = false;
      }
    }

    let radius = 0.14 * scaleMult;
    let stompRadius = 0.34 * scaleMult;
    let mass = 0.28;
    let baseScale = (0.95 + Math.random() * 0.24) * scaleMult;
    let wiggleSpeed = 10.5 + Math.random() * 4.0;
    let wiggleAmp = 0.95 + Math.random() * 0.35;

    if (type === 'fat') {
      radius = 0.23;
      stompRadius = 0.50;
      mass = 0.85;
      baseScale = 1.08 + Math.random() * 0.18;
      wiggleSpeed = 7.0 + Math.random() * 2.0;
      wiggleAmp = 0.78;
    } else if (type === 'jumper') {
      radius = 0.14;
      stompRadius = 0.38;
      mass = 0.25;
      baseScale = 1.04 + Math.random() * 0.15;
      wiggleSpeed = 17.5 + Math.random() * 4.0;
      wiggleAmp = 1.4;
    } else if (type === 'stink') {
      radius = 0.17;
      stompRadius = 0.43;
      mass = 0.44;
      baseScale = 1.06 + Math.random() * 0.14;
      wiggleSpeed = 9.0 + Math.random() * 2.5;
      wiggleAmp = 1.0;
    }

    const body = new CANNON.Body({
      mass,
      material: this.maggotMat,
      linearDamping: 0.22,
      angularDamping: 0.34,
      position: new CANNON.Vec3(x, groundY + radius + 0.05, z),
    });
    body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, 0, radius * 0.75));
    body.addShape(new CANNON.Sphere(radius * 0.9), new CANNON.Vec3(0, 0, -radius * 0.75));

    if (initVel) {
      body.velocity.set(initVel[0], initVel[1], initVel[2]);
    } else {
      const popAng = Math.random() * Math.PI * 2;
      const popH = 0.8 + Math.random() * 1.25;
      body.velocity.set(Math.cos(popAng) * popH, 2.5 + Math.random() * 1.6, Math.sin(popAng) * popH);
    }
    body.angularVelocity.set(
      (Math.random() - 0.5) * 7,
      (Math.random() - 0.5) * 6,
      (Math.random() - 0.5) * 7
    );

    const yaw = Math.atan2(playerPos.x - x, playerPos.z - z);
    body.quaternion.setFromEuler(0, yaw, 0);
    this.physWorld.addBody(body);

    const entity: MaggotEntity = {
      id: this.nextId++,
      type,
      alive: true,
      captured: false,
      orbitAngle: Math.random() * Math.PI * 2,
      orbitRadius: 1.05 + Math.random() * 0.65,
      orbitHeight: 0.95 + Math.random() * 0.9,
      burnProgress: 0,
      body,
      bodyInWorld: true,
      radius,
      stompRadius,
      baseScale,
      scale: 0.42 * scaleMult,
      phase: Math.random() * Math.PI * 2,
      wiggleSpeed,
      wiggleAmp,
      pulse: type === 'stink' ? 0.32 : type === 'jumper' ? 0.15 : 0,
      age: 0,
      hopTimer: 0.75 + Math.random() * 0.75,
      hitCooldown: 0.35,
      yaw,
      cx: x,
      cy: groundY + 0.5,
      cz: z,
    };

    pool.activeList.push(entity);
    this.activeMaggots.push(entity);
    this.particles.emitSpawnDust(new THREE.Vector3(x, groundY + 0.06, z));
    this.audio.playMaggotPop();
  }

  private spawnSplatDecal(x: number, y: number, z: number, type: MaggotType): void {
    const d = this.splatPool[this.splatCursor];
    this.splatCursor = (this.splatCursor + 1) % this.splatPool.length;
    d.active = true;
    d.age = 0;
    d.x = x;
    d.y = y;
    d.z = z;
    d.isStickyGoo = type === 'fat';
    d.isToxicCloud = type === 'stink';
    d.particleTick = 0;

    if (type === 'fat') {
      d.life = 8.5;
      d.targetScale = 3.4;
      d.effectRadius = 1.65;
    } else if (type === 'stink') {
      d.life = 7.0;
      d.targetScale = 2.9;
      d.effectRadius = 2.4;
    } else {
      d.life = 14.0;
      d.targetScale = 0.92 + Math.random() * 0.28;
      d.effectRadius = 0;
    }

    d.mesh.position.set(x, y + 0.018, z);
    d.mesh.rotation.z = Math.random() * Math.PI * 2;
    d.mesh.scale.setScalar(0.3);
    const mat = d.mesh.material as THREE.MeshStandardMaterial;
    if (type === 'stink') {
      mat.color.setHex(0x62e838);
      mat.emissive.setHex(0x288c14);
      mat.emissiveIntensity = 0.55;
    } else if (type === 'fat') {
      mat.color.setHex(0xe8c47a);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    } else if (type === 'jumper') {
      mat.color.setHex(0xf2d974);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    } else {
      mat.color.setHex(0xe8e0b8);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    mat.opacity = 0.94;
    d.mesh.visible = true;
  }

  public update(
    dt: number,
    dayCfg: DayConfig,
    world: BuiltCityWorld,
    playerPos: THREE.Vector3,
    playerVel: THREE.Vector3,
    playerMovedDist: number,
    vehicles: readonly TrafficVehicle[],
    allowSpawning: boolean,
    suctionActive: boolean,
    suctionAmp: boolean,
    playerIsGiantMaggot: boolean,
    giantSeismicSlam: boolean
  ): MaggotUpdateResult {
    this.uniforms.uTime.value += dt;

    const result: MaggotUpdateResult = {
      stompedCount: 0,
      coinsEarned: 0,
      stinkHungerDrain: 0,
      inStickyGoo: false,
      jumperHitKnockX: 0,
      jumperHitKnockZ: 0,
      cameraShake: 0,
      stompTypes: [],
      newlyCaptured: 0,
    };

    // 1. Universal Walk-Triggered Maggot Spawner
    if (allowSpawning && playerMovedDist > 0.002) {
      this.walkDistAccum += playerMovedDist;
      if (
        this.walkDistAccum >= dayCfg.spawnDistMeters &&
        this.activeMaggots.length + this.pendingSpawns.length < dayCfg.maxActiveMaggots
      ) {
        this.walkDistAccum -= dayCfg.spawnDistMeters;
        const batch =
          dayCfg.spawnBatchMin +
          Math.floor(Math.random() * (dayCfg.spawnBatchMax - dayCfg.spawnBatchMin + 1));

        const predX = playerPos.x + playerVel.x * 0.30;
        const predZ = playerPos.z + playerVel.z * 0.30;

        for (let b = 0; b < batch; b++) {
          for (let attempt = 0; attempt < 12; attempt++) {
            const ang = Math.random() * Math.PI * 2;
            const minR = attempt < 8 ? GAME_CONSTANTS.MAGGOT_SPAWN_MIN_R : 2.5;
            const maxR = attempt < 8 ? GAME_CONSTANTS.MAGGOT_SPAWN_MAX_R : 5.5;
            const r = minR + Math.random() * (maxR - minR);
            const sx = playerPos.x + Math.cos(ang) * r;
            const sz = playerPos.z + Math.sin(ang) * r;

            const B = CITY_GRID.PLAYABLE_BOUNDS;
            if (sx < B.minX + 1.0 || sx > B.maxX - 1.0 || sz < B.minZ + 1.0 || sz > B.maxZ - 1.0) continue;
            if (Math.hypot(sx - predX, sz - predZ) < (attempt < 8 ? 3.0 : 2.3)) continue;
            if (world.isMaggotSpawnBlocked(sx, sz, playerPos.y)) continue;

            const sy = world.getGroundHeight(sx, sz, playerPos.y);
            if (Math.abs(sy - playerPos.y) > 1.35) continue;

            const type = this.rollType(dayCfg);
            this.queueTelegraphSpawn(type, sx, sy, sz);
            break;
          }
        }
      }
    }

    // 2. Advance 0.10s Telegraphs
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      const tg = this.pendingSpawns[i];
      tg.elapsed += dt;
      const frac = Math.min(1, tg.elapsed / tg.duration);
      tg.ringMesh.scale.setScalar(0.2 + frac * 1.25);
      tg.domeMesh.scale.set(0.2 + frac * 0.95, 0.1 + frac * 0.9, 0.2 + frac * 0.95);

      if (tg.elapsed >= tg.duration) {
        this.scene.remove(tg.ringMesh);
        this.scene.remove(tg.domeMesh);
        this.pendingSpawns.splice(i, 1);
        this.spawnPhysicsMaggot(tg.type, tg.x, tg.y, tg.z, playerPos);
      }
    }

    // 3. Apply Crawling / Q-Key Vortex Suction / Vehicle-Impact Forces
    const suctionRadius = suctionAmp ? GAME_CONSTANTS.SUCTION_RADIUS_AMP : GAME_CONSTANTS.SUCTION_RADIUS_BASE;
    const suctionCap = suctionAmp ? GAME_CONSTANTS.SUCTION_CAP_AMP : GAME_CONSTANTS.SUCTION_CAP_BASE;
    let capturedCount = this.getCapturedCount();
    const orbitPlayerCenter = new THREE.Vector3(playerPos.x, playerPos.y + 1.2, playerPos.z);

    for (let i = 0; i < this.activeMaggots.length; i++) {
      const m = this.activeMaggots[i];
      if (!m.alive) continue;
      if (m.hitCooldown > 0) m.hitCooldown -= dt;

      // Orbiting Q-Captured Maggots!
      if (m.captured) {
        m.orbitAngle += dt * (4.2 + (m.id % 5) * 0.4);
        const rad = m.orbitRadius + (playerIsGiantMaggot ? 0.85 : 0);
        const tx = playerPos.x + Math.cos(m.orbitAngle) * rad;
        const ty = playerPos.y + m.orbitHeight + Math.sin(this.uniforms.uTime.value * 5 + m.phase) * 0.22;
        const tz = playerPos.z + Math.sin(m.orbitAngle) * rad;
        m.cx += (tx - m.cx) * Math.min(1, dt * 14);
        m.cy += (ty - m.cy) * Math.min(1, dt * 14);
        m.cz += (tz - m.cz) * Math.min(1, dt * 14);
        m.yaw = m.orbitAngle + Math.PI * 0.5;
        m.scale = Math.min(m.baseScale, m.scale + dt * 4);
        continue;
      }

      const bp = m.body.position;
      const bv = m.body.velocity;
      const dx = playerPos.x - bp.x;
      const dz = playerPos.z - bp.z;
      const distSq = dx * dx + dz * dz;
      const B = CITY_GRID.PLAYABLE_BOUNDS;
      const outOfBounds =
        bp.x < B.minX - 6 || bp.x > B.maxX + 6 || bp.z < B.minZ - 6 || bp.z > B.maxZ + 6;
      if (distSq > 44 * 44 || bp.y < -5 || outOfBounds) {
        m.alive = false;
        if (m.bodyInWorld) {
          this.physWorld.removeBody(m.body);
          m.bodyInWorld = false;
        }
        continue;
      }

      const dist = Math.sqrt(distSq);

      // Q-KEY MAGGOT SUCTION VORTEX!
      if (suctionActive && dist < suctionRadius && capturedCount < suctionCap) {
        const dy = playerPos.y + 1.15 - bp.y;
        const d3 = Math.max(0.15, Math.hypot(dx, dy, dz));
        const pull = 22.0;
        // Spiral inward velocity
        const nx = dx / d3;
        const ny = dy / d3;
        const nz = dz / d3;
        bv.x += (nx * pull - nz * 6.5 - bv.x * 2.5) * dt * 2.5;
        bv.y += (ny * pull + 4.5 - bv.y * 2.0) * dt * 2.5;
        bv.z += (nz * pull + nx * 6.5 - bv.z * 2.5) * dt * 2.5;

        if (Math.random() < 0.14) {
          this.particles.emitSuctionWisp(new THREE.Vector3(bp.x, bp.y, bp.z), orbitPlayerCenter);
        }

        if (d3 < (playerIsGiantMaggot ? 2.6 : 1.95)) {
          m.captured = true;
          m.cx = bp.x;
          m.cy = bp.y;
          m.cz = bp.z;
          m.orbitAngle = Math.atan2(bp.z - playerPos.z, bp.x - playerPos.x);
          if (m.bodyInWorld) {
            this.physWorld.removeBody(m.body);
            m.bodyInWorld = false;
          }
          capturedCount++;
          result.newlyCaptured++;
          this.audio.playSuctionPulse();
          continue;
        }
      }

      const groundY = world.getGroundHeight(bp.x, bp.z, bp.y);
      const nearGround = bp.y <= groundY + m.radius + 0.22;

      if (nearGround && dist > 0.22 && dist < 20 && !suctionActive) {
        const dirX = dx / dist;
        const dirZ = dz / dist;
        const crawlForce = m.type === 'fat' ? 3.2 : m.type === 'jumper' ? 2.1 : 1.85;
        const wiggleLateral = Math.sin(this.uniforms.uTime.value * m.wiggleSpeed + m.phase) * 0.65;
        const fx = (dirX - dirZ * wiggleLateral * 0.35) * crawlForce;
        const fz = (dirZ + dirX * wiggleLateral * 0.35) * crawlForce;
        m.body.applyForce(new CANNON.Vec3(fx, 0, fz));

        const horizSpd = Math.hypot(bv.x, bv.z);
        const maxCrawl = m.type === 'fat' ? 1.85 : m.type === 'jumper' ? 3.1 : 2.3;
        if (horizSpd > maxCrawl && horizSpd < 5.0) {
          const s = maxCrawl / horizSpd;
          bv.x *= s;
          bv.z *= s;
        }

        if (m.type === 'jumper' && dist < 8.5) {
          m.hopTimer -= dt;
          m.pulse = m.hopTimer < 0.25 ? 0.85 : 0.15;
          if (m.hopTimer <= 0) {
            m.hopTimer = 1.15 + Math.random() * 0.65;
            const lungeSpd = Math.min(2.1, Math.max(1.1, dist * 0.34));
            m.body.applyImpulse(new CANNON.Vec3(dirX * lungeSpd, 1.75 + Math.random() * 0.45, dirZ * lungeSpd));
            this.audio.playJumperChirp();
          }
        }
      }

      // Moving vehicles punt maggots!
      if (bp.y < 1.2) {
        for (let vi = 0; vi < vehicles.length; vi++) {
          const car = vehicles[vi];
          if (car.mode !== 'car' && car.mode !== 'fleeing_car') continue;
          if (car.speed < 2.0) continue;
          if (Math.hypot(bp.x - car.x, bp.z - car.z) < car.halfLen + m.radius) {
            const sideSign = m.id % 2 === 0 ? 1 : -1;
            const puntSpd = Math.min(20.0, car.speed * 0.45);
            m.body.velocity.set(
              Math.sin(car.yaw) * puntSpd + sideSign * 3.5,
              5.2 + Math.random() * 3.5,
              Math.cos(car.yaw) * puntSpd + sideSign * 3.5
            );
            break;
          }
        }
      }
    }

    // 4. Step 3D physics
    this.physWorld.step(1 / 60, dt, 3);

    // 5. Evaluate Stomp-to-Kill, Seismic Slam, Variant Powers & Compact Active List
    const isFallingStomp = playerVel.y < -0.9;
    const fatSplitsToSpawn: { x: number; y: number; z: number }[] = [];
    const activeStinks: MaggotEntity[] = [];

    let writeIdx = 0;
    for (let i = 0; i < this.activeMaggots.length; i++) {
      const m = this.activeMaggots[i];
      if (!m.alive) continue;

      if (m.captured) {
        this.activeMaggots[writeIdx++] = m;
        continue;
      }

      m.age += dt;
      if (m.scale < m.baseScale) {
        m.scale = Math.min(m.baseScale, m.scale + dt * 4.5);
      }

      const bp = m.body.position;
      const horizDist = Math.hypot(playerPos.x - bp.x, playerPos.z - bp.z);

      if (m.type === 'stink') {
        activeStinks.push(m);
        if (!playerIsGiantMaggot && horizDist < 2.95 && Math.abs(playerPos.y - bp.y) < 1.6) {
          result.stinkHungerDrain += GAME_CONSTANTS.HUNGER_STINK_DRAIN * dt;
        }
      }

      if (
        !playerIsGiantMaggot &&
        !suctionActive &&
        m.type === 'jumper' &&
        m.hitCooldown <= 0 &&
        horizDist < 0.68 &&
        bp.y > playerPos.y + 0.52 &&
        bp.y < playerPos.y + 1.68 &&
        !isFallingStomp
      ) {
        m.hitCooldown = 1.25;
        const inv = horizDist > 0.01 ? 1 / horizDist : 1;
        const nx = (playerPos.x - bp.x) * inv;
        const nz = (playerPos.z - bp.z) * inv;
        result.jumperHitKnockX += nx * 4.2;
        result.jumperHitKnockZ += nz * 4.2;
        result.cameraShake = Math.max(result.cameraShake, 0.18);
        m.body.velocity.set(-nx * 4.2, 2.6, -nz * 4.2);
        this.audio.playJumperChirp();
      }

      // Stomp-to-Kill (don't stomp while sucking with Q so player can capture them cleanly!)
      const giantSlamHit = giantSeismicSlam && horizDist < 6.0 && Math.abs(playerPos.y - bp.y) < 2.0;
      const baseStompR = playerIsGiantMaggot ? 1.85 : isFallingStomp ? m.stompRadius + 0.72 : m.stompRadius + 0.36;
      const footHeightOk = playerPos.y <= bp.y + (isFallingStomp || playerIsGiantMaggot ? 1.15 : 0.46) && playerPos.y >= bp.y - 0.65;

      if (!suctionActive && m.age > 0.08 && ((horizDist < baseStompR && footHeightOk) || giantSlamHit)) {
        m.alive = false;
        if (m.bodyInWorld) {
          this.physWorld.removeBody(m.body);
          m.bodyInWorld = false;
        }

        const groundY = world.getGroundHeight(bp.x, bp.z, bp.y);
        this.spawnSplatDecal(bp.x, groundY, bp.z, m.type);
        this.particles.emitMaggotSplat(new THREE.Vector3(bp.x, groundY + 0.14, bp.z), m.type);
        this.audio.playMaggotSplat(isFallingStomp || playerIsGiantMaggot, m.type);
        this.audio.playCoinGain();

        if (m.type === 'fat') {
          fatSplitsToSpawn.push({ x: bp.x, y: groundY, z: bp.z });
        }

        this.totalStompedToday++;
        result.stompedCount++;
        result.coinsEarned += GAME_CONSTANTS.MAGGOT_COIN_REWARD[m.type];
        result.cameraShake = Math.max(
          result.cameraShake,
          m.type === 'fat' ? 0.22 : isFallingStomp ? 0.15 : 0.06
        );
        result.stompTypes.push(m.type);
        continue;
      }

      const bv = m.body.velocity;
      if (bv.x * bv.x + bv.z * bv.z > 0.06) {
        const targetYaw = Math.atan2(bv.x, bv.z);
        let diff = targetYaw - m.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        m.yaw += diff * Math.min(1, dt * 8);
      }

      this.activeMaggots[writeIdx++] = m;
    }
    this.activeMaggots.length = writeIdx;

    for (const sp of fatSplitsToSpawn) {
      for (let k = 0; k < 2; k++) {
        const ang = Math.random() * Math.PI * 2;
        const vx = Math.cos(ang) * (2.6 + Math.random() * 1.4);
        const vz = Math.sin(ang) * (2.6 + Math.random() * 1.4);
        this.spawnPhysicsMaggot('basic', sp.x, sp.y, sp.z, playerPos, [vx, 3.2 + Math.random() * 1.2, vz], 0.72);
      }
    }

    // 6. Stink Aura Rings
    for (let i = 0; i < this.stinkRings.length; i++) {
      const ring = this.stinkRings[i];
      if (i < activeStinks.length) {
        const sm = activeStinks[i];
        const bp = sm.body.position;
        const gy = world.getGroundHeight(bp.x, bp.z, bp.y);
        ring.visible = true;
        ring.position.set(bp.x, gy + 0.035, bp.z);
        const s = 0.94 + Math.sin(this.uniforms.uTime.value * 4.5 + sm.id) * 0.06;
        ring.scale.set(s, s, 1);
      } else {
        ring.visible = false;
      }
    }

    // 7. Splatter Decals
    for (let i = 0; i < this.splatPool.length; i++) {
      const sp = this.splatPool[i];
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      const expand = Math.min(1, sp.age / 0.09);
      sp.mesh.scale.setScalar(sp.targetScale * (0.35 + expand * 0.65));
      const mat = sp.mesh.material as THREE.MeshStandardMaterial;
      if (sp.age > sp.life - 2.2) {
        mat.opacity = 0.92 * ((sp.life - sp.age) / 2.2);
      }

      if (!playerIsGiantMaggot && sp.effectRadius > 0 && Math.abs(playerPos.y - sp.y) < 1.2) {
        const pd = Math.hypot(playerPos.x - sp.x, playerPos.z - sp.z);
        if (sp.isStickyGoo && pd < sp.effectRadius && playerPos.y <= sp.y + 0.35) {
          result.inStickyGoo = true;
        }
        if (sp.isToxicCloud) {
          sp.particleTick -= dt;
          if (sp.particleTick <= 0) {
            sp.particleTick = 0.24;
            this.particles.emitStinkMist(new THREE.Vector3(sp.x, sp.y + 0.15, sp.z));
          }
          if (pd < sp.effectRadius) {
            result.stinkHungerDrain += GAME_CONSTANTS.HUNGER_STINK_DRAIN * dt;
          }
        }
      }
    }

    // 8. Upload GPU Instanced Transforms
    for (const t of MAGGOT_TYPES) {
      const pool = this.pools[t];
      let write = 0;
      for (let i = 0; i < pool.activeList.length; i++) {
        const m = pool.activeList[i];
        if (!m.alive) continue;
        pool.activeList[write] = m;

        if (m.captured) {
          this.dummyPos.set(m.cx, m.cy, m.cz);
          this.uprightQuat.setFromAxisAngle(this.yAxis, m.yaw);
          this.dummyQuat.copy(this.uprightQuat);
        } else {
          const bp = m.body.position;
          const bq = m.body.quaternion;
          const groundY = world.getGroundHeight(bp.x, bp.z, bp.y);
          const airborne = bp.y > groundY + m.radius + 0.16;

          this.dummyPos.set(bp.x, bp.y, bp.z);
          if (airborne) {
            this.dummyQuat.set(bq.x, bq.y, bq.z, bq.w);
          } else {
            this.dummyQuat.set(bq.x, bq.y, bq.z, bq.w);
            this.uprightQuat.setFromAxisAngle(this.yAxis, m.yaw);
            this.dummyQuat.slerp(this.uprightQuat, 0.72);
          }
        }
        this.dummyScale.setScalar(m.scale);
        this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);

        for (let mi = 0; mi < pool.meshes.length; mi++) {
          pool.meshes[mi].setMatrixAt(write, this.dummyMat);
        }

        const pOff = write * 4;
        pool.paramArray[pOff] = m.phase;
        pool.paramArray[pOff + 1] = m.wiggleSpeed;
        pool.paramArray[pOff + 2] = m.wiggleAmp;
        pool.paramArray[pOff + 3] = m.pulse;
        write++;
      }
      pool.activeList.length = write;
      pool.paramAttr.needsUpdate = true;
      for (let mi = 0; mi < pool.meshes.length; mi++) {
        pool.meshes[mi].count = write;
        pool.meshes[mi].instanceMatrix.needsUpdate = true;
      }
    }

    return result;
  }
}
