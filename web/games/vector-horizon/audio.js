var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
class RetroAudioEngine {
  constructor() {
    __publicField(this, "ctx", null);
    __publicField(this, "masterGain", null);
    __publicField(this, "dryGain", null);
    __publicField(this, "wetGain", null);
    __publicField(this, "convolver", null);
    __publicField(this, "muted", false);
    __publicField(this, "musicTimer", null);
    __publicField(this, "stepIndex", 0);
    __publicField(this, "noiseBuffer", null);
    __publicField(this, "shotNoteIndex", 0);
    __publicField(this, "musicEnabled", true);
  }
  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 14;
    compressor.ratio.value = 4;
    compressor.attack.value = 4e-3;
    compressor.release.value = 0.25;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.44;
    compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 0.85;
    this.dryGain.connect(compressor);
    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = this.createImpulseResponse(2.4, 2.8);
    this.wetGain = this.ctx.createGain();
    this.wetGain.gain.value = 0.56;
    this.convolver.connect(this.wetGain);
    this.wetGain.connect(compressor);
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleRate; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }
  createImpulseResponse(duration, decay) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.62 + raw * 0.38;
        channelData[i] = lp;
      }
    }
    return impulse;
  }
  connectAmbient(node, wetAmount = 0.7) {
    if (!this.dryGain || !this.convolver) return;
    node.connect(this.dryGain);
    if (wetAmount > 0) {
      if (wetAmount >= 0.99 || !this.ctx) {
        node.connect(this.convolver);
      } else {
        const send = this.ctx.createGain();
        send.gain.value = wetAmount;
        node.connect(send);
        send.connect(this.convolver);
      }
    }
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.44, this.ctx.currentTime, 0.04);
    }
  }
  isMuted() {
    return this.muted;
  }
  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (!enabled) this.stopMusic();
  }
  /** Suspend the AudioContext while the host has the tab hidden. */
  suspend() {
    if (this.ctx && this.ctx.state === "running") {
      void this.ctx.suspend();
    }
  }
  /** Resume the AudioContext after pause()/suspend(). */
  resumeContext() {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }
  /**
   * Exorcist-inspired tense ambient BGM:
   * Asymmetric 15/8 Tubular Bells / Hang Drum ostinato + Singing Bowl drone + Waterphone swells.
   */
  startMusic(stageIndex) {
    this.stopMusic();
    if (!this.musicEnabled) return;
    this.init();
    if (!this.ctx) return;
    const ostinatoSemitones = [0, 7, 0, 8, 0, 5, 7, 0, 10, 0, 7, 8, 0, 7, 3];
    const stageRoots = [164.81, 185, 146.83];
    const rootFreq = stageRoots[stageIndex % stageRoots.length];
    this.stepIndex = 0;
    const tickMusic = () => {
      if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const stepInBar = this.stepIndex % ostinatoSemitones.length;
      const barCount = Math.floor(this.stepIndex / ostinatoSemitones.length);
      const semi = ostinatoSemitones[stepInBar];
      const freq = rootFreq * Math.pow(2, semi / 12) * 2;
      this.triggerTubularBell(freq, now, stepInBar === 0 ? 0.11 : 0.08);
      if (stepInBar === 0) {
        const droneFreq = rootFreq * 0.5;
        this.triggerSingingBowl(droneFreq, now, 2.6, 0.12);
        const shadowRatio = barCount % 2 === 0 ? Math.pow(2, 1 / 12) : Math.pow(2, 6 / 12);
        this.triggerSingingBowl(droneFreq * shadowRatio, now + 0.15, 2.2, 0.05);
      }
      if (stepInBar === 6 && barCount % 2 === 1) {
        this.triggerWaterphone(rootFreq * 2.5, now, 1.9, 0.065);
      }
      this.stepIndex++;
    };
    this.musicTimer = window.setInterval(tickMusic, 185);
  }
  triggerTubularBell(freq, now, level) {
    if (!this.ctx) return;
    const ratios = [1, 2, 2.756];
    const gains = [1, 0.45, 0.18];
    const decays = [1.35, 0.7, 0.25];
    ratios.forEach((r, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 2 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq * r, now);
      g.gain.setValueAtTime(level * gains[idx], now);
      g.gain.exponentialRampToValueAtTime(5e-4, now + decays[idx]);
      osc.connect(g);
      this.connectAmbient(g, 0.85);
      osc.start(now);
      osc.stop(now + decays[idx] + 0.05);
    });
  }
  triggerSingingBowl(freq, now, duration, level) {
    if (!this.ctx) return;
    const partials = [
      { mult: 1, detune: 0, gain: 1 },
      { mult: 1, detune: 3.5, gain: 0.7 },
      { mult: 2.76, detune: 0, gain: 0.25 }
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * p.mult, now);
      osc.detune.setValueAtTime(p.detune, now);
      g.gain.setValueAtTime(8e-4, now);
      g.gain.linearRampToValueAtTime(level * p.gain, now + 0.35);
      g.gain.exponentialRampToValueAtTime(5e-4, now + duration);
      osc.connect(g);
      this.connectAmbient(g, 0.95);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }
  }
  triggerWaterphone(baseFreq, now, duration, level) {
    if (!this.ctx) return;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();
    oscA.type = "sine";
    oscB.type = "triangle";
    oscA.frequency.setValueAtTime(baseFreq, now);
    oscA.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + duration * 0.6);
    oscA.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + duration);
    oscB.frequency.setValueAtTime(baseFreq * 1.618, now);
    oscB.frequency.exponentialRampToValueAtTime(baseFreq * 1.92, now + duration);
    lfo.type = "sine";
    lfo.frequency.value = 5.8;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);
    g.gain.setValueAtTime(5e-4, now);
    g.gain.linearRampToValueAtTime(level, now + 0.38);
    g.gain.exponentialRampToValueAtTime(5e-4, now + duration);
    oscA.connect(g);
    oscB.connect(g);
    this.connectAmbient(g, 1);
    lfo.start(now);
    oscA.start(now);
    oscB.start(now);
    lfo.stop(now + duration + 0.05);
    oscA.stop(now + duration + 0.05);
    oscB.stop(now + duration + 0.05);
  }
  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
  /**
   * Hang Drum / Handpan resonant pulse for rapid shots
   */
  playLaser() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const scale = [329.63, 392, 440, 493.88, 587.33, 659.25];
    const pitch = scale[this.shotNoteIndex % scale.length];
    this.shotNoteIndex++;
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(210, now);
    thump.frequency.exponentialRampToValueAtTime(88, now + 0.055);
    thumpGain.gain.setValueAtTime(0.16, now);
    thumpGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.06);
    thump.connect(thumpGain);
    this.connectAmbient(thumpGain, 0.3);
    thump.start(now);
    thump.stop(now + 0.065);
    const fund = this.ctx.createOscillator();
    const oct = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    fund.type = "sine";
    fund.frequency.setValueAtTime(pitch, now);
    oct.type = "triangle";
    oct.frequency.setValueAtTime(pitch * 2, now);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(8e-4, now + 0.24);
    fund.connect(g);
    oct.connect(g);
    this.connectAmbient(g, 0.72);
    fund.start(now);
    oct.start(now);
    fund.stop(now + 0.25);
    oct.stop(now + 0.25);
  }
  /**
   * Tibetan Tingsha crystal bell ping on armor hit
   */
  playHitTick() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscA.type = "sine";
    oscB.type = "sine";
    oscA.frequency.setValueAtTime(1980, now);
    oscB.frequency.setValueAtTime(2005, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(8e-4, now + 0.14);
    oscA.connect(gain);
    oscB.connect(gain);
    this.connectAmbient(gain, 0.65);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.15);
    oscB.stop(now + 0.15);
  }
  /**
   * Singing bowl harmonic lock-on ping
   */
  playLockPing(lockCount) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98];
    const freq = notes[(lockCount - 1) % notes.length];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(8e-4, now + 0.35);
    osc.connect(gain);
    this.connectAmbient(gain, 0.85);
    osc.start(now);
    osc.stop(now + 0.36);
  }
  /**
   * Waterphone bowed glissando when launching homing volley
   */
  playHomingVolley() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.triggerWaterphone(587.33, now, 0.72, 0.15);
  }
  /**
   * Exhilarating ambient destruction: Singing Bowl / Bronze Gong + sub-bass boom + crystalline combo chime
   */
  playExplosion(large = false, combo = 1) {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const duration = large ? 0.95 : 0.45;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(large ? 1600 : 2200, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(large ? 0.28 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + duration);
    noise.connect(filter);
    filter.connect(gain);
    this.connectAmbient(gain, 0.75);
    noise.start(now);
    noise.stop(now + duration);
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(large ? 115 : 145, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + duration);
    subGain.gain.setValueAtTime(large ? 0.42 : 0.32, now);
    subGain.gain.exponentialRampToValueAtTime(1e-3, now + duration);
    sub.connect(subGain);
    this.connectAmbient(subGain, 0.35);
    sub.start(now);
    sub.stop(now + duration);
    const comboScale = [329.63, 392, 493.88, 587.33, 659.25, 783.99, 987.77, 1174.66];
    const bowlFreq = comboScale[Math.min(combo - 1, comboScale.length - 1)];
    this.triggerSingingBowl(bowlFreq * (large ? 0.5 : 1), now, large ? 1.4 : 0.85, large ? 0.16 : 0.13);
    this.triggerTubularBell(bowlFreq * 2, now + 0.015, 0.095);
  }
  /**
   * Colossal Boss Defeat Finale: Deep Temple Gong + Waterphone Sweep + Harmonic Chord
   */
  playBossFinale() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playExplosion(true, 8);
    this.triggerSingingBowl(82.41, now, 3.2, 0.26);
    this.triggerSingingBowl(123.47, now + 0.05, 2.8, 0.16);
    this.triggerWaterphone(493.88, now + 0.12, 2.4, 0.14);
  }
  playDamage() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.triggerWaterphone(220, now, 0.45, 0.22);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(58, now + 0.28);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.3);
    osc.connect(gain);
    this.connectAmbient(gain, 0.4);
    osc.start(now);
    osc.stop(now + 0.31);
  }
  playRingBoost() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [493.88, 659.25, 783.99, 987.77].forEach((freq, i) => {
      this.triggerTubularBell(freq, now + i * 0.06, 0.11);
    });
  }
  playHeart() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
      this.triggerTubularBell(freq, now + i * 0.05, 0.12);
    });
  }
  playBarrelRoll() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.triggerWaterphone(329.63, now, 0.38, 0.12);
  }
  playStageClear() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [329.63, 493.88, 659.25, 783.99, 987.77];
    chord.forEach((freq, idx) => {
      this.triggerTubularBell(freq, now + idx * 0.12, 0.14);
    });
  }
  dispose() {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
export {
  RetroAudioEngine
};
