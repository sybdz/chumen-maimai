import * as THREE from 'three';
import type { AudioSynth } from './AudioSynth';
import type { BuiltCityWorld, DestructibleBuilding, OpenableWall } from './CityWorld';
import { CITY_GRID, GAME_CONSTANTS } from './config';

export interface PlayerMoveInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jumpPressed: boolean;
  suctionActive: boolean;
  firingFlame: boolean;
  camYaw: number;
}

export interface PlayerUpdateReport {
  movedDist: number;
  justLandedGiantSlam: boolean;
  rammedBuildings: DestructibleBuilding[];
  rammedWalls: OpenableWall[];
}

export class PlayerController {
  public root = new THREE.Group();
  private humanModel: THREE.Group;
  private giantMaggotGroup: THREE.Group;
  private giantSegments: THREE.Mesh[] = [];
  private flamethrowerGroup: THREE.Group;
  private flameNozzleTip = new THREE.Object3D();
  private pilotFlameMesh: THREE.Mesh;
  private suctionVortexGroup: THREE.Group;

  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public yaw = 0;

  // Hunger replaces SAN! Hunger == 0 -> SUPER INVINCIBLE GIANT MAGGOT!
  public hunger = GAME_CONSTANTS.MAX_HUNGER;
  public stamina = GAME_CONSTANTS.MAX_STAMINA;
  public speedBoostTimer = 0;
  public cuminBuffTimer = 0;
  public hasGloves = false;
  public hasFlamethrower = false;
  public hasVacuumAmp = false;
  public isGiantMaggot = false;

  public isGrounded = true;
  public isSprinting = false;
  public isMoving = false;
  public stunTimer = 0;
  public wakeUpTimer = 0;
  public flyingTumble = false;

  private firstPersonHidden = false;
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
  private slitherPhase = 0;
  private stepDistAccum = 0;
  private knockbackVel = new THREE.Vector3();
  private tumbleSpin = 0;
  private tumbleBounces = 0;
  private audio: AudioSynth;

  constructor(playerModel: THREE.Group, audio: AudioSynth) {
    this.audio = audio;
    this.humanModel = playerModel.clone(true);
    this.root.add(this.humanModel);

    this.bodyPivot = this.humanModel.getObjectByName('BodyPivot') ?? null;
    this.headPivot = this.humanModel.getObjectByName('HeadPivot') ?? null;
    this.capTailPivot = this.humanModel.getObjectByName('CapTailPivot') ?? null;
    this.gasMaskPivot = this.humanModel.getObjectByName('GasMaskPivot') ?? null;
    this.armL = this.humanModel.getObjectByName('Arm_L') ?? null;
    this.armR = this.humanModel.getObjectByName('Arm_R') ?? null;
    this.legL = this.humanModel.getObjectByName('Leg_L') ?? null;
    this.legR = this.humanModel.getObjectByName('Leg_R') ?? null;

    if (this.gasMaskPivot) this.gasMaskPivot.visible = false;
    if (this.bodyPivot) {
      this.bodyBaseY = this.bodyPivot.position.y;
    }

    // 1. Build 3D Held Flamethrower (attached to right arm!)
    const { grp: flameGrp, pilot } = this.buildFlamethrowerMesh();
    this.flamethrowerGroup = flameGrp;
    this.pilotFlameMesh = pilot;
    if (this.armR) {
      this.armR.add(this.flamethrowerGroup);
      this.flamethrowerGroup.position.set(0.06, -0.42, 0.22);
    } else {
      this.humanModel.add(this.flamethrowerGroup);
      this.flamethrowerGroup.position.set(0.35, 1.05, 0.35);
    }
    this.flamethrowerGroup.visible = false;

    // 2. Build Q-Key Maggot Suction Vortex Rings!
    this.suctionVortexGroup = this.buildSuctionVortexMesh();
    this.suctionVortexGroup.visible = false;
    this.root.add(this.suctionVortexGroup);

    // 3. Build SUPER INVINCIBLE GIANT MAGGOT FORM (complete with tiny sleeping cap & golden halo!)
    this.giantMaggotGroup = this.buildSuperGiantMaggotMesh();
    this.giantMaggotGroup.visible = false;
    this.root.add(this.giantMaggotGroup);
  }

  private buildFlamethrowerMesh(): { grp: THREE.Group; pilot: THREE.Mesh } {
    const grp = new THREE.Group();
    const mSteel = new THREE.MeshStandardMaterial({ color: 0x252a32, metalness: 0.82, roughness: 0.28 });
    const mDark = new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.35, roughness: 0.65 });
    const mRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.28, roughness: 0.30 });
    const mBrass = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.88, roughness: 0.20 });
    const mDial = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 });

    // Main receiver & tapered heavy barrel
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.34), mSteel);
    receiver.position.set(0, 0, 0.05);
    grp.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.86, 16), mSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, 0.44);
    grp.add(barrel);

    // Brass heat-shield shroud + cooling collar rings
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.30, 16), mBrass);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.01, 0.72);
    grp.add(shroud);

    for (const cz of [0.34, 0.46, 0.58]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.014, 8, 16), mBrass);
      ring.position.set(0, 0.01, cz);
      grp.add(ring);
    }

    // Twin underslung pressurized red propane canisters + brass valve + gauge
    for (const sx of [-0.068, 0.068]) {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.42, 14), mRed);
      canister.position.set(sx, -0.14, 0.18);
      grp.add(canister);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.045, 14), mBrass);
      band.position.set(sx, -0.14, 0.18);
      grp.add(band);
    }

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.20, 0.085), mDark);
    grip.position.set(0, -0.14, -0.06);
    grip.rotation.x = 0.28;
    grp.add(grip);

    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 14), mDial);
    gauge.position.set(0.075, 0.07, 0.08);
    gauge.rotation.z = Math.PI / 2;
    grp.add(gauge);

    // Igniter bracket & glowing blue plasma pilot flame
    const igniter = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), mBrass);
    igniter.position.set(0, 0.06, 0.88);
    grp.add(igniter);

    const pilot = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.16, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    pilot.position.set(0, 0.10, 0.91);
    grp.add(pilot);

    this.flameNozzleTip.position.set(0, 0.01, 0.96);
    grp.add(this.flameNozzleTip);

    return { grp, pilot };
  }

  private buildSuctionVortexMesh(): THREE.Group {
    const grp = new THREE.Group();
    const colors = [0x38bdf8, 0xfde047, 0x67e8f9];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        opacity: 0.48 - i * 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1 + i * 0.95, 1.32 + i * 0.95, 28), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25 + i * 0.35;
      grp.add(ring);
    }
    return grp;
  }

  private buildSuperGiantMaggotMesh(): THREE.Group {
    const grp = new THREE.Group();
    const mPearlGold = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xd97706,
      emissiveIntensity: 0.32,
      roughness: 0.24,
      metalness: 0.12,
    });
    const mRing = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xb45309,
      emissiveIntensity: 0.22,
      roughness: 0.32,
    });
    const sphereGeo = new THREE.SphereGeometry(0.5, 16, 12);

    // 9 Plump Shimmering Golden-Pearl Segments (4.6m long!)
    const segCount = 9;
    for (let i = 0; i < segCount; i++) {
      const u = i / (segCount - 1); // 0 = tail, 1 = head
      const taper = 0.58 + Math.sin(u * Math.PI) * 0.56;
      const seg = new THREE.Mesh(sphereGeo, i % 2 === 0 ? mPearlGold : mRing);
      seg.scale.set(1.75 * taper, 1.48 * taper, 1.25 * taper);
      seg.position.set(0, 0.78 * taper, (u - 0.5) * 4.4);
      seg.castShadow = true;
      seg.receiveShadow = true;
      grp.add(seg);
      this.giantSegments.push(seg);

      // Head details on front-most segment!
      if (i === segCount - 1) {
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
        const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(sphereGeo, eyeMat);
          eye.scale.setScalar(0.18);
          eye.position.set(side * 0.24, 0.2, 0.42);
          seg.add(eye);
          const glint = new THREE.Mesh(sphereGeo, sparkMat);
          glint.scale.setScalar(0.06);
          glint.position.set(side * 0.26, 0.24, 0.48);
          seg.add(glint);
        }

        // Plush Iconic Sleeping Nightcap + Sacred Golden Halo perched on the Giant Maggot's head!
        const capMat = new THREE.MeshStandardMaterial({ color: 0x5688c7, roughness: 0.78 });
        const pomMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 });
        const haloMat = new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.4,
          roughness: 0.2,
          metalness: 0.7,
        });
        const brim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.065, 10, 20), pomMat);
        brim.rotation.x = Math.PI / 2 - 0.35;
        brim.position.set(0, 0.44, 0.05);
        seg.add(brim);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.68, 16), capMat);
        cap.position.set(0, 0.68, -0.05);
        cap.rotation.x = -0.35;
        seg.add(cap);
        const pom = new THREE.Mesh(sphereGeo, pomMat);
        pom.scale.setScalar(0.16);
        pom.position.set(0, 0.99, -0.22);
        seg.add(pom);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.038, 10, 28), haloMat);
        halo.rotation.x = Math.PI / 2;
        halo.position.set(0, 1.18, -0.02);
        seg.add(halo);
      }
    }

    return grp;
  }

  public syncEquipmentVisuals(): void {
    this.flamethrowerGroup.visible = this.hasFlamethrower && !this.isGiantMaggot;
    this.humanModel.visible = !this.isGiantMaggot && !this.firstPersonHidden;
    this.giantMaggotGroup.visible = this.isGiantMaggot && !this.firstPersonHidden;
  }

  public setFirstPersonHidden(hideBody: boolean): void {
    this.firstPersonHidden = hideBody;
    this.syncEquipmentVisuals();
  }

  public enterGiantMaggotForm(): void {
    if (this.isGiantMaggot) return;
    this.isGiantMaggot = true;
    this.flyingTumble = false;
    this.stunTimer = 0;
    this.knockbackVel.set(0, 0, 0);
    this.syncEquipmentVisuals();
  }

  public exitGiantMaggotForm(): void {
    if (!this.isGiantMaggot) return;
    this.isGiantMaggot = false;
    this.syncEquipmentVisuals();
  }

  /** World position of the flame emission point (handheld nozzle OR Giant Maggot's divine mouth!) */
  public getFlameOrigin(camPos: THREE.Vector3, camDir: THREE.Vector3, firstPerson: boolean): THREE.Vector3 {
    if (firstPerson) {
      return camPos.clone().addScaledVector(camDir, 0.85).add(new THREE.Vector3(0, -0.24, 0));
    }
    if (this.isGiantMaggot) {
      return new THREE.Vector3(
        this.position.x + Math.sin(this.yaw) * 2.5,
        this.position.y + 1.0,
        this.position.z + Math.cos(this.yaw) * 2.5
      );
    }
    const out = new THREE.Vector3();
    this.flameNozzleTip.getWorldPosition(out);
    return out;
  }

  public resetForNewDay(keepGear: boolean): void {
    const sp = CITY_GRID.HOME.spawnPos;
    this.position.set(sp.x, sp.y, sp.z);
    this.velocity.set(0, 0, 0);
    this.knockbackVel.set(0, 0, 0);
    this.yaw = Math.PI * 0.5;
    this.hunger = GAME_CONSTANTS.MAX_HUNGER;
    this.stamina = GAME_CONSTANTS.MAX_STAMINA;
    this.speedBoostTimer = 0;
    this.cuminBuffTimer = 0;
    this.stunTimer = 0;
    this.wakeUpTimer = 0.85;
    this.flyingTumble = false;
    this.isGiantMaggot = false;
    this.tumbleSpin = 0;
    this.tumbleBounces = 0;
    this.isGrounded = true;
    this.isSprinting = false;
    this.isMoving = false;
    this.walkCycle = 0;
    this.stepDistAccum = 0;

    if (!keepGear) {
      this.hasGloves = false;
      this.hasFlamethrower = false;
      this.hasVacuumAmp = false;
    }
    this.syncEquipmentVisuals();
    this.syncTransform(0, false, false);
  }

  public applyKnockback(kx: number, kz: number, stunSec = 0.28): void {
    if (this.isGiantMaggot) return; // SUPER INVINCIBLE!
    this.knockbackVel.x += kx;
    this.knockbackVel.z += kz;
    this.velocity.y = Math.max(this.velocity.y, 2.8);
    this.isGrounded = false;
    this.stunTimer = Math.max(this.stunTimer, stunSec);
  }

  public launchFlying(vx: number, vy: number, vz: number): void {
    if (this.isGiantMaggot) return; // SUPER INVINCIBLE!
    this.knockbackVel.set(vx, 0, vz);
    this.velocity.x = 0;
    this.velocity.z = 0;
    this.velocity.y = vy;
    this.isGrounded = false;
    this.flyingTumble = true;
    this.tumbleSpin = 0;
    this.tumbleBounces = 0;
    this.stunTimer = 1.45;
  }

  public update(dt: number, input: PlayerMoveInput, world: BuiltCityWorld, inStickyGoo = false): PlayerUpdateReport {
    const report: PlayerUpdateReport = {
      movedDist: 0,
      justLandedGiantSlam: false,
      rammedBuildings: [],
      rammedWalls: [],
    };

    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.cuminBuffTimer > 0) this.cuminBuffTimer = Math.max(0, this.cuminBuffTimer - dt);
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

    const wantsSprint = canMove && input.sprint && (this.isGiantMaggot || this.stamina > 4);
    this.isSprinting = wantsSprint;
    if (wantsSprint && !this.isGiantMaggot) {
      const drain = this.speedBoostTimer > 0 ? 10 : 18;
      this.stamina = Math.max(0, this.stamina - drain * dt);
    } else {
      const regen = (canMove ? 15 : 28) * (this.speedBoostTimer > 0 ? 1.6 : 1.0);
      this.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, this.stamina + regen * dt);
    }

    // Jump (or Giant Maggot Seismic Flop!)
    if (input.jumpPressed && this.isGrounded && !this.flyingTumble && this.stunTimer <= 0 && this.wakeUpTimer <= 0.2) {
      this.velocity.y = this.isGiantMaggot ? GAME_CONSTANTS.GIANT_JUMP_VELOCITY : GAME_CONSTANTS.JUMP_VELOCITY;
      this.isGrounded = false;
      this.audio.playJump();
    }

    let maxSpd = this.isGiantMaggot
      ? wantsSprint
        ? GAME_CONSTANTS.GIANT_MAGGOT_SPRINT_SPEED
        : GAME_CONSTANTS.GIANT_MAGGOT_WALK_SPEED
      : wantsSprint
        ? GAME_CONSTANTS.SPRINT_SPEED
        : GAME_CONSTANTS.WALK_SPEED;

    if (this.speedBoostTimer > 0) maxSpd *= GAME_CONSTANTS.SPEED_BOOST_MULT;
    if (inStickyGoo && this.isGrounded && !this.isGiantMaggot) maxSpd *= GAME_CONSTANTS.GOO_SPEED_MULT;

    const targetVx = moveX * maxSpd;
    const targetVz = moveZ * maxSpd;
    const accel = this.flyingTumble ? 1.2 : this.isGrounded ? (inStickyGoo && !this.isGiantMaggot ? 6.5 : 15.0) : 6.5;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, dt * accel);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, dt * accel);

    const kbDrag = this.flyingTumble ? (this.isGrounded ? 4.8 : 0.75) : 5.8;
    this.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * kbDrag));
    const totalVx = this.velocity.x + this.knockbackVel.x;
    const totalVz = this.velocity.z + this.knockbackVel.z;

    const prevX = this.position.x;
    const prevZ = this.position.z;

    this.position.x += totalVx * dt;
    this.position.z += totalVz * dt;

    // Playable Bounds
    const B = CITY_GRID.PLAYABLE_BOUNDS;
    const pRad = this.isGiantMaggot ? 0.95 : 0.38;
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

    // Check if sprinting or Giant Maggot slams into a closed OpenableWall -> auto burst it open!
    if (this.isSprinting || this.isGiantMaggot) {
      for (const w of world.openableWalls) {
        if (w.isOpen) continue;
        if (
          Math.abs(this.position.y + 0.9 - w.interactPos.y) < 1.6 &&
          Math.hypot(this.position.x - w.interactPos.x, this.position.z - w.interactPos.z) < 1.85
        ) {
          report.rammedWalls.push(w);
        }
      }
    }

    // If SUPER INVINCIBLE GIANT MAGGOT rams a Destructible Building -> DEMOLISH IT!
    if (this.isGiantMaggot) {
      for (const b of world.destructibleBuildings) {
        if (!b.intact) continue;
        if (
          Math.abs(this.position.x - b.x) < b.hx + pRad + 0.65 &&
          Math.abs(this.position.z - b.z) < b.hz + pRad + 0.65
        ) {
          report.rammedBuildings.push(b);
        }
      }
    }

    // 3D Collider Push-Out (respects c.disabled!)
    const cols = world.colliders;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.disabled) continue;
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

    // Gravity & Ground
    const groundY = world.getGroundHeight(this.position.x, this.position.z, this.position.y);
    if (!this.isGrounded || this.velocity.y > 0) {
      const prevVy = this.velocity.y;
      this.velocity.y -= GAME_CONSTANTS.GRAVITY * dt;
      this.position.y += this.velocity.y * dt;
      if (this.flyingTumble) {
        this.tumbleSpin += dt * 11.5;
      }
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        if (this.flyingTumble && this.tumbleBounces < 1 && Math.abs(this.velocity.y) > 4.5) {
          this.tumbleBounces++;
          this.velocity.y = Math.abs(this.velocity.y) * 0.36;
          this.knockbackVel.multiplyScalar(0.62);
        } else {
          if (this.isGiantMaggot && prevVy < -4.0) {
            report.justLandedGiantSlam = true;
          }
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

    // Facing rotation (aim with camera while firing flamethrower!)
    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    const speedNorm = moved / Math.max(dt, 0.001);
    this.isMoving = speedNorm > 0.35;

    if (input.firingFlame && this.hasFlamethrower) {
      const aimYaw = input.camYaw + Math.PI;
      let diff = aimYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 18);
    } else if (canMove) {
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 15);
    }

    if (this.isGrounded && !this.flyingTumble && moved > 0.001) {
      this.walkCycle += (moved / 1.15) * Math.PI;
      this.slitherPhase += dt * (7.0 + speedNorm * 0.7);
      this.stepDistAccum += moved;
      if (this.stepDistAccum >= 1.18 && !this.isGiantMaggot) {
        this.stepDistAccum -= 1.18;
        this.audio.playSlipperStep(this.isSprinting, world.isIndoors(this.position.x, this.position.z));
      }
    } else {
      this.slitherPhase += dt * 3.4;
    }

    this.syncTransform(speedNorm, input.suctionActive, input.firingFlame);
    report.movedDist = this.flyingTumble ? 0 : moved;
    return report;
  }

  private syncTransform(speedNorm: number, suctionActive: boolean, firingFlame: boolean): void {
    this.root.position.copy(this.position);
    const now = performance.now() * 0.001;

    // Suction Vortex visual rings
    this.suctionVortexGroup.visible = suctionActive;
    if (suctionActive) {
      this.suctionVortexGroup.rotation.y = now * 5.2;
      const ampScale = this.hasVacuumAmp ? 1.55 : 1.0;
      this.suctionVortexGroup.children.forEach((ring, idx) => {
        const pulse = (0.85 + Math.sin(now * 9 - idx * 1.2) * 0.18) * ampScale;
        ring.scale.set(pulse, pulse, 1);
      });
    }

    // Pilot flame flicker on flamethrower
    if (this.hasFlamethrower) {
      const f = 0.8 + Math.sin(now * 36) * 0.3;
      this.pilotFlameMesh.scale.set(f, f * (firingFlame ? 2.2 : 1.0), f);
    }

    // SUPER INVINCIBLE GIANT MAGGOT ANIMATION!
    if (this.isGiantMaggot) {
      this.root.rotation.set(0, this.yaw, 0);
      const segCount = this.giantSegments.length;
      for (let i = 0; i < segCount; i++) {
        const seg = this.giantSegments[i];
        const u = i / (segCount - 1);
        const taper = 0.58 + Math.sin(u * Math.PI) * 0.56;
        const lat = Math.sin(this.slitherPhase - i * 0.65) * 0.34;
        const arch = Math.max(0, Math.sin(this.slitherPhase * 0.9 - i * 0.5)) * 0.28;
        seg.position.set(lat, 0.72 * taper + arch, (u - 0.5) * 4.4);
      }
      return;
    }

    // Human flying ragdoll tumble
    if (this.flyingTumble) {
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
      if (this.armR) this.armR.rotation.set(this.hasFlamethrower ? -1.35 : -0.85, 0, 0.30);
      if (this.capTailPivot) this.capTailPivot.rotation.set(0.55 - this.velocity.y * 0.06, 0, 0);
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
      const idleSway = Math.sin(now * 2.4) * 0.06;
      this.capTailPivot.rotation.set(
        runRatio * 0.35 + bounce * 1.8,
        Math.sin(this.walkCycle) * 0.22 * runRatio + idleSway,
        sway * 2.2
      );
    }
    if (this.legL) this.legL.rotation.set(-swing, 0, 0);
    if (this.legR) this.legR.rotation.set(swing, 0, 0);
    if (this.armL) this.armL.rotation.set(suctionActive ? -1.1 : swing * 0.85, 0, -0.06 - runRatio * 0.06);
    if (this.armR) {
      if (this.hasFlamethrower && firingFlame) {
        this.armR.rotation.set(-1.45 + Math.sin(now * 38) * 0.05, 0, 0.06);
      } else if (this.hasFlamethrower) {
        this.armR.rotation.set(-0.78 + swing * 0.25, 0, 0.1);
      } else {
        this.armR.rotation.set(suctionActive ? -1.1 : -swing * 0.85, 0, 0.06 + runRatio * 0.06);
      }
    }
  }
}
