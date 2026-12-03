import * as THREE from 'three';
import type { LoadedAssets } from './AssetLoader';
import type { AudioSynth } from './AudioSynth';
import type { IntersectionSignals, SignalMeshGroup, PedSignalMeshGroup } from './CityWorld';
import { CITY_GRID, type DayConfig } from './config';

export type SignalAspect = 'green' | 'yellow' | 'red';

interface IntersectionState {
  signals: IntersectionSignals;
  cycleOffset: number;
  ewAspect: SignalAspect;
  nsAspect: SignalAspect;
  pedCrossEWGreen: boolean;
  pedCrossNSGreen: boolean;
}

export type VehicleKind = 'sedan' | 'taxi' | 'suv' | 'bus' | 'van';

export interface TrafficVehicle {
  id: number;
  kind: VehicleKind;
  mesh: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1; // +1 or -1 along axis
  laneId: number;
  laneCoord: number; // fixed Z (if axis='x') or fixed X (if axis='z')
  pos: number; // coordinate along travel axis
  speed: number;
  cruiseSpeed: number;
  halfLen: number;
  halfWid: number;
  honkCooldown: number;
  hitCooldown: number;
  x: number;
  z: number;
}

export interface TrafficFeedback {
  hitByCar: boolean;
  launchX: number;
  launchY: number;
  launchZ: number;
  cameraShake: number;
  isHeavyVehicle: boolean;
}

interface LaneDef {
  laneId: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  minBound: number;
  maxBound: number;
  intersections: number[]; // intersection center coords along travel axis
}

const CYCLE_LEN = 30.0;

function setVehicleLampColor(group: SignalMeshGroup, aspect: SignalAspect): void {
  const apply = (meshes: THREE.Mesh[], on: boolean) => {
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i].material as THREE.MeshStandardMaterial;
      if (m && 'emissiveIntensity' in m) {
        m.emissiveIntensity = on ? 2.6 : 0.05;
      }
    }
  };
  apply(group.red, aspect === 'red');
  apply(group.yellow, aspect === 'yellow');
  apply(group.green, aspect === 'green');
}

function setPedLampColor(group: PedSignalMeshGroup, isGreen: boolean): void {
  for (let i = 0; i < group.green.length; i++) {
    const m = group.green[i].material as THREE.MeshStandardMaterial;
    if (m && 'emissiveIntensity' in m) m.emissiveIntensity = isGreen ? 2.4 : 0.04;
  }
  for (let i = 0; i < group.red.length; i++) {
    const m = group.red[i].material as THREE.MeshStandardMaterial;
    if (m && 'emissiveIntensity' in m) m.emissiveIntensity = !isGreen ? 2.4 : 0.04;
  }
}

export class TrafficSystem {
  private group = new THREE.Group();
  private assets: LoadedAssets;
  private audio: AudioSynth;

  private interStates: IntersectionState[] = [];
  private lanes: LaneDef[] = [];
  private vehicles: TrafficVehicle[] = [];
  private clock = 0;

  constructor(scene: THREE.Scene, assets: LoadedAssets, audio: AudioSynth) {
    this.assets = assets;
    this.audio = audio;
    scene.add(this.group);
    this.buildLanes();
  }

  private buildLanes(): void {
    let lid = 0;
    const roadXs = [...CITY_GRID.ROAD_XS];
    const roadZs = [...CITY_GRID.ROAD_ZS];
    const inOff = CITY_GRID.LANE_INNER;
    const outOff = CITY_GRID.LANE_OUTER;

    // East-West avenues (travel along X from -165 to +165)
    for (const rz of roadZs) {
      // Eastbound (+X): right-hand side is +Z
      for (const off of [inOff, outOff]) {
        this.lanes.push({
          laneId: lid++,
          axis: 'x',
          dir: 1,
          laneCoord: rz + off,
          minBound: -165,
          maxBound: 165,
          intersections: roadXs,
        });
      }
      // Westbound (-X): right-hand side is -Z
      for (const off of [inOff, outOff]) {
        this.lanes.push({
          laneId: lid++,
          axis: 'x',
          dir: -1,
          laneCoord: rz - off,
          minBound: -165,
          maxBound: 165,
          intersections: roadXs,
        });
      }
    }

    // North-South avenues (travel along Z from -230 to +78)
    for (const rx of roadXs) {
      // Southbound (+Z): right-hand side is -X
      for (const off of [inOff, outOff]) {
        this.lanes.push({
          laneId: lid++,
          axis: 'z',
          dir: 1,
          laneCoord: rx - off,
          minBound: -230,
          maxBound: 78,
          intersections: roadZs,
        });
      }
      // Northbound (-Z): right-hand side is +X
      for (const off of [inOff, outOff]) {
        this.lanes.push({
          laneId: lid++,
          axis: 'z',
          dir: -1,
          laneCoord: rx + off,
          minBound: -230,
          maxBound: 78,
          intersections: roadZs,
        });
      }
    }
  }

  public initForDay(intersections: IntersectionSignals[], dayCfg: DayConfig): void {
    this.clear();
    this.clock = 0;

    // Stagger intersection cycles smoothly so green waves look natural
    this.interStates = intersections.map((sig, idx) => ({
      signals: sig,
      cycleOffset: (idx * 5.5) % CYCLE_LEN,
      ewAspect: 'green',
      nsAspect: 'red',
      pedCrossEWGreen: false,
      pedCrossNSGreen: true,
    }));

    const kindPool: VehicleKind[] = ['sedan', 'taxi', 'suv', 'sedan', 'van', 'taxi', 'bus', 'suv'];
    // Blazing super-fast city traffic!
    const specs: Record<VehicleKind, { halfLen: number; halfWid: number; speed: number }> = {
      sedan: { halfLen: 2.32, halfWid: 0.96, speed: 40.0 },
      taxi: { halfLen: 2.32, halfWid: 0.96, speed: 45.0 },
      suv: { halfLen: 2.38, halfWid: 1.04, speed: 37.5 },
      van: { halfLen: 2.82, halfWid: 1.08, speed: 34.0 },
      bus: { halfLen: 4.75, halfWid: 1.28, speed: 31.5 },
    };

    const count = dayCfg.trafficCount;
    let vid = 1;
    for (let i = 0; i < count; i++) {
      const lane = this.lanes[i % this.lanes.length];
      // Prefer outer lane for buses and vans, inner/outer for cars
      let kind = kindPool[(i * 3 + dayCfg.day) % kindPool.length];
      if (kind === 'bus' && Math.abs(Math.abs(lane.laneCoord) % 76) < 3.5) {
        kind = 'taxi';
      }
      const sp = specs[kind];
      const tpl = this.assets.cars[kind];
      const mesh = tpl.clone(true);

      // Vary sedan paint tones subtly so streets feel alive!
      if (kind === 'sedan') {
        const sedanPalette = [0xd8dde4, 0x2c3645, 0x9e322e, 0x3b6998, 0xc7b9a5, 0x2f4f4f];
        const col = sedanPalette[i % sedanPalette.length];
        mesh.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const mat = o.material as THREE.MeshStandardMaterial;
            if (mat && mat.name && mat.name.includes('CarPaint')) {
              const cloned = mat.clone();
              cloned.color.setHex(col);
              o.material = cloned;
            }
          }
        });
      }

      // Distribute cleanly along lane avoiding intersection interiors at spawn
      const span = lane.maxBound - lane.minBound;
      const slotInLane = Math.floor(i / this.lanes.length);
      let pos = lane.minBound + ((slotInLane * 68 + (i * 23) % 52) % span);
      // Nudge clear of intersection box centers
      for (const ic of lane.intersections) {
        if (Math.abs(pos - ic) < 15) {
          pos += 18 * lane.dir;
        }
      }

      const x = lane.axis === 'x' ? pos : lane.laneCoord;
      const z = lane.axis === 'z' ? pos : lane.laneCoord;
      mesh.position.set(x, 0, z);
      mesh.rotation.y =
        lane.axis === 'x'
          ? lane.dir === 1
            ? Math.PI / 2
            : -Math.PI / 2
          : lane.dir === 1
            ? 0
            : Math.PI;
      this.group.add(mesh);

      this.vehicles.push({
        id: vid++,
        kind,
        mesh,
        axis: lane.axis,
        dir: lane.dir,
        laneId: lane.laneId,
        laneCoord: lane.laneCoord,
        pos,
        speed: sp.speed * 0.75 * dayCfg.carSpeedScale,
        cruiseSpeed: sp.speed * (0.92 + ((i * 17) % 16) * 0.01) * dayCfg.carSpeedScale,
        halfLen: sp.halfLen,
        halfWid: sp.halfWid,
        honkCooldown: 0,
        hitCooldown: 0,
        x,
        z,
      });
    }

    this.updateSignals(0);
  }

  public clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.vehicles.length = 0;
    this.interStates.length = 0;
  }

  public getVehicles(): readonly TrafficVehicle[] {
    return this.vehicles;
  }

  public getIntersectionStates(): readonly IntersectionState[] {
    return this.interStates;
  }

  private getSignalAt(ix: number, iz: number): IntersectionState | null {
    for (let i = 0; i < this.interStates.length; i++) {
      const st = this.interStates[i];
      if (Math.abs(st.signals.ix - ix) < 1 && Math.abs(st.signals.iz - iz) < 1) {
        return st;
      }
    }
    return null;
  }

  private updateSignals(dt: number): void {
    this.clock += dt;
    for (let i = 0; i < this.interStates.length; i++) {
      const st = this.interStates[i];
      const t = (this.clock + st.cycleOffset) % CYCLE_LEN;
      let ew: SignalAspect = 'red';
      let ns: SignalAspect = 'red';
      let pedEW = false;
      let pedNS = false;

      if (t < 12.0) {
        ew = 'green';
        ns = 'red';
        pedNS = true;
      } else if (t < 14.0) {
        ew = 'yellow';
        ns = 'red';
      } else if (t < 15.0) {
        ew = 'red';
        ns = 'red';
      } else if (t < 27.0) {
        ew = 'red';
        ns = 'green';
        pedEW = true;
      } else if (t < 29.0) {
        ew = 'red';
        ns = 'yellow';
      } else {
        ew = 'red';
        ns = 'red';
      }

      if (
        ew !== st.ewAspect ||
        ns !== st.nsAspect ||
        pedEW !== st.pedCrossEWGreen ||
        pedNS !== st.pedCrossNSGreen ||
        dt === 0
      ) {
        st.ewAspect = ew;
        st.nsAspect = ns;
        st.pedCrossEWGreen = pedEW;
        st.pedCrossNSGreen = pedNS;
        setVehicleLampColor(st.signals.ewTraffic, ew);
        setVehicleLampColor(st.signals.nsTraffic, ns);
        setPedLampColor(st.signals.pedCrossEW, pedEW);
        setPedLampColor(st.signals.pedCrossNS, pedNS);
      }
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, playerGroundedY: number): TrafficFeedback {
    this.updateSignals(dt);

    const fb: TrafficFeedback = {
      hitByCar: false,
      launchX: 0,
      launchY: 0,
      launchZ: 0,
      cameraShake: 0,
      isHeavyVehicle: false,
    };

    const playerOnRoadLevel = playerPos.y < 1.2 && playerGroundedY < 0.25;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.honkCooldown > 0) v.honkCooldown -= dt;
      if (v.hitCooldown > 0) v.hitCooldown -= dt;

      const lane = this.lanes[v.laneId];
      let targetSpeed = v.cruiseSpeed;
      let brakeForce = 44.0;

      // 1. Check upcoming red/yellow traffic light stop line (high-speed lookahead & crisp stopping!)
      const stopOffset = 11.4;
      const frontPos = v.pos + v.dir * v.halfLen;

      for (let k = 0; k < lane.intersections.length; k++) {
        const ic = lane.intersections[k];
        const stopLine = ic - v.dir * stopOffset;
        const distToStop = (stopLine - frontPos) * v.dir;
        if (distToStop > -0.6 && distToStop < 56.0) {
          const ix = v.axis === 'x' ? ic : Math.round(v.laneCoord / 76) * 76;
          const iz = v.axis === 'z' ? ic : Math.round(v.laneCoord / 76) * 76;
          const sig = this.getSignalAt(ix, iz);
          if (sig) {
            const aspect = v.axis === 'x' ? sig.ewAspect : sig.nsAspect;
            const mustStop = aspect === 'red' || (aspect === 'yellow' && distToStop > 10.0);
            if (mustStop) {
              if (distToStop <= 0.9) {
                targetSpeed = 0;
                brakeForce = 68.0;
              } else {
                const safeV = Math.sqrt(Math.max(0, 2 * 34.0 * (distToStop - 0.6)));
                targetSpeed = Math.min(targetSpeed, safeV);
                brakeForce = Math.max(brakeForce, 52.0);
              }
            }
          }
        }
      }

      // 2. Check vehicle directly ahead in the same lane (high-speed car-following!)
      const span = lane.maxBound - lane.minBound;
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const o = this.vehicles[j];
        if (o.laneId !== v.laneId) continue;
        let aheadCenter = (o.pos - v.pos) * v.dir;
        if (aheadCenter < -span * 0.5) aheadCenter += span;
        if (aheadCenter <= 0 || aheadCenter > 48) continue;

        const gap = aheadCenter - v.halfLen - o.halfLen;
        if (gap < 2.6) {
          targetSpeed = 0;
          brakeForce = 72.0;
        } else if (gap < 42.0) {
          const followV = Math.min(o.speed + (gap - 3.5) * 1.1, Math.sqrt(2 * 32.0 * Math.max(0, gap - 2.4)));
          targetSpeed = Math.min(targetSpeed, Math.max(0, followV));
        }
      }

      // 3. Honk wildly if Player is in the lane ahead (barely slows down — watch out!)
      if (playerOnRoadLevel) {
        const latDist = Math.abs((v.axis === 'x' ? playerPos.z : playerPos.x) - v.laneCoord);
        const fwdDist = ((v.axis === 'x' ? playerPos.x : playerPos.z) - frontPos) * v.dir;
        if (latDist < v.halfWid + 0.85 && fwdDist > -0.3 && fwdDist < 24.0) {
          if (v.speed > 5.0 && v.honkCooldown <= 0) {
            v.honkCooldown = 1.1;
            this.audio.playCarHorn(v.kind === 'bus' || v.kind === 'van');
          }
        }
      }

      // 4. Integrate super-fast acceleration & crisp braking
      if (targetSpeed < v.speed) {
        v.speed = Math.max(targetSpeed, v.speed - brakeForce * dt);
      } else {
        const accel = v.kind === 'bus' ? 24.0 : 34.0;
        v.speed = Math.min(targetSpeed, v.speed + accel * dt);
      }

      const prevPos = v.pos;
      v.pos += v.dir * v.speed * dt;
      let wrapped = false;
      if (v.dir === 1 && v.pos > lane.maxBound) {
        v.pos = lane.minBound;
        wrapped = true;
      } else if (v.dir === -1 && v.pos < lane.minBound) {
        v.pos = lane.maxBound;
        wrapped = true;
      }

      v.x = v.axis === 'x' ? v.pos : v.laneCoord;
      v.z = v.axis === 'z' ? v.pos : v.laneCoord;
      v.mesh.position.set(v.x, 0, v.z);

      // 5. Anti-tunneling Swept Player-Vehicle Collision -> HUGE comical launch flight!
      if (!wrapped && playerPos.y < 1.95) {
        const pRad = 0.44;
        const minAxis = Math.min(prevPos, v.pos) - v.halfLen - pRad;
        const maxAxis = Math.max(prevPos, v.pos) + v.halfLen + pRad;
        const playerAxis = v.axis === 'x' ? playerPos.x : playerPos.z;
        const playerLat = v.axis === 'x' ? playerPos.z : playerPos.x;

        if (playerAxis >= minAxis && playerAxis <= maxAxis && Math.abs(playerLat - v.laneCoord) < v.halfWid + pRad) {
          const hx = v.axis === 'x' ? v.halfLen : v.halfWid;
          const hz = v.axis === 'z' ? v.halfLen : v.halfWid;
          const dx = playerPos.x - v.x;
          const dz = playerPos.z - v.z;
          const penX = hx + pRad - Math.abs(dx);
          const penZ = hz + pRad - Math.abs(dz);
          let nx = 0;
          let nz = 0;
          if (penX < penZ) {
            nx = dx >= 0 ? 1 : -1;
            playerPos.x = v.x + nx * (hx + pRad + 0.05);
          } else {
            nz = dz >= 0 ? 1 : -1;
            playerPos.z = v.z + nz * (hz + pRad + 0.05);
          }

          if (v.speed > 2.5 && v.hitCooldown <= 0) {
            v.hitCooldown = 0.95;
            const isHeavy = v.kind === 'bus' || v.kind === 'van';
            const horizLaunch = Math.min(38.0, (isHeavy ? 18.0 : 14.0) + v.speed * 0.58);
            const upLaunch = Math.min(20.0, (isHeavy ? 14.5 : 11.5) + v.speed * 0.22);
            const sideKick = (Math.random() - 0.5) * 7.5;

            fb.hitByCar = true;
            fb.isHeavyVehicle = isHeavy;
            fb.launchX += v.axis === 'x' ? v.dir * horizLaunch : nx * horizLaunch * 0.65 + sideKick;
            fb.launchZ += v.axis === 'z' ? v.dir * horizLaunch : nz * horizLaunch * 0.65 + sideKick;
            fb.launchY = Math.max(fb.launchY, upLaunch);
            fb.cameraShake = Math.max(fb.cameraShake, isHeavy ? 0.95 : 0.78);
            this.audio.playCarCrash();
          }
        }
      }
    }

    return fb;
  }
}
