// Efeitos: fumaça, poeira, água, faíscas, confete, marcas de pneu, chuva, neve e a linha-guia.
import * as THREE from '../vendor/three.module.min.js';

const MAX = 420, SK = 520;

export class Effects {
  constructor(scene, theme, track, quality) {
    this.scene = scene; this.theme = theme; this.T = track; this.k = 0; this.t = 0;
    // partículas
    const g = new THREE.BufferGeometry(), f = (n) => new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
    this.pos = f(3); this.colr = f(4); this.size = f(1); g.setAttribute('position', this.pos); g.setAttribute('rgba', this.colr); g.setAttribute('size', this.size);
    this.P = Array.from({ length: MAX }, () => ({ life: 0, max: 1 }));
    this.pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec4 rgba;attribute float size;uniform float h;varying vec4 c;void main(){c=rgba;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(size*h/-p.z,rgba.a>1.?h*.012:h*.6);}',
      fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=c.a>1.?step(d,.9):smoothstep(1.,.1,d)*c.a;if(a<.01)discard;gl_FragColor=vec4(c.rgb,min(a,1.));}' });
    this.points = new THREE.Points(g, this.pm); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    // marcas de pneu
    const s = new THREE.BufferGeometry(); this.sp = new THREE.BufferAttribute(new Float32Array(SK * 12), 3).setUsage(THREE.DynamicDrawUsage); this.sa = new THREE.BufferAttribute(new Float32Array(SK * 4), 1).setUsage(THREE.DynamicDrawUsage);
    const idx = []; for (let i = 0; i < SK; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } s.setAttribute('position', this.sp); s.setAttribute('al', this.sa); s.setIndex(idx);
    this.skid = new THREE.Mesh(s, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.03,.03,.035,a);}' }));
    this.skid.frustumCulled = false; this.skid.renderOrder = 2; scene.add(this.skid); this.sk = 0; this.prev = new Map();
    // linha-guia
    const sh = new THREE.Shape([[-0.6, 0], [0, 1.5], [0.6, 0], [0.6, 1.1], [0, 2.6], [-0.6, 1.1]].map((p) => new THREE.Vector2(...p))), cg = new THREE.ShapeGeometry(sh); cg.rotateX(-Math.PI / 2); cg.rotateY(Math.PI);
    this.guide = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, toneMapped: false }), 44); this.guide.frustumCulled = false; this.guide.renderOrder = 2; scene.add(this.guide);
    this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.green = new THREE.Color('#27d07a'); this.amber = new THREE.Color('#ffc21f'); this.red = new THREE.Color('#ff3324');
    // chuva ou neve
    if (theme.rain || theme.flakes) {
      const N = Math.round((theme.rain ? 1500 : 700) * quality), rain = !!theme.rain, b = [], e = [];
      for (let i = 0; i < N; i++) { const q = [Math.random() * 40, Math.random() * 22, Math.random() * 40]; b.push(...q); e.push(0); if (rain) { b.push(...q); e.push(1); } }
      const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); w.setAttribute('e', new THREE.Float32BufferAttribute(e, 1));
      this.wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() } },
        vertexShader: `attribute float e;uniform float t;uniform vec3 cam,vel;varying float a;void main(){vec3 B=vec3(40.,22.,40.);vec3 p=position+vec3(${rain ? '2.*t,-34.*t,0.' : 'sin(t+position.x)*.6,-1.6*t,cos(t*.7+position.z)*.6'});p=mod(p-cam,B)-B*.5;float r=length(p);p+=cam;${rain ? 'p+=e*(vec3(2.,-34.,0.)-vel)*.013;' : ''}a=smoothstep(20.,6.,r)*smoothstep(.8,3.,r);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=clamp(46./gl_Position.w,1.5,9.);}`,
        fragmentShader: rain ? 'varying float a;void main(){gl_FragColor=vec4(.86,.91,.95,a*.75);}' : 'varying float a;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(1.,1.,1.,a*.75);}' });
      this.weather = rain ? new THREE.LineSegments(w, this.wm) : new THREE.Points(w, this.wm); this.weather.frustumCulled = false; this.weather.renderOrder = 6; scene.add(this.weather);
    }
  }

  spawn(x, y, z, o) {
    const p = this.P[this.k = (this.k + 1) % MAX], r = o.spread || 0, q = () => (Math.random() - 0.5) * 2 * r;
    Object.assign(p, { x, y, z, vx: (o.vx || 0) + q(), vy: (o.vy || 0) + Math.random() * r, vz: (o.vz || 0) + q(), life: o.life, max: o.life, s0: o.s0, s1: o.s1, a: o.a, g: o.g || 0, drag: o.drag || 0, solid: o.solid, r: o.c[0], gC: o.c[1], b: o.c[2] });
  }
  sparks(x, y, z, n, v = 0) { for (let i = 0; i < n; i++) this.spawn(x, y + 0.3, z, { spread: 5 + v * 0.08, vy: 2, life: 0.35 + Math.random() * 0.4, s0: 0.13, s1: 0.03, a: 1, g: 14, c: [1, 0.7 + Math.random() * 0.25, 0.3], solid: true }); }
  confetti(x, y, z) { const C = [[0.9, 0.15, 0.12], [1, 0.8, 0.1], [0.1, 0.4, 0.95], [0.98, 0.98, 0.98], [0.1, 0.7, 0.45]]; for (let i = 0; i < 26; i++) this.spawn(x + (Math.random() - 0.5) * 12, y + 5 + Math.random() * 4, z + (Math.random() - 0.5) * 12, { spread: 2.5, life: 3 + Math.random() * 1.5, s0: 0.17, s1: 0.17, a: 1, g: 2.2, drag: 1.4, c: C[i % 5], solid: true }); }

  // Emissão contínua de um veículo.
  vehicle(c, v, dt, moto, near) {
    if (c.v < 6 || !near) return;
    const fx = Math.sin(c.th), fz = Math.cos(c.th), rx = -fz, rz = fx, back = moto ? 0.75 : 1.65, side = moto ? 0 : 0.8, bx = c.x - fx * back, bz = c.z - fz * back, hit = (k) => Math.random() < k * dt * 60;
    if (this.theme.wet && c.v > 18 && c.surf !== 'off') { if (hit(moto ? 0.3 : 0.5)) this.spawn(bx + rx * (Math.random() - 0.5) * side * 2, c.y + 0.35, bz + rz * (Math.random() - 0.5) * side * 2, { vx: c.vx * 0.45, vz: c.vz * 0.45, vy: 1.6, spread: 0.9, life: 0.75, s0: 0.7, s1: 3.4, a: 0.19, drag: 1.2, c: [0.8, 0.85, 0.88] }); }
    if (c.surf === 'off' && hit(0.75)) { const q = this.theme.snow < 999 ? [0.93, 0.96, 1] : this.theme.mesa ? [0.83, 0.55, 0.34] : [0.55, 0.47, 0.33]; for (const s of moto ? [0] : [-1, 1]) this.spawn(bx + rx * s * side, c.y + 0.2, bz + rz * s * side, { vx: c.vx * 0.25, vz: c.vz * 0.25, vy: 1.8, spread: 1.3, life: 0.95, s0: 0.5, s1: 3.1, a: 0.5, drag: 1.5, c: q }); }
    const slide = Math.abs(c.slip) > 3.1 || (c.player && (c.lock > 0.25 || c.spin > 0.3)), launch = c.player && c.v < 14 && c.thr > 0.7;
    if ((slide || launch) && c.surf !== 'off' && !this.theme.wet) { if (hit(0.45)) this.spawn(bx + rx * (Math.random() < 0.5 ? side : -side), c.y + 0.15, bz + rz * (Math.random() < 0.5 ? side : -side), { vx: c.vx * 0.2, vz: c.vz * 0.2, vy: 0.7, spread: 0.5, life: 0.9, s0: 0.35, s1: 2.3, a: 0.17, drag: 1.4, c: [0.88, 0.88, 0.9] }); }
    if (c.player) { for (const s of moto ? [0] : [-1, 1]) this.mark(s, bx + rx * s * side, c.y + 0.02, bz + rz * s * side, rx, rz, moto ? 0.09 : 0.17, slide && c.surf !== 'off' ? 0.4 : 0); }
    if (!moto && c.v > 74 && c.surf === 'road' && !this.theme.wet && hit(c.player ? 0.1 : 0.05)) for (let i = 0; i < 3; i++) this.spawn(c.x - fx * 1.9, c.y + 0.08, c.z - fz * 1.9, { vx: c.vx * 0.55, vz: c.vz * 0.55, vy: 1.4, spread: 1.6, life: 0.4, s0: 0.07, s1: 0.02, a: 1, g: 6, c: [1, 0.75, 0.35], solid: true });
    if (c.turbo && hit(0.8)) this.spawn(c.x - fx * (moto ? 0.95 : 2.6), c.y + (moto ? 0.52 : 0.42), c.z - fz * (moto ? 0.95 : 2.6), { vx: c.vx * 0.9, vz: c.vz * 0.9, spread: 0.3, life: 0.16, s0: 0.3, s1: 0.08, a: 0.9, c: [0.45, 0.75, 1] });
  }
  mark(key, x, y, z, rx, rz, w, a) {
    const l = this.prev.get(key), now = { p: [x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w], x, z, a };
    if (l && Math.hypot(l.x - x, l.z - z) < 0.55) return;
    if (l && (a || l.a) && Math.hypot(l.x - x, l.z - z) < 6) { const i = this.sk = (this.sk + 1) % SK; this.sp.array.set(l.p, i * 12); this.sp.array.set(now.p, i * 12 + 6); this.sa.array.set([l.a, l.a, a, a], i * 4); this.sp.needsUpdate = this.sa.needsUpdate = true; }
    this.prev.set(key, now);
  }

  guideline(c, on) {
    this.guide.visible = on && !c.done; if (!this.guide.visible) return;
    const T = this.T, o = this.o, q = {}, base = Math.ceil((c.prog + 8) / 5) * 5;
    let need = c.v; // velocidade se frear a partir de agora
    for (let i = 0; i < 44; i++) {
      const s = base + i * 5, d = T.sample(T.line, s), lim = T.sample(T.prof, s); T.at(s, d, q);
      need = Math.sqrt(Math.max(0, need * need - 2 * 5 * 11)); // ritmo de frenagem moderado
      o.position.set(q.x, q.y + 0.03, q.z); o.rotation.set(0, q.th - (T.sample(T.line, s + 4) - d) / 4, 0); o.scale.setScalar(i > 36 ? (44 - i) / 8 : 1); o.updateMatrix(); this.guide.setMatrixAt(i, o.matrix);
      const over = c.v - lim * 0.97; this.guide.setColorAt(i, over < 0.5 ? this.green : over < 0.5 + i * 0.55 ? this.amber : this.red);
    }
    this.guide.instanceMatrix.needsUpdate = true; this.guide.instanceColor.needsUpdate = true;
  }

  update(dt, camera, vel, h) {
    this.t += dt; this.pm.uniforms.h.value = h;
    const P = this.pos.array, C = this.colr.array, S = this.size.array;
    for (let i = 0; i < MAX; i++) {
      const p = this.P[i]; if (p.life <= 0) { S[i] = 0; P[i * 3 + 1] = -999; continue; }
      p.life -= dt; const k = Math.max(0, p.life / p.max), d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; S[i] = p.s0 + (p.s1 - p.s0) * (1 - k);
      C[i * 4] = p.r; C[i * 4 + 1] = p.gC; C[i * 4 + 2] = p.b; C[i * 4 + 3] = p.solid ? 2 : p.a * k;
    }
    this.pos.needsUpdate = this.colr.needsUpdate = this.size.needsUpdate = true;
    if (this.wm) { this.wm.uniforms.t.value = this.t; this.wm.uniforms.cam.value.copy(camera.position); this.wm.uniforms.vel.value.copy(vel); }
  }
}
