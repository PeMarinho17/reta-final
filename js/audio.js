// Som sintetizado: motores, vento, pneus, batidas, largada e torcida. Nenhum arquivo de áudio.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Sound {
  constructor() { this.ctx = null; this.vol = 1; this.on = false; this.last = {}; }

  // Precisa vir de um toque: o iPad só libera áudio assim.
  unlock() {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!this.ctx) { try { this.ctx = new A({ latencyHint: 'interactive' }); this.setup(); } catch { this.ctx = null; return; } }
    if (this.ctx.state !== 'running' && !this.held) this.ctx.resume().catch(() => {});
  }
  hold(on) { this.held = on; if (!this.ctx) return; (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
  volume(v) { this.vol = v; if (this.ctx) this.bus.gain.setTargetAtTime(v * 0.8, this.ctx.currentTime, 0.05); }

  setup() {
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = 1;
    const lim = this.lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.16;
    this.bus = c.createGain(); this.bus.gain.value = 0.8 * this.vol; this.bus.connect(lim); lim.connect(this.master); this.master.connect(c.destination);
    this.world = c.createGain(); this.world.gain.value = 0; this.world.connect(this.bus);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = b; } this.noise = n;
    this.loops = { formula: Sound.engine(c, 'formula'), moto: Sound.engine(c, 'moto') };
    this.wind = this.hiss('bandpass', 700, 0.6); this.tyre = this.hiss('bandpass', 1500, 5); this.rough = this.hiss('lowpass', 260, 0.8); this.rain = this.hiss('highpass', 2600, 0.4); this.crowd = this.hiss('bandpass', 900, 0.9);
    this.me = this.motor(0); this.foes = [this.motor(), this.motor()];
  }

  // Um ciclo longo de explosões com pequenas irregularidades; a rotação muda só a velocidade de leitura.
  static engine(ctx, cat) {
    const sr = ctx.sampleRate, f0 = cat === 'moto' ? 100 : 120, cycles = 48, per = Math.round(sr / f0), buf = ctx.createBuffer(1, per * cycles, sr), d = buf.getChannelData(0), L = d.length;
    const H = cat === 'moto' ? [[0.5, 0.42], [1, 1], [1.5, 0.3], [2, 0.62], [3, 0.44], [4, 0.36], [5, 0.2], [6, 0.17], [8, 0.1], [11, 0.05]] : [[0.5, 0.2], [1, 0.9], [1.5, 0.16], [2, 0.72], [3, 0.6], [4, 0.36], [5, 0.33], [6, 0.24], [7, 0.16], [9, 0.12], [12, 0.07]];
    const ph = H.map((_, i) => i * 1.9), amp = Array.from({ length: cycles }, () => 0.88 + Math.random() * 0.24); let mx = 0;
    for (let i = 0; i < L; i++) { const t = i / per, k = Math.floor(t), e = amp[k] + (amp[(k + 1) % cycles] - amp[k]) * (t - k); let v = 0; for (let j = 0; j < H.length; j++) v += Math.sin(t * 6.283185 * H[j][0] + ph[j]) * H[j][1]; v = Math.tanh(v * e * 0.8); d[i] = v; mx = Math.max(mx, Math.abs(v)); }
    for (let i = 0; i < L; i++) d[i] /= mx; return buf;
  }
  motor() {
    const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.8; f.connect(g); g.connect(p); p.connect(this.world); return { g, f, p, src: null };
  }
  hiss(type, freq, q) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.world); s.start(0, Math.random()); return { f, g }; }

  start(cat, theme) {
    if (!this.ctx) return; this.stop(); this.cat = cat; this.theme = theme; this.on = true;
    for (const m of [this.me, ...this.foes]) { m.src = this.ctx.createBufferSource(); m.src.buffer = this.loops[cat]; m.src.loop = true; m.src.connect(m.f); m.src.start(0, Math.random() * 0.3); }
    this.world.gain.setTargetAtTime(1, this.ctx.currentTime, 0.15);
  }
  stop() { this.on = false; if (!this.ctx) return; const t = this.ctx.currentTime; this.world.gain.cancelScheduledValues(t); this.world.gain.setTargetAtTime(0, t, 0.06); for (const m of [this.me, ...this.foes]) if (m.src) { try { m.src.stop(t + 0.3); } catch { /* já parou */ } m.src = null; } }
  mute(on) { if (this.ctx) this.world.gain.setTargetAtTime(on || !this.on ? 0 : 1, this.ctx.currentTime, 0.05); }

  update(me, cars, crowd) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), top = this.cat === 'moto' ? 3.9 : 4.4, v = me.v / 92;
    if (this.me.src) { set(this.me.src.playbackRate, 0.5 + me.rpm * (top - 0.5), 0.03); set(this.me.f.frequency, 700 + me.thr * 3600 + me.rpm * 2600); set(this.me.g.gain, me.crash > 0 ? 0.03 : 0.13 + me.thr * 0.15 + (me.turbo ? 0.04 : 0)); }
    const near = cars.filter((c) => c !== me).map((c) => ({ c, d: Math.hypot(c.x - me.x, c.z - me.z) })).sort((a, b) => a.d - b.d);
    this.foes.forEach((m, i) => { const q = near[i]; if (!m.src || !q) return; const side = ((q.c.x - me.x) * -Math.cos(me.th) + (q.c.z - me.z) * Math.sin(me.th)) / 9, dop = clamp((me.v - q.c.v) / 340, -0.12, 0.12) * (q.c.prog > me.prog ? 1 : -1); set(m.src.playbackRate, (0.5 + q.c.rpm * (top - 0.5)) * (1.03 + i * 0.04 + dop), 0.05); set(m.f.frequency, 500 + 3200 * Math.exp(-q.d / 26)); set(m.g.gain, 0.17 * Math.exp(-q.d / 20)); if (m.p.pan) set(m.p.pan, clamp(side, -0.85, 0.85)); });
    set(this.wind.g.gain, v * v * 0.3); set(this.wind.f.frequency, 380 + v * 1100);
    const slide = me.surf !== 'off' ? clamp((Math.abs(me.slip) - 2.4) / 4, 0, 1) + clamp(Math.max(me.lock, me.spin * 0.8) * (me.v > 5 ? 1 : 0), 0, 1) * 0.8 + (me.abs > 0 ? 0.12 : 0) + clamp((me.use - 0.93) * 4, 0, 0.25) : 0;
    set(this.tyre.g.gain, slide * (this.theme.wet ? 0.12 : 0.34)); set(this.tyre.f.frequency, 1150 + v * 700);
    set(this.rough.g.gain, me.v > 4 ? (me.surf === 'off' ? 0.9 : me.surf === 'kerb' ? 0.8 : 0) : 0); set(this.rough.f.frequency, me.surf === 'kerb' ? 170 : 380);
    set(this.rain.g.gain, this.theme.rain ? 0.05 + v * 0.05 : 0); set(this.crowd.g.gain, crowd * 0.2, 0.3);
  }

  tone(f, dur, { type = 'square', g = 0.12, to = f, at = 0 } = {}) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(a); a.connect(this.bus); o.start(t); o.stop(t + dur + 0.02); }
  burst(freq, dur, g, q = 0.8) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.2, t + dur); f.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(a); a.connect(this.bus); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  every(key, ms) { const n = performance.now(); if (n - (this.last[key] || -1e9) < ms) return false; this.last[key] = n; return true; }

  back() { this.tone(900, 0.5, { type: 'sawtooth', g: 0.08, to: 160 }); this.burst(2400, 0.4, 0.2); }
  tap() { this.tone(620, 0.05, { type: 'triangle', g: 0.09, to: 820 }); }
  light() { this.tone(440, 0.22, { g: 0.09 }); }
  go() { this.tone(880, 0.7, { g: 0.11 }); }
  skill(n) { const f = 740 * 2 ** (Math.min(n - 1, 9) / 12); this.tone(f, 0.09, { type: 'triangle', g: 0.09 }); this.tone(f * 1.5, 0.12, { type: 'triangle', g: 0.08, at: 0.06 }); }
  wing() { this.burst(5200, 0.22, 0.16, 2); this.tone(1200, 0.08, { type: 'sine', g: 0.07, to: 1700 }); }
  gear(up) { this.burst(up ? 2600 : 1500, 0.07, up ? 0.3 : 0.2); }
  hit(k) { if (!this.every('hit', 130)) return; this.burst(500 + k * 60, 0.22 + Math.min(0.4, k * 0.02), clamp(0.15 + k * 0.045, 0, 0.95)); if (k > 5) this.tone(90, 0.25, { type: 'sine', g: 0.3, to: 38 }); }
  scrape() { if (this.every('scrape', 90)) this.burst(3200, 0.1, 0.13, 3); }
  chime(good) { (good ? [660, 880, 1320] : [660, 660]).forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', g: 0.15, at: i * 0.09 })); }
  finish(win) { (win ? [523, 659, 784, 1047, 784, 1047] : [523, 659, 784]).forEach((f, i) => { this.tone(f, 0.3, { type: 'triangle', g: 0.17, at: i * 0.13 }); this.tone(f / 2, 0.3, { type: 'square', g: 0.04, at: i * 0.13 }); }); }
}
