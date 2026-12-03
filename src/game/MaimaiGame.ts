import type { AudioSynth } from './AudioSynth';

export interface MaimaiResult {
  achievementPct: number; // e.g. 99.4250
  rank: string; // SSS+, SSS, SS+, SS, S+, S, AAA, AA, A, B
  criticals: number;
  perfects: number;
  greats: number;
  goods: number;
  misses: number;
  maxCombo: number;
}

interface MaiNote {
  id: number;
  lane: number; // 0..7 corresponding to buttons 1..8 clockwise from top-right
  hitTime: number; // seconds since song start
  isEach: boolean; // gold simultaneous double-tap
  judged: boolean;
}

interface JudgePopup {
  lane: number;
  label: string;
  color: string;
  age: number;
}

// Button angles in Canvas coords (0 rad = right/+X, -PI/2 = top/-Y):
// Real maimai DX buttons 1..8 sit at -67.5°, -22.5°, +22.5°, +67.5°, +112.5°, +157.5°, -157.5°, -112.5°
const LANE_ANGLES = [
  (-67.5 * Math.PI) / 180,
  (-22.5 * Math.PI) / 180,
  (22.5 * Math.PI) / 180,
  (67.5 * Math.PI) / 180,
  (112.5 * Math.PI) / 180,
  (157.5 * Math.PI) / 180,
  (-157.5 * Math.PI) / 180,
  (-112.5 * Math.PI) / 180,
];

const LANE_KEY_CODES = ['KeyE', 'KeyD', 'KeyC', 'KeyX', 'KeyZ', 'KeyA', 'KeyQ', 'KeyW'];
const LANE_KEY_LABELS = ['E', 'D', 'C', 'X', 'Z', 'A', 'Q', 'W'];

/**
 * Interactive maimai DX (舞萌 DX) circular 8-button arcade rhythm minigame.
 * Playable with direct mouse clicks on the circular buttons, 8 ring keys (W/E/D/C/X/Z/A/Q),
 * or Space/F/J quick-tap for effortless accessibility!
 */
export class MaimaiGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: AudioSynth;

  private active = false;
  private rafId = 0;
  private lastTs = 0;
  private songTime = 0;
  private songDuration = 19.0;
  private bpm = 128;
  private beatPeriod = 60 / 128;
  private lastBeatIndex = -1;
  private hasGloves = false;

  private notes: MaiNote[] = [];
  private popups: JudgePopup[] = [];
  private btnFlash = new Float32Array(8);

  private criticals = 0;
  private perfects = 0;
  private greats = 0;
  private goods = 0;
  private misses = 0;
  private combo = 0;
  private maxCombo = 0;
  private totalWeight = 0;
  private earnedWeight = 0;

  private onFinish: ((res: MaimaiResult) => void) | null = null;
  private onHudTick: ((pct: number, combo: number, progress: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, audio: AudioSynth) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.audio = audio;

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('keydown', this.onKeyDown);
  }

  public start(
    bpm: number,
    noteCount: number,
    hasGloves: boolean,
    onHudTick: (pct: number, combo: number, progress: number) => void,
    onFinish: (res: MaimaiResult) => void
  ): void {
    this.bpm = bpm;
    this.beatPeriod = 60 / bpm;
    this.hasGloves = hasGloves;
    this.onHudTick = onHudTick;
    this.onFinish = onFinish;

    this.criticals = 0;
    this.perfects = 0;
    this.greats = 0;
    this.goods = 0;
    this.misses = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.popups = [];
    this.btnFlash.fill(0);
    this.lastBeatIndex = -1;

    this.generateChart(noteCount);
    this.songTime = -0.8; // short lead-in
    this.active = true;
    this.lastTs = performance.now();

    this.resizeCanvas();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    this.active = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 460;
    this.canvas.width = size * dpr;
    this.canvas.height = size * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private generateChart(targetNotes: number): void {
    this.notes = [];
    let id = 1;
    let beat = 2.0; // start after 2 beats lead-in
    let curLane = 0;

    while (this.notes.length < targetNotes) {
      const pattern = this.notes.length % 8;
      if (pattern === 4 && this.notes.length + 2 <= targetNotes) {
        // Classic maimai gold EACH simultaneous double-tap!
        const l1 = curLane % 8;
        const l2 = (curLane + 4) % 8;
        const t = beat * this.beatPeriod;
        this.notes.push({ id: id++, lane: l1, hitTime: t, isEach: true, judged: false });
        this.notes.push({ id: id++, lane: l2, hitTime: t, isEach: true, judged: false });
        curLane = (curLane + 1) % 8;
        beat += 1.0;
      } else {
        // Fun readable clockwise spin / alternating steps
        const t = beat * this.beatPeriod;
        this.notes.push({ id: id++, lane: curLane % 8, hitTime: t, isEach: false, judged: false });
        curLane = (curLane + (pattern % 2 === 0 ? 1 : 2)) % 8;
        beat += pattern === 6 ? 0.5 : 1.0;
      }
    }

    this.totalWeight = this.notes.length;
    this.earnedWeight = 0;
    const lastHit = this.notes.length > 0 ? this.notes[this.notes.length - 1].hitTime : 12;
    this.songDuration = lastHit + 1.4;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 460 - 230;
    const y = ((e.clientY - rect.top) / rect.height) * 460 - 230;
    const ang = Math.atan2(y, x);

    // Find closest of the 8 button sectors!
    let bestLane = 0;
    let bestDiff = 99;
    for (let i = 0; i < 8; i++) {
      let d = Math.abs(ang - LANE_ANGLES[i]);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < bestDiff) {
        bestDiff = d;
        bestLane = i;
      }
    }
    this.triggerLane(bestLane);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active || e.repeat) return;
    const idx = LANE_KEY_CODES.indexOf(e.code);
    if (idx !== -1) {
      e.preventDefault();
      this.triggerLane(idx);
      return;
    }
    // Space / F / J / K hits the nearest active note in the timing window for effortless play!
    if (e.code === 'Space' || e.code === 'KeyF' || e.code === 'KeyJ' || e.code === 'KeyK') {
      e.preventDefault();
      this.triggerNearestNote();
    }
  };

  private triggerNearestNote(): void {
    const winScale = this.hasGloves ? 1.35 : 1.0;
    let best: MaiNote | null = null;
    let bestDelta = 0.24 * winScale;
    for (const n of this.notes) {
      if (n.judged) continue;
      const d = Math.abs(this.songTime - n.hitTime);
      if (d < bestDelta) {
        bestDelta = d;
        best = n;
      }
    }
    if (best) {
      this.judgeNote(best, bestDelta);
      // If gold EACH simultaneous note, also hit its partner cleanly when using single-key tap!
      if (best.isEach) {
        for (const n of this.notes) {
          if (!n.judged && n.isEach && Math.abs(n.hitTime - best.hitTime) < 0.02) {
            this.judgeNote(n, bestDelta);
          }
        }
      }
    }
  }

  private triggerLane(lane: number): void {
    this.btnFlash[lane] = 1.0;
    const winScale = this.hasGloves ? 1.35 : 1.0;
    const maxWin = 0.24 * winScale;

    let best: MaiNote | null = null;
    let bestDelta = maxWin;
    for (const n of this.notes) {
      if (n.judged || n.lane !== lane) continue;
      const d = Math.abs(this.songTime - n.hitTime);
      if (d < bestDelta) {
        bestDelta = d;
        best = n;
      }
    }
    if (best) {
      this.judgeNote(best, bestDelta);
    } else {
      // Soft feedback tap even without a note on that lane
      this.audio.playMaimaiHit('good');
    }
  }

  private judgeNote(note: MaiNote, absDelta: number): void {
    note.judged = true;
    this.btnFlash[note.lane] = 1.0;
    const w = this.hasGloves ? 1.35 : 1.0;

    let label = 'PERFECT';
    let color = '#fbbf24';
    if (absDelta <= 0.065 * w) {
      this.criticals++;
      this.earnedWeight += 1.01;
      this.combo++;
      label = 'CRITICAL';
      color = '#fde047';
      this.audio.playMaimaiHit('crit');
    } else if (absDelta <= 0.115 * w) {
      this.perfects++;
      this.earnedWeight += 1.0;
      this.combo++;
      label = 'PERFECT';
      color = '#fb923c';
      this.audio.playMaimaiHit('perfect');
    } else if (absDelta <= 0.175 * w) {
      this.greats++;
      this.earnedWeight += 0.8;
      this.combo++;
      label = 'GREAT';
      color = '#f472b6';
      this.audio.playMaimaiHit('great');
    } else {
      this.goods++;
      this.earnedWeight += 0.5;
      this.combo++;
      label = 'GOOD';
      color = '#4ade80';
      this.audio.playMaimaiHit('good');
    }

    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.popups.push({ lane: note.lane, label, color, age: 0 });
  }

  private computeAchievement(): number {
    if (this.totalWeight <= 0) return 100;
    return Math.min(101.0, (this.earnedWeight / this.totalWeight) * 100);
  }

  private computeRank(pct: number): string {
    if (pct >= 100.5) return 'SSS+';
    if (pct >= 100.0) return 'SSS';
    if (pct >= 99.5) return 'SS+';
    if (pct >= 99.0) return 'SS';
    if (pct >= 98.0) return 'S+';
    if (pct >= 97.0) return 'S';
    if (pct >= 94.0) return 'AAA';
    if (pct >= 90.0) return 'AA';
    if (pct >= 80.0) return 'A';
    return 'B';
  }

  private loop = (now: number): void => {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.songTime += dt;

    // Beat metronome & arcade synth track
    if (this.songTime >= 0) {
      const beatIdx = Math.floor(this.songTime / this.beatPeriod);
      if (beatIdx !== this.lastBeatIndex && beatIdx >= 0 && this.songTime < this.songDuration - 0.6) {
        this.lastBeatIndex = beatIdx;
        this.audio.playMaimaiBeat(beatIdx);
      }
    }

    // Auto-miss notes past judge window
    const missCutoff = this.hasGloves ? 0.28 : 0.22;
    for (const n of this.notes) {
      if (!n.judged && this.songTime - n.hitTime > missCutoff) {
        n.judged = true;
        this.misses++;
        this.combo = 0;
        this.popups.push({ lane: n.lane, label: 'MISS', color: '#94a3b8', age: 0 });
        this.audio.playMaimaiHit('miss');
      }
    }

    for (let i = 0; i < 8; i++) {
      if (this.btnFlash[i] > 0) this.btnFlash[i] = Math.max(0, this.btnFlash[i] - dt * 5.2);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      if (this.popups[i].age > 0.55) this.popups.splice(i, 1);
    }

    const pct = this.computeAchievement();
    const prog = Math.max(0, Math.min(1, this.songTime / this.songDuration));
    this.onHudTick?.(pct, this.combo, prog);

    this.draw(pct);

    if (this.songTime >= this.songDuration) {
      this.active = false;
      this.audio.playMaimaiClear();
      this.onFinish?.({
        achievementPct: pct,
        rank: this.computeRank(pct),
        criticals: this.criticals,
        perfects: this.perfects,
        greats: this.greats,
        goods: this.goods,
        misses: this.misses,
        maxCombo: this.maxCombo,
      });
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(pct: number): void {
    const ctx = this.ctx;
    const cx = 230;
    const cy = 230;
    const outerR = 212;
    const judgeR = 166;
    const approachSec = 0.85;

    ctx.clearRect(0, 0, 460, 460);

    // Outer white rounded cabinet housing bezel
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = '#e8eef5';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    // Inner circular dark-blue arcade display screen
    ctx.beginPath();
    ctx.arc(cx, cy, judgeR + 18, 0, Math.PI * 2);
    const bgGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, judgeR + 18);
    bgGrad.addColorStop(0, '#132542');
    bgGrad.addColorStop(1, '#0b1426');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Subtle 8 radial guide lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = LANE_ANGLES[i];
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
      ctx.lineTo(cx + Math.cos(a) * judgeR, cy + Math.sin(a) * judgeR);
      ctx.stroke();
    }

    // Main Judge Ring
    ctx.beginPath();
    ctx.arc(cx, cy, judgeR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 8 Judge Sensors & Physical Outer Ring Buttons
    for (let i = 0; i < 8; i++) {
      const a = LANE_ANGLES[i];
      const flash = this.btnFlash[i];
      const bx = cx + Math.cos(a) * (judgeR + 30);
      const by = cy + Math.sin(a) * (judgeR + 30);

      // Physical button cap
      ctx.beginPath();
      ctx.arc(bx, by, 18, 0, Math.PI * 2);
      ctx.fillStyle = flash > 0.05 ? `rgba(56, 189, 248, ${0.45 + flash * 0.55})` : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = flash > 0.05 ? '#fde047' : '#64748b';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LANE_KEY_LABELS[i], bx, by);

      // Small sensor dot on judge ring
      const jx = cx + Math.cos(a) * judgeR;
      const jy = cy + Math.sin(a) * judgeR;
      ctx.beginPath();
      ctx.arc(jx, jy, 6 + flash * 5, 0, Math.PI * 2);
      ctx.fillStyle = flash > 0.05 ? '#fde047' : '#e2e8f0';
      ctx.fill();
    }

    // Center live combo & achievement display
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (this.combo > 1) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 34px ui-monospace, monospace';
      ctx.fillText(String(this.combo), cx, cy - 10);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText('COMBO', cx, cy + 14);
    } else {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(this.songTime < 0 ? 'READY' : 'maimai DX', cx, cy - 6);
    }
    ctx.fillStyle = '#fde047';
    ctx.font = '700 15px ui-monospace, monospace';
    ctx.fillText(`${pct.toFixed(2)}%`, cx, cy + 36);

    // Draw approaching circular Tap / Gold EACH notes!
    for (const n of this.notes) {
      if (n.judged) continue;
      const dtRem = n.hitTime - this.songTime;
      if (dtRem > approachSec || dtRem < -0.25) continue;

      const prog = 1 - dtRem / approachSec; // 0 at center -> 1 at judge ring
      const r = 24 + prog * (judgeR - 24);
      const a = LANE_ANGLES[n.lane];
      const nx = cx + Math.cos(a) * r;
      const ny = cy + Math.sin(a) * r;
      const noteRadius = 10 + prog * 9;

      // Classic maimai hollow ring note!
      ctx.beginPath();
      ctx.arc(nx, ny, noteRadius, 0, Math.PI * 2);
      ctx.lineWidth = 5.5;
      ctx.strokeStyle = n.isEach ? '#facc15' : '#f472b6';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(nx, ny, noteRadius - 5, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = n.isEach ? '#fef08a' : '#fbcfe8';
      ctx.fill();
    }

    // Draw Judgment Popups on lanes
    for (const p of this.popups) {
      const a = LANE_ANGLES[p.lane];
      const r = judgeR - 30 - p.age * 24;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      ctx.globalAlpha = Math.max(0, 1 - p.age / 0.55);
      ctx.fillStyle = p.color;
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillText(p.label, px, py);
      ctx.globalAlpha = 1;
    }
  }
}
