class RoletaAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicMuted = false;
  private masterVolume = 1.0;
  private masterGain: GainNode | null = null;
  private proximityMaster: GainNode | null = null;
  private ambientMaster: GainNode | null = null;
  private shimmerBus: GainNode | null = null;
  private activeProximityVoices = 0;
  private readonly maxProximityVoices = 7;

  private ambientRunning = false;
  private ambientStoppables: Array<{ stop: () => void }> = [];
  private ambientTimerId: number | null = null;
  private ambientPadVoices: Array<{ osc: OscillatorNode; baseRatio: number }> = [];
  private ambientMotifStep = 0;
  private windBuffer: AudioBuffer | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.ctx && this.ctx.state === 'running') {
            void this.ctx.suspend();
          }
        } else {
          if (this.ctx && this.ctx.state === 'suspended' && !this.muted && !this.musicMuted) {
            void this.ctx.resume().then(() => {
              if (this.ctx?.state === 'running' && !this.ambientRunning) {
                this.startAmbient();
              }
            });
          }
        }
      });
    }
  }

  private getOutputBus(ctx: AudioContext): AudioNode {
    if (!this.masterGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(ctx.destination);
    }
    return this.masterGain;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (!this.muted && !this.musicMuted && this.ctx?.state === 'running') {
          this.startAmbient();
        }
      });
    }
    const outputBus = this.getOutputBus(this.ctx);
    if (!this.proximityMaster) {
      this.proximityMaster = this.ctx.createGain();
      this.proximityMaster.gain.value = this.muted ? 0 : 1;
      this.proximityMaster.connect(outputBus);
    }
    if (!this.ambientMaster) {
      this.ambientMaster = this.ctx.createGain();
      this.ambientMaster.gain.value = (this.muted || this.musicMuted) ? 0 : 1;
      this.ambientMaster.connect(outputBus);
    }
    if (this.ctx.state === 'running' && !this.ambientRunning && !this.musicMuted) {
      this.startAmbient();
    }
    return this.ctx;
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'running' && !this.ambientRunning) {
      this.startAmbient();
    }
  }

  public isReady(): boolean {
    return !this.muted && this.ctx !== null && this.ctx.state === 'running';
  }

  public setMasterVolume(volume: number) {
    const clamped = Math.max(0, Math.min(1, volume));
    this.masterVolume = clamped;
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : clamped, t, 0.03);
    }
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, t, 0.03);
      }
      if (this.proximityMaster) {
        this.proximityMaster.gain.setTargetAtTime(muted ? 0 : 1, t, 0.04);
      }
      if (this.ambientMaster) {
        const targetGain = (this.muted || this.musicMuted) ? 0 : 1;
        this.ambientMaster.gain.setTargetAtTime(targetGain, t, 0.08);
      }
      if (!muted && !this.musicMuted && this.ctx.state === 'running' && !this.ambientRunning) {
        this.startAmbient();
      }
    }
  }

  public setMusicMuted(muted: boolean) {
    this.musicMuted = muted;
    if (this.ctx && this.ambientMaster) {
      const t = this.ctx.currentTime;
      const targetGain = (this.muted || this.musicMuted) ? 0 : 1;
      this.ambientMaster.gain.setTargetAtTime(targetGain, t, 0.08);
    }
    if (!this.muted && !this.musicMuted && this.ctx?.state === 'running' && !this.ambientRunning) {
      this.startAmbient();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  private getPinkWindBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.windBuffer || this.windBuffer.sampleRate !== ctx.sampleRate) {
      const seconds = 4;
      const len = ctx.sampleRate * seconds;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
      // Crossfade edges smoothly for seamless looping
      const fadeSamples = Math.floor(ctx.sampleRate * 0.15);
      for (let i = 0; i < fadeSamples; i++) {
        const w = i / fadeSamples;
        const tailIdx = len - fadeSamples + i;
        data[i] = data[i] * w + data[tailIdx] * (1 - w);
      }
      this.windBuffer = buf;
    }
    return this.windBuffer;
  }

  public startAmbient() {
    const ctx = this.ctx;
    if (!ctx || this.ambientRunning || ctx.state !== 'running') return;
    if (!this.ambientMaster) {
      this.ambientMaster = ctx.createGain();
      this.ambientMaster.gain.value = (this.muted || this.musicMuted) ? 0 : 1;
      this.ambientMaster.connect(this.getOutputBus(ctx));
    } else {
      this.ambientMaster.gain.value = (this.muted || this.musicMuted) ? 0 : 1;
    }

    this.ambientRunning = true;
    const now = ctx.currentTime;

    // Fade in gently over 2.4s so magic emerges naturally
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(1.0, now + 2.4);
    bedGain.connect(this.ambientMaster);

    // 1) Stereo Shimmer Reverb/Delay Bus for dreamy celesta & fairy chimes
    const shimmerIn = ctx.createGain();
    shimmerIn.gain.value = 1.0;
    this.shimmerBus = shimmerIn;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.72;
    shimmerIn.connect(dryGain);
    dryGain.connect(bedGain);

    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.29;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.43;

    const dampL = ctx.createBiquadFilter();
    dampL.type = 'lowpass';
    dampL.frequency.value = 2600;
    const dampR = ctx.createBiquadFilter();
    dampR.type = 'lowpass';
    dampR.frequency.value = 2200;

    const fbL = ctx.createGain();
    fbL.gain.value = 0.36;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.34;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.45;

    shimmerIn.connect(delayL);
    shimmerIn.connect(delayR);
    delayL.connect(dampL);
    delayR.connect(dampR);
    dampL.connect(fbR);
    fbR.connect(delayR);
    dampR.connect(fbL);
    fbL.connect(delayL);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.value = -0.62;
      const panR = ctx.createStereoPanner();
      panR.pan.value = 0.62;
      dampL.connect(panL);
      dampR.connect(panR);
      panL.connect(wetGain);
      panR.connect(wetGain);
    } else {
      dampL.connect(wetGain);
      dampR.connect(wetGain);
    }
    wetGain.connect(bedGain);

    // 2) Soft Polar Winter Breeze through Snow-Laden Pines (pink noise + slow filter LFO)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.getPinkWindBuffer(ctx);
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 330;
    windFilter.Q.value = 0.72;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.075;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 145;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windVol = ctx.createGain();
    windVol.gain.value = 0.095;

    const windVolLfo = ctx.createOscillator();
    windVolLfo.type = 'sine';
    windVolLfo.frequency.value = 0.055;
    const windVolLfoGain = ctx.createGain();
    windVolLfoGain.gain.value = 0.032;
    windVolLfo.connect(windVolLfoGain);
    windVolLfoGain.connect(windVol.gain);

    windSrc.connect(windFilter);
    windFilter.connect(windVol);
    windVol.connect(bedGain);

    windSrc.start(now);
    windLfo.start(now);
    windVolLfo.start(now);
    this.ambientStoppables.push(windSrc, windLfo, windVolLfo);

    // 3) Subtle Warm Hearth Glow Pad supporting the music-box harmony
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;
    padFilter.Q.value = 0.5;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.015;

    const padBreathLfo = ctx.createOscillator();
    padBreathLfo.type = 'sine';
    padBreathLfo.frequency.value = 0.09;
    const padBreathGain = ctx.createGain();
    padBreathGain.gain.value = 0.005;
    padBreathLfo.connect(padBreathGain);
    padBreathGain.connect(padGain.gain);

    padFilter.connect(padGain);
    padGain.connect(bedGain);
    padBreathLfo.start(now);
    this.ambientStoppables.push(padBreathLfo);

    const initialChord = [130.81, 196.0, 261.63, 329.63]; // C3 - G3 - C4 - E4
    this.ambientPadVoices = initialChord.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1.5) * 3.0, now);

      const vGain = ctx.createGain();
      vGain.gain.value = idx === 0 ? 0.36 : 0.21;
      osc.connect(vGain);
      vGain.connect(padFilter);
      osc.start(now);
      this.ambientStoppables.push(osc);
      return { osc, baseRatio: freq };
    });

    // 4) Begin serene Christmas music-box carol cycle
    this.scheduleNextMagicalPhrase(480);
  }

  private scheduleNextMagicalPhrase(delayMs: number) {
    if (!this.ambientRunning) return;
    if (this.ambientTimerId !== null) {
      window.clearTimeout(this.ambientTimerId);
    }
    this.ambientTimerId = window.setTimeout(() => {
      this.ambientTimerId = null;
      if (!this.ambientRunning || !this.ctx) return;

      let phraseMs = 0;
      if (!this.muted && this.ctx.state === 'running') {
        phraseMs = this.playMagicalAmbientPhrase();
      }
      const gapMs = 3100 + Math.random() * 1500;
      this.scheduleNextMagicalPhrase(phraseMs + gapMs);
    }, delayMs);
  }

  private triggerMusicBoxNote(
    ctx: AudioContext,
    out: AudioNode,
    midiNote: number,
    startTime: number,
    durationSec: number,
    amp: number,
    pan: number,
    isBass = false
  ) {
    const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const noteGain = ctx.createGain();
    const harmGain = ctx.createGain();

    osc.type = isBass ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * (isBass ? 2.0 : 2.0), startTime);

    const ringDur = Math.max(isBass ? 1.15 : 0.95, durationSec * (isBass ? 1.25 : 1.35));
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(amp, startTime + (isBass ? 0.028 : 0.008));
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + ringDur);

    harmGain.gain.setValueAtTime(0.0001, startTime);
    harmGain.gain.linearRampToValueAtTime(amp * (isBass ? 0.14 : 0.32), startTime + 0.006);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, startTime + (isBass ? 0.35 : 0.24));

    if (isBass) {
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 680;
      osc.connect(lpf);
      lpf.connect(noteGain);
    } else {
      osc.connect(noteGain);
    }
    harm.connect(harmGain);
    harmGain.connect(noteGain);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.75, Math.min(0.75, pan));
      noteGain.connect(panner);
      panner.connect(out);
    } else {
      noteGain.connect(out);
    }

    osc.start(startTime);
    harm.start(startTime);
    osc.stop(startTime + ringDur + 0.05);
    harm.stop(startTime + (isBass ? 0.4 : 0.28));
  }

  private triggerSoftSleighShimmer(ctx: AudioContext, out: AudioNode, startTime: number) {
    const bellFreqs = [2960.0, 3520.0, 4186.0];
    for (let i = 0; i < 3; i++) {
      const t0 = startTime + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bellFreqs[i], t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.008, t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    }
  }

  private playMagicalAmbientPhrase(): number {
    const ctx = this.ctx;
    const out = this.shimmerBus ?? this.ambientMaster;
    if (!ctx || !out || this.muted || ctx.state !== 'running') return 0;

    const now = ctx.currentTime;

    type CarolNote = { m: number; d: number; b?: number[] };
    type CarolSection = {
      unitSec: number;
      padChord: number[];
      sleighOffsets?: number[];
      notes: CarolNote[];
    };

    // Classic cozy Christmas carols played on a gentle heirloom celesta / music-box
    const sections: CarolSection[] = [
      // 1. Noite Feliz (Silent Night) — Verso 1
      {
        unitSec: 0.34,
        padChord: [130.81, 196.0, 261.63, 329.63], // C major
        sleighOffsets: [0, 12],
        notes: [
          { m: 79, d: 3, b: [48, 60, 64] },
          { m: 81, d: 1 },
          { m: 79, d: 2 },
          { m: 76, d: 5, b: [55, 64] },
          { m: 79, d: 3, b: [48, 60, 64] },
          { m: 81, d: 1 },
          { m: 79, d: 2 },
          { m: 76, d: 5, b: [55, 64] },
          { m: 86, d: 4, b: [55, 62, 67] },
          { m: 86, d: 2 },
          { m: 83, d: 5, b: [59, 67] },
          { m: 84, d: 4, b: [48, 60, 64] },
          { m: 84, d: 2 },
          { m: 79, d: 5.5, b: [55, 64] },
        ],
      },
      // 2. Noite Feliz (Silent Night) — Verso 2
      {
        unitSec: 0.34,
        padChord: [174.61, 220.0, 261.63, 329.63], // F / C cadence
        sleighOffsets: [0, 13],
        notes: [
          { m: 81, d: 4, b: [53, 60, 65] },
          { m: 81, d: 2 },
          { m: 84, d: 3, b: [57, 65] },
          { m: 83, d: 1 },
          { m: 81, d: 2 },
          { m: 79, d: 3, b: [48, 60, 64] },
          { m: 81, d: 1 },
          { m: 79, d: 2 },
          { m: 76, d: 5, b: [55, 64] },
          { m: 86, d: 4, b: [55, 62, 67] },
          { m: 86, d: 2 },
          { m: 89, d: 3, b: [59, 65] },
          { m: 86, d: 1 },
          { m: 83, d: 2 },
          { m: 84, d: 5, b: [48, 60, 64] },
          { m: 79, d: 2, b: [55, 62] },
          { m: 76, d: 2 },
          { m: 79, d: 1.5 },
          { m: 77, d: 1.5 },
          { m: 74, d: 2 },
          { m: 72, d: 6, b: [48, 60, 64] },
        ],
      },
      // 3. Pinheirinho de Natal (O Tannenbaum / O Christmas Tree)
      {
        unitSec: 0.46,
        padChord: [174.61, 220.0, 261.63, 349.23], // F major
        sleighOffsets: [0.5, 6.5],
        notes: [
          { m: 72, d: 0.65 },
          { m: 77, d: 0.85, b: [53, 60, 65] },
          { m: 77, d: 0.4 },
          { m: 77, d: 1.1 },
          { m: 79, d: 0.65 },
          { m: 81, d: 0.85, b: [57, 65] },
          { m: 81, d: 0.4 },
          { m: 81, d: 1.1 },
          { m: 81, d: 0.65 },
          { m: 79, d: 0.65, b: [58, 62] },
          { m: 81, d: 0.65 },
          { m: 82, d: 1.2 },
          { m: 76, d: 1.1, b: [48, 60, 64] },
          { m: 79, d: 1.1, b: [55, 64] },
          { m: 77, d: 2.6, b: [53, 60, 65] },
        ],
      },
      // 4. Jingle Bells (Versão calma de caixinha de música)
      {
        unitSec: 0.4,
        padChord: [130.81, 196.0, 261.63, 329.63], // C major
        sleighOffsets: [0, 4, 8],
        notes: [
          { m: 76, d: 1, b: [48, 60, 64] },
          { m: 76, d: 1 },
          { m: 76, d: 2 },
          { m: 76, d: 1, b: [55, 60, 64] },
          { m: 76, d: 1 },
          { m: 76, d: 2 },
          { m: 76, d: 1, b: [48, 60, 64] },
          { m: 79, d: 1 },
          { m: 72, d: 1.4 },
          { m: 74, d: 0.6 },
          { m: 76, d: 3.2, b: [55, 64] },
          { m: 77, d: 1, b: [53, 60, 65] },
          { m: 77, d: 1 },
          { m: 77, d: 1.4 },
          { m: 77, d: 0.6 },
          { m: 77, d: 1, b: [48, 60, 64] },
          { m: 76, d: 1 },
          { m: 76, d: 1 },
          { m: 76, d: 0.5 },
          { m: 76, d: 0.5 },
          { m: 79, d: 1, b: [55, 62, 67] },
          { m: 79, d: 1 },
          { m: 77, d: 1 },
          { m: 74, d: 1 },
          { m: 72, d: 3.4, b: [48, 60, 64] },
        ],
      },
      // 5. We Wish You a Merry Christmas (Valsa suave natalina)
      {
        unitSec: 0.44,
        padChord: [130.81, 196.0, 261.63, 329.63], // C major
        sleighOffsets: [1, 7],
        notes: [
          { m: 67, d: 1 },
          { m: 72, d: 1, b: [48, 60, 64] },
          { m: 72, d: 0.55 },
          { m: 74, d: 0.55 },
          { m: 72, d: 0.55 },
          { m: 71, d: 0.55 },
          { m: 69, d: 1, b: [53, 60, 65] },
          { m: 69, d: 1 },
          { m: 69, d: 1 },
          { m: 74, d: 1, b: [50, 62, 65] },
          { m: 74, d: 0.55 },
          { m: 76, d: 0.55 },
          { m: 74, d: 0.55 },
          { m: 72, d: 0.55 },
          { m: 71, d: 1, b: [55, 62, 67] },
          { m: 67, d: 1 },
          { m: 67, d: 1 },
          { m: 76, d: 1, b: [48, 60, 64] },
          { m: 76, d: 0.55 },
          { m: 77, d: 0.55 },
          { m: 76, d: 0.55 },
          { m: 74, d: 0.55 },
          { m: 72, d: 1, b: [57, 64] },
          { m: 69, d: 1 },
          { m: 67, d: 0.55, b: [53, 60] },
          { m: 67, d: 0.55 },
          { m: 69, d: 1, b: [55, 62] },
          { m: 74, d: 1 },
          { m: 71, d: 1 },
          { m: 72, d: 2.8, b: [48, 60, 64] },
        ],
      },
    ];

    const section = sections[this.ambientMotifStep % sections.length];
    this.ambientMotifStep++;

    if (this.ambientPadVoices.length === 4) {
      this.ambientPadVoices.forEach((voice, i) => {
        voice.osc.frequency.setTargetAtTime(section.padChord[i], now, 1.8);
      });
    }

    if (section.sleighOffsets) {
      for (const beatOff of section.sleighOffsets) {
        this.triggerSoftSleighShimmer(ctx, out, now + beatOff * section.unitSec);
      }
    }

    let cursorSec = 0;
    for (let i = 0; i < section.notes.length; i++) {
      const n = section.notes[i];
      const noteStart = now + cursorSec;
      const noteDur = n.d * section.unitSec;
      const pan = Math.sin(i * 0.45) * 0.24;

      this.triggerMusicBoxNote(ctx, out, n.m, noteStart, noteDur, 0.036, pan, false);

      if (n.b) {
        n.b.forEach((bassMidi, bIdx) => {
          this.triggerMusicBoxNote(
            ctx,
            out,
            bassMidi,
            noteStart + bIdx * 0.025,
            Math.max(1.0, noteDur),
            bIdx === 0 ? 0.024 : 0.015,
            -0.18 + bIdx * 0.14,
            true
          );
        });
      }

      cursorSec += noteDur;
    }

    return Math.ceil(cursorSec * 1000);
  }

  public stopAmbient() {
    this.ambientRunning = false;
    if (this.ambientTimerId !== null) {
      window.clearTimeout(this.ambientTimerId);
      this.ambientTimerId = null;
    }
    for (const node of this.ambientStoppables) {
      try {
        node.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.ambientStoppables = [];
    this.ambientPadVoices = [];
    this.shimmerBus = null;
    if (this.ambientMaster) {
      try {
        this.ambientMaster.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.ambientMaster = null;
    }
  }

  private createSpatialOut(
    ctx: AudioContext,
    pan: number,
    volume: number,
    durationSec: number,
    priority = false
  ): GainNode | null {
    const cap = priority ? this.maxProximityVoices + 4 : this.maxProximityVoices;
    if (volume <= 0.01 || this.activeProximityVoices >= cap) return null;
    const master = this.proximityMaster ?? this.getOutputBus(ctx);
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1, Math.max(0, volume));

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.92, Math.min(0.92, pan));
      gain.connect(panner);
      panner.connect(master);
    } else {
      gain.connect(master);
    }

    this.activeProximityVoices++;
    window.setTimeout(() => {
      this.activeProximityVoices = Math.max(0, this.activeProximityVoices - 1);
    }, Math.ceil(durationSec * 1000) + 60);

    return gain;
  }

  public playPegTick(speedFactor = 0.8) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainVal = 0.06 + Math.min(1, speedFactor) * 0.1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.025);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(this.getOutputBus(ctx));
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public playWinChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

      osc.connect(gain);
      gain.connect(this.getOutputBus(ctx));
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playGiftPopAndReveal() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Soft wooden/ribbon pop as the lid bursts open
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(190, now);
    popOsc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
    popOsc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    popOsc.connect(popGain);
    popGain.connect(this.getOutputBus(ctx));
    popOsc.start(now);
    popOsc.stop(now + 0.17);

    // Sparkling Christmas magic arpeggio rising with the golden coupon
    const sparkleNotes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    sparkleNotes.forEach((freq, idx) => {
      const start = now + 0.04 + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx >= 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);

      osc.connect(gain);
      gain.connect(this.getOutputBus(ctx));
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  private noiseBuffer: AudioBuffer | null = null;
  private glottalWave: PeriodicWave | null = null;

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  /** Warm Rosenberg-style glottal pulse wave for organic voice & animal vocalizations */
  private getGlottalWave(ctx: AudioContext): PeriodicWave {
    if (!this.glottalWave) {
      const harmonics = 16;
      const real = new Float32Array(harmonics + 1);
      const imag = new Float32Array(harmonics + 1);
      for (let k = 1; k <= harmonics; k++) {
        // Gentle harmonic roll-off avoids harsh electronic sawtooth buzz
        imag[k] = 1 / Math.pow(k, 1.38);
      }
      this.glottalWave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    }
    return this.glottalWave;
  }

  public playSnowballThrow() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.14;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.06);
    filter.frequency.exponentialRampToValueAtTime(420, now + duration);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputBus(ctx));
    noise.start(now);
    noise.stop(now + duration + 0.01);
  }

  public playSnowballImpact(hitCenter = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const puffDur = 0.11;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(900, now);
    lpf.frequency.exponentialRampToValueAtTime(240, now + puffDur);

    const puffGain = ctx.createGain();
    puffGain.gain.setValueAtTime(0.12, now);
    puffGain.gain.exponentialRampToValueAtTime(0.001, now + puffDur);

    noise.connect(lpf);
    lpf.connect(puffGain);
    puffGain.connect(this.getOutputBus(ctx));
    noise.start(now);
    noise.stop(now + puffDur + 0.01);

    if (hitCenter) {
      // Crisp celebratory brass bell hit on GIRAR hub
      for (const [freq, amp] of [
        [1046.5, 0.1],
        [1567.98, 0.07],
      ]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(amp, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain);
        gain.connect(this.getOutputBus(ctx));
        osc.start(now);
        osc.stop(now + 0.36);
      }
    }
  }

  /** Soft airy lob whoosh + subtle mitten-bell jingle when a playful elf tosses a snowball */
  public playElfSnowballThrow(pan: number, volume: number) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const dur = 0.22;
    const out = this.createSpatialOut(ctx, pan, volume, dur);
    if (!out) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getPinkWindBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    bp.frequency.exponentialRampToValueAtTime(280, now + dur);
    bp.Q.value = 1.35;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now, Math.random() * 0.4, dur + 0.02);

    // Subtle tiny wrist bell shimmer as the elf swings their arm
    const bell = ctx.createOscillator();
    const bellGain = ctx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(2480 + Math.random() * 280, now + 0.02);
    bellGain.gain.setValueAtTime(0.0005, now + 0.02);
    bellGain.gain.linearRampToValueAtTime(0.026, now + 0.032);
    bellGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
    bell.connect(bellGain);
    bellGain.connect(out);
    bell.start(now + 0.02);
    bell.stop(now + 0.18);
  }

  /** Playful snowy poof + crystalline sparkle when an elf snowball lands on the player */
  public playPlayerSnowballHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputBus(ctx);

    // Soft padded snow impact thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(62, now + 0.11);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thump.connect(thumpGain);
    thumpGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.13);

    // Powdery snow burst
    const puffDur = 0.18;
    const puff = ctx.createBufferSource();
    puff.buffer = this.getPinkWindBuffer(ctx);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1450, now);
    lpf.frequency.exponentialRampToValueAtTime(280, now + puffDur);
    const puffGain = ctx.createGain();
    puffGain.gain.setValueAtTime(0.001, now);
    puffGain.gain.linearRampToValueAtTime(0.22, now + 0.014);
    puffGain.gain.exponentialRampToValueAtTime(0.001, now + puffDur);
    puff.connect(lpf);
    lpf.connect(puffGain);
    puffGain.connect(out);
    puff.start(now, Math.random() * 0.3, puffDur + 0.02);

    // Crisp playful ice sparkle chime
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(1318.5, now + 0.015);
    chime.frequency.exponentialRampToValueAtTime(1760, now + 0.09);
    chimeGain.gain.setValueAtTime(0.001, now + 0.015);
    chimeGain.gain.linearRampToValueAtTime(0.048, now + 0.03);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    chime.connect(chimeGain);
    chimeGain.connect(out);
    chime.start(now + 0.015);
    chime.stop(now + 0.24);
  }

  public playSignpostHit(hasBell = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Crisp carved timber clack
    const woodOsc = ctx.createOscillator();
    const woodGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(340 + Math.random() * 40, now);
    woodOsc.frequency.exponentialRampToValueAtTime(125, now + 0.085);
    woodGain.gain.setValueAtTime(0.001, now);
    woodGain.gain.linearRampToValueAtTime(0.18, now + 0.008);
    woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    woodOsc.connect(woodGain);
    woodGain.connect(this.getOutputBus(ctx));
    woodOsc.start(now);
    woodOsc.stop(now + 0.12);

    // Dry woody snap transient
    const snap = ctx.createBufferSource();
    snap.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250, now);
    bp.Q.value = 2.4;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.001, now);
    snapGain.gain.linearRampToValueAtTime(0.13, now + 0.004);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    snap.connect(bp);
    bp.connect(snapGain);
    snapGain.connect(this.getOutputBus(ctx));
    snap.start(now, 0, 0.065);

    // Iron collar swivel whirring click
    for (let i = 0; i < 2; i++) {
      const t0 = now + 0.045 + i * 0.075;
      const clinkOsc = ctx.createOscillator();
      const clinkGain = ctx.createGain();
      clinkOsc.type = 'sine';
      clinkOsc.frequency.setValueAtTime(1550 + i * 240, t0);
      clinkOsc.frequency.exponentialRampToValueAtTime(980, t0 + 0.045);
      clinkGain.gain.setValueAtTime(0.001, t0);
      clinkGain.gain.linearRampToValueAtTime(0.032, t0 + 0.005);
      clinkGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05);
      clinkOsc.connect(clinkGain);
      clinkGain.connect(this.getOutputBus(ctx));
      clinkOsc.start(t0);
      clinkOsc.stop(t0 + 0.055);
    }

    if (hasBell) {
      // Bright brass sign bell ring for the top Polo Norte plank
      for (const [freq, amp, dur] of [
        [2093.0, 0.06, 0.36],
        [3135.96, 0.042, 0.28],
      ]) {
        const bellOsc = ctx.createOscillator();
        const bellGain = ctx.createGain();
        bellOsc.type = 'sine';
        bellOsc.frequency.setValueAtTime(freq, now + 0.015);
        bellGain.gain.setValueAtTime(0.001, now + 0.015);
        bellGain.gain.linearRampToValueAtTime(amp, now + 0.024);
        bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015 + dur);
        bellOsc.connect(bellGain);
        bellGain.connect(this.getOutputBus(ctx));
        bellOsc.start(now + 0.015);
        bellOsc.stop(now + 0.03 + dur);
      }
    }
  }

  /** Spatial elf chatter: breathy whispering, animated gibberish mumbling, giggle chuckle, or surprised yelp */
  public playElfMurmur(
    pan: number,
    volume: number,
    pitchMul = 1,
    mood: 'whisper' | 'mumble' | 'chuckle' | 'startle' = 'mumble'
  ) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const totalDur = mood === 'startle' ? 0.36 : mood === 'chuckle' ? 0.68 : 0.85;
    const out = this.createSpatialOut(ctx, pan, volume, totalDur);
    if (!out) return;

    const now = ctx.currentTime;
    const glottal = this.getGlottalWave(ctx);
    const noiseBuf = this.getNoiseBuffer(ctx);

    // Compact vowel formant targets scaled gently for small workshop-elf vocal tracts
    const vowels: Array<[number, number, number]> = [
      [740, 1420, 2850], // ah
      [540, 1980, 2980], // eh
      [380, 2320, 3180], // ee
      [510, 1020, 2720], // oh
      [410, 920, 2620],  // oo
      [500, 1340, 2780], // uh
    ];

    const triggerConsonant = (
      t0: number,
      kind: 'sibilant' | 'plosive' | 'breath',
      amp: number
    ) => {
      const dur = kind === 'sibilant' ? 0.042 : kind === 'breath' ? 0.032 : 0.018;
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      if (kind === 'sibilant') {
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3700 + Math.random() * 1400, t0);
        bp.Q.value = 2.4;
      } else if (kind === 'breath') {
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1650 + Math.random() * 450, t0);
        bp.Q.value = 1.6;
      } else {
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1050 + Math.random() * 900, t0);
        bp.Q.value = 1.4;
      }
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0005, t0);
      env.gain.linearRampToValueAtTime(amp, t0 + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
      n.connect(bp);
      bp.connect(env);
      env.connect(out);
      n.start(t0, Math.random() * 0.25, dur + 0.01);
    };

    if (mood === 'whisper') {
      // Hushed conspiratorial whisper ("psst-shh-tika-shh"): shaped noise through vowel formants + crisp sibilants
      const count = 4 + Math.floor(Math.random() * 2);
      let cursor = 0;
      for (let s = 0; s < count; s++) {
        const dur = 0.055 + Math.random() * 0.045;
        const t0 = now + cursor;
        const [vF1, vF2] = vowels[Math.floor(Math.random() * vowels.length)];

        if (s === 0 || Math.random() < 0.45) {
          triggerConsonant(t0, Math.random() < 0.65 ? 'sibilant' : 'plosive', 0.048);
        }

        const n = ctx.createBufferSource();
        n.buffer = noiseBuf;

        const f1 = ctx.createBiquadFilter();
        f1.type = 'bandpass';
        f1.frequency.setValueAtTime(vF1 * 1.15, t0);
        f1.Q.value = 3.6;

        const f2 = ctx.createBiquadFilter();
        f2.type = 'bandpass';
        f2.frequency.setValueAtTime(vF2, t0);
        f2.frequency.exponentialRampToValueAtTime(vF2 * (0.86 + Math.random() * 0.28), t0 + dur);
        f2.Q.value = 4.2;

        const g1 = ctx.createGain();
        g1.gain.value = 0.55;
        const g2 = ctx.createGain();
        g2.gain.value = 0.9;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0005, t0);
        env.gain.linearRampToValueAtTime(0.095, t0 + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);

        n.connect(f1);
        n.connect(f2);
        f1.connect(g1);
        f2.connect(g2);
        g1.connect(env);
        g2.connect(env);
        env.connect(out);
        n.start(t0, Math.random() * 0.25, dur + 0.015);

        cursor += dur + (s === 1 ? 0.065 : 0.028 + Math.random() * 0.032);
      }
      return;
    }

    const triggerVoicedSyllable = (
      t0: number,
      dur: number,
      fStart: number,
      fMid: number,
      fEnd: number,
      vStart: [number, number, number],
      vEnd: [number, number, number],
      peak: number,
      breathMix = 0.14,
      vibratoDepth = 5.5
    ) => {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(glottal);
      osc.frequency.setValueAtTime(Math.max(110, fStart), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(110, fMid), t0 + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(Math.max(110, fEnd), t0 + dur);

      // Subtle natural vocal cord micro-vibrato
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(6.2 + Math.random() * 1.4, t0);
      vibGain.gain.setValueAtTime(vibratoDepth, t0);
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      // Soft breathy aspiration mixed into vocal tract source
      const asp = ctx.createBufferSource();
      asp.buffer = noiseBuf;
      const aspGain = ctx.createGain();
      aspGain.gain.value = breathMix;

      const sourceMix = ctx.createGain();
      sourceMix.gain.value = 1.0;
      osc.connect(sourceMix);
      asp.connect(aspGain);
      aspGain.connect(sourceMix);

      // 3-band formant resonator bank with vowel diphthong sweep
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(vStart[0], t0);
      f1.frequency.exponentialRampToValueAtTime(vEnd[0], t0 + dur);
      f1.Q.value = 4.2;

      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(vStart[1], t0);
      f2.frequency.exponentialRampToValueAtTime(vEnd[1], t0 + dur);
      f2.Q.value = 5.4;

      const f3 = ctx.createBiquadFilter();
      f3.type = 'bandpass';
      f3.frequency.setValueAtTime(vStart[2], t0);
      f3.frequency.exponentialRampToValueAtTime(vEnd[2], t0 + dur);
      f3.Q.value = 6.5;

      const g1 = ctx.createGain();
      g1.gain.value = 1.0;
      const g2 = ctx.createGain();
      g2.gain.value = 0.65;
      const g3 = ctx.createGain();
      g3.gain.value = 0.24;

      // Gentle warmth lowpass to keep elf voices cozy and never harsh
      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 3400;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0005, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.24));
      env.gain.setValueAtTime(peak * 0.9, t0 + dur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);

      sourceMix.connect(f1);
      sourceMix.connect(f2);
      sourceMix.connect(f3);
      f1.connect(g1);
      f2.connect(g2);
      f3.connect(g3);
      g1.connect(warmth);
      g2.connect(warmth);
      g3.connect(warmth);
      warmth.connect(env);
      env.connect(out);

      osc.start(t0);
      vib.start(t0);
      asp.start(t0, Math.random() * 0.25, dur + 0.02);
      osc.stop(t0 + dur + 0.02);
      vib.stop(t0 + dur + 0.02);
    };

    if (mood === 'startle') {
      // Surprised "Eep!" / "Uh-hey!" yelp with crisp plosive + bright pitch leap
      triggerConsonant(now, 'plosive', 0.065);
      const fBase = 295 * pitchMul;
      triggerVoicedSyllable(
        now + 0.006,
        0.165,
        fBase,
        fBase * 1.85,
        fBase * 1.38,
        vowels[1], // eh
        vowels[0], // ah
        0.155,
        0.18,
        8
      );
      if (Math.random() < 0.55) {
        triggerConsonant(now + 0.17, 'breath', 0.048);
        triggerVoicedSyllable(
          now + 0.195,
          0.11,
          fBase * 1.25,
          fBase * 1.48,
          fBase * 1.05,
          vowels[3],
          vowels[5],
          0.095,
          0.22,
          5
        );
      }
      return;
    }

    if (mood === 'chuckle') {
      // Bouncy mischievous elf giggle ("he-he-hee-hi!") with breathy 'h' bursts
      const hops = 4 + Math.floor(Math.random() * 2);
      let cursor = 0;
      const base = (275 + Math.random() * 45) * pitchMul;
      for (let s = 0; s < hops; s++) {
        const t0 = now + cursor;
        const dur = s === hops - 1 ? 0.095 : 0.062 + Math.random() * 0.018;
        const stepArc = s < hops - 1 ? 1 + s * 0.09 : 0.96 + hops * 0.06;
        const f0 = base * stepArc;
        triggerConsonant(t0, 'breath', 0.052);
        const vA = vowels[s % 2 === 0 ? 1 : 2]; // eh / ee
        const vB = vowels[s === hops - 1 ? 0 : 1];
        triggerVoicedSyllable(
          t0 + 0.012,
          dur,
          f0 * 0.92,
          f0 * 1.18,
          f0 * (s === hops - 1 ? 0.84 : 1.02),
          vA,
          vB,
          s === hops - 1 ? 0.105 : 0.125,
          0.2,
          4
        );
        cursor += dur + 0.042 + Math.random() * 0.018;
      }
      return;
    }

    // 'mumble': lively animated elf chatter / muttering with speech cadence and inflection
    const syllables = 4 + Math.floor(Math.random() * 2);
    const risingQuestion = Math.random() < 0.45;
    const base = (210 + Math.random() * 48) * pitchMul;
    let cursor = 0;
    for (let s = 0; s < syllables; s++) {
      const isLast = s === syllables - 1;
      const dur = isLast ? 0.125 + Math.random() * 0.035 : 0.072 + Math.random() * 0.045;
      const t0 = now + cursor;

      if (s === 0 || Math.random() < 0.72) {
        triggerConsonant(t0, Math.random() < 0.28 ? 'sibilant' : 'plosive', 0.042);
      }

      const vStart = vowels[Math.floor(Math.random() * vowels.length)];
      const vEnd = vowels[Math.floor(Math.random() * vowels.length)];
      const contour = isLast
        ? risingQuestion
          ? [0.95, 1.08, 1.32]
          : [1.06, 0.96, 0.78]
        : [0.92 + Math.random() * 0.16, 1.02 + Math.random() * 0.18, 0.94 + Math.random() * 0.14];

      triggerVoicedSyllable(
        t0 + 0.008,
        dur,
        base * contour[0],
        base * contour[1],
        base * contour[2],
        vStart,
        vEnd,
        0.115,
        0.14,
        5.5
      );

      const gap = s === 1 && Math.random() < 0.45 ? 0.075 : 0.025 + Math.random() * 0.03;
      cursor += dur + gap;
    }
  }

  /** Spatial reindeer sounds: warm nostril snort, gravelly caribou grunt, greeting call, rich brass sleigh bells, snow hoofsteps, leap, land, and happyFeed */
  public playReindeerSound(
    pan: number,
    volume: number,
    variant: 'snort' | 'grunt' | 'jingle' | 'call' | 'hoof' | 'leap' | 'land' | 'happyFeed' = 'snort',
    pitchMul = 1,
    intensity = 1,
    priority = false
  ) {
    const ctx = priority ? this.ensureContext() : this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const totalDur =
      variant === 'happyFeed'
        ? 0.96
        : variant === 'hoof'
          ? 0.22
          : variant === 'land'
            ? 0.36
            : variant === 'leap'
              ? 0.44
              : variant === 'jingle'
                ? 0.48
                : variant === 'call'
                  ? 0.56
                  : variant === 'grunt'
                    ? 0.58
                    : 0.46;
    const out = this.createSpatialOut(ctx, pan, volume, totalDur, priority);
    if (!out) return;

    const now = ctx.currentTime;
    const noiseBuf = this.getNoiseBuffer(ctx);
    const pinkBuf = this.getPinkWindBuffer(ctx);
    const glottal = this.getGlottalWave(ctx);
    const clampedInt = Math.max(0.25, Math.min(1.25, intensity));

    const triggerBrassBell = (
      t0: number,
      baseFreq: number,
      amp: number,
      decayScale = 1.0,
      withPellet = true
    ) => {
      // Spherical cast-brass jingle bell modes + detuned twin mode for organic metallic shimmer
      const partials: Array<[number, number, number]> = [
        [1.0, 1.0, 0.24 * decayScale],
        [1.0045, 0.52, 0.22 * decayScale],
        [1.49, 0.58, 0.18 * decayScale],
        [2.16, 0.34, 0.13 * decayScale],
        [2.94, 0.16, 0.08 * decayScale],
      ];
      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.setValueAtTime(5400, t0);
      warmth.connect(out);

      for (const [ratio, relAmp, decay] of partials) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * ratio, t0);
        env.gain.setValueAtTime(0.0005, t0);
        env.gain.linearRampToValueAtTime(amp * relAmp, t0 + 0.0035);
        env.gain.exponentialRampToValueAtTime(0.0005, t0 + decay);
        osc.connect(env);
        env.connect(warmth);
        osc.start(t0);
        osc.stop(t0 + decay + 0.015);
      }

      if (withPellet) {
        // Bandlimited internal steel striker tap
        const click = ctx.createBufferSource();
        click.buffer = noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(4400 + Math.random() * 800, t0);
        bp.Q.value = 2.0;
        const cEnv = ctx.createGain();
        cEnv.gain.setValueAtTime(0.0005, t0);
        cEnv.gain.linearRampToValueAtTime(amp * 0.34, t0 + 0.002);
        cEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.014);
        click.connect(bp);
        bp.connect(cEnv);
        cEnv.connect(out);
        click.start(t0, Math.random() * 0.2, 0.02);
      }
    };

    const triggerSnowHoof = (t0: number, ampScale: number, withBell: boolean) => {
      // 1. Deep packed-snow hoof impact thud
      const thudOsc = ctx.createOscillator();
      const thudEnv = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(128 + Math.random() * 24, t0);
      thudOsc.frequency.exponentialRampToValueAtTime(48, t0 + 0.065);
      thudEnv.gain.setValueAtTime(0.0005, t0);
      thudEnv.gain.linearRampToValueAtTime(0.11 * ampScale, t0 + 0.006);
      thudEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.075);
      thudOsc.connect(thudEnv);
      thudEnv.connect(out);
      thudOsc.start(t0);
      thudOsc.stop(t0 + 0.085);

      // 2. Crisp winter snow crunch (warm pink noise shaped for frost compression)
      const crunch = ctx.createBufferSource();
      crunch.buffer = pinkBuf;
      const bodyLp = ctx.createBiquadFilter();
      bodyLp.type = 'lowpass';
      bodyLp.frequency.setValueAtTime(420, t0);
      const crispBp = ctx.createBiquadFilter();
      crispBp.type = 'bandpass';
      crispBp.frequency.setValueAtTime(1650 + Math.random() * 480, t0);
      crispBp.frequency.exponentialRampToValueAtTime(860, t0 + 0.075);
      crispBp.Q.value = 1.05;

      const bodyGain = ctx.createGain();
      bodyGain.gain.value = 0.85;
      const crispGain = ctx.createGain();
      crispGain.gain.value = 0.55;

      const cEnv = ctx.createGain();
      cEnv.gain.setValueAtTime(0.0005, t0);
      cEnv.gain.linearRampToValueAtTime(0.24 * ampScale, t0 + 0.01);
      cEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.088);

      crunch.connect(bodyLp);
      crunch.connect(crispBp);
      bodyLp.connect(bodyGain);
      crispBp.connect(crispGain);
      bodyGain.connect(cEnv);
      crispGain.connect(cEnv);
      cEnv.connect(out);
      crunch.start(t0, Math.random() * 2.5, 0.1);

      if (withBell) {
        const bellPool = [1567.98, 1760.0, 1975.53, 2217.46, 2489.02];
        const f = bellPool[Math.floor(Math.random() * bellPool.length)] * (0.98 + Math.random() * 0.04);
        triggerBrassBell(t0 + 0.008, f, 0.017 * ampScale, 0.72, false);
      }
    };

    const triggerOrganicSnort = (t0: number, ampScale: number) => {
      const dur = 0.25;
      const breath = ctx.createBufferSource();
      breath.buffer = pinkBuf;

      // Resonant nostril flutter swept down naturally (24 Hz cartilage flutter modulates filter frequency, not raw AM hiss)
      const nasalBp = ctx.createBiquadFilter();
      nasalBp.type = 'bandpass';
      nasalBp.frequency.setValueAtTime(640 * pitchMul, t0);
      nasalBp.frequency.exponentialRampToValueAtTime(340 * pitchMul, t0 + dur);
      nasalBp.Q.value = 2.1;

      const flutterLfo = ctx.createOscillator();
      const flutterDepth = ctx.createGain();
      flutterLfo.type = 'sine';
      flutterLfo.frequency.setValueAtTime(26 + Math.random() * 5, t0);
      flutterLfo.frequency.exponentialRampToValueAtTime(18, t0 + dur);
      flutterDepth.gain.value = 155;
      flutterLfo.connect(flutterDepth);
      flutterDepth.connect(nasalBp.frequency);

      // Soft warm air rush in cold winter air
      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(1180 * pitchMul, t0);
      airBp.frequency.exponentialRampToValueAtTime(580 * pitchMul, t0 + dur);
      airBp.Q.value = 1.1;

      const nasalGain = ctx.createGain();
      nasalGain.gain.value = 1.15;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.52;

      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.0005, t0);
      nEnv.gain.linearRampToValueAtTime(0.32 * ampScale, t0 + 0.022);
      nEnv.gain.setValueAtTime(0.24 * ampScale, t0 + 0.09);
      nEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);

      breath.connect(nasalBp);
      breath.connect(airBp);
      nasalBp.connect(nasalGain);
      airBp.connect(airGain);
      nasalGain.connect(nEnv);
      airGain.connect(nEnv);
      nEnv.connect(out);

      breath.start(t0, Math.random() * 2.4, dur + 0.03);
      flutterLfo.start(t0);
      flutterLfo.stop(t0 + dur + 0.02);

      // Warm chest/throat anchor puff at onset
      const throat = ctx.createOscillator();
      const throatLp = ctx.createBiquadFilter();
      const throatEnv = ctx.createGain();
      throat.setPeriodicWave(glottal);
      throat.frequency.setValueAtTime(84 * pitchMul, t0);
      throat.frequency.exponentialRampToValueAtTime(52 * pitchMul, t0 + 0.11);
      throatLp.type = 'lowpass';
      throatLp.frequency.value = 190;
      throatEnv.gain.setValueAtTime(0.0005, t0);
      throatEnv.gain.linearRampToValueAtTime(0.055 * ampScale, t0 + 0.016);
      throatEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.12);
      throat.connect(throatLp);
      throatLp.connect(throatEnv);
      throatEnv.connect(out);
      throat.start(t0);
      throat.stop(t0 + 0.13);
    };

    const triggerCaribouGrunt = (
      t0: number,
      dur: number,
      fStart: number,
      fPeak: number,
      fEnd: number,
      amp: number
    ) => {
      // Pre-breath air onset before vocal folds engage
      const breath = ctx.createBufferSource();
      breath.buffer = pinkBuf;
      const breathBp = ctx.createBiquadFilter();
      breathBp.type = 'bandpass';
      breathBp.frequency.setValueAtTime(760 * pitchMul, t0);
      breathBp.Q.value = 1.1;
      const breathEnv = ctx.createGain();
      breathEnv.gain.setValueAtTime(0.0005, t0);
      breathEnv.gain.linearRampToValueAtTime(amp * 0.72, t0 + 0.025);
      breathEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + dur + 0.03);
      breath.connect(breathBp);
      breathBp.connect(breathEnv);
      breathEnv.connect(out);
      breath.start(t0, Math.random() * 2.4, dur + 0.04);

      const vStart = t0 + 0.012;
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(glottal);
      osc.frequency.setValueAtTime(fStart, vStart);
      osc.frequency.exponentialRampToValueAtTime(fPeak, vStart + dur * 0.28);
      osc.frequency.exponentialRampToValueAtTime(fEnd, vStart + dur);

      // Gentle gravelly vocal-fold creak (subtle 24-28 Hz micro-tremor)
      const rasp = ctx.createOscillator();
      const raspGain = ctx.createGain();
      rasp.type = 'sine';
      rasp.frequency.setValueAtTime(25 + Math.random() * 5, vStart);
      raspGain.gain.setValueAtTime(5.8, vStart);
      rasp.connect(raspGain);
      raspGain.connect(osc.frequency);

      // Sub-octave chest warmth for large animal body
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(fStart * 0.5, vStart);
      subOsc.frequency.exponentialRampToValueAtTime(fEnd * 0.5, vStart + dur);
      subGain.gain.value = 0.24;

      const mix = ctx.createGain();
      mix.gain.value = 1.0;
      osc.connect(mix);
      subOsc.connect(subGain);
      subGain.connect(mix);

      const chest = ctx.createBiquadFilter();
      chest.type = 'lowpass';
      chest.frequency.setValueAtTime(280, vStart);
      chest.Q.value = 1.25;

      const nasal = ctx.createBiquadFilter();
      nasal.type = 'bandpass';
      nasal.frequency.setValueAtTime(610 * pitchMul, vStart);
      nasal.frequency.exponentialRampToValueAtTime(420 * pitchMul, vStart + dur);
      nasal.Q.value = 2.5;

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 1280;

      const chestGain = ctx.createGain();
      chestGain.gain.value = 1.0;
      const nasalGain = ctx.createGain();
      nasalGain.gain.value = 0.54;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0005, vStart);
      env.gain.linearRampToValueAtTime(amp, vStart + 0.032);
      env.gain.setValueAtTime(amp * 0.85, vStart + dur * 0.58);
      env.gain.exponentialRampToValueAtTime(0.0005, vStart + dur);

      mix.connect(chest);
      mix.connect(nasal);
      chest.connect(chestGain);
      nasal.connect(nasalGain);
      chestGain.connect(warmth);
      nasalGain.connect(warmth);
      warmth.connect(env);
      env.connect(out);

      osc.start(vStart);
      subOsc.start(vStart);
      rasp.start(vStart);
      osc.stop(vStart + dur + 0.02);
      subOsc.stop(vStart + dur + 0.02);
      rasp.stop(vStart + dur + 0.02);
    };

    if (variant === 'hoof') {
      const withBell = clampedInt > 0.58 || Math.random() < 0.48;
      triggerSnowHoof(now, clampedInt, withBell);
      return;
    }

    if (variant === 'leap') {
      // Energetic twin-hoof snow push-off + excited soft snort + rising sleigh bell cascade
      triggerSnowHoof(now, 0.95, false);
      triggerSnowHoof(now + 0.055, 0.72, false);
      triggerOrganicSnort(now + 0.02, 0.58);
      const leapBells = [1661.22, 1975.53, 2217.46, 2637.02];
      leapBells.forEach((f, idx) => {
        triggerBrassBell(now + 0.035 + idx * 0.038, f * (0.98 + Math.random() * 0.04), 0.034 - idx * 0.004, 1.05, idx < 2);
      });
      return;
    }

    if (variant === 'land') {
      // Heavy cushioned double-hoof snow landing + double-bounce harness bell settle
      triggerSnowHoof(now, 1.15, false);
      triggerSnowHoof(now + 0.068, 0.88, false);
      const landBells = [1479.98, 1760.0, 2093.0, 1661.22, 1975.53];
      const offsets = [0.015, 0.045, 0.082, 0.16, 0.205];
      offsets.forEach((off, idx) => {
        triggerBrassBell(now + off, landBells[idx], idx < 3 ? 0.032 : 0.018, 0.9, idx < 2);
      });
      return;
    }

    if (variant === 'jingle') {
      // Warm leather collar shake rustle
      const strapNoise = ctx.createBufferSource();
      strapNoise.buffer = pinkBuf;
      const strapBp = ctx.createBiquadFilter();
      strapBp.type = 'bandpass';
      strapBp.frequency.setValueAtTime(620, now);
      strapBp.Q.value = 1.1;
      const strapEnv = ctx.createGain();
      strapEnv.gain.setValueAtTime(0.0005, now);
      strapEnv.gain.linearRampToValueAtTime(0.048 * clampedInt, now + 0.035);
      strapEnv.gain.exponentialRampToValueAtTime(0.0005, now + 0.26);
      strapNoise.connect(strapBp);
      strapBp.connect(strapEnv);
      strapEnv.connect(out);
      strapNoise.start(now, Math.random() * 2.4, 0.28);

      // Two-cluster natural brass sleigh harness shake
      const bellSizes = [1479.98, 1760.0, 1975.53, 2217.46, 2637.02];
      const clusterOffsets = [0, 0.028, 0.062, 0.148, 0.192];
      clusterOffsets.forEach((off, idx) => {
        const t0 = now + off + Math.random() * 0.012;
        const freq =
          bellSizes[(idx + Math.floor(Math.random() * 2)) % bellSizes.length] *
          (0.97 + Math.random() * 0.06);
        const amp = (idx < 3 ? 0.036 : 0.021) * clampedInt;
        triggerBrassBell(t0, freq, amp, 1.0, idx < 3);
      });
      return;
    }

    if (variant === 'happyFeed') {
      // Three crisp carrot crunch bites
      const crunchOffsets = [0.0, 0.16, 0.32];
      crunchOffsets.forEach((off, idx) => {
        const t0 = now + off;
        const crunchDur = 0.085;
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1650 + idx * 240, t0);
        bp.frequency.exponentialRampToValueAtTime(880, t0 + crunchDur);
        bp.Q.value = 1.6;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0005, t0);
        env.gain.linearRampToValueAtTime(0.145 * clampedInt, t0 + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0005, t0 + crunchDur);
        noise.connect(bp);
        bp.connect(env);
        env.connect(out);
        noise.start(t0, Math.random() * 0.4, crunchDur + 0.02);

        // Crisp vegetable snap resonance
        const snapOsc = ctx.createOscillator();
        const snapEnv = ctx.createGain();
        snapOsc.type = 'triangle';
        snapOsc.frequency.setValueAtTime(420 + idx * 45, t0);
        snapOsc.frequency.exponentialRampToValueAtTime(145, t0 + 0.045);
        snapEnv.gain.setValueAtTime(0.0005, t0);
        snapEnv.gain.linearRampToValueAtTime(0.068 * clampedInt, t0 + 0.005);
        snapEnv.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.048);
        snapOsc.connect(snapEnv);
        snapEnv.connect(out);
        snapOsc.start(t0);
        snapOsc.stop(t0 + 0.055);
      });

      // Joyful affectionate reindeer trill + delighted exhale + festive harness bell sparkle
      triggerCaribouGrunt(now + 0.44, 0.32, 96 * pitchMul, 166 * pitchMul, 134 * pitchMul, 0.16);
      triggerOrganicSnort(now + 0.68, 0.58 * clampedInt);
      const happyBells = [1567.98, 1975.53, 2349.32, 2959.96];
      happyBells.forEach((f, idx) => {
        triggerBrassBell(now + 0.48 + idx * 0.055, f, 0.036 - idx * 0.004, 1.15, idx < 2);
      });
      return;
    }

    if (variant === 'call') {
      // Warm, friendly reindeer greeting call + soft nostril exhale
      triggerCaribouGrunt(now, 0.28, 92 * pitchMul, 134 * pitchMul, 82 * pitchMul, 0.145);
      triggerOrganicSnort(now + 0.22, 0.55);
      return;
    }

    if (variant === 'snort') {
      triggerOrganicSnort(now, clampedInt);
      if (Math.random() < 0.42) {
        triggerOrganicSnort(now + 0.21, clampedInt * 0.55);
      }
      return;
    }

    // 'grunt': Expressive caribou throat vocalization (single deep grunt or two-part cadence)
    triggerCaribouGrunt(now, 0.22, 86 * pitchMul, 108 * pitchMul, 70 * pitchMul, 0.15);
    if (Math.random() < 0.68) {
      triggerCaribouGrunt(now + 0.25, 0.16, 82 * pitchMul, 94 * pitchMul, 62 * pitchMul, 0.105);
    }
  }

  /** Spatial bunny sounds: cute soft squeak, rapid nose-twitch sniff, gentle snow hop, or happy pet purr */
  public playBunnySound(
    pan: number,
    volume: number,
    variant: 'squeak' | 'sniff' | 'hop' | 'pet' = 'squeak'
  ) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const out = this.createSpatialOut(ctx, pan, volume, variant === 'pet' ? 0.52 : 0.28);
    if (!out) return;

    const now = ctx.currentTime;

    if (variant === 'pet') {
      // Soft affectionate bunny tooth-purr + gentle happy twin chirps
      for (let i = 0; i < 6; i++) {
        const t0 = now + i * 0.048;
        const dur = 0.032;
        const clickOsc = ctx.createOscillator();
        const clickGain = ctx.createGain();
        clickOsc.type = 'triangle';
        clickOsc.frequency.setValueAtTime(340 + (i % 2) * 55, t0);
        clickOsc.frequency.exponentialRampToValueAtTime(210, t0 + dur);
        clickGain.gain.setValueAtTime(0.001, t0);
        clickGain.gain.linearRampToValueAtTime(0.038, t0 + 0.006);
        clickGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        clickOsc.connect(clickGain);
        clickGain.connect(out);
        clickOsc.start(t0);
        clickOsc.stop(t0 + dur + 0.01);
      }

      for (let j = 0; j < 2; j++) {
        const t0 = now + 0.07 + j * 0.14;
        const dur = 0.095;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        const fBase = 1040 + j * 180;
        osc.frequency.setValueAtTime(fBase, t0);
        osc.frequency.exponentialRampToValueAtTime(fBase * 1.32, t0 + dur * 0.5);
        osc.frequency.exponentialRampToValueAtTime(fBase * 1.08, t0 + dur);
        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(0.068, t0 + 0.02);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(env);
        env.connect(out);
        osc.start(t0);
        osc.stop(t0 + dur + 0.015);
      }
      return;
    }

    if (variant === 'sniff') {
      for (let i = 0; i < 3; i++) {
        const t0 = now + i * 0.052;
        const dur = 0.026;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2200 + i * 180, t0);
        bp.Q.value = 2.6;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(0.075, t0 + 0.007);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        noise.connect(bp);
        bp.connect(env);
        env.connect(out);
        noise.start(t0, Math.random() * 0.2, dur + 0.01);
      }
      return;
    }

    if (variant === 'hop') {
      const dur = 0.068;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(260, now);
      bp.frequency.exponentialRampToValueAtTime(140, now + dur);
      bp.Q.value = 1.2;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.085, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp);
      bp.connect(env);
      env.connect(out);
      noise.start(now, 0, dur + 0.01);
      return;
    }

    // Soft adorable double chirp/squeak
    const chirps = Math.random() > 0.4 ? 2 : 1;
    for (let i = 0; i < chirps; i++) {
      const t0 = now + i * 0.095;
      const dur = 0.078;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const fStart = 1120 + Math.random() * 140;
      osc.frequency.setValueAtTime(fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(fStart * 1.28, t0 + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(fStart * 0.96, t0 + dur);

      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(0.072, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      osc.connect(env);
      env.connect(out);
      osc.start(t0);
      osc.stop(t0 + dur + 0.01);
    }
  }

  /** Spatial owl sounds: classic nocturnal hoot cadence or soft wing flutter */
  public playOwlSound(
    pan: number,
    volume: number,
    variant: 'hoot' | 'flap' = 'hoot'
  ) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const totalDur = variant === 'flap' ? 0.42 : 0.96;
    const out = this.createSpatialOut(ctx, pan, volume, totalDur);
    if (!out) return;

    const now = ctx.currentTime;

    if (variant === 'flap') {
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.18;
        const dur = 0.16;
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(210, t0);
        bp.frequency.exponentialRampToValueAtTime(460, t0 + dur * 0.4);
        bp.frequency.exponentialRampToValueAtTime(165, t0 + dur);
        bp.Q.value = 1.5;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(0.095, t0 + 0.045);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        noise.connect(bp);
        bp.connect(env);
        env.connect(out);
        noise.start(t0, Math.random() * 0.15, dur + 0.01);
      }
      return;
    }

    const notes: Array<{ offset: number; dur: number; fStart: number; fEnd: number; amp: number }> = [
      { offset: 0, dur: 0.17, fStart: 545, fEnd: 480, amp: 0.08 },
      { offset: 0.22, dur: 0.14, fStart: 525, fEnd: 485, amp: 0.068 },
      { offset: 0.4, dur: 0.38, fStart: 510, fEnd: 395, amp: 0.095 },
    ];
    for (const n of notes) {
      const t0 = now + n.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(n.fEnd, t0 + n.dur);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(n.amp, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    }
  }

  /** Spatial fox sounds: playful double yip/bark, curious chirp, or happy gekkering pet trill */
  public playFoxSound(
    pan: number,
    volume: number,
    variant: 'yip' | 'chirp' | 'pet' = 'yip'
  ) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const out = this.createSpatialOut(ctx, pan, volume, variant === 'pet' ? 0.56 : 0.42);
    if (!out) return;

    const now = ctx.currentTime;

    if (variant === 'pet') {
      // Affectionate happy fox gekkering giggle-trill
      const notes = [0, 0.095, 0.195, 0.305];
      for (let i = 0; i < notes.length; i++) {
        const t0 = now + notes[i];
        const dur = 0.078;
        const osc = ctx.createOscillator();
        const lpf = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'triangle';
        const fLow = 540 + i * 68;
        const fHigh = 860 + i * 92;
        osc.frequency.setValueAtTime(fLow, t0);
        osc.frequency.exponentialRampToValueAtTime(fHigh, t0 + 0.032);
        osc.frequency.exponentialRampToValueAtTime(fLow * 1.06, t0 + dur);

        lpf.type = 'lowpass';
        lpf.frequency.value = 1750;

        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(0.088 - i * 0.01, t0 + 0.014);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        osc.connect(lpf);
        lpf.connect(env);
        env.connect(out);
        osc.start(t0);
        osc.stop(t0 + dur + 0.015);
      }
      return;
    }

    if (variant === 'chirp') {
      const dur = 0.2;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(890, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(640, now + dur);

      lpf.type = 'lowpass';
      lpf.frequency.value = 1850;

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.088, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(lpf);
      lpf.connect(env);
      env.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.015);
      return;
    }

    // Playful fox double-yip
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.165;
      const dur = 0.115;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      const fPeak = (1140 + Math.random() * 140) * (i === 1 ? 1.06 : 1);
      osc.frequency.setValueAtTime(660, t0);
      osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + 0.038);
      osc.frequency.exponentialRampToValueAtTime(580, t0 + dur);

      lpf.type = 'lowpass';
      lpf.frequency.value = 2100;

      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(0.095, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      osc.connect(lpf);
      lpf.connect(env);
      env.connect(out);
      osc.start(t0);
      osc.stop(t0 + dur + 0.015);
    }
  }

  public playOwlHoot() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes: Array<{ offset: number; dur: number; fStart: number; fEnd: number; amp: number }> = [
      { offset: 0, dur: 0.16, fStart: 560, fEnd: 485, amp: 0.065 },
      { offset: 0.19, dur: 0.26, fStart: 520, fEnd: 410, amp: 0.075 },
    ];
    for (const n of notes) {
      const t0 = now + n.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(n.fEnd, t0 + n.dur);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(n.amp, t0 + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
      osc.connect(gain);
      gain.connect(this.getOutputBus(ctx));
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    }
  }

  /** Spatial warm hearth wood-fire crackles & ember pops near the campfire */
  public playCampfireCrackle(pan: number, volume: number) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const out = this.createSpatialOut(ctx, pan, volume, 0.45);
    if (!out) return;

    const now = ctx.currentTime;
    const pops = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i++) {
      const t0 = now + i * (0.06 + Math.random() * 0.09);
      const dur = 0.025 + Math.random() * 0.03;

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600 + Math.random() * 1900, t0);
      bp.Q.value = 2.8;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(0.075 + Math.random() * 0.045, t0 + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      noise.connect(bp);
      bp.connect(env);
      env.connect(out);
      noise.start(t0, Math.random() * 0.2, dur + 0.01);
    }
  }

  /** Spatial magical stardust chime around the glowing Roleta wheel & forest lanterns */
  public playMagicalSparkle(pan: number, volume: number) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const out = this.createSpatialOut(ctx, pan, volume, 0.9);
    if (!out) return;

    const now = ctx.currentTime;
    const notes = [1046.5, 1318.51, 1567.98, 2093.0];
    const startIdx = Math.floor(Math.random() * 2);
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.085;
      const f = notes[(startIdx + i) % notes.length];
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(0.032, t0 + 0.014);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(env);
      env.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    }
  }

  public playSnowGlobeShake() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Soft winter snow-swirl air whoosh
    const dur = 0.42;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(640, now + dur);
    bp.Q.value = 1.4;

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.001, now);
    whooshGain.gain.linearRampToValueAtTime(0.085, now + 0.08);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(whooshGain);
    whooshGain.connect(this.getOutputBus(ctx));
    noise.start(now, 0, dur + 0.02);

    // Sparkling sleigh-bell / crystal globe chime
    const bells = [2093.0, 2637.02, 3135.96, 3520.0];
    bells.forEach((freq, idx) => {
      const t0 = now + idx * 0.048;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.032, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(gain);
      gain.connect(this.getOutputBus(ctx));
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  public playCarrotPickup() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const out = this.getOutputBus(ctx);

    // Crisp hay-basket rustle
    const rustle = ctx.createBufferSource();
    rustle.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.Q.value = 1.4;
    const rEnv = ctx.createGain();
    rEnv.gain.setValueAtTime(0.001, now);
    rEnv.gain.linearRampToValueAtTime(0.055, now + 0.02);
    rEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    rustle.connect(bp);
    bp.connect(rEnv);
    rEnv.connect(out);
    rustle.start(now, Math.random() * 0.3, 0.12);

    // Cheerful two-note pick pop (G5 -> D6)
    const notes = [783.99, 1174.66];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t0 + 0.08);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.048, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  public playTelescopeZoom(zoomIn: boolean, zoomNorm = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const out = this.getOutputBus(ctx);
    const clampedNorm = Math.max(0, Math.min(1, zoomNorm));

    // Subtle brass focus-ring micro click
    const click = ctx.createBufferSource();
    click.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950 + clampedNorm * 650, now);
    bp.Q.value = 3.2;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.038, now + 0.006);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    click.connect(bp);
    bp.connect(cGain);
    cGain.connect(out);
    click.start(now, Math.random() * 0.25, 0.045);

    // Delicate optical celestial chime gliding with zoom direction
    const baseFreq = zoomIn ? 660 + clampedNorm * 420 : 940 - (1 - clampedNorm) * 340;
    const endFreq = zoomIn ? baseFreq * 1.24 : baseFreq * 0.80;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.13);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playBenchSit(sitDown: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const out = this.getOutputBus(ctx);

    // Soft snow-dusted wool cushion settle / cloth rustle
    const dur = sitDown ? 0.17 : 0.13;
    const rustle = ctx.createBufferSource();
    rustle.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(sitDown ? 680 : 940, now);
    lp.frequency.exponentialRampToValueAtTime(sitDown ? 260 : 520, now + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(sitDown ? 0.065 : 0.048, now + 0.022);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    rustle.connect(lp);
    lp.connect(nGain);
    nGain.connect(out);
    rustle.start(now, Math.random() * 0.25, dur + 0.02);

    // Subtle warm timber creak / settle thud
    const osc = ctx.createOscillator();
    const tGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sitDown ? 155 : 138, now + 0.01);
    osc.frequency.exponentialRampToValueAtTime(sitDown ? 92 : 225, now + (sitDown ? 0.14 : 0.1));
    tGain.gain.setValueAtTime(0.001, now + 0.01);
    tGain.gain.linearRampToValueAtTime(sitDown ? 0.052 : 0.036, now + 0.025);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + (sitDown ? 0.15 : 0.11));
    osc.connect(tGain);
    tGain.connect(out);
    osc.start(now + 0.01);
    osc.stop(now + 0.17);
  }

  public playCampfireWarm(start: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const out = this.getOutputBus(ctx);

    // Warm hearth whoosh + crackling embers
    const dur = start ? 0.34 : 0.2;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(start ? 420 : 680, now);
    bp.frequency.exponentialRampToValueAtTime(start ? 920 : 340, now + dur);
    bp.Q.value = 1.1;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(start ? 0.075 : 0.045, now + 0.05);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now, Math.random() * 0.2, dur + 0.03);

    if (start) {
      // Cozy dual hearth crackle pops
      for (let i = 0; i < 2; i++) {
        const pt = now + 0.06 + i * 0.095;
        const pop = ctx.createBufferSource();
        pop.buffer = this.getNoiseBuffer(ctx);
        const hbp = ctx.createBiquadFilter();
        hbp.type = 'bandpass';
        hbp.frequency.setValueAtTime(1950 + i * 480, pt);
        hbp.Q.value = 2.6;
        const pGain = ctx.createGain();
        pGain.gain.setValueAtTime(0.001, pt);
        pGain.gain.linearRampToValueAtTime(0.042, pt + 0.005);
        pGain.gain.exponentialRampToValueAtTime(0.001, pt + 0.045);
        pop.connect(hbp);
        hbp.connect(pGain);
        pGain.connect(out);
        pop.start(pt, Math.random() * 0.3, 0.055);
      }

      // Soft comforting golden hearth tone (C5 -> G5)
      const notes = [523.25, 783.99];
      notes.forEach((freq, idx) => {
        const t0 = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.03, t0 + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.34);
      });
    }
  }

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    osc.connect(gain);
    gain.connect(this.getOutputBus(ctx));
    osc.start(now);
    osc.stop(now + 0.024);
  }
}

export const roletaAudio = new RoletaAudioEngine();
