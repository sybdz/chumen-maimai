import './style.css';
import { GameEngine } from './game/GameEngine';
import { UIManager } from './game/UIManager';

const container = document.getElementById('canvas-container')!;
const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
const maimaiCanvas = document.getElementById('maimai-canvas') as HTMLCanvasElement;

let engine: GameEngine;

const ui = new UIManager({
  onStartGame: () => engine.startNewGame(),
  onRetryDay: () => engine.retryCurrentDay(),
  onNextDay: () => engine.startNextDay(),
  onReturnTitle: () => engine.returnToTitle(),
  onTogglePause: () => engine.togglePause(),
  onToggleMute: () => engine.toggleMute(),
  onOpenShop: () => engine.openShop(),
  onBuyItem: (id) => engine.buyShopItem(id),
  onCloseShop: () => engine.closeShop(),
  onUseConsumable: (id) => engine.useConsumable(id),
  onAbortMaimai: () => engine.abortMaimai(),
});

engine = new GameEngine(container, minimapCanvas, maimaiCanvas, {
  onLoadProgress: (pct) => ui.setLoadProgress(pct),
  onStateChange: (state) => ui.setState(state),
  onHudUpdate: (hud) => ui.updateHud(hud),
  onToast: (msg, tone) => ui.showToast(msg, tone),
  onFloatFeedback: (coinsDelta, label) => ui.showFloatFeedback(coinsDelta, label),
  onSplatFlash: (kind) => ui.flashSplat(kind),
  onDayClear: (summary) => ui.renderDayClear(summary),
  onMaimaiHud: (pct, combo, prog) => ui.updateMaimaiHud(pct, combo, prog),
});

(window as unknown as { __GAME__?: GameEngine }).__GAME__ = engine;

engine.init().catch((err) => {
  console.error('Init failed:', err);
  const txt = document.getElementById('loading-text');
  if (txt) txt.textContent = `加载出错：${String(err)}`;
});
