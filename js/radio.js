// Engenheiro de corrida: avisos curtos por texto e, se o jogador quiser, por voz do próprio aparelho.
const s1 = (v) => v.toFixed(1).replace('.', ',');
export class Radio {
  constructor(save, show) { this.save = save; this.show = show; }
  begin(race) { this.race = race; this.t = 0; this.quiet = 4; this.q = []; this.said = {}; this.lap = 0; this.pos = race.me.pos; }
  once(k) { if (this.said[k]) return false; return (this.said[k] = true); }
  say(text) { if (this.save.radio === 'off') return; this.show(text); this.quiet = 7; if (this.save.radio !== 'voz' || !window.speechSynthesis || !this.save.sound) return; try { const u = new SpeechSynthesisUtterance(text); u.lang = 'pt-BR'; u.rate = 1.12; u.volume = Math.min(1, this.save.sound); speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* sem voz neste aparelho */ } }
  hush() { try { window.speechSynthesis?.cancel(); } catch { /* nada a calar */ } }
  update(dt) {
    const r = this.race, m = r?.me; if (!r || r.trial || m.done || r.state !== 'race') return; this.t += dt; if ((this.quiet -= dt) > 0) return;
    const o = r.order || r.cars, i = o.indexOf(m), sec = (c) => Math.abs(c.prog - m.prog) / Math.max(25, m.v), a = o[i - 1], b = o[i + 1]?.out ? null : o[i + 1];
    if (r.rival && r.time > 5 && this.once('rival')) return this.say(`Seu rival hoje é ${r.rival.name}. Chegue na frente.`);
    if (r.wear && m.rubber < 0.32 && this.once('pneu')) return this.say('O pneu está acabando. Freie antes e use menos acelerador na saída.');
    if (m.wing && this.once('asa')) return this.say('Asa móvel liberada: você está a menos de um segundo.');
    if (r.elim && m.pos >= r.left && r.left > 1) { if (r.cut - r.time < 8 && !this.said[`e${r.left}`]) { this.said[`e${r.left}`] = true; return this.say('Você está em último. Ganhe uma posição agora!'); } return; }
    if (m.lap > this.lap && m.lap > 1) { this.lap = m.lap; if (m.pos === 1) return this.say(b ? `Você lidera, com ${s1(sec(b))} de folga.` : 'Você lidera.'); return this.say(`${m.pos}º lugar. ${a.name} está ${s1(sec(a))} segundo${sec(a) >= 2 ? 's' : ''} à frente.`); }
    if (b && sec(b) < 0.6 && this.t - (this.said.tras || -30) > 30) { this.said.tras = this.t; return this.say(`${b.name} vem logo atrás de você.`); }
    if (m.energy > 0.97 && this.t - (this.said.turbo || -40) > 45 && r.time > 15) { this.said.turbo = this.t; return this.say('Turbo cheio. Use na próxima reta.'); }
  }
}
