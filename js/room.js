// Sala com amigos: quem entra, o que se corre, a largada junta e o placar.
import { $, node, clock } from './hud.js';
import { Link, cleanCode } from './net.js';
import { TEAMS, TRACKS, LEVELS, DRIVERS, LAP_OPTIONS, POINTS, byCat } from './data.js';
const MAX = 8, V = 3, FREE = 6, WHY = {
  internet: 'Não consegui abrir a sala. Precisa de internet só para um aparelho achar o outro.', sala: 'Não achei essa sala. Confira o código com quem criou.',
  wifi: 'Achei a sala, mas os aparelhos não se enxergaram. Usem o mesmo Wi-Fi. Se a rede bloquear, criem a sala pelo acesso pessoal de um iPhone.', navegador: 'Este navegador não permite jogar em rede. Atualize o sistema.',
  cheia: `A sala já tem ${MAX} pessoas.`, versao: 'As versões do jogo são diferentes. Fechem e abram o jogo de novo nos dois aparelhos.', fechou: 'A sala foi fechada.', fora: 'A conexão com a sala caiu.',
};
const int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d), nick = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Piloto';
const cleanOpts = (o) => { const cat = o?.cat === 'moto' ? 'moto' : 'formula', L = byCat(cat); return { cat, id: (L.find((t) => t.id === o?.id) || L[0]).id, mode: o?.mode === 'elim' ? 'elim' : 'race', laps: LAP_OPTIONS.includes(o?.laps) ? o.laps : 3, wet: !!o?.wet, rev: !!o?.rev, level: int(o?.level, -1, 3, 1) }; };

export class Room {
  constructor(app) {
    this.app = app; this.link = null; this.reset(); const { save, persist, tap } = app;
    $('n-name').value = save.nick || ''; $('n-name').addEventListener('change', () => { save.nick = nick($('n-name').value); $('n-name').value = save.nick; persist(); });
    $('n-code').addEventListener('input', () => { const v = cleanCode($('n-code').value); if ($('n-code').value !== v) $('n-code').value = v; $('n-join').disabled = v.length < 4; });
    for (const id of ['n-name', 'n-code']) $(id).addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.target.blur(); if (id === 'n-code' && !$('n-join').disabled) $('n-join').click(); } });
    tap('n-make', () => this.make()); tap('n-join', () => this.join(cleanCode($('n-code').value))); tap('n-back', () => { if (this.app.screen() === 'results' && this.on) { this.hide(); return; } if (this.link) { this.quit(); this.draw(); } else { this.note = ''; this.hide(); } }); tap('n-send', () => this.invite()); tap('n-go', () => this.start());
    addEventListener('pagehide', () => this.quit());
    const q = cleanCode(new URLSearchParams(location.search).get('sala')); if (q.length === 4) { history.replaceState(null, '', location.pathname); $('n-code').value = q; $('n-join').disabled = false; this.note = `Convite para a sala ${q}. Escreva seu nome e toque em Entrar.`; setTimeout(() => this.show(), 60); }
  }
  reset() { this.players = []; this.me = 0; this.opts = null; this.code = ''; this.busy = ''; this.note = ''; this.racing = false; this.at = null; this.serial = 0; this.seenN = 0; this.rows = null; this.scored = false; this.order = null; this.ready = new Set(); this.sent = 0; this.lastS = 0; this.start0 = 0; }
  get on() { return !!this.link && this.players.length > 0; }
  get host() { return !!this.link?.host; }
  show() { $('room').hidden = false; this.draw(); }
  hide() { $('room').hidden = true; }
  self() { const { save } = this.app; save.nick = nick($('n-name').value); $('n-name').value = save.nick; this.app.persist(); return { name: save.nick, team: save.team.formula % FREE, helmet: save.helmet }; }

  /* ---------- entrar e sair ---------- */
  make() {
    const s = this.app.save, me = this.self(); this.quit(); this.busy = 'Abrindo a sala…'; const cat = this.app.cat(); this.opts = cleanOpts({ cat, id: s.track[cat], laps: s.laps, level: Math.min(3, s.level === 4 ? 1 : s.level), ...(s.room || {}) });
    this.link = new Link({
      open: (code) => { this.busy = ''; this.code = code; this.players = [{ id: 0, ...me, pts: 0, wins: 0 }]; this.draw(); }, join: () => {}, fail: (w) => this.over(w),
      gone: (id) => { const p = this.players.find((q) => q.id === id); if (!p) return; this.players = this.players.filter((q) => q !== p); this.app.snack(`${p.name} saiu da sala`); const r = this.race(), c = r?.cars.find((k) => k.pid === id); if (c && !c.done && !c.out) r.adopt(c); this.ready.delete(id); this.launch(); this.tell(); },
      data: (id, m) => this.fromGuest(id, m),
    }); this.link.open(true); this.draw();
  }
  join(code) {
    if (code.length < 4) return; const me = this.self(); this.quit(); this.busy = `Entrando na sala ${code}…`; this.code = code;
    this.link = new Link({ open: () => {}, join: () => this.link.send(0, { k: 'hello', v: V, ...me }), fail: (w) => this.over(w), gone: () => this.over('fora'), data: (_, m) => this.fromHost(m) }); this.link.open(false, code); this.draw();
  }
  quit() { if (!this.link) return; const L = this.link; if (L.host) L.all({ k: 'bye', why: 'fechou' }); else L.send(0, { k: 'tchau' }); this.link = null; L.close(); this.reset(); }
  over(why) { // a sala acabou por algum motivo que não foi este jogador
    const L = this.link; this.link = null; L?.close(); const was = this.racing; this.reset(); this.note = WHY[why] || WHY.fora; const g = this.app.game();
    if (was && g?.setup.net) { g.race.alone(); if (this.app.screen() === 'loading') return; this.app.snack(g.race.me.done ? this.note : 'A sala caiu. Termine contra os robôs.'); if (this.app.screen() === 'results') this.results(); }
    else { this.draw(); if ($('room').hidden) this.app.snack(this.note); }
  }
  async invite() {
    const url = `${location.origin}${location.pathname}?sala=${this.code}`; try { if (navigator.share) { await navigator.share({ title: 'Reta Final', text: `Corre comigo no Reta Final! Sala ${this.code}`, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); this.app.snack('Link copiado'); } catch { this.app.snack(`Código da sala: ${this.code}`); }
  }

  /* ---------- mensagens ---------- */
  fromGuest(id, m) {
    const p = this.players.find((q) => q.id === id), refuse = (why) => { this.link.send(id, { k: 'bye', why }); this.link.drop(id); };
    if (m.k === 'hello') { if (p) return; if (m.v !== V) return refuse('versao'); if (this.players.length >= MAX) return refuse('cheia');
      let name = nick(m.name), n = 2; while (this.players.some((q) => q.name === name)) name = `${nick(m.name).slice(0, 10)} ${n++}`; let team = int(m.team, 0, FREE - 1, 0); if (this.players.some((q) => q.team === team)) team = [...Array(FREE).keys()].find((t) => !this.players.some((q) => q.team === t)) ?? team;
      this.players.push({ id, name, team, helmet: int(m.helmet, 0, 9, 0), pts: 0, wins: 0 }); this.app.snack(`${name} entrou`); this.app.sound.chime(false); this.tell(); return; }
    if (!p) return;
    if (m.k === 'team') { p.team = int(m.team, 0, FREE - 1, p.team); this.tell(); } else if (m.k === 'ready') { this.ready.add(id); this.launch(); }
    else if (m.k === 'c' && m.n === this.start0) { const r = this.race(), c = r?.cars.find((k) => k.pid === id); if (c && Array.isArray(m.c) && m.c[0] === c.id) r.hear(m.c); } else if (m.k === 'tchau') { this.link.drop(id); this.link.on.gone(id); }
  }
  fromHost(m) {
    if (m.k === 'bye') { this.over(m.why); return; }
    if (m.k === 'room' && m.n > this.seenN) { this.seenN = m.n; this.busy = ''; this.me = m.you; this.players = m.players.slice(0, MAX).map((p) => ({ id: p.id | 0, name: nick(p.name), team: int(p.team, 0, FREE - 1, 0), helmet: int(p.helmet, 0, 9, 0), pts: p.pts | 0, wins: p.wins | 0 })); this.opts = cleanOpts(m.opts); this.live = !!m.live; this.draw(); if (this.app.screen() === 'results' && this.racing) this.results(); return; }
    if (m.k === 'start' && m.n > this.start0) { this.begin(m.setup, m.n); return; }
    if (m.k === 's' && m.n === this.start0) { const r = this.race(); this.lastS = performance.now(); if (Number.isFinite(m.at)) this.at = m.at; if (!r) return; if (r.elim && Number.isFinite(m.left)) { r.cut = m.cut; r.left = m.left; for (const a of m.c) if (a[12] && r.cars[a[0]] && !r.cars[a[0]].out) r.axe(r.cars[a[0]], a[12]); if (m.left < 2 && !r.me.done) r.stop(r.me); } for (const a of m.c) r.hear(a); return; }
    if (m.k === 'rows' && m.n === this.start0) { this.rows = m; if (this.app.screen() === 'results') this.results(); }
  }
  tell() { if (!this.host) return; this.serial++; for (const p of this.players) if (p.id) this.link.send(p.id, { k: 'room', n: this.serial, you: p.id, players: this.players, opts: this.opts, live: this.racing && !this.scored }); this.draw(); if (this.app.screen() === 'results' && this.racing) this.results(); }

  /* ---------- corrida ---------- */
  race() { const g = this.app.game(); return g?.setup.net && this.racing && g.setup.n === this.start0 ? g.race : null; }
  start() {
    if (!this.host || this.players.length < 2 || this.app.loading()) return; const o = this.opts, N = this.players.length, bots = o.level < 0 ? [] : DRIVERS.map((d, i) => [i, d.skill + Math.random() * 0.35]).sort((a, b) => b[1] - a[1]).slice(0, 12 - N).sort((a, b) => b[1] - a[1]).map(([i]) => i);
    const last = this.order, line = [...this.players].sort((a, b) => (last ? last.indexOf(b.id) - last.indexOf(a.id) : Math.random() - 0.5)); // quem chegou atrás larga na frente
    const seen = {}, people = line.map((p, i) => { let code = p.name.normalize('NFD').replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 3) || 'PIL'; seen[code] = (seen[code] || 0) + 1; if (seen[code] > 1) code = code.slice(0, 2) + seen[code]; return { pid: p.id, slot: bots.length + i, name: p.name, code, team: p.team, helmet: p.helmet }; });
    const setup = { ...o, elim: o.mode === 'elim', level: Math.max(0, o.level), people, bots, goAt: +(5.7 + Math.random() * 1.1).toFixed(3) }, n = this.start0 + 1; this.app.save.room = o; this.app.persist(); this.link.all({ k: 'start', n, setup }); this.begin(setup, n); this.tell();
  }
  begin(s, n) {
    const o = cleanOpts({ ...s, mode: s.elim ? 'elim' : 'race' }), ok = Array.isArray(s.people) && s.people.length <= MAX && Array.isArray(s.bots) && s.people.some((p) => p.pid === this.me); this.start0 = n; if (!ok) return;
    const people = s.people.map((p, i) => ({ pid: p.pid | 0, slot: s.bots.length + i, name: nick(p.name), code: nick(p.code).slice(0, 3), team: int(p.team, 0, FREE - 1, 0), helmet: int(p.helmet, 0, 9, 0), me: p.pid === this.me })), bots = s.bots.filter((b) => DRIVERS[b]).slice(0, 12 - people.length);
    Object.assign(this, { racing: true, at: null, rows: null, scored: false, ready: new Set(), lastS: 0, waitT: performance.now() }); this.hide();
    this.app.race({ net: true, n, cat: o.cat, id: o.id, laps: o.laps, level: Math.max(0, o.level), wet: o.wet, rev: o.rev, elim: !!s.elim, host: this.host, people, bots, field: people.length + bots.length, goAt: Math.max(5, Math.min(9, +s.goAt || 6)), team: people.find((p) => p.me).team, helmet: people.find((p) => p.me).helmet });
  }
  loaded() { if (!this.link) { this.race0()?.alone(); return; } if (this.host) { this.ready.add(0); this.waitT = performance.now(); this.launch(); } else this.link.send(0, { k: 'ready' }); }
  race0() { return this.app.game()?.race; }
  launch() { if (!this.host || this.at !== null || !this.racing || !this.ready.has(0)) return; const late = performance.now() - this.waitT > 25000; if (!late && !this.players.every((p) => this.ready.has(p.id) || !this.race()?.cars.some((c) => c.pid === p.id))) return; this.at = this.link.now() + 1000; }
  // Quanto a corrida deve andar neste quadro para ficar no mesmo instante em todos os aparelhos.
  step(race, dt) {
    if (!this.link || !this.racing) return dt; const n = performance.now(); this.launch(); let d = 0; const quiet = !this.host && this.at !== null && n - this.lastS > 1600;
    if (this.at !== null && !quiet) { d = (this.link.now() - this.at) / 1000 - race.clock; if (d > 0.7) { if (this.host) this.at += (d - 0.05) * 1000; else { race.clock += d - 0.05; if (race.state !== 'grid') race.time += d - 0.05; } d = 0.05; } d = Math.max(0, d); }
    this.idle = this.at === null ? 'Esperando os outros carregarem' : quiet ? 'Esperando sinal de quem criou a sala' : '';
    if (n - this.sent > 48) { this.sent = n; if (this.host) this.link.all({ k: 's', n: this.start0, at: this.at, left: race.elim ? race.left : 0, cut: +race.cut.toFixed(2), c: race.cars.map((c) => { if (!c.remote) return race.tell(c); if (!c.far?.raw) return null; const a = [...c.far.raw]; a[12] = c.out ? +c.out.toFixed(3) : 0; return a; }).filter(Boolean) }); else if (this.at !== null) this.link.send(0, { k: 'c', n: this.start0, c: race.tell(race.me) }); }
    if (this.host && n - (this.rowT || 0) > 900) { this.rowT = n; this.score(race); }
    return d;
  }
  score(race) {
    const H = race.cars.filter((c) => c.human); if (!H.some((c) => c.done || c.out)) return; const end = H.every((c) => c.done || c.out || c.gone); if (!this.firstEnd || this.firstEnd.n !== this.start0) this.firstEnd = { n: this.start0, t: performance.now() };
    const all = race.results(), late = performance.now() - this.firstEnd.t > 90000, rows = all.map((r) => { const c = race.cars[r.id]; return [r.id, +r.time.toFixed(3), race.elim ? (c.out ? 2 : race.left < 2 ? 0 : 1) : c.done ? 0 : 1]; });
    if ((end || late) && !this.scored) { this.scored = true; const L = all.filter((r) => r.human).map((r) => race.cars[r.id].pid).filter((id) => this.players.some((p) => p.id === id)); this.order = [...L, ...this.players.map((p) => p.id).filter((id) => !L.includes(id))]; L.forEach((id, i) => { const p = this.players.find((q) => q.id === id); p.pts += POINTS[i]; if (!i) p.wins++; }); this.rows = { k: 'rows', n: this.start0, rows, end: true }; this.link.all(this.rows); this.tell(); return; }
    this.rows = { k: 'rows', n: this.start0, rows, end: this.scored }; this.link.all(this.rows); if (this.app.screen() === 'results') this.results();
  }
  // Tela de resultado: atualiza enquanto os amigos ainda correm.
  results() {
    const g = this.app.game(), race = g.race, R = this.rows?.rows?.filter((r) => race.cars[r[0]]) || race.results().map((r) => [r.id, r.time, race.elim ? (r.out ? 2 : race.left > 1 ? 1 : 0) : r.done ? 0 : 1]), i = R.findIndex((r) => race.cars[r[0]].player), t0 = R[0]?.[1] || 0, on = this.on, end = !on || !!this.rows?.end;
    const li = (k, team, name, val, me, mate) => { const e = node('li', { className: me ? 'me' : mate ? 'mate' : '' }, node('span', { textContent: String(k) }), node('i'), node('span', { textContent: name }), node('em', { textContent: val })); e.children[1].style.background = TEAMS[team].main; return e; };
    if (i >= 0) { $('r-pos').textContent = `${i + 1}º`; $('r-title').textContent = i === 0 ? 'Vitória' : i < 3 ? 'Pódio' : i < R.length / 2 ? 'Boa corrida' : 'Na próxima vai'; }
    $('r-list').replaceChildren(...R.map(([id, t, s], k) => { const c = race.cars[id]; return li(k + 1, c.team, c.name, race.elim ? (s === 2 ? `saiu em ${clock(t, 0)}` : s ? 'na pista' : 'venceu') : s && c.human && !c.gone ? 'correndo' : k ? `+${Math.max(0, t - t0).toFixed(1)}` : clock(t, 1), c.player, c.human); })); $('r-list').classList.toggle('few', R.length < 7);
    $('r-champ').hidden = !on; if (on) { $('r-champ').firstElementChild.textContent = 'Placar da sala'; $('r-points').replaceChildren(...[...this.players].sort((a, b) => b.pts - a.pts).map((p, k) => li(k + 1, p.team, p.name, `${p.pts} pt${p.wins ? `, ${p.wins} vit.` : ''}`, p.id === this.me))); }
    $('r-replay').hidden = true; $('r-next').textContent = on ? (this.host ? (end ? 'Correr de novo' : 'Esperando os outros') : 'Ver a sala') : 'Menu'; $('r-next').disabled = on && this.host && (!end || this.players.length < 2); $('r-next').classList.remove('alt'); $('r-again').hidden = !on || !this.host; $('r-again').textContent = 'Mudar a corrida'; $('r-again').classList.add('alt'); $('r-again').disabled = !end; $('r-menu').textContent = 'Sair da sala'; $('r-menu').hidden = !on;
  }
  next() { if (!this.on) this.app.leave(); else if (this.host) this.start(); else this.show(); }

  /* ---------- tela da sala ---------- */
  draw() {
    const on = this.on, wait = !!this.busy; $('n-in').hidden = on; $('n-room').hidden = !on; $('n-note').textContent = this.busy || this.note || ''; $('n-note').hidden = !$('n-note').textContent || on; $('n-make').disabled = wait; $('n-join').disabled = wait || cleanCode($('n-code').value).length < 4; $('n-title').textContent = on ? 'Sala' : 'Correr com amigos'; $('n-big').textContent = on ? this.code : ''; $('n-back').textContent = !this.link ? 'Voltar' : !on ? 'Cancelar' : this.app.screen() === 'results' ? 'Ver o resultado' : 'Sair da sala'; if (!on) return;
    if (this.qr !== this.code) { this.qr = this.code; this.paint(); }
    const mine = this.players.find((p) => p.id === this.me), o = this.opts, H = this.host, busy = H ? this.racing && !this.scored : this.live;
    $('n-list').replaceChildren(...this.players.map((p) => { const e = node('li', { className: p.id === this.me ? 'me' : '' }, node('i'), node('b', { textContent: p.name }), node('span', { textContent: [p.id === this.me && 'você', p.id === 0 && 'criou a sala', (p.pts || p.wins) && `${p.pts} pontos`].filter(Boolean).join(', ') })); e.children[0].style.background = `linear-gradient(115deg,${TEAMS[p.team].main} 60%,${TEAMS[p.team].second} 60%)`; return e; }));
    $('n-teams').replaceChildren(...TEAMS.slice(0, FREE).map((t, i) => { const b = node('button', { type: 'button' }); b.style.background = `linear-gradient(115deg,${t.main} 58%,${t.second} 58% 82%,${t.detail} 82%)`; b.setAttribute('aria-label', `Equipe ${t.name}`); b.setAttribute('aria-pressed', String(mine?.team === i)); b.addEventListener('click', () => { this.app.sound.tap(); if (H) { mine.team = i; this.tell(); } else this.link.send(0, { k: 'team', team: i }); }); return b; }));
    const rows = [['cat', 'Veículo', [['formula', 'Fórmula'], ['moto', 'Moto']]], ['id', 'Pista', byCat(o.cat).map((t) => [t.id, t.name])], ['mode', 'Modo', [['race', 'Corrida'], ['elim', 'Eliminação']]], ['laps', 'Voltas', LAP_OPTIONS.map((n) => [n, String(n)])], ['level', 'Robôs', [[-1, 'Sem'], ...LEVELS.slice(0, 4).map((l, i) => [i, l.name])]], ['wet', 'Tempo', [[false, 'Seco'], [true, 'Chuva']]], ['rev', 'Sentido', [[false, 'Normal'], [true, 'Invertido']]]].filter(([k]) => !(k === 'laps' && o.mode === 'elim'));
    $('n-opts').hidden = !H; $('n-sum').hidden = H; $('n-go').hidden = !H;
    if (H) $('n-opts').replaceChildren(...rows.map(([k, label, vals]) => { const id = `no-${k}`, seg = node('div', { className: 'seg' }); seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', id); seg.append(...vals.map(([v, t]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(o[k] === v)); b.addEventListener('click', () => { this.app.sound.tap(); this.opts = cleanOpts({ ...this.opts, [k]: v }); this.tell(); }); return b; })); return node('div', { className: 'row' }, node('span', { id, textContent: label }), seg); }));
    else { const t = TRACKS.find((q) => q.id === o.id); $('n-sum').replaceChildren(node('b', { textContent: `${o.cat === 'moto' ? 'Moto' : 'Fórmula'} em ${t.name}` }), node('span', { textContent: `${o.mode === 'elim' ? 'Eliminação' : `${o.laps} voltas`}, ${o.level < 0 ? 'sem robôs' : `robôs no ${LEVELS[o.level].name.toLowerCase()}`}, ${o.wet ? 'chuva' : 'seco'}${o.rev ? ', sentido invertido' : ''}` }), node('span', { textContent: busy ? 'Uma corrida está acontecendo. Você entra na próxima.' : 'Quem criou a sala escolhe a corrida e dá a largada.' })); }
    $('n-go').disabled = this.players.length < 2 || busy; $('n-go').textContent = this.players.length < 2 ? 'Esperando amigos' : busy ? 'Corrida em andamento' : `Correr com ${this.players.length} pessoas`;
  }
  async paint() {
    try { const { default: qrcode } = await import('../vendor/qrcode.js'), q = qrcode(0, 'M'); q.addData(`${location.origin}${location.pathname}?sala=${this.code}`); q.make(); const n = q.getModuleCount(), k = 6, c = $('n-qr'), x = c.getContext('2d'); c.width = c.height = (n + 6) * k; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#15161a'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 3) * k, (i + 3) * k, k, k); } catch { /* o código escrito basta */ }
  }
}
