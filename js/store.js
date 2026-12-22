// Progresso e ajustes. Guarda no aparelho e, quando a hospedagem permite, também na base do artifact.
const KEY = 'reta-final-1', PATH = 'saves/main';
const DEFAULTS = { team: { formula: 0, moto: 3 }, helmet: 0, track: { formula: 'baia', moto: 'enseada' }, level: 4, laps: 3, tyre: 1, wear: true, rev: false, cr: 200, xp: 0, parts: { formula: {}, moto: {} }, adapt: 0.2, medals: 0, radio: 'texto', rumble: 1, dead: 0.1, curve: 1, glyphs: 'auto', pads: {}, nick: '', room: null, sound: 1, auto: false, assist: 1, brake: false, abs: true, tc: true, pedals: 'graded', sens: 1, music: 0.6, mode: 'race', wet: false, guide: true, control: 'drag', quality: 'auto', cam: 0, best: {}, wins: {}, champ: null, seen: false, at: 0, v: 1, hud: { land: {}, port: {} }, stars: {}, daily: { day: 0, n: 0 }, stats: { races: 0, wins: 0, km: 0, passes: 0, crashes: 0 } };

export const save = structuredClone(DEFAULTS);
const merge = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(DEFAULTS)) if (o[k] !== undefined && (DEFAULTS[k] === null || typeof o[k] === typeof DEFAULTS[k])) save[k] = o[k]; };
try { merge(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { /* sem armazenamento: segue com o padrão */ }

// a versão 2 trouxe o pedal do acelerador: quem vinha da 1 passa a usá-lo, e ainda pode desligar em Ajustes
const grow = () => { if (save.v < 2) { save.v = 2; save.auto = false; save.seen = false; } }; grow();

let db = null, timer = 0, busy = false, dirty = false;
export function persist() {
  save.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* cheio ou bloqueado */ }
  dirty = true; clearTimeout(timer); timer = setTimeout(push, 1200);
}
async function push() {
  if (!db || busy || !dirty) return; busy = true; dirty = false;
  try { await db.doc(PATH).set(JSON.parse(JSON.stringify(save))); } catch { /* fica salvo no aparelho */ }
  busy = false; if (dirty) timer = setTimeout(push, 1500);
}
// Traz o que foi salvo em outro aparelho; recordes se somam, o resto vale o mais recente.
export async function connect(changed) {
  try {
    db = await window.claude?.use?.('db'); if (!db) return;
    const s = await db.doc(PATH).get(); if (s.metadata?.fromCache && !s.exists) return;
    if (s.exists) {
      const r = JSON.parse(JSON.stringify(s.data())), best = { ...save.best }, wins = { ...save.wins };
      for (const [k, v] of Object.entries(r.best || {})) if (typeof v === 'number') best[k] = Math.min(v, best[k] ?? Infinity);
      for (const [k, v] of Object.entries(r.wins || {})) if (typeof v === 'number') wins[k] = Math.max(v, wins[k] ?? 0);
      const stars = { ...save.stars }; for (const [k, v] of Object.entries(r.stars || {})) if (Number.isInteger(v)) stars[k] = (stars[k] || 0) | (v & 7);
      if ((r.at || 0) > save.at) { merge({ v: 1, ...r }); grow(); } save.best = best; save.wins = wins; save.stars = stars; changed();
    }
    if (dirty) push();
  } catch { db = null; }
}
