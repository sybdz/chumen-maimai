import { SHOP_ITEMS, type ConsumableId, type ShopItemId } from './config';
import type { DayClearSummary, GameOverSummary, GameState, HudSnapshot } from './GameEngine';

export interface UIActions {
  onStartGame: () => void;
  onRetryDay: () => void;
  onNextDay: () => void;
  onReturnTitle: () => void;
  onTogglePause: () => void;
  onToggleMute: () => boolean;
  onBuyItem: (id: ShopItemId) => { ok: boolean; msg: string };
  onCloseShop: () => void;
  onUseConsumable: (id: ConsumableId) => void;
  onAbortMaimai: () => void;
}

const SLOT_ITEMS: { id: ConsumableId; key: string; name: string }[] = [
  { id: 'latiao', key: '1', name: '大辣片' },
  { id: 'iced_tea', key: '2', name: '冰红茶' },
  { id: 'sausage', key: '3', name: '烤肠' },
  { id: 'onigiri', key: '4', name: '饭团' },
];

export class UIManager {
  private actions: UIActions;
  private screens: Record<'loading' | 'title' | 'shop' | 'maimai' | 'pause' | 'day_clear' | 'game_over', HTMLElement>;
  private hudEl: HTMLElement;
  private crosshairEl: HTMLElement;
  private lockHintEl: HTMLElement;
  private interactEl: HTMLElement;
  private toastEl: HTMLElement;
  private floatWrap: HTMLElement;
  private fxSplat: HTMLElement;
  private fxStink: HTMLElement;

  // Loading
  private loadFill: HTMLElement;
  private loadText: HTMLElement;

  // HUD
  private hudDay: HTMLElement;
  private hudClock: HTMLElement;
  private hudTask: HTMLElement;
  private hudSanVal: HTMLElement;
  private hudSanBar: HTMLElement;
  private hudStamBar: HTMLElement;
  private hudCoins: HTMLElement;
  private hudMaskRow: HTMLElement;
  private hudMaskVal: HTMLElement;
  private hudGloveBadge: HTMLElement;
  private hudBoostBadge: HTMLElement;
  private slotEls: HTMLElement[] = [];
  private btnMuteHud: HTMLButtonElement;
  private btnMuteTitle: HTMLButtonElement;

  // Shop
  private shopCoinsEl: HTMLElement;
  private shopListEl: HTMLElement;
  private shopMsgEl: HTMLElement;

  // Maimai
  private maiPctEl: HTMLElement;
  private maiProgFill: HTMLElement;

  private toastTimer: number | null = null;
  private splatTimer: number | null = null;
  private lastHudCoins = 0;
  private lastHasGloves = false;

  constructor(actions: UIActions) {
    this.actions = actions;
    const q = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

    this.screens = {
      loading: q('screen-loading'),
      title: q('screen-title'),
      shop: q('screen-shop'),
      maimai: q('screen-maimai'),
      pause: q('screen-pause'),
      day_clear: q('screen-day-clear'),
      game_over: q('screen-gameover'),
    };
    this.hudEl = q('hud');
    this.crosshairEl = q('crosshair');
    this.lockHintEl = q('lock-hint');
    this.interactEl = q('interact-prompt');
    this.toastEl = q('toast-msg');
    this.floatWrap = q('float-feedback');
    this.fxSplat = q('fx-splat');
    this.fxStink = q('fx-stink');

    this.loadFill = q('loading-bar-fill');
    this.loadText = q('loading-text');

    this.hudDay = q('hud-day');
    this.hudClock = q('hud-clock');
    this.hudTask = q('hud-task');
    this.hudSanVal = q('hud-san-val');
    this.hudSanBar = q('hud-san-bar');
    this.hudStamBar = q('hud-stam-bar');
    this.hudCoins = q('hud-coins');
    this.hudMaskRow = q('hud-mask-row');
    this.hudMaskVal = q('hud-mask-val');
    this.hudGloveBadge = q('hud-glove-badge');
    this.hudBoostBadge = q('hud-boost-badge');
    this.btnMuteHud = q('btn-hud-mute');
    this.btnMuteTitle = q('btn-title-mute');

    this.shopCoinsEl = q('shop-coins');
    this.shopListEl = q('shop-list');
    this.shopMsgEl = q('shop-msg');

    this.maiPctEl = q('mai-pct');
    this.maiProgFill = q('mai-prog-fill');

    // Quickbar slots
    const quickbar = q('quickbar');
    quickbar.innerHTML = '';
    SLOT_ITEMS.forEach((slot) => {
      const el = document.createElement('button');
      el.className = 'qslot empty';
      el.innerHTML = `<span class="qkey">${slot.key}</span><span class="qname">${slot.name}</span><span class="qcnt">0</span>`;
      el.addEventListener('click', () => actions.onUseConsumable(slot.id));
      quickbar.appendChild(el);
      this.slotEls.push(el);
    });

    // Buttons
    q('btn-start').addEventListener('click', () => actions.onStartGame());
    q('btn-shop-close').addEventListener('click', () => actions.onCloseShop());
    q('btn-mai-quit').addEventListener('click', () => actions.onAbortMaimai());
    q('btn-resume').addEventListener('click', () => actions.onTogglePause());
    q('btn-pause-retry').addEventListener('click', () => actions.onRetryDay());
    q('btn-pause-title').addEventListener('click', () => actions.onReturnTitle());
    q('btn-next-day').addEventListener('click', () => actions.onNextDay());
    q('btn-clear-title').addEventListener('click', () => actions.onReturnTitle());
    q('btn-retry').addEventListener('click', () => actions.onRetryDay());
    q('btn-go-title').addEventListener('click', () => actions.onReturnTitle());
    q('btn-hud-pause').addEventListener('click', () => actions.onTogglePause());

    const handleMute = () => {
      const muted = actions.onToggleMute();
      this.syncMute(muted);
    };
    this.btnMuteHud.addEventListener('click', handleMute);
    this.btnMuteTitle.addEventListener('click', handleMute);

    this.renderShopItems();
  }

  private syncMute(muted: boolean): void {
    this.btnMuteHud.textContent = muted ? '静音' : '声音';
    this.btnMuteTitle.textContent = muted ? '声音：关' : '声音：开';
  }

  public setLoadProgress(pct: number): void {
    const p = Math.round(pct * 100);
    this.loadFill.style.width = `${Math.max(5, p)}%`;
    this.loadText.textContent = `加载场景与模型 ${p}%`;
  }

  public setState(state: GameState): void {
    Object.values(this.screens).forEach((el) => el.classList.remove('active'));
    this.fxStink.classList.remove('active');

    if (state === 'loading') {
      this.screens.loading.classList.add('active');
      this.hudEl.classList.add('hidden');
    } else if (state === 'title') {
      this.screens.title.classList.add('active');
      this.hudEl.classList.add('hidden');
    } else if (state === 'playing') {
      this.hudEl.classList.remove('hidden');
    } else if (state === 'shop') {
      this.hudEl.classList.remove('hidden');
      this.screens.shop.classList.add('active');
      this.shopMsgEl.textContent = '';
      this.renderShopItems();
    } else if (state === 'maimai') {
      this.hudEl.classList.add('hidden');
      this.screens.maimai.classList.add('active');
    } else if (state === 'paused') {
      this.hudEl.classList.remove('hidden');
      this.screens.pause.classList.add('active');
    } else if (state === 'day_clear') {
      this.hudEl.classList.add('hidden');
      this.screens.day_clear.classList.add('active');
    } else if (state === 'game_over') {
      this.hudEl.classList.add('hidden');
      this.screens.game_over.classList.add('active');
    }
  }

  private renderShopItems(): void {
    this.shopCoinsEl.textContent = `¥ ${this.lastHudCoins}`;
    this.shopListEl.innerHTML = '';

    for (const item of SHOP_ITEMS) {
      const ownedGloves = item.id === 'gloves' && this.lastHasGloves;
      const canAfford = this.lastHudCoins >= item.price && !ownedGloves;
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div class="shop-info">
          <div class="shop-name">${item.name}</div>
          <div class="shop-desc">${item.summary}</div>
        </div>
        <button class="shop-buy-btn" ${canAfford ? '' : 'disabled'}>
          ${ownedGloves ? '已购' : `¥${item.price}`}
        </button>
      `;
      const btn = row.querySelector('button')!;
      btn.addEventListener('click', () => {
        const res = this.actions.onBuyItem(item.id);
        this.shopMsgEl.textContent = res.msg;
        this.shopMsgEl.className = `shop-msg ${res.ok ? 'ok' : 'err'}`;
        this.renderShopItems();
      });
      this.shopListEl.appendChild(row);
    }
  }

  public updateHud(h: HudSnapshot): void {
    this.lastHudCoins = h.coins;
    this.lastHasGloves = h.hasGloves;

    this.hudDay.textContent = `第 ${h.dayCfg.day} 天`;
    this.hudClock.textContent = `${h.dayCfg.timeLabel} · ${h.dayCfg.weatherLabel}`;
    this.hudTask.textContent =
      h.objectiveDist > 3 ? `${h.objectiveText}（${h.objectiveDist}m）` : h.objectiveText;

    const sanInt = Math.ceil(h.san);
    this.hudSanVal.textContent = String(sanInt);
    this.hudSanBar.style.width = `${Math.max(0, Math.min(100, h.san))}%`;
    this.hudSanBar.classList.toggle('low', sanInt <= 30);

    this.hudStamBar.style.width = `${Math.max(0, Math.min(100, h.stamina))}%`;
    this.hudCoins.textContent = String(h.coins);

    if (h.gasMaskCharges > 0) {
      this.hudMaskRow.classList.remove('hidden');
      this.hudMaskVal.textContent = `${h.gasMaskCharges}`;
    } else {
      this.hudMaskRow.classList.add('hidden');
    }
    this.hudGloveBadge.classList.toggle('hidden', !h.hasGloves);
    if (h.speedBoostSec > 0) {
      this.hudBoostBadge.classList.remove('hidden');
      this.hudBoostBadge.textContent = `提速 ${Math.ceil(h.speedBoostSec)}s`;
    } else {
      this.hudBoostBadge.classList.add('hidden');
    }

    SLOT_ITEMS.forEach((slot, idx) => {
      const cnt = h.inventory[slot.id] || 0;
      const el = this.slotEls[idx];
      el.classList.toggle('empty', cnt <= 0);
      el.querySelector('.qcnt')!.textContent = String(cnt);
    });

    this.crosshairEl.classList.toggle('hidden', !h.pointerLocked);
    this.lockHintEl.classList.toggle('hidden', h.pointerLocked);

    if (h.interactPrompt) {
      this.interactEl.textContent = h.interactPrompt;
      this.interactEl.classList.remove('hidden');
    } else {
      this.interactEl.classList.add('hidden');
    }

    this.fxStink.classList.toggle('active', h.stinkWarning);
    this.syncMute(h.muted);

    if (this.screens.shop.classList.contains('active')) {
      this.shopCoinsEl.textContent = `¥ ${h.coins}`;
    }
  }

  public showToast(msg: string, tone: 'neutral' | 'good' | 'warn' = 'neutral'): void {
    this.toastEl.textContent = msg;
    this.toastEl.className = `toast-msg ${tone}`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 3400);
  }

  public showFloatFeedback(coinsDelta: number, sanDelta: number, label?: string): void {
    const tag = document.createElement('div');
    tag.className = 'float-item';
    const prefix = label ? `${label} ` : '';
    const sanStr = Math.abs(sanDelta) >= 0.5 ? `  SAN ${sanDelta.toFixed(1)}` : '';
    tag.innerHTML = `<span class="fl-coin">${prefix}+${coinsDelta} 币</span><span class="fl-san">${sanStr}</span>`;
    this.floatWrap.appendChild(tag);
    window.setTimeout(() => tag.remove(), 900);
  }

  public flashSplat(isStink: boolean): void {
    this.fxSplat.classList.toggle('stink', isStink);
    this.fxSplat.classList.add('active');
    if (this.splatTimer !== null) window.clearTimeout(this.splatTimer);
    this.splatTimer = window.setTimeout(() => {
      this.fxSplat.classList.remove('active');
    }, 180);
  }

  public updateMaimaiHud(pct: number, _combo: number, prog: number): void {
    this.maiPctEl.textContent = `${pct.toFixed(2)}%`;
    this.maiProgFill.style.width = `${(prog * 100).toFixed(1)}%`;
  }

  public renderDayClear(s: DayClearSummary): void {
    const q = (id: string) => document.getElementById(id)!;
    q('clear-day').textContent = `第 ${s.day} 天出勤完成`;
    q('clear-rank').textContent = s.maimai.rank;
    q('clear-pct').textContent = `${s.maimai.achievementPct.toFixed(4)}%`;
    q('clear-combo').textContent = `${s.maimai.maxCombo}`;
    q('clear-stomped').textContent = `${s.stompedToday} 只`;
    q('clear-spent').textContent = `¥ ${s.spentToday}`;
    q('clear-coins').textContent = `¥ ${s.coinsLeft}`;
  }

  public renderGameOver(s: GameOverSummary): void {
    const q = (id: string) => document.getElementById(id)!;
    q('go-title').textContent = '心态崩了';
    q('go-desc').textContent = '一路踩得太恶心，受不了了，直接回家躺平算了。';
    q('go-stat').textContent = `第 ${s.day} 天 · 已踩 ${s.stompedToday} 只 · 身上剩 ¥${s.coins}`;
  }
}
