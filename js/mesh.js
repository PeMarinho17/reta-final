// Montador de malhas: junta primitivas e superfícies com cor por vértice numa geometria só.
import * as THREE from '../vendor/three.module.min.js';

const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }

  // color: string ou função (x, y, z) → string
  add(geo, color, m, quads = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    const fn = typeof color === 'function', quad = quads ? 6 : 3;
    for (let i = 0; i < p.count; i += 3) {
      if (fn && quads && i % quad === 0 && i + 6 <= p.count && i < quads) { let x = 0, y = 0, z = 0; for (let k = i; k < i + 6; k++) { x += p.getX(k); y += p.getY(k); z += p.getZ(k); } C.set(color(x / 6, y / 6, z / 6)); }
      else if (fn && quads && i < quads) { /* segundo triângulo do quadrado: mesma cor */ }
      else if (fn) C.set(color((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3));
      else C.set(color);
      for (let k = i; k < i + 3; k++) {
        this.p.push(p.getX(k), p.getY(k), p.getZ(k)); this.n.push(n.getX(k), n.getY(k), n.getZ(k));
        this.c.push(C.r, C.g, C.b); this.u.push(u ? u.getX(k) : 0, u ? u.getY(k) : 0);
      }
    }
    return this;
  }
  mat(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
    return M.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : V(...s)).clone();
  }
  box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, this.mat(x, y, z, rx, ry, rz)); }
  ball(r, x, y, z, color, s = [1, 1, 1], seg = 16) { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, this.mat(x, y, z, 0, 0, 0, s)); }
  // haste entre dois pontos, com raios r1 → r2
  rod(a, b, r1, r2, color, seg = 8) {
    const A = V(...a), B = V(...b), dir = B.clone().sub(A), len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, V(1, 1, 1));
    return this.add(new THREE.CylinderGeometry(r2, r1, len, seg, 1), color, m);
  }
  limb(a, b, r1, r2, color) { this.rod(a, b, r1, r2, color, 10); this.ball(r1 * 1.02, ...a, color, [1, 1, 1], 10); return this.ball(r2 * 1.02, ...b, color, [1, 1, 1], 10); }
  tube(pts, r, color, seg = 24) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), seg, r, 8), color); }
  // superfície por seções: { z, w, h, y, x?, n? } — n é o expoente da superelipse (2 = elipse, 4 = quase caixa)
  loft(raw, color, seg = 20, sub = 5) {
    const secs = [], at = (i) => raw[Math.max(0, Math.min(raw.length - 1, i))], full = (q) => ({ x: 0, n: 2.6, ...q });
    for (let i = 0; i < raw.length - 1; i++) for (let k = 0; k < sub; k++) { // curva suave entre as seções dadas
      const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((j) => full(at(j))), t = k / sub, o = {};
      for (const f of ['w', 'h', 'y', 'x', 'n']) {
        const v = 0.5 * (2 * b[f] + (c[f] - a[f]) * t + (2 * a[f] - 5 * b[f] + 4 * c[f] - d[f]) * t * t + (3 * b[f] - a[f] - 3 * c[f] + d[f]) * t * t * t);
        o[f] = f === 'w' || f === 'h' ? Math.max(v, Math.min(b[f], c[f]) * 0.9) : v;
      }
      o.z = b.z + (c.z - b.z) * t; secs.push(o);
    }
    secs.push(full(raw[raw.length - 1]));
    const pos = [], idx = [], R = secs.length, W = seg + 1;
    for (const s of secs) for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / (s.n || 2.6);
      pos.push((s.x || 0) + (s.w / 2) * Math.sign(c) * Math.abs(c) ** e, s.y + (s.h / 2) * Math.sign(q) * Math.abs(q) ** e, s.z);
    }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    for (const [r, flip] of [[0, 1], [R - 1, 0]]) {
      const k = pos.length / 3, s = secs[r];
      pos.push(s.x || 0, s.y, s.z);
      for (let j = 0; j < seg; j++) { const a = r * W + j; idx.push(...(flip ? [k, a + 1, a] : [k, a, a + 1])); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // orienta para fora quando as seções vão da frente para trás
    if (secs[0].z > secs[R - 1].z) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
    g.setIndex(idx); g.computeVertexNormals();
    const nor = g.attributes.normal; // costura: iguala as normais do primeiro e do último ponto do anel
    for (let i = 0; i < R; i++) {
      const a = i * W, b = a + seg, x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b), l = Math.hypot(x, y, z) || 1;
      nor.setXYZ(a, x / l, y / l, z / l); nor.setXYZ(b, x / l, y / l, z / l);
    }
    return this.add(g, color, null, (R - 1) * seg * 6);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}
