import * as THREE from 'three';
import { AssetLoader, type LoadedAssets } from './AssetLoader';
import { AudioSynth } from './AudioSynth';
import { type BuiltCityWorld, CityWorldBuilder } from './CityWorld';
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
  | 'day_clear'
  | 'game_over';

export type MissionStage = 'wake_up' | 'shop' | 'commute' | 'arcade';
export type GameOverCause = 'san';

export interface HudSnapshot {
  dayCfg: DayConfig;
  stage: MissionStage;
  objectiveText: string;
  objectiveDist: number;
  san: number;
  stamina: number;
  coins: number;
  gasMaskCharges: number;
  hasGloves: boolean;
  speedBoostSec: number;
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

export interface GameOverSummary {
  cause: GameOverCause;
  day: number;
  stompedToday: number;
  coins: number;
}

export interface EngineCallbacks {
  onLoadProgress: (pct: number) => void;
  onStateChange: (state: GameState) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onToast: (msg: string, tone?: 'neutral' | 'good' | 'warn') => void;
  onFloatFeedback: (coinsDelta: number, sanDelta: number, label?: string) => void;
  onSplatFlash: (isStink: boolean) => void;
  onDayClear: (summary: DayClearSummary) => void;
  onGameOver: (summary: GameOverSummary) => void;
  onMaimaiHud: (pct: number, combo: number, prog: number) => void;
}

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
  private traffic: TrafficSystem | null = null;
  private maggots: MaggotPhysicsSystem | null = null;
  private player: PlayerController | null = null;
  private maimai: MaimaiGame;

  private state: GameState = 'loading';
  private currentDay = 1;
  private dayCfg: DayConfig = getDayConfig(1);
  private stage: MissionStage = 'wake_up';
  private boughtInShopToday = false;

  // Economy & Inventory
  private coins = GAME_CONSTANTS.STARTING_COINS;
  private spentToday = 0;
  private inventory: Record<ConsumableId, number> = {
    latiao: 0,
    iced_tea: 0,
    sausage: 0,
    onigiri: 0,
  };

  // Pointer-Lock Camera State
  private camYaw = -Math.PI * 0.5; // Starts looking East toward bedroom doorway!
  private camPitch = 0.22;
  private camDist = 4.4;
  private currentCamDist = 4.4;
  private firstPerson = false;
  private pointerLocked = false;
  private rightDragging = false;
  private cameraShake = 0;
  private titleOrbitAngle = 0;

  // Input
  private keys = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private currentInteractKind: 'shop' | 'maimai' | null = null;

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

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Scene & Sky Dome
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xdce6f0, 75, 255);

    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x5c9ce6) },
      uBottom: { value: new THREE.Color(0xe6eff8) },
    };
    const skyGeo = new THREE.SphereGeometry(320, 24, 16);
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
          float h = clamp(normalize(vWorldPos).y * 1.4 + 0.12, 0.0, 1.0);
          gl_FragColor = vec4(mix(uBottom, uTop, pow(h, 0.72)), 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Camera
    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.12, 420);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xcce4ff, 0x625e58, 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 150;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.particles = new ParticleSystem(this.scene);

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

    this.traffic = new TrafficSystem(this.scene, this.assets, this.audio);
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
      if (e.button === 0 && !this.pointerLocked) {
        this.requestPointerLock();
      } else if (e.button === 2) {
        this.rightDragging = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.rightDragging = false;
    });
    el.addEventListener(
      'wheel',
      (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        this.camDist = Math.max(0, Math.min(7.5, this.camDist + e.deltaY * 0.004));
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
      // ignore pointer lock rejections in non-interactive contexts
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
    this.keys.add(e.code);

    if (this.state === 'playing') {
      if (e.code === 'Space') this.jumpQueued = true;
      if (e.code === 'KeyE') this.interactQueued = true;
      if (e.code === 'KeyV') this.toggleCameraView();
      if (e.code === 'Digit1') this.useConsumable('latiao');
      if (e.code === 'Digit2') this.useConsumable('iced_tea');
      if (e.code === 'Digit3') this.useConsumable('sausage');
      if (e.code === 'Digit4') this.useConsumable('onigiri');
      if (e.code === 'KeyP' || (e.code === 'Escape' && !this.pointerLocked)) {
        this.togglePause();
      }
    } else if (this.state === 'shop') {
      if (e.code === 'Escape' || e.code === 'KeyE') {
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
    this.camDist = this.firstPerson ? 0 : 4.4;
    this.camPitch = this.firstPerson ? 0.05 : 0.24;
    this.player?.setFirstPersonHidden(this.firstPerson);
    this.emitHud();
  }

  private setState(s: GameState): void {
    this.state = s;
    if (s !== 'playing') {
      this.releasePointerLock();
      this.rightDragging = false;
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

  public startNewGame(): void {
    this.audio.unlock();
    this.coins = GAME_CONSTANTS.STARTING_COINS;
    this.inventory = { latiao: 0, iced_tea: 0, sausage: 0, onigiri: 0 };
    this.startDay(1, false);
  }

  public retryCurrentDay(): void {
    this.audio.unlock();
    // Give at least a small pocket change floor on retry so player is never stuck
    if (this.coins < 4) this.coins = 4;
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
    this.boughtInShopToday = false;
    this.stage = 'wake_up';
    this.firstPerson = false;
    this.camDist = 4.4;
    this.currentCamDist = 3.2;
    this.camYaw = -Math.PI * 0.5; // Facing East from bed toward bedroom door!
    this.camPitch = 0.22;
    this.cameraShake = 0;
    this.stinkWarnTimer = 0;
    this.inStickyGoo = false;

    this.setupDayEnvironment(this.currentDay, false, keepGear);
    this.setState('playing');
    this.requestPointerLock();
    this.callbacks.onToast(`第 ${this.currentDay} 天，起床下楼去便利店逛逛`, 'neutral');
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

    this.particles.clear();
    this.maggots.resetDay();
    this.traffic.initForDay(this.world.intersections, this.dayCfg);

    if (isTitle) {
      // Showcase protagonist in pajamas & nightcap standing on sidewalk outside home & convenience store!
      this.player.resetForNewDay(false);
      this.player.position.set(-36.5, CITY_GRID.SIDEWALK_Y, 11.2);
      this.player.yaw = Math.PI; // Facing North toward Anning Rd traffic!
      this.player.wakeUpTimer = 0;
      this.player.setFirstPersonHidden(false);
      this.player.root.position.copy(this.player.position);
      this.player.root.rotation.set(0, this.player.yaw, 0);
    } else {
      this.player.resetForNewDay(keepGear);
      this.player.setFirstPersonHidden(false);
    }
  }

  // --- Shop & Consumables API ---
  public buyShopItem(id: ShopItemId): { ok: boolean; msg: string } {
    if (!this.player) return { ok: false, msg: '未就绪' };
    const item = SHOP_ITEMS.find((i) => i.id === id);
    if (!item) return { ok: false, msg: '无此商品' };

    if (id === 'gloves' && this.player.hasGloves) {
      return { ok: false, msg: '已经买过手套了' };
    }
    if (this.coins < item.price) {
      return { ok: false, msg: '金币不够，出门踩几只蛆就有钱了' };
    }

    this.coins -= item.price;
    this.spentToday += item.price;
    this.boughtInShopToday = true;

    if (item.kind === 'consumable') {
      const cid = item.id as ConsumableId;
      this.inventory[cid] = (this.inventory[cid] || 0) + 1;
      this.audio.playBuyItem();
    } else if (item.id === 'gas_mask') {
      this.player.gasMaskCharges = item.maskCharges ?? 25;
      this.player.syncGasMaskVisual();
      this.audio.playEquipMask();
    } else if (item.id === 'gloves') {
      this.player.hasGloves = true;
      this.audio.playBuyItem();
    }

    if (this.stage === 'shop') {
      this.stage = 'commute';
    }
    this.emitHud();
    return { ok: true, msg: `买了 ${item.name}` };
  }

  public closeShop(): void {
    if (this.state !== 'shop') return;
    this.lastTime = performance.now();
    this.setState('playing');
    this.requestPointerLock();
    if (this.boughtInShopToday && this.stage === 'commute') {
      this.callbacks.onToast('买完东西了，过马路去东北角新天地广场的机厅', 'good');
    }
  }

  public useConsumable(id: ConsumableId): void {
    if (!this.player || this.state !== 'playing') return;
    if ((this.inventory[id] || 0) <= 0) return;
    const item = SHOP_ITEMS.find((i) => i.id === id);
    if (!item) return;

    this.inventory[id]--;
    if (item.sanRestore) {
      this.player.san = Math.min(GAME_CONSTANTS.MAX_SAN, this.player.san + item.sanRestore);
    }
    if (item.staminaRestore) {
      this.player.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, this.player.stamina + item.staminaRestore);
    }
    if (item.speedBoostSec) {
      this.player.speedBoostTimer = Math.max(this.player.speedBoostTimer, item.speedBoostSec);
    }
    this.audio.playEatSnack();
    this.particles.emitSnackSparkle(this.player.position, item.speedBoostSec ? 0x38bdf8 : 0x4ade80);
    this.callbacks.onToast(`用了 ${item.name}`, 'good');
    this.emitHud();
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
      this.callbacks.onToast(`投币需要 ${GAME_CONSTANTS.MAIMAI_COST} 金币，出门踩两只就行`, 'warn');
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
      // Keep street traffic alive in the background!
      if (this.traffic && this.player) {
        this.traffic.update(dt * 0.5, new THREE.Vector3(999, 99, 999), 99);
      }
      this.particles.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateTitleShowcase(dt: number): void {
    if (!this.player || !this.traffic) return;
    this.titleOrbitAngle += dt * 0.22;

    // Scenic elevated street framing: shows protagonist in pajamas & nightcap on sidewalk + convenience store + live Anning Rd traffic & signals!
    const px = this.player.position.x;
    const pz = this.player.position.z;
    this.camera.position.set(
      px - 4.8 + Math.sin(this.titleOrbitAngle) * 2.2,
      3.4 + Math.cos(this.titleOrbitAngle * 0.8) * 0.35,
      pz - 6.8
    );
    this.camera.lookAt(px + 6.5, 1.8, pz + 3.2);

    this.skyDome.position.copy(this.camera.position);
    this.updateSunAnchor(this.player.position);
    this.traffic.update(dt, new THREE.Vector3(999, 99, 999), 99);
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

    // 1. Player Movement
    const jumpPressed = this.jumpQueued;
    this.jumpQueued = false;
    const interactPressed = this.interactQueued;
    this.interactQueued = false;

    const movedDist = this.player.update(
      dt,
      {
        forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
        backward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
        left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
        right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
        sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
        jumpPressed,
        camYaw: this.camYaw,
      },
      this.world,
      this.inStickyGoo
    );

    const p = this.player.position;
    const groundY = this.world.getGroundHeight(p.x, p.z, p.y);

    // 2. Mission Stage Progression
    if (this.stage === 'wake_up' && this.world.isOutsideHome(p.x, p.z)) {
      this.stage = this.boughtInShopToday ? 'commute' : 'shop';
      this.callbacks.onToast('下楼了，先去右边便利店买点补给吧', 'neutral');
    } else if (this.stage === 'commute' && this.world.isInsideMall(p.x, p.z)) {
      this.stage = 'arcade';
      this.callbacks.onToast('进商场了，往里面电玩城走', 'good');
    }

    // 3. Interactive Proximity Detection (Convenience Store Counter / maimai DX Cabinets)
    this.currentInteractKind = null;
    const distShop = p.distanceTo(this.world.shopCounterPos);
    if (distShop < 3.0) {
      this.currentInteractKind = 'shop';
    } else {
      for (const mt of this.world.maimaiTargets) {
        if (p.distanceTo(mt) < 2.6) {
          this.currentInteractKind = 'maimai';
          break;
        }
      }
    }

    if (interactPressed && this.currentInteractKind) {
      if (this.currentInteractKind === 'shop') {
        this.setState('shop');
        return;
      } else if (this.currentInteractKind === 'maimai') {
        if (!this.boughtInShopToday) {
          this.callbacks.onToast('今天还没去楼下便利店买东西，先去买点吃的或装备吧', 'warn');
        } else {
          this.startMaimaiSession();
          return;
        }
      }
    }

    // 4. Traffic & Signals Simulation (Getting hit sends protagonist flying — NO HP bar, NO Game Over!)
    const trafficFb = this.traffic.update(dt, p, groundY);
    if (trafficFb.hitByCar) {
      this.player.launchFlying(trafficFb.launchX, trafficFb.launchY, trafficFb.launchZ);
      this.cameraShake = Math.max(this.cameraShake, trafficFb.cameraShake);
      this.callbacks.onToast(trafficFb.isHeavyVehicle ? '被大车撞飞了' : '被车撞飞了', 'neutral');
    }

    // 5. Real Physics Maggots (Universal walk-triggered tight-radius spawn + 0.1s telegraph + variant powers!)
    const magRes = this.maggots.update(
      dt,
      this.dayCfg,
      this.world,
      p,
      this.player.velocity,
      movedDist,
      this.traffic.getVehicles(),
      true
    );

    this.inStickyGoo = magRes.inStickyGoo;

    // Jumper mid-air pounce hit!
    if (magRes.jumperHitKnockX !== 0 || magRes.jumperHitKnockZ !== 0) {
      this.player.applyKnockback(magRes.jumperHitKnockX, magRes.jumperHitKnockZ, 0.25);
      const jSan =
        this.player.gasMaskCharges > 0
          ? magRes.jumperSanLoss * GAME_CONSTANTS.GAS_MASK_DAMAGE_MULT
          : magRes.jumperSanLoss;
      this.player.san = Math.max(0, this.player.san - jSan);
      this.cameraShake = Math.max(this.cameraShake, magRes.cameraShake);
      this.callbacks.onToast('被跳蛆扑脸撞了一下', 'warn');
    }

    if (magRes.stompedCount > 0) {
      this.coins += magRes.coinsEarned; // basic +1, jumper +2, fat +3, stink +4!

      let actualSanLoss = magRes.rawSanLoss;
      if (this.player.gasMaskCharges > 0) {
        actualSanLoss *= GAME_CONSTANTS.GAS_MASK_DAMAGE_MULT;
        this.player.gasMaskCharges = Math.max(0, this.player.gasMaskCharges - magRes.stompedCount);
        this.player.syncGasMaskVisual();
        if (this.player.gasMaskCharges === 0) {
          this.callbacks.onToast('防毒面具滤芯用完了', 'warn');
        }
      }

      this.player.san = Math.max(0, this.player.san - actualSanLoss);
      this.cameraShake = Math.max(this.cameraShake, magRes.cameraShake);
      const hitStink = magRes.stompTypes.includes('stink');
      const hitFat = magRes.stompTypes.includes('fat');
      const hitJumper = magRes.stompTypes.includes('jumper');
      const variantTag = hitStink ? '臭蛆' : hitFat ? '肥蛆分裂' : hitJumper ? '跳蛆' : undefined;

      this.callbacks.onSplatFlash(hitStink);
      this.callbacks.onFloatFeedback(magRes.coinsEarned, -actualSanLoss, variantTag);
    }

    if (magRes.stinkAuraTick > 0) {
      const mult = this.player.gasMaskCharges > 0 ? 0.15 : 1.0;
      this.player.san = Math.max(0, this.player.san - magRes.stinkAuraTick * mult);
      this.stinkWarnTimer = this.player.gasMaskCharges > 0 ? 0 : 0.35;
    } else if (this.stinkWarnTimer > 0) {
      this.stinkWarnTimer = Math.max(0, this.stinkWarnTimer - dt);
    }

    if (this.player.san <= 0) {
      this.triggerGameOver('san');
      return;
    }

    // 6. Particles, Sky, Sun & Pointer-Lock Anti-Clip Camera
    this.particles.update(dt);
    this.skyDome.position.copy(p);
    this.updateSunAnchor(p);
    this.updateCamera(dt);

    // 7. Throttled HUD & Minimap updates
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

  private updateCamera(dt: number): void {
    if (!this.player || !this.world) return;
    const p = this.player.position;

    // Gentle wake-up camera rise from bed pillow height during first 0.85s
    const wakeFrac = this.player.wakeUpTimer > 0 ? this.player.wakeUpTimer / 0.85 : 0;
    const eyeY = p.y + 1.54 - wakeFrac * 0.45;
    this.tmpPivot.set(p.x, eyeY, p.z);

    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.cameraShake * 0.35;
    const sy = (Math.random() - 0.5) * this.cameraShake * 0.35;

    if (this.firstPerson) {
      this.camera.position.set(p.x + sx, eyeY + sy, p.z);
      const lookX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
      const lookY = -Math.sin(this.camPitch);
      const lookZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);
      this.tmpLook.set(p.x + lookX * 10, eyeY + lookY * 10, p.z + lookZ * 10);
      this.camera.lookAt(this.tmpLook);
      return;
    }

    // Third-person spring-arm direction from pivot toward camera
    this.tmpCamDir.set(
      Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * Math.cos(this.camPitch)
    ).normalize();

    const maxSafeDist = this.world.raycastCamera(this.tmpPivot, this.tmpCamDir, this.camDist) - 0.28;
    const targetDist = Math.max(0.55, Math.min(this.camDist, maxSafeDist));
    // Pull in immediately to avoid clipping walls, ease out smoothly!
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
    if (this.stage === 'wake_up') {
      return { text: '起床下楼出门', target: new THREE.Vector3(-44, 0.16, 13.5) };
    }
    if (this.stage === 'shop') {
      return {
        text: '去楼下便利店买点东西',
        target: new THREE.Vector3(CITY_GRID.SHOP.counterInteractPos.x, 0.16, CITY_GRID.SHOP.counterInteractPos.z),
      };
    }
    if (this.stage === 'commute') {
      return {
        text: '过马路去新天地广场',
        target: new THREE.Vector3(42, 0.16, -166),
      };
    }
    return {
      text: '进机厅找台舞萌上机',
      target: new THREE.Vector3(42, 0.16, -196),
    };
  }

  private emitHud(): void {
    if (!this.player) return;
    const obj = this.getObjectiveInfo();
    const dist = Math.hypot(this.player.position.x - obj.target.x, this.player.position.z - obj.target.z);

    let prompt: string | null = null;
    if (this.currentInteractKind === 'shop') {
      prompt = '[E] 买东西';
    } else if (this.currentInteractKind === 'maimai') {
      prompt =
        this.coins >= GAME_CONSTANTS.MAIMAI_COST
          ? `[E] 投币玩舞萌（${GAME_CONSTANTS.MAIMAI_COST} 币）`
          : `投币差金币（需 ${GAME_CONSTANTS.MAIMAI_COST} 币）`;
    }

    this.callbacks.onHudUpdate({
      dayCfg: this.dayCfg,
      stage: this.stage,
      objectiveText: obj.text,
      objectiveDist: Math.round(dist),
      san: this.player.san,
      stamina: this.player.stamina,
      coins: this.coins,
      gasMaskCharges: this.player.gasMaskCharges,
      hasGloves: this.player.hasGloves,
      speedBoostSec: this.player.speedBoostTimer,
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
    const scale = 1.15; // pixels per meter (~150m diameter visible!)
    const px = this.player.position.x;
    const pz = this.player.position.z;

    const toX = (wx: number) => half + (wx - px) * scale;
    const toY = (wz: number) => half + (wz - pz) * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, size, size);

    // Draw city roads
    ctx.fillStyle = '#383e48';
    const rw = CITY_GRID.ROAD_HALF_W * 2 * scale;
    for (const rx of CITY_GRID.ROAD_XS) {
      ctx.fillRect(toX(rx) - rw * 0.5, 0, rw, size);
    }
    for (const rz of CITY_GRID.ROAD_ZS) {
      ctx.fillRect(0, toY(rz) - rw * 0.5, size, rw);
    }

    // Draw city blocks & landmarks
    for (const b of this.world.minimapBlocks) {
      const x = toX(b.minX);
      const y = toY(b.minZ);
      const w = (b.maxX - b.minX) * scale;
      const h = (b.maxZ - b.minZ) * scale;
      if (x + w < 0 || x > size || y + h < 0 || y > size) continue;
      if (b.kind === 'park') ctx.fillStyle = '#2d5a3b';
      else if (b.kind === 'home') ctx.fillStyle = '#c48a54';
      else if (b.kind === 'shop') ctx.fillStyle = '#22a06b';
      else if (b.kind === 'mall') ctx.fillStyle = '#2563eb';
      else ctx.fillStyle = '#2c333f';
      ctx.fillRect(x, y, w, h);
    }

    // Draw live intersection signals
    for (const st of this.traffic.getIntersectionStates()) {
      const ix = toX(st.signals.ix);
      const iy = toY(st.signals.iz);
      if (ix < -10 || ix > size + 10 || iy < -10 || iy > size + 10) continue;
      ctx.beginPath();
      ctx.arc(ix, iy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = st.nsAspect === 'green' ? '#4ade80' : st.ewAspect === 'green' ? '#f87171' : '#facc15';
      ctx.fill();
    }

    // Draw live vehicles as tiny amber pips
    ctx.fillStyle = '#e2e8f0';
    for (const v of this.traffic.getVehicles()) {
      const vx = toX(v.x);
      const vy = toY(v.z);
      if (vx < 0 || vx > size || vy < 0 || vy > size) continue;
      ctx.fillRect(vx - 1.5, vy - 1.5, 3, 3);
    }

    // Draw current mission target marker (clamped to minimap border if far away!)
    const obj = this.getObjectiveInfo();
    let tx = toX(obj.target.x);
    let ty = toY(obj.target.z);
    const dx = tx - half;
    const dy = ty - half;
    const d = Math.hypot(dx, dy);
    const maxR = half - 10;
    if (d > maxR) {
      tx = half + (dx / d) * maxR;
      ty = half + (dy / d) * maxR;
    }
    ctx.beginPath();
    ctx.arc(tx, ty, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = this.stage === 'shop' ? '#22c55e' : '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Draw player directional arrow in center
    ctx.save();
    ctx.translate(half, half);
    // Camera forward is (-sin(camYaw), -cos(camYaw)); in canvas Y-down, angle = -camYaw
    ctx.rotate(-this.camYaw);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    // Compass N tag
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', half, 12);
  }

  private triggerGameOver(cause: GameOverCause): void {
    this.setState('game_over');
    this.callbacks.onGameOver({
      cause,
      day: this.currentDay,
      stompedToday: this.maggots?.totalStompedToday ?? 0,
      coins: this.coins,
    });
  }
}
