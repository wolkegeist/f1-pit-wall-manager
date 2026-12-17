// Synthesised sound (no recorded samples): V6 hybrid engine, tyre squeal, wind, beeps.
export class Sound {
  constructor() { this.ctx = null; this.muted = localStorage.getItem("racer_mute") === "1"; this.vol = 0.5; }
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = (this.ctx = new C());
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol; this.master.connect(ctx.destination);
    // engine: two detuned saws + square sub through a low-pass
    this.eng = ctx.createGain(); this.eng.gain.value = 0;
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 900; this.lp.Q.value = 4;
    this.o1 = ctx.createOscillator(); this.o1.type = "sawtooth";
    this.o2 = ctx.createOscillator(); this.o2.type = "sawtooth"; this.o2.detune.value = 12;
    this.o3 = ctx.createOscillator(); this.o3.type = "square";
    const g3 = ctx.createGain(); g3.gain.value = 0.35;
    this.o1.connect(this.lp); this.o2.connect(this.lp); this.o3.connect(g3); g3.connect(this.lp);
    this.lp.connect(this.eng); this.eng.connect(this.master);
    [this.o1, this.o2, this.o3].forEach((o) => o.start());
    // noise source for squeal and wind
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const mkNoise = (type, f, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(fl); fl.connect(g); g.connect(this.master); src.start();
      return { g, fl };
    };
    this.squeal = mkNoise("bandpass", 1800, 9);
    this.wind = mkNoise("lowpass", 500, 0.5);
    // other cars (single ambient voice)
    this.amb = ctx.createGain(); this.amb.gain.value = 0;
    this.ao = ctx.createOscillator(); this.ao.type = "sawtooth";
    const alp = ctx.createBiquadFilter(); alp.type = "lowpass"; alp.frequency.value = 700;
    this.ao.connect(alp); alp.connect(this.amb); this.amb.connect(this.master); this.ao.start();
  }
  resume() { this.init(); if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); }
  setMuted(m) { this.muted = m; localStorage.setItem("racer_mute", m ? "1" : "0"); if (this.master) this.master.gain.value = m ? 0 : this.vol; }
  update(car, ambient) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = (car.rpm / 60) * 3; // V6: 3 firing pulses per rev
    this.o1.frequency.setTargetAtTime(f, t, 0.02);
    this.o2.frequency.setTargetAtTime(f * 2, t, 0.02);
    this.o3.frequency.setTargetAtTime(f / 2, t, 0.02);
    this.lp.frequency.setTargetAtTime(500 + car.throttle * 2600 + car.rpm * 0.08, t, 0.05);
    this.eng.gain.setTargetAtTime(0.06 + car.throttle * 0.12, t, 0.05);
    const slip = Math.min(1, Math.max(0, (Math.abs(car.slipF) + Math.abs(car.slipR)) * 3 - 0.25) + (car.lockF || car.lockR ? 0.6 : 0)) * (car.speed > 5 ? 1 : 0);
    this.squeal.g.gain.setTargetAtTime(slip * 0.12, t, 0.05);
    this.wind.g.gain.setTargetAtTime(Math.min(0.12, car.speed / 900), t, 0.1);
    if (ambient) {
      this.ao.frequency.setTargetAtTime((ambient.rpm / 60) * 3, t, 0.05);
      this.amb.gain.setTargetAtTime(Math.max(0, 0.05 - ambient.dist / 2000), t, 0.1);
    }
  }
  silence() { if (!this.ctx) return; const t = this.ctx.currentTime; for (const g of [this.eng.gain, this.squeal.g.gain, this.wind.g.gain, this.amb.gain]) g.setTargetAtTime(0, t, 0.05); }
  beep(freq = 880, dur = 0.18, vol = 0.25) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = freq; o.type = "sine"; g.gain.value = vol;
    g.gain.setTargetAtTime(0, this.ctx.currentTime + dur * 0.6, 0.03);
    o.connect(g); g.connect(this.master); o.start(); o.stop(this.ctx.currentTime + dur);
  }
  thump(v = 1) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = 70; o.type = "triangle"; g.gain.value = Math.min(0.6, 0.15 + v * 0.05);
    g.gain.setTargetAtTime(0, this.ctx.currentTime + 0.05, 0.06);
    o.connect(g); g.connect(this.master); o.start(); o.stop(this.ctx.currentTime + 0.35);
  }
}
