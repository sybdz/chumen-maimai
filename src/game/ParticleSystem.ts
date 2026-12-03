import * as THREE from 'three';
import type { MaggotType } from './config';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  endScaleMult: number;
  age: number;
  life: number;
  gravity: number;
  color: THREE.Color;
}

/**
 * High-capacity instanced 3D particle system (zero per-frame GC):
 *  - Maggot stomp splatters & emergence dust
 *  - Billowing white cooking smoke (白烟) over sizzling stoves & roasting Giant Maggots
 *  - Roaring flamethrower fire cones & embers
 *  - Transformer chain-explosion fireballs & metallic sparks
 *  - Concrete wall-opening & building-shatter dust plumes
 *  - Golden Q-suction vortex & ascension sparkles
 */
export class ParticleSystem {
  private dropletMesh: THREE.InstancedMesh;
  private droplets: Particle[] = [];
  private maxDroplets = 1200;
  private cursor = 0;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.IcosahedronGeometry(0.085, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.05,
    });
    this.dropletMesh = new THREE.InstancedMesh(geo, mat, this.maxDroplets);
    this.dropletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dropletMesh.frustumCulled = false;
    this.dropletMesh.count = 0;
    scene.add(this.dropletMesh);

    for (let i = 0; i < this.maxDroplets; i++) {
      this.droplets.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1,
        endScaleMult: 0.05,
        age: 0,
        life: 1,
        gravity: 16,
        color: new THREE.Color(0xffffff),
      });
    }
  }

  public clear(): void {
    for (const p of this.droplets) p.active = false;
    this.dropletMesh.count = 0;
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale: number,
    life: number,
    gravity = 16,
    endScaleMult = 0.05
  ): void {
    const p = this.droplets[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxDroplets;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.rotVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    p.scale = scale;
    p.endScaleMult = endScaleMult;
    p.age = 0;
    p.life = life;
    p.gravity = gravity;
    p.color.setHex(colorHex);
  }

  public emitSpawnDust(pos: THREE.Vector3): void {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 1.4;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.16,
        pos.y + 0.04,
        pos.z + (Math.random() - 0.5) * 0.16,
        Math.cos(a) * spd,
        1.2 + Math.random() * 1.4,
        Math.sin(a) * spd,
        0x8a7d68,
        0.55 + Math.random() * 0.35,
        0.32 + Math.random() * 0.15,
        12
      );
    }
  }

  public emitMaggotSplat(pos: THREE.Vector3, type: MaggotType): void {
    const count = type === 'fat' ? 24 : type === 'stink' ? 20 : 14;
    const primary =
      type === 'stink' ? 0x6ef038 : type === 'jumper' ? 0xf2d95c : type === 'fat' ? 0xf0d6b8 : 0xf2ebd0;
    const secondary = type === 'stink' ? 0x3da828 : 0xd4c290;

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * (type === 'fat' ? 5.2 : 4.0);
      const isMist = type === 'stink' && i % 3 === 0;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.18,
        pos.y + 0.08,
        pos.z + (Math.random() - 0.5) * 0.18,
        Math.cos(a) * spd,
        isMist ? 1.8 + Math.random() * 2.0 : 2.2 + Math.random() * 3.8,
        Math.sin(a) * spd,
        i % 3 === 0 ? secondary : primary,
        isMist ? 1.35 : 0.65 + Math.random() * 0.9,
        isMist ? 0.75 : 0.38 + Math.random() * 0.32,
        isMist ? 2.5 : 17
      );
    }
  }

  public emitStinkMist(pos: THREE.Vector3): void {
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.4;
      this.spawn(
        pos.x + Math.cos(a) * r,
        pos.y + 0.08,
        pos.z + Math.sin(a) * r,
        (Math.random() - 0.5) * 0.5,
        1.2 + Math.random() * 1.1,
        (Math.random() - 0.5) * 0.5,
        i % 2 === 0 ? 0x62f238 : 0x3da828,
        1.15 + Math.random() * 0.6,
        0.85,
        -0.4
      );
    }
  }

  public emitSnackSparkle(pos: THREE.Vector3, colorHex = 0x4ade80): void {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.0;
      this.spawn(
        pos.x + Math.cos(a) * 0.3,
        pos.y + 0.9,
        pos.z + Math.sin(a) * 0.3,
        Math.cos(a) * spd,
        1.6 + Math.random() * 2.2,
        Math.sin(a) * spd,
        colorHex,
        0.75,
        0.55,
        4.5
      );
    }
  }

  /** Thick billowing WHITE COOKING SMOKE (白烟) rising from sizzling frying pans & roasting Giant Maggots! */
  public emitWhiteSmoke(pos: THREE.Vector3, count = 4, spread = 0.45, scaleMult = 1.0): void {
    const whites = [0xffffff, 0xf8fafc, 0xebeff4, 0xfffdf5];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      this.spawn(
        pos.x + Math.cos(a) * r,
        pos.y + Math.random() * 0.3,
        pos.z + Math.sin(a) * r,
        (Math.random() - 0.5) * 1.1,
        2.6 + Math.random() * 2.2,
        (Math.random() - 0.5) * 1.1,
        whites[i % whites.length],
        (1.6 + Math.random() * 1.1) * scaleMult,
        1.15 + Math.random() * 0.65,
        -1.2, // buoyant white smoke rises!
        2.3 // expands into billowing puffs as it rises!
      );
    }
  }

  /** Roaring flamethrower jet stream along a world origin + unit direction! */
  public emitFlameJet(origin: THREE.Vector3, dir: THREE.Vector3, count = 5, speed = 15.5, scaleMult = 1.0): void {
    const colors = [0xffea55, 0xff9f1c, 0xff5400, 0xff2a00, 0xfff8b0];
    for (let i = 0; i < count; i++) {
      const spreadX = (Math.random() - 0.5) * 0.34;
      const spreadY = (Math.random() - 0.5) * 0.28 + 0.08;
      const spreadZ = (Math.random() - 0.5) * 0.34;
      const spd = speed * (0.78 + Math.random() * 0.44);
      this.spawn(
        origin.x + (Math.random() - 0.5) * 0.14,
        origin.y + (Math.random() - 0.5) * 0.14,
        origin.z + (Math.random() - 0.5) * 0.14,
        (dir.x + spreadX) * spd,
        (dir.y + spreadY) * spd + 0.6,
        (dir.z + spreadZ) * spd,
        colors[Math.floor(Math.random() * colors.length)],
        (1.25 + Math.random() * 1.1) * scaleMult,
        0.34 + Math.random() * 0.22,
        -2.2, // hot flames curl slightly upward
        1.85
      );
    }
  }

  /** Massive fiery explosion burst (when Transformers touch fire & blow up!) */
  public emitExplosion(pos: THREE.Vector3, scale = 1.0): void {
    const fireCols = [0xfff59d, 0xffb703, 0xfb5607, 0xe63946, 0x262626];
    const count = Math.round(44 * Math.min(1.5, scale));
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const spd = (5.0 + Math.random() * 15.0) * scale;
      const isSmoke = i % 5 === 0;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.8 * scale,
        pos.y + 0.5 + Math.random() * 1.2 * scale,
        pos.z + (Math.random() - 0.5) * 0.8 * scale,
        Math.cos(theta) * Math.sin(phi) * spd,
        Math.cos(phi) * spd * 0.95 + 3.5,
        Math.sin(theta) * Math.sin(phi) * spd,
        isSmoke ? 0x2a2d34 : fireCols[i % 4],
        (isSmoke ? 3.2 : 2.1 + Math.random() * 1.8) * scale,
        isSmoke ? 1.25 : 0.55 + Math.random() * 0.45,
        isSmoke ? -1.8 : 7.5,
        isSmoke ? 2.2 : 0.2
      );
    }
  }

  /** Concrete rubble dust & chunks when opening a wall or smashing a building! */
  public emitWallDust(pos: THREE.Vector3, count = 20, scale = 1.0): void {
    const cols = [0xd6cbb8, 0xb8ad9c, 0x8e867c, 0xf5ecd8];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (1.8 + Math.random() * 6.5) * scale;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 1.8 * scale,
        pos.y + Math.random() * 1.8 * scale,
        pos.z + (Math.random() - 0.5) * 1.8 * scale,
        Math.cos(a) * spd,
        1.5 + Math.random() * 5.2 * scale,
        Math.sin(a) * spd,
        cols[i % cols.length],
        (1.0 + Math.random() * 1.4) * scale,
        0.75 + Math.random() * 0.55,
        11.0,
        0.35
      );
    }
  }

  /** Metallic sparks for Transformer punches, transforming & car wrecks! */
  public emitSparks(pos: THREE.Vector3, count = 16, colorHex = 0xfef08a): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 8.0;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.4,
        pos.y + Math.random() * 0.8,
        pos.z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * spd,
        2.5 + Math.random() * 6.0,
        Math.sin(a) * spd,
        i % 3 === 0 ? 0xff7b00 : colorHex,
        0.55 + Math.random() * 0.4,
        0.32 + Math.random() * 0.26,
        18.0
      );
    }
  }

  /** Golden-cyan suction wind wisps spiraling inward on Q */
  public emitSuctionWisp(from: THREE.Vector3, to: THREE.Vector3): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.max(0.4, Math.hypot(dx, dy, dz));
    const spd = Math.min(18, dist * 3.2);
    this.spawn(
      from.x,
      from.y,
      from.z,
      (dx / dist) * spd,
      (dy / dist) * spd + 0.5,
      (dz / dist) * spd,
      Math.random() > 0.4 ? 0x67e8f9 : 0xfde047,
      0.58,
      0.28,
      0
    );
  }

  /** Sacred golden explosion/halo burst for Giant Maggot ascension & meat drops! */
  public emitSacredBurst(pos: THREE.Vector3, count = 34): void {
    const cols = [0xfef08a, 0xfbbf24, 0xffffff, 0x38bdf8];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 2.2 + Math.random() * 7.5;
      this.spawn(
        pos.x + Math.cos(a) * 0.6,
        pos.y + 0.8 + Math.random() * 1.4,
        pos.z + Math.sin(a) * 0.6,
        Math.cos(a) * spd,
        2.5 + Math.random() * 6.0,
        Math.sin(a) * spd,
        cols[i % cols.length],
        1.1 + Math.random() * 0.8,
        0.75 + Math.random() * 0.5,
        4.0
      );
    }
  }

  public update(dt: number): void {
    let count = 0;
    for (let i = 0; i < this.maxDroplets; i++) {
      const p = this.droplets[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.04) {
        p.pos.y = 0.04;
        p.vel.y *= -0.18;
        p.vel.x *= 0.68;
        p.vel.z *= 0.68;
      }
      const frac = p.age / p.life;
      const s = p.scale * (1 + (p.endScaleMult - 1) * frac);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(
        p.rot.x + p.rotVel.x * p.age,
        p.rot.y + p.rotVel.y * p.age,
        p.rot.z + p.rotVel.z * p.age
      );
      this.dummy.scale.setScalar(Math.max(0.01, s));
      this.dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(count, this.dummy.matrix);
      this.dropletMesh.setColorAt(count, p.color);
      count++;
    }
    this.dropletMesh.count = count;
    this.dropletMesh.instanceMatrix.needsUpdate = true;
    if (this.dropletMesh.instanceColor) {
      this.dropletMesh.instanceColor.needsUpdate = true;
    }
  }
}
