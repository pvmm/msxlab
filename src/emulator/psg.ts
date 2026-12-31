// Authentic AY-3-8910 Programmable Sound Generator (PSG) powered by Web Audio API
// Supports BEEP, SOUND reg,val, and multi-channel MSX BASIC PLAY MML sequences.

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export class MsxPsg {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscs: Array<OscillatorNode | null> = [null, null, null];
  private gains: Array<GainNode | null> = [null, null, null];
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private regs = new Uint8Array(16);

  public enabled = true;
  public volume = 0.5;
  public channelLevels = [0, 0, 0];
  private activePlayTimers: number[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume * 0.25 : 0;
      this.masterGain.connect(this.ctx.destination);

      for (let i = 0; i < 3; i++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 440;
        g.gain.value = 0;
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start();
        this.oscs[i] = osc;
        this.gains[i] = g;
      }

      // White noise buffer for AY-3-8910 noise channel
      const bufferSize = this.ctx.sampleRate * 1.0;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const ng = this.ctx.createGain();
      ng.gain.value = 0;
      noise.connect(ng);
      ng.connect(this.masterGain);
      noise.start();
      this.noiseSource = noise;
      this.noiseGain = ng;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    if (this.enabled) {
      this.ensureContext();
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume * 0.25 : 0, this.ctx.currentTime, 0.01);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume * 0.25 : 0, this.ctx.currentTime, 0.01);
    }
  }

  public stopAll(): void {
    for (const id of this.activePlayTimers) {
      window.clearTimeout(id);
    }
    this.activePlayTimers = [];
    this.channelLevels = [0, 0, 0];
    this.regs.fill(0);
    this.regs[7] = 0x3f;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        if (this.gains[i]) {
          this.gains[i]!.gain.setValueAtTime(0, now);
        }
      }
      if (this.noiseGain) {
        this.noiseGain.gain.setValueAtTime(0, now);
      }
    }
  }

  public beep(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    g.gain.setValueAtTime(0.35, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    this.channelLevels[0] = 0.8;
    const t = window.setTimeout(() => {
      this.channelLevels[0] = 0;
    }, 150);
    this.activePlayTimers.push(t);
  }

  // Direct AY-3-8910 register write (SOUND reg, val)
  public writeReg(reg: number, val: number): void {
    const r = Math.floor(reg) & 0x0f;
    const v = Math.floor(val) & 0xff;
    this.regs[r] = v;

    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    this.syncChannelOutputs(ctx);
  }

  public readReg(reg: number): number {
    return this.regs[Math.floor(reg) & 0x0f];
  }

  private syncChannelOutputs(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const mixer = this.regs[7]; // 0 = enabled, 1 = disabled
    let noiseActive = false;
    let maxNoiseVol = 0;

    for (let ch = 0; ch < 3; ch++) {
      const fine = this.regs[ch * 2];
      const coarse = this.regs[ch * 2 + 1] & 0x0f;
      const period = (coarse << 8) | fine;
      const freq = period > 0 ? Math.min(12000, Math.max(25, 111860.8 / period)) : 0;

      const volReg = this.regs[8 + ch] & 0x1f;
      const useEnv = (volReg & 0x10) !== 0;
      const amp = useEnv ? 0.65 : (volReg & 0x0f) / 15;

      const toneEnabled = (mixer & (1 << ch)) === 0;
      const noiseEnabled = (mixer & (8 << ch)) === 0;

      if (this.oscs[ch] && this.gains[ch]) {
        if (toneEnabled && freq > 0 && amp > 0) {
          this.oscs[ch]!.frequency.setValueAtTime(freq, now);
          this.gains[ch]!.gain.setValueAtTime(amp * 0.4, now);
          this.channelLevels[ch] = amp;
        } else {
          this.gains[ch]!.gain.setValueAtTime(0, now);
          this.channelLevels[ch] = noiseEnabled ? amp * 0.5 : 0;
        }
      }

      if (noiseEnabled && amp > 0) {
        noiseActive = true;
        maxNoiseVol = Math.max(maxNoiseVol, amp);
      }
    }

    if (this.noiseGain && this.noiseSource) {
      if (noiseActive) {
        const np = Math.max(1, this.regs[6] & 0x1f);
        this.noiseSource.playbackRate.setValueAtTime(Math.max(0.08, 1.8 / np), now);
        this.noiseGain.gain.setValueAtTime(maxNoiseVol * 0.25, now);
      } else {
        this.noiseGain.gain.setValueAtTime(0, now);
      }
    }
  }

  // Schedule a multi-channel MSX BASIC PLAY MML sequence; returns duration in ms
  public playMml(channels: string[]): number {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) {
      return 0;
    }

    let maxDuration = 0;
    channels.slice(0, 3).forEach((mml, chIndex) => {
      const dur = this.scheduleChannelMml(ctx, mml, chIndex);
      if (dur > maxDuration) maxDuration = dur;
    });
    return maxDuration * 1000;
  }

  private scheduleChannelMml(ctx: AudioContext, rawMml: string, chIndex: number): number {
    const s = rawMml.toUpperCase();
    let i = 0;
    let octave = 4;
    let defaultLen = 4;
    let tempo = 120;
    let volume = 10; // 0..15
    let t = ctx.currentTime + 0.02;
    const startT = t;

    const readNum = (): number | null => {
      while (i < s.length && s[i] === ' ') i++;
      let buf = '';
      while (i < s.length && s[i] >= '0' && s[i] <= '9') {
        buf += s[i++];
      }
      return buf.length > 0 ? parseInt(buf, 10) : null;
    };

    while (i < s.length) {
      const ch = s[i++];
      if (ch === ' ' || ch === ';') continue;

      if (ch === 'O') {
        const n = readNum();
        if (n !== null) octave = Math.max(1, Math.min(8, n));
      } else if (ch === '>') {
        octave = Math.min(8, octave + 1);
      } else if (ch === '<') {
        octave = Math.max(1, octave - 1);
      } else if (ch === 'L') {
        const n = readNum();
        if (n !== null && n > 0) defaultLen = Math.min(64, n);
      } else if (ch === 'T') {
        const n = readNum();
        if (n !== null) tempo = Math.max(32, Math.min(255, n));
      } else if (ch === 'V') {
        const n = readNum();
        if (n !== null) volume = Math.max(0, Math.min(15, n));
      } else if (ch === 'R' || ch === 'P') {
        const n = readNum() || defaultLen;
        let dur = (60 / tempo) * (4 / n);
        if (s[i] === '.') {
          i++;
          dur *= 1.5;
        }
        t += dur;
      } else if (NOTE_SEMITONES[ch] !== undefined || ch === 'N') {
        let midi = 60;
        let dur = (60 / tempo) * (4 / defaultLen);
        if (ch === 'N') {
          const n = readNum() ?? 0;
          if (n === 0) {
            t += dur;
            continue;
          }
          midi = 12 + n;
        } else {
          let semi = NOTE_SEMITONES[ch];
          if (s[i] === '+' || s[i] === '#') {
            semi += 1;
            i++;
          } else if (s[i] === '-') {
            semi -= 1;
            i++;
          }
          const lenNum = readNum();
          if (lenNum !== null && lenNum > 0) {
            dur = (60 / tempo) * (4 / lenNum);
          }
          while (s[i] === '.') {
            i++;
            dur *= 1.5;
          }
          midi = (octave + 1) * 12 + semi;
        }

        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const amp = (volume / 15) * 0.35;
        const noteEnd = t + dur * 0.92;

        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = chIndex === 2 ? 'triangle' : 'square';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.008);
        g.gain.setValueAtTime(amp, Math.max(t + 0.01, noteEnd - 0.015));
        g.gain.linearRampToValueAtTime(0.0001, noteEnd);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(noteEnd + 0.01);

        const delayMs = Math.max(0, (t - ctx.currentTime) * 1000);
        const levelVal = volume / 15;
        const endDelayMs = Math.max(delayMs + 20, (noteEnd - ctx.currentTime) * 1000);
        this.activePlayTimers.push(
          window.setTimeout(() => {
            this.channelLevels[chIndex] = levelVal;
          }, delayMs)
        );
        this.activePlayTimers.push(
          window.setTimeout(() => {
            this.channelLevels[chIndex] = 0;
          }, endDelayMs)
        );

        t += dur;
      }
    }

    return Math.max(0, t - startT);
  }
}
