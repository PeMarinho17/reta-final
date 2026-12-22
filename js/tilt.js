// Giroscópio: gira o aparelho como um volante. O iPhone pede permissão uma vez por abertura.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
export class Tilt {
  constructor() { this.raw = 0; this.val = 0; this.zero = 0; this.on = false; this.live = 0; this.full = 24;
    this.perms = Promise.resolve(window.claude?.use?.('permissions')).catch(() => null);
    this.see = (e) => { if (e.beta === null || e.gamma === null) return; const b = e.beta * RAD, g = e.gamma * RAD, a = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD;
      // direção "para cima" vista pelo aparelho, projetada na direita da tela: serve deitado na mão ou em pé
      const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), side = ux * Math.cos(a) - uy * Math.sin(a); this.raw = -Math.asin(clamp(side, -1, 1)) / RAD; this.live = performance.now(); if (this.first) { this.first = false; if (Math.abs(this.raw) < 14) this.zero = this.raw; } }; }
  // Precisa vir de um toque. Devolve 'ok', 'negado' ou 'sem' (sem sensor nesta tela).
  async start() {
    if (this.on && performance.now() - this.live < 1500) return 'ok';
    try { const p = await Promise.race([this.perms, new Promise((r) => setTimeout(r, 400, null))]); if (p?.request) { let s = null; try { s = await p.state?.('motion'); } catch { /* segue e pergunta */ } if (s === 'unavailable') return 'sem'; if (s !== 'granted') { const q = await p.request(['motion']); if (q?.motion && q.motion !== 'granted') return q.motion === 'unavailable' ? 'sem' : 'negado'; } } } catch (e) { return e?.code === 'denied' ? 'negado' : 'sem'; }
    const D = window.DeviceOrientationEvent; if (!D) return 'sem';
    if (typeof D.requestPermission === 'function') { try { if ((await D.requestPermission()) !== 'granted') return 'negado'; } catch { return 'sem'; } }
    if (!this.on) { addEventListener('deviceorientation', this.see); this.on = true; } this.first = true; const t = performance.now();
    while (performance.now() - t < 1100) { if (this.live > t) return 'ok'; await new Promise((r) => setTimeout(r, 60)); } this.stop(); return 'sem';
  }
  stop() { if (this.on) removeEventListener('deviceorientation', this.see); this.on = false; this.raw = this.val = 0; }
  center() { this.zero = this.raw; }
  steer() { if (!this.on) return 0; const q = this.raw - this.zero, k = Math.sign(q) * clamp((Math.abs(q) - 1.2) / this.full, 0, 1); this.val += (Math.sign(k) * Math.abs(k) ** 1.15 - this.val) * 0.45; return this.val; }
}
