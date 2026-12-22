// Fantasma do contra o relógio: grava a volta, guarda a melhor no aparelho e a reproduz.
const KEY = 'reta-final-ghost-', HZ = 10;
export class Ghost {
  constructor(key, T) {
    this.key = KEY + key; this.T = T; this.cur = []; this.lap = 0; this.best = null; this.i = 0;
    try { const o = JSON.parse(localStorage.getItem(this.key) || 'null'); if (o && o.L === Math.round(T.L) && Array.isArray(o.s) && o.s.length > 9) this.best = o; } catch { /* sem armazenamento */ }
  }
  record(race) {
    const c = race.me; if (c.lap < 1 || c.done) return; if (c.lap !== this.lap) { this.lap = c.lap; this.cur = []; this.i = 0; }
    const t = race.time - c.lapStart; while (this.cur.length / 3 <= t * HZ) this.cur.push(Math.round((c.prog - (c.lap - 1) * this.T.L) * 10), Math.round(c.d * 50), Math.round(Math.max(-2, Math.min(2, c.yaw)) * 100));
  }
  finish(time, tape) { if (this.best && this.best.t <= time) return false; this.best = { L: Math.round(this.T.L), t: +time.toFixed(3), s: tape }; try { localStorage.setItem(this.key, JSON.stringify(this.best)); } catch { /* cheio: vale só nesta sessão */ } return true; }
  // Onde o fantasma está no instante t da volta.
  at(t, out) {
    const s = this.best?.s; if (!s) return null; const n = s.length / 3 - 1, f = Math.min(n - 0.001, Math.max(0, t * HZ)), i = Math.floor(f), u = f - i, g = (k) => s[i * 3 + k] + (s[(i + 1) * 3 + k] - s[i * 3 + k]) * u;
    this.T.at(g(0) / 10, g(1) / 50, out); out.yaw = g(2) / 100; out.v = (s[(i + 1) * 3] - s[i * 3]) / 10 * HZ; out.end = t * HZ > n; return out;
  }
  // Diferença para o fantasma no mesmo ponto da pista: negativo é mais rápido.
  delta(race) {
    const s = this.best?.s, c = race.me; if (!s || c.lap < 1) return null; const p = (c.prog - (c.lap - 1) * this.T.L) * 10; if (p < 100) return null; const n = s.length / 3 - 1;
    while (this.i < n - 1 && s[(this.i + 1) * 3] < p) this.i++; const a = s[this.i * 3], b = s[(this.i + 1) * 3]; return race.time - c.lapStart - (this.i + (p - a) / Math.max(1, b - a)) / HZ;
  }
}
