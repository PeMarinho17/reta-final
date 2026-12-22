// Controle Bluetooth ou USB: qualquer um que o aparelho reconheça. Cada comando pode ser trocado, e a escolha fica guardada por modelo.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Um comando aponta para um botão ({b}) ou para um eixo ({a, r: repouso, f: fim do curso}).
const B = (b) => ({ b }), A = (a, r, f) => ({ a, r, f });
export const ACTIONS = { gas: 'Acelerar', brake: 'Frear', turbo: 'Turbo', steer: 'Virar', rewind: 'Rebobinar', camera: 'Câmera', back: 'Olhar para trás', respawn: 'Voltar à pista', pause: 'Pausa' };
export const HELP = { steer: 'Leve o analógico todo para a direita' };
const STANDARD = { gas: B(7), brake: B(6), turbo: B(0), steer: A(0, 0, 1), rewind: B(3), camera: B(4), back: B(1), respawn: B(8), pause: B(9) };
// DualShock 4 e DualSense quando o navegador entrega os botões na ordem crua do aparelho.
const SONY_RAW = { gas: A(4, -1, 1), brake: A(3, -1, 1), turbo: B(1), steer: A(0, 0, 1), rewind: B(3), camera: B(4), back: B(2), respawn: B(8), pause: B(9) };
const NAMES = {
  ps: { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Share', 9: 'Options', 10: 'L3', 11: 'R3', 12: '↑', 13: '↓', 14: '←', 15: '→', 16: 'PS', 17: 'Touchpad' },
  xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menu', 10: 'LS', 11: 'RS', 12: '↑', 13: '↓', 14: '←', 15: '→', 16: 'Xbox' },
  switch: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR', 8: '−', 9: '+', 10: 'L3', 11: 'R3', 12: '↑', 13: '↓', 14: '←', 15: '→', 16: 'Home' },
};
const isSony = (id) => /dual ?shock|dual ?sense|sony|playstation|054c|^wireless controller/i.test(id);
export const brandOf = (id) => (isSony(id) ? 'ps' : /nintendo|switch|joy-?con|pro controller|057e/i.test(id) ? 'switch' : /xbox|xinput|045e|microsoft/i.test(id) ? 'xbox' : null);
const nice = (id) => { const s = id.replace(/\(.*?\)|extended gamepad|standard gamepad|gamepad$/gi, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').replace(/\s+/g, ' ').trim(); return s.length > 2 ? s.slice(0, 34) : 'Controle'; };

export class Pad {
  constructor(save, on) {
    this.save = save; this.on = on; this.now = null; this.used = false; this.was = {}; this.nav = { dir: null, t: 0, ok: true, no: true }; this.seen = {}; this.list = [];
    addEventListener('gamepadconnected', (e) => { this.greet(e.gamepad); });
    addEventListener('gamepaddisconnected', (e) => { const mine = this.now && e.gamepad.index === this.now.index; delete this.seen[e.gamepad.index]; if (mine || !this.now) { this.now = null; const u = this.used; this.used = false; this.on('gone', u); } });
    addEventListener('pointerdown', (e) => { if (e.isTrusted !== false && this.used) { this.used = false; this.on('touch'); } }, true);
  }
  greet(p) { if (this.seen[p.index]) return; this.seen[p.index] = true; if (!this.now) this.now = p; this.on('here', nice(p.id)); }
  get name() { return this.now ? nice(this.now.id) : ''; }
  get key() { return this.now ? `${nice(this.now.id)}|${this.now.mapping || 'cru'}` : ''; }
  get map() { const p = this.now, base = p && p.mapping !== 'standard' && isSony(p.id) ? SONY_RAW : STANDARD; return { ...base, ...(this.save.pads[this.key] || {}) }; }
  get raw() { return !!this.now && this.now.mapping !== 'standard'; }
  get brand() { return this.save.glyphs !== 'auto' ? this.save.glyphs : (this.now && brandOf(this.now.id)) || 'xbox'; }
  label(action) {
    const m = this.map[action]; if (!m) return '–'; if (m.b === undefined) return action === 'steer' ? (m.a === 0 ? 'Analógico esquerdo' : m.a === 2 ? 'Analógico direito' : `Eixo ${m.a + 1}`) : this.raw && isSony(this.now.id) && (m.a === 3 || m.a === 4) ? (m.a === 3 ? 'L2' : 'R2') : `Eixo ${m.a + 1}`;
    if (this.raw) return isSony(this.now.id) ? ['□', '✕', '○', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'PS', 'Touchpad'][m.b] || `Botão ${m.b + 1}` : `Botão ${m.b + 1}`;
    return NAMES[this.brand][m.b] || `Botão ${m.b + 1}`;
  }
  // Lê o aparelho uma vez por quadro e escolhe o controle mexido por último.
  poll(now) {
    let L = []; try { L = [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected); } catch { /* bloqueado nesta página */ }
    this.list = L; for (const p of L) this.greet(p);
    if (!L.length) { this.now = null; return; }
    const busy = (p) => p.buttons.some((b) => b.pressed || b.value > 0.5) || [...p.axes].slice(0, 2).some((v) => Math.abs(v) > 0.45 && Math.abs(v) <= 1);
    this.now = L.find((p) => this.now && p.index === this.now.index) || L[0]; const o = L.find((p) => p !== this.now && busy(p)); if (o && !busy(this.now)) this.now = o;
    if (!this.used && busy(this.now)) { this.used = true; this.on('used'); }
    if (this.catching) this.capture(now);
  }
  val(m) { const p = this.now; if (!p || !m) return 0; if (m.b !== undefined) { const b = p.buttons[m.b]; return b ? Math.max(b.value || 0, b.pressed && !(b.value > 0) ? 1 : 0) : 0; } const v = p.axes[m.a]; return Number.isFinite(v) && !(v === 0 && m.r !== 0) ? clamp((v - m.r) / (m.f - m.r), -1, 1) : 0; }
  // Direcional: quatro botões no formato padrão, ou um eixo só com oito posições nos outros.
  hat() {
    const p = this.now; if (!p) return [0, 0]; if (p.mapping === 'standard') { const d = (i) => (p.buttons[i]?.pressed ? 1 : 0); return [d(15) - d(14), d(13) - d(12)]; }
    const v = p.axes[9]; if (v === undefined || v === 0 || v > 1.01) return [0, 0]; const k = Math.round((v + 1) * 3.5); return [[0, 1, 1, 1, 0, -1, -1, -1][k] || 0, [-1, -1, 0, 1, 1, 1, 0, -1][k] || 0];
  }
  drive() {
    if (!this.now || this.catching) return null; const m = this.map, x = this.val(m.steer), z = this.save.dead, ax = Math.abs(x), k = ax > z ? Math.sign(x) * ((ax - z) / (1 - z)) ** ([1, 1.5, 2.1][this.save.curve] || 1.5) : 0, pedal = (n) => { const v = this.val(m[n]); return v > 0.04 ? clamp((v - 0.04) / 0.92, 0, 1) : 0; };
    return { steer: clamp(k + this.hat()[0], -1, 1), thr: pedal('gas'), brk: pedal('brake'), turbo: this.val(m.turbo) > 0.4, back: this.val(m.back) > 0.4 };
  }
  hits(names) { const out = [], m = this.map; for (const n of names) { const d = !this.catching && this.val(m[n]) > 0.5; if (d && !this.was[n]) out.push(n); this.was[n] = d; } return out; }
  // Menus: devolve um passo por toque e repete se segurar.
  menu(now) {
    const p = this.now; if (!p || this.catching) return null; const h = this.hat(), sx = p.axes[0] || 0, sy = p.axes[1] || 0, x = h[0] || (Math.abs(sx) > 0.6 && Math.abs(sx) > Math.abs(sy) ? Math.sign(sx) : 0), y = h[1] || (Math.abs(sy) > 0.6 && Math.abs(sy) >= Math.abs(sx) ? Math.sign(sy) : 0), sony = this.raw && isSony(p.id), on = (b) => !!p.buttons[b]?.pressed, N = this.nav, dir = x || y ? `${x},${y}` : null; let step = null;
    if (dir && (dir !== N.dir || now > N.t)) { step = y ? [0, y] : [x, 0]; N.t = now + (dir !== N.dir ? 380 : 130); } N.dir = dir; const ok = on(sony ? 1 : 0), no = on(sony ? 2 : 1), st = this.val(this.map.pause) > 0.5, r = { step, ok: ok && !N.ok, back: no && !N.no, start: st && !N.st, l: on(4) && !N.l, r: on(5) && !N.r }; N.ok = ok; N.no = no; N.st = st; N.l = on(4); N.r = on(5); return r;
  }
  // Trocar um comando: guarda o repouso e espera a primeira coisa que se mexer de verdade.
  learn(action, done) { this.catching = { action, done, from: null, till: performance.now() + 8000 }; }
  cancel() { const c = this.catching; this.catching = null; if (c) c.done(false); }
  capture(now) {
    const c = this.catching, p = this.now; if (!c.from) { if (p.buttons.some((b) => b.pressed)) return; c.from = [...p.axes]; return; } if (performance.now() > c.till) return this.cancel();
    let m = null; if (c.action !== 'steer') { const i = p.buttons.findIndex((b) => b.pressed || b.value > 0.6); if (i >= 0) m = B(i); }
    if (!m) { const i = [...p.axes].findIndex((v, k) => Math.abs(v - c.from[k]) > 0.6 && !(k === 9 && p.mapping !== 'standard')); if (i >= 0) { const v = p.axes[i], r = c.action === 'steer' ? 0 : Math.abs(c.from[i]) > 0.8 ? Math.sign(c.from[i]) : 0; m = A(i, r, Math.sign(v - c.from[i])); } }
    if (!m) return; const S = this.save.pads[this.key] ||= {}; for (const k of Object.keys(ACTIONS)) { const o = this.map[k]; if (k !== c.action && m.b !== undefined && o.b === m.b) S[k] = this.map[c.action].b !== undefined ? { ...this.map[c.action] } : B(-1); }
    S[c.action] = m; this.catching = null; Object.assign(this.nav, { ok: true, no: true, st: true }); for (const k of Object.keys(ACTIONS)) this.was[k] = true; c.done(true);
  }
  reset() { delete this.save.pads[this.key]; }
  get canShake() { const p = this.now; return !!(p && (p.vibrationActuator?.playEffect || p.hapticActuators?.[0]?.pulse)); }
  shake(strong, weak, ms) {
    const k = this.save.rumble, p = this.now; if (!k || !this.used || !p) return;
    try { const v = p.vibrationActuator; if (v?.playEffect) v.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong * k, 0, 1), weakMagnitude: clamp(weak * k, 0, 1) })?.catch?.(() => {}); else p.hapticActuators?.[0]?.pulse?.(clamp(Math.max(strong, weak) * k, 0, 1), ms)?.catch?.(() => {}); } catch { /* sem vibração neste navegador */ }
  }
}

// Anda pelos botões da tela com o direcional.
export class Focus {
  constructor() { this.el = null; this.at = null; }
  root() { return ['shop', 'brief', 'panel', 'room'].map((i) => document.getElementById(i)).find((e) => e && !e.hidden) || document.getElementById(document.body.dataset.screen); }
  all() { const r = this.root(); return r ? [...r.querySelectorAll('button')].filter((b) => !b.disabled && b.checkVisibility?.({ visibilityProperty: true }) !== false && b.getClientRects().length) : []; }
  mark(e) { this.el?.classList.remove('padon'); this.el = e; if (!e) return; e.classList.add('padon'); this.at = { box: e.parentElement, i: [...e.parentElement.children].indexOf(e), id: e.id, r: e.getBoundingClientRect() }; e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  clear() { this.el?.classList.remove('padon'); this.el = null; }
  // Os menus se redesenham a cada toque: reencontra o mesmo lugar.
  keep(first) {
    const L = this.all(); if (this.el && L.includes(this.el)) return; const a = this.at, same = a && (a.id && L.find((b) => b.id === a.id) || (a.box?.isConnected && L.includes(a.box.children[a.i]) && a.box.children[a.i])); this.mark(same || L.find((b) => b.id === first) || L.find((b) => b.classList.contains('big')) || L[0] || null);
  }
  move([x, y]) {
    this.keep(); if (!this.el) return; const a = this.el.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2; let best = null, bd = Infinity;
    for (const e of this.all()) { if (e === this.el) continue; const r = e.getBoundingClientRect(), ex = (r.left + r.right) / 2, ey = (r.top + r.bottom) / 2, go = x ? (ex - ax) * x : (ey - ay) * y; if (go < 4) continue; const gapA = x ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right), off = x ? Math.abs(ey - ay) : Math.abs(ex - ax), edge = Math.max(0, x ? (x > 0 ? r.left - a.right : a.left - r.right) : (y > 0 ? r.top - a.bottom : a.top - r.bottom)), d = edge + gapA * 3 + off * (x ? 1.5 : 0.35) + go * 0.1; if (d < bd) { bd = d; best = e; } }
    if (best) this.mark(best);
  }
}
