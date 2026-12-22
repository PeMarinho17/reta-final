// Corrida: física do jogador, rivais, contatos, voltas e classificação. Não conhece tela nem som.
import { angDiff, latMax, brakeMax, accelMax } from './track.js';
import { DRIVERS, LEVELS, TYRES } from './data.js';
import { fresh, watch, award, bank, lose, lapped } from './skills.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const G = 9.81;

export function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Race {
  constructor({ track, spec, cat, laps, level, team, seed = 1, help = {}, slot = 9, field = 12, trial = false, rewinds = 0, mine = null, tyre = 1, wear = false, elim = 0, people = null, bots = null, goAt = 0, host = false }) {
    Object.assign(this, { track, S: spec, cat, laps, level: typeof level === 'object' ? level : LEVELS[level], trial, rewinds, seed, elim, wear, P: mine || spec, tyre: TYRES[tyre] || TYRES[1], sk: fresh(), rival: null, press: -9, was: 0, cut: elim ? 26 : 0, left: field, dry: track.def.grip > 0.9, past: [], pastT: 0 });
    this.help = { steer: 0.5, brake: false, abs: true, tc: true, ...help };
    this.rnd = mulberry(seed);
    this.grip = track.def.grip;
    this.time = 0; this.state = 'grid'; this.lights = 0; this.clock = 0;
    this.goAt = goAt || 1.2 + 5 * 0.8 + 0.5 + this.rnd() * 1.1; this.net = !!people; this.host = host;
    this.events = []; this.wrongWay = 0; this.stuck = 0; this.wake = 0;
    const benched = DRIVERS.findIndex((d) => d.team === team);
    const rivals = people ? bots.map((i) => ({ ...DRIVERS[i] })) : DRIVERS.filter((_, i) => i !== benched).map((d) => ({ ...d }));
    // grade: os mais rápidos na frente, com alguma sorte
    if (!people) rivals.sort((a, b) => (b.skill + this.rnd() * 0.35) - (a.skill + this.rnd() * 0.35));
    rivals.length = Math.min(rivals.length, field - 1);
    this.cars = [];
    for (let g = 0, r = 0; g < field; g++) {
      const who = people?.find((p) => p.slot === g), me = people ? !!who?.me : g === Math.min(slot, field - 1), d = me ? null : who || rivals[r++];
      const c = {
        id: g, player: me, ai: !me, human: me || !!who, remote: !!people && !me && (!host || !!who), pid: who?.pid ?? -1, helmet: who?.helmet, name: me ? 'Você' : d.name, code: me ? 'VOCÊ' : d.code, team: who ? who.team : me ? team : d.team,
        grid: g, prog: -(9 + g * (cat === 'moto' ? 6 : 8.5)), d: (g % 2 ? 1 : -1) * track.half * 0.45,
        v: 0, vx: 0, vz: 0, th: 0, yaw: 0, steer: 0, thr: 0, brk: 0, x: 0, y: 0, z: 0, slope: 0, slip: 0,
        lap: 0, lapStart: 0, last: 0, best: Infinity, laps: [], done: false, finish: Infinity, pos: g + 1,
        energy: 0.6, turbo: false, draft: 0, surf: 'road', gear: 1, rpm: 0.2, crash: 0, lock: 0, spin: 0, wheelie: 0, fall: 0, abs: 0, tc: 0, use: 0, ghost: 0, hint: 0, topV: 0, rubber: 1, wing: 0, open: false, out: 0,
        skill: me ? 0 : this.level.base + this.level.span * (d.skill ?? 0.6), react: 0.12 + this.rnd() * 0.35,
        bias: (this.rnd() - 0.5) * 1.6, wantD: 0, avoid: 0, avoidT: 0, yield: 0, mood: this.rnd() * 6.28, vd: 0,
      };
      c.wantD = c.d;
      this.cars.push(c);
      if (me) this.me = c;
      this.place(c, c.prog, c.d);
    }
    this.p = {}; this.q = {}; this.zones = cat === 'formula' && this.dry && !trial && field > 1 ? straights(track) : []; this.zone = -1;
    // rival da corrida: o mais forte entre os que largam logo à frente
    this.rival = trial || people ? null : this.cars.filter((c) => c.ai && c.grid < this.me.grid).slice(-3).sort((a, b) => b.skill - a.skill)[0] || this.cars.find((c) => c.ai) || null;
    // tudo que as missões podem cobrar
    this.stats = { touch: 0, hard: 0, off: 0, wall: 0, crash: 0, reset: 0, passes: 0, draft: 0, turbo: 0, top: 0, brakes: 0, start: this.me.pos, led: 0, rewind: 0 };
    if (trial) { // contra o relógio: já chega lançado na linha
      const s = -260; this.place(this.me, s, track.sample(track.line, s), Math.min(58, track.sample(track.prof, s) * 0.9)); this.me.gear = 4;
      this.state = 'race'; this.emit('go');
    }
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  place(c, prog, d, v = 0) {
    const o = this.track.at(prog, d, {});
    c.prog = prog; c.d = d; c.x = o.x; c.y = o.y; c.z = o.z; c.th = o.th; c.slope = o.slope; c.hint = o.i;
    c.v = v; c.vx = Math.sin(o.th) * v; c.vz = Math.cos(o.th) * v; c.yaw = 0; c.steer = 0; c.slip = 0; c.vd = 0;
  }

  respawn(c = this.me) {
    this.place(c, c.prog, clamp(this.track.sample(this.track.line, c.prog), -3, 3), 14);
    c.crash = 0; c.ghost = 2.2; c.lock = c.spin = c.wheelie = c.fall = 0; this.stuck = 0; this.wrongWay = 0; this.stats.reset++;
    this.emit('respawn');
  }

  step(dt, input) {
    const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n;
    for (let i = 0; i < n; i++) this.tick(h, input);
  }

  tick(h, input) {
    this.clock += h; if (input.thr > 0.45 && this.was <= 0.45) this.press = this.clock; this.was = input.thr;
    if (this.state === 'grid') {
      const l = clamp(Math.floor((this.clock - 1.2) / 0.8) + 1, 0, 5);
      if (l > this.lights) { this.lights = l; this.emit('light', { n: l }); }
      this.me.thr = input.thr; this.me.brk = 0;
      this.me.rpm += ((input.thr > 0.1 ? 0.72 : 0.22) - this.me.rpm) * Math.min(1, h * 5);
      if (this.clock < this.goAt) return;
      this.state = 'race'; this.lights = 0; this.emit('go');
    }
    if (this.press > 0 && !this.shot && !this.trial) { const late = this.press - this.goAt; if (late > -0.12) { this.shot = true; if (late < 0.5 && !this.me.done) { const best = late < 0.26; this.me.v += best ? 5 : 2.5; this.me.vx += Math.sin(this.me.th) * (best ? 5 : 2.5); this.me.vz += Math.cos(this.me.th) * (best ? 5 : 2.5); award(this, best ? 'start' : 'start2'); } } }
    this.time += h; this.remember(h);
    this.drafts();
    this.wings();
    for (const c of this.cars) if (!c.out) (c.remote ? this.driveFar(c, h) : c.ai ? this.driveAI(c, h) : this.drivePlayer(c, h, input));
    this.contacts();
    for (const c of this.cars) this.laps_(c, h);
    this.rank(); this.count(h); watch(this, h); if (this.elim) this.knock();
  }

  // Asa móvel: abre nas retas quando o carro da frente está a menos de 1 s, e fecha ao frear.
  wings() {
    const m = this.me; if (!this.zones.length || m.done) { m.open = false; m.wing = 0; return; }
    const L = this.track.L, p = ((m.prog % L) + L) % L, z = this.zones.findIndex(([a, b]) => p >= a && p < b);
    if (z !== this.zone) { this.zone = z; const near = this.cars.some((o) => o !== m && !o.out && o.prog > m.prog && (o.prog - m.prog) / Math.max(20, m.v) < 1); m.wing = z >= 0 && near && this.time > 12 ? 1 : 0; if (m.wing) this.emit('wing', { on: true }); }
    const open = !!m.wing && m.thr > 0.5 && m.brk < 0.05 && m.surf === 'road'; if (m.brk > 0.2) m.wing = 0; if (open !== m.open) { m.open = open; if (open) this.emit('wing', { open }); }
  }

  // Eliminação: de tempos em tempos o último sai.
  knock() {
    if (this.net ? !this.host || this.left < 2 : this.me.done) return; if (this.time < this.cut) return;
    this.cut += this.elim; this.left--; this.axe([...this.order].reverse().find((q) => !q.out), this.time);
  }
  axe(c, t) {
    c.out = t; c.ghost = 1e9; c.turbo = false; this.emit('out', { name: c.name, player: c.player, left: this.left });
    if (c.player) { if (!c.done) this.stop(c); } else if (this.left < 2 && !this.me.done) this.stop(this.me); this.rank();
  }
  stop(c) { bank(this); c.done = true; c.finish = this.time; c.ai = true; c.skill = 0.9; c.turbo = false; c.avoidT = 0; this.rank(); this.state = 'done'; this.emit('finish', { pos: c.pos }); }

  count(h) {
    const m = this.me, s = this.stats; if (m.done) return;
    if (m.surf === 'off' && !m.crash) s.off += h; if (m.draft > 0.35) s.draft += h; if (m.turbo) s.turbo += h; if (m.brk > 0.1) s.brakes += h;
    if (m.pos === 1) s.led += h; s.top = Math.max(s.top, m.v);
  }

  // Rebobinar: guarda um retrato da corrida a cada 0,2 s e volta uns 4 s.
  remember(h) {
    if (!this.rewinds || this.me.done || (this.pastT += h) < 0.2) return; this.pastT = 0;
    this.past.push({ sk: structuredClone(this.sk), rivalDone: this.rivalDone, zone: this.zone, time: this.time, stats: { ...this.stats }, cars: this.cars.map((c) => ({ ...c, laps: [...c.laps] })) });
    if (this.past.length > 26) this.past.shift();
  }
  get canRewind() { return this.rewinds > 0 && this.state === 'race' && this.past.length > 5; }
  rewind() {
    if (!this.canRewind) return false;
    const n = Math.max(0, this.past.length - 21), o = this.past[n]; this.past.length = 0; this.pastT = 0; this.rewinds--;
    this.sk = o.sk; this.rivalDone = o.rivalDone; this.zone = o.zone; this.time = o.time; this.cars.forEach((c, i) => Object.assign(c, o.cars[i])); const used = this.stats.rewind + 1; Object.assign(this.stats, o.stats, { rewind: used });
    this.stuck = this.wrongWay = 0; this.me.ghost = Math.max(this.me.ghost, 0.6); this.rank(); this.events.length = 0; this.emit('rewind'); return true;
  }

  drafts() {
    for (const c of this.cars) {
      let best = 0;
      for (const o of this.cars) {
        if (o === c || o.crash || o.out) continue;
        const gap = o.prog - c.prog;
        if (gap > 3 && gap < 48 && Math.abs(o.d - c.d) < 2.1) best = Math.max(best, 1 - gap / 52);
      }
      c.draft += ((c.v > 35 ? best : 0) - c.draft) * 0.05;
    }
  }

  gearbox(c, h) {
    const S = c.player ? this.P : this.S, top = (g) => S.vmax * 1.03 * Math.pow(g / S.gears, 0.78);
    let g = c.gear;
    if (c.v > top(g) * 0.975 && g < S.gears) g++;
    else if (g > 1 && c.v < top(g - 1) * 0.86) g--;
    if (g !== c.gear) { if (c.player) this.emit('gear', { up: g > c.gear }); c.gear = g; }
    const want = clamp(c.v / top(g), 0.18, 1);
    c.rpm += (want - c.rpm) * Math.min(1, h * 14);
  }

  drivePlayer(c, h, inp) {
    const T = this.track, S = this.P, p = this.p;
    if (c.ghost > 0) c.ghost -= h;
    if (c.crash > 0) {
      c.crash -= h; c.v *= Math.exp(-1.6 * h); c.vx *= Math.exp(-1.6 * h); c.vz *= Math.exp(-1.6 * h);
      c.x += c.vx * h; c.z += c.vz * h; c.thr = c.brk = 0; c.turbo = false;
      this.follow(c, true);
      if (c.crash <= 0) this.respawn(c);
      return;
    }
    T.project(c.x, c.z, c.hint, p);
    const ad = Math.abs(p.d), v0 = c.v;
    c.surf = ad < T.half + 0.35 ? 'road' : ad < T.half + 1.5 && p.kerb ? 'kerb' : T.street ? 'road' : 'off';
    const off = c.surf === 'off', moto = this.cat === 'moto';
    // no topo de uma lombada o carro fica leve; no fundo de um vale, pesado
    const bend = (T.sample(T.slope, p.s + 7) - T.sample(T.slope, p.s - 7)) / 14, load = clamp(1 + (v0 * v0 * bend) / G, 0.84, 1.14);
    const life = c.rubber, tread = this.wear ? this.tyre.g * (life > 0.35 ? 1 - (1 - life) * 0.03 : 0.98 - (0.35 - life) * 0.22) : 1;
    const g = this.grip * tread * load * (off ? 0.55 : c.surf === 'kerb' ? 0.94 : 1);
    // pedais, com freio automático opcional
    let thr = inp.thr, brk = inp.brk;
    if (this.help.brake) {
      const look = T.sample(T.prof, p.s + v0 * 0.12) * 0.96;
      if (v0 > look + 1) { thr = 0; brk = Math.max(brk, clamp((v0 - look) / 5, 0, 1)); } else if (v0 > look) thr = Math.min(thr, 0.4);
    }
    // pé leve ou pesado: o pedal leva um instante para chegar onde o dedo mandou
    c.thr += clamp(thr - c.thr, -9 * h, 6 * h); c.brk += clamp(brk - c.brk, -10 * h, 8 * h); thr = c.thr; brk = c.brk;
    const fx = Math.sin(c.th), fz = Math.cos(c.th);
    let vf = c.vx * fx + c.vz * fz, vr = c.vx * -fz + c.vz * fx;
    // turbo
    c.turbo = inp.turbo && c.energy > 0.01 && thr > 0.1 && !off;
    c.energy = clamp(c.energy + (c.turbo ? -h / (S.tank || 5.5) : brk > 0.2 && vf > 15 ? (h / 11) * Math.min(1, brk * 1.4) : h / 46), 0, 1);
    // O pneu tem um orçamento só: o que a curva gasta falta para frear e acelerar, e vice-versa.
    const side = latMax(S, vf, g), use = c.use = clamp(Math.abs(c.yaw * vf) / side, 0, 1), rest = Math.sqrt(1 - 0.8 * use * use);
    const ease = (k, to, up, down) => k + clamp(to - k, -down * h, up * h);
    // freio: um pouco antes do fim do curso é o ponto mais forte; passou dele, trava (ou o ABS segura)
    const bMax = brakeMax(S, vf, g), bCan = bMax * rest, bAsk = brk * bMax * 1.14; let stop = bAsk, lock = 0; c.abs = Math.max(0, c.abs - h);
    if (bAsk > bCan && vf > 4) { if (this.help.abs) { stop = bCan * 0.96; c.abs = 0.12; } else { lock = clamp((bAsk / bCan - 1) * 3.2, 0, 1); stop = bCan * (1 - 0.2 * lock); } }
    c.lock = ease(c.lock, lock, 5, 7);
    // motor: sobra força em marcha baixa; se passar do que a traseira aguenta, patina (ou o controle de tração corta)
    const push = S.power / Math.max(vf, 1), tCan = S.a0 * g * 1.12 * (1 + (S.latV * vf * vf) / S.lat) * rest; let pull = thr * Math.min(S.a0 * 1.32, push) * (c.turbo ? S.turbo : 1), spin = 0; c.tc = Math.max(0, c.tc - h);
    if (pull > tCan) { if (this.help.tc) { pull = tCan * 0.96; if (vf > 2 && thr * Math.min(S.a0 * 1.32, push) > tCan * 1.12) c.tc = 0.12; } else { spin = clamp((pull / tCan - 1) * 2, 0, 1); pull = tCan * (1 - 0.22 * spin); } }
    c.spin = ease(c.spin, spin, 4, 6);
    if (moto) { const up = brk < 0.05 && use < 0.5 && vf > 3 && vf < 48 ? clamp((pull - S.a0 * 0.8) / (S.a0 * 0.35), 0, 1) * (this.help.tc ? 0.35 : 1) : 0; c.wheelie = ease(c.wheelie, up, 1.6, 3); }
    const drag = (S.power / S.vmax ** 3) * vf * vf * (c.open ? 0.8 : 1);
    if (this.wear) c.rubber = Math.max(0, c.rubber - ((vf * h) / (T.L * this.tyre.life)) * (0.55 + use * 0.9 + c.lock * 6 + c.spin * 4 + (off ? 1 : 0)));
    let a = pull * (off ? 0.62 : 1) - drag * (1 - 0.2 * c.draft) - (1 - thr) * (1.4 + 2.6 * c.rpm) - stop - use * use * 0.7;
    if (off) a -= 4 + vf * 0.2;
    a -= G * p.slope * 0.7;
    vf = Math.max(0, vf + a * h);
    // direção: frear de leve joga peso na frente e ajuda a entrar; frear forte ou travar tira a frente
    const target = clamp(inp.steer, -1, 1);
    c.steer += clamp(target - c.steer, -S.steerRate * h, S.steerRate * h);
    const front = (1 + 0.05 * clamp(1 - Math.abs(brk - 0.3) / 0.3, 0, 1)) * (1 - 0.2 * brk * brk) * (1 - 0.72 * c.lock) * (1 - 0.35 * c.wheelie);
    const kMax = Math.min(1 / S.minRadius, latMax(S, vf, g) / Math.max(vf * vf, 1)) * front * 1.04;
    let k = -c.steer * kMax;
    if (this.help.steer > 0 && vf > 6) {
      const road = T.sample(T.curv, p.s + vf * 0.16), err = angDiff(p.th, c.th);
      const auto = road * (0.35 + 0.65 * this.help.steer) + err * (0.035 * this.help.steer) * (1 - Math.abs(c.steer) * 0.7);
      k += clamp(auto, -kMax, kMax) * this.help.steer * 1.05;
    }
    k = clamp(k, -kMax, kMax);
    // traseira patinando: sai de lado para fora da curva; soltar o acelerador ou virar contra corrige
    const loose = c.spin * clamp((vf - 7) / 26, 0, 1) * (off ? 0.4 : 1), way = Math.abs(c.yaw) > 0.03 ? Math.sign(c.yaw) : 0;
    c.yaw += (vf * k + way * loose * 0.5 - c.yaw) * Math.min(1, S.yawRate * (1 - 0.3 * loose) * h);
    if (c.surf === 'kerb' && vf > 25) c.yaw += Math.sin(c.prog * 2.3) * 0.9 * h;
    c.th += c.yaw * h;
    const sp = Math.hypot(vf, vr);
    vr *= Math.exp(-(off ? 3 : S.slip * this.grip * (1 - 0.72 * loose) * (1 - 0.4 * c.lock)) * h);
    vf = Math.sqrt(Math.max(0, vf * vf + (sp * sp - vf * vf - vr * vr) * 0.55));
    c.slip = vr;
    // moto sem ajudas: roda travada ou patinando com a moto deitada derruba
    c.fall = moto && !c.ghost && vf > 9 && use > 0.55 && (c.lock > 0.5 || c.spin > 0.75) ? c.fall + h : Math.max(0, c.fall - 2 * h);
    if (c.fall > 0.42) { c.fall = 0; c.crash = 2.1; this.stats.crash++; this.emit('crash', { v: vf }); }
    // a velocidade ainda aponta no rumo antigo: o deslize nasce daqui
    c.vx = fx * vf - fz * vr; c.vz = fz * vf + fx * vr;
    c.x += c.vx * h; c.z += c.vz * h;
    c.v = vf;
    this.follow(c, false);
    this.gearbox(c, h);
    // contramão ou parado: ajuda a voltar
    const facing = Math.cos(angDiff(c.th, p.th));
    this.wrongWay = facing < -0.2 && c.v > 3 ? this.wrongWay + h : Math.max(0, this.wrongWay - h * 2);
    this.stuck = c.v < 3 && thr > 0.3 && this.time > 4 ? this.stuck + h : 0;
    if (this.wrongWay > 2.5 || this.stuck > 1.8) this.respawn(c);
  }

  // Reprojeta na pista, soma o progresso e resolve muros.
  follow(c, crashed) {
    const T = this.track, S = c.player ? this.P : this.S, p = this.p, was = T.project(c.x, c.z, c.hint, p);
    let ds = p.s - (((c.prog % T.L) + T.L) % T.L);
    if (ds > T.L / 2) ds -= T.L; if (ds < -T.L / 2) ds += T.L;
    c.prog += ds; c.hint = was.near; c.d = p.d; c.y = p.y; c.slope = p.slope;
    const lim = (p.d > 0 ? p.wr : p.wl) - S.wid / 2 - 0.25;
    if (Math.abs(p.d) <= lim) return;
    const side = Math.sign(p.d), rx = -Math.cos(p.th), rz = Math.sin(p.th), over = Math.abs(p.d) - lim;
    c.x -= rx * side * over; c.z -= rz * side * over; c.d = side * lim;
    let vn = (c.vx * rx + c.vz * rz) * side;
    if (vn <= 0) return;
    let vt = c.vx * Math.sin(p.th) + c.vz * Math.cos(p.th);
    this.emit('wall', { hit: vn, side, x: c.x + rx * side, z: c.z + rz * side, y: c.y, v: c.v });
    vt *= Math.max(0.35, 1 - vn * 0.016);
    if (vn < 2) vt *= 0.996;
    if (vn > 1.5 && c.player) lose(this);
    c.vx = Math.sin(p.th) * vt - rx * side * vn * 0.32; c.vz = Math.cos(p.th) * vt - rz * side * vn * 0.32;
    if (crashed) return;
    c.th += angDiff(p.th + side * 0.03, c.th) * Math.min(1, 0.25 + vn * 0.04);
    c.yaw *= 0.3; c.v = Math.max(0, c.vx * Math.sin(c.th) + c.vz * Math.cos(c.th));
    if (vn > 1.5) this.stats.wall++;
    if (vn > S.wallCrash && !c.ghost) { this.stats.crash++; c.crash = this.cat === 'moto' ? 2.1 : 1.6; this.emit('crash', { v: c.v }); }
  }

  driveAI(c, h) {
    const T = this.track, S = this.S;
    if (c.ghost > 0) c.ghost -= h;
    if (this.time < c.react) return;
    const v = c.v, me = this.me, wob = Math.sin(this.time * 0.35 + c.mood);
    let rub = 1;
    if (c !== me && !c.done) rub = 1 + clamp((this.pack() - c.prog) / 260, -1, 1) * this.level.rubber;
    const lane = T.sample(T.line, c.prog + v * 0.35);
    let want = lane + c.bias * 0.6 + wob * 0.3, cap = Infinity;
    // ultrapassagem: acha quem está na frente e escolhe o lado com mais espaço
    const W = S.wid + 0.75;
    let ahead = null, gapA = Infinity;
    for (const o of this.cars) {
      if (o === c || (o.crash && this.cat !== 'moto') || o.ghost > 0) continue;
      const gap = o.prog - c.prog;
      if (gap > 0 && gap < 12 + v * 0.55 && gap < gapA && Math.abs(o.d - c.d) < W && (o.v < v + 2)) { ahead = o; gapA = gap; }
    }
    if (ahead) {
      if (c.avoidT <= 0) {
        const roomR = T.half - 1.1 - ahead.d, roomL = T.half - 1.1 + ahead.d, k = T.sample(T.lineK, c.prog + 40);
        c.avoid = roomR + (k < 0 ? 1.5 : 0) + (c.d - ahead.d) > roomL + (k > 0 ? 1.5 : 0) - (c.d - ahead.d) ? 1 : -1;
        c.avoidT = 1.4;
      }
      c.pass = ahead.d + c.avoid * (W + 0.5);
      if (gapA < S.len * 1.5 + Math.max(0, v - ahead.v) * 0.45) cap = ahead.v - 0.3 + Math.max(0, gapA - S.len * 1.15) * 0.8;
    }
    if (c.avoidT > 0) c.avoidT -= h;
    if (c.avoidT > 0) want = c.pass;
    for (const o of this.cars) { // lado a lado: não feche a porta
      if (o === c || o.ghost > 0) continue;
      if (Math.abs(o.prog - c.prog) < S.len * 1.25) { const side = Math.sign(c.d - o.d) || 1; if ((want - o.d) * side < W) want = o.d + side * W; }
    }
    want = clamp(want, -T.half + 1.1, T.half - 1.1);
    const rate = clamp(1 + v * 0.075, 1, this.cat === 'moto' ? 6 : 5.2), vd = clamp((want - c.d) * 1.7, -rate, rate);
    c.vd += (vd - c.vd) * Math.min(1, h * 5);
    const offLine = Math.abs(c.d - lane), turn = Math.min(1, Math.abs(T.sample(T.curv, c.prog)) * 90);
    let goal = T.sample(T.prof, c.prog + v * 0.05) * c.skill * rub * (1 - Math.min(0.05, offLine * 0.012) * turn);
    goal = Math.min(goal * (1 + 0.03 * c.draft), cap);
    if (c.yield > 0) { c.yield -= h; goal *= 0.93; }
    if (c.done) goal *= 0.82;
    let a;
    if (v > goal) { a = -Math.min(brakeMax(S, v, this.grip), (v - goal) * 6); c.brk = clamp(-a / 12, 0, 1); c.thr = 0; }
    else { a = Math.min(accelMax(S, v) * (0.9 + 0.1 * c.skill), (goal - v) * 6); c.thr = 1; c.brk = 0; a = Math.min(a, S.a0 * this.grip); }
    c.v = Math.max(0, v + a * h);
    const k = T.sample(T.curv, c.prog);
    c.prog += (c.v * h) / Math.max(0.5, 1 + k * c.d);
    c.d += c.vd * h;
    const o = T.at(c.prog, c.d, this.q), th = o.th - Math.atan2(c.vd, Math.max(c.v, 8));
    const yaw = angDiff(th, c.th) / h;
    c.yaw += (clamp(yaw, -3, 3) - c.yaw) * Math.min(1, h * 6);
    c.th = th; c.x = o.x; c.y = o.y; c.z = o.z; c.slope = o.slope; c.hint = o.i;
    c.vx = Math.sin(th) * c.v; c.vz = Math.cos(th) * c.v; c.steer = clamp(-c.yaw / 1.2, -1, 1); c.slip = 0;
    c.surf = 'road';
    this.gearbox(c, h);
  }

  /* ---------- rede: cada aparelho dirige o seu carro; quem criou a sala dirige os robôs ---------- */
  pack() { // ponto da pista que os robôs perseguem: a média das pessoas ainda correndo
    if (!this.net) return this.me.prog; let s = 0, n = 0; for (const c of this.cars) if (c.human && !c.done && !c.out && !c.lost) { s += c.prog; n++; } return n ? s / n : this.me.prog;
  }
  tell(c) {
    const i = c.hint, T = this.track, r = (v, k) => Math.round(v * k) / k, th = T.th[i];
    return [c.id, r(this.time, 1000), r(c.prog, 100), r(c.d, 100), r(c.v, 100), r(angDiff(c.th, th), 1000), r(c.yaw, 1000), r(c.steer, 100), r(c.vz * Math.sin(th) - c.vx * Math.cos(th), 100),
      (c.brk > 0.1 ? 1 : 0) + (c.turbo ? 2 : 0) + (c.crash > 0 ? 4 : 0) + (c.ghost > 0 ? 8 : 0) + (c.done ? 16 : 0) + (c.open ? 32 : 0), c.done && Number.isFinite(c.finish) ? r(c.finish, 1000) : 0, Number.isFinite(c.best) ? r(c.best, 1000) : 0, c.out ? r(c.out, 1000) : 0];
  }
  // Recebe o retrato de um carro que vive em outro aparelho e o traz para o instante de agora.
  hear(a) {
    if (!Array.isArray(a) || a.length !== 13 || !a.every(Number.isFinite)) return; const c = this.cars[a[0]]; if (!c || !c.remote) return; const f = c.far || (c.far = { t: -9, ep: 0, ed: 0 }); if (a[1] <= f.t) return;
    const [, t, prog, d, v, rel, yaw, steer, vd, g, end, best] = a, W = this.track.half + 30, age = clamp(this.time - t, -0.2, 0.6), first = f.t < 0, p = prog + v * age, q = clamp(d + vd * age, -W, W);
    f.ep = c.prog - p; f.ed = c.d - q; if (first || Math.abs(f.ep) > 25) f.ep = f.ed = 0; Object.assign(f, { t, raw: a, at: this.time, p, q, vd: clamp(vd, -20, 20), rel, yaw: clamp(yaw, -4, 4) });
    c.v = clamp(v, 0, 140); c.steer = clamp(steer, -1, 1); c.brk = g & 1; c.thr = g & 1 ? 0 : 1; c.turbo = !!(g & 2); c.crash = g & 4 ? 0.3 : 0; c.ghost = g & 8 ? 0.3 : 0; c.open = !!(g & 32); if (best) c.best = best; if (g & 16 && !c.done && end) { c.done = true; c.finish = end; }
  }
  driveFar(c, h) {
    const T = this.track, f = c.far; if (!f) return; const quiet = this.time - f.at; c.lost = quiet > 1.5; if (quiet > 0.8) { c.v *= Math.exp(-1.2 * h); f.vd *= Math.exp(-6 * h); c.ghost = 0.3; }
    f.p += (c.v * h) / Math.max(0.5, 1 + T.sample(T.curv, f.p) * f.q); f.q = clamp(f.q + f.vd * h, -T.half - 30, T.half + 30); const k = Math.exp(-9 * h); f.ep *= k; f.ed *= k; c.prog = f.p + f.ep; c.d = f.q + f.ed;
    const o = T.at(c.prog, c.d, this.q); c.x = o.x; c.y = o.y; c.z = o.z; c.slope = o.slope; c.hint = o.i; c.th += angDiff(o.th + f.rel, c.th) * Math.min(1, h * 16); c.yaw += (f.yaw - c.yaw) * Math.min(1, h * 12);
    c.vx = Math.sin(c.th) * c.v; c.vz = Math.cos(c.th) * c.v; c.surf = Math.abs(c.d) > T.half + 1.5 && !T.street ? 'off' : 'road'; this.gearbox(c, h);
  }
  // Alguém saiu (ou a sala caiu): um robô assume o carro de onde ele está.
  adopt(c) { if (!c.remote) return; c.remote = false; c.crash = c.ghost = 0; c.lost = false; c.gone = c.human; c.d = clamp(c.d, -this.track.half + 0.8, this.track.half - 0.8); c.vd = 0; }
  alone() { for (const c of this.cars) this.adopt(c); this.host = true; }

  contacts() {
    const S = this.S, cs = this.cars;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if ((a.remote && b.remote) || a.out || b.out) continue;
      if (a.ghost > 0 || b.ghost > 0 || a.crash > 0 || b.crash > 0) continue;
      const ds = b.prog - a.prog, dd = b.d - a.d;
      if (Math.abs(ds) > S.len || Math.abs(dd) > S.wid) continue;
      const ox = S.wid - Math.abs(dd), os = S.len - Math.abs(ds), sd = Math.sign(dd) || 1;
      const hit = Math.abs(a.v - b.v) + Math.abs(ox) * 2;
      if (ox / S.wid < os / S.len || os > S.len * 0.5) {
        this.shift(a, -sd * ox * 0.5); this.shift(b, sd * ox * 0.5);
        for (const c of [a, b]) if (c.ai && c.prog < (c === a ? b : a).prog + 1) c.yield = 0.7;
        const m = (a.v + b.v) / 2; if (!a.remote) a.v += (m - a.v) * 0.02; if (!b.remote) b.v += (m - b.v) * 0.02;
      } else {
        const back = ds > 0 ? a : b, front = ds > 0 ? b : a;
        if (back.v > front.v) {
          const dv = back.v - front.v;
          this.setV(back, front.v - Math.min(1.5, dv * 0.2)); this.setV(front, front.v + dv * 0.35);
        }
        if (back.remote) { /* quem bateu se afasta no aparelho dele */ } else if (back.ai) back.prog -= os * 0.5; else this.push(back, -os * 0.5);
      }
      if (a.player || b.player) { const m = this.me; if (hit > 1.2) lose(this); this.stats.touch += this.time - (this.lastTouch ?? -9) > 0.6 ? 1 : 0; this.lastTouch = this.time; this.emit('touch', { hit, x: (a.x + b.x) / 2, y: m.y, z: (a.z + b.z) / 2 }); }
    }
  }
  setV(c, v) { if (c.remote) return; const k = v / Math.max(c.v, 0.1); c.v = v; if (c.player) { c.vx *= k; c.vz *= k; } }
  shift(c, dd) {
    const T = this.track; if (c.remote) return;
    if (c.ai) { c.d = clamp(c.d + dd, -T.half + 0.8, T.half - 0.8); c.vd *= 0.5; return; }
    const i = c.hint; c.x += T.rx[i] * dd; c.z += T.rz[i] * dd; c.d += dd;
  }
  push(c, s) { const i = c.hint, t = this.track.th[i]; c.x += Math.sin(t) * s; c.z += Math.cos(t) * s; }

  laps_(c) {
    c.topV = Math.max(c.topV, c.v);
    const lap = Math.floor(c.prog / this.track.L) + 1;
    if (lap <= c.lap) return;
    if (c.remote) { c.lap = lap; c.lapStart = this.time; return; } // quem marca o tempo é o aparelho do dono
    const now = this.time - clamp((c.prog - (lap - 1) * this.track.L) / Math.max(c.v, 5), 0, 0.05); // instante exato na linha, entre dois quadros
    if (c.lap > 0) {
      const t = now - c.lapStart; c.last = t; c.laps.push(t);
      const record = t < c.best; if (record) c.best = t;
      if (c.player && !c.done) lapped(this); if (c.player && !c.done) this.emit('lap', { time: t, record: record && c.laps.length > 1, lap });
    }
    c.lap = lap; c.lapStart = now;
    if (lap > this.laps && !c.done && !this.elim) {
      c.done = true; c.finish = now;
      if (c.player) { bank(this); c.ai = true; c.skill = 0.9; c.turbo = false; c.avoidT = 0; this.rank(); this.state = 'done'; this.emit('finish', { pos: c.pos }); }
    } else if (c.player && lap === this.laps && this.laps > 1 && !this.elim) this.emit('final');
  }

  rank() {
    const s = [...this.cars].sort((a, b) => a.out || b.out ? (b.out || 1e12) - (a.out || 1e12) || b.prog - a.prog : (a.done || b.done ? a.finish - b.finish || b.prog - a.prog : b.prog - a.prog));
    s.forEach((c, i) => { if (c.player && !c.done && c.pos !== i + 1 && this.time > 3) { if (i + 1 < c.pos) this.stats.passes += c.pos - i - 1; this.emit(i + 1 < c.pos ? 'gain' : 'lose', { pos: i + 1 }); } c.pos = i + 1; });
    this.order = s;
  }

  // Resultado final: quem ainda corre recebe um tempo estimado pelo próprio ritmo.
  results() {
    if (this.elim) return this.order.map((c) => ({ name: c.name, code: c.code, team: c.team, player: c.player, human: c.human, best: c.best, time: c.out || this.time, out: c.out, id: c.id }));
    const total = this.laps * this.track.L;
    const est = (c) => (c.done ? c.finish : this.time + (total - c.prog) / Math.max(20, (c.prog + 60) / Math.max(this.time, 1)));
    const rows = this.cars.map((c) => ({ name: c.name, code: c.code, team: c.team, player: c.player, human: c.human, done: c.done, best: c.best, time: est(c), id: c.id }));
    rows.sort((a, b) => a.time - b.time);
    return rows;
  }
}

// Retas compridas da pista, em metros: onde a asa móvel pode abrir.
export function straights(T) {
  if (T.zones) return T.zones; const out = [], n = T.n; let a = -1;
  for (let i = 0; i <= n; i++) { const on = i < n && Math.abs(T.lineK[i]) < 0.0016; if (on && a < 0) a = i; if (!on && a >= 0) { if ((i - a) * T.step > 240) out.push([a * T.step + 40, i * T.step]); a = -1; } }
  return (T.zones = out);
}

// Piloto automático usado nos testes: dirige o jogador pelos mesmos comandos do toque.
export function robot(race, pace = 0.95) {
  const T = race.track, c = race.me, look = 7 + c.v * 0.34, o = T.at(c.prog + look, T.sample(T.line, c.prog + look), {});
  const err = angDiff(Math.atan2(o.x - c.x, o.z - c.z), c.th), k = (2 * Math.sin(err)) / look;
  const kMax = Math.min(1 / race.S.minRadius, latMax(race.S, c.v, race.grip) / Math.max(c.v * c.v, 1));
  let auto = 0;
  if (race.help.steer > 0) auto = T.sample(T.curv, c.prog + c.v * 0.16) * race.help.steer * (0.35 + 0.65 * race.help.steer) * 1.05;
  const goal = T.sample(T.prof, c.prog + c.v * 0.1) * pace;
  return { steer: clamp(-(k - auto) / kMax, -1, 1), thr: c.v < goal ? 1 : 0, brk: c.v > goal + 1 ? clamp((c.v - goal) / 4, 0, 1) : 0, turbo: Math.abs(T.sample(T.curv, c.prog + 60)) < 0.003 && c.energy > 0.3 };
}
