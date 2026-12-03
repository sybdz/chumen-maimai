/**
 * Procedural Web Audio Synthesizer
 * Synthesizes all tactile Foley & UI sounds without external audio dependencies:
 *  - Cozy house-slipper footsteps (wood indoors / asphalt outdoors)
 *  - Subtle wet pop when maggots emerge after 0.1s telegraph
 *  - Crunchy, wet, multi-layered squish-splat sound when stomping maggots
 *  - Crisp +1 coin chime layered right after stomp
 *  - Dual-tone city traffic car & bus horns + crash impact
 *  - Convenience store barcode "beep!" & snack eating / gas mask equip
 *  - Crisp maimai DX arcade rhythm beat & button hit claps
 */

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastPopTime = 0;
  private lastSplatTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.4);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.45, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private ensureReady(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') {
      return null;
    }
    return { ctx: this.ctx, out: this.masterGain };
  }

  /** Soft house-slipper slap step */
  public playSlipperStep(isSprint: boolean, indoors: boolean): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = indoors ? 98 : 118;
    osc.frequency.setValueAtTime(base * (0.92 + Math.random() * 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.055);
    g.gain.setValueAtTime(isSprint ? 0.22 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.07);

    // Subtle slipper sole slap
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = indoors ? 900 : 1450;
      bp.Q.value = 1.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(isSprint ? 0.11 : 0.065, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      src.start(now, Math.random() * 0.5, 0.05);
    }
  }

  /** Soft wet pop when a maggot emerges after its 0.1s telegraph */
  public playMaggotPop(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastPopTime < 0.08) return;
    this.lastPopTime = now;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const jit = 0.85 + Math.random() * 0.32;
    osc.frequency.setValueAtTime(140 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(340 * jit, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Visceral, disgustingly wet, slimy, chunky burst when stomping a maggot dead!
   * Layered Foley synthesis:
   *  1. FM-fluttered pressurized fleshy rupture ("噗叽咕")
   *  2. Dual high-Q resonant mucus formant sweeps ("滋咕叽啦")
   *  3. Soft exoskeleton wet crunch
   *  4. Staggered viscous goo-bubble & splatter drips ("咕噜啪嗒啪嗒")
   *  5. Heavy gut-gush for Fat / gaseous bile hiss for Stink
   */
  public playMaggotSplat(isHeavyStomp: boolean, type: 'basic' | 'fat' | 'jumper' | 'stink' = 'basic'): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastSplatTime < 0.032) return;
    this.lastSplatTime = now;

    const isFat = type === 'fat';
    const isStink = type === 'stink';
    const jit = 0.84 + Math.random() * 0.32;
    const vol = (isHeavyStomp ? 1.18 : 1.0) * (isFat ? 1.2 : 1.0);

    // 1. FM-modulated wet fleshy membrane rupture ("噗叽咕" fluttering blrrp)
    const carrier = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const carGain = ctx.createGain();
    const carLp = ctx.createBiquadFilter();

    carrier.type = 'sawtooth';
    const startF = (isFat ? 175 : 275) * jit;
    carrier.frequency.setValueAtTime(startF, now);
    carrier.frequency.exponentialRampToValueAtTime(startF * 1.45, now + 0.022);
    carrier.frequency.exponentialRampToValueAtTime(isFat ? 44 : 62, now + (isFat ? 0.24 : 0.16));

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime((isFat ? 38 : 54) * jit, now);
    lfo.frequency.linearRampToValueAtTime(22, now + 0.2);
    lfoGain.gain.setValueAtTime(isFat ? 85 : 115, now);

    carLp.type = 'lowpass';
    carLp.frequency.setValueAtTime(1100, now);
    carLp.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    carLp.Q.value = 3.5;

    carGain.gain.setValueAtTime(0.001, now);
    carGain.gain.linearRampToValueAtTime(0.32 * vol, now + 0.012);
    carGain.gain.exponentialRampToValueAtTime(0.001, now + (isFat ? 0.27 : 0.18));

    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);
    carrier.connect(carLp);
    carLp.connect(carGain);
    carGain.connect(out);
    lfo.start(now);
    carrier.start(now);
    lfo.stop(now + 0.30);
    carrier.stop(now + 0.30);

    // 2. Dual resonant mucus/slime formant sweeps ("滋咕叽啦")
    if (this.noiseBuffer) {
      const makeFormantSweep = (
        delay: number,
        dur: number,
        f0: number,
        fMid: number,
        f1: number,
        q: number,
        gainPeak: number
      ) => {
        const t = now + delay;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = q;
        bp.frequency.setValueAtTime(f0 * jit, t);
        bp.frequency.exponentialRampToValueAtTime(fMid * jit, t + dur * 0.38);
        bp.frequency.exponentialRampToValueAtTime(f1 * jit, t + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(gainPeak * vol, t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);

        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(t, Math.random() * 0.6, dur + 0.03);
      };

      // Primary wet suction squelch
      makeFormantSweep(0.0, isFat ? 0.26 : 0.19, 360, 1750, 340, 8.5, 0.50);
      // Secondary counter-sweeping slimy ooze
      makeFormantSweep(0.018, isFat ? 0.32 : 0.22, 2200, 520, 1480, 10.5, 0.38);
      // Extra chunky gush wave for Fat maggot
      if (isFat) {
        makeFormantSweep(0.075, 0.28, 280, 1250, 260, 7.5, 0.44);
      }

      // 3. Soft fleshy/chitin crunch crackles (2 rapid snaps)
      for (let c = 0; c < 2; c++) {
        const tc = now + c * 0.024;
        const cSrc = ctx.createBufferSource();
        cSrc.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = (2600 + c * 900) * jit;
        hp.Q.value = 2.6;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.24 * vol, tc);
        cg.gain.exponentialRampToValueAtTime(0.001, tc + 0.035);
        cSrc.connect(hp);
        hp.connect(cg);
        cg.connect(out);
        cSrc.start(tc, Math.random() * 0.5, 0.045);
      }

      // 5. Nasty sputtering acid-bile hiss for Stink maggot
      if (isStink) {
        const sSrc = ctx.createBufferSource();
        sSrc.buffer = this.noiseBuffer;
        const sbp = ctx.createBiquadFilter();
        sbp.type = 'bandpass';
        sbp.frequency.setValueAtTime(1450, now + 0.03);
        sbp.frequency.exponentialRampToValueAtTime(620, now + 0.38);
        sbp.Q.value = 5.5;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.001, now + 0.02);
        sg.gain.linearRampToValueAtTime(0.26, now + 0.06);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
        sSrc.connect(sbp);
        sbp.connect(sg);
        sg.connect(out);
        sSrc.start(now + 0.02, Math.random() * 0.4, 0.42);
      }
    }

    // 4. Staggered viscous liquid-gut bubble pops & gooey drips ("咕噜啪嗒啪嗒")
    const bubbleCount = isFat ? 7 : 5;
    for (let b = 0; b < bubbleCount; b++) {
      const tb = now + 0.035 + b * (isFat ? 0.042 : 0.034) + Math.random() * 0.018;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const bf = (165 + Math.random() * 240) * (isFat ? 0.8 : 1.0);
      osc.frequency.setValueAtTime(bf, tb);
      osc.frequency.exponentialRampToValueAtTime(bf * (2.2 + Math.random() * 0.9), tb + 0.036);
      osc.frequency.exponentialRampToValueAtTime(bf * 0.75, tb + 0.058);

      const bAmp = (0.16 - b * 0.016) * vol;
      g.gain.setValueAtTime(0.001, tb);
      g.gain.linearRampToValueAtTime(Math.max(0.03, bAmp), tb + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, tb + 0.062);

      osc.connect(g);
      g.connect(out);
      osc.start(tb);
      osc.stop(tb + 0.068);
    }
  }

  /** Sharp springy chirp when a Jumper maggot lunges toward the player */
  public playJumperChirp(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.085);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.10);
  }

  /** Clean bright +1 coin chime layered slightly after the splat */
  public playCoinGain(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const t0 = ctx.currentTime + 0.045;

    const freqs = [1318.5, 1975.5];
    freqs.forEach((f, idx) => {
      const t = t0 + idx * 0.048;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  /** Jump whoosh */
  public playJump(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.10);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Dual-tone city traffic horn */
  public playCarHorn(isHeavy: boolean): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const tones = isHeavy ? [205, 258] : [392, 494];
    for (const f of tones) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      lp.type = 'lowpass';
      lp.frequency.value = isHeavy ? 720 : 1250;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.02);
      g.gain.setValueAtTime(0.14, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  /** Vehicle impact thud + brake screech */
  public playCarCrash(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.30);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 6.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      src.start(now, 0, 0.3);
    }
  }

  /** Convenience store scanner beep */
  public playBuyItem(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1760, now);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.10);
  }

  /** Eating snack / sipping drink */
  public playEatSnack(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.09;
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1500 + i * 350;
        bp.Q.value = 2.0;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.18, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        src.start(t, Math.random() * 0.4, 0.07);
      }
    }
  }

  /** Equip gas mask snap */
  public playEquipMask(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.10);
  }

  /** Maimai arcade rhythm beat kick + synth melody */
  public playMaimaiBeat(stepIndex: number): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;

    // 4-on-the-floor arcade kick
    const kick = ctx.createOscillator();
    const kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(145, now);
    kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    kg.gain.setValueAtTime(0.28, now);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    kick.connect(kg);
    kg.connect(out);
    kick.start(now);
    kick.stop(now + 0.14);

    // Bright upbeat J-arcade pentatonic synth lead
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 783.99, 659.25];
    const f = scale[stepIndex % scale.length];
    const lead = ctx.createOscillator();
    const lg = ctx.createGain();
    lead.type = 'triangle';
    lead.frequency.setValueAtTime(f, now);
    lg.gain.setValueAtTime(0.11, now);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    lead.connect(lg);
    lg.connect(out);
    lead.start(now);
    lead.stop(now + 0.18);
  }

  /** Iconic maimai tactile button tap clap! */
  public playMaimaiHit(grade: 'crit' | 'perfect' | 'great' | 'good' | 'miss'): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;

    if (grade === 'miss') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.11);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    // Crisp tambourine / button answer clap
    const pitch = grade === 'crit' ? 1480 : grade === 'perfect' ? 1240 : 960;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.15, now + 0.04);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.09);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(out);
      src.start(now, Math.random() * 0.4, 0.05);
    }
  }

  /** Clean celebratory chord on completing maimai song */
  public playMaimaiClear(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Heavy concrete wall swinging open on hinges + plaster crumble! */
  public playWallOpen(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.48);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(650, now);
      bp.frequency.linearRampToValueAtTime(280, now + 0.45);
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      src.start(now, 0, 0.5);
    }
  }

  /** Locked welded front door rattle */
  public playDoorLocked(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(140 - i * 25, t);
      osc.frequency.exponentialRampToValueAtTime(65, t + 0.06);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  /** Q-key suction pulse whoosh */
  private lastSuctionTime = 0;
  public playSuctionPulse(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastSuctionTime < 0.14) return;
    this.lastSuctionTime = now;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.11);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Stove summon metallic drop clang! */
  public playStoveDrop(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    for (const f of [320, 585, 890]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.28);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  /** Cooking oil sizzle burst (滋啦啦!) */
  private lastSizzleTime = 0;
  public playSizzle(): void {
    const r = this.ensureReady();
    if (!r || !this.noiseBuffer) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastSizzleTime < 0.18) return;
    this.lastSizzleTime = now;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 0.6, 0.24);
  }

  /** Ding! Cooked maggot meat ready! */
  public playCookDone(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    for (const [f, d] of [
      [880, 0],
      [1318.5, 0.08],
      [1760, 0.16],
    ] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + d);
      g.gain.setValueAtTime(0.18, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.28);
      osc.connect(g);
      g.connect(out);
      osc.start(now + d);
      osc.stop(now + d + 0.3);
    }
  }

  /** Roaring flamethrower jet tick */
  private lastFlameTime = 0;
  public playFlameJet(): void {
    const r = this.ensureReady();
    if (!r || !this.noiseBuffer) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastFlameTime < 0.085) return;
    this.lastFlameTime = now;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + Math.random() * 240, now);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 0.6, 0.16);
  }

  /** Iconic multi-step metallic Transformer shift ("库咔库咔咔!") */
  private lastTransformTime = 0;
  public playTransform(toBot: boolean): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastTransformTime < 0.16) return;
    this.lastTransformTime = now;

    const steps = toBot ? [260, 440, 310, 590, 740] : [680, 490, 360, 220];
    steps.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * (toBot ? 1.28 : 0.72), t + 0.055);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * 2;
      bp.Q.value = 3.5;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(bp);
      bp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.07);
    });
  }

  /** Heavy Transformer metallic punch clang! */
  private lastPunchTime = 0;
  public playMechPunch(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastPunchTime < 0.1) return;
    this.lastPunchTime = now;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Huge Michael Bay Explosion when a Transformer touches fire! */
  private lastBoomTime = 0;
  public playExplosion(scale = 1.0): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastBoomTime < 0.07) return;
    this.lastBoomTime = now;

    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    sg.gain.setValueAtTime(Math.min(0.55, 0.42 * scale), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.65);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + 0.58);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(Math.min(0.45, 0.34 * scale), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(out);
      src.start(now, 0, 0.62);
    }
  }

  /** Building shattering & magnetic reassembly rumble */
  public playBuildingCollapse(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.85);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.95);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp2 = ctx.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.setValueAtTime(950, now);
      lp2.frequency.exponentialRampToValueAtTime(140, now + 0.85);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      src.connect(lp2);
      lp2.connect(ng);
      ng.connect(out);
      src.start(now, 0, 0.92);
    }
  }

  /** Sacred divine chord when Hunger hits 0 -> Super Invincible Giant Maggot! */
  public playSacredAscension(): void {
    const r = this.ensureReady();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }
}
