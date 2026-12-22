// Carreira: nível do piloto, créditos, peças da oficina, medalhas do relógio e rivais que se ajustam a você.
import { SPECS, LEVELS } from './data.js';
import { MISSIONS } from './missions.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MAXP = 5, COST = [200, 400, 700, 1100, 1600];
export const PARTS_ = {
  engine: ['Motor', 'Mais força e velocidade final'], grip: ['Asas e suspensão', 'Curva mais rápida'], brakes: ['Freios', 'Freia mais tarde'], turbo: ['Turbo', 'Dura mais e empurra mais'],
};
export function tuned(cat, parts = {}) {
  const S = SPECS[cat], k = (p) => clamp(parts[p] || 0, 0, MAXP), e = k('engine'), g = k('grip'), b = k('brakes'), t = k('turbo');
  return { ...S, power: S.power * (1 + 0.018 * e), vmax: S.vmax * (1 + 0.005 * e), a0: S.a0 * (1 + 0.008 * e), lat: S.lat * (1 + 0.01 * g), brake: S.brake * (1 + 0.02 * b), turbo: S.turbo + 0.012 * t, tank: 5.5 * (1 + 0.08 * t) };
}
export const partsOf = (save, cat) => save.parts[cat] || (save.parts[cat] = {});
export function buy(save, cat, part) { const P = partsOf(save, cat), n = P[part] || 0; if (n >= MAXP || save.cr < COST[n]) return false; save.cr -= COST[n]; P[part] = n + 1; return true; }

// Nível: cada um pede um pouco mais que o anterior.
export const needFor = (n) => 500 + (n - 1) * 250;
export function levelOf(xp) { let n = 1, left = xp; while (left >= needFor(n) && n < 99) { left -= needFor(n); n++; } return { n, left, need: needFor(n) }; }
export function pay(save, race, { pos, trial, elim, mission, laps, field, level }) {
  const was = levelOf(save.xp).n, score = race.sk.total, tough = [1, 1.2, 1.4, 1.65, 1.2][level] ?? 1, km = (laps * race.track.L) / 1000;
  const place = trial ? 0 : Math.round((field - pos) * (elim ? 16 : 7 * Math.sqrt(laps)) * tough), cr = Math.round((40 + (elim ? 40 : km * 8) + place + score * 0.06 + (mission ? 60 : 0)) / 5) * 5;
  save.xp += Math.round(score * 0.15 + cr * 0.5); const now = levelOf(save.xp).n, gift = (now - was) * 150; save.cr += cr + gift;
  return { cr, gift, score, up: now > was ? now : 0 };
}

// Rivais adaptáveis: apertam quando você ganha e aliviam quando você sofre.
export const ADAPT = 4;
export const rivals = (save, i) => (i === ADAPT ? { ...LEVELS[ADAPT], base: 0.79 + 0.2 * save.adapt } : LEVELS[i]);
export function adapt(save, pos, field) { const k = (pos - 1) / Math.max(1, field - 1), d = pos === 1 ? 0.07 : k < 0.25 ? 0.03 : k < 0.5 ? 0 : k < 0.75 ? -0.03 : -0.06; save.adapt = +clamp(save.adapt + d, 0, 1).toFixed(3); }

// Medalhas: partem dos tempos das missões de relógio e se ajustam a chuva e sentido pelo tempo ideal da pista.
export const MEDALS = [['bronze', 'Bronze'], ['prata', 'Prata'], ['ouro', 'Ouro'], ['mestre', 'Mestre']];
export const ideal = (T) => { let t = 0; for (let i = 0; i < T.n; i++) t += T.step / T.prof[i]; return t; };
export function medalTimes(id, T, T0) { const m = MISSIONS.find((q) => q.trial && q.track === id), b = m.goals.map((g) => g.a[0]), k = T === T0 ? 1 : ideal(T) / ideal(T0); return [...b, b[2] * 0.957].map((t) => Math.ceil(t * k * 10) / 10); }
export const medalFor = (best, times) => (best ? times.filter((t) => best <= t).length : 0);
