// Fórmula, moto e pilotos: tudo desenhado por código. Os modelos olham para +z; y = 0 é o chão.
import * as THREE from '../vendor/three.module.min.js';
import { Kit } from './mesh.js';
import { TEAMS } from './data.js';

const CARBON = '#17181b', METAL = '#9aa0a8', RUBBER = '#121214';

export const paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.18, envMapIntensity: 1.1 });
export const cloth = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 });

/* ---------- Fórmula ---------- */
export const F_WHEELS = [[0.8, 0.355, 1.78, 1], [-0.8, 0.355, 1.78, 1], [0.79, 0.365, -1.62, 0], [-0.79, 0.365, -1.62, 0]];

export function formulaBody(team, helmet) {
  const { main, second, detail } = team, k = new Kit();
  // assoalho e difusor
  k.box(1.5, 0.035, 2.5, 0, 0.1, -0.25, CARBON); k.box(1.05, 0.035, 0.9, 0, 0.1, 1.2, CARBON);
  k.box(1.1, 0.03, 0.55, 0, 0.19, -2.0, CARBON, 0.4);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) k.box(0.02, 0.17, 0.5, x, 0.18, -2.0, CARBON);
  // bico e célula do piloto
  k.loft([
    { z: 2.72, w: 0.17, h: 0.07, y: 0.25 }, { z: 2.6, w: 0.24, h: 0.13, y: 0.265 }, { z: 2.1, w: 0.31, h: 0.2, y: 0.33 },
    { z: 1.5, w: 0.42, h: 0.31, y: 0.41, n: 3 }, { z: 0.95, w: 0.55, h: 0.41, y: 0.45, n: 3.2 }, { z: 0.55, w: 0.66, h: 0.46, y: 0.46, n: 3.2 },
    { z: 0.1, w: 0.74, h: 0.47, y: 0.44, n: 3 }, { z: -0.5, w: 0.74, h: 0.5, y: 0.43, n: 3 },
  ], (x, y, z) => (z > 2.25 ? second : z > 2.15 ? detail : y > 0.56 && Math.abs(x) < 0.13 && z > 0.7 ? second : main), 28);
  // boca do cockpit
  k.ball(0.3, 0, 0.66, 0.2, '#0c0c0e', [0.86, 0.22, 1.5], 18);
  // tomada de ar e capô do motor
  k.loft([
    { z: -0.28, w: 0.34, h: 0.42, y: 0.79 }, { z: -0.5, w: 0.44, h: 0.66, y: 0.7 }, { z: -0.95, w: 0.46, h: 0.68, y: 0.6 },
    { z: -1.5, w: 0.34, h: 0.5, y: 0.5 }, { z: -2.05, w: 0.2, h: 0.28, y: 0.42 }, { z: -2.35, w: 0.12, h: 0.16, y: 0.4 },
  ], (x, y, z) => (y > 0.86 ? detail : z < -1.55 ? second : main), 22);
  k.ball(0.13, 0, 0.88, -0.27, '#08080a', [1, 0.72, 0.22], 14);
  k.add(finGeo([[-0.7, 0.95], [-2.2, 0.78], [-2.3, 0.46], [-1.2, 0.6]], 0.018), second);
  // laterais
  for (const s of [1, -1]) {
    k.loft([
      { z: 0.42, w: 0.36, h: 0.3, y: 0.5, x: s * 0.55, n: 3.4 }, { z: 0.3, w: 0.46, h: 0.38, y: 0.46, x: s * 0.56, n: 3.4 }, { z: -0.3, w: 0.5, h: 0.4, y: 0.4, x: s * 0.52, n: 3 },
      { z: -0.95, w: 0.4, h: 0.32, y: 0.32, x: s * 0.42, n: 2.8 }, { z: -1.55, w: 0.2, h: 0.18, y: 0.26, x: s * 0.27 }, { z: -1.8, w: 0.08, h: 0.08, y: 0.24, x: s * 0.2 },
    ], (x, y, z) => (y < 0.3 ? CARBON : z < -0.2 && z > -0.42 ? detail : z <= -0.42 ? second : main), 20);
    k.box(0.33, 0.2, 0.03, s * 0.55, 0.53, 0.42, '#08080a');
    k.box(0.02, 0.2, 0.7, s * 0.77, 0.2, 0.35, CARBON, 0, s * 0.1);
    // espelhos
    k.rod([s * 0.32, 0.66, 0.62], [s * 0.58, 0.74, 0.58], 0.012, 0.012, CARBON, 6); k.box(0.17, 0.085, 0.05, s * 0.62, 0.76, 0.57, main); k.box(0.14, 0.06, 0.01, s * 0.62, 0.76, 0.542, '#8fa6b5');
    // suspensão
    for (const [y0, y1, z1] of [[0.52, 0.47, 2.0], [0.5, 0.45, 1.6], [0.3, 0.24, 2.0], [0.3, 0.24, 1.6]]) k.rod([s * 0.17, y0, (z1 + 1.78) / 2 - 0.05], [s * 0.7, y1, (z1 - 1.78) * 0.3 + 1.78], 0.014, 0.014, CARBON, 6);
    for (const [y0, z0] of [[0.46, -1.35], [0.46, -1.85], [0.24, -1.3], [0.24, -1.9]]) k.rod([s * 0.12, y0, z0], [s * 0.66, y0 - 0.02, -1.62], 0.015, 0.015, CARBON, 6);
    // freios
    k.rod([s * 0.6, 0.355, 1.78], [s * 0.7, 0.355, 1.78], 0.16, 0.17, CARBON, 14); k.rod([s * 0.56, 0.365, -1.62], [s * 0.66, 0.365, -1.62], 0.17, 0.17, CARBON, 14);
    // asa dianteira
    k.box(0.87, 0.022, 0.24, s * 0.5, 0.11, 2.62, second, 0.06, s * -0.05, s * 0.02); k.box(0.76, 0.02, 0.17, s * 0.56, 0.155, 2.45, main, 0.28, s * -0.07, s * 0.035);
    k.box(0.7, 0.018, 0.14, s * 0.59, 0.205, 2.32, main, 0.46, s * -0.09, s * 0.05); k.box(0.022, 0.21, 0.5, s * 0.945, 0.17, 2.46, detail);
    k.rod([s * 0.08, 0.13, 2.6], [s * 0.08, 0.26, 2.52], 0.018, 0.018, CARBON, 6);
    // asa traseira
    k.box(0.02, 0.5, 0.52, s * 0.54, 0.78, -2.35, main); k.box(0.021, 0.16, 0.36, s * 0.54, 0.95, -2.38, second);
    k.box(0.02, 0.32, 0.26, s * 0.5, 0.42, -2.25, CARBON);
    // colunas do halo
    k.tube([[0, 0.93, 0.62], [s * 0.2, 0.935, 0.5], [s * 0.31, 0.92, 0.2], [s * 0.32, 0.87, -0.12], [s * 0.29, 0.72, -0.34]], 0.027, CARBON, 18);
  }
  k.tube([[0, 0.93, 0.62], [0, 0.82, 0.76], [0, 0.63, 0.88]], 0.022, CARBON, 8);
  k.box(1.07, 0.024, 0.28, 0, 0.93, -2.3, detail, 0.12); k.box(1.07, 0.02, 0.17, 0, 1.005, -2.48, main, 0.5); k.box(0.98, 0.02, 0.16, 0, 0.47, -2.24, CARBON, 0.16);
  k.rod([0, 0.45, -2.12], [0, 0.92, -2.24], 0.02, 0.016, CARBON, 6);
  k.rod([0, 0.4, -2.3], [0, 0.42, -2.52], 0.055, 0.06, METAL, 12);
  // piloto
  k.ball(0.145, 0, 0.8, 0.14, helmet || second, [0.95, 1, 1.12], 20);
  k.ball(0.149, 0, 0.8, 0.15, '#101218', [0.95, 0.36, 1.12], 22);
  k.loft([{ z: 0.3, w: 0.42, h: 0.12, y: 0.62 }, { z: -0.05, w: 0.52, h: 0.2, y: 0.62 }, { z: -0.25, w: 0.4, h: 0.16, y: 0.62 }], detail, 12);
  return k.build();
}

function finGeo(pts, w) {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0);
  return g;
}

export function lampGeo(moto) { const k = new Kit(); if (moto) k.box(0.11, 0.035, 0.03, 0, 0.925, -0.885, '#ff2a1c'); else k.box(0.09, 0.14, 0.03, 0, 0.34, -2.44, '#ff2a1c'); return k.build(); }

// roda deitada no eixo x
export function wheelGeo(r, w, rim, band, spokes, slim) {
  const k = new Kit(), pr = [], h = w / 2, inner = r * (slim ? 0.72 : 0.64);
  for (const [a, b] of [[inner, -h * 0.94], [r * 0.8, -h * 0.985], [r * 0.86, -h * 0.99], [r * 0.9, -h], [r * 0.975, -h * 0.82], [r, -h * 0.45], [r, h * 0.45], [r * 0.975, h * 0.82], [r * 0.9, h], [r * 0.86, h * 0.99], [r * 0.8, h * 0.985], [inner, h * 0.94]]) pr.push(new THREE.Vector2(a, b));
  const tyre = new THREE.LatheGeometry(pr, 32); tyre.rotateZ(Math.PI / 2); tyre.computeVertexNormals();
  k.add(tyre, (x, y, z) => { const q = Math.hypot(y, z) / r; return !slim && Math.abs(x) > h * 0.97 && q > 0.8 && q < 0.86 ? band : RUBBER; });
  const m = k.mat(0, 0, 0, 0, 0, Math.PI / 2);
  k.add(new THREE.CylinderGeometry(inner * 1.01, inner * 1.01, w * 0.9, 28, 1, true), CARBON, m);
  if (slim) {
    k.add(new THREE.TorusGeometry(inner * 0.97, 0.018, 8, 28), rim, k.mat(0, 0, 0, 0, Math.PI / 2, 0, [1, 1, w * 14]));
    k.add(new THREE.CylinderGeometry(0.05, 0.05, w * 1.1, 12), METAL, m);
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 6.283; k.rod([0, 0, 0], [0, Math.cos(a) * inner, Math.sin(a) * inner], 0.022, 0.014, rim, 6); }
    for (const s of [-1, 1]) k.add(new THREE.RingGeometry(r * 0.36, r * 0.54, 26), METAL, k.mat(s * w * 0.52, 0, 0, 0, s * Math.PI / 2, 0));
  } else {
    for (const s of [-1, 1]) {
      k.add(new THREE.CircleGeometry(inner, 28), '#26282d', k.mat(s * h * 0.6, 0, 0, 0, s * Math.PI / 2, 0));
      for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 6.283; k.rod([s * h * 0.72, 0, 0], [s * h * 0.86, Math.cos(a) * inner, Math.sin(a) * inner], 0.018, 0.012, rim, 5); }
      k.add(new THREE.CylinderGeometry(0.04, 0.05, 0.04, 10), band, k.mat(s * h * 0.8, 0, 0, 0, 0, Math.PI / 2));
    }
  }
  return k.build();
}

/* ---------- Moto ---------- */
export const M_WHEELS = [[0, 0.3, 0.7, 1], [0, 0.315, -0.7, 0]];

export function motoBody(team) {
  const { main, second, detail } = team, k = new Kit();
  // carenagem: bico, laterais e quilha
  k.loft([
    { z: 0.93, w: 0.1, h: 0.1, y: 0.8 }, { z: 0.86, w: 0.25, h: 0.23, y: 0.82 }, { z: 0.7, w: 0.38, h: 0.34, y: 0.86, n: 2.4 },
    { z: 0.48, w: 0.42, h: 0.4, y: 0.84, n: 2.4 }, { z: 0.3, w: 0.36, h: 0.34, y: 0.8 },
  ], (x, y, z) => (y > 0.93 && z > 0.5 ? '#20262d' : z > 0.79 ? second : Math.abs(x) < 0.05 && y > 0.8 ? second : main), 24);
  k.loft([
    { z: 0.56, w: 0.3, h: 0.34, y: 0.62, n: 3 }, { z: 0.36, w: 0.43, h: 0.6, y: 0.55, n: 3 }, { z: 0.05, w: 0.44, h: 0.64, y: 0.5, n: 3 },
    { z: -0.25, w: 0.4, h: 0.48, y: 0.43, n: 3 }, { z: -0.52, w: 0.22, h: 0.2, y: 0.27, n: 2.6 }, { z: -0.62, w: 0.1, h: 0.08, y: 0.24 },
  ], (x, y, z) => (y < 0.33 ? detail : y < 0.4 + z * 0.25 ? second : y > 0.72 ? CARBON : main), 24);
  // tomada de ar e asinhas
  k.ball(0.075, 0, 0.79, 0.895, '#08080a', [1, 0.55, 0.5], 12);
  for (const s of [1, -1]) {
    k.box(0.16, 0.014, 0.13, s * 0.215, 0.76, 0.66, CARBON, -0.1, 0, s * -0.25); k.box(0.012, 0.07, 0.13, s * 0.29, 0.75, 0.66, second);
    // garfo, guidão, balança
    k.rod([s * 0.105, 0.3, 0.7], [s * 0.1, 0.56, 0.6], 0.027, 0.027, '#1c1d20', 10); k.rod([s * 0.1, 0.54, 0.61], [s * 0.095, 0.9, 0.46], 0.032, 0.032, '#c08a2e', 10);
    k.rod([s * 0.09, 0.9, 0.46], [s * 0.35, 0.87, 0.36], 0.018, 0.02, CARBON, 8); k.rod([s * 0.22, 0.88, 0.41], [s * 0.35, 0.87, 0.36], 0.024, 0.024, '#222', 8);
    k.rod([s * 0.09, 0.4, -0.18], [s * 0.115, 0.315, -0.7], 0.045, 0.03, METAL, 8);
    k.box(0.02, 0.1, 0.12, s * 0.1, 0.31, 0.68, '#a63a22');
    k.rod([s * 0.13, 0.36, -0.36], [s * 0.24, 0.36, -0.36], 0.013, 0.013, METAL, 6);
  }
  // tanque, banco e rabeta
  k.loft([
    { z: 0.34, w: 0.24, h: 0.16, y: 0.87 }, { z: 0.2, w: 0.34, h: 0.3, y: 0.88 }, { z: 0.02, w: 0.34, h: 0.32, y: 0.85 }, { z: -0.18, w: 0.2, h: 0.22, y: 0.78 },
  ], (x, y) => (Math.abs(x) < 0.045 && y > 0.9 ? second : main), 20);
  k.loft([
    { z: -0.14, w: 0.2, h: 0.12, y: 0.75 }, { z: -0.36, w: 0.27, h: 0.1, y: 0.77 }, { z: -0.52, w: 0.27, h: 0.17, y: 0.83 }, { z: -0.7, w: 0.2, h: 0.15, y: 0.9 }, { z: -0.88, w: 0.1, h: 0.06, y: 0.93 },
  ], (x, y, z) => (z > -0.5 ? '#1c1c1f' : z < -0.74 ? second : main), 18);
  // para-lamas, escape, motor
  k.loft([{ z: 0.92, w: 0.05, h: 0.02, y: 0.55 }, { z: 0.8, w: 0.13, h: 0.05, y: 0.62 }, { z: 0.62, w: 0.14, h: 0.05, y: 0.63 }, { z: 0.46, w: 0.08, h: 0.03, y: 0.55 }], main, 12);
  k.box(0.26, 0.3, 0.34, 0, 0.5, -0.2, '#2b2d31'); k.rod([-0.12, 0.3, -0.1], [-0.17, 0.46, -0.6], 0.035, 0.05, METAL, 10); k.rod([-0.17, 0.46, -0.58], [-0.19, 0.53, -0.84], 0.056, 0.05, '#3a3c42', 12);
  k.rod([0, 0.42, -0.45], [0, 0.7, -0.36], 0.03, 0.03, '#c08a2e', 8);
  return k.build();
}

// Macacão em três partes para o joelho abrir na curva.
export function riderGeo(team, helmet) {
  const { main, second, detail } = team, body = new Kit();
  body.loft([
    { z: -0.42, w: 0.24, h: 0.2, y: 0.9 }, { z: -0.32, w: 0.34, h: 0.27, y: 0.94 }, { z: -0.12, w: 0.36, h: 0.29, y: 1.02 }, { z: 0.08, w: 0.42, h: 0.27, y: 1.1 }, { z: 0.2, w: 0.38, h: 0.2, y: 1.11 }, { z: 0.27, w: 0.16, h: 0.13, y: 1.1 },
  ], (x, y, z) => (Math.abs(x) < 0.07 && y > 1 ? second : z < -0.25 ? detail : main), 20);
  body.loft([{ z: 0.12, w: 0.16, h: 0.08, y: 1.25 }, { z: -0.02, w: 0.2, h: 0.12, y: 1.21 }, { z: -0.2, w: 0.06, h: 0.03, y: 1.13 }], second, 12);
  body.ball(0.142, 0, 1.2, 0.38, helmet || second, [0.92, 1, 1.14], 20);
  body.ball(0.146, 0, 1.195, 0.392, '#0f1116', [0.93, 0.4, 1.13], 22);
  for (const s of [1, -1]) {
    body.limb([s * 0.19, 1.1, 0.12], [s * 0.34, 0.95, 0.12], 0.066, 0.05, s > 0 ? main : main); body.limb([s * 0.34, 0.95, 0.12], [s * 0.31, 0.89, 0.37], 0.05, 0.04, second); body.ball(0.05, s * 0.31, 0.885, 0.385, detail, [1, 0.8, 1.2], 10);
  }
  const leg = (s) => { // origem no quadril
    const k = new Kit(), o = [s * 0.11, 0.86, -0.3], r = (x, y, z) => [x - o[0], y - o[1], z - o[2]];
    k.limb(r(s * 0.12, 0.86, -0.28), r(s * 0.26, 0.7, 0.07), 0.095, 0.068, main); k.limb(r(s * 0.26, 0.7, 0.07), r(s * 0.21, 0.42, -0.32), 0.065, 0.048, detail);
    k.box(0.075, 0.09, 0.09, ...r(s * 0.31, 0.7, 0.09), second); k.limb(r(s * 0.21, 0.4, -0.34), r(s * 0.21, 0.36, -0.17), 0.047, 0.036, '#1a1a1d');
    return k.build();
  };
  return { body: body.build(), right: leg(-1), left: leg(1) };
}

/* ---------- Veículo completo ---------- */
function numberTexture(n, ink, bg) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = bg; x.beginPath(); x.roundRect(6, 14, 116, 100, 22); x.fill();
  x.fillStyle = ink; x.font = 'italic 800 92px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 60, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const cache = new Map();
const once = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };

export const HELMETS = ['#f5f5f3', '#ffcf1f', '#e5342b', '#1fa05a', '#2a6fe0', '#e84aa3', '#1b1c20', '#21e6c1', '#b8622b', '#e0ac1f']; // os três últimos são prêmios

export function makeVehicle(cat, teamIdx, num, helmetIdx) {
  const team = TEAMS[teamIdx], moto = cat === 'moto', helmet = HELMETS[helmetIdx], root = new THREE.Group(), lean = new THREE.Group();
  const paintM = once('paint', paint), clothM = once('cloth', cloth);
  root.add(lean);
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
  const body = mesh(once(`${cat}b${teamIdx}h${helmetIdx}`, () => (moto ? motoBody(team) : formulaBody(team, helmet))), paintM);
  lean.add(body);
  const lamp = new THREE.Mesh(once(`lamp${moto}`, () => lampGeo(moto)), once('lampM', () => new THREE.MeshBasicMaterial({ vertexColors: true }))); lean.add(lamp);
  const v = { root, lean, body, lamp, wheels: [], moto, spin: 0 };
  // número
  const tm = new THREE.MeshStandardMaterial({ map: numberTexture(num, team.detail, team.second), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  const plate = (w, x, y, z, rx, ry) => { const o = new THREE.Mesh(once(`pl${w}`, () => new THREE.PlaneGeometry(w, w)), tm); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); lean.add(o); };
  if (moto) { plate(0.24, 0.226, 0.6, 0.12, 0, Math.PI / 2); plate(0.24, -0.226, 0.6, 0.12, 0, -Math.PI / 2); }
  else { plate(0.26, 0, 0.5, 2.02, -1.39, 0); plate(0.3, 0.017, 0.76, -1.45, 0, Math.PI / 2); plate(0.3, -0.017, 0.76, -1.45, 0, -Math.PI / 2); }
  for (const [x, y, z, front] of moto ? M_WHEELS : F_WHEELS) {
    const geo = once(`${cat}w${front}${teamIdx}`, () => (moto ? wheelGeo(y, front ? 0.12 : 0.19, team.second, team.main, front ? 6 : 5, true) : wheelGeo(y, front ? 0.31 : 0.4, METAL, '#e9c21c', 9, false)));
    const pivot = new THREE.Group(), w = mesh(geo, clothM); pivot.position.set(x, y, z); pivot.add(w); lean.add(pivot);
    v.wheels.push({ pivot, w, front, r: y });
  }
  if (moto) {
    const g = once(`rider${teamIdx}h${helmetIdx}`, () => riderGeo(team, helmet)), r = new THREE.Group();
    r.add(mesh(g.body, clothM)); v.legs = [];
    for (const [geo, s] of [[g.right, -1], [g.left, 1]]) { const l = mesh(geo, clothM); l.position.set(s * 0.11, 0.86, -0.3); r.add(l); v.legs.push({ l, s }); }
    lean.add(r); v.rider = r;
  }
  // sombra de contato
  const blob = new THREE.Mesh(once(`blob${moto}`, () => { const g = new THREE.PlaneGeometry(moto ? 1 : 2.7, moto ? 2.7 : 6.4); g.rotateX(-Math.PI / 2); return g; }), once('blobM', () => new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -3 })));
  blob.position.y = 0.025; root.add(blob); v.blob = blob;
  return v;
}

export function blobTexture() {
  return once('blobT', () => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  });
}

// Pose a partir do estado físico: giro das rodas, esterço, inclinação e corpo do piloto.
export function poseVehicle(v, c, dt) {
  v.spin = (v.spin + (c.v / 0.34) * dt) % 6.2832;
  const steer = THREE.MathUtils.clamp(-(c.steer || 0) * (0.34 - Math.min(c.v, 80) * 0.0032), -0.4, 0.4);
  for (const w of v.wheels) { w.w.rotation.x = v.spin; if (w.front) w.pivot.rotation.y = v.moto ? steer * 0.3 : steer; }
  const acc = dt > 0 ? THREE.MathUtils.clamp((c.v - (v.pv ?? c.v)) / Math.max(dt, 0.004), -40, 25) : 0; v.pv = c.v;
  v.acc = (v.acc || 0) + (acc - (v.acc || 0)) * Math.min(1, dt * 7);
  if (v.moto) {
    const want = THREE.MathUtils.clamp(Math.atan((c.v * c.yaw) / 9.81) * 1.0, -0.98, 0.98);
    v.roll = (v.roll || 0) + (want - (v.roll || 0)) * Math.min(1, dt * 9);
    const a = v.roll, k = Math.abs(a) / 0.98;
    v.lean.rotation.z = -a; v.lean.position.y = k * 0.035; // yaw>0 = esquerda = +x: inclina para +x
    const wh = c.wheelie || 0, st = (c.lock || 0) * (c.brk > 0.5 ? 1 : 0) * (k < 0.4 ? 1 : 0); v.lean.rotation.x = THREE.MathUtils.clamp(-v.acc * 0.0045, -0.09, 0.13) - wh * 0.34 + st * 0.09; v.lean.position.y += wh * 0.22 + st * 0.05;
    v.rider.position.x = Math.sin(a) * 0.13; v.rider.position.y = k * 0.02; v.rider.rotation.z = -a * 0.12;
    v.rider.rotation.x += ((c.brk > 0.2 ? -0.16 : 0.02) - v.rider.rotation.x) * Math.min(1, dt * 6);
    for (const { l, s } of v.legs) { const open = Math.max(0, (a * s) / 0.98); l.rotation.y = s * open * 0.5; l.rotation.z = s * open * 0.08; }
  } else {
    v.lean.rotation.x = v.acc * -0.0006; v.lean.rotation.z = (c.v * c.yaw) * 0.0006;
    v.lean.position.y = -Math.min(0.02, c.v * 0.0002);
  }
}
