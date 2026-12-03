import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MaggotType } from './config';

export interface MaggotMeshPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  lengthSpan: number;
}

export interface LoadedAssets {
  playerScene: THREE.Group;
  maggots: Record<MaggotType, MaggotMeshPart[]>;
  cars: {
    sedan: THREE.Group;
    taxi: THREE.Group;
    suv: THREE.Group;
    bus: THREE.Group;
    van: THREE.Group;
  };
  trafficLight: THREE.Group;
  pedSignal: THREE.Group;
  streetlamp: THREE.Group;
  tree: THREE.Group;
  busStop: THREE.Group;
  bench: THREE.Group;
  scooter: THREE.Group;
  trashBin: THREE.Group;
  parkPavilion: THREE.Group;
  bed: THREE.Group;
  nightstand: THREE.Group;
  desk: THREE.Group;
  wardrobe: THREE.Group;
  shelf: THREE.Group;
  fridge: THREE.Group;
  counter: THREE.Group;
  clerk: THREE.Group;
  arcadeMaimai: THREE.Group;
  arcadeClaw: THREE.Group;
  arcadeRacer: THREE.Group;
  arcadeRhythm: THREE.Group;
  buildings: {
    resA: THREE.Group;
    resB: THREE.Group;
    comA: THREE.Group;
    comB: THREE.Group;
  };
}

const MODEL_PATHS = {
  player: './models/player.glb',
  worm_basic: './models/worm_basic.glb',
  worm_fat: './models/worm_fat.glb',
  worm_jumper: './models/worm_jumper.glb',
  worm_stink: './models/worm_stink.glb',
  car_sedan: './models/car_sedan.glb',
  car_taxi: './models/car_taxi.glb',
  car_suv: './models/car_suv.glb',
  car_bus: './models/car_bus.glb',
  car_van: './models/car_van.glb',
  trafficLight: './models/prop_traffic_light.glb',
  pedSignal: './models/prop_ped_signal.glb',
  streetlamp: './models/prop_streetlamp.glb',
  tree: './models/prop_tree.glb',
  busStop: './models/prop_bus_stop.glb',
  bench: './models/prop_bench.glb',
  scooter: './models/prop_scooter.glb',
  trashBin: './models/prop_trash_bin.glb',
  parkPavilion: './models/prop_park_pavilion.glb',
  bed: './models/prop_bed.glb',
  nightstand: './models/prop_nightstand.glb',
  desk: './models/prop_desk.glb',
  wardrobe: './models/prop_wardrobe.glb',
  shelf: './models/prop_shelf.glb',
  fridge: './models/prop_fridge.glb',
  counter: './models/prop_counter.glb',
  clerk: './models/npc_clerk.glb',
  arcadeMaimai: './models/arcade_maimai.glb',
  arcadeClaw: './models/arcade_claw.glb',
  arcadeRacer: './models/arcade_racer.glb',
  arcadeRhythm: './models/arcade_rhythm.glb',
  resA: './models/bldg_res_a.glb',
  resB: './models/bldg_res_b.glb',
  comA: './models/bldg_com_a.glb',
  comB: './models/bldg_com_b.glb',
} as const;

export class AssetLoader {
  private loader = new GLTFLoader();

  private loadGLB(url: string): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          resolve(root);
        },
        undefined,
        (err) => reject(new Error(`加载模型失败 ${url}: ${String(err)}`))
      );
    });
  }

  private extractMaggotParts(root: THREE.Group): MaggotMeshPart[] {
    root.updateMatrixWorld(true);
    const fullBox = new THREE.Box3().setFromObject(root);
    const lengthSpan = Math.max(0.35, fullBox.max.z - fullBox.min.z);
    // Center geometry around physics body center (so rigid body rotation rotates around body centroid!)
    const center = new THREE.Vector3();
    fullBox.getCenter(center);

    const parts: MaggotMeshPart[] = [];
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const bakedGeo = child.geometry.clone();
      bakedGeo.applyMatrix4(child.matrixWorld);
      bakedGeo.translate(-center.x, -center.y, -center.z);

      if (Array.isArray(child.material)) {
        child.material.forEach((mat) => {
          parts.push({ geometry: bakedGeo, material: mat, lengthSpan });
        });
      } else {
        parts.push({ geometry: bakedGeo, material: child.material, lengthSpan });
      }
    });
    return parts;
  }

  public async loadAll(onProgress?: (pct: number) => void): Promise<LoadedAssets> {
    const keys = Object.keys(MODEL_PATHS) as (keyof typeof MODEL_PATHS)[];
    let done = 0;
    const loaded: Partial<Record<keyof typeof MODEL_PATHS, THREE.Group>> = {};

    await Promise.all(
      keys.map(async (k) => {
        const scene = await this.loadGLB(MODEL_PATHS[k]);
        loaded[k] = scene;
        done++;
        onProgress?.(done / keys.length);
      })
    );

    return {
      playerScene: loaded.player!,
      maggots: {
        basic: this.extractMaggotParts(loaded.worm_basic!),
        fat: this.extractMaggotParts(loaded.worm_fat!),
        jumper: this.extractMaggotParts(loaded.worm_jumper!),
        stink: this.extractMaggotParts(loaded.worm_stink!),
      },
      cars: {
        sedan: loaded.car_sedan!,
        taxi: loaded.car_taxi!,
        suv: loaded.car_suv!,
        bus: loaded.car_bus!,
        van: loaded.car_van!,
      },
      trafficLight: loaded.trafficLight!,
      pedSignal: loaded.pedSignal!,
      streetlamp: loaded.streetlamp!,
      tree: loaded.tree!,
      busStop: loaded.busStop!,
      bench: loaded.bench!,
      scooter: loaded.scooter!,
      trashBin: loaded.trashBin!,
      parkPavilion: loaded.parkPavilion!,
      bed: loaded.bed!,
      nightstand: loaded.nightstand!,
      desk: loaded.desk!,
      wardrobe: loaded.wardrobe!,
      shelf: loaded.shelf!,
      fridge: loaded.fridge!,
      counter: loaded.counter!,
      clerk: loaded.clerk!,
      arcadeMaimai: loaded.arcadeMaimai!,
      arcadeClaw: loaded.arcadeClaw!,
      arcadeRacer: loaded.arcadeRacer!,
      arcadeRhythm: loaded.arcadeRhythm!,
      buildings: {
        resA: loaded.resA!,
        resB: loaded.resB!,
        comA: loaded.comA!,
        comB: loaded.comB!,
      },
    };
  }
}
