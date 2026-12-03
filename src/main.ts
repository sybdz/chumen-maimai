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
  onFloatFeedback: (coinsDelta, sanDelta, label) => ui.showFloatFeedback(coinsDelta, sanDelta, label),
  onSplatFlash: (isStink) => ui.flashSplat(isStink),
  onDayClear: (summary) => ui.renderDayClear(summary),
  onGameOver: (summary) => ui.renderGameOver(summary),
  onMaimaiHud: (pct, combo, prog) => ui.updateMaimaiHud(pct, combo, prog),
});

// Expose clean debug hook on window for automated verification only
(window as unknown as { __GAME__?: GameEngine }).__GAME__ = engine;

engine.init().catch((err) => {
  console.error('Init failed:', err);
  const txt = document.getElementById('loading-text');
  if (txt) txt.textContent = `加载出错：${String(err)}`;
});
