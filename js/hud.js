// Tudo que é texto e botão por cima da corrida.
import { TEAMS } from './data.js';
export const $ = (id) => document.getElementById(id);
export const clock = (t, dec = 3) => { if (!Number.isFinite(t)) return '–'; const u = 10 ** dec, k = Math.round(t * u), m = Math.floor(k / (60 * u)), s = (k - m * 60 * u) / u; return `${m}:${s.toFixed(dec).padStart(dec ? 3 + dec : 2, '0')}`; };
export const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function trackPath(T, w, h, pad) {
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < T.n; i++) { a = Math.min(a, T.px[i]); b = Math.max(b, T.px[i]); c = Math.min(c, T.pz[i]); d = Math.max(d, T.pz[i]); }
  const k = Math.min((w - pad * 2) / (b - a), (h - pad * 2) / (d - c)), ox = (w - (b - a) * k) / 2, oz = (h - (d - c) * k) / 2;
  return { at: (x, z) => [ox + (x - a) * k, oz + (z - c) * k] };
}

export class Hud {
  constructor() { this.txt = {}; this.t = 0; }
  set(id, v) { if (this.txt[id] !== v) { this.txt[id] = v; $(id).textContent = v; } }
  // Painel de mentira, só para o editor aberto pelo menu.
  sample(T) { const cv = $('map'), x = cv.getContext('2d'), m = trackPath(T, cv.width, cv.height, 14); x.clearRect(0, 0, cv.width, cv.height); x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = '#fff'; x.beginPath(); for (let i = 0; i < T.n; i += 3) x.lineTo(...m.at(T.px[i], T.pz[i])); x.closePath(); x.stroke();
    document.body.dataset.solo = '0'; $('goals').replaceChildren(); $('h-delta').textContent = ''; $('b-rewind').hidden = false; $('tower').replaceChildren(...[1, 2, 3, 4, 5].map((k) => { const e = node('li', { className: k === 3 ? 'me' : '' }, node('span', { textContent: String(k) }), node('i'), node('span', { textContent: k === 3 ? 'VOC' : 'RIV' }), node('em')); e.children[1].style.background = TEAMS[k].main; return e; })); }
  begin(race, game) {
    this.ghost = game.ghost?.tape; this.goals = game.goals; document.body.dataset.solo = race.cars.length < 2 ? '1' : '0'; this.redo = race.trial || !!race.elim; this.rw = null; $('b-rewind').hidden = !!race.net; $('b-rewind').firstChild.textContent = this.redo ? '↻' : '↺ '; $('b-rewind').setAttribute('aria-label', this.redo ? 'Recomeçar' : 'Rebobinar'); if (this.redo) $('h-rw').textContent = ''; this.comboT = this.radioT = 0; $('combo').className = $('radio').className = ''; $('h-wing').className = $('near-l').className = $('near-r').className = ''; $('near-l').className = $('near-r').className = 'near'; $('h-tyre').className = race.wear ? 'on' : ''; $('goals').replaceChildren(...(this.goals || []).map(() => node('li', {}, node('u', { textContent: '★' }), node('span'), node('em')))); $('h-delta').textContent = '';
    this.race = race; this.txt = {}; this.t = 9; this.best = null; this.toastT = this.hintT = 0; $('toast').classList.remove('on'); $('hint').classList.remove('on');
    const n = Math.min(7, race.cars.length); $('tower').replaceChildren(...Array.from({ length: n }, () => node('li', {}, node('span'), node('i'), node('span'), node('em')))); this.rows = [...$('tower').children];
    const c = $('map'), T = race.track; this.m = trackPath(T, c.width, c.height, 14); const b = this.base = document.createElement('canvas'); b.width = c.width; b.height = c.height; const x = b.getContext('2d');
    x.lineJoin = 'round'; for (const [w, s] of [[13, 'rgba(18,19,23,.75)'], [6, '#fff']]) { x.lineWidth = w; x.strokeStyle = s; x.beginPath(); for (let i = 0; i < T.n; i += 3) x.lineTo(...this.m.at(T.px[i], T.pz[i])); x.closePath(); x.stroke(); }
    const [sx, sz] = this.m.at(T.px[0], T.pz[0]); x.fillStyle = '#d3241c'; x.fillRect(sx - 3, sz - 9, 6, 18); this.lights(0, false);
  }
  lights(n, on) { $('lights').classList.toggle('on', on); [...$('lights').children].forEach((e, i) => e.classList.toggle('on', i < n)); }
  // Tem alguém do lado? A seta acende antes de você fechar a porta.
  beside(r, c) { let L = false, R = false; if (r.state === 'race' && !c.done && !c.crash) for (const o of r.cars) { if (o === c || o.out || o.ghost > 0) continue; const g = o.prog - c.prog, d = o.d - c.d; if (g < r.S.len * 1.1 && g > -r.S.len * 2.2 && Math.abs(d) < r.S.wid + 2.6) { if (d > 0) R = true; else L = true; } } $('near-l').classList.toggle('on', L); $('near-r').classList.toggle('on', R); }
  toast(t, s = 1.7) { $('radio').className = ''; this.radioT = 0; $('toast').textContent = t; $('toast').classList.add('on'); this.toastT = s; }
  skill(e, mult) { this.set('c-t', `${e.name} +${e.pts}`); this.set('c-n', e.n > 1 ? `×${String(+mult.toFixed(2)).replace('.', ',')}` : ''); $('combo').className = 'on'; this.comboT = 99; }
  combo(text, bad) { this.set('c-n', ''); this.set('c-t', text); $('combo').className = bad ? 'on bad' : 'on sum'; this.comboT = 1.6; }
  radio(t, s) { $('radio').textContent = t; $('radio').className = 'on'; this.radioT = s; }
  hint(t, s = 5) { $('hint').textContent = t; $('hint').classList.add('on'); this.hintT = s; }
  update(dt) {
    const r = this.race, c = r.me;
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').classList.remove('on'); if (this.hintT > 0 && (this.hintT -= dt) <= 0) $('hint').classList.remove('on');
    if (this.radioT > 0 && (this.radioT -= dt) <= 0) $('radio').className = '';
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) $('combo').className = '';
    this.set('h-speed', String(Math.round(c.v * 3.6))); this.set('h-gear', String(c.gear));
    $('h-rpm').style.transform = `scaleX(${c.rpm.toFixed(3)})`; $('h-nrg').style.transform = `scaleX(${c.energy.toFixed(3)})`; document.querySelector('.dash').classList.toggle('hot', c.rpm > 0.95); $('b-turbo').classList.toggle('empty', c.energy < 0.05);
    $('h-abs').classList.toggle('on', c.abs > 0 || c.lock > 0.3); $('h-tc').classList.toggle('on', c.tc > 0 || c.spin > 0.3); $('b-turbo').style.setProperty('--e', c.energy.toFixed(2));
    this.set('h-time', clock(Math.max(0, r.elim ? r.time : r.time - c.lapStart), 1)); $('h-wing').className = c.open ? 'on open' : c.wing ? 'on' : '';
    if ((this.t += dt) < 0.12) return; this.t = 0;
    this.set('h-pos', String(c.pos)); this.set('h-of', `de ${r.elim ? r.left : r.cars.length}`); if (r.wear) { this.set('h-tyre', `PNEU ${Math.round(c.rubber * 100)}%`); $('h-tyre').classList.toggle('low', c.rubber < 0.32); } this.beside(r, c);
    this.set('h-lap', r.elim ? (r.left > 1 && !c.done ? `Último sai em ${Math.max(0, Math.ceil(r.cut - r.time))} s` : 'Fim') : `Volta ${Math.min(Math.max(1, c.lap), r.laps)} de ${r.laps}`);
    this.set('h-best', this.ghost?.best ? `Fantasma ${clock(this.ghost.best.t)}` : Number.isFinite(c.best) ? `Melhor ${clock(c.best)}` : '');
    const dl = this.ghost?.delta(r); if (this.ghost) { const e = $('h-delta'), v = dl === null || dl === undefined || c.done ? '' : `${dl < 0 ? '−' : '+'}${Math.abs(dl).toFixed(2)}`; this.set('h-delta', v); e.className = dl < 0 ? 'up' : 'down'; }
    if (this.redo) $('b-rewind').disabled = false; else if (r.rewinds !== this.rw) { this.rw = r.rewinds; $('h-rw').textContent = String(r.rewinds); } if (!this.redo) $('b-rewind').disabled = !r.canRewind;
    if (this.goals && !c.done) this.goals.forEach((g, i) => { const e = $('goals').children[i], bad = !!g.lost?.(r, c, r.stats), good = !g.lost && g.ok(r, c, r.stats), k = `${bad}${good}${g.now?.(r, c, r.stats) || ''}`; if (e.k === k) return; e.k = k; e.className = bad ? 'bad' : good ? 'on' : ''; e.children[1].textContent = g.t; e.children[2].textContent = g.now?.(r, c, r.stats) || ''; });
    const o = (r.order || r.cars).filter((q) => !q.out || q === c), i = o.indexOf(c), N = this.rows.length, from = Math.max(1, Math.min(i - 3, o.length - N + 1)), show = [o[0], ...o.slice(from, from + N - 1)]; this.rows.forEach((e, k) => { e.hidden = !show[k]; });
    show.forEach((q, k) => { const e = this.rows[k], gap = (q.prog - c.prog) / Math.max(25, c.v), v = [String(q.pos), TEAMS[q.team].main, q === r.rival ? `◆ ${q.code}` : q.code, q === c ? '' : r.time < 2 ? '' : Math.abs(gap) < 0.05 ? '0.0' : `${gap > 0 ? '−' : '+'}${Math.abs(gap).toFixed(1)}`], s = v.join(); if (e.k === s) return; e.k = s; e.className = q === c ? 'me' : q.human ? 'mate' : ''; e.children[0].textContent = v[0]; e.children[1].style.background = v[1]; e.children[2].textContent = v[2]; e.children[3].textContent = v[3]; });
    const cv = $('map'), x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(this.base, 0, 0);
    for (const q of r.cars.filter((k) => !k.out).sort((a, b) => a.player - b.player)) { const [u, v] = this.m.at(q.x, q.z); x.beginPath(); x.arc(u, v, q === c ? 9 : q.human ? 8 : 5.5, 0, 7); x.fillStyle = q === c ? '#ffd21f' : TEAMS[q.team].main; x.fill(); x.lineWidth = q === c ? 3 : 1.5; x.strokeStyle = '#15161a'; x.stroke(); }
  }
}
