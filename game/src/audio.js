// All of Emberwick's sound is synthesised with WebAudio: soft plucked
// notes for pickups, a low thorn buzz for sprite stings, and a slow
// two-oscillator dusk pad underneath. No audio files, nothing to load.

export class GardenAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.padNodes = null;
  }

  /** Browsers only allow audio after a gesture; call from clicks/keys. */
  unlock() {
    if (this.context) {
      if (this.context.state === "suspended") this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.startDuskPad();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  startDuskPad() {
    const ctx = this.context;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    const low = ctx.createOscillator();
    low.type = "sine";
    low.frequency.value = 146.83; // D3
    const high = ctx.createOscillator();
    high.type = "triangle";
    high.frequency.value = 220; // A3
    const drift = ctx.createOscillator();
    drift.frequency.value = 0.07;
    const driftGain = ctx.createGain();
    driftGain.gain.value = 140;
    drift.connect(driftGain);
    driftGain.connect(filter.frequency);
    low.connect(filter);
    high.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    low.start();
    high.start();
    drift.start();
    this.padNodes = { low, high, drift, gain };
  }

  /** One plucked note with a quick decay, the garden's main voice. */
  pluck(frequency, { delay = 0, length = 0.35, volume = 0.22, type = "triangle" } = {}) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  footstep() {
    this.pluck(196 + Math.random() * 30, { length: 0.07, volume: 0.045, type: "sine" });
  }

  gem(combo = 0) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    this.pluck(scale[Math.min(combo, scale.length - 1)], { length: 0.3, volume: 0.18 });
  }

  keyFound() {
    [659.25, 783.99, 987.77, 1318.5].forEach((freq, i) =>
      this.pluck(freq, { delay: i * 0.09, length: 0.45, volume: 0.2 }),
    );
  }

  heartFound() {
    this.pluck(440, { length: 0.3, volume: 0.16, type: "sine" });
    this.pluck(659.25, { delay: 0.12, length: 0.4, volume: 0.16, type: "sine" });
  }

  sting() {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(233, start);
    osc.frequency.exponentialRampToValueAtTime(98, start + 0.28);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + 0.32);
  }

  gateLocked() {
    this.pluck(174.61, { length: 0.22, volume: 0.16, type: "square" });
    this.pluck(164.81, { delay: 0.14, length: 0.3, volume: 0.14, type: "square" });
  }

  gateOpen() {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
      this.pluck(freq, { delay: i * 0.11, length: 0.7, volume: 0.2 }),
    );
  }

  levelComplete() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((freq, i) =>
      this.pluck(freq, { delay: i * 0.13, length: 0.6, volume: 0.2 }),
    );
  }

  gameOver() {
    [392, 329.63, 261.63, 196].forEach((freq, i) =>
      this.pluck(freq, { delay: i * 0.22, length: 0.7, volume: 0.18, type: "sine" }),
    );
  }

  uiClick() {
    this.pluck(880, { length: 0.12, volume: 0.1 });
  }
}
