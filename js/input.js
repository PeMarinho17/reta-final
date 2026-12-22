// Toque, teclado e controle. Entrega sempre { steer, thr, brk, turbo }.
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Input {
  constructor(onAction) {
    this.steer = 0; this.graded = true; this.sens = 1; this.tilt = null; this.keys = new Set(); this.hold = { gas: 0, brake: 0, turbo: 0, left: 0, right: 0 }; this.act = onAction; this.padWas = {};
    const zone = $('steer'), knob = $('knob'), base = $('stick'); let id = null, x0 = 0;
    const move = (e) => { if (e.pointerId !== id) return; const R = this.range(), d = e.clientX - x0; if (Math.abs(d) > R * 1.25) x0 = e.clientX - Math.sign(d) * R * 1.25; const k = clamp((e.clientX - x0) / R, -1, 1); this.steer = Math.sign(k) * Math.abs(k) ** 1.35; knob.style.transform = `translateX(${k * 62}px)`; };
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.steer = 0; base.classList.remove('on'); base.style.left = base.style.top = ''; knob.style.transform = ''; this.rest?.(); };
    zone.addEventListener('pointerdown', (e) => { if (id !== null || e.target.closest('button') || this.tilt || (e.clientX < innerWidth * 0.48) === (document.body.dataset.hand === 'right')) return; e.preventDefault(); id = e.pointerId; zone.setPointerCapture?.(id); x0 = e.clientX; const r = zone.getBoundingClientRect(); base.style.left = `${clamp(e.clientX - r.left, 105, Math.max(105, r.width - 60))}px`; base.style.top = `${clamp(e.clientY - r.top, 60, r.height - 50)}px`; base.style.translate = '0 0'; base.classList.add('on'); move(e); });
    zone.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    for (const k of ['left', 'right']) { const b = $(`b-${k}`), ids = new Set(), set = () => { this.hold[k] = ids.size ? 1 : 0; b.classList.toggle('down', ids.size > 0); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); ids.add(e.pointerId); b.setPointerCapture?.(e.pointerId); set(); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, (e) => { ids.delete(e.pointerId); set(); }); b.clear = () => { ids.clear(); set(); }; }
    // Pedais: quanto mais alto o dedo, mais fundo o pedal. O dedo pode escorregar de um para o outro,
    // e o turbo já traz o acelerador no fundo.
    const P = ['gas', 'brake', 'turbo'], B = Object.fromEntries(P.map((k) => [k, $(`b-${k}`)])), fingers = new Map();
    const paint = () => { for (const k of P) { let v = 0; for (const f of fingers.values()) v = Math.max(v, f[k] || 0); if (this.hold[k] === v) continue; this.hold[k] = v; B[k].classList.toggle('down', v > 0); B[k].style.setProperty('--f', v.toFixed(2)); } };
    const feel = (f, e) => {
      let on = null; for (const k of P) { const r = B[k].getBoundingClientRect(); if (r.width && e.clientX > r.left - 14 && e.clientX < r.right + 14 && e.clientY > r.top - 6 && e.clientY < r.bottom + 14) { const d = Math.abs(e.clientX - (r.left + r.right) / 2); if (!on || d < on.d) on = { k, r, d }; } }
      const k = on?.k ?? f.k, r = on?.r ?? B[k].getBoundingClientRect(), deep = this.graded ? clamp(0.12 + (0.88 * ((r.bottom - e.clientY) / r.height - 0.1)) / 0.62, 0.12, 1) : 1;
      if (k === 'turbo') { f.turbo = 1; f.gas = 1; f.brake = 0; } else { f.turbo = 0; f.gas = f.brake = 0; f[k] = deep; } f.k = k; paint();
    };
    for (const k of P) { const b = B[k], end = (e) => { if (fingers.delete(e.pointerId)) paint(); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture?.(e.pointerId); const f = { k }; fingers.set(e.pointerId, f); feel(f, e); });
      b.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (f) feel(f, e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end); b.clear = () => { fingers.clear(); paint(); }; }
    this.reset = () => { id = null; this.steer = 0; base.classList.remove('on'); base.style.left = base.style.top = ''; knob.style.transform = ''; this.rest?.(); this.keys.clear(); for (const k of Object.keys(this.hold)) $(`b-${k}`).clear(); };
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); this.keys.add(k); if (this.active && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault(); if (e.repeat) return; if (k === 'p' || k === 'escape') this.act('pause'); if (this.active && k === 'c') this.act('camera'); if (this.active && k === 'r') this.act('respawn'); if (this.active && k === 'z') this.act('rewind'); });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.reset());
  }
  range() { return clamp(innerWidth * 0.085, 62, 105) * this.sens; }
  read(auto) {
    const K = this.keys, h = this.hold, any = (...a) => a.some((k) => K.has(k)); let steer = this.steer + (this.tilt ? this.tilt.steer() : 0) + (h.right - h.left) + ((any('arrowright', 'd') ? 1 : 0) - (any('arrowleft', 'a') ? 1 : 0)), gas = any('arrowup', 'w') ? 1 : h.gas, brk = any('arrowdown', 's') ? 1 : h.brake, turbo = !!h.turbo || any(' ', 'shift');
    let pads = []; try { pads = navigator.getGamepads?.() || []; } catch { /* bloqueado no quadro */ }
    for (const p of pads) if (p?.connected) { const x = p.axes[0] || 0; if (Math.abs(x) > 0.1) steer += Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.4; steer += (p.buttons[15]?.pressed ? 1 : 0) - (p.buttons[14]?.pressed ? 1 : 0); gas = Math.max(gas, p.buttons[7]?.value || 0); brk = Math.max(brk, p.buttons[6]?.value || 0); turbo ||= !!(p.buttons[0]?.pressed || p.buttons[5]?.pressed); for (const [b, a] of [[9, 'pause'], [3, 'camera']]) { const d = !!p.buttons[b]?.pressed; if (d && !this.padWas[b]) this.act(a); this.padWas[b] = d; } break; }
    if (this.tilt) $('knob').style.transform = `translateX(${clamp(this.tilt.val, -1, 1) * 62}px)`;
    if (auto) gas = clamp(1 - brk * 2.2, 0, 1);
    return { steer: clamp(steer, -1, 1), thr: gas, brk, turbo };
  }
}
