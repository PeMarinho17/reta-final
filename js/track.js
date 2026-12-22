// Geometria da pista: amostras uniformes, linha ideal, perfil de velocidade e muros.
// Convenção: rumo θ → frente = (sin θ, cos θ) em (x, z); d positivo = lado direito.

const wrap = (i, n) => ((i % n) + n) % n;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

function resample(pts, n) {
  const m = pts.length, acc = [0];
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % m];
    acc.push(acc[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = acc[m], out = [];
  for (let k = 0, j = 0; k < n; k++) {
    const s = (k / n) * L;
    while (acc[j + 1] < s) j++;
    const f = (s - acc[j]) / (acc[j + 1] - acc[j] || 1), a = pts[j], b = pts[(j + 1) % m];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
  }
  return { pts: out, L };
}

function smooth(arr, r, times = 1) {
  const n = arr.length;
  let a = Float64Array.from(arr);
  for (let t = 0; t < times; t++) {
    const b = new Float64Array(n);
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += a[wrap(k, n)];
    for (let i = 0; i < n; i++) { b[i] = sum / (2 * r + 1); sum += a[wrap(i + r + 1, n)] - a[wrap(i - r, n)]; }
    a = b;
  }
  return a;
}
const minFilter = (a, r) => a.map((_, i) => { let m = Infinity; for (let k = -r; k <= r; k++) m = Math.min(m, a[wrap(i + k, a.length)]); return m; });

export function buildTrack(def, spec) {
  const c = def.pts, m = c.length, dense = [];
  for (let i = 0; i < m; i++) for (let k = 0; k < 40; k++) {
    const q = [c[wrap(i - 1, m)], c[i], c[(i + 1) % m], c[(i + 2) % m]], t = k / 40;
    dense.push([0, 1, 2].map((a) => catmull(q[0][a] || 0, q[1][a] || 0, q[2][a] || 0, q[3][a] || 0, t)));
  }
  const raw = resample(dense, 2000);
  const scale = def.length / raw.L;
  for (const p of dense) { p[0] *= scale; p[1] *= scale; }
  const n = Math.round(def.length / 4);
  let P = resample(dense, n).pts;
  for (const a of [0, 1, 2]) { const s = smooth(P.map((p) => p[a]), a === 2 ? 8 : 2, 2); P.forEach((p, i) => { p[a] = s[i]; }); }
  const re = resample(P, n);
  P = re.pts;
  const L = re.L, step = L / n, half = def.width / 2;
  const F = () => new Float64Array(n);
  const px = F(), py = F(), pz = F(), th = F(), rx = F(), rz = F(), slope = F();
  P.forEach((p, i) => { px[i] = p[0]; pz[i] = p[1]; py[i] = p[2]; });
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 1, n), b = (i + 1) % n;
    th[i] = Math.atan2(px[b] - px[a], pz[b] - pz[a]);
    rx[i] = -Math.cos(th[i]); rz[i] = Math.sin(th[i]);
    slope[i] = (py[b] - py[a]) / (2 * step);
  }
  const kRaw = F();
  for (let i = 0; i < n; i++) kRaw[i] = angDiff(th[(i + 1) % n], th[wrap(i - 1, n)]) / (2 * step);
  const curv = smooth(kRaw, 2);

  // Linha ideal: relaxa a curvatura em passos cada vez mais finos.
  const line = F(), lim = half - 1.7;
  const X = (i) => px[i] + rx[i] * line[i], Z = (i) => pz[i] + rz[i] * line[i];
  for (const st of [24, 12, 6, 3, 1]) for (let it = 0; it < (st > 3 ? 120 : 60); it++) for (let i = 0; i < n; i++) {
    const a = wrap(i - st, n), b = (i + st) % n, a2 = wrap(i - 2 * st, n), b2 = (i + 2 * st) % n;
    const tx = (4 * (X(a) + X(b)) - X(a2) - X(b2)) / 6, tz = (4 * (Z(a) + Z(b)) - Z(a2) - Z(b2)) / 6;
    const want = (tx - px[i]) * rx[i] + (tz - pz[i]) * rz[i];
    line[i] = clamp(line[i] + (want - line[i]) * 0.8, -lim, lim);
  }
  line.set(smooth(line, 3, 2));
  const lineK = F(), ds = F();
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 2, n), b = (i + 2) % n;
    const h1 = Math.atan2(X(i) - X(a), Z(i) - Z(a)), h2 = Math.atan2(X(b) - X(i), Z(b) - Z(i));
    const len = Math.hypot(X(b) - X(a), Z(b) - Z(a)) / 2;
    lineK[i] = angDiff(h2, h1) / len;
    ds[i] = len / 2;
  }
  const lk = smooth(lineK, 2);
  const prof = speedProfile(lk, ds, spec, def.grip);

  // Muros: recuo maior por fora das curvas, nunca sobre outro trecho da pista.
  const street = def.style === 'street', wallR = F(), wallL = F();
  for (let i = 0; i < n; i++) {
    let near = Infinity;
    for (let j = 0; j < n; j += 2) {
      let gap = Math.abs(i - j); gap = Math.min(gap, n - gap) * step;
      if (gap < 150) continue;
      near = Math.min(near, Math.hypot(px[i] - px[j], pz[i] - pz[j]));
    }
    const k = curv[i], out = clamp((Math.abs(k) - 0.004) * 1400, 0, 1);
    const base = half + (street ? 2.6 : 8), wide = half + (street ? 6.5 : 21), roof = near / 2 - 3;
    const inner = Math.min(base, 0.72 / Math.max(Math.abs(k), 1e-5));
    wallR[i] = Math.min(roof, k > 0 ? base + (wide - base) * out : inner);
    wallL[i] = Math.min(roof, k < 0 ? base + (wide - base) * out : inner);
  }
  // o recuo externo se estende depois da curva, onde os carros de fato escapam
  for (const w of [wallR, wallL]) {
    const grow = w.map((v, i) => { let mx = 0; for (let k = 0; k < 12; k++) mx = Math.max(mx, w[wrap(i - k, n)]); return mx; });
    for (let i = 0; i < n; i++) {
      const inside = (w === wallR ? -curv[i] : curv[i]) > 0.004;
      if (!inside) w[i] = Math.min(grow[i], Math.max(w[i], half + 2.4));
    }
    w.set(smooth(minFilter(w, 4), 4));
    for (let i = 0; i < n; i++) w[i] = Math.max(w[i], half + 1.6);
  }
  const kerb = curv.map((k, i) => { let mx = 0; for (let j = -5; j <= 5; j++) mx = Math.max(mx, Math.abs(curv[wrap(i + j, n)])); return mx > 0.0065 ? 1 : 0; });

  const T = { def, n, L, step, half, px, py, pz, th, rx, rz, slope, curv, line, lineK: lk, prof, wallR, wallL, kerb, street };

  T.at = (s, d, out) => {
    const f = wrap(s / step, n), i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f);
    const x = px[i] + (px[j] - px[i]) * t, z = pz[i] + (pz[j] - pz[i]) * t, a = th[i] + angDiff(th[j], th[i]) * t;
    out.x = x - Math.cos(a) * d; out.z = z + Math.sin(a) * d; out.y = py[i] + (py[j] - py[i]) * t; out.th = a;
    out.slope = slope[i] + (slope[j] - slope[i]) * t; out.i = i; out.t = t;
    return out;
  };
  T.sample = (arr, s) => { const f = wrap(s / step, n), i = Math.floor(f) % n; return arr[i] + (arr[(i + 1) % n] - arr[i]) * (f - Math.floor(f)); };
  // Projeta um ponto do mundo na pista, procurando só perto do índice anterior.
  T.project = (x, z, hint, out, span = 14) => {
    let best = Infinity, bi = hint;
    for (let k = -span; k <= span; k++) {
      const i = wrap(hint + k, n), q = (x - px[i]) ** 2 + (z - pz[i]) ** 2;
      if (q < best) { best = q; bi = i; }
    }
    const f = (i) => (x - px[i]) * Math.sin(th[i]) + (z - pz[i]) * Math.cos(th[i]);
    let i = bi, a = f(i);
    if (a < 0) { i = wrap(i - 1, n); a = f(i); }
    const b = f((i + 1) % n), t = clamp(a / Math.max(a - b, 1e-6), 0, 1);
    const j = (i + 1) % n, ang = th[i] + angDiff(th[j], th[i]) * t;
    const cx = px[i] + (px[j] - px[i]) * t, cz = pz[i] + (pz[j] - pz[i]) * t;
    out.i = i; out.near = bi; out.s = (i + t) * step; out.th = ang;
    out.d = (x - cx) * -Math.cos(ang) + (z - cz) * Math.sin(ang);
    out.y = py[i] + (py[j] - py[i]) * t; out.slope = slope[i] + (slope[j] - slope[i]) * t;
    out.wr = wallR[i] + (wallR[j] - wallR[i]) * t; out.wl = wallL[i] + (wallL[j] - wallL[i]) * t;
    out.kerb = kerb[i];
    return out;
  };
  return T;
}

export const latMax = (S, v, g) => (S.lat + S.latV * v * v) * g;
export const brakeMax = (S, v, g) => (S.brake + S.brakeV * v * v) * g;
export const accelMax = (S, v) => Math.min(S.a0, S.power / Math.max(v, 1)) - (S.power / S.vmax ** 3) * v * v;

export function speedProfile(k, ds, S, g) {
  const n = k.length, v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q = Math.abs(k[i]) - S.latV * g;
    v[i] = q > 1e-6 ? Math.min(S.vmax, Math.sqrt((S.lat * g) / q) * 0.97) : S.vmax;
  }
  for (let r = 0; r < 2; r++) for (let i = n - 1; i >= 0; i--) {
    const w = v[(i + 1) % n];
    v[i] = Math.min(v[i], Math.sqrt(w * w + 2 * brakeMax(S, w, g) * 0.86 * ds[i]));
  }
  return v;
}
