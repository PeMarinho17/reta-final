// Replay: guarda a corrida inteira em poucos números e a reproduz com câmeras de transmissão.
const HZ = 12, N = 11, MAX = HZ * 600;
const lerp = (a, b, k) => a + (b - a) * k, turn = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 6.283185; while (d < -Math.PI) d += 6.283185; return a + d * k; };
export class Replay {
  constructor(race) { this.race = race; this.n = race.cars.length; this.f = []; this.t = []; this.at = 0; this.rate = 1; this.view = null; }
  record() {
    const r = this.race, now = r.time; while (this.t.length && this.t[this.t.length - 1] >= now) { this.t.pop(); this.f.pop(); } // rebobinou: joga fora o que deixou de existir
    if (this.t.length >= MAX || (this.t.length && now - this.t[this.t.length - 1] < 1 / HZ)) return; const a = new Float32Array(this.n * N);
    r.cars.forEach((c, i) => a.set([c.x, c.y, c.z, c.th, c.slope, c.v, c.yaw, c.steer, c.prog, c.d, (c.brk > 0.1 ? 1 : 0) + (c.turbo ? 2 : 0) + (c.crash > 0 ? 4 : 0) + (c.out ? 8 : 0)], i * N)); this.f.push(a); this.t.push(now);
  }
  get ok() { return this.t.length > HZ * 3; }
  get length() { return this.t[this.t.length - 1] - this.t[0]; }
  start() { this.at = 0; this.i = 0; this.rate = 1; this.view = { state: 'race', clock: 99, cars: this.race.cars.map((c) => ({ ...c, crash: 0, ghost: 0, slip: 0, lock: 0, spin: 0, wheelie: 0, draft: 0, thr: 1, use: 0, abs: 0, surf: 'road', done: false, rpm: 0.7, open: false })) }; this.view.me = this.view.cars[this.race.me.id]; this.step(0); }
  step(dt) {
    this.at += dt * this.rate; const T = this.t[0] + this.at; if (T >= this.t[this.t.length - 1]) return false; while (this.i < this.t.length - 2 && this.t[this.i + 1] <= T) this.i++;
    const a = this.f[this.i], b = this.f[this.i + 1], k = Math.max(0, Math.min(1, (T - this.t[this.i]) / (this.t[this.i + 1] - this.t[this.i])));
    this.view.cars.forEach((c, i) => { const o = i * N, far = Math.hypot(b[o] - a[o], b[o + 2] - a[o + 2]) > 14, q = far ? 0 : k, L = (j) => lerp(a[o + j], b[o + j], q), g = a[o + 10]; c.x = L(0); c.y = L(1); c.z = L(2); c.th = turn(a[o + 3], b[o + 3], q); c.slope = L(4); c.v = L(5); c.yaw = L(6); c.steer = L(7); c.prog = L(8); c.d = L(9); c.vx = Math.sin(c.th) * c.v; c.vz = Math.cos(c.th) * c.v; c.brk = g & 1; c.turbo = !!(g & 2); c.crash = g & 4 ? 1 : 0; c.out = g & 8; c.hint = Math.floor((((c.prog / this.race.track.step) % this.race.track.n) + this.race.track.n) % this.race.track.n); c.rpm = 0.45 + 0.5 * ((c.v / 14) % 1); });
    return true;
  }
}
// Câmera de beira de pista: uma a cada trecho, por fora da curva seguinte, sempre dentro do muro.
export function trackside(T, prog) {
  const gap = 150, k = Math.floor((prog + 25) / gap), s = k * gap + 62, o = T.at(s, 0, {}), out = T.curv[o.i] > 0 ? 1 : -1, side = Math.abs(T.curv[o.i]) < 0.002 ? (k % 2 ? 1 : -1) : out, wall = side > 0 ? T.wallR[o.i] : T.wallL[o.i], d = side * Math.min(wall - 0.7, T.half + 6);
  const p = T.at(s, d, {}); return { x: p.x, y: p.y + [1.1, 2.6, 4.4][((k % 3) + 3) % 3], z: p.z, k };
}
