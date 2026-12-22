// Pilotagem que vale ponto: cada manobra soma na sequência; bater ou sair da pista joga a sequência fora.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SKILLS = {
  start: ['Largada perfeita', 150], start2: ['Boa largada', 60], pass: ['Ultrapassagem limpa', 80], close: ['Raspão', 130], sling: ['Estilingue', 120],
  corner: ['Curva perfeita', 90], corner2: ['Boa curva', 35], lap: ['Volta limpa', 200], wheel: ['Empinada', 70], rival: ['Rival superado', 150],
};
export const HOLD = 7; // segundos para emendar a próxima manobra

// Trechos de curva da pista, já juntando os que estão colados.
export function cornersOf(T) {
  if (T.corners) return T.corners;
  const out = []; let a = -1;
  for (let i = 0; i <= T.n; i++) { const on = i < T.n && Math.abs(T.curv[i]) > 0.0065; if (on && a < 0) a = i; if (!on && a >= 0) { const l = out[out.length - 1]; if (l && a - l[1] < 5) l[1] = i; else out.push([a, i]); a = -1; } }
  return (T.corners = out.filter(([p, q]) => q - p > 7).map(([p, q]) => [p * T.step, q * T.step]));
}
export const fresh = () => ({ total: 0, run: 0, n: 0, left: 0, best: 0, count: {}, tow: 0, towT: 0, corner: -1, off: 0, v: 0, k: 0, bad: false, dirty: false, wheel: 0, seen: {} });
export const multiplier = (n) => Math.min(4, 1 + Math.max(0, n - 1) * 0.25);

export function award(race, key) {
  const s = race.sk, [name, pts] = SKILLS[key]; s.n++; s.run += pts; s.left = HOLD; s.count[key] = (s.count[key] || 0) + 1;
  race.me.energy = clamp(race.me.energy + 0.035, 0, 1); race.emit('skill', { key, name, pts, n: s.n, run: s.run });
}
export function bank(race) { const s = race.sk; if (!s.run) return; const v = Math.round(s.run * multiplier(s.n)); s.total += v; s.best = Math.max(s.best, v); race.emit('bank', { v, n: s.n }); s.run = s.n = s.left = 0; }
export function lose(race) { const s = race.sk; s.bad = s.dirty = true; if (!s.run) return; race.emit('lost', { n: s.n }); s.run = s.n = s.left = 0; }

export function watch(race, h) {
  const s = race.sk, m = race.me, T = race.track; if (m.done) return;
  if (s.left > 0 && (s.left -= h) <= 0) bank(race);
  if (m.surf === 'off' || m.crash > 0) { s.off += h; if (s.off > 0.25) lose(race); } else s.off = 0;
  if (m.draft > 0.45) { s.tow += h; s.towT = 2.2; } else if ((s.towT -= h) <= 0) s.tow = 0;
  // ultrapassagens: quem estava à frente e ficou para trás
  for (const o of race.cars) {
    if (o === m || o.done || o.out) continue; const gap = o.prog - m.prog, q = s.seen[o.id] || [gap, -99];
    if (q[0] > 0 && gap <= 0 && q[0] < 20 && !o.crash && m.crash <= 0 && race.time - q[1] > 12 && race.time > 1.5) {
      q[1] = race.time; const room = Math.abs(o.d - m.d) - race.S.wid, clean = race.time - (race.lastTouch ?? -9) > 0.8;
      if (clean) { award(race, s.tow > 1.2 ? 'sling' : room < 0.75 && m.v > 30 ? 'close' : 'pass'); if (o === race.rival && !race.rivalDone) { race.rivalDone = true; award(race, 'rival'); } if (s.tow > 1.2) m.energy = clamp(m.energy + 0.1, 0, 1); s.tow = 0; }
    }
    q[0] = gap; s.seen[o.id] = q;
  }
  // curvas: perto da linha ideal e no ritmo certo do começo ao fim
  const C = cornersOf(T), p = ((m.prog % T.L) + T.L) % T.L, i = m.prog > 0 ? C.findIndex(([a, b]) => p >= a && p <= b) : -1;
  if (i !== s.corner) { if (s.corner >= 0 && s.k > 0.5 && !s.bad) { const v = s.v / s.k; if (v > 0.955) award(race, 'corner'); else if (v > 0.905) award(race, 'corner2'); } s.corner = i; s.v = s.k = 0; s.bad = false; }
  if (i >= 0) { s.k += h; s.v += h * Math.min(1.05, m.v / T.sample(T.prof, m.prog)) * (1 - 0.03 * Math.max(0, Math.abs(m.d - T.sample(T.line, m.prog)) - 1.6)); }
  if (race.cat === 'moto') { if (m.wheelie > 0.6) { s.wheel += h; if (s.wheel > 1) { award(race, 'wheel'); s.wheel = -3; } } else s.wheel = Math.min(0, s.wheel + h); }
}
export function lapped(race) { if (!race.sk.dirty) award(race, 'lap'); race.sk.dirty = false; }
