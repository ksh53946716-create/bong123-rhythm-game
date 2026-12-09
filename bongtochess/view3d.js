// ───────── 3D 장면: 보드 · 캐릭터 · 전투 연출 · 끌어서 배치 ─────────
import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } from './lib/three-addons.min.js';

const S3 = Math.sqrt(3), INK = 0x2a2135;
const BENCH_Z = 7.55, BENCH_GAP = 1.42;
const hexPos = (r, c) => new THREE.Vector3((c + 0.5 * (r & 1) - 3.25) * S3, 0, (r - 3.5) * 1.5);
const benchPos = i => new THREE.Vector3((i - 4) * BENCH_GAP, 0, BENCH_Z);
const locPos = loc => { if (loc.t === 'n') return benchPos(loc.i); const [r, c] = loc.k.split(',').map(Number); return hexPos(r, c); };
const CHAR = 1.32, STAR_SCALE = [0, 1, 1.13, 1.27].map(v => v * CHAR);

// ───── 렌더러 · 카메라 ─────
const PHONE = matchMedia('(hover: none) and (pointer: coarse)').matches;
const canvas = document.getElementById('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(PHONE ? 1.75 : 2, window.devicePixelRatio || 1);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 300);
const windU = { value: 0 };           // 잔디 흔들림 시간
let arenaAnim = [];                    // 전투장 스킨별 움직이는 장식

// 후처리: 멀티샘플 HDR 렌더 → 은은한 빛 번짐 → 색감·비네트 → 톤매핑
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: PHONE ? 2 : 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.5, 1.0);
composer.addPass(bloom);
const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.34 }, uSat: { value: 1.1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb *= mix(vec3(0.96, 0.98, 1.06), vec3(1.05, 1.0, 0.94), smoothstep(0.0, 0.6, l));
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.85);
      c.rgb *= 1.0 - uVig * smoothstep(0.32, 0.78, length(d) * 1.3);
      gl_FragColor = c;
    }`,
});
composer.addPass(gradePass);
composer.addPass(new OutputPass());

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function speckle(g, w, h, n, cols, smin, smax, R) {
  for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(R() * cols.length)]; const s = smin + R() * (smax - smin); g.globalAlpha = 0.15 + R() * 0.35; g.fillRect(R() * w, R() * h, s, s); }
  g.globalAlpha = 1;
}
scene.background = canvasTex(4, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#5f8fc4'); gr.addColorStop(0.55, '#f3c9a0'); gr.addColorStop(1, '#f7dcc0');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
scene.fog = new THREE.Fog(0xe9cfb4, 40, 110);

// 하늘 빛 반사(환경광): 하늘·지평선·땅 색과 해를 그린 360° 그림을 반사광으로 사용
function envFor(r) {
  const t = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#3a69a8'); gr.addColorStop(0.38, '#9fc0e4'); gr.addColorStop(0.49, '#f8e0c4');
    gr.addColorStop(0.53, '#a39a72'); gr.addColorStop(0.7, '#5f7040'); gr.addColorStop(1, '#3d4a2a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const sx = w * 0.62, sy = h * 0.22, sg = g.createRadialGradient(sx, sy, 0, sx, sy, 70);
    sg.addColorStop(0, 'rgba(255,252,240,1)'); sg.addColorStop(0.2, 'rgba(255,236,200,.85)'); sg.addColorStop(1, 'rgba(255,220,170,0)');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = (i * 61 + 30) % w, y = h * (0.16 + (i % 3) * 0.07), cg = g.createRadialGradient(x, y, 0, x, y, 40); cg.addColorStop(0, 'rgba(255,255,255,.55)'); cg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = cg; g.fillRect(x - 40, y - 40, 80, 80); }
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(r), env = pm.fromEquirectangular(t).texture;
  pm.dispose(); t.dispose(); return env;
}
scene.environment = envFor(renderer); scene.environmentIntensity = 0.62;

function addLights(sc, shadows) {
  sc.add(new THREE.HemisphereLight(0xdcecff, 0x6b5a3e, 0.8));
  const sun = new THREE.DirectionalLight(0xffdcae, 2.9);
  sun.position.set(-10, 15, 7);
  if (shadows) {
    sun.castShadow = true; sun.shadow.mapSize.setScalar(PHONE ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025;
  }
  sc.add(sun);
  const fill = new THREE.DirectionalLight(0x9cc2ff, 0.5); fill.position.set(9, 7, -9); sc.add(fill);
  // 뒤에서 비추는 테두리 빛: 캐릭터 윤곽이 또렷하게
  const rim = new THREE.DirectionalLight(0xcfe2ff, 1.7); rim.position.set(3, 6, -14); sc.add(rim);
}
addLights(scene, true);

// 재질 (이름은 예전 그대로 toon — 실제로는 입체 PBR 재질)
const toon = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o });
// 캐릭터용: 코팅된 비닐 피규어 느낌
const vinyl = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3, ...o });
// 효과용 텍스처: 둥근 빛 · 고리 · 발밑 그림자
const softDot = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const ringTex = canvasTex(256, 256, (g, w) => { const c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(0.74, 'rgba(255,255,255,.95)'); gr.addColorStop(0.84, 'rgba(255,255,255,1)'); gr.addColorStop(0.92, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const blobTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(20,14,10,.62)'); gr.addColorStop(0.45, 'rgba(20,14,10,.3)'); gr.addColorStop(1, 'rgba(20,14,10,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const GC = new Map();
const geo = (k, f) => { if (!GC.has(k)) GC.set(k, f()); return GC.get(k); };
function part(parent, g, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m);
  return m;
}

// ───── 경기장 스킨 ─────
// 새 경기장은 ARENA_SKINS에 build 함수를 하나 더 추가하면 돼요. (지금은 '학교 운동장' 하나)
const AR = { x0: -8.8, x1: 8.8, z0: -9.4, z1: 10.6 };
const ARENA_SKINS = { schoolyard: { name: '학교 운동장', build: buildSchoolyard } };
let arenaRoot = null;
function setArena(id) {
  arenaAnim = [];
  if (arenaRoot) scene.remove(arenaRoot);
  arenaRoot = new THREE.Group(); scene.add(arenaRoot);
  const realAdd = scene.add.bind(scene);
  scene.add = (...o) => { arenaRoot.add(...o); return scene; };   // 스킨이 만든 물체를 한 묶음으로
  try { (ARENA_SKINS[id] || ARENA_SKINS.schoolyard).build(); } finally { scene.add = realAdd; }
}
function buildSchoolyard() {
  const R = rand(11);
  // 바깥 잔디
  const grassTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6f9a45'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 2600, ['#5d8a39', '#86b055', '#4f7a31', '#9cc067'], 1, 4, R);
  }, [40, 40]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), toon('#ffffff', { map: grassTex, roughness: 1, bumpMap: grassTex, bumpScale: 2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true; scene.add(ground);
  // 운동장 받침 + 흙 바닥
  const W = AR.x1 - AR.x0, D = AR.z1 - AR.z0, cz = (AR.z0 + AR.z1) / 2;
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.7, D + 1.4), toon('#b7ada0', { roughness: 0.9 }));
  base.position.set(0, -0.47, cz); base.receiveShadow = true; scene.add(base);
  const floorTex = canvasTex(1024, 1164, (g, w, h) => {
    g.fillStyle = '#c99d68'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = R() * w, y = R() * h, r = 40 + R() * 160; const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = R() > 0.5 ? '160,112,64' : '222,184,132'; gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    speckle(g, w, h, 16000, ['#a87a48', '#e0bd8c', '#8f6538', '#f0d3a6'], 1, 3, R);
    // 트랙 선
    g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = 7;
    const rr = (x, y, ww, hh, r) => { g.beginPath(); g.roundRect(x, y, ww, hh, r); g.stroke(); };
    rr(22, 22, w - 44, h - 44, 120); g.lineWidth = 4; rr(48, 48, w - 96, h - 96, 96);
    // 가운데 원 · 중앙선
    const sy = h * (9.4 / 20); g.lineWidth = 5; g.beginPath(); g.moveTo(48, sy); g.lineTo(w - 48, sy); g.stroke();
    g.beginPath(); g.arc(w / 2, sy, 92, 0, Math.PI * 2); g.stroke();
    // 분필 글씨
    g.save(); g.translate(w / 2, h * 0.085); g.fillStyle = 'rgba(255,255,255,.22)'; g.font = '128px "Black Han Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('봉토체스', 0, 0); g.restore();
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#ffffff', { map: floorTex, roughness: 0.95, bumpMap: floorTex, bumpScale: 3 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.119, cz); floor.receiveShadow = true; scene.add(floor);
  // 연석
  const curbM = toon('#e9e2d6', { roughness: 0.85 });
  for (const [x, z, w2, d2] of [[0, AR.z0 - 0.5, W + 1.4, 0.4], [0, AR.z1 + 0.5, W + 1.4, 0.4], [AR.x0 - 0.5, cz, 0.4, D + 1.4], [AR.x1 + 0.5, cz, 0.4, D + 1.4]]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(w2, 0.3, d2), curbM); c.position.set(x, 0.0, z); c.castShadow = c.receiveShadow = true; scene.add(c);
  }
  // 육각 칸: 모서리를 둥글린 고무 타일 (내 쪽 파랑, 상대 쪽 주황)
  const hexShape = new THREE.Shape();
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, x = Math.sin(a) * 0.82, y = Math.cos(a) * 0.82; if (k) hexShape.lineTo(x, y); else hexShape.moveTo(x, y); }
  hexShape.closePath();
  const tileG = new THREE.ExtrudeGeometry(hexShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.075, bevelSegments: 3, curveSegments: 1 });
  tileG.rotateX(-Math.PI / 2); tileG.translate(0, -0.095, 0);
  const rubberTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, ['#ffffff', '#8f8f8f', '#b8b8b8', '#f4f4f4', '#6f6f6f'], 1, 3, R); }, [0.9, 0.9]);
  const tiles = new THREE.InstancedMesh(tileG, new THREE.MeshStandardMaterial({ color: 0xffffff, map: rubberTex, roughness: 0.78, bumpMap: rubberTex, bumpScale: 1.4 }), 56);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) {
    const p = hexPos(r, c), i = r * 7 + c;
    m4.makeTranslation(p.x, 0, p.z); tiles.setMatrixAt(i, m4);
    const mine = r >= 4, alt = (r + c) & 1;
    col.set(mine ? (alt ? '#78acc6' : '#86b8d0') : (alt ? '#d69a7c' : '#dfa88b')).offsetHSL(0, 0, (R() - 0.5) * 0.05);
    tiles.setColorAt(i, col);
  }
  tiles.receiveShadow = true; scene.add(tiles);
  // 대기석: 나무 벤치 + 고무 매트
  const woodTex = canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#a8703f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(${R() > 0.5 ? '90,52,24' : '200,140,90'},${0.08 + R() * 0.12})`; g.fillRect(0, y, w, 1 + R() * 2); }
    g.fillStyle = 'rgba(60,35,15,.5)'; for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 2, h);
  });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.22, 1.75), toon('#ffffff', { map: woodTex, roughness: 0.8 }));
  bench.position.set(0, -0.15, BENCH_Z); bench.receiveShadow = bench.castShadow = true; scene.add(bench);
  const matM = toon('#2f5b52', { roughness: 0.95 }), matEdge = toon('#e9e2d6');
  for (let i = 0; i < 9; i++) {
    const e = new THREE.Mesh(geo('matE', () => new THREE.BoxGeometry(1.26, 0.05, 1.26)), matEdge); e.position.copy(benchPos(i)).setY(-0.025); e.receiveShadow = true; scene.add(e);
    const m = new THREE.Mesh(geo('mat', () => new THREE.BoxGeometry(1.16, 0.06, 1.16)), matM); m.position.copy(benchPos(i)).setY(-0.015); m.receiveShadow = true; scene.add(m);
  }
  // 뒷 담장(벽돌)
  const brickTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#8f8a82'; g.fillRect(0, 0, w, h);
    const bh = 16, bw = 48;
    for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < w; x += bw) {
      const t = R(); g.fillStyle = `rgb(${150 + t * 40 | 0},${70 + t * 25 | 0},${52 + t * 20 | 0})`; g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    }
  }, [6, 1]);
  const wallM = toon('#ffffff', { map: brickTex, roughness: 0.9 }), capM = toon('#e3dbcf');
  const wall = (x, z, len, rotY) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(len, 1.5, 0.55), wallM); w2.position.y = 0.45; w2.castShadow = w2.receiveShadow = true; g.add(w2);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.1, 0.14, 0.7), capM); cap.position.y = 1.25; cap.castShadow = true; g.add(cap);
  };
  wall(0, AR.z0 - 1.6, W + 3.4, 0);
  wall(AR.x0 - 1.6, -4.6, 10.5, Math.PI / 2); wall(AR.x1 + 1.6, -4.6, 10.5, Math.PI / 2);
  // 옆 철제 펜스
  const railM = toon('#e8eef2', { metalness: 0.4, roughness: 0.4 });
  for (const sx of [-1, 1]) {
    const x = sx * (AR.x1 + 1.6);
    for (let z = 1; z <= 11; z += 2.5) part(scene, geo('post', () => new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8)), railM, x, 0.3, z);
    for (const y of [0.45, 0.85]) { const rl = part(scene, geo('rail', () => new THREE.CylinderGeometry(0.04, 0.04, 10, 8)), railM, x, y, 6); rl.rotation.x = Math.PI / 2; }
  }
  // 가로등
  const poleM = toon('#3a4150', { metalness: 0.5, roughness: 0.4 });
  const glowTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,230,170,1)'); gr.addColorStop(0.3, 'rgba(255,200,120,.45)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const lamp = (x, z, light) => {
    part(scene, geo('lpole', () => new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8)), poleM, x, 1.2, z);
    part(scene, geo('lhead', () => new THREE.CylinderGeometry(0.3, 0.2, 0.28, 8)), poleM, x, 3.05, z);
    part(scene, geo('lbulb', () => new THREE.SphereGeometry(0.17, 12, 8)), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }), x, 2.88, z);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.position.set(x, 2.88, z); sp.scale.setScalar(2.4); scene.add(sp);
    if (light) { const pl = new THREE.PointLight(0xffc98a, 14, 12, 1.6); pl.position.set(x, 2.6, z); scene.add(pl); }
  };
  lamp(AR.x0 - 1.4, AR.z0 - 1.4, true); lamp(AR.x1 + 1.4, AR.z0 - 1.4, true);
  // 학교 건물
  const schoolTex = canvasTex(1024, 320, (g, w, h) => {
    g.fillStyle = '#efe3cf'; g.fillRect(0, 0, w, h);
    for (let fl = 0; fl < 3; fl++) for (let i = 0; i < 16; i++) {
      if (fl < 1 && i >= 7 && i <= 8) continue;
      const x = 18 + i * 63, y = 30 + fl * 96;
      g.fillStyle = '#7d6a55'; g.fillRect(x - 3, y - 3, 50, 62);
      const gr = g.createLinearGradient(x, y, x + 44, y + 56); gr.addColorStop(0, '#9fc8e8'); gr.addColorStop(0.6, '#5f86ad'); gr.addColorStop(1, '#f6d9b0');
      g.fillStyle = gr; g.fillRect(x, y, 44, 56); g.fillStyle = '#7d6a55'; g.fillRect(x + 21, y, 3, 56);
    }
    g.fillStyle = '#6a3f2a'; g.fillRect(w / 2 - 70, h - 110, 140, 110);
    g.fillStyle = '#2f3a4a'; g.font = '36px "Black Han Sans", sans-serif'; g.textAlign = 'center'; g.fillText('봉토고등학교', w / 2, h - 122);
  });
  const school = new THREE.Mesh(new THREE.BoxGeometry(36, 9.5, 6), [toon('#d9cbb4'), toon('#d9cbb4'), toon('#8b5a43'), toon('#8b5a43'), toon('#ffffff', { map: schoolTex }), toon('#d9cbb4')]);
  school.position.set(0, 4.1, -23); scene.add(school);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(37, 0.6, 7), toon('#7b4a3a')); roof.position.set(0, 9.1, -23); scene.add(roof);
  const clock = part(scene, new THREE.CylinderGeometry(1, 1, 0.2, 24), toon('#fbfaf5'), 0, 7.6, -19.9); clock.rotation.x = Math.PI / 2;
  // 축구 골대
  const goalM = toon('#ffffff', { roughness: 0.4 });
  const netTex = canvasTex(64, 64, (g, w, h) => { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; for (let i = 0; i <= w; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }, [6, 2]);
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 13.2, -0.6, 2); g.rotation.y = sx * Math.PI / 2; scene.add(g);
    for (const x of [-1.8, 1.8]) part(g, geo('gpost', () => new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8)), goalM, x, 0.95, 0);
    part(g, geo('gbar', () => new THREE.CylinderGeometry(0.07, 0.07, 3.6, 8)), goalM, 0, 1.9, 0).rotation.z = Math.PI / 2;
    const net = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.9), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    net.position.set(0, 0.95, -0.9); net.rotation.x = 0.35; g.add(net);
  }
  // 나무 · 덤불 · 소품
  const trunkM = toon('#6e4a2e'), leafMs = ['#4f8a3a', '#5f9c45', '#3f7a33', '#73a64c'].map(c => toon(c, { flatShading: true, roughness: 0.9 }));
  const tree = (x, z, s) => {
    const g = new THREE.Group(); g.position.set(x, -0.62, z); g.scale.setScalar(s); g.rotation.y = R() * 6; scene.add(g);
    part(g, geo('trunk', () => new THREE.CylinderGeometry(0.18, 0.26, 1.6, 7)), trunkM, 0, 0.8, 0);
    const lm = leafMs[Math.floor(R() * 4)];
    for (const [px, py, pz, r] of [[0, 2.2, 0, 1.15], [0.6, 2.7, 0.2, 0.85], [-0.55, 2.6, -0.2, 0.9], [0.1, 3.2, -0.1, 0.75]]) part(g, geo('leaf' + r, () => new THREE.IcosahedronGeometry(r, 1)), lm, px, py, pz);
  };
  const spots = [[-15, -12], [-17, -5], [-16, 3], [-18, 10], [15, -12.5], [17, -5.5], [16.5, 3.5], [18, 10.5], [-12, -16], [-6, -17], [6, -16.5], [12, -16], [-21, -9], [21, -8], [-20, 15], [20, 15]];
  for (const [x, z] of spots) tree(x + (R() - 0.5) * 2, z + (R() - 0.5) * 2, 0.9 + R() * 0.5);
  const bushM = toon('#4e8a3c', { flatShading: true, roughness: 0.9 });
  for (let i = 0; i < 18; i++) { const sx = R() > 0.5 ? 1 : -1, b = part(scene, geo('bush', () => new THREE.IcosahedronGeometry(0.7, 1)), bushM, sx * (11.3 + R() * 2.5), -0.4, -10 + R() * 22); b.scale.set(1 + R(), 0.6 + R() * 0.4, 1 + R()); }
  const coneM = toon('#ff7a2f'), coneW = toon('#ffffff');
  for (const [x, z] of [[-10.4, 9.6], [-10.9, 10.4], [10.6, 9.9]]) { part(scene, geo('cone', () => new THREE.ConeGeometry(0.25, 0.7, 12)), coneM, x, -0.27, z); part(scene, geo('coneband', () => new THREE.CylinderGeometry(0.16, 0.19, 0.1, 12)), coneW, x, -0.25, z); }
  const ballTex = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#e8762c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3b1f0e'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); });
  part(scene, new THREE.SphereGeometry(0.3, 20, 14), toon('#ffffff', { map: ballTex }), 11.2, -0.32, 8.6);
  // 바람에 흔들리는 풀 (한 포기 = 풀잎 5장)
  const bladePos = [], bladeCol = [], bladeNrm = [], gBase = new THREE.Color('#3f6f2a'), gTip = new THREE.Color('#b9d46a');
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2 + R(), h = 0.28 + R() * 0.3, lean = 0.08 + R() * 0.12, ox = Math.cos(a) * 0.07, oz = Math.sin(a) * 0.07, wx = -Math.sin(a) * 0.035, wz = Math.cos(a) * 0.035;
    bladePos.push(ox - wx, 0, oz - wz, ox + wx, 0, oz + wz, ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
    bladeCol.push(gBase.r, gBase.g, gBase.b, gBase.r, gBase.g, gBase.b, gTip.r, gTip.g, gTip.b);
    for (let v = 0; v < 3; v++) bladeNrm.push(0, 1, 0);
  }
  const tuftG = new THREE.BufferGeometry();
  tuftG.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
  tuftG.setAttribute('normal', new THREE.Float32BufferAttribute(bladeNrm, 3));
  tuftG.setAttribute('color', new THREE.Float32BufferAttribute(bladeCol, 3));
  const grassM = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
  grassM.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(uTime * 1.6 + wp.x * 0.45 + wp.z * 0.3) * 0.6 + sin(uTime * 2.9 + wp.x * 1.7 + wp.z) * 0.25;
      transformed.x += sway * 0.22 * position.y; transformed.z += sway * 0.08 * position.y;`);
  };
  const inArena = (x, z) => x > AR.x0 - 2.6 && x < AR.x1 + 2.6 && z > AR.z0 - 2.9 && z < AR.z1 + 2.0;
  const NG = PHONE ? 2600 : 6500, grass = new THREE.InstancedMesh(tuftG, grassM, NG), q = new THREE.Quaternion(), sc3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), gp = new THREE.Vector3(), gm = new THREE.Matrix4();
  for (let i = 0; i < NG; i++) {
    let x, z; do { x = (R() - 0.5) * 54; z = -19 + R() * 44; } while (inArena(x, z));
    q.setFromAxisAngle(up, R() * 6.28); sc3.setScalar(0.7 + R() * 0.8); gp.set(x, -0.62, z);
    grass.setMatrixAt(i, gm.compose(gp, q, sc3));
  }
  grass.receiveShadow = true; scene.add(grass);
  // 들꽃
  const NF = PHONE ? 120 : 260, flowers = new THREE.InstancedMesh(geo('flower', () => new THREE.IcosahedronGeometry(0.07, 0)), toon('#ffffff', { roughness: 0.6 }), NF);
  const fcols = ['#ffffff', '#ffe27a', '#ffb3c7', '#c9b8ff'];
  for (let i = 0; i < NF; i++) {
    let x, z; do { x = (R() - 0.5) * 50; z = -18 + R() * 42; } while (inArena(x, z));
    gp.set(x, -0.62 + 0.25 + R() * 0.15, z); q.identity(); sc3.setScalar(0.8 + R() * 0.7);
    flowers.setMatrixAt(i, gm.compose(gp, q, sc3)); flowers.setColorAt(i, col.set(fcols[Math.floor(R() * fcols.length)]));
  }
  scene.add(flowers);
  // 햇빛에 반짝이며 떠다니는 꽃가루
  const NM = PHONE ? 50 : 110, mp = new Float32Array(NM * 3), seeds = [];
  for (let i = 0; i < NM; i++) seeds.push([(R() - 0.5) * 22, R() * 4, -10 + R() * 22, R() * 6.28, 0.2 + R() * 0.4]);
  const motesG = new THREE.BufferGeometry(); motesG.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(motesG, new THREE.PointsMaterial({ map: softDot, color: 0xfff0c0, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false; scene.add(motes);
  arenaAnim.push(t => {
    for (let i = 0; i < NM; i++) {
      const [x, y, z, ph, sp] = seeds[i], yy = (y + t * sp * 0.35) % 4.2;
      mp[i * 3] = x + Math.sin(t * 0.4 + ph) * 0.8; mp[i * 3 + 1] = 0.2 + yy; mp[i * 3 + 2] = z + Math.cos(t * 0.3 + ph) * 0.6;
    }
    motesG.attributes.position.needsUpdate = true;
  });
}
let savedArena = null; try { savedArena = localStorage.getItem('bongto_arena'); } catch (e) {}
setArena(savedArena || 'schoolyard');

// 놓을 자리 표시
const hlHex = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 6), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75 }));
const hlSq = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 1.2), hlHex.material);
hlHex.visible = hlSq.visible = false; scene.add(hlHex, hlSq);

// ───── 캐릭터 만들기 ─────
function hairParts(L, head, m, hat) {
  const cap = (th) => geo('cap' + th, () => new THREE.SphereGeometry(0.4, 40, 22, 0, Math.PI * 2, 0, Math.PI * th));
  const back = (th, ps = Math.PI, pl = Math.PI, r = 0.405) => geo(`bk${th}_${ps.toFixed(2)}_${pl.toFixed(2)}_${r}`, () => new THREE.SphereGeometry(r, 36, 22, ps, pl, 0, Math.PI * th));
  const add = (g, x = 0, y = 0, z = 0, mat = m) => part(head, g, mat, x, y, z);
  const spike = (dir, len = 0.3) => {
    const s = add(geo('spike', () => new THREE.ConeGeometry(0.11, 0.32, 6)));
    const d = new THREE.Vector3(...dir).normalize(); s.position.copy(d.clone().multiplyScalar(0.36)); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); s.scale.y = len / 0.3;
  };
  switch (L.hair) {
    case 'buzz': add(cap(0.4), 0, 0.01, -0.01).scale.setScalar(0.97); add(back(0.62)).scale.setScalar(0.97); break;
    case 'short': add(cap(0.42), 0, 0.02, 0); add(back(0.7)); break;
    case 'spiky':
      add(cap(0.42), 0, 0.02, 0); add(back(0.68));
      for (const d of [[0, 1, 0.2], [0.5, 0.9, 0.1], [-0.5, 0.9, 0.1], [0.3, 0.7, -0.6], [-0.3, 0.7, -0.6], [0, 0.6, -0.9], [0.75, 0.55, -0.2], [-0.75, 0.55, -0.2]]) spike(d);
      break;
    case 'bob': add(cap(0.42), 0, 0.02, 0); add(back(0.8, Math.PI * 0.72, Math.PI * 1.56, 0.42)); break;
    case 'long':
      add(cap(0.42), 0, 0.02, 0); add(back(0.8, Math.PI * 0.75, Math.PI * 1.5, 0.42));
      add(geo('longback', () => new THREE.CapsuleGeometry(0.24, 0.42, 4, 12)), 0, -0.36, -0.2).scale.set(1.25, 1, 0.65); break;
    case 'pony':
      add(cap(0.42), 0, 0.02, 0); add(back(0.7));
      add(geo('ponyball', () => new THREE.SphereGeometry(0.13, 12, 10)), 0, 0.08, -0.43);
      add(geo('ponytail', () => new THREE.CapsuleGeometry(0.1, 0.3, 4, 8)), 0, -0.2, -0.5).rotation.x = 0.35; break;
    case 'twin':
      add(cap(0.42), 0, 0.02, 0); add(back(0.72));
      for (const s of [-1, 1]) { const t = add(geo('twintail', () => new THREE.CapsuleGeometry(0.11, 0.32, 4, 8)), s * 0.43, -0.16, -0.1); t.rotation.z = s * 0.25; }
      break;
    case 'curly':
      add(cap(0.4), 0, 0.02, 0); add(back(0.66));
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, y = 0.22 + (i % 2) * 0.1; add(geo('curl', () => new THREE.SphereGeometry(0.12, 12, 10)), Math.cos(a) * 0.3, y, Math.sin(a) * 0.3 - 0.02); }
      add(geo('curl', () => new THREE.SphereGeometry(0.12, 12, 10)), 0, 0.38, 0); break;
    case 'beanie':
      add(back(0.66)); add(cap(0.5), 0, 0.03, 0, hat).scale.setScalar(1.04);
      add(geo('band', () => new THREE.TorusGeometry(0.4, 0.06, 6, 24)), 0, 0.06, 0, hat).rotation.x = Math.PI / 2;
      add(geo('pom', () => new THREE.SphereGeometry(0.11, 10, 8)), 0, 0.47, 0, toon('#ffffff')); break;
    case 'capHat':
      add(back(0.66)); add(cap(0.48), 0, 0.04, 0, hat).scale.setScalar(1.03);
      add(geo('brim', () => new THREE.CylinderGeometry(0.28, 0.28, 0.035, 20)), 0, 0.09, 0.33, hat).scale.set(1, 1, 0.85); break;
    case 'hood':
      add(geo('hood', () => new THREE.SphereGeometry(0.46, 22, 14, Math.PI * 0.62, Math.PI * 1.76, 0, Math.PI * 0.8)), 0, 0.02, -0.01, hat);
      add(cap(0.36), 0, 0.03, 0.01); break;
  }
}
function accessory(kind, head, M, L) {
  const dark = M('#2a2135'), c = L.accColor || '#2a2135';
  switch (kind) {
    case 'glasses':
      for (const s of [-1, 1]) part(head, geo('lens', () => new THREE.TorusGeometry(0.085, 0.016, 6, 16)), dark, s * 0.13, 0.0, 0.355);
      part(head, geo('bridge', () => new THREE.BoxGeometry(0.07, 0.016, 0.016)), dark, 0, 0.01, 0.37); break;
    case 'sunglasses':
      for (const s of [-1, 1]) part(head, geo('shade', () => new THREE.BoxGeometry(0.16, 0.09, 0.03)), dark, s * 0.13, 0.01, 0.36);
      part(head, geo('bridge', () => new THREE.BoxGeometry(0.07, 0.016, 0.016)), dark, 0, 0.02, 0.37); break;
    case 'headband': part(head, geo('hband', () => new THREE.TorusGeometry(0.39, 0.04, 6, 26)), M(c), 0, 0.16, 0).rotation.x = Math.PI / 2 - 0.12; break;
    case 'headphones': {
      const arc = part(head, geo('hpArc', () => new THREE.TorusGeometry(0.43, 0.035, 6, 18, Math.PI)), M(c), 0, 0.02, 0); arc.rotation.y = 0;
      for (const s of [-1, 1]) part(head, geo('cup', () => new THREE.CylinderGeometry(0.11, 0.11, 0.09, 14)), M(c), s * 0.42, 0.0, 0).rotation.z = Math.PI / 2;
      break;
    }
    case 'mask': part(head, geo('mask', () => new THREE.CylinderGeometry(0.32, 0.36, 0.17, 18)), M(c), 0, -0.25, 0.02); break;
  }
}
function propParts(kind, hR, hL, M, accent) {
  const c = new THREE.Group(); c.rotation.x = 1.25; hR.add(c);
  const metal = M('#dfe6ee'), wood = M('#8a5a36');
  switch (kind) {
    case 'shield': {
      const s = part(hL, geo('shield', () => new THREE.CylinderGeometry(0.27, 0.27, 0.06, 20)), M(accent), -0.04, 0.02, 0.13, 0.08);
      s.rotation.x = Math.PI / 2; part(s, geo('boss', () => new THREE.SphereGeometry(0.08, 10, 8)), metal, 0, 0.04, 0); break;
    }
    case 'sword':
      part(c, geo('blade', () => new THREE.BoxGeometry(0.07, 0.62, 0.025)), metal, 0, 0.42, 0, 0.08);
      part(c, geo('guard', () => new THREE.BoxGeometry(0.24, 0.05, 0.07)), M(accent), 0, 0.1, 0);
      part(c, geo('grip', () => new THREE.CylinderGeometry(0.03, 0.03, 0.15, 6)), wood, 0, 0.01, 0); break;
    case 'bat': part(c, geo('bat', () => new THREE.CylinderGeometry(0.075, 0.035, 0.7, 10)), M('#c98b4f'), 0, 0.3, 0, 0.08); break;
    case 'dagger':
      part(c, geo('dblade', () => new THREE.BoxGeometry(0.05, 0.28, 0.018)), metal, 0, 0.2, 0, 0.1);
      part(c, geo('grip', () => new THREE.CylinderGeometry(0.03, 0.03, 0.15, 6)), wood, 0, 0.02, 0); break;
    case 'bow': {
      const g = new THREE.Group(); g.position.set(0, 0, 0.08); g.rotation.y = -Math.PI / 2; hL.add(g);
      part(g, geo('bow', () => new THREE.TorusGeometry(0.34, 0.025, 6, 18, Math.PI)), wood).rotation.z = -Math.PI / 2;
      part(g, geo('string', () => new THREE.CylinderGeometry(0.006, 0.006, 0.68, 4)), M('#ffffff')); break;
    }
    case 'book':
      part(c, geo('book', () => new THREE.BoxGeometry(0.26, 0.32, 0.08)), M(accent), 0, 0.08, 0.05, 0.08);
      part(c, geo('pages', () => new THREE.BoxGeometry(0.22, 0.3, 0.085)), M('#fffaf0'), 0.03, 0.08, 0.05); break;
    case 'megaphone': {
      const mg = part(c, geo('mega', () => new THREE.ConeGeometry(0.15, 0.36, 14, 1, true)), M('#ff6b4a'), 0, 0.24, 0);
      mg.material = toon('#ff6b4a', { side: THREE.DoubleSide }); mg.rotation.x = Math.PI; break;
    }
    case 'wand':
      part(c, geo('stick', () => new THREE.CylinderGeometry(0.022, 0.022, 0.45, 6)), M('#fff3c4'), 0, 0.2, 0);
      part(c, geo('star', () => new THREE.OctahedronGeometry(0.11)), M('#ffd447'), 0, 0.46, 0, 0.1); break;
    case 'drumstick':
      part(c, geo('bone', () => new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6)), M('#fff7e6'), 0, 0.04, 0);
      part(c, geo('meat', () => new THREE.SphereGeometry(0.14, 12, 10)), M('#c46a32'), 0, 0.25, 0, 0.08).scale.set(1, 1.3, 1); break;
  }
}
function makeHuman(def) {
  const L = def.look, mats = [];
  const M = c => { const m = vinyl(c); mats.push(m); return m; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skin = M(L.skin); skin.roughness = 0.55; skin.clearcoat = 0.2; skin.sheen = 0.4; skin.sheenColor.set('#ffd9c8');
  const outfit = M(TRAITS[def.traits[0]].color), accentC = TRAITS[def.traits[1]].color;
  const pants = M('#3b3f5c'), hairM = M(L.hairColor), hat = M(L.hatColor || L.hairColor), dark = M('#2a2135'), white = M('#ffffff');
  hairM.roughness = 0.32; hairM.clearcoat = 0.8; pants.roughness = 0.7; pants.clearcoat = 0.1;
  const eyeM = M('#1d1726'); eyeM.roughness = 0.05; eyeM.clearcoat = 1;
  const legG = geo('leg', () => new THREE.CapsuleGeometry(0.1, 0.16, 6, 14));
  const legL = part(body, legG, pants, -0.12, 0.2, 0, 0.09), legR = part(body, legG, pants, 0.12, 0.2, 0, 0.09);
  for (const lg of [legL, legR]) part(lg, geo('shoe', () => new THREE.SphereGeometry(0.11, 16, 12)), dark, 0, -0.13, 0.04).scale.set(1, 0.6, 1.4);
  part(body, geo('torso', () => new THREE.CapsuleGeometry(0.27, 0.2, 10, 24)), outfit, 0, 0.6, 0, 0.06);
  part(body, geo('belt', () => new THREE.CylinderGeometry(0.285, 0.285, 0.07, 28)), M(accentC), 0, 0.47, 0);
  part(body, geo('collar', () => new THREE.TorusGeometry(0.17, 0.04, 10, 28)), M('#fffaf0'), 0, 0.84, 0.02).rotation.x = Math.PI / 2;
  const arm = side => {
    const g = new THREE.Group(); g.position.set(side * 0.34, 0.8, 0); body.add(g);
    part(g, geo('arm', () => new THREE.CapsuleGeometry(0.075, 0.2, 6, 14)), outfit, 0, -0.14, 0, 0.1);
    const hand = new THREE.Group(); hand.position.set(0, -0.3, 0); g.add(hand);
    part(hand, geo('hand', () => new THREE.SphereGeometry(0.085, 16, 12)), skin, 0, 0, 0, 0.1);
    g.rotation.z = side * 0.18; return { g, hand };
  };
  const aL = arm(-1), aR = arm(1);
  const head = new THREE.Group(); head.position.set(0, 1.14, 0); body.add(head);
  part(head, geo('head', () => new THREE.SphereGeometry(0.37, 40, 28)), skin, 0, 0, 0, 0.05);
  for (const s of [-1, 1]) {
    part(head, geo('eye', () => new THREE.SphereGeometry(0.055, 16, 12)), eyeM, s * 0.13, 0, 0.33).scale.set(0.85, 1.3, 0.6);
    part(head, geo('eyehl', () => new THREE.SphereGeometry(0.018, 8, 8)), white, s * 0.13 + 0.017, 0.032, 0.374).castShadow = false;
    part(head, geo('eyehl2', () => new THREE.SphereGeometry(0.009, 6, 6)), white, s * 0.13 - 0.014, -0.025, 0.372).castShadow = false;
    part(head, geo('ear', () => new THREE.SphereGeometry(0.07, 14, 10)), skin, s * 0.36, -0.02, 0);
    const brow = part(head, geo('brow', () => new THREE.CapsuleGeometry(0.016, 0.07, 4, 8)), hairM, s * 0.13, 0.092, 0.345);
    brow.rotation.z = Math.PI / 2 + s * 0.14; brow.castShadow = false;
  }
  part(head, geo('mouth', () => new THREE.TorusGeometry(0.05, 0.013, 8, 16, Math.PI)), dark, 0, -0.12, 0.345).rotation.z = Math.PI;
  part(head, geo('nose', () => new THREE.SphereGeometry(0.032, 12, 10)), skin, 0, -0.05, 0.365).castShadow = false;
  if (L.blush) for (const s of [-1, 1]) { const b = part(head, geo('blush', () => new THREE.CircleGeometry(0.06, 20)), M('#ff8fa3'), s * 0.21, -0.07, 0.305); b.rotation.y = s * 0.6; b.castShadow = false; }
  hairParts(L, head, hairM, hat);
  for (const a of L.acc || []) accessory(a, head, M, L);
  propParts(L.prop, aR.hand, aL.hand, M, accentC);
  if (def.cost >= 4) {
    const cape = part(body, geo('cape', () => new THREE.PlaneGeometry(0.62, 0.72)), vinyl(def.cost === 5 ? '#d23c4a' : '#5b4fc9', { side: THREE.DoubleSide, roughness: 0.6, clearcoat: 0.1, sheen: 1, sheenColor: new THREE.Color('#ffffff') }), 0, 0.5, -0.29);
    cape.rotation.x = 0.16; mats.push(cape.material);
  }
  if (def.cost === 5) {
    const crown = part(head, geo('crown', () => new THREE.CylinderGeometry(0.17, 0.2, 0.15, 6, 1, true)), vinyl('#ffcf3a', { side: THREE.DoubleSide, metalness: 0.9, roughness: 0.25, clearcoat: 0.3 }), 0, 0.47, 0);
    crown.rotation.z = -0.12; mats.push(crown.material);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(crown, geo('gem', () => new THREE.SphereGeometry(0.035, 6, 5)), M(i % 2 ? '#ff5c7a' : '#5ad1ff'), Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17); }
  }
  return { root, body, head, armL: aL.g, armR: aR.g, legL, legR, mats, height: 1.62, kind: 'human' };
}
function makeMonster(def) {
  const mats = [], M = c => { const m = vinyl(c); mats.push(m); return m; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const dark = M('#2a2135'), white = M('#ffffff'), c = M(def.color);
  const eyes = (parent, x, y, z, s = 1) => { for (const k of [-1, 1]) { part(parent, geo('meye', () => new THREE.SphereGeometry(0.06, 8, 6)), dark, x + k * 0.14 * s, y, z).scale.setScalar(s); part(parent, geo('eyehl', () => new THREE.SphereGeometry(0.017, 6, 6)), white, x + k * 0.14 * s + 0.02, y + 0.03, z + 0.05 * s); } };
  let height = 1, scale = 1, head = body;
  if (def.id === 'm1' || def.id === 'm2') {
    const s = part(body, geo('slime', () => new THREE.SphereGeometry(0.5, 36, 24)), vinyl(def.color, { transparent: true, opacity: 0.88, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }), 0, 0.36, 0, 0.05);
    s.scale.set(1, 0.74, 1); mats.push(s.material);
    eyes(body, 0, 0.45, 0.42); height = 0.8; scale = def.id === 'm2' ? 1.45 : 1;
  } else if (def.id === 'm3') {
    part(body, geo('wbody', () => new THREE.CapsuleGeometry(0.28, 0.55, 4, 10)), c, 0, 0.55, 0, 0.06).rotation.x = Math.PI / 2;
    head = new THREE.Group(); head.position.set(0, 0.82, 0.52); body.add(head);
    part(head, geo('whead', () => new THREE.SphereGeometry(0.27, 14, 10)), c, 0, 0, 0, 0.06);
    part(head, geo('snout', () => new THREE.BoxGeometry(0.18, 0.15, 0.24)), M('#d9d5cf'), 0, -0.06, 0.25);
    for (const k of [-1, 1]) part(head, geo('wear', () => new THREE.ConeGeometry(0.08, 0.2, 5)), c, k * 0.15, 0.26, -0.02);
    eyes(head, 0, 0.05, 0.22, 0.8);
    for (const [x, z] of [[-0.16, 0.3], [0.16, 0.3], [-0.16, -0.3], [0.16, -0.3]]) part(body, geo('wleg', () => new THREE.CylinderGeometry(0.06, 0.06, 0.36, 6)), c, x, 0.18, z);
    part(body, geo('wtail', () => new THREE.ConeGeometry(0.08, 0.4, 6)), c, 0, 0.7, -0.6).rotation.x = -1.1;
    height = 1.15;
  } else if (def.id === 'm4') {
    part(body, geo('gbody', () => new THREE.BoxGeometry(0.95, 0.85, 0.65)), c, 0, 0.85, 0, 0.05);
    head = new THREE.Group(); head.position.set(0, 1.5, 0.05); body.add(head);
    part(head, geo('ghead', () => new THREE.BoxGeometry(0.5, 0.42, 0.45)), c, 0, 0, 0, 0.06);
    for (const k of [-1, 1]) {
      part(head, geo('geye', () => new THREE.BoxGeometry(0.09, 0.06, 0.04)), toon('#ffe066', { emissive: 0xffc400, emissiveIntensity: 0.8 }), k * 0.12, 0.02, 0.23);
      part(body, geo('garm', () => new THREE.BoxGeometry(0.3, 0.75, 0.3)), c, k * 0.68, 0.75, 0, 0.06);
      part(body, geo('gleg', () => new THREE.BoxGeometry(0.3, 0.45, 0.32)), c, k * 0.24, 0.22, 0, 0.06);
    }
    height = 1.9;
  } else {
    part(body, geo('dbody', () => new THREE.SphereGeometry(0.62, 18, 14)), c, 0, 0.75, 0, 0.05).scale.set(1, 0.9, 1.25);
    part(body, geo('dbelly', () => new THREE.SphereGeometry(0.5, 14, 10)), M('#ffd08a'), 0, 0.68, 0.22).scale.set(0.9, 0.85, 0.8);
    head = new THREE.Group(); head.position.set(0, 1.45, 0.62); body.add(head);
    part(head, geo('dhead', () => new THREE.SphereGeometry(0.36, 16, 12)), c, 0, 0, 0, 0.06).scale.set(1, 0.9, 1.15);
    for (const k of [-1, 1]) {
      part(head, geo('horn', () => new THREE.ConeGeometry(0.07, 0.3, 6)), M('#fff1c9'), k * 0.18, 0.3, -0.08).rotation.z = -k * 0.35;
      const w = part(body, geo('wing', () => new THREE.ConeGeometry(0.5, 0.9, 3)), toon('#a8302a', { side: THREE.DoubleSide }), k * 0.72, 1.15, -0.25);
      w.rotation.set(0.2, 0, -k * 1.1); w.scale.z = 0.15;
    }
    eyes(head, 0, 0.08, 0.36);
    part(body, geo('dtail', () => new THREE.ConeGeometry(0.2, 0.9, 8)), c, 0, 0.45, -0.9).rotation.x = -1.3;
    height = 1.9; scale = 1.35;
  }
  return { root, body, head, mats, height, kind: 'mon', baseScale: scale };
}

// ───── 모델 관리 ─────
const models = new Map();
const ringG = new THREE.PlaneGeometry(1.32, 1.32).rotateX(-Math.PI / 2);
const blobG = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);
const blobM = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
const hitG = new THREE.CylinderGeometry(0.7, 0.7, 2.2, 8);
const hitM = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const fxLayer = document.getElementById('fx');
const stunG = new THREE.OctahedronGeometry(0.07), stunM = new THREE.MeshBasicMaterial({ color: 0xffd447 });

function createModel(def, star) {
  const m = def.monster ? makeMonster(def) : makeHuman(def);
  m.def = def; m.star = star;
  const s = def.monster ? m.baseScale * CHAR : STAR_SCALE[star];
  m.body.scale.setScalar(s); m.scale = s;
  const rc = new THREE.Color(def.monster ? '#8fb06f' : COST_COLOR[def.cost]).multiplyScalar(1.35);
  m.ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: rc, map: ringTex, transparent: true, depthWrite: false }));
  m.ring.position.y = 0.03; m.ring.renderOrder = 2;
  m.blob = new THREE.Mesh(blobG, blobM); m.blob.renderOrder = 1; m.blob.scale.setScalar(def.monster ? Math.min(1.6, m.baseScale) : 1); m.root.add(m.blob); m.ring.scale.setScalar(def.monster ? Math.min(1.5, m.baseScale) : 1.12); m.root.add(m.ring);
  m.hit = new THREE.Mesh(hitG, hitM); m.hit.position.y = 1.1; m.hit.userData.model = m; m.root.add(m.hit);
  m.stun = new THREE.Group(); for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(stunG, stunM); const a = i / 3 * Math.PI * 2; st.position.set(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3); m.stun.add(st); }
  m.stun.position.y = m.height * s + 0.15; m.stun.visible = false; m.root.add(m.stun);
  m.pos = new THREE.Vector3(); m.face = 0; m.t = Math.random() * 10; m.phase = Math.random() * 6;
  m.atkT = 0; m.castT = 0; m.flashT = 0; m.deathT = -1; m.spawnT = 0; m.walk = 0;
  m.ui = document.createElement('div'); m.ui.className = 'ub';
  m.ui.innerHTML = `<span class="ust">${def.monster ? '' : '★'.repeat(star)}</span><span class="ubar"><i class="uhp"></i><i class="ush"></i></span><span class="ump"><i></i></span>`;
  m.ui.classList.add(`s${star}`);
  fxLayer.appendChild(m.ui);
  m.uiHp = m.ui.querySelector('.uhp'); m.uiSh = m.ui.querySelector('.ush'); m.uiMp = m.ui.querySelector('.ump i');
  scene.add(m.root);
  return m;
}
function removeModel(key) {
  const m = models.get(key); if (!m) return;
  scene.remove(m.root); m.ui.remove();
  for (const mt of m.mats) mt.dispose();
  m.ring.material.dispose();
  models.delete(key);
}
let frameId = 0;
function ensure(key, def, star) {
  let m = models.get(key);
  if (m && (m.def !== def || m.star !== star)) { const p = m.pos.clone(); removeModel(key); m = null; models.set(key, m = createModel(def, star)); m.pos.copy(p); m.spawnT = 0; if (star > 1) burst(p, COST_COLOR[def.cost]); }
  else if (!m) { m = createModel(def, star); models.set(key, m); m.fresh = true; }
  m.seen = frameId; return m;
}

// ───── 효과 ─────
const effects = [];
const projG = new THREE.SphereGeometry(0.1, 14, 10);
const hot = c => new THREE.Color(c).multiplyScalar(2.2);         // 빛 번짐이 생기도록 밝게
const glowMats = new Map();
const glowMat = c => { const k = new THREE.Color(c).getHexString(); if (!glowMats.has(k)) glowMats.set(k, new THREE.SpriteMaterial({ map: softDot, color: hot(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); return glowMats.get(k); };
function glowSprite(c, size) { const sp = new THREE.Sprite(glowMat(c)); sp.scale.setScalar(size); return sp; }
function projectile(fromM, toM, color, big) {
  const mesh = new THREE.Mesh(projG, new THREE.MeshBasicMaterial({ color: hot(color) })); mesh.scale.setScalar(big ? 1.8 : 1);
  mesh.add(glowSprite(color, big ? 0.9 : 0.55));
  scene.add(mesh); effects.push({ k: 'proj', mesh, color, from: fromM, to: toM, t: 0, life: big ? 0.28 : 0.2, big });
}
function ring(pos, radius, color) {
  const mesh = new THREE.Mesh(geo('fxring', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: hot(color), map: ringTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.position.copy(pos).setY(0.08); scene.add(mesh);
  effects.push({ k: 'ring', mesh, t: 0, life: 0.55, r: (radius + 0.6) * S3 });
}
function flash(m, color, size = 0.9) {   // 맞은 자리에 번쩍
  const sp = glowSprite(color, size); sp.position.copy(m.pos).setY(0.85 * m.scale); scene.add(sp);
  effects.push({ k: 'flash', mesh: sp, t: 0, life: 0.16, s: size });
}
function bubble(m, color) {
  const mesh = new THREE.Mesh(geo('bubble', () => new THREE.SphereGeometry(0.75, 20, 14)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
  mesh.position.y = 0.75; m.root.add(mesh); effects.push({ k: 'bubble', mesh, owner: m, t: 0, life: 0.6 });
}
function burst(pos, color) {
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(stunG, new THREE.MeshBasicMaterial({ color: hot(color) })); mesh.scale.setScalar(1.4);
    mesh.add(glowSprite(color, 0.35));
    mesh.position.copy(pos).setY(0.6); scene.add(mesh);
    const a = i / 18 * Math.PI * 2;
    effects.push({ k: 'spark', mesh, t: 0, life: 0.8, v: new THREE.Vector3(Math.cos(a) * 2, 3 + Math.random() * 2, Math.sin(a) * 2) });
  }
  ring(pos, 0.2, color);
}
const tmpV = new THREE.Vector3();
function screenOf(pos, out) {
  tmpV.copy(pos).project(camera);
  out.x = (tmpV.x + 1) / 2 * W; out.y = (1 - tmpV.y) / 2 * H; out.z = tmpV.z; return out;
}
function floatText(m, text, cls) {
  if (fxLayer.childElementCount > 120) return;
  const s = screenOf(tmpV.copy(m.pos).setY(m.height * m.scale + 0.35), {});
  const el = document.createElement('span'); el.className = 'fnum ' + cls; el.textContent = text;
  el.style.left = `${s.x + (Math.random() - 0.5) * 24}px`; el.style.top = `${s.y}px`;
  el.addEventListener('animationend', () => el.remove()); fxLayer.appendChild(el);
}
function updateEffects(dt) {
  for (const e of effects) {
    e.t += dt; const k = Math.min(1, e.t / e.life);
    if (e.k === 'proj') {
      const a = tmpV.copy(e.from.pos).setY(0.9 * e.from.scale), b = e.to.pos.clone().setY(0.8 * e.to.scale);
      e.mesh.position.lerpVectors(a, b, k); e.mesh.position.y += Math.sin(k * Math.PI) * 0.6;
      if (fxBudget-- > 0) { const tr = glowSprite(e.color, e.big ? 0.5 : 0.3); tr.position.copy(e.mesh.position); scene.add(tr); trails.push({ mesh: tr, t: 0, life: 0.2, s: tr.scale.x }); }
    }
    else if (e.k === 'flash') { e.mesh.scale.setScalar(e.s * (1 + k * 0.6)); e.mesh.visible = k < 1; e.mesh.scale.multiplyScalar(1 - k); } else if (e.k === 'ring') { e.mesh.scale.setScalar(e.r * (0.35 + 0.65 * k)); e.mesh.material.opacity = 1 - k; }
    else if (e.k === 'bubble') { e.mesh.scale.setScalar(0.9 + 0.3 * k); e.mesh.material.opacity = 0.4 * (1 - k); }
    else if (e.k === 'spark') { e.v.y -= 9 * dt; e.mesh.position.addScaledVector(e.v, dt); e.mesh.rotation.x += dt * 8; }
  }
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    if (e.t >= e.life) { (e.mesh.parent || scene).remove(e.mesh); if (e.k !== 'flash') e.mesh.material.dispose(); effects.splice(i, 1); }
  }
  for (let i = trails.length - 1; i >= 0; i--) {
    const tr = trails[i]; tr.t += dt; const k = tr.t / tr.life;
    if (k >= 1) { scene.remove(tr.mesh); trails.splice(i, 1); } else tr.mesh.scale.setScalar(tr.s * (1 - k));
  }
  fxBudget = 60;
}
const trails = []; let fxBudget = 60;

// ───── 전투 이벤트 → 연출 ─────
let battleRef = null;
const bkey = u => 'b' + u.uid;
function consumeEvents() {
  const B = G && G.battle; if (!B || !B.events) return;
  const mm = u => models.get(bkey(u));
  for (const e of B.events) {
    if (e.k === 'atk') { const a = mm(e.from), b = mm(e.to); if (a) a.atkT = 0.3; if (a && b && e.ranged) projectile(a, b, 0xfff0b0, false); }
    else if (e.k === 'bolt') { const a = mm(e.from), b = mm(e.to); if (a && b) projectile(a, b, new THREE.Color(e.color).getHex(), true); }
    else if (e.k === 'dmg') { const m = mm(e.u); if (m) { m.flashT = 0.12; flash(m, e.kind === 'magic' ? '#c9a5ff' : '#ffe2a8', e.crit ? 1.4 : 0.8); floatText(m, e.v, e.crit ? 'crit' : e.kind === 'magic' ? 'magic' : 'phys'); } }
    else if (e.k === 'heal') { const m = mm(e.u); if (m) floatText(m, '+' + e.v, 'heal'); }
    else if (e.k === 'cast') { const m = mm(e.u); if (m) { m.castT = 0.55; floatText(m, e.name, 'cast'); } }
    else if (e.k === 'ring') ring(hexPos(e.r, e.c), e.radius, new THREE.Color(e.color).getHex());
    else if (e.k === 'shield') { const m = mm(e.u); if (m) bubble(m, e.color ? new THREE.Color(e.color).getHex() : 0xffffff); }
    else if (e.k === 'die') { const m = mm(e.u); if (m) m.deathT = 0; }
  }
  B.events.length = 0;
}

// ───── 장면 맞추기(게임 상태 → 모델) ─────
const SHOWCASE = ['u03', 'u10', 'u14', 'u16', 'u18', 'u07', 'u12'];
let drag = null;
const knownUids = new Set();
function placeOwned(p, u, goal, loc) {
  const m = ensure('p' + u.uid, defOf(u), u.star);
  m.goal = goal; m.loc = loc; m.mode = 'plan'; m.faceGoal = 0; m.owner = p.idx;
  if (!knownUids.has(u.uid)) { knownUids.add(u.uid); if (u.star > 1 && p.human) burst(goal, COST_COLOR[defOf(u).cost]); }
}
function sync() {
  frameId++;
  if (!G) {
    SHOWCASE.forEach((id, i) => { const m = ensure('show' + i, UNIT_BY_ID[id], i === 4 ? 3 : i % 3 === 0 ? 2 : 1); m.goal = hexPos(i % 2 ? 5 : 4, i); m.faceGoal = 0; m.mode = 'plan'; });
  } else {
    const combat = G.phase === 'combat' && G.battle && G.view === 0;
    const p = combat ? me() : (G.players[G.view] || me());
    if (combat) {
      if (battleRef !== G.battle) { battleRef = G.battle; for (const k of [...models.keys()]) if (k[0] === 'b') removeModel(k); }
      for (const u of G.battle.units) {
        const m = ensure(bkey(u), u.def, u.star); m.mode = 'battle'; m.unit = u;
        if (m.deathT >= 0.9) { m.root.visible = false; m.ui.style.display = 'none'; }
      }
    } else for (const { u, r, c, k } of boardUnits(p)) placeOwned(p, u, hexPos(r, c), { t: 'b', k });
    p.bench.forEach((u, i) => { if (u) placeOwned(p, u, benchPos(i), { t: 'n', i }); });
  }
  for (const [k, m] of models) if (m.seen !== frameId) removeModel(k);
}

// ───── 애니메이션 ─────
const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
const scr = {};
function animate(m, dt) {
  m.t += dt; m.spawnT = Math.min(1, m.spawnT + dt * 4);
  let moving = false, hop = 0, lunge = 0, faceGoal = m.faceGoal || 0;
  if (m.mode === 'battle') {
    const u = m.unit;
    const a = hexPos(u.r, u.c);
    if (u.mt > 0) { const b = hexPos(u.pr, u.pc), k = 1 - u.mt / u.mtMax; a.lerpVectors(b, a, k); moving = true; }
    const prev = m.pos.clone(); m.pos.copy(a);
    const tgt = u.target && u.target.alive ? hexPos(u.target.r, u.target.c) : null;
    if (moving) { const d = a.clone().sub(prev); if (d.lengthSq() > 1e-6) faceGoal = Math.atan2(d.x, d.z); }
    else if (tgt) faceGoal = Math.atan2(tgt.x - a.x, tgt.z - a.z);
    else faceGoal = u.team === 0 ? Math.PI : 0;
    m.stun.visible = u.alive && u.stun > 0; if (m.stun.visible) m.stun.rotation.y += dt * 6;
  } else {
    const goal = drag && drag.m === m && drag.moved ? drag.point : m.goal;
    if (m.fresh) { m.pos.copy(goal); m.fresh = false; }
    const before = m.pos.clone();
    m.pos.lerp(goal, 1 - Math.exp(-dt * 14));
    const d = m.pos.clone().sub(before);
    moving = d.length() > dt * 0.8;
    if (moving && !(drag && drag.m === m)) faceGoal = Math.atan2(d.x, d.z);
    m.stun.visible = false;
  }
  m.face = lerpAng(m.face, faceGoal, 1 - Math.exp(-dt * 12));
  if (moving) { m.walk += dt * 12; hop = Math.abs(Math.sin(m.walk)) * 0.14; } else m.walk = 0;
  // 공격 · 스킬
  let armSwing = 0, castLift = 0, spin = 0;
  if (m.atkT > 0) { m.atkT -= dt; const k = 1 - m.atkT / 0.3; armSwing = Math.sin(k * Math.PI); if (m.mode === 'battle' && m.unit.range === 1) lunge = armSwing * 0.32; }
  if (m.castT > 0) { m.castT -= dt; const k = 1 - m.castT / 0.55; castLift = Math.sin(k * Math.PI) * 0.5; spin = k * Math.PI * 2; }
  const dragging = drag && drag.m === m && drag.moved;
  m.root.position.set(m.pos.x + Math.sin(m.face) * lunge, (dragging ? 0.55 : 0) + hop + castLift, m.pos.z + Math.cos(m.face) * lunge);
  m.root.rotation.y = m.face + spin;
  const breath = Math.sin(m.t * 3 + m.phase);
  const sp = m.spawnT < 1 ? 0.5 + 0.5 * Math.sin(m.spawnT * Math.PI * 0.5) + Math.sin(m.spawnT * Math.PI) * 0.15 : 1;
  m.body.scale.set(m.scale * sp, m.scale * sp * (1 + breath * 0.015), m.scale * sp);
  if (m.kind === 'human') {
    const w = moving ? Math.sin(m.walk) * 0.7 : 0;
    m.legL.rotation.x = w; m.legR.rotation.x = -w;
    m.armL.rotation.x = -w * 0.8 + breath * 0.05 - (dragging ? 2.4 : 0);
    m.armR.rotation.x = w * 0.8 - breath * 0.05 - armSwing * 2.1 - (dragging ? 2.4 : 0);
    m.head.rotation.z = breath * 0.04;
  } else {
    if (m.def.id === 'm1' || m.def.id === 'm2') m.body.scale.y *= 1 + Math.sin(m.t * 5 + m.phase) * 0.07;
    m.head.rotation.x = -armSwing * 0.5;
  }
  // 맞으면 번쩍
  if (m.flashT > 0) m.flashT -= dt;
  const fl = Math.max(0, m.flashT) / 0.12;
  if (fl > 0 || m.flashOn) { for (const mt of m.mats) { mt.emissive.setRGB(fl, fl * 0.9, fl * 0.9); } m.flashOn = fl > 0; }
  // 쓰러짐
  if (m.deathT >= 0) {
    m.deathT += dt; const k = Math.min(1, m.deathT / 0.5);
    m.root.rotation.x = -k * 1.4; m.root.position.y -= Math.max(0, m.deathT - 0.4) * 1.5;
    m.ring.visible = m.blob.visible = false;
  } else {
    m.ring.visible = m.blob.visible = true;
    const lift = m.root.position.y; m.ring.position.y = 0.03 - lift; m.blob.position.y = 0.02 - lift;
    m.blob.material.opacity = 1; m.blob.scale.setScalar((m.def.monster ? Math.min(1.6, m.baseScale) : 1) * (1 - Math.min(0.45, lift * 0.5)));
  }
  // 머리 위 체력바 · 별
  const head = screenOf(tmpV.set(m.root.position.x, m.root.position.y + m.height * m.scale + 0.3, m.root.position.z), scr);
  const show = head.z < 1 && m.deathT < 0;
  m.ui.style.display = show ? '' : 'none';
  if (show) {
    m.ui.style.transform = `translate(${head.x.toFixed(1)}px,${head.y.toFixed(1)}px)`;
    if (m.mode === 'battle') {
      const u = m.unit, tot = Math.max(u.maxHp, u.hp + u.shield);
      m.ui.classList.add('fight'); m.ui.classList.toggle('foe', u.team === 1);
      m.uiHp.style.width = `${100 * u.hp / tot}%`; m.uiSh.style.width = `${100 * u.shield / tot}%`;
      m.uiMp.style.width = u.maxMana ? `${100 * Math.min(1, u.mana / u.maxMana)}%` : '0';
    } else m.ui.classList.remove('fight', 'foe');
  }
}

// ───── 전략가(플레이어 아바타) ─────
// 전략가 스킨은 TACTICIAN_SKINS에 추가하면 돼요. 지금은 플레이어가 고른 친구 모습 + 떠다니는 방석이에요.
const TACTICIAN_SKINS = { cushion: { name: '구름 방석', seat: '#ffffff' } };
const TACT_POS = [new THREE.Vector3(-8.1, 0, 6.2), new THREE.Vector3(8.1, 0, -7.4)];
const tacts = [null, null];
function makeTactician(p) {
  const m = makeHuman(UNIT_BY_ID[p.avatar]);
  const seat = new THREE.Group(); m.root.add(seat);
  const cush = part(seat, geo('cush', () => new THREE.CylinderGeometry(0.62, 0.48, 0.24, 28)), toon(p.color, { roughness: 0.5 }), 0, -0.02, 0);
  part(seat, geo('cushTop', () => new THREE.TorusGeometry(0.5, 0.09, 10, 28)), toon('#ffffff', { roughness: 0.4 }), 0, 0.1, 0).rotation.x = Math.PI / 2;
  const glow = new THREE.Mesh(geo('tglow', () => new THREE.RingGeometry(0.55, 0.85, 32)), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.45, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; m.glow = glow; scene.add(glow);
  m.mats.push(cush.material);
  m.pid = p.idx; m.avatar = p.avatar; m.t = Math.random() * 5; m.hopT = 0;
  m.root.scale.setScalar(1.15); scene.add(m.root);
  m.ui = document.createElement('div'); m.ui.className = 'tact';
  m.ui.innerHTML = `<b></b><span></span>`; fxLayer.appendChild(m.ui);
  return m;
}
function dropTact(i) { const m = tacts[i]; if (!m) return; scene.remove(m.root); scene.remove(m.glow); m.ui.remove(); for (const mt of m.mats) mt.dispose(); tacts[i] = null; }
function syncTacticians() {
  const want = [null, null];
  if (G) {
    want[0] = G.phase === 'combat' ? me() : (G.players[G.view] || me());
    if (G.phase === 'combat' && G.myFight && G.myFight.b) want[1] = G.myFight.b;
  }
  for (let i = 0; i < 2; i++) {
    const p = want[i];
    if (!p) { dropTact(i); continue; }
    if (!tacts[i] || tacts[i].pid !== p.idx || tacts[i].avatar !== p.avatar) { dropTact(i); tacts[i] = makeTactician(p); }
    const m = tacts[i];
    if (m.lastHp !== undefined && p.hp !== m.lastHp) m.hopT = 0.6;
    m.lastHp = p.hp;
    m.ui.querySelector('b').textContent = p.name;
    m.ui.querySelector('span').textContent = Math.max(0, p.hp);
    m.ui.style.setProperty('--pc', p.color);
  }
}
function animateTacticians(dt) {
  for (let i = 0; i < 2; i++) {
    const m = tacts[i]; if (!m) continue;
    m.t += dt; if (m.hopT > 0) m.hopT -= dt;
    const base = TACT_POS[i], hop = m.hopT > 0 ? Math.sin((0.6 - m.hopT) / 0.6 * Math.PI) * 0.6 : 0;
    m.root.position.set(base.x, 0.45 + Math.sin(m.t * 2) * 0.1 + hop, base.z);
    m.glow.position.set(base.x, 0.03, base.z); m.glow.scale.setScalar(1 + Math.sin(m.t * 2) * 0.06);
    m.root.rotation.y = Math.atan2(-base.x, -base.z) + Math.sin(m.t * 0.7) * 0.25;
    const b = Math.sin(m.t * 3);
    m.armL.rotation.x = b * 0.08; m.armR.rotation.x = -b * 0.08 - (m.hopT > 0 ? 2.4 : 0); m.armL.rotation.x -= m.hopT > 0 ? 2.4 : 0;
    m.legL.rotation.x = 0.9; m.legR.rotation.x = 0.9;
    const s = screenOf(tmpV.set(m.root.position.x, m.root.position.y + 2.5, m.root.position.z), scr);
    m.ui.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`;
  }
}

// ───── 카메라 맞추기: 보드가 HUD 사이 빈 공간에 꽉 차게 ─────
let W = 1, H = 1;
const camTarget = new THREE.Vector3(0, 0, 0.9), EL = THREE.MathUtils.degToRad(52);
const camDir = new THREE.Vector3(0, Math.sin(EL), Math.cos(EL));
const BOUNDS = [[-6.7, 0, -6.9], [6.7, 0, -6.9], [-6.8, 0, 8.4], [6.8, 0, 8.4], [-6.2, 1.8, -6.6], [6.2, 1.8, -6.6]];
function placeCam(d) { camera.position.copy(camTarget).addScaledVector(camDir, d); camera.lookAt(camTarget); camera.updateMatrixWorld(); }
function fits(fr) {
  for (const b of BOUNDS) { const s = screenOf(tmpV.set(...b), scr); if (s.x < fr.left || s.x > fr.right || s.y < fr.top || s.y > fr.bottom) return false; }
  return true;
}
function resize() {
  [W, H] = logicalSize();
  renderer.setSize(W, H, false); camera.aspect = W / H;
  composer.setPixelRatio(PR); composer.setSize(W, H);
  const st = document.getElementById('stage');
  const fr = { left: st.offsetLeft, top: st.offsetTop, width: st.offsetWidth, height: st.offsetHeight };
  fr.right = fr.left + fr.width; fr.bottom = fr.top + fr.height;
  const cx = fr.left + fr.width / 2, cy = fr.top + fr.height / 2;
  camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  let lo = 4, hi = 160;
  for (let i = 0; i < 26; i++) { const d = (lo + hi) / 2; placeCam(d); if (fits(fr)) hi = d; else lo = d; }
  placeCam(hi);
  scene.fog.near = hi * 1.6; scene.fog.far = hi * 4.5;
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(document.getElementById('stage'));

// ───── 끌어서 배치 ─────
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pointerRay(e) { const q = logicalPt(e); ndc.set(q.x / W * 2 - 1, -(q.y / H) * 2 + 1); ray.setFromCamera(ndc, camera); }
function groundPoint(e) { pointerRay(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(ground, p) ? p : null; }
function pickModel(e, filter) {
  pointerRay(e);
  const hits = ray.intersectObjects([...models.values()].filter(filter).map(m => m.hit), false);
  return hits.length ? hits[0].object.userData.model : null;
}
function locFromPoint(p) {
  if (!p) return null;
  let best = null, bd = 0.95 * 0.95;
  for (let r = 4; r < 8; r++) for (let c = 0; c < 7; c++) { const h = hexPos(r, c), d = (h.x - p.x) ** 2 + (h.z - p.z) ** 2; if (d < bd) { bd = d; best = { t: 'b', k: `${r},${c}` }; } }
  if (best) return best;
  for (let i = 0; i < 9; i++) { const b = benchPos(i); if (Math.abs(b.x - p.x) < 0.7 && Math.abs(b.z - p.z) < 0.8) return { t: 'n', i }; }
  return null;
}
function overShop(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return !!(el && el.closest('#shopbar')); }
let drawerWasOpen = false;
function showSellDrawer(on) { // 모바일: 끄는 동안 상점 서랍을 내려 판매 칸을 보여줌
  const b = document.body; if (!b.classList.contains('mob')) return;
  if (on) { drawerWasOpen = b.classList.contains('shopOpen'); b.classList.add('shopOpen'); } else b.classList.toggle('shopOpen', drawerWasOpen);
}
const sellZone = document.getElementById('sellZone');

canvas.addEventListener('pointerdown', e => {
  if (!G || G.over) return;
  if (!canEdit()) {
    const m = pickModel(e, m => m.root.visible && m.deathT < 0);
    if (m) showUnitInfo(m.def, m.star); else closeInfo();
    return;
  }
  const m = pickModel(e, m => m.mode === 'plan' && m.loc);
  if (!m) { closeInfo(); return; }
  drag = { m, loc: m.loc, sx: e.clientX, sy: e.clientY, moved: false, point: m.pos.clone() };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  const gp = groundPoint(e);
  window.hoverLoc = canEdit() ? (pickModel(e, m => m.mode === 'plan' && m.loc) || {}).loc || null : null;
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) {
    drag.moved = true; closeInfo();
    const u = unitAt(me(), drag.loc);
    sellZone.textContent = u ? `여기에 놓으면 ${sellValue(u)}골드에 판매` : '';
    sellZone.classList.remove('hidden'); showSellDrawer(true);
  }
  if (!drag.moved) return;
  if (gp) drag.point.copy(gp);
  const sell = overShop(e); sellZone.classList.toggle('on', sell);
  const to = sell ? null : locFromPoint(gp);
  hlHex.visible = hlSq.visible = false;
  if (to) {
    const bad = to.t === 'b' && !unitAt(me(), to) && boardFullFor(drag.loc);
    const h = to.t === 'b' ? hlHex : hlSq; h.visible = true; h.position.copy(locPos(to)).setY(0.03);
    hlHex.material.color.set(bad ? 0xff6b5a : 0xffe066);
  }
});
function endDrag(e) {
  if (!drag) return;
  const d = drag; drag = null; hlHex.visible = hlSq.visible = false; sellZone.classList.add('hidden');
  if (!d.moved) { showUnitInfo(d.m.def, d.m.star, d.loc); return; }
  const sell = overShop(e); showSellDrawer(false);
  if (sell) { sellLoc(d.loc); return; }
  moveUnit(d.loc, locFromPoint(groundPoint(e)));
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', () => { if (drag && drag.moved) showSellDrawer(false); drag = null; hlHex.visible = hlSq.visible = false; sellZone.classList.add('hidden'); });

// ───── 초상화(상점 카드 · 도감용) ─────
function makePortraits() {
  const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(256, 256);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  const sc = new THREE.Scene(); addLights(sc, false); sc.environment = envFor(R); sc.environmentIntensity = 0.7;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const out = {};
  for (const def of [...UNITS, ...Object.values(MONSTERS)]) {
    const m = def.monster ? makeMonster(def) : makeHuman(def);
    m.body.scale.setScalar(def.monster ? m.baseScale : 1);
    m.root.rotation.y = def.monster ? 0.6 : 0.32; sc.add(m.root);
    const box = new THREE.Box3().setFromObject(m.root), size = box.getSize(new THREE.Vector3());
    const top = box.max.y, focus = def.monster ? (box.min.y + top) / 2 : top - 0.62;
    const span = def.monster ? Math.max(size.x, size.y) * 0.75 : 0.74;
    const dist = span / Math.tan(THREE.MathUtils.degToRad(15));
    cam.position.set(Math.sin(0.1) * dist, focus + dist * 0.12, Math.cos(0.1) * dist); cam.lookAt(0, focus, 0);
    R.render(sc, cam); out[def.id] = R.domElement.toDataURL('image/png');
    sc.remove(m.root);
  }
  R.dispose(); R.forceContextLoss();
  return out;
}

// ───── 시작 ─────
window.View = { screenOfLoc(loc) { return screenOf(locPos(loc), {}); }, cancelDrag() { drag = null; hlHex.visible = hlSq.visible = false; sellZone.classList.add('hidden'); } };
window.PORTRAITS = makePortraits();
renderCodex();
resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  gameTick(dt);
  consumeEvents();
  sync();
  syncTacticians();
  animateTacticians(dt);
  const sdt = dt * (G && G.phase === 'combat' ? G.speed : 1);
  for (const m of models.values()) animate(m, G && G.phase === 'combat' && m.mode === 'battle' ? sdt : dt);
  updateEffects(sdt);
  windU.value = now / 1000;
  for (const f of arenaAnim) f(now / 1000, dt);
  composer.render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.body.classList.add('ready');
