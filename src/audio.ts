export type SfxKind =
  | 'click'
  | 'step'
  | 'hit'
  | 'magic'
  | 'heal'
  | 'shield'
  | 'slam'
  | 'turn'
  | 'victory'
  | 'defeat';

export type MusicTrack = 'town' | 'dungeon' | 'boss' | 'none';

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, B3: 246.94,
  C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
};

interface TrackDef {
  stepMs: number;
  arp: (string | null)[];
  lead: (string | null)[];
  bass: (string | null)[];
  perc?: boolean[];
  leadWave: OscillatorType;
  arpWave: OscillatorType;
}

const TRACKS: Record<Exclude<MusicTrack, 'none'>, TrackDef> = {
  town: {
    stepMs: 310,
    arp: ['C4', 'E4', 'G4', 'A4', 'C4', 'E4', 'G4', 'E4', 'F4', 'A4', 'C5', 'A4', 'G4', 'B3', 'D4', 'G4'],
    lead: ['E5', null, 'D5', null, 'C5', null, 'A4', null, 'C5', null, 'D5', 'E5', 'D5', null, 'B4', null],
    bass: ['C3', null, null, null, 'A3', null, null, null, 'F3', null, null, null, 'G3', null, null, null],
    leadWave: 'sine',
    arpWave: 'triangle',
  },
  dungeon: {
    stepMs: 258,
    arp: ['D4', 'F4', 'A4', 'C5', 'D4', 'F4', 'A4', 'G4', 'C4', 'E4', 'G4', 'C5', 'Bb3', 'D4', 'F4', 'A4'],
    lead: ['A4', null, 'G4', 'F4', 'E4', null, 'D4', null, 'F4', null, 'G4', 'A4', 'G4', null, 'F4', null],
    bass: ['D3', null, 'D3', null, 'C3', null, 'C3', null, 'Bb3', null, 'Bb3', null, 'A3', null, 'G3', null],
    leadWave: 'triangle',
    arpWave: 'sine',
  },
  boss: {
    stepMs: 226,
    arp: ['D3', 'A3', 'D4', 'F4', 'D3', 'A3', 'Eb4', 'D4', 'C3', 'G3', 'C4', 'Eb4', 'Bb3', 'F3', 'A3', 'C4'],
    lead: ['D4', 'F4', 'A4', null, 'Bb4', null, 'A4', 'G4', 'F4', null, 'Eb4', 'D4', 'C4', null, 'D4', null],
    bass: ['D3', 'D3', null, 'D3', 'D3', null, 'D3', 'Eb3', 'C3', 'C3', null, 'C3', 'Bb3', null, 'A3', null],
    perc: [true, false, true, false, true, false, true, true, true, false, true, false, true, false, true, true],
    leadWave: 'sawtooth',
    arpWave: 'triangle',
  },
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public muted = false;
  public musicMuted = false;
  public sfxVolume = 0.7;
  public musicVolume = 0.45;

  private activeTrack: MusicTrack = 'none';
  private stepTimer: number | null = null;
  private stepIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const win: Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext } = window;
      const AC = win.AudioContext ?? win.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.syncGains();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public syncGains(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : this.musicVolume * 0.32, now, 0.06);
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.syncGains();
    if (this.activeTrack !== 'none' && this.stepTimer === null) {
      this.startSequencer();
    }
  }

  public setTrack(track: MusicTrack): void {
    if (this.activeTrack === track) return;
    this.activeTrack = track;
    this.stepIndex = 0;
    this.stopSequencer();
    if (track === 'none') return;
    if (this.ctx && this.ctx.state === 'running') {
      this.startSequencer();
    }
  }

  private stopSequencer(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private startSequencer(): void {
    this.stopSequencer();
    if (this.activeTrack === 'none') return;
    const def = TRACKS[this.activeTrack];
    this.playMusicStep(def);
    this.stepTimer = window.setInterval(() => {
      if (this.activeTrack === 'none') return;
      this.playMusicStep(TRACKS[this.activeTrack]);
    }, def.stepMs);
  }

  private playMusicStep(def: TrackDef): void {
    if (!this.ctx || !this.musicGain || this.musicMuted || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const dest = this.musicGain;
    const now = ctx.currentTime;
    const i = this.stepIndex % def.arp.length;
    this.stepIndex += 1;

    const playNote = (
      note: string | null,
      wave: OscillatorType,
      dur: number,
      vol: number,
      cutoff = 2400,
    ) => {
      if (!note) return;
      const freq = NOTE_FREQ[note];
      if (!freq) return;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    };

    const durSec = def.stepMs / 1000;
    playNote(def.arp[i], def.arpWave, durSec * 1.15, 0.14, 1800);
    playNote(def.lead[i], def.leadWave, durSec * 1.7, 0.11, def.leadWave === 'sawtooth' ? 1100 : 2600);
    playNote(def.bass[i], 'triangle', durSec * 2.2, 0.18, 600);

    if (def.perc?.[i] && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(900, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(hp);
      hp.connect(gain);
      gain.connect(dest);
      src.start(now);
      src.stop(now + 0.08);
    }
  }

  public play(kind: SfxKind): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const dest = this.sfxGain;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const tone = (
      freq: number,
      endFreq: number,
      dur: number,
      type: OscillatorType = 'triangle',
      gainVal = 0.12,
      delay = 0,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * jitter, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * jitter), now + delay + dur);
      gain.gain.setValueAtTime(gainVal, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    const noiseBurst = (dur: number, freq: number, vol = 0.14, delay = 0) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq, now + delay);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(now + delay);
      src.stop(now + delay + dur + 0.02);
    };

    switch (kind) {
      case 'click':
        tone(540, 720, 0.055, 'sine', 0.09);
        break;
      case 'step':
        noiseBurst(0.05, 520, 0.06);
        tone(170, 105, 0.06, 'triangle', 0.06);
        break;
      case 'hit':
        noiseBurst(0.09, 1400, 0.16);
        tone(220, 72, 0.14, 'sawtooth', 0.14);
        tone(110, 52, 0.1, 'square', 0.07, 0.015);
        break;
      case 'magic':
        tone(520, 880, 0.18, 'sine', 0.11);
        tone(780, 420, 0.16, 'triangle', 0.09, 0.04);
        tone(1040, 620, 0.14, 'sine', 0.06, 0.08);
        break;
      case 'heal':
        tone(440, 554, 0.18, 'sine', 0.11, 0);
        tone(554, 659, 0.18, 'sine', 0.1, 0.07);
        tone(659, 880, 0.24, 'sine', 0.09, 0.14);
        break;
      case 'shield':
        tone(300, 450, 0.16, 'triangle', 0.12, 0);
        tone(450, 600, 0.2, 'sine', 0.08, 0.05);
        break;
      case 'slam':
        noiseBurst(0.16, 700, 0.22);
        tone(145, 42, 0.24, 'sawtooth', 0.18);
        tone(82, 34, 0.2, 'triangle', 0.14, 0.02);
        break;
      case 'turn':
        tone(494, 587, 0.1, 'triangle', 0.08, 0);
        tone(659, 659, 0.14, 'triangle', 0.09, 0.07);
        break;
      case 'victory':
        tone(523, 523, 0.16, 'triangle', 0.12, 0);
        tone(659, 659, 0.16, 'triangle', 0.12, 0.11);
        tone(784, 784, 0.2, 'triangle', 0.12, 0.22);
        tone(1046, 1046, 0.34, 'sine', 0.14, 0.34);
        break;
      case 'defeat':
        tone(330, 294, 0.2, 'sawtooth', 0.09, 0);
        tone(262, 220, 0.24, 'sawtooth', 0.09, 0.17);
        tone(196, 146, 0.36, 'sawtooth', 0.09, 0.34);
        break;
    }
  }
}
