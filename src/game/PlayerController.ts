import * as THREE from 'three';
import type { AudioSynth } from './AudioSynth';
import type { BuiltCityWorld } from './CityWorld';
import { CITY_GRID, GAME_CONSTANTS } from './config';

export interface PlayerMoveInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jumpPressed: boolean;
  camYaw: number;
}

export class PlayerController {
  public root: THREE.Group;
  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public yaw = 0;

  public san = GAME_CONSTANTS.MAX_SAN;
  public stamina = GAME_CONSTANTS.MAX_STAMINA;
  public speedBoostTimer = 0;
  public gasMaskCharges = 0;
  public hasGloves = false;

  public isGrounded = true;
  public isSprinting = false;
  public isMoving = false;
  public stunTimer = 0;
  public wakeUpTimer = 0;
  public flyingTumble = false;

  // Articulated Blender pivots from player.glb
  private bodyPivot: THREE.Object3D | null = null;
  private headPivot: THREE.Object3D | null = null;
  private capTailPivot: THREE.Object3D | null = null;
  private gasMaskPivot: THREE.Object3D | null = null;
  private armL: THREE.Object3D | null = null;
  private armR: THREE.Object3D | null = null;
  private legL: THREE.Object3D | null = null;
  private legR: THREE.Object3D | null = null;

  private bodyBaseY = 0.86;
  private walkCycle = 0;
  private stepDistAccum = 0;
  private knockbackVel = new THREE.Vector3();
  private tumbleSpin = 0;
  private tumbleBounces = 0;
  private audio: AudioSynth;

  constructor(playerModel: THREE.Group, audio: AudioSynth) {
    this.audio = audio;
    this.root = playerModel.clone(true);

    this.bodyPivot = this.root.getObjectByName('BodyPivot') ?? null;
    this.headPivot = this.root.getObjectByName('HeadPivot') ?? null;
    this.capTailPivot = this.root.getObjectByName('CapTailPivot') ?? null;
    this.gasMaskPivot = this.root.getObjectByName('GasMaskPivot') ?? null;
    this.armL = this.root.getObjectByName('Arm_L') ?? null;
    this.armR = this.root.getObjectByName('Arm_R') ?? null;
    this.legL = this.root.getObjectByName('Leg_L') ?? null;
    this.legR = this.root.getObjectByName('Leg_R') ?? null;

    if (this.bodyPivot) {
      this.bodyBaseY = this.bodyPivot.position.y;
    }
    this.syncGasMaskVisual();
  }

  public syncGasMaskVisual(): void {
    if (this.gasMaskPivot) {
      this.gasMaskPivot.visible = this.gasMaskCharges > 0;
    }
  }

  public setFirstPersonHidden(hideBody: boolean): void {
    this.root.visible = !hideBody;
  }

  public resetForNewDay(keepGear: boolean): void {
    const sp = CITY_GRID.HOME.spawnPos;
    this.position.set(sp.x, sp.y, sp.z);
    this.velocity.set(0, 0, 0);
    this.knockbackVel.set(0, 0, 0);
    this.yaw = Math.PI * 0.5;
    this.san = GAME_CONSTANTS.MAX_SAN;
    this.stamina = GAME_CONSTANTS.MAX_STAMINA;
    this.speedBoostTimer = 0;
    this.stunTimer = 0;
    this.wakeUpTimer = 0.85;
    this.flyingTumble = false;
    this.tumbleSpin = 0;
    this.tumbleBounces = 0;
    this.isGrounded = true;
    this.isSprinting = false;
    this.isMoving = false;
    this.walkCycle = 0;
    this.stepDistAccum = 0;

    if (!keepGear) {
      this.gasMaskCharges = 0;
      this.hasGloves = false;
    }
    this.syncGasMaskVisual();
    this.syncTransform(0);
  }

  /** Light bump knockback (e.g. from Jumper maggot mid-air pounce) */
  public applyKnockback(kx: number, kz: number, stunSec = 0.28): void {
    this.knockbackVel.x += kx;
    this.knockbackVel.z += kz;
    this.velocity.y = Math.max(this.velocity.y, 2.8);
    this.isGrounded = false;
    this.stunTimer = Math.max(this.stunTimer, stunSec);
  }

  /** Dramatic non-lethal launch when hit by a passing car or bus — sends protagonist flying! */
  public launchFlying(vx: number, vy: number, vz: number): void {
    this.knockbackVel.set(vx, 0, vz);
    this.velocity.x = 0;
    this.velocity.z = 0;
    this.velocity.y = vy;
    this.isGrounded = false;
    this.flyingTumble = true;
    this.tumbleSpin = 0;
    this.tumbleBounces = 0;
    this.stunTimer = 1.6;
  }

  /** Returns horizontal distance moved this frame so maggots spawn whenever walking! */
  public update(dt: number, input: PlayerMoveInput, world: BuiltCityWorld, inStickyGoo = false): number {
    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.wakeUpTimer > 0) this.wakeUpTimer = Math.max(0, this.wakeUpTimer - dt);

    const fwdX = -Math.sin(input.camYaw);
    const fwdZ = -Math.cos(input.camYaw);
    const rightX = Math.cos(input.camYaw);
    const rightZ = -Math.sin(input.camYaw);

    let inF = 0;
    let inR = 0;
    if (input.forward) inF += 1;
    if (input.backward) inF -= 1;
    if (input.right) inR += 1;
    if (input.left) inR -= 1;

    let moveX = fwdX * inF + rightX * inR;
    let moveZ = fwdZ * inF + rightZ * inR;
    const len = Math.hypot(moveX, moveZ);
    const canMove = len > 0.01 && !this.flyingTumble && this.stunTimer <= 0.05 && this.wakeUpTimer <= 0.25;
    if (canMove) {
      moveX /= len;
      moveZ /= len;
    } else {
      moveX = 0;
      moveZ = 0;
    }

    // Sprint & Stamina
    const wantsSprint = canMove && input.sprint && this.stamina > 4;
    this.isSprinting = wantsSprint;
    if (wantsSprint) {
      const drain = this.speedBoostTimer > 0 ? 10 : 20;
      this.stamina = Math.max(0, this.stamina - drain * dt);
    } else {
      const regen = (canMove ? 14 : 26) * (this.speedBoostTimer > 0 ? 1.6 : 1.0);
      this.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, this.stamina + regen * dt);
    }

    // Jump
    if (input.jumpPressed && this.isGrounded && !this.flyingTumble && this.stunTimer <= 0 && this.wakeUpTimer <= 0.2) {
      this.velocity.y = GAME_CONSTANTS.JUMP_VELOCITY;
      this.isGrounded = false;
      this.audio.playJump();
    }

    // Target speed (with Iced Tea boost & Fat-maggot sticky goo slowdown)
    let maxSpd = wantsSprint ? GAME_CONSTANTS.SPRINT_SPEED : GAME_CONSTANTS.WALK_SPEED;
    if (this.speedBoostTimer > 0) {
      maxSpd *= GAME_CONSTANTS.SPEED_BOOST_MULT;
    }
    if (inStickyGoo && this.isGrounded) {
      maxSpd *= GAME_CONSTANTS.GOO_SPEED_MULT;
    }

    const targetVx = moveX * maxSpd;
    const targetVz = moveZ * maxSpd;
    const accel = this.flyingTumble ? 1.2 : this.isGrounded ? (inStickyGoo ? 6.5 : 15.0) : 6.5;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, dt * accel);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, dt * accel);

    // Lighter air drag while launched flying by a car so you soar convincingly!
    const kbDrag = this.flyingTumble ? (this.isGrounded ? 4.8 : 0.75) : 5.8;
    this.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * kbDrag));
    const totalVx = this.velocity.x + this.knockbackVel.x;
    const totalVz = this.velocity.z + this.knockbackVel.z;

    const prevX = this.position.x;
    const prevZ = this.position.z;

    this.position.x += totalVx * dt;
    this.position.z += totalVz * dt;

    // Playable City Boundary Clamp
    const B = CITY_GRID.PLAYABLE_BOUNDS;
    const pRad = 0.38;
    if (this.position.x < B.minX) {
      this.position.x = B.minX;
      this.knockbackVel.x = -this.knockbackVel.x * 0.4;
    }
    if (this.position.x > B.maxX) {
      this.position.x = B.maxX;
      this.knockbackVel.x = -this.knockbackVel.x * 0.4;
    }
    if (this.position.z < B.minZ) {
      this.position.z = B.minZ;
      this.knockbackVel.z = -this.knockbackVel.z * 0.4;
    }
    if (this.position.z > B.maxZ) {
      this.position.z = B.maxZ;
      this.knockbackVel.z = -this.knockbackVel.z * 0.4;
    }

    // 3D Collider Push-Out
    const cols = world.colliders;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.maxY <= this.position.y + 0.34 || c.minY >= this.position.y + 1.65) continue;
        if (this.position.x + pRad < c.minX || this.position.x - pRad > c.maxX) continue;
        if (this.position.z + pRad < c.minZ || this.position.z - pRad > c.maxZ) continue;

        const cx = Math.max(c.minX, Math.min(c.maxX, this.position.x));
        const cz = Math.max(c.minZ, Math.min(c.maxZ, this.position.z));
        const dx = this.position.x - cx;
        const dz = this.position.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < pRad * pRad) {
          if (d2 > 1e-5) {
            const d = Math.sqrt(d2);
            const push = pRad - d;
            this.position.x += (dx / d) * push;
            this.position.z += (dz / d) * push;
          } else {
            const pL = Math.abs(this.position.x - c.minX);
            const pR = Math.abs(c.maxX - this.position.x);
            const pN = Math.abs(this.position.z - c.minZ);
            const pS = Math.abs(c.maxZ - this.position.z);
            const m = Math.min(pL, pR, pN, pS);
            if (m === pL) this.position.x = c.minX - pRad;
            else if (m === pR) this.position.x = c.maxX + pRad;
            else if (m === pN) this.position.z = c.minZ - pRad;
            else this.position.z = c.maxZ + pRad;
          }
          if (this.flyingTumble) {
            this.knockbackVel.multiplyScalar(0.5);
          }
        }
      }
    }

    // Ground / Stair Height & Gravity (with playful bounce when landing from car launch!)
    const groundY = world.getGroundHeight(this.position.x, this.position.z, this.position.y);
    if (!this.isGrounded || this.velocity.y > 0) {
      this.velocity.y -= GAME_CONSTANTS.GRAVITY * dt;
      this.position.y += this.velocity.y * dt;
      if (this.flyingTumble) {
        this.tumbleSpin += dt * 11.5;
      }
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        if (this.flyingTumble && this.tumbleBounces < 1 && Math.abs(this.velocity.y) > 4.5) {
          // One comical rubber bounce off the pavement then roll to feet!
          this.tumbleBounces++;
          this.velocity.y = Math.abs(this.velocity.y) * 0.36;
          this.knockbackVel.multiplyScalar(0.62);
        } else {
          this.velocity.y = 0;
          this.isGrounded = true;
          if (this.flyingTumble) {
            this.flyingTumble = false;
            this.stunTimer = Math.min(this.stunTimer, 0.25);
          }
        }
      }
    } else {
      if (this.position.y > groundY + 0.65) {
        this.isGrounded = false;
      } else {
        this.position.y += (groundY - this.position.y) * Math.min(1, dt * 26);
        if (Math.abs(this.position.y - groundY) < 0.015) {
          this.position.y = groundY;
        }
      }
    }

    // Facing rotation & slipper steps
    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    const speedNorm = moved / Math.max(dt, 0.001);
    this.isMoving = speedNorm > 0.35;

    if (canMove) {
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 15);
    }

    if (this.isGrounded && !this.flyingTumble && moved > 0.001) {
      this.walkCycle += (moved / 1.15) * Math.PI;
      this.stepDistAccum += moved;
      if (this.stepDistAccum >= 1.18) {
        this.stepDistAccum -= 1.18;
        this.audio.playSlipperStep(this.isSprinting, world.isIndoors(this.position.x, this.position.z));
      }
    }

    this.syncTransform(speedNorm);
    // Only count intentional walking/running (not midair car flight) as walking movement for spawning!
    return this.flyingTumble ? 0 : moved;
  }

  private syncTransform(speedNorm: number): void {
    this.root.position.copy(this.position);

    if (this.flyingTumble) {
      // Hilarious airborne ragdoll cartwheel when sent flying by a car!
      this.root.position.y = this.position.y + 0.55;
      this.root.rotation.set(this.tumbleSpin, this.yaw + this.tumbleSpin * 0.45, this.tumbleSpin * 0.65);
      if (this.armL) this.armL.rotation.set(-2.4, 0, -0.8);
      if (this.armR) this.armR.rotation.set(-2.1, 0, 0.8);
      if (this.legL) this.legL.rotation.set(-0.9, 0, -0.35);
      if (this.legR) this.legR.rotation.set(0.8, 0, 0.35);
      if (this.capTailPivot) this.capTailPivot.rotation.set(1.2, 0, 0);
      return;
    }

    if (this.stunTimer > 0) {
      const t = Math.min(1, this.stunTimer / 0.35);
      this.root.rotation.set(-0.35 * Math.sin(t * Math.PI), this.yaw, 0.18 * Math.sin(t * 10));
      return;
    }

    this.root.rotation.set(0, this.yaw, 0);

    const runRatio = Math.min(1.4, speedNorm / GAME_CONSTANTS.WALK_SPEED);
    const swing = Math.sin(this.walkCycle) * 0.72 * Math.min(1.15, runRatio);
    const bounce = Math.abs(Math.sin(this.walkCycle)) * 0.065 * Math.min(1, runRatio);

    if (!this.isGrounded) {
      if (this.bodyPivot) {
        this.bodyPivot.position.y = this.bodyBaseY + 0.04;
        this.bodyPivot.rotation.set(0.18, 0, 0);
      }
      if (this.legL) this.legL.rotation.set(-0.65, 0, 0);
      if (this.legR) this.legR.rotation.set(0.55, 0, 0);
      if (this.armL) this.armL.rotation.set(-0.85, 0, -0.30);
      if (this.armR) this.armR.rotation.set(-0.85, 0, 0.30);
      if (this.capTailPivot) {
        this.capTailPivot.rotation.set(0.55 - this.velocity.y * 0.06, 0, 0);
      }
      return;
    }

    const lean = 0.04 + runRatio * 0.14;
    const sway = Math.cos(this.walkCycle) * 0.05 * Math.min(1, runRatio);

    if (this.bodyPivot) {
      this.bodyPivot.position.y = this.bodyBaseY + bounce;
      this.bodyPivot.rotation.set(lean, Math.sin(this.walkCycle) * 0.06 * runRatio, sway);
    }
    if (this.headPivot) {
      this.headPivot.rotation.set(-lean * 0.4, 0, -sway * 0.5);
    }
    if (this.capTailPivot) {
      const idleSway = Math.sin(performance.now() * 0.0024) * 0.06;
      this.capTailPivot.rotation.set(
        runRatio * 0.35 + bounce * 1.8,
        Math.sin(this.walkCycle) * 0.22 * runRatio + idleSway,
        sway * 2.2
      );
    }
    if (this.legL) this.legL.rotation.set(-swing, 0, 0);
    if (this.legR) this.legR.rotation.set(swing, 0, 0);
    if (this.armL) this.armL.rotation.set(swing * 0.85, 0, -0.06 - runRatio * 0.06);
    if (this.armR) this.armR.rotation.set(-swing * 0.85, 0, 0.06 + runRatio * 0.06);
  }
}
