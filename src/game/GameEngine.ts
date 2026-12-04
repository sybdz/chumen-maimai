import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AssetLoader, type LoadedAssets } from './AssetLoader';
import { AudioSynth } from './AudioSynth';
import { ChaosSystem, type CookingStove, type MaggotMeat } from './ChaosSystem';
import { type BuiltCityWorld, CityWorldBuilder, type DestructibleBuilding, type OpenableWall } from './CityWorld';
import {
  CITY_GRID,
  type ConsumableId,
  type DayConfig,
  GAME_CONSTANTS,
  getDayConfig,
  SHOP_ITEMS,
  type ShopItemId,
} from './config';
import { MaggotPhysicsSystem } from './MaggotPhysicsSystem';
import { MaimaiGame, type MaimaiResult } from './MaimaiGame';
import { ParticleSystem } from './ParticleSystem';
import { PlayerController } from './PlayerController';
import { TrafficSystem } from './TrafficSystem';

export type GameState =
  | 'loading'
  | 'title'
  | 'playing'
  | 'shop'
  | 'maimai'
  | 'paused'
  | 'day_clear';

export type MissionStage = 'wake_up' | 'chaos_commute' | 'arcade';

export interface HudSnapshot {
  dayCfg: DayConfig;
  stage: MissionStage;
  objectiveText: string;
  objectiveDist: number;
  hunger: number;
  stamina: number;
  coins: number;
  isGiantMaggot: boolean;
  hasFlamethrower: boolean;
  hasVacuumAmp: boolean;
  hasGloves: boolean;
  cuminBuffSec: number;
  speedBoostSec: number;
  capturedMaggots: number;
  captureCap: number;
  activeMeats: number;
  activeTransformers: number;
  activeGiantMaggots: number;
  inventory: Record<ConsumableId, number>;
  interactPrompt: string | null;
  pointerLocked: boolean;
  firstPerson: boolean;
  muted: boolean;
  stompedToday: number;
  stinkWarning: boolean;
}

export interface DayClearSummary {
  day: number;
  maimai: MaimaiResult;
  stompedToday: number;
  spentToday: number;
  coinsLeft: number;
}

export interface EngineCallbacks {
  onLoadProgress: (pct: number) => void;
  onStateChange: (state: GameState) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onToast: (msg: string, tone?: 'neutral' | 'good' | 'warn') => void;
  onFloatFeedback: (coinsDelta: number, label?: string) => void;
  onSplatFlash: (kind: 'splat' | 'stink' | 'sacred' | 'boom') => void;
  onDayClear: (summary: DayClearSummary) => void;
  onMaimaiHud: (pct: number, combo: number, prog: number) => void;
}

type InteractTarget =
  | { kind: 'meat'; meat: MaggotMeat }
  | { kind: 'wall'; wall: OpenableWall }
  | { kind: 'sealed_door' }
  | { kind: 'maimai' };

export class GameEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome: THREE.Mesh;
  private skyUniforms: { uTop: { value: THREE.Color }; uBottom: { value: THREE.Color } };

  public audio = new AudioSynth();
  private assetLoader = new AssetLoader();
  private worldBuilder = new CityWorldBuilder();
  private assets: LoadedAssets | null = null;
  private world: BuiltCityWorld | null = null;
  private particles: ParticleSystem;
  private chaos: ChaosSystem;
  private traffic: TrafficSystem | null = null;
  private maggots: MaggotPhysicsSystem | null = null;
  private player: PlayerController | null = null;
  private maimai: MaimaiGame;

  private state: GameState = 'loading';
  private currentDay = 1;
  private dayCfg: DayConfig = getDayConfig(1);
  private stage: MissionStage = 'wake_up';

  // Economy & Progress
  private coins = GAME_CONSTANTS.STARTING_COINS;
  private spentToday = 0;
  private inventory: Record<ConsumableId, number> = {
    latiao: 0,
    iced_tea: 0,
    sausage: 0,
    onigiri: 0,
  };

  // Camera
  private camYaw = -Math.PI * 0.5;
  private camPitch = 0.22;
  private camDist = 4.6;
  private currentCamDist = 4.6;
  private firstPerson = false;
  private pointerLocked = false;
  private leftMouseDown = false;
  private rightDragging = false;
  private cameraShake = 0;
  private titleOrbitAngle = 0;

  // Input
  private keys = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private qPressQueued = false;
  private currentInteract: InteractTarget | null = null;
  private nearestStoveForQ: CookingStove | null = null;

  // Loop
  private rafId = 0;
  private lastTime = 0;
  private hudTimer = 0;
  private minimapTimer = 0;
  private stinkWarnTimer = 0;
  private inStickyGoo = false;

  // Scratch vectors
  private tmpPivot = new THREE.Vector3();
  private tmpCamDir = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpAimDir = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    minimapCanvas: HTMLCanvasElement,
    maimaiCanvas: HTMLCanvasElement,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas.getContext('2d')!;
    this.callbacks = callbacks;
    this.maimai = new MaimaiGame(maimaiCanvas, this.audio);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xdce6f0, 110, 420);

    // Indie-grade studio IBL via PMREM RoomEnvironment so clearcoat, glass, metal & wet cuticles pop!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x5c9ce6) },
      uBottom: { value: new THREE.Color(0xe6eff8) },
    };
    const skyGeo = new THREE.SphereGeometry(620, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBottom;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.4 + 0.12, 0.0, 1.0);
          vec3 skyCol = mix(uBottom, uTop, pow(h, 0.72));
          vec3 sunDir = normalize(vec3(0.45, 0.72, 0.42));
          float sunAmt = max(dot(dir, sunDir), 0.0);
          skyCol += vec3(1.0, 0.92, 0.76) * (pow(sunAmt, 14.0) * 0.24 + pow(sunAmt, 180.0) * 0.75);
          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.12, 760);

    this.hemiLight = new THREE.HemisphereLight(0xcce4ff, 0x625e58, 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 260;
    const d = 76;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.particles = new ParticleSystem(this.scene);
    this.chaos = new ChaosSystem(this.scene, this.audio, this.particles);

    this.bindEvents();
  }

  public async init(): Promise<void> {
    this.assets = await this.assetLoader.loadAll((pct) => {
      this.callbacks.onLoadProgress(pct);
    });

    this.world = this.worldBuilder.build(this.assets);
    this.scene.add(this.world.group);

    this.player = new PlayerController(this.assets.playerScene, this.audio);
    this.scene.add(this.player.root);

    this.traffic = new TrafficSystem(this.scene, this.assets, this.audio, this.particles);
    this.maggots = new MaggotPhysicsSystem(this.scene, this.assets, this.audio, this.particles);
    this.maggots.syncStaticWorld(this.world);

    this.setupDayEnvironment(1, true);
    this.setState('title');

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('mousemove', this.onMouseMove);

    const el = this.renderer.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing') return;
      this.audio.unlock();
      if (e.button === 0) {
        this.leftMouseDown = true;
        if (!this.pointerLocked) {
          this.requestPointerLock();
        }
      } else if (e.button === 2) {
        this.rightDragging = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.leftMouseDown = false;
      if (e.button === 2) this.rightDragging = false;
    });
    el.addEventListener(
      'wheel',
      (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        this.camDist = Math.max(0, Math.min(9.5, this.camDist + e.deltaY * 0.0045));
        this.firstPerson = this.camDist < 0.7;
        this.player?.setFirstPersonHidden(this.firstPerson);
      },
      { passive: false }
    );
  }

  public requestPointerLock(): void {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }

  private releasePointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) this.leftMouseDown = false;
    this.emitHud();
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.state !== 'playing') return;
    if (!this.pointerLocked && !this.rightDragging) return;
    const sens = 0.0022;
    this.camYaw -= e.movementX * sens;
    this.camPitch += e.movementY * sens;
    const minP = this.firstPerson ? -1.15 : -0.22;
    const maxP = this.firstPerson ? 1.15 : 1.05;
    this.camPitch = Math.max(minP, Math.min(maxP, this.camPitch));
  };

  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      if (this.state === 'playing') e.preventDefault();
    }
    const alreadyHeld = this.keys.has(e.code);
    this.keys.add(e.code);

    if (this.state === 'playing') {
      if (e.code === 'Space') this.jumpQueued = true;
      if (e.code === 'KeyE') this.interactQueued = true;
      if (e.code === 'KeyQ' && !alreadyHeld) this.qPressQueued = true;
      if (e.code === 'KeyB') this.openShop();
      if (e.code === 'KeyV') this.toggleCameraView();
      if (e.code === 'Digit1') this.useConsumable('latiao');
      if (e.code === 'Digit2') this.useConsumable('iced_tea');
      if (e.code === 'Digit3') this.useConsumable('sausage');
      if (e.code === 'Digit4') this.useConsumable('onigiri');
      if (e.code === 'KeyP' || (e.code === 'Escape' && !this.pointerLocked)) {
        this.togglePause();
      }
    } else if (this.state === 'shop') {
      if (e.code === 'Escape' || e.code === 'KeyB') {
        this.closeShop();
      }
    } else if (this.state === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.togglePause();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private toggleCameraView(): void {
    this.firstPerson = !this.firstPerson;
    this.camDist = this.firstPerson ? 0 : this.player?.isGiantMaggot ? 6.8 : 4.6;
    this.camPitch = this.firstPerson ? 0.05 : 0.24;
    this.player?.setFirstPersonHidden(this.firstPerson);
    this.emitHud();
  }

  private setState(s: GameState): void {
    this.state = s;
    if (s !== 'playing') {
      this.releasePointerLock();
      this.rightDragging = false;
      this.leftMouseDown = false;
      this.keys.clear();
    }
    this.callbacks.onStateChange(s);
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.emitHud();
    return next;
  }

  public togglePause(): void {
    if (this.state === 'playing') {
      this.setState('paused');
    } else if (this.state === 'paused') {
      this.lastTime = performance.now();
      this.setState('playing');
      this.requestPointerLock();
    }
  }

  public openShop(): void {
    if (this.state === 'playing') {
      this.audio.unlock();
      this.setState('shop');
    } else if (this.state === 'shop') {
      this.closeShop();
    }
  }

  public closeShop(): void {
    if (this.state !== 'shop') return;
    this.lastTime = performance.now();
    this.setState('playing');
    this.requestPointerLock();
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.coins = GAME_CONSTANTS.STARTING_COINS;
    this.inventory = { latiao: 0, iced_tea: 0, sausage: 0, onigiri: 0 };
    this.startDay(1, false);
  }

  public retryCurrentDay(): void {
    this.audio.unlock();
    if (this.coins < 8) this.coins = 8;
    this.startDay(this.currentDay, true);
  }

  public startNextDay(): void {
    this.audio.unlock();
    this.coins += GAME_CONSTANTS.DAILY_ALLOWANCE;
    this.startDay(this.currentDay + 1, true);
  }

  public returnToTitle(): void {
    this.maimai.stop();
    this.setupDayEnvironment(1, true);
    this.setState('title');
  }

  private startDay(dayNum: number, keepGear: boolean): void {
    this.currentDay = Math.max(1, dayNum);
    this.spentToday = 0;
    this.stage = 'wake_up';
    this.firstPerson = false;
    this.camDist = 4.6;
    this.currentCamDist = 3.2;
    this.camYaw = -Math.PI * 0.5;
    this.camPitch = 0.22;
    this.cameraShake = 0;
    this.stinkWarnTimer = 0;
    this.inStickyGoo = false;

    this.setupDayEnvironment(this.currentDay, false, keepGear);
    this.setState('playing');
    this.requestPointerLock();
  }

  private setupDayEnvironment(dayNum: number, isTitle: boolean, keepGear = false): void {
    if (!this.world || !this.player || !this.traffic || !this.maggots) return;
    this.dayCfg = getDayConfig(dayNum);

    this.skyUniforms.uTop.value.setHex(this.dayCfg.skyTop);
    this.skyUniforms.uBottom.value.setHex(this.dayCfg.skyBottom);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(this.dayCfg.fogColor);
    fog.near = this.dayCfg.fogNear;
    fog.far = this.dayCfg.fogFar;

    this.sunLight.color.setHex(this.dayCfg.sunColor);
    this.sunLight.intensity = this.dayCfg.sunIntensity;
    this.hemiLight.color.setHex(this.dayCfg.hemiSky);
    this.hemiLight.groundColor.setHex(this.dayCfg.hemiGround);
    this.hemiLight.intensity = this.dayCfg.hemiIntensity;

    this.world.resetForDay();
    this.particles.clear();
    this.chaos.clear();
    this.maggots.resetDay();
    this.maggots.syncStaticWorld(this.world);
    this.traffic.initForDay(this.dayCfg);

    if (isTitle) {
      this.player.resetForNewDay(false);
      this.player.position.set(-34.5, CITY_GRID.SIDEWALK_Y, 11.2);
      this.player.yaw = Math.PI;
      this.player.wakeUpTimer = 0;
      this.player.setFirstPersonHidden(false);
      this.player.root.position.copy(this.player.position);
      this.player.root.rotation.set(0, this.player.yaw, 0);
    } else {
      this.player.resetForNewDay(keepGear);
      this.player.setFirstPersonHidden(false);
    }
  }

  // --- Pocket Shop API ---
  public buyShopItem(id: ShopItemId): { ok: boolean; msg: string; autoClose?: boolean } {
    if (!this.player || !this.world) return { ok: false, msg: '未就绪' };
    const item = SHOP_ITEMS.find((i) => i.id === id);
    if (!item) return { ok: false, msg: '无此商品' };

    if (id === 'flamethrower' && this.player.hasFlamethrower) {
      return { ok: false, msg: '已经有喷火器了' };
    }
    if (id === 'vacuum_amp' && this.player.hasVacuumAmp) {
      return { ok: false, msg: '已经买过了' };
    }
    if (id === 'gloves' && this.player.hasGloves) {
      return { ok: false, msg: '已经买过手套了' };
    }
    if (this.coins < item.price) {
      return { ok: false, msg: '金币不够' };
    }

    this.coins -= item.price;
    this.spentToday += item.price;

    if (item.kind === 'summon' && id === 'stove') {
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const sx = this.player.position.x + fwdX * 3.1;
      const sz = this.player.position.z + fwdZ * 3.1;
      const sy = this.world.getGroundHeight(sx, sz, this.player.position.y);
      this.chaos.summonStove(sx, sy, sz);
      this.audio.playBuyItem();
      this.emitHud();
      this.closeShop();
      this.callbacks.onToast('已放置灶台', 'neutral');
      return { ok: true, msg: '已放置灶台', autoClose: true };
    }

    if (id === 'flamethrower') {
      this.player.hasFlamethrower = true;
      this.player.syncEquipmentVisuals();
      this.audio.playEquipMask();
      this.emitHud();
      this.callbacks.onToast('已装备喷火器，左键或 F 喷火', 'neutral');
      return { ok: true, msg: '已装备喷火器' };
    }

    if (id === 'cumin_spice') {
      this.player.cuminBuffTimer = Math.max(this.player.cuminBuffTimer, item.buffDurationSec ?? 35);
      this.audio.playBuyItem();
      this.emitHud();
      return { ok: true, msg: '已使用孜然粉' };
    }

    if (id === 'vacuum_amp') {
      this.player.hasVacuumAmp = true;
      this.audio.playEquipMask();
      this.emitHud();
      return { ok: true, msg: '吸蛆范围已升级' };
    }

    if (id === 'maggot_pill') {
      this.player.hunger = 0;
      this.triggerGiantMaggotAscension();
      this.emitHud();
      this.closeShop();
      return { ok: true, msg: '已使用变蛆丸', autoClose: true };
    }

    if (item.kind === 'consumable') {
      const cid = item.id as ConsumableId;
      this.inventory[cid] = (this.inventory[cid] || 0) + 1;
      this.audio.playBuyItem();
      this.emitHud();
      return { ok: true, msg: `买了 ${item.name}（按 ${item.slotIndex! + 1} 使用）` };
    }

    if (id === 'gloves') {
      this.player.hasGloves = true;
      this.audio.playBuyItem();
      this.emitHud();
      return { ok: true, msg: '买了白棉手套' };
    }

    this.emitHud();
    return { ok: true, msg: `买了 ${item.name}` };
  }

  public useConsumable(id: ConsumableId): void {
    if (!this.player || this.state !== 'playing') return;
    if ((this.inventory[id] || 0) <= 0) return;
    const item = SHOP_ITEMS.find((i) => i.id === id);
    if (!item) return;

    this.inventory[id]--;
    if (item.hungerRestore) {
      this.restorePlayerHunger(item.hungerRestore);
    }
    if (item.staminaRestore) {
      this.player.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, this.player.stamina + item.staminaRestore);
    }
    if (item.speedBoostSec) {
      this.player.speedBoostTimer = Math.max(this.player.speedBoostTimer, item.speedBoostSec);
    }
    this.audio.playEatSnack();
    this.particles.emitSnackSparkle(this.player.position, item.speedBoostSec ? 0x38bdf8 : 0xfbbf24);
    this.callbacks.onToast(`吃了 ${item.name}`, 'good');
    this.emitHud();
  }

  private restorePlayerHunger(amount: number): void {
    if (!this.player) return;
    const wasGiant = this.player.isGiantMaggot;
    this.player.hunger = Math.min(GAME_CONSTANTS.MAX_HUNGER, this.player.hunger + amount);
    if (wasGiant && this.player.hunger >= GAME_CONSTANTS.HUNGER_RECOVER_HUMAN) {
      this.player.exitGiantMaggotForm();
      this.camDist = this.firstPerson ? 0 : 4.6;
      this.particles.emitSacredBurst(this.player.position, 24);
      this.callbacks.onToast('恢复人形了', 'neutral');
    }
  }

  private triggerGiantMaggotAscension(): void {
    if (!this.player || this.player.isGiantMaggot) return;
    this.player.enterGiantMaggotForm();
    if (!this.firstPerson) {
      this.camDist = Math.max(this.camDist, 6.8);
    }
    this.audio.playSacredAscension();
    this.particles.emitSacredBurst(this.player.position, 32);
    this.cameraShake = Math.max(this.cameraShake, 0.55);
    this.callbacks.onToast('饿成大蛆了', 'neutral');
  }

  private handleBuildingShatter(b: DestructibleBuilding): void {
    if (!this.maggots) return;
    this.maggots.disableColliderBody(b.collider);
    this.chaos.spawnFromShatteredBuilding(b);
  }

  private handleOpenWall(wall: OpenableWall): void {
    if (!this.world || !this.maggots) return;
    if (!this.world.openWall(wall)) return;
    this.maggots.disableColliderBody(wall.collider);
    this.audio.playWallOpen();
    this.particles.emitWallDust(wall.interactPos, 24, 1.15);
    this.cameraShake = Math.max(this.cameraShake, 0.25);
  }

  public abortMaimai(): void {
    if (this.state !== 'maimai') return;
    this.maimai.stop();
    this.lastTime = performance.now();
    this.setState('playing');
    this.requestPointerLock();
  }

  private startMaimaiSession(): void {
    if (!this.player) return;
    if (this.coins < GAME_CONSTANTS.MAIMAI_COST) {
      this.callbacks.onToast(`投币需要 ${GAME_CONSTANTS.MAIMAI_COST} 金币`, 'warn');
      return;
    }
    this.coins -= GAME_CONSTANTS.MAIMAI_COST;
    this.spentToday += GAME_CONSTANTS.MAIMAI_COST;
    this.audio.playCoinGain();
    this.setState('maimai');

    this.maimai.start(
      this.dayCfg.maimaiBpm,
      this.dayCfg.maimaiNoteCount,
      this.player.hasGloves,
      (pct, combo, prog) => this.callbacks.onMaimaiHud(pct, combo, prog),
      (res) => {
        this.setState('day_clear');
        this.callbacks.onDayClear({
          day: this.currentDay,
          maimai: res,
          stompedToday: this.maggots?.totalStompedToday ?? 0,
          spentToday: this.spentToday,
          coinsLeft: this.coins,
        });
      }
    );
  }

  // --- Main Loop ---
  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.state === 'title') {
      this.updateTitleShowcase(dt);
    } else if (this.state === 'playing') {
      this.updatePlaying(dt);
    } else if (this.state === 'shop' || this.state === 'maimai' || this.state === 'day_clear') {
      if (this.traffic && this.world && this.player) {
        const tfb = this.traffic.update(dt * 0.45, this.world, this.chaos, new THREE.Vector3(999, 99, 999), false, false);
        void tfb;
      }
      this.world?.updateAnimations(dt);
      this.particles.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateTitleShowcase(dt: number): void {
    if (!this.player || !this.traffic || !this.world) return;
    this.titleOrbitAngle += dt * 0.22;

    const px = this.player.position.x;
    const pz = this.player.position.z;
    this.camera.position.set(
      px - 6.0 + Math.sin(this.titleOrbitAngle) * 3.0,
      4.2 + Math.cos(this.titleOrbitAngle * 0.8) * 0.4,
      pz - 8.5
    );
    this.camera.lookAt(px + 5.5, 2.0, pz + 4.5);

    this.skyDome.position.copy(this.camera.position);
    this.updateSunAnchor(this.player.position);
    this.traffic.update(dt, this.world, this.chaos, new THREE.Vector3(999, 99, 999), false, false);
    this.particles.update(dt);
  }

  private updateSunAnchor(anchor: THREE.Vector3): void {
    const [sx, sy, sz] = this.dayCfg.sunPos;
    this.sunLight.position.set(anchor.x + sx, sy, anchor.z + sz);
    this.sunLight.target.position.set(anchor.x, 0, anchor.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private updatePlaying(dt: number): void {
    if (!this.player || !this.world || !this.traffic || !this.maggots) return;

    // 1. Gather Inputs
    const jumpPressed = this.jumpQueued;
    this.jumpQueued = false;
    const interactPressed = this.interactQueued;
    this.interactQueued = false;
    const qJustPressed = this.qPressQueued;
    this.qPressQueued = false;

    const suctionHeld = this.keys.has('KeyQ');
    const firingFlame =
      this.player.hasFlamethrower && ((this.leftMouseDown && this.pointerLocked) || this.keys.has('KeyF'));

    // 2. Player Movement & Ramming Checks
    const pReport = this.player.update(
      dt,
      {
        forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
        backward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
        left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
        right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
        sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
        jumpPressed,
        suctionActive: suctionHeld,
        firingFlame,
        camYaw: this.camYaw,
      },
      this.world,
      this.inStickyGoo
    );

    const p = this.player.position;

    // Auto-open walls rammed while sprinting or Giant Maggot!
    for (const rw of pReport.rammedWalls) {
      this.handleOpenWall(rw);
    }

    // Giant Maggot ramming straight through buildings
    for (const rb of pReport.rammedBuildings) {
      if (this.world.destroyBuilding(rb)) {
        this.handleBuildingShatter(rb);
        this.cameraShake = Math.max(this.cameraShake, 0.85);
      }
    }

    // Giant Maggot Jump Slam visual & audio
    if (pReport.justLandedGiantSlam) {
      this.cameraShake = Math.max(this.cameraShake, 0.65);
      this.particles.emitWallDust(p, 26, 1.5);
      this.audio.playBuildingCollapse();
    }

    this.world.updateAnimations(dt);

    // 3. Hunger Passive Drain -> Hunger == 0 turns into Giant Maggot
    if (!this.player.isGiantMaggot) {
      const drainRate = this.player.isSprinting
        ? GAME_CONSTANTS.HUNGER_SPRINT_DRAIN
        : GAME_CONSTANTS.HUNGER_PASSIVE_DRAIN;
      this.player.hunger = Math.max(0, this.player.hunger - drainRate * dt);
      if (this.player.hunger <= 0) {
        this.triggerGiantMaggotAscension();
      }
    }

    // 4. Mission Stage Updates
    if (this.stage === 'wake_up' && this.world.isOutsideHome(p.x, p.z)) {
      this.stage = 'chaos_commute';
    } else if (this.stage === 'chaos_commute' && this.world.isInsideMall(p.x, p.z)) {
      this.stage = 'arcade';
      this.callbacks.onToast('进商场了', 'neutral');
    }

    // 5. Q-Key Near Stove -> Toss Captured Maggots into Frying Pan
    this.nearestStoveForQ = this.chaos.findNearestStove(p.x, p.y, p.z, 5.2);
    if (qJustPressed && this.nearestStoveForQ) {
      const tossed = this.maggots.tossCapturedToStove(
        new THREE.Vector3(this.nearestStoveForQ.x, this.nearestStoveForQ.groundY, this.nearestStoveForQ.z),
        p
      );
      if (tossed > 0) {
        const spiced = this.player.cuminBuffTimer > 0;
        this.chaos.addMaggotsToStove(this.nearestStoveForQ, tossed, spiced);
      } else {
        this.callbacks.onToast('先按住 Q 吸几只蛆', 'neutral');
      }
    }

    // 6. E-Key Context Detection: Eat Meat > Closest of Front Door / Openable Wall > maimai DX
    this.currentInteract = null;
    const nearMeat = this.chaos.findNearestMeat(p.x, p.z, 4.6);
    if (nearMeat && Math.hypot(nearMeat.x - p.x, nearMeat.z - p.z) < (nearMeat.kind === 'giant' ? 4.5 : 3.4)) {
      this.currentInteract = { kind: 'meat', meat: nearMeat };
    } else {
      let bestDist = Infinity;
      // Check front door
      if (Math.abs(p.y - this.world.homeSealedDoorPos.y) < 1.5) {
        const dd = Math.hypot(p.x - this.world.homeSealedDoorPos.x, p.z - this.world.homeSealedDoorPos.z);
        if (dd < 2.25 && dd < bestDist) {
          bestDist = dd;
          this.currentInteract = { kind: 'sealed_door' };
        }
      }
      // Check closed openable walls
      for (const w of this.world.openableWalls) {
        if (w.isOpen) continue;
        if (Math.abs(p.y + 1.0 - w.interactPos.y) < 1.8) {
          const wd = Math.hypot(p.x - w.interactPos.x, p.z - w.interactPos.z);
          if (wd < 2.65 && wd < bestDist) {
            bestDist = wd;
            this.currentInteract = { kind: 'wall', wall: w };
          }
        }
      }
      // Check maimai DX cabinets
      if (!this.currentInteract) {
        for (const mt of this.world.maimaiTargets) {
          if (p.distanceTo(mt) < 2.7) {
            this.currentInteract = { kind: 'maimai' };
            break;
          }
        }
      }
    }

    if (interactPressed && this.currentInteract) {
      if (this.currentInteract.kind === 'meat') {
        const res = this.chaos.consumeMeat(this.currentInteract.meat);
        this.restorePlayerHunger(res.hunger);
        this.coins += res.coins;
        this.audio.playEatSnack();
        this.particles.emitSnackSparkle(p, res.isGiant ? 0xfbbf24 : 0xfb923c);
        this.callbacks.onFloatFeedback(res.coins, res.isGiant ? '大肉' : '蛆肉');
        this.callbacks.onToast(
          res.isGiant ? '吃了大肉' : res.spiced ? '吃了孜然蛆肉' : '吃了蛆肉',
          'neutral'
        );
      } else if (this.currentInteract.kind === 'wall') {
        this.handleOpenWall(this.currentInteract.wall);
      } else if (this.currentInteract.kind === 'sealed_door') {
        this.audio.playDoorLocked();
        this.cameraShake = Math.max(this.cameraShake, 0.14);
        this.callbacks.onToast('门打不开', 'neutral');
      } else if (this.currentInteract.kind === 'maimai') {
        this.startMaimaiSession();
        return;
      }
    }

    // 7. Player Flamethrower
    if (firingFlame) {
      this.tmpAimDir
        .set(
          -Math.sin(this.camYaw) * Math.cos(this.camPitch),
          -Math.sin(this.camPitch) * 0.7 - 0.08,
          -Math.cos(this.camYaw) * Math.cos(this.camPitch)
        )
        .normalize();
      const origin = this.player.getFlameOrigin(this.camera.position, this.tmpAimDir, this.firstPerson);
      this.particles.emitFlameJet(origin, this.tmpAimDir, 6, 17.5, this.player.isGiantMaggot ? 1.55 : 1.15);
      this.audio.playFlameJet();

      const roastSmall = this.maggots.roastMaggotsInCone(
        origin,
        this.tmpAimDir,
        GAME_CONSTANTS.FLAME_RANGE,
        GAME_CONSTANTS.FLAME_CONE_COS,
        dt
      );
      if (roastSmall.roastedPositions.length > 0) {
        this.coins += roastSmall.coinsEarned;
        const spiced = this.player.cuminBuffTimer > 0;
        for (const rpos of roastSmall.roastedPositions) {
          this.chaos.spawnMeat(rpos.x, rpos.y, rpos.z, 'regular', spiced);
        }
        this.callbacks.onFloatFeedback(roastSmall.coinsEarned, '烤熟了');
      }

      this.chaos.applyFlameToGiantMaggots(
        origin,
        this.tmpAimDir,
        GAME_CONSTANTS.FLAME_RANGE + 2.0,
        GAME_CONSTANTS.FLAME_CONE_COS,
        dt
      );

      const flameBoom = this.traffic.applyPlayerFlame(
        origin,
        this.tmpAimDir,
        GAME_CONSTANTS.FLAME_RANGE,
        GAME_CONSTANTS.FLAME_CONE_COS,
        this.chaos,
        this.world
      );
      this.processTrafficExplosionsAndShatters(flameBoom);
    }

    // 8. Chaos System Update
    const chaosFb = this.chaos.update(dt, this.world, p);
    if (chaosFb.giantMaggotsCooked > 0) {
      this.coins += chaosFb.giantMaggotsCooked * 12;
    }

    // 9. Free-Roam Destructible Cars & Transformers
    const trafficFb = this.traffic.update(dt, this.world, this.chaos, p, this.player.isGiantMaggot, true);
    this.processTrafficExplosionsAndShatters(trafficFb);

    for (const cone of trafficFb.activeBotFlames) {
      const rSmall = this.maggots.roastMaggotsInCone(cone.origin, cone.dir, cone.range, 0.82, dt);
      for (const rp of rSmall.roastedPositions) {
        this.chaos.spawnMeat(rp.x, rp.y, rp.z, 'regular', false);
      }
      this.chaos.applyFlameToGiantMaggots(cone.origin, cone.dir, cone.range, 0.82, dt);
    }

    if (trafficFb.hitByCar && !this.player.isGiantMaggot) {
      this.player.launchFlying(trafficFb.launchX, trafficFb.launchY, trafficFb.launchZ);
      this.cameraShake = Math.max(this.cameraShake, trafficFb.cameraShake);
      this.callbacks.onToast(trafficFb.isHeavyVehicle ? '被大车撞了' : '被车撞了', 'neutral');
    }
    if (trafficFb.punchedByBot && !this.player.isGiantMaggot) {
      this.player.launchFlying(trafficFb.launchX, trafficFb.launchY, trafficFb.launchZ);
      this.player.hunger = Math.max(0, this.player.hunger - GAME_CONSTANTS.HUNGER_PUNCH_LOSS);
      this.cameraShake = Math.max(this.cameraShake, trafficFb.cameraShake);
      this.callbacks.onToast('挨了一拳', 'neutral');
      if (this.player.hunger <= 0) {
        this.triggerGiantMaggotAscension();
      }
    }

    // 10. Physics Maggots + Q-Key Suction + Stomping
    const magRes = this.maggots.update(
      dt,
      this.dayCfg,
      this.world,
      p,
      this.player.velocity,
      pReport.movedDist,
      this.traffic.getVehicles(),
      true,
      suctionHeld,
      this.player.hasVacuumAmp,
      this.player.isGiantMaggot,
      pReport.justLandedGiantSlam
    );

    this.inStickyGoo = magRes.inStickyGoo;

    if (magRes.jumperHitKnockX !== 0 || magRes.jumperHitKnockZ !== 0) {
      this.player.applyKnockback(magRes.jumperHitKnockX, magRes.jumperHitKnockZ, 0.25);
      this.cameraShake = Math.max(this.cameraShake, magRes.cameraShake);
    }

    if (magRes.stompedCount > 0) {
      this.coins += magRes.coinsEarned;
      this.cameraShake = Math.max(this.cameraShake, magRes.cameraShake);
      const hitStink = magRes.stompTypes.includes('stink');
      const hitFat = magRes.stompTypes.includes('fat');
      const hitJumper = magRes.stompTypes.includes('jumper');
      const variantTag = hitStink ? '臭蛆' : hitFat ? '肥蛆分裂' : hitJumper ? '跳蛆' : undefined;
      this.callbacks.onSplatFlash(hitStink ? 'stink' : 'splat');
      this.callbacks.onFloatFeedback(magRes.coinsEarned, variantTag);
    }

    if (magRes.stinkHungerDrain > 0 && !this.player.isGiantMaggot) {
      this.player.hunger = Math.max(0, this.player.hunger - magRes.stinkHungerDrain);
      this.stinkWarnTimer = 0.35;
      if (this.player.hunger <= 0) {
        this.triggerGiantMaggotAscension();
      }
    } else if (this.stinkWarnTimer > 0) {
      this.stinkWarnTimer = Math.max(0, this.stinkWarnTimer - dt);
    }

    // 11. Particles, Sky, Sun & Camera
    this.particles.update(dt);
    this.skyDome.position.copy(p);
    this.updateSunAnchor(p);
    this.updateCamera(dt);

    // 12. Throttled HUD & Minimap
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.05;
      this.emitHud();
    }
    this.minimapTimer -= dt;
    if (this.minimapTimer <= 0) {
      this.minimapTimer = 0.08;
      this.renderMinimap();
    }
  }

  private processTrafficExplosionsAndShatters(tfb: ReturnType<TrafficSystem['update']>): void {
    if (!this.maggots) return;
    for (const sb of tfb.shatteredBuildings) {
      this.handleBuildingShatter(sb);
    }
    if (tfb.transformersExploded > 0) {
      this.coins += tfb.transformersExploded * 4;
      this.cameraShake = Math.max(this.cameraShake, tfb.cameraShake);
      this.callbacks.onSplatFlash('boom');
      this.callbacks.onFloatFeedback(tfb.transformersExploded * 4);
      // Explosion fireballs roast nearby small maggots into meat
      for (const center of tfb.explosionCenters) {
        const blastRoast = this.maggots.roastMaggotsInRadius(center, 7.5);
        for (const rp of blastRoast.roastedPositions) {
          this.chaos.spawnMeat(rp.x, rp.y, rp.z, 'regular', false);
        }
      }
    }
  }

  private updateCamera(dt: number): void {
    if (!this.player || !this.world) return;
    const p = this.player.position;

    const wakeFrac = this.player.wakeUpTimer > 0 ? this.player.wakeUpTimer / 0.85 : 0;
    const eyeY = p.y + (this.player.isGiantMaggot ? 1.85 : 1.54) - wakeFrac * 0.45;
    this.tmpPivot.set(p.x, eyeY, p.z);

    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.cameraShake * 0.4;
    const sy = (Math.random() - 0.5) * this.cameraShake * 0.4;

    if (this.firstPerson) {
      this.camera.position.set(p.x + sx, eyeY + sy, p.z);
      const lookX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
      const lookY = -Math.sin(this.camPitch);
      const lookZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);
      this.tmpLook.set(p.x + lookX * 10, eyeY + lookY * 10, p.z + lookZ * 10);
      this.camera.lookAt(this.tmpLook);
      return;
    }

    this.tmpCamDir
      .set(
        Math.sin(this.camYaw) * Math.cos(this.camPitch),
        Math.sin(this.camPitch),
        Math.cos(this.camYaw) * Math.cos(this.camPitch)
      )
      .normalize();

    const maxSafeDist = this.world.raycastCamera(this.tmpPivot, this.tmpCamDir, this.camDist) - 0.28;
    const targetDist = Math.max(0.55, Math.min(this.camDist, maxSafeDist));
    const lerpRate = targetDist < this.currentCamDist ? 24 : 9;
    this.currentCamDist += (targetDist - this.currentCamDist) * Math.min(1, dt * lerpRate);

    this.camera.position.set(
      this.tmpPivot.x + this.tmpCamDir.x * this.currentCamDist + sx,
      Math.max(p.y + 0.35, this.tmpPivot.y + this.tmpCamDir.y * this.currentCamDist + sy),
      this.tmpPivot.z + this.tmpCamDir.z * this.currentCamDist
    );
    this.camera.lookAt(this.tmpPivot.x, this.tmpPivot.y - 0.08, this.tmpPivot.z);
  }

  private getObjectiveInfo(): { text: string; target: THREE.Vector3 } {
    const H = CITY_GRID.HOME;
    const M = CITY_GRID.MALL;
    const mallCenterX = (M.minX + M.maxX) * 0.5;
    if (this.stage === 'wake_up') {
      return {
        text: '起床下楼出门',
        target: new THREE.Vector3((H.minX + H.maxX) * 0.5, H.floor1Y, H.minZ - 0.5),
      };
    }
    if (this.stage === 'chaos_commute') {
      return {
        text: '去新天地广场',
        target: new THREE.Vector3(mallCenterX, M.floorY, M.maxZ),
      };
    }
    return {
      text: '进机厅找台舞萌上机',
      target: new THREE.Vector3(mallCenterX, M.floorY, M.minZ + 6),
    };
  }

  private emitHud(): void {
    if (!this.player) return;
    const obj = this.getObjectiveInfo();
    const dist = Math.hypot(this.player.position.x - obj.target.x, this.player.position.z - obj.target.z);

    let prompt: string | null = null;
    if (this.currentInteract) {
      if (this.currentInteract.kind === 'meat') {
        const m = this.currentInteract.meat;
        prompt =
          m.kind === 'giant'
            ? '[E] 吃大肉'
            : m.spiced
              ? '[E] 吃孜然蛆肉'
              : '[E] 吃蛆肉';
      } else if (this.currentInteract.kind === 'wall') {
        prompt = '[E] 开墙';
      } else if (this.currentInteract.kind === 'sealed_door') {
        prompt = '[E] 开门';
      } else if (this.currentInteract.kind === 'maimai') {
        prompt =
          this.coins >= GAME_CONSTANTS.MAIMAI_COST
            ? `[E] 投币玩舞萌（${GAME_CONSTANTS.MAIMAI_COST} 币）`
            : `需要 ${GAME_CONSTANTS.MAIMAI_COST} 币`;
      }
    } else if (this.nearestStoveForQ) {
      const cap = this.maggots?.getCapturedCount() ?? 0;
      prompt = cap > 0 ? '[Q] 下锅' : '[Q] 吸蛆下锅';
    }

    this.callbacks.onHudUpdate({
      dayCfg: this.dayCfg,
      stage: this.stage,
      objectiveText: obj.text,
      objectiveDist: Math.round(dist),
      hunger: this.player.hunger,
      stamina: this.player.stamina,
      coins: this.coins,
      isGiantMaggot: this.player.isGiantMaggot,
      hasFlamethrower: this.player.hasFlamethrower,
      hasVacuumAmp: this.player.hasVacuumAmp,
      hasGloves: this.player.hasGloves,
      cuminBuffSec: this.player.cuminBuffTimer,
      speedBoostSec: this.player.speedBoostTimer,
      capturedMaggots: this.maggots?.getCapturedCount() ?? 0,
      captureCap: this.player.hasVacuumAmp ? GAME_CONSTANTS.SUCTION_CAP_AMP : GAME_CONSTANTS.SUCTION_CAP_BASE,
      activeMeats: this.chaos.getMeats().length,
      activeTransformers: this.traffic?.getActiveTransformerCount() ?? 0,
      activeGiantMaggots: this.chaos.getGiantMaggots().length,
      inventory: { ...this.inventory },
      interactPrompt: prompt,
      pointerLocked: this.pointerLocked,
      firstPerson: this.firstPerson,
      muted: this.audio.isMuted(),
      stompedToday: this.maggots?.totalStompedToday ?? 0,
      stinkWarning: this.stinkWarnTimer > 0,
    });
  }

  private renderMinimap(): void {
    if (!this.world || !this.player || !this.traffic) return;
    const ctx = this.minimapCtx;
    const size = this.minimapCanvas.width;
    const half = size * 0.5;
    const B = CITY_GRID.PLAYABLE_BOUNDS;
    const pad = 8;
    const spanX = B.maxX - B.minX;
    const spanZ = B.maxZ - B.minZ;
    const scale = (size - pad * 2) / Math.max(spanX, spanZ);
    const mapCx = (B.minX + B.maxX) * 0.5;
    const mapCz = (B.minZ + B.maxZ) * 0.5;
    const px = this.player.position.x;
    const pz = this.player.position.z;

    const toX = (wx: number) => half + (wx - mapCx) * scale;
    const toY = (wz: number) => half + (wz - mapCz) * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#12151c';
    ctx.fillRect(0, 0, size, size);

    const bLeft = toX(B.minX);
    const bRight = toX(B.maxX);
    const bTop = toY(B.minZ);
    const bBot = toY(B.maxZ);
    ctx.fillStyle = '#181c26';
    ctx.fillRect(bLeft, bTop, bRight - bLeft, bBot - bTop);

    // Full 5x5 Road Network
    ctx.fillStyle = '#313845';
    const rw = Math.max(3.5, CITY_GRID.ROAD_HALF_W * 2 * scale);
    for (const rx of CITY_GRID.ROAD_XS) {
      ctx.fillRect(toX(rx) - rw * 0.5, bTop, rw, bBot - bTop);
    }
    for (const rz of CITY_GRID.ROAD_ZS) {
      ctx.fillRect(bLeft, toY(rz) - rw * 0.5, bRight - bLeft, rw);
    }

    // Blocks & Destructible Buildings
    for (const b of this.world.minimapBlocks) {
      const x = toX(b.minX);
      const y = toY(b.minZ);
      const w = Math.max(1.5, (b.maxX - b.minX) * scale);
      const h = Math.max(1.5, (b.maxZ - b.minZ) * scale);
      if (x + w < 0 || x > size || y + h < 0 || y > size) continue;
      if (b.destroyed) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, h);
        continue;
      }
      if (b.kind === 'park') ctx.fillStyle = '#254f34';
      else if (b.kind === 'home') ctx.fillStyle = '#d99552';
      else if (b.kind === 'plaza') ctx.fillStyle = '#5c4e32';
      else if (b.kind === 'mall') ctx.fillStyle = '#2563eb';
      else ctx.fillStyle = '#2b3443';
      ctx.fillRect(x, y, w, h);
    }

    // Playable city boundary frame
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bLeft, bTop, bRight - bLeft, bBot - bTop);

    // Giant Building Maggots
    for (const gm of this.chaos.getGiantMaggots()) {
      const gx = toX(gm.x);
      const gy = toY(gm.z);
      if (gx < -6 || gx > size + 6 || gy < -6 || gy > size + 6) continue;
      ctx.beginPath();
      ctx.arc(gx, gy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#d97706';
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Summoned Stoves
    for (const st of this.chaos.getStoves()) {
      const sx = toX(st.x);
      const sy = toY(st.z);
      if (sx < 0 || sx > size || sy < 0 || sy > size) continue;
      ctx.fillStyle = st.cooking ? '#f97316' : '#38bdf8';
      ctx.fillRect(sx - 2.2, sy - 2.2, 4.4, 4.4);
    }

    // Cooked Maggot Meat
    for (const m of this.chaos.getMeats()) {
      const mx = toX(m.x);
      const my = toY(m.z);
      if (mx < 0 || mx > size || my < 0 || my > size) continue;
      const r = m.kind === 'giant' ? 4.2 : 2.4;
      ctx.fillStyle = m.kind === 'giant' ? '#fde047' : '#fb923c';
      ctx.beginPath();
      ctx.moveTo(mx, my - r);
      ctx.lineTo(mx + r, my);
      ctx.lineTo(mx, my + r);
      ctx.lineTo(mx - r, my);
      ctx.closePath();
      ctx.fill();
    }

    // Live Vehicles
    for (const v of this.traffic.getVehicles()) {
      if (v.mode === 'wrecked') continue;
      const vx = toX(v.x);
      const vy = toY(v.z);
      if (vx < 0 || vx > size || vy < 0 || vy > size) continue;
      if (v.mode === 'transformer' || v.mode === 'transforming_to_bot') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(vx - 2.4, vy - 2.4, 4.8, 4.8);
      } else {
        ctx.fillStyle = v.mode === 'fleeing_car' ? '#facc15' : '#cbd5e1';
        ctx.fillRect(vx - 1.1, vy - 1.1, 2.2, 2.2);
      }
    }

    // Home & Mall Landmark Labels
    const H = CITY_GRID.HOME;
    const M = CITY_GRID.MALL;
    ctx.font = '700 9px "Noto Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hx = toX((H.minX + H.maxX) * 0.5);
    const hy = toY((H.minZ + H.maxZ) * 0.5);
    ctx.fillStyle = '#fff7ed';
    ctx.fillText('家', hx, hy);

    const mxLbl = toX((M.minX + M.maxX) * 0.5);
    const myLbl = toY((M.minZ + M.maxZ) * 0.5);
    ctx.fillStyle = '#eff6ff';
    ctx.fillText('舞萌', mxLbl, myLbl);

    // Objective Marker
    const obj = this.getObjectiveInfo();
    const tx = Math.max(8, Math.min(size - 8, toX(obj.target.x)));
    const ty = Math.max(8, Math.min(size - 8, toY(obj.target.z)));
    ctx.beginPath();
    ctx.arc(tx, ty, 4.0, 0, Math.PI * 2);
    ctx.fillStyle = this.stage === 'wake_up' ? '#f59e0b' : '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Player Arrow
    const plx = Math.max(6, Math.min(size - 6, toX(px)));
    const ply = Math.max(6, Math.min(size - 6, toY(pz)));
    ctx.save();
    ctx.translate(plx, ply);
    ctx.rotate(-this.camYaw);
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5.2);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-4.6, 5.2);
    ctx.closePath();
    ctx.fillStyle = this.player.isGiantMaggot ? '#fde047' : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('N', half, 11);
  }
}
