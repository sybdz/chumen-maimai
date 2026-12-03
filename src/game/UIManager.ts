import { SHOP_ITEMS, type ConsumableId, type ShopCategory, type ShopItemId } from './config';
import type { DayClearSummary, GameState, HudSnapshot } from './GameEngine';

export interface UIActions {
  onStartGame: () => void;
  onRetryDay: () => void;
  onNextDay: () => void;
  onReturnTitle: () => void;
  onTogglePause: () => void;
  onToggleMute: () => boolean;
  onOpenShop: () => void;
  onBuyItem: (id: ShopItemId) => { ok: boolean; msg: string; autoClose?: boolean };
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
  private screens: Record<'loading' | 'title' | 'shop' | 'maimai' | 'pause' | 'day_clear', HTMLElement>;
  private hudEl: HTMLElement;
  private crosshairEl: HTMLElement;
  private lockHintEl: HTMLElement;
  private interactEl: HTMLElement;
  private toastEl: HTMLElement;
  private floatWrap: HTMLElement;
  private fxSplat: HTMLElement;
  private fxStink: HTMLElement;
  private fxGiantAura: HTMLElement;

  // Loading
  private loadFill: HTMLElement;
  private loadText: HTMLElement;

  // HUD
  private hudDay: HTMLElement;
  private hudClock: HTMLElement;
  private hudTask: HTMLElement;
  private hudChaosRow: HTMLElement;
  private chaosBots: HTMLElement;
  private chaosMeats: HTMLElement;
  private chaosGiants: HTMLElement;

  private statBox: HTMLElement;
  private hudHungerLabel: HTMLElement;
  private hudHungerVal: HTMLElement;
  private hudHungerBar: HTMLElement;
  private hudStamBar: HTMLElement;
  private hudCoins: HTMLElement;
  private hudSuctionBadge: HTMLElement;
  private hudFlameBadge: HTMLElement;
  private hudCuminBadge: HTMLElement;
  private hudGloveBadge: HTMLElement;
  private hudBoostBadge: HTMLElement;
  private slotEls: HTMLElement[] = [];
  private btnMuteHud: HTMLButtonElement;
  private btnMuteTitle: HTMLButtonElement;

  // Sacred Mall
  private shopCoinsEl: HTMLElement;
  private shopListEl: HTMLElement;
  private shopMsgEl: HTMLElement;
  private shopTabBtns: HTMLButtonElement[] = [];
  private activeCategory: 'all' | ShopCategory = 'all';

  // Maimai
  private maiPctEl: HTMLElement;
  private maiProgFill: HTMLElement;

  private toastTimer: number | null = null;
  private splatTimer: number | null = null;

  private lastHudCoins = 16;
  private lastHasFlamethrower = false;
  private lastHasVacuumAmp = false;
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
    };
    this.hudEl = q('hud');
    this.crosshairEl = q('crosshair');
    this.lockHintEl = q('lock-hint');
    this.interactEl = q('interact-prompt');
    this.toastEl = q('toast-msg');
    this.floatWrap = q('float-feedback');
    this.fxSplat = q('fx-splat');
    this.fxStink = q('fx-stink');
    this.fxGiantAura = q('fx-giant-aura');

    this.loadFill = q('loading-bar-fill');
    this.loadText = q('loading-text');

    this.hudDay = q('hud-day');
    this.hudClock = q('hud-clock');
    this.hudTask = q('hud-task');
    this.hudChaosRow = q('hud-chaos-row');
    this.chaosBots = q('chaos-bots');
    this.chaosMeats = q('chaos-meats');
    this.chaosGiants = q('chaos-giants');

    this.statBox = q('stat-box');
    this.hudHungerLabel = q('hud-hunger-label');
    this.hudHungerVal = q('hud-hunger-val');
    this.hudHungerBar = q('hud-hunger-bar');
    this.hudStamBar = q('hud-stam-bar');
    this.hudCoins = q('hud-coins');
    this.hudSuctionBadge = q('hud-suction-badge');
    this.hudFlameBadge = q('hud-flame-badge');
    this.hudCuminBadge = q('hud-cumin-badge');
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

    // Category tabs inside Pocket Mall
    const tabsWrap = q('shop-tabs');
    this.shopTabBtns = Array.from(tabsWrap.querySelectorAll('button.mall-tab'));
    for (const btn of this.shopTabBtns) {
      btn.addEventListener('click', () => {
        this.activeCategory = (btn.dataset.cat as 'all' | ShopCategory) || 'all';
        for (const b of this.shopTabBtns) b.classList.toggle('active', b === btn);
        this.renderShopItems();
      });
    }

    // Buttons
    q('btn-start').addEventListener('click', () => actions.onStartGame());
    q('btn-hud-shop').addEventListener('click', () => actions.onOpenShop());
    q('btn-shop-close').addEventListener('click', () => actions.onCloseShop());
    q('btn-shop-close-x').addEventListener('click', () => actions.onCloseShop());
    q('btn-mai-quit').addEventListener('click', () => actions.onAbortMaimai());
    q('btn-resume').addEventListener('click', () => actions.onTogglePause());
    q('btn-pause-retry').addEventListener('click', () => actions.onRetryDay());
    q('btn-pause-title').addEventListener('click', () => actions.onReturnTitle());
    q('btn-next-day').addEventListener('click', () => actions.onNextDay());
    q('btn-clear-title').addEventListener('click', () => actions.onReturnTitle());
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
      this.fxGiantAura.classList.remove('active');
    } else if (state === 'playing') {
      this.hudEl.classList.remove('hidden');
    } else if (state === 'shop') {
      this.hudEl.classList.remove('hidden');
      this.screens.shop.classList.add('active');
      this.shopMsgEl.className = 'shop-msg';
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
    }
  }

  private renderShopItems(): void {
    this.shopCoinsEl.textContent = `¥ ${this.lastHudCoins}`;
    this.shopListEl.innerHTML = '';

    const filtered =
      this.activeCategory === 'all'
        ? SHOP_ITEMS
        : SHOP_ITEMS.filter((i) => i.category === this.activeCategory);

    for (const item of filtered) {
      const owned =
        (item.id === 'flamethrower' && this.lastHasFlamethrower) ||
        (item.id === 'vacuum_amp' && this.lastHasVacuumAmp) ||
        (item.id === 'gloves' && this.lastHasGloves);
      const canAfford = this.lastHudCoins >= item.price && !owned;
      const featured = item.id === 'stove' || item.id === 'flamethrower' || item.id === 'maggot_pill';

      const card = document.createElement('div');
      card.className = `mall-card${featured ? ' featured' : ''}`;

      let btnLabel = '购买';
      if (owned) btnLabel = '已拥有';
      else if (item.id === 'stove') btnLabel = '放置';
      else if (item.id === 'maggot_pill' || item.id === 'cumin_spice') btnLabel = '使用';

      card.innerHTML = `
        <div class="mall-card-top">
          <div class="mall-icon-box">${item.icon}</div>
          <div>
            <div class="mall-card-head">
              <span class="mall-item-name">${item.name}</span>
              <span class="mall-item-tag">${item.tag}</span>
            </div>
            <div class="mall-item-desc">${item.summary}</div>
          </div>
        </div>
        <div class="mall-card-foot">
          <div class="mall-price">¥ ${item.price}</div>
          <button class="mall-buy-btn${owned ? ' owned' : ''}" ${canAfford ? '' : 'disabled'}>
            ${btnLabel}
          </button>
        </div>
      `;

      const btn = card.querySelector('button')!;
      btn.addEventListener('click', () => {
        const res = this.actions.onBuyItem(item.id);
        this.shopMsgEl.textContent = res.msg;
        this.shopMsgEl.className = `shop-msg ${res.ok ? 'ok' : 'err'}`;
        if (!res.autoClose) {
          this.renderShopItems();
        }
      });

      this.shopListEl.appendChild(card);
    }
  }

  public updateHud(h: HudSnapshot): void {
    this.lastHudCoins = h.coins;
    this.lastHasFlamethrower = h.hasFlamethrower;
    this.lastHasVacuumAmp = h.hasVacuumAmp;
    this.lastHasGloves = h.hasGloves;

    this.hudDay.textContent = `第 ${h.dayCfg.day} 天`;
    this.hudClock.textContent = `${h.dayCfg.timeLabel} · ${h.dayCfg.weatherLabel}`;
    this.hudTask.textContent =
      h.objectiveDist > 3 ? `${h.objectiveText}（${h.objectiveDist}m）` : h.objectiveText;

    // Live Chaos Chips
    const hasChaos = h.activeTransformers > 0 || h.activeMeats > 0 || h.activeGiantMaggots > 0;
    this.hudChaosRow.classList.toggle('hidden', !hasChaos);
    this.chaosBots.classList.toggle('hidden', h.activeTransformers <= 0);
    this.chaosBots.textContent = `变形金刚 ${h.activeTransformers}`;
    this.chaosMeats.classList.toggle('hidden', h.activeMeats <= 0);
    this.chaosMeats.textContent = `蛆肉 ${h.activeMeats}`;
    this.chaosGiants.classList.toggle('hidden', h.activeGiantMaggots <= 0);
    this.chaosGiants.textContent = `大蛆 ${h.activeGiantMaggots}`;

    // Hunger & Giant Maggot Form
    const hungerInt = Math.ceil(h.hunger);
    this.statBox.classList.toggle('giant-mode', h.isGiantMaggot);
    this.fxGiantAura.classList.toggle('active', h.isGiantMaggot);
    if (h.isGiantMaggot) {
      this.hudHungerLabel.textContent = '大蛆';
      this.hudHungerVal.textContent = '0';
      this.hudHungerBar.className = 'bar-fill hunger giant';
    } else {
      this.hudHungerLabel.textContent = '饥饿';
      this.hudHungerVal.textContent = String(hungerInt);
      this.hudHungerBar.style.width = `${Math.max(0, Math.min(100, h.hunger))}%`;
      this.hudHungerBar.className = `bar-fill hunger${hungerInt <= 25 ? ' low' : ''}`;
    }

    this.hudStamBar.style.width = `${Math.max(0, Math.min(100, h.stamina))}%`;
    this.hudCoins.textContent = String(h.coins);

    this.hudSuctionBadge.classList.toggle('hidden', h.capturedMaggots <= 0);
    this.hudSuctionBadge.textContent = `已吸 ${h.capturedMaggots}/${h.captureCap}`;
    this.hudSuctionBadge.classList.toggle('has-worms', h.capturedMaggots > 0);
    this.hudFlameBadge.classList.toggle('hidden', !h.hasFlamethrower);
    this.hudGloveBadge.classList.toggle('hidden', !h.hasGloves);

    if (h.cuminBuffSec > 0) {
      this.hudCuminBadge.classList.remove('hidden');
      this.hudCuminBadge.textContent = `孜然 ${Math.ceil(h.cuminBuffSec)}s`;
    } else {
      this.hudCuminBadge.classList.add('hidden');
    }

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
    }, 3200);
  }

  public showFloatFeedback(coinsDelta: number, label?: string): void {
    const tag = document.createElement('div');
    tag.className = 'float-item';
    const labelHtml = label ? `<span class="fl-label">${label}</span>` : '';
    const coinHtml = coinsDelta > 0 ? `<span class="fl-coin">+${coinsDelta} 币</span>` : '';
    tag.innerHTML = `${labelHtml}${coinHtml}`;
    this.floatWrap.appendChild(tag);
    window.setTimeout(() => tag.remove(), 920);
  }

  public flashSplat(kind: 'splat' | 'stink' | 'sacred' | 'boom'): void {
    this.fxSplat.className = `fx-layer active ${kind}`;
    if (this.splatTimer !== null) window.clearTimeout(this.splatTimer);
    this.splatTimer = window.setTimeout(() => {
      this.fxSplat.classList.remove('active');
    }, kind === 'sacred' ? 320 : 210);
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
}
