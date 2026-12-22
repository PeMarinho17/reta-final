// Ligação direta entre os aparelhos. Um servidor público só apresenta um ao outro; a corrida passa pela rede local.
const PREFIX = 'retafinal-pm17-', LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const newCode = () => [...crypto.getRandomValues(new Uint32Array(4))].map((n) => LETTERS[n % LETTERS.length]).join('');
let lib = null;
const load = () => (lib ||= new Promise((ok, no) => { if (window.Peer) { ok(); return; } const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; no(new Error('lib')); }; document.head.append(s); }));

export class Link {
  // on: open(code), join(id), data(id, msg), gone(id), fail(motivo)
  constructor(on) { this.on = on; this.ends = new Map(); this.next = 1; this.best = null; this.off = 0; this.sleepAt = Date.now(); this.timer = setInterval(() => this.watch(), 1000); }
  now() { return performance.now() + this.off; }
  async open(host, code) {
    this.host = host; try { await load(); } catch { this.fail('internet'); return; } if (this.dead) return; let tries = 0;
    const begin = () => {
      const P = this.peer = host ? new window.Peer(PREFIX + (this.code = newCode()), window.retaPeer || {}) : new window.Peer(window.retaPeer || {});
      P.on('open', () => { if (this.dead || this.up) return; this.up = true; if (host) this.on.open(this.code); else this.dial(code); });
      P.on('connection', (c) => { if (host && !this.dead) this.wire(this.next++, c); else c.close(); });
      P.on('disconnected', () => { if (!this.dead && !P.destroyed && this.host) setTimeout(() => { try { if (!this.dead && P.disconnected && !P.destroyed) P.reconnect(); } catch { /* tenta na próxima */ } }, 2500); });
      P.on('error', (e) => { if (this.dead) return; if (e.type === 'unavailable-id' && !this.up && tries++ < 4) { P.destroy(); begin(); return; } if (e.type === 'peer-unavailable') this.fail('sala'); else if (!this.up) this.fail(e.type === 'browser-incompatible' ? 'navegador' : 'internet'); });
    };
    begin(); setTimeout(() => { if (!this.up) this.fail('internet'); }, 15000);
  }
  dial(code) { this.wire(0, this.peer.connect(PREFIX + code, { serialization: 'json', reliable: false })); setTimeout(() => { if (!this.ends.get(0)?.live) this.fail('wifi'); }, 15000); }
  wire(id, c) {
    const e = { c, live: false, heard: Date.now() }; this.ends.set(id, e);
    c.on('open', () => { e.live = true; e.heard = Date.now(); if (this.host) this.on.join(id); else { this.on.join(0); this.ask(); for (let i = 1; i < 6; i++) setTimeout(() => this.ask(), i * 160); } });
    c.on('data', (m) => { if (this.dead || !m || typeof m !== 'object') return; e.heard = Date.now(); if (m.k === 'p') { this.send(id, { k: 'q', t: m.t, h: performance.now() }); return; } if (m.k === 'q') { this.tune(m); return; } this.on.data(id, m); });
    c.on('close', () => this.lose(id)); c.on('error', () => { if (!e.live && !this.host) this.fail('wifi'); });
  }
  // Acerta o relógio pelo da sala: vale a resposta mais rápida das últimas.
  ask() { this.send(0, { k: 'p', t: performance.now() }); }
  tune({ t, h }) { const n = performance.now(), rtt = n - t; if (!Number.isFinite(h) || !(rtt >= 0)) return; this.pings = [...(this.pings || []), { rtt, off: h - (t + n) / 2 }].slice(-12); const b = [...this.pings].sort((p, q) => p.rtt - q.rtt)[0]; this.off = b.off; this.rtt = b.rtt; }
  watch() {
    const n = Date.now(), slept = n - this.sleepAt > 4000; this.sleepAt = n; if (slept) { for (const e of this.ends.values()) e.heard = n; this.pings = []; }
    if (!this.host) { if (this.ends.get(0)?.live) this.ask(); } else for (const id of this.ends.keys()) this.send(id, { k: 'oi' });
    for (const [id, e] of this.ends) if (e.live && n - e.heard > 20000) { try { e.c.close(); } catch { /* já fechou */ } this.lose(id); }
  }
  send(id, m) { const e = this.ends.get(id); if (!e?.live) return; try { if (m.k === 's' || m.k === 'c') { if ((e.c.dataChannel?.bufferedAmount || 0) > 30000) return; } e.c.send(m); } catch { /* canal fechando */ } }
  all(m) { for (const id of this.ends.keys()) this.send(id, m); }
  lose(id) { const e = this.ends.get(id); if (!e) return; this.ends.delete(id); if (this.dead) return; if (this.host) { if (e.live) this.on.gone(id); } else if (e.live) this.on.gone(0); else this.fail('wifi'); }
  drop(id) { const e = this.ends.get(id); this.ends.delete(id); setTimeout(() => { try { e?.c.close(); } catch { /* já fechou */ } }, 300); }
  fail(why) { if (this.dead) return; this.close(); this.on.fail(why); }
  close() { if (this.dead) return; this.dead = true; clearInterval(this.timer); const P = this.peer; setTimeout(() => { try { P?.destroy(); } catch { /* nada aberto */ } }, 250); }
}
