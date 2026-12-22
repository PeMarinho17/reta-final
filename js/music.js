// Trilha original, sintetizada no aparelho: cada tema vira um trecho pronto que fica em laço.
// Notas em semitons a partir da tônica; '.' é silêncio. Cada compasso tem 16 passos.
const SONGS = {
  menu: { bpm: 104, root: 45, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x..x..x...x.x...', arp: 'x.x.x.x.x.x.x.x.', lead: ['', '', '12.......10...7...', ''], bars: 8, pad: 1, drive: 0.5 },
  formula: { bpm: 138, root: 45, chords: [[0, 3, 7, 12], [0, 3, 7, 12], [-4, 0, 3, 8], [-2, 2, 5, 10]], kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: 'x.xxx.xxx.xxx.xx', arp: 'xxxxxxxxxxxxxxxx', lead: ['12...12.15.14.12.10.', '7.....10.12.......', '8...8.12.10.8.7.', '5...7...10...14...'], bars: 16, pad: 0.6, drive: 1 },
  moto: { bpm: 152, root: 38, chords: [[0, 7, 12, 15], [3, 10, 15, 19], [-2, 5, 10, 14], [-4, 3, 8, 12]], kick: 'x.....x.x.x.....', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', bass: 'xxxxxxxxxxxxxxxx', arp: '..x..x..x..x..x.', lead: ['12..15..12..10..12.', '15......19..17..15.', '14..14..17..14..10.', '12...8...7...3....'], bars: 16, pad: 0.4, drive: 1.5 },
};
// "12...12." vira [12, null, null, null, 12, null...]: um número ocupa um passo
const steps = (t) => { const o = []; for (const m of t.matchAll(/(-?\d+)|\./g)) o.push(m[1] === undefined ? null : +m[1]); while (o.length < 16) o.push(null); return o.slice(0, 16); };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

// Um compasso de cada vez, e compasso repetido não é calculado de novo: leve o bastante para um telefone.
async function render(name) {
  const S = SONGS[name], st = 60 / S.bpm / 4, bar = st * 16, rate = 32000, n = Math.floor(bar * S.bars * rate), loop = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate }), out = [loop.getChannelData(0), loop.getChannelData(1)], done = new Map();
  for (let b = 0; b < S.bars; b++) {
    const key = [b % 4, b >= S.bars / 2, b % 8 === 7, b > 1].join(); if (!done.has(key)) done.set(key, await renderBar(name, S, st, b, bar + 1.5, rate));
    const buf = done.get(key), at = Math.floor(b * bar * rate); // a cauda invade o compasso seguinte; a do último volta para o primeiro
    for (let k = 0; k < 2; k++) { const a = buf.getChannelData(k), o = out[k]; for (let i = 0, j = at; i < a.length; i++) { o[j] += a[i]; if (++j === n) j = 0; } }
  }
  return loop;
}

async function renderBar(name, S, st, b, len, rate) {
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new O(2, Math.ceil(len * rate), rate);
  const out = c.createGain(); out.gain.value = 0.8; out.connect(c.destination);
  const duck = c.createGain(); duck.connect(out); // o bumbo abre espaço para si
  const echo = c.createDelay(1), fb = c.createGain(), eg = c.createGain(); echo.delayTime.value = st * 3; fb.gain.value = 0.34; eg.gain.value = 0.3; echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(duck);
  const nb = c.createBuffer(1, rate, rate), nd = nb.getChannelData(0); for (let i = 0; i < rate; i++) nd[i] = Math.random() * 2 - 1;
  const env = (g, t, a, v, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + d); };
  const osc = (type, f, t, d, v, { cut = 9000, end = cut, det = 0, pan = 0, wet = 0, a = 0.005 } = {}) => { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = type; o.frequency.value = f; o.detune.value = det; l.type = 'lowpass'; l.Q.value = 2; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(80, end), t + d); env(g, t, a, v, d); o.connect(l); l.connect(g); let e = g; if (pan && c.createStereoPanner) { e = c.createStereoPanner(); e.pan.value = pan; g.connect(e); } e.connect(duck); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(echo); } o.start(t); o.stop(t + d + 0.02); };
  const hiss = (t, d, v, type, f) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; q.type = type; q.frequency.value = f; env(g, t, 0.001, v, d); s.connect(q); q.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, d + 0.05); };
  {
    const ch = S.chords[b % 4], half = b >= S.bars / 2, last = b % 8 === 7, mel = steps(S.lead[b % 4] || '');
    if (S.pad) for (const [i, n] of ch.entries()) for (const det of [-9, 9]) osc('sawtooth', hz(S.root + 12 + n), 0, st * 16.5, 0.022 * S.pad, { cut: 500, end: 1500, det, pan: (i - 1.5) * 0.35, a: st * 2 });
    for (let i = 0; i < 16; i++) {
      const t = i * st;
      if (S.kick[i] === 'x' && !(last && i > 11)) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11); env(g, t, 0.002, 0.62, 0.24); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3); duck.gain.setValueAtTime(0.5, t); duck.gain.linearRampToValueAtTime(1, t + st * 1.8); }
      if (S.snare[i] === 'x' || (last && i > 11)) { hiss(t, 0.15, last && i > 11 ? 0.13 + (i - 12) * 0.03 : 0.24, 'highpass', 1500); osc('triangle', 190, t, 0.1, 0.16, { cut: 900 }); }
      if (S.hat[i] === 'x') hiss(t, i % 4 === 2 ? 0.075 : 0.032, i % 4 === 2 ? 0.075 : 0.045, 'highpass', 7500);
      if (S.bass[i] === 'x') { const n = S.root - 12 + ch[0] + (i % 8 === 7 ? 12 : 0); osc('sawtooth', hz(n + 12), t, st * 1.15, 0.15, { cut: 420 + 700 * S.drive, end: 180 }); osc('sine', hz(n), t, st * 1.2, 0.17); }
      if (S.arp[i] === 'x' && (b > 1 || name === 'menu')) osc('square', hz(S.root + 24 + ch[[0, 1, 2, 3, 2, 1][i % 6]]), t, st * 1.1, 0.03, { cut: half ? 3600 : 1900, end: 500, pan: i % 2 ? 0.4 : -0.4, wet: 0.5 });
      if (mel[i] !== null && (half || name === 'menu')) for (const det of [-7, 7]) osc(name === 'moto' ? 'sawtooth' : 'square', hz(S.root + 24 + mel[i]), t, st * 3.4, 0.045, { cut: 3200, end: 1100, det, wet: 0.7 });
    }
  }
  return c.startRendering();
}

export class Music {
  constructor() { this.vol = 0.6; this.want = null; this.low = 1; this.buf = new Map(); }
  attach(ctx, dest) { if (this.ctx) return; this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(dest); if (this.want) this.play(this.want); }
  volume(v) { const was = this.vol; this.vol = v; this.level(); if (v && !was && this.want) { const w = this.want; this.now = null; this.play(w); } if (!v) this.halt(); }
  level(k = 0.25) { if (this.ctx) this.gain.gain.setTargetAtTime(this.vol * this.low, this.ctx.currentTime, k); }
  duck(on) { this.low = on ? 0.3 : 1; this.level(); }
  halt() { const s = this.src; this.src = null; this.now = null; if (s) { try { s.stop(this.ctx.currentTime + 0.05); } catch { /* já parou */ } } }
  // Adianta o trabalho enquanto a pessoa ainda escolhe a pista.
  prepare(name) { if (!this.buf.has(name)) { if (this.buf.size > 1) this.buf.delete([...this.buf.keys()].find((k) => k !== 'menu')); const p = render(name); p.catch(() => this.buf.delete(name)); this.buf.set(name, p); } return this.buf.get(name); }
  async play(name) {
    this.want = name; if (!this.ctx || !this.vol || this.now === name) return; this.halt(); this.now = name;
    try { const b = await this.prepare(name); if (this.now !== name) return;
      const s = this.src = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.gain); s.start(this.ctx.currentTime + 0.05); this.low = 1; this.level(0.6);
    } catch { this.buf.delete(name); this.now = null; }
  }
  hurry(on) { if (this.src) this.src.playbackRate.setTargetAtTime(on ? 1.06 : 1, this.ctx.currentTime, 0.4); }
}
