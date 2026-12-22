// Junta tudo: telas, corrida, câmera, desenho e qualidade automática.
import * as THREE from '../vendor/three.module.min.js';
import { TEAMS, TRACKS, SPECS, LEVELS, TYRES, LAP_OPTIONS, POINTS, DRIVERS, byCat } from './data.js';
import { buildTrack, angDiff } from './track.js';
import { Race } from './sim.js';
import { buildWorld } from './world.js';
import { makeVehicle, poseVehicle, HELMETS, blobTexture } from './models.js';
import { Effects } from './fx.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Hud, $, clock, node, trackPath } from './hud.js';
import { save, persist, connect } from './store.js';
import { THEMES } from './themes.js';
import { Music } from './music.js';
import { Ghost } from './ghost.js';
import { Layout } from './layout.js';
import { Tilt } from './tilt.js';
import { Pad, Focus, ACTIONS, HELP } from './pad.js';
import { Radio } from './radio.js';
import { Replay, trackside } from './replay.js';
import { multiplier } from './skills.js';
import { tuned, partsOf, buy, PARTS_, COST, MAXP, levelOf, pay, rivals, adapt, ADAPT, MEDALS, medalTimes, medalFor } from './career.js';
import { Room } from './room.js';
import { MISSIONS, missionsOf, goalsOf, starsOf, total, open, judge, daily, today, yesterday, PRIZES, prizeFor } from './missions.js';

const body = document.body, clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0); renderer.autoClear = false;
const camera = new THREE.PerspectiveCamera(58, 1, 0.25, 5200);
const sound = new Sound(), music = new Music(), tilt = new Tilt(), hud = new Hud(), tracks = new Map();
// Com chuva a pista é outra: menos aderência muda o ponto de freada de todo mundo.
const always = (id) => !!THEMES[TRACKS.find((t) => t.id === id).theme].wet, keyOf = (id, wet, rev) => `${id}${rev ? '~inv' : ''}${wet && !always(id) ? '~chuva' : ''}`;
const trackOf = (id, wet, rev) => { const k = keyOf(id, wet, rev); if (!tracks.has(k)) { let d = TRACKS.find((t) => t.id === id); if (wet && !always(id)) d = { ...d, wet: true, grip: d.grip * 0.87 }; if (rev) d = { ...d, pts: [d.pts[0], ...d.pts.slice(1).reverse()] }; tracks.set(k, buildTrack(d, SPECS[d.cat])); } return tracks.get(k); };

const frame = () => new Promise((r) => setTimeout(r, 30));
let picked = { formula: null, moto: null }, tab = 'controles', note = '';
let screen = 'boot', cat = 'formula', game = null, paused = false, ratio = 1, busy = false;
const go = (s) => { screen = s; body.dataset.screen = s; };
const input = new Input((a) => { if (a === 'pause') togglePause(); else if (a === 'camera') nextCam(); else if (a === 'respawn' && game && !game.race.me.done) game.race.respawn(); else if (a === 'rewind') rewind(); });
let snackT = 0; const snack = (t) => { $('snack').textContent = t; $('snack').classList.add('on'); clearTimeout(snackT); snackT = setTimeout(() => $('snack').classList.remove('on'), 3200); };
const focus = new Focus(), pad = input.pad = new Pad(save, (what, x) => {
  if (what === 'here') snack(`${x} conectado`); else if (what === 'gone') { snack('Controle desconectado'); focus.clear(); body.dataset.pad = '0'; if (x) togglePause(true); }
  else if (what === 'used') { body.dataset.pad = '1'; if (screen === 'race' && game && !paused) hud.hint(tip(), 6); } else { body.dataset.pad = '0'; focus.clear(); }
  if (!$('panel').hidden && tab === 'joystick') drawOptions();
});
const radio = new Radio(save, (t) => hud.radio(t, 4.5));

/* ---------- vitrine dos menus ---------- */
const show = new THREE.Scene(), showCam = new THREE.PerspectiveCamera(26, 1, 0.1, 100), stage = {};
function studio() {
  const e = new THREE.Scene(); e.background = new THREE.Color('#5a5f69');
  for (const [x, y, z, w, h, c] of [[0, 7, 0, 7, 4, 5], [8, 3, 4, 3, 7, 3.4], [-8, 3, 2, 3, 7, 2.2], [0, 2, -9, 12, 2, 2.6]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); }
  const p = new THREE.PMREMGenerator(renderer); show.environment?.dispose?.(); show.environment = p.fromScene(e, 0.03).texture; p.dispose();
}
studio(); const lampA = new THREE.DirectionalLight('#fff', 2.6); lampA.position.set(4, 8, 6); show.add(lampA, new THREE.HemisphereLight('#fff', '#667', 0.7));
function stageCar(c) {
  const key = `${save.team[c]}|${save.helmet}`; if (stage[c]?.key === key) return stage[c].v;
  if (stage[c]) { show.remove(stage[c].v.root); scrap(stage[c].v); } const v = makeVehicle(c, save.team[c], '7', save.helmet); show.add(v.root); stage[c] = { key, v }; return v;
}
function drawShow(t, dt) {
  const W = innerWidth, H = innerHeight, wide = W > H; renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.clear();
  const one = (c, x, y, w, h, spin, pose, room = 0.97) => {
    const v = stageCar(c), other = stage[c === 'moto' ? 'formula' : 'moto']; if (other) other.v.root.visible = false; v.root.visible = true; v.root.rotation.y = spin; poseVehicle(v, pose, dt);
    const long = c === 'moto' ? 2.5 : 5.9, a = w / h, f = 2 * Math.tan((13 * Math.PI) / 180), dist = Math.max(long / (f * a), (c === 'moto' ? 1.75 : 2.7) / f) * room; showCam.aspect = a; showCam.updateProjectionMatrix(); const cy = c === 'moto' ? 0.68 : 0.42; showCam.position.set(0, cy + dist * 0.2, dist); showCam.lookAt(0, cy, 0);
    renderer.setViewport(x, H - y - h, w, h); renderer.clearDepth(); renderer.render(show, showCam);
  };
  if (screen === 'title') {
    const lean = Math.sin(t * 0.7) * 0.5;
    if (wide) { one('formula', 0, H * 0.2, W * 0.53, H * 0.52, 0.82 + Math.sin(t * 0.4) * 0.12, { v: 30, yaw: 0, steer: Math.sin(t * 0.8) * 0.5, brk: 0 }, 1.14); one('moto', W * 0.5, H * 0.18, W * 0.5, H * 0.58, -0.62 + Math.sin(t * 0.35) * 0.1, { v: 40, yaw: -0.12 + lean * 0.22, steer: 0.1, brk: 0 }, 1.2); }
    else { one('formula', 0, H * 0.13, W, H * 0.26, 0.82 + Math.sin(t * 0.4) * 0.12, { v: 30, yaw: 0, steer: Math.sin(t * 0.8) * 0.5, brk: 0 }, 1.14); one('moto', W * 0.1, H * 0.55, W * 0.8, H * 0.31, -0.62 + Math.sin(t * 0.35) * 0.1, { v: 40, yaw: -0.12 + lean * 0.22, steer: 0.1, brk: 0 }, 1.2); }
  } else { const r = document.querySelector('.garage').getBoundingClientRect(), top = r.top - 8, hh = Math.max(120, $('team-name').getBoundingClientRect().top - top + 8); one(cat, r.left - 14, top, r.width + 14, hh, 0.75 + t * 0.3, { v: 0, yaw: 0, steer: Math.sin(t * 0.6) * 0.6, brk: 0 }); }
}

/* ---------- menus ---------- */
const press = (box, items, current, make, pick) => box.replaceChildren(...items.map((it, i) => { const b = node('button', { type: 'button' }); make(b, it, i); b.setAttribute('aria-pressed', String(current(it, i))); b.addEventListener('click', () => { sound.tap(); pick(it, i); persist(); drawSetup(); }); return b; }));
function drawSetup() {
  body.dataset.cat = cat; $('cat-name').textContent = cat === 'moto' ? 'Moto' : 'Fórmula'; $('team-name').textContent = TEAMS[save.team[cat]].name;
  const stars = total(save), locked = (kind, i) => { const p = prizeFor(kind, i); return p && stars < p.at ? p : null; }, shut = (b, p) => { b.disabled = true; b.classList.add('locked'); b.setAttribute('aria-label', `${p.name}, abre com ${p.at} estrelas`); b.append(node('small', { textContent: `${p.at}★` })); };
  press($('teams'), TEAMS, (_, i) => i === save.team[cat], (b, t, i) => { b.style.background = `linear-gradient(115deg,${t.main} 58%,${t.second} 58% 82%,${t.detail} 82%)`; b.setAttribute('aria-label', `Equipe ${t.name}`); const p = locked('team', i); if (p) shut(b, p); }, (_, i) => { save.team[cat] = i; });
  press($('helmets'), HELMETS, (_, i) => i === save.helmet, (b, h, i) => { b.style.background = `linear-gradient(#0000 42%,#15161a 42% 66%,#0000 66%),${h}`; b.setAttribute('aria-label', `Capacete ${i + 1}`); const p = locked('helmet', i); if (p) shut(b, p); }, (_, i) => { save.helmet = i; });
  const mode = save.mode, c = save.champ, run = c && c.cat === cat && c.round > 0 && c.round < 3 ? c.round : 0, champ = mode === 'champ', wet = save.wet && !champ, rev = save.rev && !champ;
  body.dataset.mode = mode;
  press($('modes'), [['race', 'Corrida'], ['champ', 'Copa'], ['elim', 'Eliminação'], ['trial', 'Relógio'], ['mission', 'Missões']], ([k]) => k === mode, (b, [, t]) => { b.textContent = t; }, ([k]) => { save.mode = k; });
  if (mode === 'mission') drawMissions(stars);
  else press($('tracks'), byCat(cat), (t, i) => (champ ? i === run : t.id === save.track[cat]), (b, t, i) => {
    const T = trackOf(t.id), m = trackPath(T, 300, 200, 12), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 300 200'); let d = ''; for (let i = 0; i < T.n; i += 4) d += `${i ? 'L' : 'M'}${m.at(T.px[i], T.pz[i]).map((v) => v.toFixed(1)).join(' ')}`; p.setAttribute('d', `${d}Z`); s.append(p);
    const bt = save.best[keyOf(t.id, wet, rev)], M = mode === 'trial' ? medalTimes(t.id, trackOf(t.id, wet, rev), T) : null, got = M ? medalFor(bt, M) : 0; b.disabled = champ; b.append(s, node('div', {}, node('b', { textContent: champ ? `${i + 1}. ${t.name}` : t.name }), node('span', { textContent: M ? (got ? `Medalha: ${MEDALS[got - 1][1].toLowerCase()}. ` : '') + (got < 4 ? `Falta ${MEDALS[got][1].toLowerCase()}: ${clock(M[got], 1)}` : 'Nada mais a provar') : champ && i < run ? 'Etapa concluída' : t.note }), node('span', { textContent: `${(t.length / 1000).toFixed(1).replace('.', ',')} km${bt ? `, sua melhor volta ${clock(bt)}` : ''}` })));
  }, (t) => { save.track[cat] = t.id; });
  press($('levels'), LEVELS, (_, i) => i === (run && champ ? c.level : save.level), (b, l) => { b.textContent = l.name; b.disabled = !!run && champ; }, (_, i) => { save.level = i; });
  press($('laps'), LAP_OPTIONS, (n) => n === (run && champ ? c.laps : save.laps), (b, n) => { b.textContent = String(n); b.disabled = !!run && champ; }, (n) => { save.laps = n; });
  press($('sky'), [[false, 'Seco'], [true, 'Chuva']], ([v]) => v === save.wet, (b, [, t]) => { b.textContent = t; }, ([v]) => { save.wet = v; });
  press($('ways'), [[false, 'Normal'], [true, 'Invertido']], ([v]) => v === save.rev, (b, [, t]) => { b.textContent = t; }, ([v]) => { save.rev = v; });
  press($('tyres'), TYRES, (_, i) => i === save.tyre, (b, t) => { b.textContent = t.name; }, (_, i) => { save.tyre = i; });
  const soak = always(save.track[cat]), hide = (id, v) => { $(id).hidden = v; }, worn = save.wear && mode !== 'trial'; hide('row-lv', mode === 'trial'); hide('row-lp', mode === 'elim'); hide('row-sk', champ || soak); hide('row-rv', champ); hide('row-ty', !worn); hide('rules', mode === 'mission');
  $('b-note').textContent = `${!worn ? '' : save.tyre === 0 ? 'Macio: mais rápido, bom para até 3 voltas. ' : save.tyre === 1 ? 'Médio: equilibrado, aguenta umas 5 voltas. ' : 'Duro: mais lento, aguenta 8 voltas. '}${mode !== 'trial' && save.level === ADAPT ? 'Adaptável: os rivais acompanham o seu nível.' : ''}`; $('b-note').hidden = !$('b-note').textContent;
  $('rules-t').textContent = [mode !== 'trial' && `nível ${LEVELS[run && champ ? c.level : save.level].name.toLowerCase()}`, mode !== 'elim' && `${run && champ ? c.laps : save.laps} voltas`, !champ && !soak && (save.wet ? 'chuva' : 'seco'), !champ && save.rev && 'sentido invertido', worn && `pneu ${TYRES[save.tyre].name.toLowerCase()}`].filter(Boolean).join(', ');
  drawShop();
  $('mode-note').textContent = champ ? (run ? `Você tem ${c.pts['VOCÊ'] || 0} pontos em ${run} de 3 etapas.` : 'Três etapas seguidas. Cada chegada vale ponto e o campeão sai na última.') : mode === 'trial' ? (() => { const id = save.track[cat], M = medalTimes(id, trackOf(id, wet, rev), trackOf(id)), n = medalFor(save.best[keyOf(id, wet, rev)], M); return `Pista livre, só você e o seu fantasma. ${n < 4 ? `Próxima medalha: ${MEDALS[n][1].toLowerCase()}, em ${clock(M[n], 1)}.` : 'Todas as medalhas desta pista são suas.'}`; })() : mode === 'elim' ? 'A cada 14 segundos o último colocado sai. Vence quem sobrar.' : mode === 'mission' ? `${stars} de ${MISSIONS.length * 3} estrelas${(() => { const p = PRIZES.find((q) => q.at > stars); return p ? `. Próximo prêmio: ${p.name}, com ${p.at}` : '. Todos os prêmios são seus'; })()}.` : '';
  $('mode-note').hidden = mode === 'race'; $('race').textContent = champ ? (run ? `Correr etapa ${run + 1}` : 'Começar campeonato') : mode === 'trial' ? 'Marcar tempo' : mode === 'mission' ? 'Começar missão' : 'Correr'; $('race2').hidden = !(champ && run);
}
const num = (n) => Math.round(n).toLocaleString('pt-BR');
function drawShop() {
  const L = levelOf(save.xp), P = partsOf(save, cat); $('driver').textContent = `Nível ${L.n}, ${num(save.cr)} créditos`; $('s-title').textContent = `Oficina: ${cat === 'moto' ? 'moto' : 'fórmula'}`; $('s-cr').textContent = `${num(save.cr)} créditos`; $('s-lv').textContent = `Piloto nível ${L.n}`; $('s-xp').style.width = `${(L.left / L.need) * 100}%`;
  $('s-parts').replaceChildren(...Object.entries(PARTS_).map(([k, [name, what]]) => {
    const n = P[k] || 0, b = node('button', { type: 'button', className: 'btn', textContent: n >= MAXP ? 'No máximo' : num(COST[n]) }), pips = node('i', { className: 'pips' }, ...Array.from({ length: MAXP }, (_, i) => node('u', { className: i < n ? 'on' : '' }))); b.disabled = n >= MAXP || save.cr < COST[n]; b.setAttribute('aria-label', n >= MAXP ? `${name} no máximo` : `Melhorar ${name} por ${COST[n]} créditos`);
    b.addEventListener('click', () => { if (buy(save, cat, k)) { sound.chime(true); persist(); drawShop(); } }); return node('div', { className: 'part' }, node('div', {}, node('b', { textContent: name }), node('span', { textContent: what })), pips, b);
  }));
}
const starRow = (bits) => { const s = node('i', { className: 'stars' }); s.setAttribute('aria-label', `${starsOf(bits)} de 3 estrelas`); s.setAttribute('role', 'img'); for (let i = 0; i < 3; i++) s.append(node('u', { className: (bits >> i) & 1 ? 'on' : '', textContent: '★' })); return s; };
const dayBits = () => (save.daily.day === today() ? save.daily[`s-${cat}`] || 0 : 0), streak = () => ((save.daily.last || 0) >= yesterday() ? save.daily.n : 0);
const about = (m) => { const t = TRACKS.find((q) => q.id === m.track); return `${t.name}, ${m.laps} voltas${m.trial ? ', contra o relógio' : m.field === 2 ? ', duelo' : `, largada em ${m.slot + 1}º`}${m.wet || always(m.track) ? ', chuva' : ''}`; };
function drawMissions() {
  const L = missionsOf(cat), D = daily(cat), all = [D, ...L], next = L.find((m, i) => open(save, cat, i) && !((save.stars[m.id] || 0) & 1)); if (!all.some((m) => m.id === picked[cat])) picked[cat] = (next || D).id;
  const box = $('missions'), top = box.scrollTop;
  press(box, all, (m) => m.id === picked[cat], (b, m, i) => {
    const day = i === 0, bits = day ? dayBits() : save.stars[m.id] || 0, free = day || open(save, cat, i - 1); b.disabled = !free; b.className = day ? 'day' : ''; const n = streak();
    b.append(node('div', {}, node('b', { textContent: day ? m.name : `${i}. ${m.name}` }), node('span', { textContent: free ? `${about(m)}${day && n ? `. ${n} ${n > 1 ? 'dias seguidos' : 'dia feito'}` : ''}` : 'Cumpra outra missão para abrir' })), starRow(bits));
    if (free && m.id === picked[cat]) b.append(node('ol', {}, ...goalsOf(m).map((g, k) => node('li', { className: (bits >> k) & 1 ? 'on' : '', textContent: g.t }))));
  }, (m) => { picked[cat] = m.id; });
  if (box.shown !== cat) { box.shown = cat; box.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); } else box.scrollTop = top;
}
const YN = [[true, 'Sim'], [false, 'Não']];
const OPTIONS = {
  controles: ['Toque', [['control', 'Direção', [['drag', 'Deslizar'], ['arrows', 'Setas'], ['tilt', 'Inclinar']]], ['sens', 'Resposta', [[1.35, 'Suave'], [1, 'Normal'], [0.75, 'Rápida']]], ['pedals', 'Pedais', [['graded', 'Graduais'], ['simple', 'Tudo ou nada']]], ['auto', 'Acelerar sozinho', YN]]],
  joystick: ['Joystick', [['curve', 'Analógico', [[0, 'Direto'], [1, 'Normal'], [2, 'Suave']]], ['dead', 'Zona morta', [[0.05, 'Pequena'], [0.1, 'Média'], [0.2, 'Grande']]], ['rumble', 'Vibração', [[1, 'Forte'], [0.5, 'Fraca'], [0, 'Sem']]], ['glyphs', 'Símbolos', [['auto', 'Auto'], ['ps', '✕ ○'], ['xbox', 'A B'], ['switch', 'B A']]]]],
  ajudas: ['Ajudas', [['assist', 'Ajuda na curva', [[0, 'Sem'], [1, 'Média'], [2, 'Alta']]], ['abs', 'Freio ABS', YN], ['tc', 'Controle de tração', YN], ['brake', 'Freio automático', YN], ['guide', 'Linha-guia', YN], ['wear', 'Desgaste de pneu', YN]]],
  som: ['Som e imagem', [['sound', 'Efeitos', [[1, 'Alto'], [0.4, 'Baixo'], [0, 'Mudo']]], ['music', 'Música', [[0.9, 'Alta'], [0.6, 'Média'], [0.3, 'Baixa'], [0, 'Sem']]], ['radio', 'Engenheiro', [['voz', 'Voz'], ['texto', 'Texto'], ['off', 'Sem']]], ['quality', 'Imagem', [['auto', 'Auto'], ['high', 'Bonita'], ['low', 'Leve']]]]],
  carreira: ['Carreira', null],
};
const steering = () => (save.control === 'tilt' && !tilt.on ? 'drag' : save.control);
// O sensor só pode ser ligado a partir de um toque, então isto roda dentro do clique.
async function wake(quiet) {
  if (save.control !== 'tilt') { tilt.stop(); return true; }
  const r = await tilt.start(); if (r === 'ok') { note = ''; applyOptions(); return true; }
  note = r === 'negado' ? 'O acesso ao movimento foi negado. Libere em Ajustes do navegador para esta página e tente de novo.' : 'O sensor de movimento não respondeu neste aparelho. Feche o jogo, abra de novo e aceite quando ele pedir acesso ao movimento.';
  if (!quiet) { save.control = 'drag'; persist(); } applyOptions(); return false;
}
async function choose(k, v) {
  save[k] = v; note = ''; persist(); if (k === 'control') { if (v === 'tilt') { note = 'Procurando o sensor…'; drawOptions(); } await wake(false); }
  applyOptions(); drawOptions(); if (game && ['control', 'auto', 'pedals'].includes(k)) hud.hint(tip(), 5);
}
function drawOptions() {
  $('o-tabs').replaceChildren(...Object.entries(OPTIONS).map(([k, [t]]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(k === tab)); b.addEventListener('click', () => { tab = k; sound.tap(); drawOptions(); }); return b; }));
  const list = OPTIONS[tab][1], s = save.stats, box = $('opts'); $('o-tools').hidden = tab !== 'controles'; $('p-zero').hidden = !tilt.on; box.className = list ? '' : 'career';
  if (!list) { const f = (v, t) => node('p', {}, node('b', { textContent: v }), node('span', { textContent: t })); box.replaceChildren(f(String(s.races), 'corridas'), f(String(s.wins), 'vitórias'), f(String(total(save)), 'estrelas'), f(String(Math.round(s.km)), 'km rodados'), f(String(s.passes), 'ultrapassagens'), f(String(s.crashes), 'batidas e quedas')); return; }
  if (tab === 'joystick') $('o-tools').hidden = true;
  box.replaceChildren(...(tab === 'joystick' ? padPanel() : []), ...list.map(([k, label, vals]) => { const id = `o-${k}`, seg = node('div', { className: 'seg' }); seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', id); seg.append(...vals.map(([v, t]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(save[k] === v)); b.addEventListener('click', () => { sound.tap(); choose(k, v); }); return b; })); return node('div', { className: 'row' }, node('span', { id, textContent: label }), seg); }));
  if (note && tab === 'controles') { const p = node('p', { className: 'note', textContent: note }); p.setAttribute('role', 'status'); box.append(p); }
}
function padPanel() {
  if (!pad.now) return [node('div', { className: 'note how' }, node('b', { textContent: 'Conectar um controle' }), node('span', { textContent: 'PS4: segure Share e PS juntos até a luz piscar. Xbox: ligue e segure o botão de parear. Outros: use o modo de pareamento do aparelho.' }), node('span', { textContent: 'Depois abra Ajustes, Bluetooth e toque no controle. Volte aqui e aperte qualquer botão.' }))];
  const wait = pad.catching?.action, g = node('div', { className: 'binds' }, ...Object.entries(ACTIONS).map(([k, t]) => { const b = node('button', { type: 'button', className: wait === k ? 'wait' : '' }, node('span', { textContent: t }), node('b', { textContent: wait === k ? '…' : pad.label(k) })); b.dataset.act = k; b.addEventListener('click', () => { sound.tap(); if (wait) { pad.cancel(); return; } pad.learn(k, (ok) => { if (ok) { persist(); sound.chime(false); } drawOptions(); }); drawOptions(); }); return b; }));
  const r = node('button', { type: 'button', className: 'btn', textContent: 'Restaurar botões' }), v = node('button', { type: 'button', className: 'btn', textContent: 'Testar vibração' }); r.addEventListener('click', () => { sound.tap(); pad.reset(); persist(); drawOptions(); }); v.addEventListener('click', () => { if (!pad.canShake) { snack('Este navegador não libera a vibração do controle'); return; } const u = pad.used; pad.used = true; pad.shake(1, 0.6, 350); pad.used = u; });
  return [node('p', { className: 'note', textContent: wait ? HELP[wait] || `Aperte no controle o botão para: ${ACTIONS[wait].toLowerCase()}` : `${pad.name} pronto. Toque num comando para trocar o botão.` }), g, node('div', { className: 'pbtns two' }, r, v)];
}
const tip = () => pad.used ? `${pad.label('gas')} acelera, ${pad.label('brake')} freia, ${pad.label('turbo')} é o turbo e ${pad.label('rewind')} volta no tempo.` : `${{ drag: 'Deslize o polegar esquerdo para virar.', arrows: 'Vire com as setas.', tilt: 'Gire o aparelho como um volante.' }[steering()]} ${save.pedals === 'graded' ? 'Nos pedais, dedo mais alto pisa mais fundo.' : 'Acelerador, freio e turbo ficam nos botões.'} Linha vermelha: freie.`;
function applyOptions() {
  body.dataset.auto = save.auto ? '1' : '0'; body.dataset.control = steering(); body.dataset.pedals = save.pedals; input.graded = save.pedals === 'graded'; input.sens = save.sens; input.tilt = tilt.on && save.control === 'tilt' ? tilt : null; tilt.full = 24 * save.sens;
  sound.volume(save.sound); music.volume(save.music); if (game) Object.assign(game.race.help, help()); setRatio(true); layout?.apply();
}
const help = () => ({ steer: [0, 0.5, 0.9][save.assist] ?? 0.5, brake: save.brake, abs: save.abs, tc: save.tc });
function openPanel(inRace) { $('p-title').textContent = inRace ? 'Pausa' : 'Ajustes'; $('p-race').hidden = !inRace; $('p-close').hidden = inRace; drawOptions(); $('panel').hidden = false; }
function togglePause(force) {
  if (screen !== 'race' || !game || busy) return; const want = force ?? !paused; if (want === paused) return; paused = want; if (paused) radio.hush(); input.reset(); sound.mute(paused); music.duck(paused); if (paused) { openPanel(true); const n = !!game.setup.net; $('p-redo').hidden = $('p-photo').hidden = n; $('p-title').textContent = n && room.link ? 'Menu (a corrida continua)' : 'Pausa'; $('p-quit').textContent = n && room.link ? 'Sair da sala' : 'Sair da corrida'; } else $('panel').hidden = true;
}
const tap = (id, f) => $(id).addEventListener('click', () => { sound.unlock(); sound.tap(); f(); });
const enter = (c) => { cat = c; drawSetup(); go('setup'); if (music.ctx && save.music) setTimeout(() => music.prepare(c).catch(() => {}), 1200); };
tap('go-formula', () => enter('formula')); tap('go-moto', () => enter('moto')); tap('back', () => go('title')); tap('title-set', () => openPanel(false)); tap('setup-set', () => openPanel(false)); tap('p-close', () => { $('panel').hidden = true; note = ''; });
tap('race', async () => {
  await wake(true); const m = save.mode;
  if (m === 'champ') { const c = save.champ; if (!c || c.cat !== cat || c.round >= 3 || c.round === 0) newChamp(); champRace(); }
  else if (m === 'mission') missionRace(picked[cat]);
  else startRace({ id: save.track[cat], laps: save.laps, level: save.level, wet: save.wet, rev: save.rev, tyre: save.tyre, trial: m === 'trial', elim: m === 'elim' });
});
tap('rules', () => { $('brief').hidden = false; }); tap('b-ok', () => { $('brief').hidden = true; }); tap('shop-open', () => { drawShop(); $('shop').hidden = false; }); tap('s-ok', () => { $('shop').hidden = true; });
const newChamp = () => { save.champ = { cat, team: save.team[cat], level: save.level, laps: save.laps, round: 0, pts: {} }; persist(); };
const missionOf = (id) => (id === 'dia' ? daily(cat) : MISSIONS.find((m) => m.id === id));
function missionRace(id) { const m = missionOf(id); startRace({ id: m.track, laps: m.laps, level: m.level, wet: m.wet, trial: !!m.trial, slot: m.slot, field: m.field, mission: m }); }
const after = (id) => { const L = missionsOf(cat), i = L.findIndex((m) => m.id === id); return L.find((m, k) => k > i && open(save, cat, k) && !((save.stars[m.id] || 0) & 1)) || L.find((m, k) => m.id !== id && open(save, cat, k) && !((save.stars[m.id] || 0) & 1)); };
tap('race2', () => { save.champ = null; persist(); drawSetup(); });
function rewind() { if (screen !== 'race' || paused || !game || game.setup.net) return; if (hud.redo) { redo(); return; } if (!game.race.rewind()) return; game.snap = true; for (const v of game.cars) v.pv = undefined; }
const layout = new Layout(save, persist, () => { drawOptions(); $('panel').hidden = false; }); input.rest = () => layout.apply();
tap('p-edit', () => { $('panel').hidden = true; if (!game) hud.sample(trackOf(save.track[cat])); layout.open(); }); tap('p-zero', () => { tilt.center(); note = 'Volante centralizado nesta posição.'; drawOptions(); }); tap('b-rewind', rewind);
tap('p-go', () => togglePause(false)); tap('p-reset', () => { togglePause(false); if (!game.race.me.done && game.race.state === 'race') game.race.respawn(); }); tap('p-redo', () => { paused = false; $('panel').hidden = true; redo(); }); tap('p-quit', leave);
tap('b-pause', () => togglePause(true)); tap('b-cam', nextCam); tap('r-again', () => { if (game.setup.net) room.show(); else redo(); }); tap('r-replay', startReplay); tap('v-out', endReplay); tap('v-cam', () => { game.rcam = (game.rcam + 1) % 3; game.snap = true; }); tap('v-slow', () => { const R = game.rec; R.rate = R.rate === 1 ? 0.35 : 1; $('v-slow').textContent = R.rate === 1 ? 'Lenta' : 'Normal'; }); tap('v-photo', openPhoto); tap('p-photo', openPhoto); tap('f-out', closePhoto); tap('f-save', () => { saveShot(); }); tap('f-in', () => { shot.d = Math.max(2.2, shot.d * 0.85); }); tap('f-far', () => { shot.d = Math.min(22, shot.d * 1.18); }); tap('r-menu', leave);
tap('r-next', () => { if (game.setup.net) { room.next(); return; } const c = save.champ; if (game.setup.champ && c && c.round < 3) champRace(); else if (game.setup.champ) { save.champ = null; persist(); leave(); } else if (game.setup.mission) { const n = after(game.setup.mission.id); if (n) { picked[cat] = n.id; missionRace(n.id); } else leave(); } else { const L = byCat(cat), i = L.findIndex((t) => t.id === game.setup.id); save.track[cat] = L[(i + 1) % L.length].id; persist(); startRace({ ...game.setup, id: save.track[cat] }); } });
function champRace() { const c = save.champ; cat = c.cat; body.dataset.cat = cat; startRace({ wet: false, tyre: save.tyre, id: byCat(cat)[c.round].id, laps: c.laps, level: c.level, team: c.team, champ: true }); }
function leave() { const net = !!game?.setup.net; if (net) room.quit(); paused = false; $('panel').hidden = true; radio.hush(); sound.stop(); music.duck(false); music.hurry(false); music.play('menu'); drop(); drawSetup(); go(net ? 'title' : 'setup'); }
function nextCam() { save.cam = (save.cam + 1) % 3; persist(); if (game) game.snap = true; }

tap('title-net', () => room.show());
const room = new Room({ save, persist, tap, snack, sound, leave, cat: () => cat, game: () => game, screen: () => screen, loading: () => busy, race: async (s) => { while (busy) await frame(); cat = s.cat; body.dataset.cat = cat; paused = false; $('panel').hidden = true; if (screen === 'replay' || screen === 'photo') game.view = null; startRace(s); } });

/* ---------- corrida ---------- */
// Carro translúcido do fantasma: materiais próprios, para não apagar os dos outros.
function makeGhost(T, wet) {
  const v = makeVehicle(cat, save.team[cat], '7', save.helmet), m = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.26, depthWrite: false }); v.root.rotation.order = 'YXZ'; scrap(v);
  v.root.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = o.receiveShadow = false; } }); v.lamp.visible = false; v.root.visible = false; v.mat = m; v.o = {}; v.tape = new Ghost(`${cat}-${wet}`, T); return v;
}
function placeGhost(dt) {
  const g = game, v = g.ghost, c = g.race.me; if (!v) return; if (dt > 0) v.tape.record(g.race);
  const p = c.lap >= 1 && !c.done ? v.tape.at(g.race.time - c.lapStart, v.o) : null, near = p ? Math.hypot(p.x - c.x, p.z - c.z) : 0; v.root.visible = !!p && !p.end && near > (save.cam === 2 ? 5 : 1.2); if (!v.root.visible) return;
  v.mat.opacity = 0.3 * clamp((near - 1) / 7, 0.25, 1); v.root.position.set(p.x, p.y, p.z); v.root.rotation.set(-Math.atan(p.slope), p.th, 0); if (dt > 0) poseVehicle(v, { v: p.v, yaw: p.yaw, steer: 0, brk: 0 }, dt);
}
const scrap = (v) => v.root.traverse((o) => { if (o.material?.map?.isCanvasTexture && o.material.map !== blobTexture()) { o.material.map.dispose(); o.material.dispose(); } }); // só o número é de cada carro; o resto é compartilhado
function nameTag(c) { // nome do amigo por cima do carro
  const k = document.createElement('canvas'), x = k.getContext('2d'); k.width = 256; k.height = 64; x.font = 'italic 800 40px "Barlow Condensed", sans-serif'; const w = Math.min(240, x.measureText(c.name).width + 34); x.fillStyle = 'rgba(18,19,23,.82)'; x.fillRect(128 - w / 2, 4, w, 52); x.fillStyle = TEAMS[c.team].main; x.fillRect(128 - w / 2, 50, w, 8); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.name, 128, 28, 224);
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.visible = false; return s;
}
function drop() { if (!game) return; const g = game; game = null; for (const v of g.cars) { g.world.scene.remove(v.root); scrap(v); if (v.tag) { g.world.scene.remove(v.tag); v.tag.material.map.dispose(); v.tag.material.dispose(); } } if (g.ghost) { g.world.scene.remove(g.ghost.root); g.ghost.mat.dispose(); } g.world.dispose(); renderer.renderLists.dispose(); }
const newRace = (T, s, seed) => s.net ? new Race({ track: T, spec: SPECS[cat], cat, laps: s.elim ? 99 : s.laps, level: LEVELS[s.level], team: s.team, seed, help: help(), field: s.field, people: s.people, bots: s.bots, goAt: s.goAt, host: s.host, elim: s.elim ? 14 : 0 }) : new Race({ track: T, spec: SPECS[cat], cat, laps: s.elim ? 99 : s.laps, level: rivals(save, s.level), team: s.team ?? save.team[cat], seed, help: help(), slot: s.slot ?? 9, field: s.trial ? 1 : s.field ?? 12, trial: !!s.trial, rewinds: s.trial || s.elim ? 0 : 3, mine: tuned(cat, partsOf(save, cat)), tyre: s.tyre ?? 1, wear: save.wear && !s.trial && !s.mission, elim: s.elim ? 14 : 0 });
// Recomeço na hora: mesma pista, mesma grade, sem tela de carregamento.
function redo() {
  if (busy || !game || game.setup.net) return; const g = game, race = newRace(g.T, g.setup, g.race.seed); radio.hush(); sound.stop(); Object.assign(g, { race, rec: new Replay(race), view: null, t: 0, over: 0, doneAt: 0, stars: null, prize: null, rows: null, tally: null, gain: null, shake: 0, camRoll: 0, camTh: race.me.th, snap: true, drafted: false, fov: 60 });
  for (const v of g.cars) { v.pv = undefined; v.fall = 0; v.roll = 0; if (v.rider) v.rider.position.set(0, 0, 0); } g.fx.prev.clear(); if (g.ghost) g.ghost.tape = new Ghost(`${cat}-${g.key}`, g.T);
  paused = false; $('panel').hidden = true; input.reset(); hud.begin(race, g); radio.begin(race); if (tilt.on) tilt.center(); place(0); last = 0; go('race'); hud.lights(0, !race.trial); g.world.setLights(0); sound.start(cat, g.world.theme); music.hurry(false); music.duck(false); music.play(cat);
}
async function startRace(setup) {
  if (busy) return; busy = true;
  try {
    const def = TRACKS.find((t) => t.id === setup.id), team = setup.team ?? save.team[cat]; sound.stop(); $('load-name').textContent = def.name; $('load-note').textContent = setup.mission ? `${setup.mission.name}: ${goalsOf(setup.mission)[0].t.toLowerCase()}` : `${def.place}. ${def.note}`; music.hurry(false); music.duck(true); const bar = (k) => { $('load-bar').style.width = `${k}%`; }; bar(8); go('loading'); await frame(); drop(); bar(20); await frame();
    const T = trackOf(def.id, setup.wet, setup.rev); bar(35); await frame();
    const q = save.quality === 'low' ? 0.55 : 1, world = buildWorld(renderer, T, q); bar(75); await frame();
    const race = newRace(T, setup, (Math.random() * 1e9) | 0);
    const game_net = !!setup.net, cars = race.cars.map((c) => { const v = makeVehicle(cat, c.team, c.human && game_net ? String((c.pid + 1) * 11) : c.player ? '7' : String(((DRIVERS.findIndex((d) => d.code === c.code) * 13 + 11) % 89) + 10), c.helmet ?? (c.player ? save.helmet : (c.id * 3 + 1) % HELMETS.length)); if (c.human && !c.player) { v.tag = nameTag(c); world.scene.add(v.tag); } v.root.rotation.order = 'YXZ'; world.scene.add(v.root); return v; });
    const fx = new Effects(world.scene, world.theme, T, q); bar(90); await frame();
    const ghost = setup.trial ? makeGhost(T, keyOf(def.id, setup.wet, setup.rev)) : null; if (ghost) world.scene.add(ghost.root);
    game = { ghost, key: keyOf(def.id, setup.wet, setup.rev), rec: new Replay(race), view: null, rcam: 0, goals: setup.mission ? goalsOf(setup.mission) : null, setup, race, world, cars, fx, T, t: 0, camTh: race.me.th, camRoll: 0, shake: 0, snap: true, fov: 60, over: 0, crowd: 0, vel: new THREE.Vector3(), pos: new THREE.Vector3(), look: new THREE.Vector3() };
    place(0); chase(0.016); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.clear(); renderer.compile(world.scene, camera); renderer.render(world.scene, camera); bar(100); await frame();
    input.reset(); hud.begin(race, game); radio.begin(race); if (!setup.trial && save.stats.races < 10 && save.radio !== 'off') hud.radio('Pise no acelerador assim que as luzes apagarem: é a largada perfeita.', 6); if (tilt.on) tilt.center(); paused = false; last = 0; slow = []; go('race'); hud.lights(0, !setup.trial); sound.start(cat, world.theme); music.duck(false); music.play(cat);
    if (!save.seen) { save.seen = true; persist(); hud.hint(tip(), 8); }
    else if (note && save.control === 'tilt') { hud.hint(note, 7); note = ''; }
    if (document.hidden && !setup.net) togglePause(true);
  } catch (e) { console.error(e); sound.stop(); game = null; music.play('menu'); drawSetup(); go('setup'); }
  busy = false; if (setup.net) { if (game) room.loaded(); else room.quit(); }
}

function place(dt) {
  const { cars, fx, world } = game, race = game.view || game.race, me = race.me;
  race.cars.forEach((c, i) => {
    const v = cars[i], d = Math.hypot(c.x - me.x, c.z - me.z); if (v.tag) v.tag.visible = false; v.root.visible = !c.out && d < 650 && (c.player || Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > (save.cam === 2 ? 1.2 : cat === 'moto' ? 2.3 : 4.2)); if (!v.root.visible) return;
    if (v.tag && !game.view) { const far = Math.hypot(c.x - camera.position.x, c.z - camera.position.z); v.tag.visible = far > 5; const k = clamp(far * 0.034, 0.5, 5); v.tag.scale.set(k * 4, k, 1); v.tag.position.set(c.x, c.y + (v.moto ? 1.75 : 1.5) + k * 0.6, c.z); v.tag.material.opacity = c.lost ? 0.4 : 1; }
    v.root.position.set(c.x, c.y, c.z); v.root.rotation.set(-Math.atan(c.slope), c.th, 0);
    if (dt > 0 || c.v === 0) poseVehicle(v, c, dt);
    if (c.crash > 0) { v.fall = (v.fall || 0) + dt; const k = Math.min(1, v.fall * 3); if (v.moto) { v.lean.rotation.z = 1.45 * k; v.lean.position.y = 0.16 * k; v.root.rotation.y += v.fall * 2.4; v.rider.position.set(0.12 * k, 0.45 * k, -1.1 * k); } else v.root.rotation.y += Math.min(v.fall * 4, 4.6); } else if (v.fall) { v.fall = 0; if (v.rider) v.rider.position.set(0, 0, 0); }
    const blink = c.player && c.ghost > 0 && Math.floor(c.ghost * 9) % 2 === 0; v.lean.visible = !blink; v.lamp.visible = !!(c.brk > 0.1 || (world.theme.rain && Math.floor(game.t * 5) % 2)); const near = d < 60; if (v.near !== near) { v.near = near; v.lean.traverse((o) => { if (o.isMesh && o !== v.lamp) o.castShadow = near && !o.material.transparent; }); }
    if (dt > 0) fx.vehicle(c, v, dt, v.moto, d < 90);
  });
  if (game.view) { if (game.ghost) game.ghost.root.visible = false; } else placeGhost(dt);
}

const V = new THREE.Vector3();
function chase(dt) {
  const g = game, R = g.view || g.race, c = R.me, moto = cat === 'moto', mode = g.view ? (g.rcam === 2 ? 2 : 0) : save.cam, k = c.v / 92, sy = c.y, W = innerWidth, H = innerHeight;
  const travel = c.v > 4 && !c.crash ? Math.atan2(c.vx, c.vz) : c.th, want = c.th + angDiff(travel, c.th) * 0.5;
  if (g.view && g.rcam === 0) { // transmissão: câmeras fixas à beira da pista, com zoom
    const s = trackside(g.T, c.prog), d = Math.hypot(s.x - c.x, s.z - c.z), f = clamp((2 * Math.atan((moto ? 3.4 : 5.6) / Math.max(d, 1)) * 180) / Math.PI, 7, 62) * (W / H < 1 ? 1.5 : 1); if (s.k !== g.tv) { g.tv = s.k; g.fov = f; } g.fov = damp(g.fov, f, 5, dt); camera.position.set(s.x, s.y, s.z); camera.up.set(0, 1, 0); camera.lookAt(c.x + c.vx * 0.04, sy + 0.6, c.z + c.vz * 0.04); camera.fov = g.fov; camera.aspect = W / H; camera.updateProjectionMatrix(); g.snap = true; return;
  }
  g.camTh += angDiff(want, g.camTh) * (g.snap ? 1 : 1 - Math.exp(-(mode === 2 ? 26 : 6.5) * dt)); g.shake = Math.max(0, g.shake - dt * 2.6);
  const rough = c.surf === 'off' ? 0.05 : c.surf === 'kerb' ? 0.03 : 0, jit = (g.shake * 0.22 + rough * Math.min(1, c.v / 20) + k * k * 0.007), j = () => (Math.random() - 0.5) * 2 * jit;
  const f = [Math.sin(g.camTh), Math.cos(g.camTh)]; let roll = 0;
  if (g.over > 0 && !g.view) { // volta de honra: câmera gira em torno do vencedor
    const a = c.th + 2.5 + g.over * 0.28, d = moto ? 5.2 : 8.4; V.set(c.x + Math.sin(a) * d, sy + (moto ? 1.5 : 2), c.z + Math.cos(a) * d); g.pos.lerp(V, g.over < 0.1 ? 1 : 1 - Math.exp(-7 * dt)); g.look.set(c.x, sy + 0.7, c.z);
  } else if (g.back && !g.view) { // olhar para trás
    const d = moto ? 3.4 : 5.4; g.pos.set(c.x + Math.sin(c.th) * d, sy + (moto ? 1.7 : 2), c.z + Math.cos(c.th) * d); g.look.set(c.x - Math.sin(c.th) * 14, sy + 0.8, c.z - Math.cos(c.th) * 14); g.snap = true;
  } else if (mode === 2 && !c.crash) {
    const lift = moto ? 1.33 : 1.13, back = moto ? 0.28 : -0.42; g.pos.set(c.x + Math.sin(c.th) * back, sy + lift, c.z + Math.cos(c.th) * back); g.look.set(c.x + Math.sin(c.th) * 22, sy + (moto ? 0.75 : 0.45) + c.slope * 22, c.z + Math.cos(c.th) * 22); roll = moto ? (g.cars[c.id].roll || 0) * 0.42 : 0; if (moto) { const s = Math.sin(roll) * 0.7; g.pos.x += Math.cos(c.th) * s; g.pos.z -= Math.sin(c.th) * s; g.pos.y -= Math.abs(s) * 0.3; }
  } else {
    const far = mode === 1, d = (moto ? (far ? 5.6 : 3.7) : far ? 9.2 : 6.3) + k * (moto ? 0.7 : 1.1) + (c.turbo ? 0.5 : 0), up = moto ? (far ? 2.15 : 1.55) : far ? 3.1 : 2.05; let x = c.x - f[0] * d, z = c.z - f[1] * d;
    const intro = R.state === 'grid' ? clamp(1 - g.race.clock / 2.6, 0, 1) : 0; if (intro) { const e = intro * intro * (3 - 2 * intro), a = c.th + Math.PI + e * 2.5; x = c.x + Math.sin(a) * (d - e * 0.6); z = c.z + Math.cos(a) * (d - e * 0.6); }
    const q = g.T.project(x, z, c.hint, {}); g.camY = g.snap ? q.y : damp(g.camY, q.y, 12, dt); g.pos.set(x, g.camY + up - intro * 0.6, z); g.look.set(c.x + f[0] * 6 * (1 - intro), sy + (moto ? 0.95 : 0.85) + c.slope * 5, c.z + f[1] * 6 * (1 - intro)); roll = moto ? (g.cars[c.id].roll || 0) * 0.2 : c.yaw * k * 0.05;
  }
  g.camRoll = damp(g.camRoll, roll, mode === 2 ? 16 : 6, dt); camera.position.set(g.pos.x + j(), g.pos.y + j(), g.pos.z + j()); camera.up.set(0, 1, 0); camera.lookAt(g.look); camera.rotateZ(g.camRoll);
  // roll>0 = curva à esquerda: a câmera inclina junto com a moto
  g.fov = damp(g.fov, (W / H < 1 ? 74 : 54) + k * k * 15 + (c.turbo ? 5 : 0) + (mode === 2 ? 8 : 0), 4, dt); camera.fov = g.fov; camera.aspect = W / H; camera.updateProjectionMatrix(); g.snap = false;
}

function events() {
  const { race, fx, world } = game, me = race.me;
  for (const e of race.drain()) switch (e.type) {
    case 'light': sound.light(); world.setLights(e.n); hud.lights(e.n, true); break;
    case 'go': sound.go(); world.setLights(0); hud.lights(0, false); hud.toast('Largou!', 1.2); break;
    case 'gear': sound.gear(e.up); break;
    case 'wall': if (e.hit > 1.5) { sound.hit(e.hit); pad.shake(0.3 + e.hit * 0.05, 0.4, 160); fx.sparks(e.x, e.y, e.z, Math.min(16, 3 + e.hit), e.v); game.shake = Math.min(1, game.shake + e.hit * 0.05); } else if (e.v > 12) { sound.scrape(); if (Math.random() < 0.3) fx.sparks(e.x, e.y, e.z, 2, e.v); } break;
    case 'touch': if (e.hit > 0.4) { if (sound.every('touch', 160)) { pad.shake(0.3, 0.5, 90); sound.hit(1 + Math.min(6, e.hit * 0.5)); fx.sparks(e.x, e.y, e.z, 3, me.v); } game.shake = Math.min(0.5, game.shake + Math.min(0.12, e.hit * 0.02)); } break;
    case 'crash': sound.hit(18); pad.shake(1, 1, 480); game.shake = 1; hud.toast(cat === 'moto' ? 'Queda!' : 'Batida!', 1.5); if (race.canRewind && sound.every('tip-rw', 60000)) hud.hint(pad.used ? `${pad.label('rewind')} volta alguns segundos.` : 'Toque em ↺ para voltar alguns segundos.', 3); break;
    case 'skill': sound.skill(e.n); hud.skill(e, multiplier(e.n)); if (e.key === 'start') { hud.toast('Largada perfeita!', 1.4); pad.shake(0.5, 0.9, 220); } break;
    case 'bank': if (e.v >= 100) hud.combo(`+${num(e.v)} pontos`); else $('combo').className = ''; break;
    case 'lost': hud.combo('Sequência perdida', true); break;
    case 'wing': if (e.open) sound.wing(); break;
    case 'out': if (!e.player) { hud.toast(e.left > 1 || me.out ? `${e.name} saiu` : 'Só restou você!', 1.6); sound.light(); } break;
    case 'rewind': sound.back(); hud.combo('', false); hud.toast(`Voltou no tempo. ${race.rewinds ? `Resta${race.rewinds > 1 ? 'm' : ''} ${race.rewinds}` : 'Acabou'}`, 1.4); break;
    case 'lap': { const old = save.best[game.key], rec = !old || e.time < old; if (game.ghost) game.ghost.tape.finish(e.time, game.ghost.tape.cur); sound.chime(e.record || rec);
      hud.toast(`${rec && old ? 'Recorde seu! ' : e.record ? 'Melhor volta ' : ''}${clock(e.time)}`, 2.2); if (rec) { save.best[game.key] = +e.time.toFixed(3); persist(); } break; }
    case 'final': hud.toast('Última volta', 2.4); pad.shake(0, 0.5, 200); music.hurry(true); break;
    case 'finish': finish(e.pos); break;
    default:
  }
}
function finish(pos) {
  const g = game, me = g.race.me, S = g.race.stats, T = g.setup.trial, M = g.setup.mission; g.over = 0.001; g.rows = g.race.results(); pos = g.rows.findIndex((r) => r.player) + 1; g.tally = { ...S, pos, laps: [...me.laps] }; input.reset(); music.hurry(false);
  const c = save.champ, A = save.stats; A.races++; A.km += Math.max(0, me.prog) / 1000; A.passes += S.passes; A.crashes += S.crash; if (pos === 1 && !T) { A.wins++; save.wins[g.T.def.id] = (save.wins[g.T.def.id] || 0) + 1; }
  if (M) {
    const was = total(save), old = M.id === 'dia' ? dayBits() : save.stars[M.id] || 0, got = judge(M, g.race); g.stars = { got, old, all: got | old };
    if (M.id === 'dia') { const t = today(), o = save.daily, D = save.daily = o.day === t ? o : { day: t, n: o.n || 0, last: o.last || 0 }; D[`s-${cat}`] = old | got; if (got & 1 && D.last !== t) { D.n = D.last === yesterday() ? D.n + 1 : 1; D.last = t; } }
    else save.stars[M.id] = old | got;
    g.prize = PRIZES.find((p) => p.at > was && p.at <= total(save));
  }
  g.medal = T ? (() => { const t = medalTimes(g.setup.id, g.T, trackOf(g.setup.id)); return { t, n: medalFor(me.best, t) }; })() : null;
  g.gain = pay(save, g.race, { pos, trial: !!T, elim: !!g.setup.elim, mission: M && g.stars.got & 1, laps: g.setup.laps, field: g.race.cars.length, level: g.setup.level });
  if (g.setup.level === ADAPT && !T && !M) adapt(save, pos, g.race.cars.length); radio.hush();
  const good = M ? !!(g.stars.got & 1) : T || pos <= 3; sound.finish(good); music.duck(true); hud.toast(M ? (good ? 'Missão cumprida!' : 'Não foi desta vez') : T ? `Melhor ${clock(me.best)}` : g.setup.elim && pos > 1 ? 'Eliminado' : pos === 1 ? 'Vitória!' : `${pos}º lugar`, 3);
  if (g.setup.champ && c) { g.rows.forEach((r, i) => { const k = r.player ? 'VOCÊ' : r.code; c.pts[k] = (c.pts[k] || 0) + POINTS[i]; }); c.round++; }
  persist(); g.doneAt = 3.4;
}
function showResults() {
  $('r-next').disabled = $('r-again').disabled = $('r-menu').hidden = false; $('r-menu').textContent = 'Menu'; $('r-champ').firstElementChild.textContent = 'Campeonato'; if (paused) togglePause(false);
  const rows = game.rows, i = rows.findIndex((r) => r.player), c = save.champ, champ = game.setup.champ && c, t0 = rows[0].time, li = (k, team, name, val, me) => { const e = node('li', { className: me ? 'me' : '' }, node('span', { textContent: String(k) }), node('i'), node('span', { textContent: name }), node('em', { textContent: val })); e.children[1].style.background = TEAMS[team].main; return e; };
  $('r-pos').textContent = `${i + 1}º`; $('r-title').textContent = i === 0 ? 'Vitória' : i < 3 ? 'Pódio' : i < 8 ? 'Boa corrida' : 'Na próxima vai';
  $('r-sub').textContent = `${game.T.def.name}, ${game.setup.laps} voltas. Sua melhor volta: ${clock(rows[i].best)}`;
  const M = game.setup.mission, T = game.setup.trial, q = game.tally, S = game.stars; music.duck(false);
  if (T) { const b = rows[0].best; $('r-pos').textContent = clock(b, 1); $('r-title').textContent = save.best[game.key] >= b - 0.001 ? 'Recorde seu' : 'Tempo marcado'; $('r-sub').textContent = `${game.T.def.name}, ${game.setup.laps} voltas. Seu recorde: ${clock(save.best[game.key])}`; }
  else $('r-sub').textContent += `. ${q.passes} ${q.passes === 1 ? 'ultrapassagem' : 'ultrapassagens'}, ${Math.round(q.top * 3.6)} km/h de máxima`;
  if (T && game.medal) { const { t, n } = game.medal; $('r-sub').textContent += `. ${n ? `Medalha: ${MEDALS[n - 1][1].toLowerCase()}` : 'Ainda sem medalha'}${n < 4 ? `. ${MEDALS[n][1]} em ${clock(t[n], 1)}` : ''}`; }
  if (game.setup.elim) $('r-sub').textContent = `${game.T.def.name}, eliminação. Você ficou ${clock(rows[i].time, 1)} na pista`;
  { const G = game.gain; $('r-gain').replaceChildren(node('b', { textContent: `+${num(G.cr + G.gift)} créditos` }), node('span', { textContent: `Pilotagem: ${num(G.score)} pontos${G.up ? `. Subiu para o nível ${G.up}!` : ''}` })); } $('r-replay').hidden = !game.rec.ok;
  if (M) $('r-title').textContent = S.got & 1 ? 'Missão cumprida' : 'Missão não cumprida';
  $('r-pos').classList.toggle('time', !!T); $('r-goals').hidden = !M; if (M) $('r-goals').replaceChildren(...game.goals.map((g, k) => node('li', { className: (S.got >> k) & 1 ? 'on' : (S.old >> k) & 1 ? 'had' : '' }, node('u', { textContent: '★' }), node('span', { textContent: g.t }))));
  $('r-prize').hidden = !game.prize; if (game.prize) $('r-prize').textContent = `Prêmio novo: ${game.prize.name}. Já está na garagem.`;
  $('r-list').replaceChildren(...rows.map((r, k) => li(k + 1, r.team, r.name, game.setup.elim ? (r.out ? `saiu em ${clock(r.time, 0)}` : game.race.left > 1 ? 'na pista' : 'venceu') : k ? `+${(r.time - t0).toFixed(1)}` : clock(r.time, 1), r.player)));
  if (T) $('r-list').replaceChildren(...q.laps.map((t, k) => li(k + 1, save.team[cat], t === Math.min(...q.laps) ? 'Melhor volta' : 'Volta', clock(t), t === Math.min(...q.laps)))); $('r-list').classList.toggle('few', rows.length < 7);
  $('r-champ').hidden = !champ;
  if (champ) { const who = Object.keys(c.pts).map((k) => { const d = DRIVERS.find((q) => q.code === k); return { name: d ? d.name : 'Você', team: d ? d.team : c.team, me: !d, p: c.pts[k] }; }).sort((a, b) => b.p - a.p); $('r-points').replaceChildren(...who.map((w, k) => li(k + 1, w.team, w.name, String(w.p), w.me))); if (c.round >= 3) { const k = who.findIndex((w) => w.me); $('r-title').textContent = k === 0 ? 'Você é campeão!' : `${k + 1}º no campeonato`; } }
  $('r-next').textContent = champ ? (c.round < 3 ? 'Próxima etapa' : 'Encerrar') : M ? (after(M.id) ? 'Próxima missão' : 'Voltar às missões') : 'Próxima pista'; $('r-again').hidden = !!champ; $('r-again').textContent = M || T ? 'Tentar de novo' : 'Correr de novo'; $('r-again').classList.toggle('alt', !(M && !(S.got & 1))); $('r-next').classList.toggle('alt', !!M && !(S.got & 1)); if (game.setup.net) room.results(); go('results');
}

/* ---------- laço e qualidade ---------- */
let last = 0, slow = [], full = 2, idle = '';
function setRatio(reset) { const d = Math.min(devicePixelRatio || 1, 2); full = save.quality === 'low' ? Math.min(d, 1) : save.quality === 'high' ? d : Math.min(d, 1.6); if (reset) ratio = full; const W = innerWidth, H = innerHeight; if (W && H) { renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); } }
function pace(ms) { // baixa a resolução se faltar fôlego e devolve quando sobra
  if (save.quality !== 'auto') return; slow.push(ms); if (slow.length < 50) return; const m = [...slow].sort((a, b) => a - b)[30]; slow = [];
  const old = ratio; if (m > 20.5) ratio = Math.max(0.75, ratio * 0.87); else if (m < 14 && ratio < full) ratio = Math.min(full, ratio * 1.06); if (ratio !== old) { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); }
}
function tick(now) {
  requestAnimationFrame(tick); const raw = last ? now - last : 16; last = now; const dt = Math.min(0.05, raw / 1000), t = now / 1000; padTick(now);
  if (screen === 'title' || screen === 'setup') { if (layout.on) renderer.clear(); else drawShow(t, dt); return; }
  if (!game || !['race', 'results', 'replay', 'photo'].includes(screen) || lost) return;
  if (screen === 'photo') { aim(); draw(); return; } if (screen === 'replay') { playback(dt, raw); return; }
  if (game.setup.net) { const d = room.step(game.race, dt); if (room.idle !== idle) { idle = room.idle; hud.hintT = 0; $('hint').classList.toggle('on', !!idle); if (idle) $('hint').textContent = idle; } advance(paused && !room.link ? 0 : d, raw); return; }
  advance(paused ? 0 : dt, raw);
}
const draw = () => { renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.clear(); renderer.render(game.world.scene, camera); };

/* ---------- controle ---------- */
const open_ = (id) => !$(id).hidden;
function padTick(now) {
  pad.poll(now); const racing = screen === 'race' && !paused && !layout.on, acts = pad.hits(['pause', 'camera', 'rewind', 'respawn']), n = pad.menu(now);
  if (open_('panel') && tab === 'joystick' && pad.now && !pad.catching) for (const b of document.querySelectorAll('[data-act]')) b.classList.toggle('live', Math.abs(pad.val(pad.map[b.dataset.act])) > 0.3);
  if (racing) { for (const a of acts) input.act(a); return; } if (!n || !pad.used || screen === 'loading') return;
  if (layout.on) { if (n.back || n.start) layout.close(); return; }
  const inPanel = open_('panel'), click = (id) => { const b = $(id); if (b && !b.hidden && !b.disabled) b.click(); };
  if (n.step) { focus.move(n.step); return; } focus.keep();
  if (n.ok) focus.el?.click();
  else if (n.back) { if (open_('shop')) click('s-ok'); else if (open_('brief')) click('b-ok'); else if (inPanel) click(paused ? 'p-go' : 'p-close'); else if (open_('room')) click('n-back'); else click({ setup: 'back', results: 'r-menu', replay: 'v-out', photo: 'f-out' }[screen]); }
  else if (n.start) { if (inPanel) click(paused ? 'p-go' : 'p-close'); else if (open_('room')) click('n-go'); else if (!open_('shop') && !open_('brief')) click({ setup: 'race', results: 'r-next' }[screen]); }
  else if (n.l || n.r) { const box = inPanel ? $('o-tabs') : screen === 'setup' && !open_('shop') && !open_('brief') ? $('modes') : null; if (box) { const L = [...box.children], i = L.findIndex((b) => b.getAttribute('aria-pressed') === 'true'); L[(i + (n.r ? 1 : -1) + L.length) % L.length]?.click(); } }
}

/* ---------- replay e foto ---------- */
function startReplay() { const g = game; if (!g?.rec.ok) return; g.rec.start(); g.view = g.rec.view; g.rcam = 0; g.tv = -1; g.snap = true; g.fx.guide.visible = false; $('v-slow').textContent = 'Lenta'; g.fx.prev.clear(); go('replay'); }
function endReplay() { if (!game) return; game.view = null; game.snap = true; place(0); go('results'); }
function playback(dt, raw) {
  const g = game; if (!g.rec.step(dt)) { endReplay(); return; } const d = dt * g.rec.rate, me = g.view.me; g.t += d; place(d); chase(dt); g.vel.set(me.vx, 0, me.vz); g.fx.update(d, camera, g.vel, innerHeight * ratio * 1.1); sound.update(me, g.view.cars.filter((c) => !c.out), 0.1); V.set(me.x, me.y, me.z); g.world.update(V, d, g.t); $('v-time').textContent = `Replay ${clock(g.rec.at, 0)} de ${clock(g.rec.length, 0)}`; pace(raw); draw();
}
const shot = { a: 0.7, e: 0.22, d: 7, from: 'race', pts: new Map(), gap: 0 };
function openPhoto() { shot.from = screen; shot.a = 0.7; shot.e = 0.2; shot.d = cat === 'moto' ? 4.2 : 7.5; $('panel').hidden = true; game.fx.guide.visible = false; go('photo'); }
function closePhoto() { game.snap = true; go(shot.from); if (shot.from === 'race') openPanel(true); }
function aim() {
  const g = game, c = (g.view || g.race).me, a = c.th + shot.a, h = cat === 'moto' ? 0.75 : 0.55, r = Math.cos(shot.e) * shot.d; const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, q = g.T.project(x, z, c.hint, {});
  camera.position.set(x, Math.max(c.y + h + Math.sin(shot.e) * shot.d, q.y + 0.25), z); camera.up.set(0, 1, 0); camera.lookAt(c.x, c.y + h, c.z); camera.fov = innerWidth < innerHeight ? 60 : 40; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
{ const box = $('photo'), P = shot.pts, span = () => { const [p, q] = [...P.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  box.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; P.set(e.pointerId, [e.clientX, e.clientY]); box.setPointerCapture?.(e.pointerId); if (P.size === 2) shot.gap = span(); });
  box.addEventListener('pointermove', (e) => { const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { shot.a -= dx * 0.008; shot.e = clamp(shot.e + dy * 0.005, 0.02, 1.35); } else if (P.size === 2) { const n = span(); shot.d = clamp((shot.d * shot.gap) / Math.max(n, 20), 2.2, 22); shot.gap = n; } });
  for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, (e) => { P.delete(e.pointerId); if (P.size === 2) shot.gap = span(); }); }
function saveShot() {
  aim(); draw(); canvas.toBlob(async (b) => {
    if (!b) { snack('Não deu para gerar a foto'); return; } const f = new File([b], `reta-final-${Date.now()}.jpg`, { type: 'image/jpeg' });
    try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const u = URL.createObjectURL(b), a = node('a', { href: u, download: f.name }); body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 9000); snack('Foto salva');
  }, 'image/jpeg', 0.93);
}
function advance(dt, raw = 16) {
  const g = game, me = g.race.me;
  if (dt > 0) {
    const I = g.demo ? g.demo(g.race) : paused ? { steer: 0, thr: 0, brk: 0, turbo: false } : input.read(save.auto); g.back = I.back && !me.done; g.t += dt; g.race.step(dt, I); if (g.race.state !== 'grid') g.rec.record(); events(); if (!game) return; place(dt); if (screen === 'race' && !(hud.toastT > 0)) radio.update(dt);
    if (pad.used && !me.done && me.v > 6) { const k = me.lock > 0.3 ? [0.5, 0.3] : me.surf === 'off' ? [0.45, 0.2] : me.surf === 'kerb' ? [0.25, 0.4] : me.spin > 0.4 ? [0.15, 0.5] : null; if (k && sound.every('rumble', 110)) pad.shake(k[0], k[1], 120); }
    if (g.over > 0) { g.over += dt; if ((g.stars ? g.stars.got & 1 : me.pos <= 3) && Math.random() < dt * 7) g.fx.confetti(me.x, me.y, me.z); if (screen === 'race' && g.over > g.doneAt) showResults(); }
    g.crowd = damp(g.crowd, g.over > 0 && g.over < 9 ? 1 : g.race.state === 'grid' ? 0.5 : Math.abs(((me.prog / g.T.L + 0.5) % 1) - 0.5) < 0.035 ? 0.55 : 0.06, 2, dt); sound.update(me, g.race.cars.filter((c) => !c.out), g.crowd); chase(dt); g.fx.guideline(me, save.guide); g.vel.set(me.vx, 0, me.vz); g.fx.update(dt, camera, g.vel, innerHeight * ratio * 1.1); pace(raw);
    if (me.draft > 0.45 && !g.drafted && !me.done) { g.drafted = true; if (sound.every('draft', 9000)) hud.toast('Vácuo', 0.9); } else if (me.draft < 0.1) g.drafted = false;
    if (g.race.wrongWay > 0.8 && sound.every('wrong', 2500)) hud.toast('Contramão', 1.2);
    V.set(me.x + Math.sin(me.th) * 9, me.y, me.z + Math.cos(me.th) * 9); g.world.update(V, dt, g.t); if (screen === 'race') hud.update(dt);
  }
  draw();
}
let lost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; togglePause(true); });
canvas.addEventListener('webglcontextrestored', () => { lost = false; studio(); if (game?.setup.net) leave(); else if (game) { const s = game.setup; paused = false; $('panel').hidden = true; startRace(s); } });
addEventListener('resize', () => { setRatio(false); if (game) game.snap = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { togglePause(true); sound.hold(true); } else { sound.hold(false); last = 0; } });
for (const t of ['pointerup', 'touchend', 'keydown']) addEventListener(t, () => { sound.unlock(); if (sound.ctx && !music.ctx) { music.attach(sound.ctx, sound.lim); music.play(screen === 'race' ? cat : 'menu'); } }, { passive: true });
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.plan,.sheet,#missions')) e.preventDefault(); }, { passive: false });

body.dataset.cat = cat; applyOptions(); document.fonts?.load('italic 800 40px "Barlow Condensed"').catch(() => {}); go('title'); requestAnimationFrame(tick);
connect(() => { applyOptions(); if (screen === 'setup') drawSetup(); });
window.retaFinal = { room, pad, focus, redo, layout, tilt, music, input, hud, startRace, missionRace, get game() { return game; }, get screen() { return screen; }, save, advance, renderer, sound, get ratio() { return ratio; } };
