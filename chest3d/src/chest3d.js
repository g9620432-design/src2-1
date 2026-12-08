// 3D-сундук для лаунчера HSR Chest Overlay (автор: z1kzak). Сборка: node build.mjs
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// фиолетовое лакированное дерево с золотистыми прожилками
function woodCanvas(g, w, h) {
  const planks = 5, ph = h / planks;
  for (let i = 0; i < planks; i++) {
    const l = 25 + rnd() * 7;
    g.fillStyle = `hsl(${256 + rnd() * 8}, 52%, ${l}%)`;
    g.fillRect(0, i * ph, w, ph);
    for (let k = 0; k < 46; k++) {
      const y = i * ph + rnd() * ph, amp = 1 + rnd() * 4, f = 0.004 + rnd() * 0.01, ph0 = rnd() * TAU;
      g.strokeStyle = rnd() > 0.5 ? `rgba(255,235,255,${0.03 + rnd() * 0.05})` : `rgba(12,4,40,${0.06 + rnd() * 0.1})`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) { const yy = y + Math.sin(x * f + ph0) * amp; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
      g.stroke();
    }
    // сучки
    for (let k = 0; k < 2; k++) { const x = rnd() * w, y = i * ph + ph * (0.3 + rnd() * 0.4); const gr = g.createRadialGradient(x, y, 0, x, y, 10 + rnd() * 8); gr.addColorStop(0, 'rgba(15,5,45,.45)'); gr.addColorStop(1, 'rgba(15,5,45,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 22, 7, 0, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(8,3,28,.85)'; g.fillRect(0, i * ph, w, 3);
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, i * ph + 3, w, 1);
  }
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(255,255,255,.05)'); v.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
}
const glowCanvas = (stops) => (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); for (const [o, c] of stops) gr.addColorStop(o, c); g.fillStyle = gr; g.fillRect(0, 0, w, h); };
function starCanvas(g, w, h) {
  const cx = w / 2, cy = h / 2;
  glowCanvas([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,.55)'], [0.35, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']])(g, w, h);
  g.globalCompositeOperation = 'lighter';
  for (const [sx, sy] of [[1, 0.06], [0.06, 1]]) {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(cx, cy); g.scale(sx, sy); g.translate(-cx, -cy); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, w / 2, 0, TAU); g.fill(); g.restore();
  }
}
function raysCanvas(g, w, h) {
  g.globalCompositeOperation = 'lighter';
  const cx = w / 2, by = h;
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 1.5, len = h * (0.55 + rnd() * 0.45), wd = 0.03 + rnd() * 0.07;
    const gr = g.createLinearGradient(cx, by, cx + Math.cos(a) * len, by + Math.sin(a) * len);
    gr.addColorStop(0, `rgba(255,236,190,${0.25 + rnd() * 0.25})`); gr.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(cx + (rnd() - 0.5) * w * 0.25, by);
    g.lineTo(cx + Math.cos(a - wd) * len, by + Math.sin(a - wd) * len); g.lineTo(cx + Math.cos(a + wd) * len, by + Math.sin(a + wd) * len); g.closePath(); g.fill();
  }
  const gr = g.createRadialGradient(cx, by, 0, cx, by, w * 0.45); gr.addColorStop(0, 'rgba(255,240,200,.7)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
// магический круг под сундуком
function circleCanvas(g, w, h, inner) {
  const c = w / 2; g.translate(c, c); g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  const ring = (r, lw, a = 1, dash) => { g.globalAlpha = a; g.lineWidth = lw; g.setLineDash(dash || []); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.setLineDash([]); };
  if (!inner) {
    ring(c * 0.96, 3, 0.9); ring(c * 0.91, 1.5, 0.55); ring(c * 0.86, 2, 0.5, [3, 10]);
    g.globalAlpha = 0.7;
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r1 = c * 0.915, r2 = c * (i % 6 ? 0.935 : 0.955); g.lineWidth = i % 6 ? 1.2 : 2.4; g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke(); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.save(); g.rotate(a); g.translate(c * 0.885, 0); g.rotate(Math.PI / 4); g.globalAlpha = 0.95; g.fillRect(-7, -7, 14, 14); g.restore(); }
    // руноподобные дуги
    g.globalAlpha = 0.45; g.lineWidth = 1.4;
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU + 0.1; g.beginPath(); g.arc(Math.cos(a) * c * 0.8, Math.sin(a) * c * 0.8, 6 + (i % 3) * 3, a, a + Math.PI * (0.6 + (i % 4) * 0.25)); g.stroke(); }
  } else {
    ring(c * 0.62, 2.5, 0.85); ring(c * 0.56, 1.2, 0.5, [14, 8]);
    g.globalAlpha = 0.6; g.lineWidth = 1.6;
    for (const n of [4, 8]) { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * TAU * (n === 8 ? 3 : 1) + (n === 4 ? Math.PI / 4 : 0), r = c * 0.6; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
    ring(c * 0.34, 1.5, 0.45);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, c * 0.62); gr.addColorStop(0, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, c * 0.62, 0, TAU); g.fill();
  }
}
function starShape(r1, r2, n) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * TAU + Math.PI / 2, r = i % 2 ? r2 : r1; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  return s;
}

// частицы с размером и прозрачностью на каждую точку
function makeParticles(n, tex) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uScale: { value: 300 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor; varying float vA; varying vec3 vC; uniform float uScale;
      void main(){ vA=aAlpha; vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.rgb*vA, t.a*vA); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  return pts;
}

export function mount(container, opts = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // программный рендер (без видеокарты) — меньше пикселей и кадров, чтобы не грузить процессор
  let soft = false;
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); soft = !!ext && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)); } catch (e) { /* ignore */ }
  renderer.setPixelRatio(soft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cv = renderer.domElement; cv.className = 'chest3d';
  container.appendChild(cv);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 2.35, 8.5); camera.lookAt(0, 0.8, 0);

  // свет
  const key = new THREE.DirectionalLight(0xfff0dc, 2.4); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9a78ff, 3.2); rim.position.set(-4, 2.5, -4); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0x70d8ff, 1.3); rim2.position.set(4.5, 1.5, -3); scene.add(rim2);
  scene.add(new THREE.AmbientLight(0x6a58b0, 0.35));
  const inner = new THREE.PointLight(0xffc56a, 1, 3.2, 2); inner.position.set(0, 1.3, 0);

  // материалы
  const woodC = canvasTex(512, 512, woodCanvas);
  const woodB = canvasTex(512, 512, woodCanvas, false); // повторный проход ГПСЧ — другой узор, только для рельефа
  const wood = new THREE.MeshPhysicalMaterial({ map: woodC, bumpMap: woodB, bumpScale: 1.2, roughness: 0.42, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.28, side: THREE.DoubleSide });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc65a, metalness: 1, roughness: 0.24, emissive: 0x3a2000, emissiveIntensity: 0.25 });
  const goldDark = new THREE.MeshStandardMaterial({ color: 0xd8902a, metalness: 1, roughness: 0.36 });
  const gem = new THREE.MeshStandardMaterial({ color: 0x8eeaff, emissive: 0x38b6ff, emissiveIntensity: 1.6, metalness: 0.1, roughness: 0.08, flatShading: true });
  const gemV = new THREE.MeshStandardMaterial({ color: 0xd9b8ff, emissive: 0x9a5cff, emissiveIntensity: 1.5, metalness: 0.1, roughness: 0.08, flatShading: true });
  const glowTex = canvasTex(256, 256, glowCanvas([[0, 'rgba(255,246,214,1)'], [0.3, 'rgba(255,206,120,.65)'], [1, 'rgba(255,170,80,0)']]));
  const softTex = canvasTex(256, 256, glowCanvas([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]));
  const starTex = canvasTex(128, 128, starCanvas);
  const raysTex = canvasTex(512, 512, raysCanvas);
  const shadowTex = canvasTex(256, 256, glowCanvas([[0, 'rgba(10,4,30,.9)'], [0.55, 'rgba(10,4,30,.45)'], [1, 'rgba(10,4,30,0)']]));
  const circOut = canvasTex(1024, 1024, (g, w, h) => circleCanvas(g, w, h, false));
  const circIn = canvasTex(1024, 1024, (g, w, h) => circleCanvas(g, w, h, true));
  const add = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...o });

  const W = 2.0, H = 0.98, D = 1.3, R = D / 2;
  const root = new THREE.Group(); scene.add(root);
  const chest = new THREE.Group(); root.add(chest);
  chest.add(inner);
  const box = (w, h, d, mat, x, y, z, r = 0.025) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat); m.position.set(x, y, z); chest.add(m); return m; };

  // корпус
  box(W, H, D, wood, 0, H / 2, 0, 0.05);
  box(W + 0.05, 0.13, D + 0.05, gold, 0, 0.065, 0, 0.03);          // нижний пояс
  box(W + 0.05, 0.09, D + 0.05, gold, 0, H - 0.045, 0, 0.025);     // верхний пояс
  for (const x of [-0.6, 0.6]) box(0.17, H + 0.02, D + 0.06, gold, x, H / 2, 0, 0.03); // ремни
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    box(0.13, H + 0.03, 0.13, gold, x * W / 2, H / 2, z * D / 2, 0.03);               // уголки
    box(0.2, 0.09, 0.2, goldDark, x * (W / 2 - 0.02), -0.035, z * (D / 2 - 0.02), 0.03); // ножки
  }
  // заклёпки
  const rivetG = new THREE.SphereGeometry(0.026, 12, 8);
  for (const x of [-0.6, 0.6]) for (const y of [0.24, 0.5, 0.74]) { const m = new THREE.Mesh(rivetG, gold); m.position.set(x, y, D / 2 + 0.035); chest.add(m); }
  for (let i = 0; i < 2; i++) for (const x of [-0.86, -0.34, 0.34, 0.86]) { const m = new THREE.Mesh(rivetG, goldDark); m.position.set(x, i ? H - 0.045 : 0.065, D / 2 + 0.03); m.scale.setScalar(0.8); chest.add(m); }
  // звёзды-эмблемы по бокам
  const starG = new THREE.ExtrudeGeometry(starShape(0.13, 0.045, 4), { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  for (const x of [-0.8, 0.8]) { const m = new THREE.Mesh(starG, gold); m.position.set(x, H * 0.5, D / 2 + 0.002); chest.add(m); }
  for (const s of [-1, 1]) { const m = new THREE.Mesh(starG, gold); m.scale.setScalar(1.5); m.rotation.y = s * Math.PI / 2; m.position.set(s * (W / 2 + 0.002), H * 0.5, 0); chest.add(m); }
  // замок
  box(0.38, 0.44, 0.06, gold, 0, H - 0.25, D / 2 + 0.03, 0.03);
  const plateIn = box(0.28, 0.32, 0.03, goldDark, 0, H - 0.27, D / 2 + 0.06, 0.02);
  const gemM = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), gem); gemM.scale.set(1, 1.35, 0.6); gemM.position.set(0, H - 0.29, D / 2 + 0.1); chest.add(gemM);
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 10, 32), gold); ringM.position.set(0, H - 0.29, D / 2 + 0.08); chest.add(ringM);
  const gemGlow = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: softTex, color: 0x5fc8ff, opacity: 0.8 }))); gemGlow.scale.set(0.55, 0.55, 1); gemGlow.position.copy(gemM.position); gemGlow.position.z += 0.05; chest.add(gemGlow);
  void plateIn;

  // сокровища внутри
  const topGlow = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, D - 0.12), new THREE.MeshBasicMaterial(add({ map: glowTex, opacity: 0.6 })));
  topGlow.rotation.x = -Math.PI / 2; topGlow.position.y = H + 0.004; chest.add(topGlow);
  const coinG = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24);
  const NC = 46, coins = new THREE.InstancedMesh(coinG, gold, NC);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < NC; i++) {
    const a = rnd() * TAU, rr = Math.sqrt(rnd());
    const x = Math.cos(a) * rr * 0.8, z = Math.sin(a) * rr * 0.42;
    tmp.position.set(x, H + 0.012 + 0.2 * (1 - rr * rr) * (0.7 + rnd() * 0.3), z);
    tmp.rotation.set((rnd() - 0.5) * 0.9, rnd() * TAU, (rnd() - 0.5) * 0.9);
    tmp.updateMatrix(); coins.setMatrixAt(i, tmp.matrix);
  }
  chest.add(coins);
  for (const [x, z, m, s] of [[-0.3, 0.05, gemV, 0.09], [0.35, -0.08, gem, 0.08], [0.05, 0.12, gemV, 0.06]]) { const g2 = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), m); g2.position.set(x, H + 0.16, z); g2.rotation.set(0.4, rnd() * 3, 0.3); chest.add(g2); }

  // крышка (петли сзади)
  const lid = new THREE.Group(); lid.position.set(0, H, -R); chest.add(lid);
  const lidIn = new THREE.Group(); lidIn.position.z = R; lid.add(lidIn);
  const half = (r, len, open) => { const g = new THREE.CylinderGeometry(r, r, len, 56, 1, open, 0, Math.PI); g.rotateZ(Math.PI / 2); return g; };
  lidIn.add(new THREE.Mesh(half(R, W, false), wood));
  for (const x of [-0.6, 0.6]) { const m = new THREE.Mesh(half(R + 0.025, 0.17, false), gold); m.position.x = x; lidIn.add(m); }
  for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(R + 0.005, 0.04, 12, 56, Math.PI), gold); t.rotation.y = Math.PI / 2; t.position.x = s * (W / 2 + 0.005); lidIn.add(t); }
  const edge = new THREE.Mesh(new RoundedBoxGeometry(W + 0.06, 0.07, 0.08, 3, 0.03), gold); edge.position.set(0, 0.035, R + 0.005); lidIn.add(edge);
  const edgeB = edge.clone(); edgeB.position.z = -R - 0.005; lidIn.add(edgeB);
  const hasp = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.25, 0.05, 3, 0.02), gold); hasp.position.set(0, -0.06, R + 0.075); lidIn.add(hasp);
  const lidStar = new THREE.Mesh(starG, gold); lidStar.scale.setScalar(1.2); lidStar.position.set(0, R * 0.62, R * 0.78); lidStar.rotation.x = -0.9; lidIn.add(lidStar);

  // лучи из сундука
  const rays = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: raysTex, opacity: 0 })));
  rays.center.set(0.5, 0.02); rays.scale.set(3.4, 3.0, 1); rays.position.set(0, H + 0.02, 0); chest.add(rays);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: glowTex, opacity: 0.3 })));
  halo.scale.set(2.6, 1.5, 1); halo.position.set(0, H + 0.15, 0.1); chest.add(halo);

  // постамент: тень и магический круг
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.75 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; root.add(shadow);
  const circleMat = new THREE.MeshBasicMaterial(add({ map: circOut, color: 0xb59cff, opacity: 0.55 }));
  const circleMat2 = new THREE.MeshBasicMaterial(add({ map: circIn, color: 0xffd98a, opacity: 0.45 }));
  const circle = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), circleMat); circle.rotation.x = -Math.PI / 2; circle.position.y = 0.004; root.add(circle);
  const circle2 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), circleMat2); circle2.rotation.x = -Math.PI / 2; circle2.position.y = 0.006; root.add(circle2);

  // орбита со спутником
  const orbit = new THREE.Group(); orbit.rotation.set(Math.PI / 2 - 0.32, 0.18, 0); orbit.position.y = 0.75; root.add(orbit);
  const ringMat = new THREE.MeshBasicMaterial(add({ color: 0xcdb8ff, opacity: 0.55 }));
  orbit.add(new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.007, 8, 220), ringMat));
  const ring2Mat = new THREE.MeshBasicMaterial(add({ color: 0x8fe6ff, opacity: 0.22 }));
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.004, 6, 220), ring2Mat); orbit.add(ring2);
  const sat = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: starTex, color: 0xffffff, opacity: 1 }))); sat.scale.set(0.34, 0.34, 1); orbit.add(sat);
  const satCore = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); orbit.add(satCore);

  // искры
  const NP = 110, sparks = makeParticles(NP, starTex); chest.add(sparks);
  const P = [];
  const palette = [new THREE.Color(0xffe3a0), new THREE.Color(0xffffff), new THREE.Color(0xd2bfff), new THREE.Color(0x9fe8ff)];
  for (let i = 0; i < NP; i++) P.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, c: palette[0], amb: i >= 80 });
  const NA = 40, motes = makeParticles(NA, starTex); root.add(motes);
  const M = [];
  for (let i = 0; i < NA; i++) { const a = rnd() * TAU, r = 1.4 + rnd() * 1.2; M.push({ x: Math.cos(a) * r, y: 0.2 + rnd() * 2.4, z: Math.sin(a) * r * 0.6, ph: rnd() * TAU, sp: 0.4 + rnd(), s: 0.08 + rnd() * 0.12, c: palette[(rnd() * 4) | 0] }); }
  function spawn(p, burst) {
    p.max = 1.2 + rnd() * 1.6; p.life = p.max;
    p.x = (rnd() - 0.5) * 1.5; p.z = (rnd() - 0.5) * 0.8; p.y = H + 0.1;
    const up = burst ? 1.4 + rnd() * 1.8 : 0.5 + rnd() * 0.8;
    p.vx = (rnd() - 0.5) * (burst ? 1.6 : 0.35); p.vz = (rnd() - 0.5) * (burst ? 1.0 : 0.25); p.vy = up;
    p.s = (burst ? 0.12 : 0.08) + rnd() * 0.14; p.c = palette[(rnd() * 4) | 0];
  }

  // состояние
  const S = { open: 0.1, target: 0.1, hover: false, burstT: 0, nextPeek: 3.5, peekT: 0, mx: 0, my: 0, tmx: 0, tmy: 0, spawnAcc: 0, t: 0, light: false, raf: 0, running: false };
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function resize() {
    const w = container.clientWidth || 400, h = container.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    sparks.material.uniforms.uScale.value = motes.material.uniforms.uScale.value = h * renderer.getPixelRatio() * 0.9;
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  function hitChest(e) {
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, camera);
    return rc.intersectObject(chest, true).some(h => h.object.isMesh);
  }
  const onMove = (e) => {
    const r = cv.getBoundingClientRect();
    S.tmx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 0.9)));
    S.tmy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height * 0.9)));
    const over = !still && e.target === cv && hitChest(e);
    if (over !== S.hover) { S.hover = over; cv.style.cursor = over ? 'pointer' : ''; }
  };
  const onLeave = () => { S.hover = false; cv.style.cursor = ''; };
  const onClick = (e) => { if (!still && hitChest(e)) { S.burstT = 2.2; for (const p of P) if (!p.amb && rnd() < 0.8) spawn(p, true); if (opts.onClick) opts.onClick(); } };
  window.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerleave', onLeave);
  cv.addEventListener('click', onClick);

  const v3 = new THREE.Vector3();
  function update(dt) {
    const t = (S.t += dt);
    // крышка: приоткрыта, иногда приподнимается сама, шире — при наведении и клике
    S.nextPeek -= dt;
    if (S.nextPeek <= 0) { S.peekT = 2.6; S.nextPeek = 7 + rnd() * 4; }
    S.peekT = Math.max(0, S.peekT - dt); S.burstT = Math.max(0, S.burstT - dt);
    S.target = S.burstT > 0 ? 1 : (S.hover ? 0.62 : (S.peekT > 0 ? 0.45 : 0.1 + 0.03 * Math.sin(t * 1.7)));
    S.open += (S.target - S.open) * (1 - Math.exp(-dt * (S.target > S.open ? 5 : 2.6)));
    const o = S.open;
    lid.rotation.x = -o * 1.05;
    // мягкое парение и поворот к курсору
    S.mx += (S.tmx - S.mx) * (1 - Math.exp(-dt * 3)); S.my += (S.tmy - S.my) * (1 - Math.exp(-dt * 3));
    chest.position.y = 0.16 + Math.sin(t * 1.25) * 0.06;
    chest.rotation.y = -0.5 + Math.sin(t * 0.33) * 0.16 + S.mx * 0.42;
    chest.rotation.x = S.my * 0.07; chest.rotation.z = Math.sin(t * 0.9) * 0.012;
    const fl = 0.9 + 0.1 * Math.sin(t * 9.3) * Math.sin(t * 5.1);
    inner.intensity = (0.6 + o * 9) * fl;
    topGlow.material.opacity = (0.35 + o * 0.8) * fl;
    rays.material.opacity = Math.max(0, o - 0.15) * 0.95 * fl;
    rays.scale.set(2.7 + o * 0.6, 1.5 + o * 0.7, 1);
    halo.material.opacity = (0.12 + o * 0.45) * fl;
    gem.emissiveIntensity = 1.3 + Math.sin(t * 2.2) * 0.5;
    gemGlow.material.opacity = 0.55 + Math.sin(t * 2.2) * 0.25;
    shadow.scale.setScalar(1 - (chest.position.y - 0.16) * 0.8); shadow.material.opacity = (S.light ? 0.4 : 0.75) - (chest.position.y - 0.1) * 0.4;
    circle.rotation.z = t * 0.05; circle2.rotation.z = -t * 0.09;
    circleMat.opacity = (S.light ? 0.75 : 0.5) + 0.08 * Math.sin(t * 1.3); circleMat2.opacity = (S.light ? 0.5 : 0.35) + o * 0.25;
    const a = t * 0.55; sat.position.set(Math.cos(a) * 1.62, Math.sin(a) * 1.62, 0); satCore.position.copy(sat.position);
    ring2.rotation.z = -t * 0.12;
    // искры из сундука
    S.spawnAcc += dt * (5 + o * 38);
    const pos = sparks.geometry.attributes.position.array, sz = sparks.geometry.attributes.aSize.array, al = sparks.geometry.attributes.aAlpha.array, col = sparks.geometry.attributes.aColor.array;
    for (let i = 0; i < NP; i++) {
      const p = P[i];
      if (p.life <= 0 && !p.amb && S.spawnAcc >= 1) { S.spawnAcc -= 1; spawn(p, false); }
      if (p.life > 0) {
        p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - dt * 0.6; p.vx *= 1 - dt * 0.8;
        const k = p.life / p.max; al[i] = Math.sin(Math.min(1, k) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 12 + i));
      } else al[i] = 0;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; sz[i] = p.s;
      col[i * 3] = p.c.r; col[i * 3 + 1] = p.c.g; col[i * 3 + 2] = p.c.b;
    }
    if (S.spawnAcc > 3) S.spawnAcc = 3;
    sparks.geometry.attributes.position.needsUpdate = sparks.geometry.attributes.aAlpha.needsUpdate = sparks.geometry.attributes.aSize.needsUpdate = sparks.geometry.attributes.aColor.needsUpdate = true;
    // мерцающие звёздочки вокруг
    const mp = motes.geometry.attributes.position.array, ms = motes.geometry.attributes.aSize.array, ma = motes.geometry.attributes.aAlpha.array, mc = motes.geometry.attributes.aColor.array;
    for (let i = 0; i < NA; i++) {
      const m = M[i]; m.y += dt * 0.08 * m.sp; if (m.y > 2.8) m.y = 0.1;
      mp[i * 3] = m.x + Math.sin(t * 0.3 * m.sp + m.ph) * 0.15; mp[i * 3 + 1] = m.y; mp[i * 3 + 2] = m.z;
      ms[i] = m.s; ma[i] = (S.light ? 0.5 : 0.35) + 0.55 * Math.max(0, Math.sin(t * 1.6 * m.sp + m.ph));
      mc[i * 3] = m.c.r; mc[i * 3 + 1] = m.c.g; mc[i * 3 + 2] = m.c.b;
    }
    motes.geometry.attributes.position.needsUpdate = motes.geometry.attributes.aAlpha.needsUpdate = motes.geometry.attributes.aSize.needsUpdate = motes.geometry.attributes.aColor.needsUpdate = true;
    void v3;
  }

  let last = performance.now(), minGap = soft ? 1000 / 24 : 0, slowN = 0, slowSum = 0;
  function frame(now) {
    S.raf = 0;
    if (now - last >= minGap - 1) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t0 = performance.now();
      update(dt);
      renderer.render(scene, camera);
      // если кадры тяжёлые — снижаем чёткость, потом частоту кадров
      slowSum += performance.now() - t0; if (++slowN >= 60) {
        const avg = slowSum / slowN; slowN = 0; slowSum = 0;
        if (avg > 14 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); resize(); }
        else if (avg > 20) minGap = Math.min(1000 / 15, Math.max(minGap, 1000 / 30) * 1.5);
      }
    }
    if (S.running) S.raf = requestAnimationFrame(frame);
  }
  // без видеокарты или с отключённой анимацией — красивый неподвижный кадр
  let still = reduce || soft;
  function start() { if (S.running || still) return; S.running = true; last = performance.now(); S.raf = requestAnimationFrame(frame); }
  function stop() { S.running = false; if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
  const onVis = () => { if (document.hidden) stop(); else start(); };
  document.addEventListener('visibilitychange', onVis);
  // первый кадр сразу (и единственный — если анимации нет)
  if (still) { S.peekT = 99; S.nextPeek = 1e9; }
  for (let i = 0; i < 40; i++) update(1 / 30);
  renderer.render(scene, camera);
  start();

  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); if (opts.onLost) opts.onLost(); });

  return {
    canvas: cv,
    setLight(on) {
      S.light = !!on;
      const b = on ? THREE.NormalBlending : THREE.AdditiveBlending;
      for (const m of [circleMat, circleMat2, ringMat, ring2Mat]) { m.blending = b; m.needsUpdate = true; }
      circleMat.color.set(on ? 0x7a5cf0 : 0xb59cff); circleMat2.color.set(on ? 0xd08a1a : 0xffd98a);
      ringMat.color.set(on ? 0x7a5cf0 : 0xcdb8ff); ring2Mat.color.set(on ? 0x3aa5d8 : 0x8fe6ff);
      renderer.toneMappingExposure = on ? 1.0 : 1.08;
      if (!S.running) renderer.render(scene, camera);
    },
    animate() { still = false; minGap = 0; S.peekT = 0; S.nextPeek = 2; start(); },
    burst() { S.burstT = 2.2; for (const p of P) if (!p.amb && rnd() < 0.8) spawn(p, true); },
    state: S,
    destroy() {
      stop(); ro.disconnect(); window.removeEventListener('pointermove', onMove); document.removeEventListener('visibilitychange', onVis);
      renderer.dispose(); cv.remove();
    },
  };
}
