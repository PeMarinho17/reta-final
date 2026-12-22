// Editor do painel: arrastar, mudar tamanho e transparência e esconder cada peça. Guarda um arranjo para deitado e outro para em pé.
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const PARTS = { pos: ['.tl', 'Classificação'], lap: ['.tc', 'Volta e tempo'], map: ['#map', 'Mapa'], menu: ['.tb', 'Câmera e pausa', true], stick: ['#stick', 'Direção', true], left: ['#b-left', 'Seta esquerda', true], right: ['#b-right', 'Seta direita', true], gas: ['#b-gas', 'Acelerador', true], brake: ['#b-brake', 'Freio', true], turbo: ['#b-turbo', 'Turbo'], rewind: ['#b-rewind', 'Rebobinar'], dash: ['.dash', 'Velocímetro'] };
const side = () => (innerWidth >= innerHeight ? 'land' : 'port');

export class Layout {
  constructor(save, persist, done) {
    this.save = save; this.persist = persist; this.done = done; this.el = {}; this.pick = null;
    for (const [k, [q]] of Object.entries(PARTS)) { const e = this.el[k] = document.querySelector(q); e.dataset.part = k; }
    const hud = $('hud'); let drag = null;
    hud.addEventListener('pointerdown', (e) => {
      if (!this.on) return; e.preventDefault(); e.stopPropagation(); const t = this.hit(e.clientX, e.clientY); this.choose(t); if (!t) return; hud.setPointerCapture?.(e.pointerId); $('editor').style.opacity = 0.25; const o = this.of(t); drag = { id: e.pointerId, t, x: e.clientX, y: e.clientY, ox: o.x * innerWidth, oy: o.y * innerHeight };
    }, true);
    hud.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; e.stopPropagation(); const o = this.own(drag.t); o.x = (drag.ox + e.clientX - drag.x) / innerWidth; o.y = (drag.oy + e.clientY - drag.y) / innerHeight; this.apply(); this.keep(drag.t); }, true);
    for (const t of ['pointerup', 'pointercancel']) hud.addEventListener(t, (e) => { if (drag && e.pointerId === drag.id) { e.stopPropagation(); drag = null; $('editor').style.opacity = ''; this.persist(); } }, true);
    hud.addEventListener('click', (e) => { if (this.on) { e.preventDefault(); e.stopPropagation(); } }, true);
    // a própria janela do editor também se arrasta, para não esconder peça em tela pequena
    const box = $('editor'); let at = null; this.shift = [0, 0];
    box.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; e.preventDefault(); box.setPointerCapture?.(e.pointerId); at = [e.clientX - this.shift[0], e.clientY - this.shift[1]]; });
    box.addEventListener('pointermove', (e) => { if (!at) return; const lx = innerWidth / 2 - 40, ly = innerHeight / 2 - 30; this.shift = [clamp(e.clientX - at[0], -lx, lx), clamp(e.clientY - at[1], -ly, ly)]; box.style.translate = `${this.shift[0]}px ${this.shift[1]}px`; });
    for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, () => { at = null; });
    const on = (id, f) => $(id).addEventListener('click', f), step = (key, d, a, b) => () => { if (!this.pick) return; const o = this.own(this.pick); o[key] = +clamp(o[key] + d, a, b).toFixed(2); this.apply(); this.keep(this.pick); this.persist(); this.label(); };
    on('e-less', step('s', -0.1, 0.5, 1.8)); on('e-more', step('s', 0.1, 0.5, 1.8)); on('e-dim', step('o', -0.15, 0.25, 1)); on('e-lit', step('o', 0.15, 0.25, 1));
    on('e-hide', () => { if (!this.pick || PARTS[this.pick][2]) return; const o = this.own(this.pick); o.h = !o.h; this.apply(); this.persist(); this.label(); });
    on('e-flip', () => { this.flip(); this.persist(); }); on('e-reset', () => { save.hud[side()] = {}; this.choose(null); this.apply(); this.persist(); }); on('e-done', () => this.close());
    addEventListener('resize', () => this.apply()); this.apply();
  }
  of(k) { return this.save.hud[side()]?.[k] || { x: 0, y: 0, s: 1, o: 1, h: false }; }
  own(k) { const S = this.save.hud[side()] ||= {}; return S[k] ||= { x: 0, y: 0, s: 1, o: 1, h: false }; }
  apply() {
    for (const [k, e] of Object.entries(this.el)) { const o = this.of(k), plain = !o.x && !o.y; e.style.translate = plain ? '' : `${(o.x * innerWidth).toFixed(1)}px ${(o.y * innerHeight).toFixed(1)}px`; e.style.scale = o.s === 1 ? '' : String(o.s); e.style.opacity = o.o === 1 ? '' : String(o.o); e.classList.toggle('gone', !!o.h); }
    // a área de toque da direção acompanha o lado em que a alavanca foi posta
    const o = this.of('stick'); document.body.dataset.hand = o.x > 0.25 ? 'right' : 'left';
  }
  box(k) { const r = this.el[k].getBoundingClientRect(); return r.width ? r : null; }
  hit(x, y) { let best = null, area = Infinity; for (const k of Object.keys(this.el)) { const r = this.box(k); if (r && x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8 && r.width * r.height < area) { best = k; area = r.width * r.height; } } return best; }
  keep(k) { const r = this.box(k); if (!r) return; const o = this.own(k), m = 4, dx = r.left < m ? m - r.left : r.right > innerWidth - m ? innerWidth - m - r.right : 0, dy = r.top < m ? m - r.top : r.bottom > innerHeight - m ? innerHeight - m - r.bottom : 0; if (dx || dy) { o.x += dx / innerWidth; o.y += dy / innerHeight; this.apply(); } }
  // Canhoto: espelha cada comando em relação ao meio da tela.
  flip() { const K = ['stick', 'left', 'right', 'gas', 'brake', 'turbo', 'rewind'].map((k) => [k, this.box(k)]).filter((q) => q[1]); for (const [k, r] of K) this.own(k).x += (innerWidth - r.left - r.right) / innerWidth; if (document.body.dataset.control === 'arrows') { const a = this.own('left'), b = this.own('right'), l = this.box('left'), r = this.box('right'); const d = (r.left - l.left) / innerWidth; a.x -= d; b.x += d; } this.apply(); for (const [k] of K) this.keep(k); this.label(); }
  choose(k) { this.pick = k; for (const [n, e] of Object.entries(this.el)) e.classList.toggle('picked', n === k); this.label(); }
  label() { const k = this.pick, o = k ? this.of(k) : null; $('e-name').textContent = k ? PARTS[k][1] : 'Toque numa peça e arraste'; $('e-size').textContent = o ? `${Math.round(o.s * 100)}%` : '–'; $('e-op').textContent = o ? `${Math.round(o.o * 100)}%` : '–'; for (const id of ['e-less', 'e-more', 'e-dim', 'e-lit']) $(id).disabled = !k; $('e-hide').disabled = !k || !!PARTS[k][2]; $('e-hide').textContent = o?.h ? 'Mostrar' : 'Esconder'; }
  open() { this.on = true; this.shift = [0, 0]; $('editor').style.translate = ''; document.body.dataset.edit = '1'; this.choose(null); this.apply(); }
  close() { if (!this.on) return; this.on = false; this.choose(null); delete document.body.dataset.edit; this.persist(); this.done(); }
}
