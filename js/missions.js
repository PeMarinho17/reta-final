// Missões: cada uma tem um objetivo principal (1ª estrela) e dois extras.
import { TRACKS } from './data.js';
import { mulberry } from './sim.js';
import { clock } from './hud.js';

// Testes de objetivo. m = piloto, s = estatísticas, r = corrida.
const T = {
  place: (n) => ({ t: n === 1 ? 'Vença a corrida' : `Chegue em ${n}º ou melhor`, ok: (r, m) => m.pos <= n }),
  passes: (n) => ({ t: `Faça ${n} ultrapassagens`, ok: (r, m, s) => s.passes >= n, now: (r, m, s) => `${Math.min(n, s.passes)} de ${n}` }),
  clean: () => ({ t: 'Não encoste em ninguém', ok: (r, m, s) => s.touch === 0, lost: (r, m, s) => s.touch > 0 }),
  road: (n = 0.4) => ({ t: 'Não saia da pista', ok: (r, m, s) => s.off < n && !s.crash, lost: (r, m, s) => s.off >= n || s.crash > 0 }),
  wall: () => ({ t: 'Não bata no muro', ok: (r, m, s) => !s.wall && !s.crash, lost: (r, m, s) => s.wall > 0 || s.crash > 0 }),
  noTurbo: () => ({ t: 'Não use o turbo', ok: (r, m, s) => s.turbo < 0.15, lost: (r, m, s) => s.turbo >= 0.15 }),
  noRewind: () => ({ t: 'Não rebobine', ok: (r, m, s) => !s.rewind, lost: (r, m, s) => s.rewind > 0 }),
  best: (t) => ({ t: `Faça uma volta em ${clock(t, 1)}`, ok: (r, m) => m.best <= t, now: (r, m) => (Number.isFinite(m.best) ? clock(m.best, 1) : '') }),
  speed: (k) => ({ t: `Passe de ${k} km/h`, ok: (r, m, s) => s.top * 3.6 >= k, now: (r, m, s) => `${Math.round(s.top * 3.6)} km/h` }),
  draft: (n) => ({ t: `Fique ${n} s no vácuo`, ok: (r, m, s) => s.draft >= n, now: (r, m, s) => `${Math.min(n, s.draft).toFixed(0)} de ${n} s` }),
  lead: (n) => ({ t: `Lidere por ${n} s`, ok: (r, m, s) => s.led >= n, now: (r, m, s) => `${Math.min(n, s.led).toFixed(0)} de ${n} s` }),
};
const G = (kind, ...a) => ({ kind, a });
const M = (id, name, track, o, ...goals) => ({ id, name, track, laps: 2, level: 0, slot: 9, field: 12, wet: false, ...o, goals });

export const MISSIONS = [
  M('f1', 'Primeira largada', 'baia', {}, G('place', 6), G('place', 3), G('wall')),
  M('f2', 'Volta lançada', 'baia', { trial: true, laps: 3 }, G('best', 80), G('best', 75), G('best', 71.5)),
  M('f3', 'Mão leve na chuva', 'serra', {}, G('place', 5), G('road'), G('clean')),
  M('f4', 'De trás para a frente', 'neon', { slot: 11 }, G('passes', 6), G('place', 3), G('wall')),
  M('f5', 'Mano a mano', 'baia', { field: 2, slot: 1, level: 1 }, G('place', 1), G('clean'), G('noTurbo')),
  M('f6', 'Reta final', 'neon', { level: 1 }, G('speed', 305), G('draft', 8), G('place', 3)),
  M('f7', 'Porto alagado', 'neon', { wet: true, level: 1 }, G('place', 4), G('wall'), G('place', 1)),
  M('f8', 'Relógio molhado', 'serra', { trial: true, laps: 3 }, G('best', 88), G('best', 82), G('best', 78)),
  M('f9', 'Sem turbo', 'serra', { level: 1 }, G('noTurbo'), G('place', 5), G('place', 2)),
  M('f10', 'Tempestade na orla', 'baia', { wet: true, level: 1, laps: 3 }, G('place', 3), G('road'), G('lead', 60)),
  M('f11', 'Limite do Néon', 'neon', { trial: true, laps: 3 }, G('best', 85), G('best', 81), G('best', 77.5)),
  M('f12', 'O grande prêmio', 'neon', { level: 2, laps: 5, slot: 11 }, G('place', 5), G('place', 1), G('noRewind')),
  M('m1', 'Joelho no chão', 'enseada', {}, G('place', 6), G('place', 3), G('road')),
  M('m2', 'Volta de apresentação', 'enseada', { trial: true, laps: 3 }, G('best', 79), G('best', 73.5), G('best', 69)),
  M('m3', 'Vácuo no deserto', 'dunas', {}, G('draft', 6), G('speed', 310), G('place', 3)),
  M('m4', 'Escalada', 'pico', { slot: 11 }, G('passes', 6), G('road'), G('place', 2)),
  M('m5', 'Duelo na neve', 'pico', { field: 2, slot: 1, level: 1 }, G('place', 1), G('road'), G('noTurbo')),
  M('m6', 'Sem encostar', 'enseada', { level: 1 }, G('place', 6), G('clean'), G('place', 1)),
  M('m7', 'Chuva no litoral', 'enseada', { wet: true, level: 1 }, G('place', 5), G('road'), G('place', 1)),
  M('m8', 'Contra o vento', 'dunas', { trial: true, laps: 3 }, G('best', 96), G('best', 90), G('best', 85)),
  M('m9', 'Só no braço', 'dunas', { level: 1 }, G('noTurbo'), G('place', 5), G('place', 2)),
  M('m10', 'Ponta a ponta', 'enseada', { slot: 0, level: 1, laps: 3 }, G('place', 1), G('lead', 120), G('clean')),
  M('m11', 'Pico contra o relógio', 'pico', { trial: true, laps: 3 }, G('best', 97), G('best', 90.5), G('best', 85.5)),
  M('m12', 'O rei da montanha', 'pico', { level: 2, laps: 5, slot: 11 }, G('place', 5), G('place', 1), G('noRewind')),
];
export const goalsOf = (m) => m.goals.map((g) => T[g.kind](...g.a));
export const catOf = (m) => TRACKS.find((t) => t.id === m.track).cat;
export const missionsOf = (cat) => MISSIONS.filter((m) => catOf(m) === cat);
export const starsOf = (n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1); // guardadas como bits, para somar entre tentativas
export const total = (save) => MISSIONS.reduce((a, m) => a + starsOf(save.stars[m.id] || 0), 0);
// Abre três missões por vez: cumprir uma libera a próxima.
export const open = (save, cat, i) => missionsOf(cat).filter((m) => (save.stars[m.id] || 0) & 1).length + 3 > i;
export const judge = (m, race) => goalsOf(m).reduce((a, g, i) => a | (g.ok(race, race.me, race.stats) ? 1 << i : 0), 0);

export const today = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
export const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return today(d); };
export function daily(cat, day = today()) {
  const r = mulberry(day * 7 + (cat === 'moto' ? 3 : 1)), pick = (a) => a[Math.floor(r() * a.length)], L = TRACKS.filter((t) => t.cat === cat), t = pick(L);
  return M('dia', 'Desafio do dia', t.id, { laps: 2, slot: 6 + Math.floor(r() * 6), level: pick([0, 1, 1]), wet: r() < 0.35 }, pick([G('place', 3), G('place', 4), G('passes', 5)]), pick([G('clean'), G('noTurbo'), G('noRewind')]), G('place', 1));
}

// Prêmios por total de estrelas. at: estrelas; team / helmet: índice que se abre.
export const PRIZES = [{ at: 6, helmet: 7, name: 'Capacete Aurora' }, { at: 12, team: 6, name: 'Pintura Aurora' }, { at: 20, helmet: 8, name: 'Capacete Cobre' }, { at: 30, team: 7, name: 'Pintura Mata' }, { at: 42, helmet: 9, name: 'Capacete Ouro' }, { at: 54, team: 8, name: 'Pintura Ouro' }];
export const prizeFor = (kind, i) => PRIZES.find((p) => p[kind] === i);
