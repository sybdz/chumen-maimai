import * as THREE from 'three';
import type { MaggotType } from './config';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  age: number;
  life: number;
  gravity: number;
  color: THREE.Color;
}

/**
 * Lightweight instanced 3D particle system (zero per-frame GC):
 *   - Juicy maggot stomp splatter bursts & droplets
 *   - Ground emergence dust/soil puffs after 0.1s telegraph
 *   - Snack/item feedback sparkles
 */
export class ParticleSystem {
  private dropletMesh: THREE.InstancedMesh;
  private droplets: Particle[] = [];
  private maxDroplets = 560;
  private cursor = 0;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.IcosahedronGeometry(0.075, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.04,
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
    gravity = 16
  ): void {
    const p = this.droplets[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxDroplets;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.rotVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    p.scale = scale;
    p.age = 0;
    p.life = life;
    p.gravity = gravity;
    p.color.setHex(colorHex);
  }

  /** Ground emergence dust/soil puff after 0.1s telegraph */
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

  /** Juicy viscous splatter explosion when stepping on / stomping a maggot! */
  public emitMaggotSplat(pos: THREE.Vector3, type: MaggotType): void {
    const count = type === 'fat' ? 28 : type === 'stink' ? 24 : 18;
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

  /** Rising noxious green vapor wisps over popped stink maggot clouds */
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
        -0.4 // rises gently like gas!
      );
    }
  }

  /** Clean subtle sparkle when eating snack / drinking iced tea */
  public emitSnackSparkle(pos: THREE.Vector3, colorHex = 0x4ade80): void {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 1.8;
      this.spawn(
        pos.x + Math.cos(a) * 0.25,
        pos.y + 0.9,
        pos.z + Math.sin(a) * 0.25,
        Math.cos(a) * spd,
        1.6 + Math.random() * 2.0,
        Math.sin(a) * spd,
        colorHex,
        0.65,
        0.52,
        4.5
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
      const s = p.scale * (1 - p.age / p.life);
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
