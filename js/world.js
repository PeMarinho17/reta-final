// Monta a cena de uma pista: céu, terreno, traçado, muros e cenário.
import * as THREE from '../vendor/three.module.min.js';
import { Kit } from './mesh.js';
import { THEMES } from './themes.js';
import { blobTexture } from './models.js';
import { mulberry } from './sim.js';

const col = (h) => new THREE.Color(h), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;

/* ---------- ruído e texturas ---------- */
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j), h2(i + 1, j), a), lerp(h2(i, j + 1), h2(i + 1, j + 1), a), b); }
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x *= 2.03; y *= 2.03; a *= 0.5; } return s; };

function canvasTex(w, h, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function speckle(x, w, h, amp, base = 200, n = 1) {
  const d = x.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const v = (Math.random() - 0.5) * amp; for (let k = 0; k < 3; k++) a[i + k] = clamp((n ? a[i + k] : base) + v, 0, 255); a[i + 3] = 255; }
  x.putImageData(d, 0, 0);
}
const roadTex = (width) => canvasTex(1024, 1024, (x, w, h) => {
  x.fillStyle = '#c2c2c2'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.035)`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 90, 10 + Math.random() * 40, 1.57, 0, 7); x.fill(); }
  speckle(x, w, h, 46);
  x.strokeStyle = 'rgba(20,20,20,.13)'; x.lineWidth = 2; for (let i = 0; i < 2; i++) { x.beginPath(); let px = Math.random() * w; x.moveTo(px, 0); for (let y = 0; y <= h; y += 64) x.lineTo((px += (Math.random() - 0.5) * 30), y); x.stroke(); }
  const m = w / width; x.fillStyle = '#ffffff'; x.fillRect(0.22 * m, 0, 0.2 * m, h); x.fillRect(w - 0.42 * m, 0, 0.2 * m, h);
});
const grainTex = () => canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.55 ? '0,0,0' : '255,255,255'},.07)`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 7, 0, 7); x.fill(); } speckle(x, w, h, 40); });
const kerbTex = () => canvasTex(64, 256, (x) => { x.fillStyle = '#f1f1ee'; x.fillRect(0, 0, 64, 256); x.fillStyle = '#d3231f'; x.fillRect(0, 0, 64, 128); speckle(x, 64, 256, 26); });

const ADS = [['VOLTTA', '#1540c4', '#fff'], ['Nimbo', '#f4f4f1', '#12305c'], ['KAPIM', '#157a45', '#ffe36b'], ['Rebote', '#e4461b', '#fff'], ['ÔNIX 9', '#17181c', '#f3f3f0'], ['Maré Alta', '#0c93a6', '#fff'], ['TURBÃO', '#f4c413', '#1a1a1a'], ['Pipoca Zé', '#f4f4f1', '#cf2027']];
const adTex = () => canvasTex(2048, 128, (x) => {
  ADS.forEach(([t, bg, ink], i) => { x.fillStyle = bg; x.fillRect(i * 256, 0, 256, 128); x.fillStyle = ink; x.font = 'italic 800 78px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, i * 256 + 128, 66, 226); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(i * 256, 0, 3, 128); });
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(0.8, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.4)'); x.fillStyle = g; x.fillRect(0, 0, 2048, 128);
});
const railTex = () => canvasTex(256, 128, (x) => { x.fillStyle = '#aab0b5'; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 3; i++) { const g = x.createLinearGradient(0, i * 42, 0, i * 42 + 42); g.addColorStop(0, '#e2e6e8'); g.addColorStop(0.45, '#8d949a'); g.addColorStop(0.55, '#c9ced1'); g.addColorStop(1, '#60666b'); x.fillStyle = g; x.fillRect(0, i * 42, 256, 40); } x.fillStyle = '#5a5f63'; x.fillRect(120, 0, 12, 128); });
const tyreTex = () => canvasTex(256, 128, (x) => { x.fillStyle = '#0d0d0f'; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 8; i++) { x.fillStyle = i % 8 < 4 ? '#c92420' : '#ecebe7'; for (let j = 0; j < 4; j++) { x.beginPath(); x.roundRect(i * 32 + 1, j * 32 + 2, 30, 28, 9); x.fill(); } } x.fillStyle = 'rgba(0,0,0,.28)'; for (let j = 0; j < 4; j++) x.fillRect(0, j * 32 + 22, 256, 10); });
const fenceTex = () => canvasTex(256, 256, (x) => { x.clearRect(0, 0, 256, 256); x.strokeStyle = 'rgba(190,198,205,.5)'; x.lineWidth = 2; for (let i = -256; i < 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.moveTo(i + 256, 0); x.lineTo(i, 256); x.stroke(); } x.fillStyle = '#7c848b'; x.fillRect(0, 0, 10, 256); x.fillRect(0, 0, 256, 7); });
const crowdTex = (night) => canvasTex(512, 256, (x) => {
  x.fillStyle = night ? '#1b1c28' : '#50545c'; x.fillRect(0, 0, 512, 256);
  const P = ['#e33b2e', '#f4f2ea', '#f2c21f', '#2c62d6', '#1c9e66', '#e97a1f', '#2a2c33', '#d9dce0', '#c33a86'];
  for (let r = 0; r < 12; r++) for (let i = 0; i < 52; i++) { if (Math.random() < 0.09) continue; const px = i * 10 + (r % 2) * 5 + Math.random() * 3, y = r * 21 + 3 + Math.random() * 3; x.fillStyle = P[(Math.random() * P.length) | 0]; x.fillRect(px, y + 7, 8, 11); x.fillStyle = ['#e0b08c', '#8a5a3c', '#c78d64', '#5c3a28'][(Math.random() * 4) | 0]; x.beginPath(); x.arc(px + 4, y + 4, 3.3, 0, 7); x.fill(); }
});
function windowTex(kind, glow) {
  return canvasTex(256, 256, (x) => {
    const night = kind === 'tower'; x.fillStyle = glow ? '#000' : night ? '#8d93a8' : '#f2efe8'; x.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const lit = h2(i * 3.1 + 1, j * 7.7 + 2) > 0.45;
      if (glow) { x.fillStyle = lit ? ['#ffd79a', '#fff0cf', '#a9d3ff', '#ffc27a'][(i * 5 + j * 3) % 4] : '#06070d'; } else x.fillStyle = night ? '#232838' : '#5d7688';
      if (night) x.fillRect(i * 32 + 3, j * 32 + 6, 26, 20); else { x.fillRect(i * 32 + 9, j * 32 + 7, 14, 18); if (!glow) { x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(i * 32 + 6, j * 32 + 26, 20, 3); } }
    }
  });
}

/* ---------- céu ---------- */
const SKY_FRAG = `varying vec2 vUv; uniform vec3 top,mid,hor,glow,cl,cd,sun; uniform float cover,stars,mode;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
void main(){float ph=(vUv.x-.5)*6.28318,th=(vUv.y-.5)*3.14159;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));
float y=max(d.y,0.);vec3 c=mix(hor,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.16,.75,y));float s=max(dot(d,sun),0.);
c+=glow*(pow(s,6.)*.28+pow(s,60.)*.5);
if(stars>.5){vec2 q=vec2(ph*70.,th*110.);float r=h(floor(q));float m=smoothstep(.34,.0,length(fract(q)-.5));c+=step(.985,r)*m*vec3(.9,.95,1.)*smoothstep(.05,.3,y)*(.4+h(floor(q)+7.));}
if(d.y>0.){vec2 p=d.xz/(d.y+.12)*1.15;float f=fb(p+3.7),k=smoothstep(1.-cover*.98,1.-cover*.98+.28,f+.28);float e=fb(p+sun.xz*.35+3.7);vec3 w=mix(cl,cd,clamp((e-f)*2.2+f*.75-.1,0.,1.));w+=glow*pow(s,8.)*.35;c=mix(c,w,k*smoothstep(.0,.16,d.y)*.92);}
c+=glow*smoothstep(.9993,.9997,s)*(mode>.5?14.:3.);
if(d.y<0.)c=mix(hor,hor*.55,smoothstep(0.,-.35,d.y));gl_FragColor=vec4(c,1.);}`;

function makeSky(renderer, th, sun) {
  const L = (h) => col(h), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
    uniforms: { top: { value: L(th.sky[0]) }, mid: { value: L(th.sky[1]) }, hor: { value: L(th.sky[2]) }, glow: { value: L(th.sunGlow) }, cl: { value: L(th.cloud[0]) }, cd: { value: L(th.cloud[1]) }, sun: { value: sun }, cover: { value: th.cover }, stars: { value: th.stars ? 1 : 0 }, mode: { value: 0 } } });
  sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
  const rt = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.mapping = THREE.EquirectangularReflectionMapping; t.texture.wrapS = THREE.RepeatWrapping; return t; };
  const bg = rt(3072, 1536), small = rt(512, 256), tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(bg); renderer.render(sc, cam); m.uniforms.mode.value = 1; renderer.setRenderTarget(small); renderer.render(sc, cam); renderer.setRenderTarget(null); renderer.toneMapping = tone;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(small.texture); pm.dispose(); small.dispose(); m.dispose();
  return { bg, env };
}

// A mesma pista debaixo de chuva: céu fechado, luz baixa e asfalto brilhando.
function soaked(t) {
  const g = (c, to, k) => `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`, n = t.night, grey = n ? '#1a1e33' : '#8a98a2';
  return { ...t, sky: t.sky.map((c, i) => g(c, n ? '#14172b' : ['#5a6875', '#8a97a0', '#b4bec3'][i], n ? 0.5 : 0.82)), cloud: n ? t.cloud : [g(t.cloud[0], '#a9b3ba', 0.85), g(t.cloud[1], '#58636d', 0.85)], sunGlow: g(t.sunGlow, grey, 0.85), cover: 0.95, stars: false,
    light: [g(t.light[0], '#dbe6ee', 0.7), n ? t.light[1] * 0.85 : 1.3], hemi: [g(t.hemi[0], '#c3d0d8', n ? 0.2 : 0.7), g(t.hemi[1], '#566050', n ? 0.1 : 0.5), n ? t.hemi[2] : 2], fog: [g(t.fog[0], n ? '#22263c' : '#a5b1b5', 0.75), n ? 120 : 80, n ? 1200 : 1150], road: g(t.road, '#24272b', 0.55), ground: t.ground.map((c) => g(c, '#2c3a2a', t.snow < 999 ? 0.12 : 0.28)), wet: true, rain: true, flakes: false };
}

/* ---------- montagem ---------- */
export function buildWorld(renderer, T, quality = 1) {
  const th = T.def.wet ? soaked(THEMES[T.def.theme]) : THEMES[T.def.theme], scene = new THREE.Scene(), rnd = mulberry(T.n * 7 + 3), trash = [], sun = new THREE.Vector3(...th.sun).normalize();
  const { n, half, px, py, pz, rx, rz, step } = T, wrap = (i) => ((i % n) + n) % n;
  const mat = (o, C = THREE.MeshStandardMaterial) => new C({ roughness: 0.9, metalness: 0, ...o });
  const add = (g, m, o = {}) => { const e = new THREE.Mesh(g, m); Object.assign(e, o); e.matrixAutoUpdate = false; e.updateMatrix(); scene.add(e); return e; };

  const sky = makeSky(renderer, th, sun); trash.push(sky.bg, sky.env);
  { // céu lido direto do panorama; como scene.background, o Three criaria um cubo de uns 200 MB por pista
    const m = new THREE.ShaderMaterial({ uniforms: { pano: { value: sky.bg.texture } }, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 dir;void main(){dir=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
      fragmentShader: 'uniform sampler2D pano;varying vec3 dir;void main(){vec3 d=normalize(dir);gl_FragColor=vec4(texture2D(pano,vec2(atan(d.z,d.x)*.1591549+.5,asin(clamp(d.y,-1.,1.))*.3183099+.5)).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m); dome.frustumCulled = false; dome.renderOrder = 1; scene.add(dome);
  }
  scene.environment = sky.env.texture; scene.environmentIntensity = th.env;
  scene.fog = new THREE.Fog(col(th.fog[0]), th.fog[1], th.fog[2]);
  scene.add(new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
  const key = new THREE.DirectionalLight(th.light[0], th.light[1]); key.castShadow = true;
  key.shadow.mapSize.set(quality > 0.8 ? 2048 : 1024, quality > 0.8 ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.intensity = th.rain ? 0.5 : 0.85;
  const kd = sun.clone(); if (kd.y < 0.42) { kd.y = 0.42; kd.normalize(); } // sombra nunca longa demais
  scene.add(key, key.target);

  // índice espacial das amostras, para saber a que distância da pista está qualquer ponto
  const cell = 40, grid = new Map(), gk = (a, b) => a * 4096 + b;
  for (let i = 0; i < n; i++) { const k = gk(Math.floor(px[i] / cell) + 2000, Math.floor(pz[i] / cell) + 2000); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const nearest = (x, z, max = 160) => {
    const a = Math.floor(x / cell) + 2000, b = Math.floor(z / cell) + 2000, R = Math.ceil(max / cell); let d = max * max, bi = -1;
    for (let r = 0; r <= R; r++) { if (bi >= 0 && (r - 1) * cell > Math.sqrt(d)) break; for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const L = grid.get(gk(a + u, b + v)); if (L) for (const i of L) { const q = (x - px[i]) ** 2 + (z - pz[i]) ** 2; if (q < d) { d = q; bi = i; } } } }
    return bi < 0 ? null : { i: bi, d: Math.sqrt(d) };
  };
  const wallAt = (i) => Math.max(T.wallL[i], T.wallR[i]);
  let mx = Infinity, Mx = -Infinity, mz = Infinity, Mz = -Infinity;
  for (let i = 0; i < n; i++) { mx = Math.min(mx, px[i]); Mx = Math.max(Mx, px[i]); mz = Math.min(mz, pz[i]); Mz = Math.max(Mz, pz[i]); }
  const cx = (mx + Mx) / 2, cz = (mz + Mz) / 2, shore = Mz + 34;

  // altura do terreno (fora do corredor da pista)
  const natural = (x, z) => {
    let h = (fbm(x * 0.0042 + 9, z * 0.0042 + 4) - 0.42) * th.hills * 1.7;
    if (th.sea) { const t = clamp((z - shore) / 70, 0, 1); h = lerp(Math.max(h, 1.5) * clamp((shore - z) / 160, 0, 1), -14, t * t * (3 - 2 * t)); }
    return h;
  };
  const height = (x, z) => {
    const q = nearest(x, z, 200); if (!q) return natural(x, z);
    const w = wallAt(q.i), t = clamp((q.d - w - 12) / 130, 0, 1), e = t * t * (3 - 2 * t);
    let h = lerp(py[q.i] - 0.6, natural(x, z) + py[q.i] * (1 - t) * 0.5, e);
    if (q.d < w + 15) h = Math.min(h, py[q.i] - 1.9);
    if (th.sea && z > shore) h = Math.min(h, natural(x, z));
    return h;
  };

  /* terreno */
  const grain = grainTex(), road = roadTex(T.def.width);
  {
    const pad = 620, x0 = mx - pad, z0 = mz - pad, W = Mx - mx + pad * 2, D = Mz - mz + pad * 2, nx = Math.round(W / 15), nz = Math.round(D / 15);
    const g = new THREE.PlaneGeometry(W, D, nx, nz); g.rotateX(-Math.PI / 2); g.translate(x0 + W / 2, 0, z0 + D / 2);
    const p = g.attributes.position, u = g.attributes.uv, c = new Float32Array(p.count * 3), A = col(th.ground[0]), B = col(th.ground[1]), S = col('#f4f7fa'), K = new THREE.Color(), sand = col('#dcc79a');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = height(x, z); p.setY(i, y); u.setXY(i, x / 9, z / 9);
      K.copy(A).lerp(B, clamp(fbm(x * 0.012, z * 0.012) * 1.5 - 0.2, 0, 1)); const sh = 0.86 + noise(x * 0.05, z * 0.05) * 0.28; K.multiplyScalar(sh);
      if (th.sea && y < 1.2 && z > shore - 20) K.lerp(sand, 0.85); if (y > th.snow) K.lerp(S, 0.8);
      c.set([K.r, K.g, K.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    add(g, mat({ vertexColors: true, map: grain }), { receiveShadow: false });
  }

  /* faixas que acompanham a pista */
  // cols: lista de { d(i), y(i), c?(i) } da esquerda para a direita; cada par vizinho vira uma tira
  const strip = (cols, { vs = 1 / 8, us = null, closed = true, from = 0, count = n } = {}) => {
    const m = cols.length, P = [], N = [], U = [], C = [], I = [], hasC = !!cols[0].c, K = new THREE.Color(), rows = closed ? n : count;
    for (let r = 0; r <= rows; r++) { const i = wrap(from + r); for (let k = 0; k < m; k++) { const q = cols[k], d = q.d(i); P.push(px[i] + rx[i] * d, py[i] + q.y(i), pz[i] + rz[i] * d); N.push(0, 1, 0); U.push(us ? us[k] : d / 8, r * step * vs); if (hasC) { q.c(i, K, d); C.push(K.r, K.g, K.b); } } }
    for (let r = 0; r < rows; r++) for (let k = 0; k < m - 1; k++) { const a = r * m + k, b = a + m; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (hasC) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  };
  // asfalto com borracha na linha ideal
  {
    const base = col(th.road), cols = [], M = 12;
    for (let k = 0; k <= M; k++) { const f = (2 * k) / M - 1; cols.push({ d: () => half * f, y: () => 0, c: (i, K, d) => { const g = Math.exp(-(((d - T.line[i]) / 1.9) ** 2)) * (0.16 + Math.min(0.3, Math.abs(T.curv[i]) * 14)); K.copy(base).multiplyScalar((1.18 - g) * (0.94 + noise(i * 0.11, d * 0.2) * 0.12)); } }); }
    const us = cols.map((_, k) => k / M);
    add(strip(cols, { us, vs: 1 / T.def.width }), mat({ vertexColors: true, map: road, roughness: th.wet ? 0.5 : th.night ? 0.62 : 0.88, metalness: th.wet ? 0.12 : 0, envMapIntensity: th.wet ? 1.25 : 0.7 }), { receiveShadow: true });
  }
  // escape: grama/areia com brita nas curvas; no circuito de rua é asfalto claro
  const kerbW = (i) => (T.kerb[i] ? 1.35 : 0), A = col(th.run), B = col(th.run2);
  for (const s of [1, -1]) {
    const w = s > 0 ? T.wallR : T.wallL, C = (t) => (i, K, d) => { const trap = clamp((w[i] - half - 11) / 6, 0, 1) * (t > 0.3 ? 1 : 0); K.copy(A).lerp(B, trap).multiplyScalar(0.88 + noise(i * 0.4, d * 0.35 + s * 9) * 0.26); };
    const cols = [0, 0.3, 0.34, 1].map((t) => ({ d: (i) => s * lerp(half + kerbW(i) * 0.98, w[i] + 0.15, t), y: () => (t ? -0.03 : -0.005), c: C(t) }));
    cols.push({ d: (i) => s * (w[i] + 5), y: () => -0.1, c: (i, K) => K.copy(col(th.ground[0])).multiplyScalar(0.92) }, { d: (i) => s * (w[i] + 17), y: () => -3.4, c: (i, K) => K.copy(col(th.ground[0])).multiplyScalar(0.86) });
    if (s < 0) cols.reverse(); // mesma orientação das faces
    add(strip(cols), mat({ vertexColors: true, map: grain, roughness: th.wet ? 0.6 : 0.95 }), { receiveShadow: true });
  }
  // zebras
  {
    const runs = []; for (let i = 0; i < n; i++) if (T.kerb[i] && !T.kerb[wrap(i - 1)]) { let c = 0; while (T.kerb[wrap(i + c)] && c < n) c++; runs.push([i, c]); }
    const m = mat({ map: kerbTex(), roughness: th.wet ? 0.35 : 0.7 });
    for (const [from, count] of runs) for (const s of [1, -1]) { const cols = [{ d: () => s * (half - 0.05), y: () => 0.012 }, { d: () => s * (half + 0.7), y: () => 0.055 }, { d: () => s * (half + 1.35), y: () => 0.02 }]; const us = [0, 0.5, 1]; if (s < 0) { cols.reverse(); us.reverse(); } add(strip(cols, { us, vs: 1 / 3.2, closed: false, from, count }), m, { receiveShadow: true }); }
  }
  // muros
  {
    const wallStrip = (s, off, h0, h1, from, count, vs) => { const w = s > 0 ? T.wallR : T.wallL, cols = [{ d: (i) => s * (w[i] + off), y: () => h0 }, { d: (i) => s * (w[i] + off), y: () => h1 }]; const g = strip(cols, { us: [0, 1], vs, closed: count >= n, from, count }); const u = g.attributes.uv, N = g.attributes.normal; for (let i = 0; i < u.count; i++) { const a = u.getX(i); u.setXY(i, -s * u.getY(i), a); const j = wrap(from + (i >> 1)); N.setXYZ(i, -s * rx[j], 0.25, -s * rz[j]); } return g; };
    const ads = mat({ map: adTex(), roughness: 0.55, side: THREE.DoubleSide, ...(th.night ? { emissive: '#ffffff', emissiveIntensity: 0.32 } : {}) }); if (th.night) ads.emissiveMap = ads.map;
    // visto por trás, o texto se desvira: a placa é lida certa dos dois lados do muro
    ads.onBeforeCompile = (sh) => { for (const [n, v] of [['map_fragment', 'vMapUv'], ['emissivemap_fragment', 'vEmissiveMapUv']]) sh.fragmentShader = sh.fragmentShader.replace(`#include <${n}>`, THREE.ShaderChunk[n].replaceAll(v, `vec2(dFdx(${v}.x) < 0. ? 1. - ${v}.x : ${v}.x, ${v}.y)`)); };
    const rail = mat({ map: railTex(), roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide }), tyre = mat({ map: tyreTex(), side: THREE.DoubleSide }), fence = mat({ map: fenceTex(), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false });
    const street = th.barrier === 'street';
    for (const s of [1, -1]) {
      let i = 0; const w = s > 0 ? T.wallR : T.wallL;
      const kind = (j) => { const k = T.curv[wrap(j)] * s; return k > 0.009 && w[wrap(j)] > half + (street ? 4 : 14) ? 'tyre' : street || Math.abs(T.curv[wrap(j)]) < 0.0035 && Math.floor(wrap(j) / 24) % 3 !== 1 ? 'ads' : 'rail'; };
      while (i < n) { const k = kind(i); let c = 1; while (i + c < n && kind(i + c) === k) c++; add(wallStrip(s, 0, -0.15, k === 'rail' ? 0.85 : 1.05, i, c, k === 'ads' ? 1 / 56 : k === 'tyre' ? 1 / 5 : 1 / 4), k === 'ads' ? ads : k === 'tyre' ? tyre : rail); i += c; }
      if (street) { const f = wallStrip(s, 0.35, 0.9, 3.7, 0, n, 1 / 3); add(f, fence, { renderOrder: 3 }); }
    }
  }
  // linha de largada, grid e pórtico
  {
    const chk = canvasTex(256, 64, (x) => { for (let a = 0; a < 16; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#141414' : '#f4f4f4'; x.fillRect(a * 16, b * 16, 16, 16); } });
    const flat = (w, d, s, off, m, y = 0.015) => { const o = T.at(s, off, {}), e = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); e.rotation.set(-Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(e); h.position.set(o.x, o.y + y, o.z); h.rotation.y = o.th; e.receiveShadow = true; scene.add(h); };
    flat(T.def.width - 1, 1.6, 1.4, 0, mat({ map: chk, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const w = mat({ color: '#f2f2f2', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), gap = T.def.cat === 'moto' ? 6 : 8.5, gw = T.def.cat === 'moto' ? 1.5 : 2.6;
    for (let g = 0; g < 12; g++) { const s = -(9 + g * gap) + (T.def.cat === 'moto' ? 1.25 : 2.95), d = (g % 2 ? 1 : -1) * half * 0.45; flat(gw, 0.16, s, d, w); flat(0.14, 1.3, s - 0.6, d - gw / 2, w); flat(0.14, 1.3, s - 0.6, d + gw / 2, w); }
  }
  const lamps = [];
  {
    const o = T.at(16, 0, {}), g = new THREE.Group(), k = new Kit(), W = T.def.width / 2 + 2.1, wide = Math.min(T.wallL[4], T.wallR[4]) + 0.4, X = Math.max(W, wide);
    for (const s of [1, -1]) { k.box(0.5, 7.4, 0.5, s * X, 3.6, 0, '#2a2c33'); k.box(0.9, 0.5, 0.9, s * X, 0.2, 0, '#4a4c54'); }
    k.box(X * 2 + 0.5, 1.25, 0.7, 0, 6.6, 0, '#d6241d'); k.box(X * 2 + 0.52, 0.1, 0.74, 0, 5.98, 0, '#f3f3f0'); k.box(X * 2 + 0.52, 0.1, 0.74, 0, 7.22, 0, '#f3f3f0');
    const body = new THREE.Mesh(k.build(), mat({ vertexColors: true, roughness: 0.5 })); g.add(body);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(X * 1.7, 1), mat({ transparent: true, map: canvasTex(1024, 96, (x) => { x.fillStyle = '#fff'; x.font = 'italic 800 84px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`RETA FINAL   ·   ${T.def.name.toUpperCase()}`, 512, 52, 1000); }), emissive: '#fff', emissiveIntensity: 0.15 })); sign.position.set(0, 6.6, -0.37); sign.rotation.y = Math.PI; g.add(sign);
    const boxM = mat({ color: '#101114', roughness: 0.5 }), bx = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.15, 0.35), boxM); bx.position.set(0, 5.2, -0.2); g.add(bx);
    for (let i = 0; i < 5; i++) { const m = new THREE.MeshBasicMaterial({ color: '#2a0d0b' }), l = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20), m); l.position.set(2.1 - i * 1.05, 5.2, -0.39); l.rotation.y = Math.PI; g.add(l); lamps.push(m); }
    g.position.set(o.x, o.y, o.z); g.rotation.y = o.th; scene.add(g);
  }

  /* arquibancadas */
  const taken = [];
  const free = (x, z, r, wallPad = 4) => { const q = nearest(x, z, 160); if (q && q.d < wallAt(q.i) + r + wallPad) return false; for (const t of taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2) return false; return true; };
  {
    const k = new Kit(), seat = [], L = 26, rows = 9;
    k.box(L, 1.4, 1, 0, 0.7, 0, '#c9ccd1');
    for (let r = 0; r < rows; r++) k.box(L, 0.62 * r + 1.4, 1.02, 0, (0.62 * r + 1.4) / 2, 1 + r, '#8f949c');
    for (const s of [-1, 0, 1]) k.box(0.4, 11.5, 0.4, s * (L / 2 - 1), 5.7, rows + 1, '#5c6068');
    k.box(L + 1, 0.3, 11.5, 0, 11.4, 5, '#e9ebee', 0.08); k.box(L + 1, 0.7, 0.2, 0, 11.6, -0.7, '#d6241d');
    const crowd = new THREE.PlaneGeometry(L - 0.6, 10.4); crowd.rotateX(-Math.PI / 2 + 0.56); crowd.rotateY(Math.PI); crowd.translate(0, 4.85, 5.2);
    const spots = [], put = (i, s) => { const w = (s > 0 ? T.wallR : T.wallL)[i], d = s * (w + (th.barrier === 'street' ? 5 : 7)), x = px[i] + rx[i] * d, z = pz[i] + rz[i] * d, mxx = px[i] + rx[i] * (d + s * 5), mzz = pz[i] + rz[i] * (d + s * 5); for (const e of [-11, 0, 11]) { const q = nearest(mxx + Math.sin(T.th[i]) * e, mzz + Math.cos(T.th[i]) * e, 160); if (q && q.d < wallAt(q.i) + (th.barrier === 'street' ? 4 : 5)) return; } if (taken.some((t) => (t[0] - mxx) ** 2 + (t[1] - mzz) ** 2 < 27 ** 2)) return; if (th.sea && z > shore - 4) return; spots.push([x, py[i] - 0.3, z, Math.atan2(rx[i] * s, rz[i] * s)]); taken.push([mxx, mzz, 15]); };
    for (let q = -9; q <= 14; q++) for (const s of [1, -1]) put(wrap(q * 7), s);
    let last = 0; for (let i = 0; i < n; i++) if (Math.abs(T.curv[i]) > 0.011 && i - last > 55) { put(i, T.curv[i] > 0 ? 1 : -1); put(wrap(i + 8), T.curv[i] > 0 ? 1 : -1); last = i; }
    const G = k.build(), mk = (g, m) => { const im = new THREE.InstancedMesh(g, m, spots.length), o = new THREE.Object3D(); spots.forEach((s, i) => { o.position.set(s[0], s[1], s[2]); o.rotation.set(0, s[3], 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.computeBoundingSphere(); scene.add(im); };
    if (spots.length) { mk(G, mat({ vertexColors: true })); const ct = crowdTex(th.night); mk(crowd, mat({ map: ct, side: THREE.DoubleSide, ...(th.night ? { emissive: '#fff', emissiveMap: ct, emissiveIntensity: 0.25 } : {}) })); }
  }

  /* cidade, vila, cabanas */
  if (th.city) {
    const kind = th.city, tower = kind === 'tower', pos = [], nor = [], uv = [], cl = [], roof = new Kit(), K = new THREE.Color();
    const pal = tower ? ['#7e86a6', '#9aa0b8', '#6a6f8e', '#8a7f9e'] : kind === 'coast' ? ['#f0d9c0', '#e8b99a', '#f5ead8', '#d99a80', '#c9d4d8', '#efc27f'] : kind === 'village' ? ['#ffffff', '#fbf6ec', '#f3e6d2', '#fdfdfb'] : ['#8a5a3a', '#7a4c30', '#9a6a46'];
    const quad = (a, b, c, d, nn, w, h, color) => { K.set(color); for (const [v, u] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [a, [0, 0]], [c, [1, 1]], [d, [0, 1]]]) { pos.push(...v); nor.push(...nn); uv.push(u[0] * w, u[1] * h); cl.push(K.r, K.g, K.b); } };
    const house = (x, z, w, d, h, a, color) => {
      const y = Math.min(height(x, z), height(x + w / 2, z), height(x - w / 2, z)) - 1.5, c = Math.cos(a), s = Math.sin(a), pt = (u, v, q) => [x + u * c + v * s, y + q, z - u * s + v * c], H = h + 1.5, cellw = tower ? 26 : 22;
      const cs = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]], ns = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      for (let i = 0; i < 4; i++) { const p = cs[i], q = cs[(i + 1) % 4], N = [ns[i][0] * c + ns[i][1] * s, 0, -ns[i][0] * s + ns[i][1] * c], len = i % 2 ? d : w; quad(pt(...p, 0), pt(...q, 0), pt(...q, H), pt(...p, H), N, Math.max(1, Math.round((len / cellw) * 8)) / 8, Math.max(1, Math.round((H / cellw) * 8)) / 8, color); }
      const m = roof.mat(x, y + H, z, 0, a, 0);
      if (kind === 'village' || kind === 'cabin') { const g = new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w * 1.12, kind === 'cabin' ? w * 0.55 : 3, d * 1.12); g.translate(0, kind === 'cabin' ? w * 0.27 : 1.5, 0); roof.add(g, kind === 'cabin' ? '#f4f8fb' : '#c9583a', m); }
      else { roof.add(new THREE.BoxGeometry(w + 0.6, 0.8, d + 0.6), tower ? '#3a3d50' : '#b9a08e', m); roof.add(new THREE.BoxGeometry(w * 0.4, 2.5, d * 0.35), tower ? '#2c2f40' : '#a48b7b', roof.mat(x, y + H + 1.2, z, 0, a, 0)); }
    };
    const tries = tower ? 900 : kind === 'coast' ? 620 : 260; let made = 0, cap = tower ? 230 : kind === 'coast' ? 170 : 46;
    for (let t = 0; t < tries && made < cap; t++) {
      const near = t < tries * 0.72, i = (rnd() * n) | 0, s = rnd() < 0.5 ? 1 : -1, w = tower ? 16 + rnd() * 18 : kind === 'coast' ? 13 + rnd() * 13 : 8 + rnd() * 6, d = tower ? 16 + rnd() * 16 : 11 + rnd() * 8, r = Math.hypot(w, d) / 2;
      let x, z; if (near) { const o = s * ((s > 0 ? T.wallR : T.wallL)[i] + r + (kind === 'village' || kind === 'cabin' ? 14 + rnd() * 60 : 6 + rnd() * 12)); x = px[i] + rx[i] * o; z = pz[i] + rz[i] * o; } else { x = cx + (rnd() - 0.5) * (Mx - mx + 700); z = cz + (rnd() - 0.5) * (Mz - mz + 700); }
      if (!free(x, z, r, 3) || (th.sea && z > shore - r - 6)) continue;
      const h = tower ? (near ? 18 : 40) + rnd() ** 2 * (near ? 60 : 110) : kind === 'coast' ? 9 + rnd() * (near ? 16 : 34) : 4 + rnd() * 3;
      house(x, z, w, d, h, near ? T.th[i] : 0, pal[(rnd() * pal.length) | 0]); taken.push([x, z, r]); made++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    const m = mat({ vertexColors: true, map: windowTex(kind), roughness: 0.6 }); if (th.night || kind === 'coast') { m.emissive = col('#ffffff'); m.emissiveMap = windowTex(kind, true); m.emissiveIntensity = th.night ? 1.25 : 0.22; }
    add(g, m); add(roof.build(), mat({ vertexColors: true }));
    if (tower) { // letreiros
      const sg = canvasTex(1024, 256, (x) => { x.fillStyle = '#05060c'; x.fillRect(0, 0, 1024, 256); ['VOLTTA', 'KAPIM', 'Nimbo', 'TURBÃO'].forEach((t, i) => { x.fillStyle = ['#ff3d8b', '#38e0c8', '#ffd23d', '#6aa2ff'][i]; x.font = 'italic 800 104px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, i * 256 + 128, 132, 230); x.strokeStyle = x.fillStyle; x.lineWidth = 7; x.strokeRect(i * 256 + 10, 14, 236, 228); }); }), SM = new THREE.MeshBasicMaterial({ map: sg, side: THREE.DoubleSide, fog: true });
      for (let i = 20, c = 0; i < n; i += 34, c++) { const s = c % 2 ? 1 : -1, w = (s > 0 ? T.wallR : T.wallL)[i] + 5.5, x = px[i] + rx[i] * w * s, z = pz[i] + rz[i] * w * s, q = nearest(x, z); if (!q || q.d < wallAt(q.i) + 2) continue; const g2 = new THREE.PlaneGeometry(9, 9), U = g2.attributes.uv; for (let v = 0; v < 4; v++) U.setX(v, (U.getX(v) + (c % 4)) / 4); const e = new THREE.Mesh(g2, SM); e.position.set(x, py[i] + 9.5, z); e.rotation.y = T.th[i] + Math.PI - s * 0.75; scene.add(e); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 6), mat({ color: '#2a2c38' })); pole.position.set(x, py[i] + 2.5, z); scene.add(pole); }
    }
  }

  /* postes */
  if (th.lamps) {
    const flood = th.lamps === 'flood', H = flood ? 11 : 7, k = new Kit(); k.rod([0, -1, 0], [0, H, 0], 0.13, 0.09, '#40434d', 8); k.rod([0, H, 0], [0, H + 0.4, 2.6], 0.07, 0.06, '#40434d', 6);
    const head = new Kit(); head.box(flood ? 1.5 : 0.5, 0.18, flood ? 0.7 : 0.9, 0, H + 0.33, 2.7, '#ffffff'); const list = [];
    for (let i = 0, c = 0; i < n; i += flood ? 8 : 11, c++) { const s = c % 2 ? 1 : -1, w = (s > 0 ? T.wallR : T.wallL)[i] + 1.1, x = px[i] + rx[i] * w * s, z = pz[i] + rz[i] * w * s, q = nearest(x, z); if (q.d < w - 1.6) continue; list.push([x, py[i], z, Math.atan2(-rx[i] * s, -rz[i] * s)]); }
    const o = new THREE.Object3D(), inst = (g, m) => { const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[3], 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.computeBoundingSphere(); scene.add(im); };
    inst(k.build(), mat({ vertexColors: true, roughness: 0.6 })); inst(head.build(), new THREE.MeshBasicMaterial({ color: flood ? col('#eaf1ff').multiplyScalar(1.6) : col('#ffd9a0').multiplyScalar(1.4) }));
    const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((p) => [p[0] + Math.sin(p[3]) * 2.7, p[1] + H + 0.2, p[2] + Math.cos(p[3]) * 2.7]), 3));
    const gl = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, { repeat: false });
    scene.add(new THREE.Points(gp, new THREE.PointsMaterial({ map: gl, size: flood ? 9 : 4.5, color: flood ? '#b9ccff' : '#ffc27a', transparent: true, opacity: flood ? 0.75 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
    if (flood) { // poças de luz no asfalto
      const pg = new THREE.PlaneGeometry(17, 17); pg.rotateX(-Math.PI / 2); const im = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: gl, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, color: '#bcd0ff', polygonOffset: true, polygonOffsetFactor: -2 }), list.length); list.forEach((p, i) => { o.position.set(p[0] + Math.sin(p[3]) * 7, p[1] + 0.04, p[2] + Math.cos(p[3]) * 7); o.rotation.set(0, 0, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.computeBoundingSphere(); im.renderOrder = 1; scene.add(im);
    }
  }

  /* vegetação e pedras, em blocos para o recorte de câmera */
  {
    const geos = {
      pine: () => { const k = new Kit(); k.rod([0, -1, 0], [0, 2.4, 0], 0.24, 0.16, '#4b3827', 6); for (let i = 0; i < 4; i++) k.add(new THREE.ConeGeometry(2.1 - i * 0.42, 2.8, 8), ['#1f4023', '#264d2a', '#2d5930', '#366838'][i], k.mat(0, 2.6 + i * 1.65, 0, 0, i, 0)); return k.build(); },
      snowpine: () => { const k = new Kit(); k.rod([0, -1, 0], [0, 2.2, 0], 0.24, 0.16, '#4b3827', 6); for (let i = 0; i < 4; i++) { k.add(new THREE.ConeGeometry(2.1 - i * 0.42, 2.8, 8), '#2c5247', k.mat(0, 2.6 + i * 1.65, 0, 0, i, 0)); k.add(new THREE.ConeGeometry(1.75 - i * 0.37, 2.1, 8), '#eef4f8', k.mat(0, 3.02 + i * 1.65, 0, 0, i, 0)); } return k.build(); },
      round: () => { const k = new Kit(); k.rod([0, -1, 0], [0.1, 3, 0], 0.26, 0.17, '#5a4431', 6); [[0, 4.6, 0, 2.1], [1.2, 4, 0.5, 1.4], [-1.1, 4.1, -0.6, 1.5], [0.2, 5.8, -0.2, 1.4]].forEach(([x, y, z, r], i) => { const g = new THREE.IcosahedronGeometry(r, 1); k.add(g, (a, b) => (b > y ? ['#5d9140', '#568a3b', '#649846', '#6fa34c'][i] : '#3e6a2e'), k.mat(x, y, z)); }); return k.build(); },
      palm: () => { const k = new Kit(); let a = [0, -1, 0]; for (let i = 1; i <= 5; i++) { const b = [i * i * 0.05, -1 + i * 1.85, 0]; k.rod(a, b, 0.24 - i * 0.02, 0.22 - i * 0.02, i % 2 ? '#8a6d4b' : '#7b5f40', 6); a = b; } for (let f = 0; f < 11; f++) { const an = (f / 11) * 6.283, P = [], S = 5, dy = f % 2 ? 0.5 : 0; for (let s = 0; s <= S; s++) { const t = s / S, r = t * 3.5, y = a[1] + 0.3 + dy + Math.sin(t * 2.2) * 0.9 - t * t * 2.6, w = 0.5 * Math.sin(Math.min(1, t * 1.15 + 0.12) * 3.0) + 0.03; P.push([r, y, w]); } const g = new THREE.BufferGeometry(), v = []; const c = Math.cos(an), q = Math.sin(an), pt = (r, y, w) => [a[0] + r * c - w * q, y, r * q + w * c]; for (let s = 0; s < S; s++) { const [r0, y0, w0] = P[s], [r1, y1, w1] = P[s + 1]; for (const e of [1, -1]) { const A1 = pt(r0, y0, 0), B1 = pt(r0, y0 - w0 * 0.5, e * w0), C1 = pt(r1, y1, 0), D1 = pt(r1, y1 - w1 * 0.5, e * w1); v.push(...A1, ...B1, ...C1, ...C1, ...B1, ...D1); } } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); k.add(g, f % 2 ? '#6f9a3c' : '#4f7d31'); } return k.build(); },
      cactus: () => { const k = new Kit(), g = '#5d8048'; k.limb([0, -0.6, 0], [0, 4.2, 0], 0.34, 0.3, g); k.limb([0, 1.7, 0], [1.05, 1.9, 0], 0.2, 0.2, g); k.limb([1.05, 1.9, 0], [1.05, 3.3, 0], 0.2, 0.18, g); k.limb([0, 2.3, 0], [-0.9, 2.45, 0], 0.18, 0.18, g); k.limb([-0.9, 2.45, 0], [-0.9, 3.5, 0], 0.18, 0.15, g); return k.build(); },
      rock: () => { const k = new Kit(); for (const [x, y, z, r] of [[0, 0.5, 0, 1.7], [1.5, 0.2, 0.6, 1], [-1.2, 0.1, 0.8, 0.8]]) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.78 + noise(p.getX(i) * 1.7 + 5, p.getZ(i) * 1.7 + p.getY(i) * 2) * 0.5; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.75, p.getZ(i) * f); } g.computeVertexNormals(); k.add(g, (a, b) => (th.snow < 999 && b > 0.9 ? '#f1f6fa' : th.mesa ? '#a8583a' : '#7d848c'), k.mat(x, y, z)); } return k.build(); },
    };
    const kinds = [...new Set(th.trees)], G = {}, buckets = new Map(), m = mat({ vertexColors: true, side: th.trees.includes('palm') ? THREE.DoubleSide : THREE.FrontSide }), blobs = [];
    for (const k of kinds) G[k] = geos[k]();
    const total = Math.round(n * th.density * quality * 1.25);
    for (let t = 0; t < total * 2; t++) {
      const i = (rnd() * n) | 0, s = rnd() < 0.5 ? 1 : -1, e = rnd(), o = s * ((s > 0 ? T.wallR : T.wallL)[i] + 5 + e * e * 120), x = px[i] + rx[i] * o + (rnd() - 0.5) * 6, z = pz[i] + rz[i] * o + (rnd() - 0.5) * 6;
      if (blobs.length >= total) break; if (!free(x, z, 1.5, 2.5) || (th.sea && z > shore + 6)) continue;
      const kind = th.trees[(rnd() * th.trees.length) | 0], q = nearest(x, z), edge = q ? q.d - wallAt(q.i) : 99, y = edge < 17 ? py[q.i] - 0.1 - clamp((edge - 5) / 12, 0, 1) * 1.9 : height(x, z), sc = (kind === 'rock' ? 0.5 + rnd() * 1.5 : 0.75 + rnd() * 0.65);
      const key2 = `${kind}|${Math.floor(x / 260)}|${Math.floor(z / 260)}`; (buckets.get(key2) || buckets.set(key2, []).get(key2)).push([x, y, z, rnd() * 6.28, sc, 0.82 + rnd() * 0.32]); blobs.push([x, y, z, sc]);
    }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const [key2, L] of buckets) { const im = new THREE.InstancedMesh(G[key2.split('|')[0]], m, L.length); L.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[3], 0); o.scale.setScalar(p[4]); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setScalar(p[5])); }); im.computeBoundingSphere(); scene.add(im); }
    const bg = new THREE.PlaneGeometry(6.5, 6.5); bg.rotateX(-Math.PI / 2); const bm = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), blobs.length); o.rotation.set(0, 0, 0); blobs.forEach((p, i) => { o.position.set(p[0], p[1] + 0.16, p[2]); o.scale.setScalar(p[3]); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); }); bm.computeBoundingSphere(); scene.add(bm);
  }

  /* montanhas ao fundo */
  {
    const R0 = Math.max(Mx - mx, Mz - mz) / 2 + 640, seg = 220, pos = [], cl = [], I = [], a = col(th.far[0]), b = col(th.far[1]), S = col('#f7fafc'), K = new THREE.Color(), rows = 7;
    for (let L = 0; L < 2; L++) { const base = pos.length / 3; for (let i = 0; i <= seg; i++) { const an = (i / seg) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), sea = th.sea ? clamp((0.12 - s) * 4, 0, 1) : 1, f = fbm(c * 4.2 + 9 + L * 7, s * 4.2 + 5, 5); let H = th.mount * (0.35 + f * 1.35) * (0.65 + L * 0.75) * sea; if (th.mesa) H = th.mount * sea * (0.45 + 0.55 * clamp((f - 0.4) * 14, 0, 1)) * (0.45 + L * 0.5); for (let r = 0; r < rows; r++) { const t = r / (rows - 1), rad = R0 + L * 330 + t * 210 + (noise(i * 0.7, r + L * 9) - 0.5) * 46, y = -25 + (H + 25) * (th.mesa ? Math.min(1, t * 1.5) : t ** 1.15) * (1 + (noise(i * 0.55 + 3, r * 1.3) - 0.5) * 0.22); pos.push(cx + c * rad, y, cz + s * rad); K.copy(a).lerp(b, L * 0.8 + t * 0.2).multiplyScalar(0.8 + noise(i * 0.9, r * 1.1) * 0.35); if (th.mesa && r % 2) K.multiplyScalar(0.86); cl.push(K.r, K.g, K.b); } } for (let i = 0; i < seg; i++) for (let r = 0; r < rows - 1; r++) { const q = base + i * rows + r, w = q + rows; I.push(q, q + 1, w, w, q + 1, w + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals();
    { // cada face tem uma cor só; a neve cobre do meio para cima
      const p = f.attributes.position, k = f.attributes.color; for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; K.setRGB((k.getX(i) + k.getX(i + 1) + k.getX(i + 2)) / 3, (k.getY(i) + k.getY(i + 1) + k.getY(i + 2)) / 3, (k.getZ(i) + k.getZ(i + 1) + k.getZ(i + 2)) / 3); if (y > th.snow * (1.5 + noise(i * 0.013, 4) * 1.4)) K.lerp(S, 0.94); for (let j = 0; j < 3; j++) k.setXYZ(i + j, K.r, K.g, K.b); }
    }
    add(f, mat({ vertexColors: true, side: THREE.DoubleSide }));
    if (!th.sea) { const d = new THREE.CircleGeometry(R0 + 700, 48); d.rotateX(-Math.PI / 2); d.translate(cx, -26, cz); add(d, mat({ color: th.ground[0] })); }
  }

  /* mar, barcos e farol */
  let sea = null;
  if (th.sea) {
    const nt = canvasTex(256, 256, (x, w, h) => { const d = x.createImageData(w, h), H = (u, v) => { u = ((u % w) + w) % w; v = ((v % h) + h) % h; const p = (Math.PI * 2) / w; return Math.sin(u * p * 3 + v * p * 2) + Math.sin(u * p * -5 + v * p * 4 + 1) * 0.7 + Math.sin(u * p * 9 + v * p * 7 + 2) * 0.4 + Math.sin(u * p * -13 + v * p * 11) * 0.3 + Math.sin(v * p * 17 + u * p * 6 + 4) * 0.22; }; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = H(i + 1, j) - H(i - 1, j), b = H(i, j + 1) - H(i, j - 1), k = (j * w + i) * 4, l = Math.hypot(a * 1.6, b * 1.6, 1); d.data.set([127 - (a * 1.6 / l) * 127, 127 - (b * 1.6 / l) * 127, 127 + (1 / l) * 127, 255], k); } x.putImageData(d, 0, 0); }, { srgb: false });
    const g = new THREE.PlaneGeometry(6000, 3600); g.rotateX(-Math.PI / 2); nt.repeat.set(260, 156);
    const e = add(g, mat({ color: th.sea.color, roughness: 0.16, metalness: 0.1, normalMap: nt, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.2 })); e.position.set(cx, th.sea.level, shore + 1740); e.updateMatrix(); e.updateMatrixWorld(true); sea = nt;
    const k = new Kit(); k.loft([{ z: 7, w: 0.3, h: 1, y: 1.6 }, { z: 4, w: 2.4, h: 1.8, y: 1 }, { z: -2, w: 3.4, h: 2, y: 0.9 }, { z: -6, w: 3, h: 1.8, y: 0.9 }], (x, y) => (y > 0.9 ? '#ffffff' : '#1d3b66'), 14, 3); k.box(2.2, 1.5, 5, 0, 2.5, -1.8, '#fafafa'); k.box(2.24, 0.5, 4.2, 0, 2.6, -1.6, '#26333f'); k.box(1.7, 1, 2.6, 0, 3.7, -2.2, '#fafafa');
    const s = new Kit(); s.loft([{ z: 5, w: 0.2, h: 0.6, y: 1 }, { z: 2, w: 1.7, h: 1.2, y: 0.6 }, { z: -4, w: 1.5, h: 1.1, y: 0.6 }], '#f8f8f6', 12, 3); s.rod([0, 0.6, 0.6], [0, 12, 0.6], 0.07, 0.05, '#ddd', 6); const tri = (P, c) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3)); s.add(q, c); }; tri([[0, 1.8, 0.4], [0, 11.6, 0.5], [0.3, 1.8, -4]], '#ffffff'); tri([[0, 1.6, 4.6], [0, 10.6, 0.8], [0.2, 1.8, 0.9]], '#f1e7da');
    const gm = mat({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.5 }), o = new THREE.Object3D(); for (const geo of [k.build(), s.build()]) { const im = new THREE.InstancedMesh(geo, gm, 13); for (let i = 0; i < 13; i++) { o.position.set(lerp(mx - 200, Mx + 200, rnd()), th.sea.level, shore + 75 + rnd() ** 1.6 * 420); o.rotation.set(0, rnd() * 6.28, 0); o.scale.setScalar(1 + rnd() * 1.1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.computeBoundingSphere(); scene.add(im); }
    if (th.city === 'village') { const f = new Kit(), x = Mx + 90, z = shore + 25; for (let i = 0; i < 6; i++) f.rod([0, i * 4.4, 0], [0, i * 4.4 + 4.4, 0], 3.6 - i * 0.28, 3.32 - i * 0.28, i % 2 ? '#d5322b' : '#fafafa', 18); f.rod([0, 26.4, 0], [0, 29.4, 0], 1.5, 1.5, '#ffe9a8', 14); f.add(new THREE.ConeGeometry(2.1, 2.4, 14), '#d5322b', f.mat(0, 30.6, 0)); f.box(9, 7, 9, 0, -3, 0, '#8f8b80'); const e2 = new THREE.Mesh(f.build(), gm); e2.position.set(x, 0, z); scene.add(e2); }
  }

  const off = kd.clone().multiplyScalar(90);
  return {
    scene, theme: th, key, lamps,
    update(focus, dt, t) { key.target.position.copy(focus); key.position.copy(focus).add(off); key.target.updateMatrixWorld(); if (sea) { sea.offset.set(t * 0.012, t * 0.02); } },
    setLights(k) { lamps.forEach((m, i) => m.color.set(i < k ? '#ff2415' : '#2a0d0b')); },
    dispose() { const seen = new Set(); scene.traverse((o) => { if (o.userData.keep) return; if (o.isInstancedMesh) o.dispose(); if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); for (const k of ['map', 'emissiveMap', 'normalMap']) if (m[k] && m[k] !== blobTexture()) m[k].dispose(); m.dispose(); } }); key.shadow.map?.dispose(); trash.forEach((r) => r.dispose()); },
  };
}
