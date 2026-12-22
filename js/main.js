// Junta tudo: telas, corrida, câmera, desenho e qualidade automática.
import * as THREE from '../vendor/three.module.min.js';
import { TEAMS, TRACKS, SPECS, LEVELS, LAP_OPTIONS, POINTS, DRIVERS, byCat } from './data.js';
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
import { MISSIONS, missionsOf, goalsOf, starsOf, total, open, judge, daily, today, yesterday, PRIZES, prizeFor } from './missions.js';

const body = document.body, clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0); renderer.autoClear = false;
const camera = new THREE.PerspectiveCamera(58, 1, 0.25, 5200);
const sound = new Sound(), music = new Music(), tilt = new Tilt(), hud = new Hud(), tracks = new Map();
// Com chuva a pista é outra: menos aderência muda o ponto de freada de todo mundo.
const always = (id) => !!THEMES[TRACKS.find((t) => t.id === id).theme].wet, keyOf = (id, wet) => (wet && !always(id) ? `${id}~chuva` : id);
const trackOf = (id, wet) => { const k = keyOf(id, wet); if (!tracks.has(k)) { const d = TRACKS.find((t) => t.id === id); tracks.set(k, buildTrack(k === id ? d : { ...d, wet: true, grip: d.grip * 0.87 }, SPECS[d.cat])); } return tracks.get(k); };

let picked = { formula: null, moto: null }, tab = 'controles', note = '';
let screen = 'boot', cat = 'formula', game = null, paused = false, ratio = 1, busy = false;
const go = (s) => { screen = s; body.dataset.screen = s; };
const input = new Input((a) => { if (a === 'pause') togglePause(); else if (a === 'camera') nextCam(); else if (a === 'respawn' && game && !game.race.me.done) game.race.respawn(); else if (a === 'rewind') rewind(); });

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
  const mode = save.mode, c = save.champ, run = c && c.cat === cat && c.round > 0 && c.round < 3 ? c.round : 0, champ = mode === 'champ', wet = save.wet && mode !== 'champ';
  body.dataset.mode = mode;
  press($('modes'), [['race', 'Corrida'], ['champ', 'Campeonato'], ['trial', 'Relógio'], ['mission', 'Missões']], ([k]) => k === mode, (b, [, t]) => { b.textContent = t; }, ([k]) => { save.mode = k; });
  if (mode === 'mission') drawMissions(stars);
  else press($('tracks'), byCat(cat), (t, i) => (champ ? i === run : t.id === save.track[cat]), (b, t, i) => {
    const T = trackOf(t.id), m = trackPath(T, 300, 200, 12), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 300 200'); let d = ''; for (let i = 0; i < T.n; i += 4) d += `${i ? 'L' : 'M'}${m.at(T.px[i], T.pz[i]).map((v) => v.toFixed(1)).join(' ')}`; p.setAttribute('d', `${d}Z`); s.append(p);
    const bt = save.best[keyOf(t.id, wet)]; b.disabled = champ; b.append(s, node('div', {}, node('b', { textContent: champ ? `${i + 1}. ${t.name}` : t.name }), node('span', { textContent: champ && i < run ? 'Etapa concluída' : t.note }), node('span', { textContent: `${(t.length / 1000).toFixed(1).replace('.', ',')} km${bt ? `, sua melhor volta ${clock(bt)}` : ''}` })));
  }, (t) => { save.track[cat] = t.id; });
  press($('levels'), LEVELS, (_, i) => i === (run && champ ? c.level : save.level), (b, l) => { b.textContent = l.name; b.disabled = !!run && champ; }, (_, i) => { save.level = i; });
  press($('laps'), LAP_OPTIONS, (n) => n === (run && champ ? c.laps : save.laps), (b, n) => { b.textContent = String(n); b.disabled = !!run && champ; }, (n) => { save.laps = n; });
  press($('sky'), [[false, 'Seco'], [true, 'Chuva']], ([v]) => v === save.wet, (b, [, t]) => { b.textContent = t; }, ([v]) => { save.wet = v; });
  $('sky').hidden = champ || always(save.track[cat]);
  $('mode-note').textContent = champ ? (run ? `Você tem ${c.pts['VOCÊ'] || 0} pontos em ${run} de 3 etapas.` : 'Três etapas seguidas. Cada chegada vale ponto e o campeão sai na última.') : mode === 'trial' ? 'Pista livre e largada lançada. O fantasma repete a sua melhor volta.' : mode === 'mission' ? `${stars} de ${MISSIONS.length * 3} estrelas${(() => { const p = PRIZES.find((q) => q.at > stars); return p ? `. Próximo prêmio: ${p.name}, com ${p.at}` : '. Todos os prêmios são seus'; })()}.` : '';
  $('mode-note').hidden = mode === 'race'; $('race').textContent = champ ? (run ? `Correr etapa ${run + 1}` : 'Começar campeonato') : mode === 'trial' ? 'Marcar tempo' : mode === 'mission' ? 'Começar missão' : 'Correr'; $('race2').hidden = !(champ && run);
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
  controles: ['Controles', [['control', 'Direção', [['drag', 'Deslizar'], ['arrows', 'Setas'], ['tilt', 'Inclinar']]], ['sens', 'Resposta', [[1.35, 'Suave'], [1, 'Normal'], [0.75, 'Rápida']]], ['pedals', 'Pedais', [['graded', 'Graduais'], ['simple', 'Tudo ou nada']]], ['auto', 'Acelerar sozinho', YN]]],
  ajudas: ['Ajudas', [['assist', 'Ajuda na curva', [[0, 'Sem'], [1, 'Média'], [2, 'Alta']]], ['abs', 'Freio ABS', YN], ['tc', 'Controle de tração', YN], ['brake', 'Freio automático', YN], ['guide', 'Linha-guia', YN]]],
  som: ['Som e imagem', [['sound', 'Efeitos', [[1, 'Alto'], [0.4, 'Baixo'], [0, 'Mudo']]], ['music', 'Música', [[0.9, 'Alta'], [0.6, 'Média'], [0.3, 'Baixa'], [0, 'Sem']]], ['quality', 'Imagem', [['auto', 'Auto'], ['high', 'Bonita'], ['low', 'Leve']]]]],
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
  box.replaceChildren(...list.map(([k, label, vals]) => { const id = `o-${k}`, seg = node('div', { className: 'seg' }); seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', id); seg.append(...vals.map(([v, t]) => { const b = node('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(save[k] === v)); b.addEventListener('click', () => { sound.tap(); choose(k, v); }); return b; })); return node('div', { className: 'row' }, node('span', { id, textContent: label }), seg); }));
  if (note && tab === 'controles') { const p = node('p', { className: 'note', textContent: note }); p.setAttribute('role', 'status'); box.append(p); }
}
const tip = () => `${{ drag: 'Deslize o polegar esquerdo para virar.', arrows: 'Vire com as setas.', tilt: 'Gire o aparelho como um volante.' }[steering()]} ${save.pedals === 'graded' ? 'Nos pedais, dedo mais alto pisa mais fundo.' : 'Acelerador, freio e turbo ficam nos botões.'} Linha vermelha: freie.`;
function applyOptions() {
  body.dataset.auto = save.auto ? '1' : '0'; body.dataset.control = steering(); body.dataset.pedals = save.pedals; input.graded = save.pedals === 'graded'; input.sens = save.sens; input.tilt = tilt.on && save.control === 'tilt' ? tilt : null; tilt.full = 24 * save.sens;
  sound.volume(save.sound); music.volume(save.music); if (game) Object.assign(game.race.help, help()); setRatio(true); layout?.apply();
}
const help = () => ({ steer: [0, 0.5, 0.9][save.assist] ?? 0.5, brake: save.brake, abs: save.abs, tc: save.tc });
function openPanel(inRace) { $('p-title').textContent = inRace ? 'Pausa' : 'Ajustes'; $('p-race').hidden = !inRace; $('p-close').hidden = inRace; drawOptions(); $('panel').hidden = false; }
function togglePause(force) {
  if (screen !== 'race' || !game) return; const want = force ?? !paused; if (want === paused) return; paused = want; input.reset(); sound.mute(paused); music.duck(paused); if (paused) openPanel(true); else $('panel').hidden = true;
}
const tap = (id, f) => $(id).addEventListener('click', () => { sound.unlock(); sound.tap(); f(); });
const enter = (c) => { cat = c; drawSetup(); go('setup'); if (music.ctx && save.music) setTimeout(() => music.prepare(c).catch(() => {}), 1200); };
tap('go-formula', () => enter('formula')); tap('go-moto', () => enter('moto')); tap('back', () => go('title')); tap('title-set', () => openPanel(false)); tap('setup-set', () => openPanel(false)); tap('p-close', () => { $('panel').hidden = true; note = ''; });
tap('race', async () => {
  await wake(true); const m = save.mode;
  if (m === 'champ') { const c = save.champ; if (!c || c.cat !== cat || c.round >= 3 || c.round === 0) newChamp(); champRace(); }
  else if (m === 'mission') missionRace(picked[cat]);
  else startRace({ id: save.track[cat], laps: save.laps, level: save.level, wet: save.wet, trial: m === 'trial' });
});
const newChamp = () => { save.champ = { cat, team: save.team[cat], level: save.level, laps: save.laps, round: 0, pts: {} }; persist(); };
const missionOf = (id) => (id === 'dia' ? daily(cat) : MISSIONS.find((m) => m.id === id));
function missionRace(id) { const m = missionOf(id); startRace({ id: m.track, laps: m.laps, level: m.level, wet: m.wet, trial: !!m.trial, slot: m.slot, field: m.field, mission: m }); }
const after = (id) => { const L = missionsOf(cat), i = L.findIndex((m) => m.id === id); return L.find((m, k) => k > i && open(save, cat, k) && !((save.stars[m.id] || 0) & 1)) || L.find((m, k) => m.id !== id && open(save, cat, k) && !((save.stars[m.id] || 0) & 1)); };
tap('race2', () => { save.champ = null; persist(); drawSetup(); });
function rewind() { if (screen !== 'race' || paused || !game?.race.rewind()) return; game.snap = true; for (const v of game.cars) v.pv = undefined; }
const layout = new Layout(save, persist, () => { drawOptions(); $('panel').hidden = false; }); input.rest = () => layout.apply();
tap('p-edit', () => { $('panel').hidden = true; if (!game) hud.sample(trackOf(save.track[cat])); layout.open(); }); tap('p-zero', () => { tilt.center(); note = 'Volante centralizado nesta posição.'; drawOptions(); }); tap('b-rewind', rewind);
tap('p-go', () => togglePause(false)); tap('p-reset', () => { togglePause(false); if (!game.race.me.done && game.race.state === 'race') game.race.respawn(); }); tap('p-redo', () => { paused = false; $('panel').hidden = true; startRace(game.setup); }); tap('p-quit', leave);
tap('b-pause', () => togglePause(true)); tap('b-cam', nextCam); tap('r-again', () => startRace(game.setup));  tap('r-menu', leave);
tap('r-next', () => { const c = save.champ; if (game.setup.champ && c && c.round < 3) champRace(); else if (game.setup.champ) { save.champ = null; persist(); leave(); } else if (game.setup.mission) { const n = after(game.setup.mission.id); if (n) { picked[cat] = n.id; missionRace(n.id); } else leave(); } else { const L = byCat(cat), i = L.findIndex((t) => t.id === game.setup.id); save.track[cat] = L[(i + 1) % L.length].id; persist(); startRace({ ...game.setup, id: save.track[cat] }); } });
function champRace() { const c = save.champ; cat = c.cat; body.dataset.cat = cat; startRace({ wet: false, id: byCat(cat)[c.round].id, laps: c.laps, level: c.level, team: c.team, champ: true }); }
function leave() { paused = false; $('panel').hidden = true; sound.stop(); music.duck(false); music.hurry(false); music.play('menu'); drop(); drawSetup(); go('setup'); }
function nextCam() { save.cam = (save.cam + 1) % 3; persist(); if (game) game.snap = true; }

/* ---------- corrida ---------- */
const frame = () => new Promise((r) => setTimeout(r, 30));
// Carro translúcido do fantasma: materiais próprios, para não apagar os dos outros.
function makeGhost(T, wet) {
  const v = makeVehicle(cat, save.team[cat], '7', save.helmet), m = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.26, depthWrite: false }); v.root.rotation.order = 'YXZ'; scrap(v);
  v.root.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = o.receiveShadow = false; } }); v.lamp.visible = false; v.root.visible = false; v.mat = m; v.o = {}; v.tape = new Ghost(`${cat}-${keyOf(T.def.id, wet)}`, T); return v;
}
function placeGhost(dt) {
  const g = game, v = g.ghost, c = g.race.me; if (!v) return; if (dt > 0) v.tape.record(g.race);
  const p = c.lap >= 1 && !c.done ? v.tape.at(g.race.time - c.lapStart, v.o) : null, near = p ? Math.hypot(p.x - c.x, p.z - c.z) : 0; v.root.visible = !!p && !p.end && near > (save.cam === 2 ? 5 : 1.2); if (!v.root.visible) return;
  v.mat.opacity = 0.3 * clamp((near - 1) / 7, 0.25, 1); v.root.position.set(p.x, p.y, p.z); v.root.rotation.set(-Math.atan(p.slope), p.th, 0); if (dt > 0) poseVehicle(v, { v: p.v, yaw: p.yaw, steer: 0, brk: 0 }, dt);
}
const scrap = (v) => v.root.traverse((o) => { if (o.material?.map?.isCanvasTexture && o.material.map !== blobTexture()) { o.material.map.dispose(); o.material.dispose(); } }); // só o número é de cada carro; o resto é compartilhado
function drop() { if (!game) return; const g = game; game = null; for (const v of g.cars) { g.world.scene.remove(v.root); scrap(v); } if (g.ghost) { g.world.scene.remove(g.ghost.root); g.ghost.mat.dispose(); } g.world.dispose(); renderer.renderLists.dispose(); }
async function startRace(setup) {
  if (busy) return; busy = true;
  try {
    const def = TRACKS.find((t) => t.id === setup.id), team = setup.team ?? save.team[cat]; sound.stop(); $('load-name').textContent = def.name; $('load-note').textContent = setup.mission ? `${setup.mission.name}: ${goalsOf(setup.mission)[0].t.toLowerCase()}` : `${def.place}. ${def.note}`; music.hurry(false); music.duck(true); const bar = (k) => { $('load-bar').style.width = `${k}%`; }; bar(8); go('loading'); await frame(); drop(); bar(20); await frame();
    const T = trackOf(def.id, setup.wet); bar(35); await frame();
    const q = save.quality === 'low' ? 0.55 : 1, world = buildWorld(renderer, T, q); bar(75); await frame();
    const race = new Race({ track: T, spec: SPECS[cat], cat, laps: setup.laps, level: setup.level, team, seed: (Math.random() * 1e9) | 0, help: help(), slot: setup.slot ?? 9, field: setup.trial ? 1 : setup.field ?? 12, trial: !!setup.trial, rewinds: setup.trial ? 0 : 3 });
    const cars = race.cars.map((c) => { const v = makeVehicle(cat, c.team, c.player ? '7' : String(((DRIVERS.findIndex((d) => d.code === c.code) * 13 + 11) % 89) + 10), c.player ? save.helmet : (c.id * 3 + 1) % HELMETS.length); v.root.rotation.order = 'YXZ'; world.scene.add(v.root); return v; });
    const fx = new Effects(world.scene, world.theme, T, q); bar(90); await frame();
    const ghost = setup.trial ? makeGhost(T, setup.wet) : null; if (ghost) world.scene.add(ghost.root);
    game = { ghost, key: keyOf(def.id, setup.wet), goals: setup.mission ? goalsOf(setup.mission) : null, setup, race, world, cars, fx, T, t: 0, camTh: race.me.th, camRoll: 0, shake: 0, snap: true, fov: 60, over: 0, crowd: 0, vel: new THREE.Vector3(), pos: new THREE.Vector3(), look: new THREE.Vector3() };
    place(0); chase(0.016); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.clear(); renderer.compile(world.scene, camera); renderer.render(world.scene, camera); bar(100); await frame();
    input.reset(); hud.begin(race, game); if (tilt.on) tilt.center(); paused = false; last = 0; slow = []; go('race'); hud.lights(0, !setup.trial); sound.start(cat, world.theme); music.duck(false); music.play(cat);
    if (!save.seen) { save.seen = true; persist(); hud.hint(tip(), 8); }
    else if (note && save.control === 'tilt') { hud.hint(note, 7); note = ''; }
    if (document.hidden) togglePause(true);
  } catch (e) { console.error(e); sound.stop(); game = null; music.play('menu'); drawSetup(); go('setup'); }
  busy = false;
}

function place(dt) {
  const { race, cars, fx, world } = game, me = race.me;
  race.cars.forEach((c, i) => {
    const v = cars[i], d = Math.hypot(c.x - me.x, c.z - me.z); v.root.visible = d < 650 && (c.player || Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > (save.cam === 2 ? 1.2 : cat === 'moto' ? 2.3 : 4.2)); if (!v.root.visible) return;
    v.root.position.set(c.x, c.y, c.z); v.root.rotation.set(-Math.atan(c.slope), c.th, 0);
    if (dt > 0 || c.v === 0) poseVehicle(v, c, dt);
    if (c.crash > 0) { v.fall = (v.fall || 0) + dt; const k = Math.min(1, v.fall * 3); if (v.moto) { v.lean.rotation.z = 1.45 * k; v.lean.position.y = 0.16 * k; v.root.rotation.y += v.fall * 2.4; v.rider.position.set(0.12 * k, 0.45 * k, -1.1 * k); } else v.root.rotation.y += Math.min(v.fall * 4, 4.6); } else if (v.fall) { v.fall = 0; if (v.rider) v.rider.position.set(0, 0, 0); }
    const blink = c.player && c.ghost > 0 && Math.floor(c.ghost * 9) % 2 === 0; v.lean.visible = !blink; v.lamp.visible = !!(c.brk > 0.1 || (world.theme.rain && Math.floor(game.t * 5) % 2)); const near = d < 60; if (v.near !== near) { v.near = near; v.lean.traverse((o) => { if (o.isMesh && o !== v.lamp) o.castShadow = near && !o.material.transparent; }); }
    if (dt > 0) fx.vehicle(c, v, dt, v.moto, d < 90);
  });
  placeGhost(dt);
}

const V = new THREE.Vector3();
function chase(dt) {
  const g = game, c = g.race.me, moto = cat === 'moto', mode = save.cam, k = c.v / 92, sy = c.y, W = innerWidth, H = innerHeight;
  const travel = c.v > 4 && !c.crash ? Math.atan2(c.vx, c.vz) : c.th, want = c.th + angDiff(travel, c.th) * 0.5;
  g.camTh += angDiff(want, g.camTh) * (g.snap ? 1 : 1 - Math.exp(-(mode === 2 ? 26 : 6.5) * dt)); g.shake = Math.max(0, g.shake - dt * 2.6);
  const rough = c.surf === 'off' ? 0.05 : c.surf === 'kerb' ? 0.03 : 0, jit = (g.shake * 0.22 + rough * Math.min(1, c.v / 20) + k * k * 0.007), j = () => (Math.random() - 0.5) * 2 * jit;
  const f = [Math.sin(g.camTh), Math.cos(g.camTh)]; let roll = 0;
  if (g.over > 0) { // volta de honra: câmera gira em torno do vencedor
    const a = c.th + 2.5 + g.over * 0.28, d = moto ? 5.2 : 8.4; V.set(c.x + Math.sin(a) * d, sy + (moto ? 1.5 : 2), c.z + Math.cos(a) * d); g.pos.lerp(V, g.over < 0.1 ? 1 : 1 - Math.exp(-7 * dt)); g.look.set(c.x, sy + 0.7, c.z);
  } else if (mode === 2 && !c.crash) {
    const lift = moto ? 1.33 : 1.13, back = moto ? 0.28 : -0.42; g.pos.set(c.x + Math.sin(c.th) * back, sy + lift, c.z + Math.cos(c.th) * back); g.look.set(c.x + Math.sin(c.th) * 22, sy + (moto ? 0.75 : 0.45) + c.slope * 22, c.z + Math.cos(c.th) * 22); roll = moto ? (g.cars[c.id].roll || 0) * 0.42 : 0; if (moto) { const s = Math.sin(roll) * 0.7; g.pos.x += Math.cos(c.th) * s; g.pos.z -= Math.sin(c.th) * s; g.pos.y -= Math.abs(s) * 0.3; }
  } else {
    const far = mode === 1, d = (moto ? (far ? 5.6 : 3.7) : far ? 9.2 : 6.3) + k * (moto ? 0.7 : 1.1) + (c.turbo ? 0.5 : 0), up = moto ? (far ? 2.15 : 1.55) : far ? 3.1 : 2.05; let x = c.x - f[0] * d, z = c.z - f[1] * d;
    const intro = g.race.state === 'grid' ? clamp(1 - g.race.clock / 2.6, 0, 1) : 0; if (intro) { const e = intro * intro * (3 - 2 * intro), a = c.th + Math.PI + e * 2.5; x = c.x + Math.sin(a) * (d - e * 0.6); z = c.z + Math.cos(a) * (d - e * 0.6); }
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
    case 'wall': if (e.hit > 1.5) { sound.hit(e.hit); fx.sparks(e.x, e.y, e.z, Math.min(16, 3 + e.hit), e.v); game.shake = Math.min(1, game.shake + e.hit * 0.05); } else if (e.v > 12) { sound.scrape(); if (Math.random() < 0.3) fx.sparks(e.x, e.y, e.z, 2, e.v); } break;
    case 'touch': if (e.hit > 0.4) { if (sound.every('touch', 160)) { sound.hit(1 + Math.min(6, e.hit * 0.5)); fx.sparks(e.x, e.y, e.z, 3, me.v); } game.shake = Math.min(0.5, game.shake + Math.min(0.12, e.hit * 0.02)); } break;
    case 'crash': sound.hit(18); game.shake = 1; hud.toast(cat === 'moto' ? 'Queda!' : 'Batida!', 1.5); if (race.canRewind && sound.every('tip-rw', 60000)) hud.hint('Toque em ↺ para voltar alguns segundos.', 3); break;
    case 'rewind': sound.back(); hud.toast(`Voltou no tempo. ${race.rewinds ? `Resta${race.rewinds > 1 ? 'm' : ''} ${race.rewinds}` : 'Acabou'}`, 1.4); break;
    case 'lap': { const old = save.best[game.key], rec = !old || e.time < old; if (game.ghost) game.ghost.tape.finish(e.time, game.ghost.tape.cur); sound.chime(e.record || rec);
      hud.toast(`${rec && old ? 'Recorde seu! ' : e.record ? 'Melhor volta ' : ''}${clock(e.time)}`, 2.2); if (rec) { save.best[game.key] = +e.time.toFixed(3); persist(); } break; }
    case 'final': hud.toast('Última volta', 2.4); music.hurry(true); break;
    case 'finish': finish(e.pos); break;
    default:
  }
}
function finish(pos) {
  const g = game, me = g.race.me, S = g.race.stats, T = g.setup.trial, M = g.setup.mission; g.over = 0.001; g.rows = g.race.results(); pos = g.rows.findIndex((r) => r.player) + 1; g.tally = { ...S, pos, laps: [...me.laps] }; input.reset(); music.hurry(false);
  const c = save.champ, A = save.stats; A.races++; A.km += (g.setup.laps * g.T.L) / 1000; A.passes += S.passes; A.crashes += S.crash; if (pos === 1 && !T) { A.wins++; save.wins[g.T.def.id] = (save.wins[g.T.def.id] || 0) + 1; }
  if (M) {
    const was = total(save), old = M.id === 'dia' ? dayBits() : save.stars[M.id] || 0, got = judge(M, g.race); g.stars = { got, old, all: got | old };
    if (M.id === 'dia') { const t = today(), o = save.daily, D = save.daily = o.day === t ? o : { day: t, n: o.n || 0, last: o.last || 0 }; D[`s-${cat}`] = old | got; if (got & 1 && D.last !== t) { D.n = D.last === yesterday() ? D.n + 1 : 1; D.last = t; } }
    else save.stars[M.id] = old | got;
    g.prize = PRIZES.find((p) => p.at > was && p.at <= total(save));
  }
  const good = M ? !!(g.stars.got & 1) : T || pos <= 3; sound.finish(good); music.duck(true); hud.toast(M ? (good ? 'Missão cumprida!' : 'Não foi desta vez') : T ? `Melhor ${clock(me.best)}` : pos === 1 ? 'Vitória!' : `${pos}º lugar`, 3);
  if (g.setup.champ && c) { g.rows.forEach((r, i) => { const k = r.player ? 'VOCÊ' : r.code; c.pts[k] = (c.pts[k] || 0) + POINTS[i]; }); c.round++; }
  persist(); g.doneAt = 3.4;
}
function showResults() {
  const rows = game.rows, i = rows.findIndex((r) => r.player), c = save.champ, champ = game.setup.champ && c, t0 = rows[0].time, li = (k, team, name, val, me) => { const e = node('li', { className: me ? 'me' : '' }, node('span', { textContent: String(k) }), node('i'), node('span', { textContent: name }), node('em', { textContent: val })); e.children[1].style.background = TEAMS[team].main; return e; };
  $('r-pos').textContent = `${i + 1}º`; $('r-title').textContent = i === 0 ? 'Vitória' : i < 3 ? 'Pódio' : i < 8 ? 'Boa corrida' : 'Na próxima vai';
  $('r-sub').textContent = `${game.T.def.name}, ${game.setup.laps} voltas. Sua melhor volta: ${clock(rows[i].best)}`;
  const M = game.setup.mission, T = game.setup.trial, q = game.tally, S = game.stars; music.duck(false);
  if (T) { const b = rows[0].best; $('r-pos').textContent = clock(b, 1); $('r-title').textContent = save.best[game.key] >= b - 0.001 ? 'Recorde seu' : 'Tempo marcado'; $('r-sub').textContent = `${game.T.def.name}, ${game.setup.laps} voltas. Seu recorde: ${clock(save.best[game.key])}`; }
  else $('r-sub').textContent += `. ${q.passes} ${q.passes === 1 ? 'ultrapassagem' : 'ultrapassagens'}, ${Math.round(q.top * 3.6)} km/h de máxima`;
  if (M) $('r-title').textContent = S.got & 1 ? 'Missão cumprida' : 'Missão não cumprida';
  $('r-pos').classList.toggle('time', !!T); $('r-goals').hidden = !M; if (M) $('r-goals').replaceChildren(...game.goals.map((g, k) => node('li', { className: (S.got >> k) & 1 ? 'on' : (S.old >> k) & 1 ? 'had' : '' }, node('u', { textContent: '★' }), node('span', { textContent: g.t }))));
  $('r-prize').hidden = !game.prize; if (game.prize) $('r-prize').textContent = `Prêmio novo: ${game.prize.name}. Já está na garagem.`;
  $('r-list').replaceChildren(...rows.map((r, k) => li(k + 1, r.team, r.name, k ? `+${(r.time - t0).toFixed(1)}` : clock(r.time, 1), r.player)));
  if (T) $('r-list').replaceChildren(...q.laps.map((t, k) => li(k + 1, save.team[cat], t === Math.min(...q.laps) ? 'Melhor volta' : 'Volta', clock(t), t === Math.min(...q.laps)))); $('r-list').classList.toggle('few', rows.length < 7);
  $('r-champ').hidden = !champ;
  if (champ) { const who = Object.keys(c.pts).map((k) => { const d = DRIVERS.find((q) => q.code === k); return { name: d ? d.name : 'Você', team: d ? d.team : c.team, me: !d, p: c.pts[k] }; }).sort((a, b) => b.p - a.p); $('r-points').replaceChildren(...who.map((w, k) => li(k + 1, w.team, w.name, String(w.p), w.me))); if (c.round >= 3) { const k = who.findIndex((w) => w.me); $('r-title').textContent = k === 0 ? 'Você é campeão!' : `${k + 1}º no campeonato`; } }
  $('r-next').textContent = champ ? (c.round < 3 ? 'Próxima etapa' : 'Encerrar') : M ? (after(M.id) ? 'Próxima missão' : 'Voltar às missões') : 'Próxima pista'; $('r-again').hidden = !!champ; $('r-again').textContent = M || T ? 'Tentar de novo' : 'Correr de novo'; $('r-again').classList.toggle('alt', !(M && !(S.got & 1))); $('r-next').classList.toggle('alt', !!M && !(S.got & 1)); go('results');
}

/* ---------- laço e qualidade ---------- */
let last = 0, slow = [], full = 2;
function setRatio(reset) { const d = Math.min(devicePixelRatio || 1, 2); full = save.quality === 'low' ? Math.min(d, 1) : save.quality === 'high' ? d : Math.min(d, 1.6); if (reset) ratio = full; const W = innerWidth, H = innerHeight; if (W && H) { renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); } }
function pace(ms) { // baixa a resolução se faltar fôlego e devolve quando sobra
  if (save.quality !== 'auto') return; slow.push(ms); if (slow.length < 50) return; const m = [...slow].sort((a, b) => a - b)[30]; slow = [];
  const old = ratio; if (m > 20.5) ratio = Math.max(0.75, ratio * 0.87); else if (m < 14 && ratio < full) ratio = Math.min(full, ratio * 1.06); if (ratio !== old) { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); }
}
function tick(now) {
  requestAnimationFrame(tick); const raw = last ? now - last : 16; last = now; const dt = Math.min(0.05, raw / 1000), t = now / 1000;
  if (screen === 'title' || screen === 'setup') { if (layout.on) renderer.clear(); else drawShow(t, dt); return; }
  if (!game || (screen !== 'race' && screen !== 'results') || lost) return;
  advance(paused ? 0 : dt, raw);
}
function advance(dt, raw = 16) {
  const g = game, me = g.race.me;
  if (dt > 0) {
    g.t += dt; g.race.step(dt, g.demo ? g.demo(g.race) : input.read(save.auto)); events(); if (!game) return; place(dt);
    if (g.over > 0) { g.over += dt; if ((g.stars ? g.stars.got & 1 : me.pos <= 3) && Math.random() < dt * 7) g.fx.confetti(me.x, me.y, me.z); if (screen === 'race' && g.over > g.doneAt) showResults(); }
    g.crowd = damp(g.crowd, g.over > 0 && g.over < 9 ? 1 : g.race.state === 'grid' ? 0.5 : Math.abs(((me.prog / g.T.L + 0.5) % 1) - 0.5) < 0.035 ? 0.55 : 0.06, 2, dt); sound.update(me, g.race.cars, g.crowd); chase(dt); g.fx.guideline(me, save.guide); g.vel.set(me.vx, 0, me.vz); g.fx.update(dt, camera, g.vel, innerHeight * ratio * 1.1); pace(raw);
    if (me.draft > 0.45 && !g.drafted && !me.done) { g.drafted = true; if (sound.every('draft', 9000)) hud.toast('Vácuo', 0.9); } else if (me.draft < 0.1) g.drafted = false;
    if (g.race.wrongWay > 0.8 && sound.every('wrong', 2500)) hud.toast('Contramão', 1.2);
    V.set(me.x + Math.sin(me.th) * 9, me.y, me.z + Math.cos(me.th) * 9); g.world.update(V, dt, g.t); if (screen === 'race') hud.update(dt);
  }
  renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.clear(); renderer.render(g.world.scene, camera);
}
let lost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; togglePause(true); });
canvas.addEventListener('webglcontextrestored', () => { lost = false; studio(); if (game) { const s = game.setup; paused = false; $('panel').hidden = true; startRace(s); } });
addEventListener('resize', () => { setRatio(false); if (game) game.snap = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { togglePause(true); sound.hold(true); } else { sound.hold(false); last = 0; } });
for (const t of ['pointerup', 'touchend', 'keydown']) addEventListener(t, () => { sound.unlock(); if (sound.ctx && !music.ctx) { music.attach(sound.ctx, sound.lim); music.play(screen === 'race' ? cat : 'menu'); } }, { passive: true });
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.plan,.sheet,#missions')) e.preventDefault(); }, { passive: false });

body.dataset.cat = cat; applyOptions(); document.fonts?.load('italic 800 40px "Barlow Condensed"').catch(() => {}); go('title'); requestAnimationFrame(tick);
connect(() => { applyOptions(); if (screen === 'setup') drawSetup(); });
window.retaFinal = { layout, tilt, music, input, hud, startRace, missionRace, get game() { return game; }, get screen() { return screen; }, save, advance, renderer, sound, get ratio() { return ratio; } };
