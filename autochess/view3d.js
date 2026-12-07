// ───────── 3D 장면: 보드 · 캐릭터 · 전투 연출 · 끌어서 배치 ─────────
import * as THREE from './lib/three.module.min.js';

const S3 = Math.sqrt(3), INK = 0x2a2135;
const BENCH_Z = 7.55, BENCH_GAP = 1.42;
const hexPos = (r, c) => new THREE.Vector3((c + 0.5 * (r & 1) - 3.25) * S3, 0, (r - 3.5) * 1.5);
const benchPos = i => new THREE.Vector3((i - 4) * BENCH_GAP, 0, BENCH_Z);
const locPos = loc => { if (loc.t === 'n') return benchPos(loc.i); const [r, c] = loc.k.split(',').map(Number); return hexPos(r, c); };
const CHAR = 1.32, STAR_SCALE = [0, 1, 1.13, 1.27].map(v => v * CHAR);

// ───── 렌더러 · 카메라 ─────
const canvas = document.getElementById('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfeaf6, 34, 80);
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

function addLights(sc, shadows) {
  sc.add(new THREE.HemisphereLight(0xfff4dc, 0x7d9a76, 1.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(-7, 15, 9);
  if (shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 45 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  }
  sc.add(sun);
  const rim = new THREE.DirectionalLight(0xbfe3ff, 0.8); rim.position.set(6, 6, -10); sc.add(rim);
}
addLights(scene, true);

// 만화풍(셀) 음영
const grad = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
const OUTLINE = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
const GC = new Map();
const geo = (k, f) => { if (!GC.has(k)) GC.set(k, f()); return GC.get(k); };
function part(parent, g, mat, x = 0, y = 0, z = 0, ol = 0) {
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m);
  if (ol) { const o = new THREE.Mesh(g, OUTLINE); o.scale.setScalar(1 + ol); m.add(o); }
  return m;
}

// ───── 무대(디오라마) ─────
function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function buildWorld() {
  const R = rand(7);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(140, 48), toon('#8cc66a'));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.05; ground.receiveShadow = true; scene.add(ground);
  // 받침(두 겹 흙·돌)
  const slab1 = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.7, 13.8), toon('#d9bd84'));
  slab1.position.set(0, -0.5, 0); slab1.receiveShadow = true; scene.add(slab1);
  const slab2 = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.5, 19.2), toon('#b98d5e'));
  slab2.position.set(0, -0.92, 1.6); slab2.receiveShadow = true; scene.add(slab2);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.12, 14), toon('#cdb37c'));
  edge.position.set(0, -0.2, 0); scene.add(edge);
  // 가운데 줄
  const mid = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.04, 0.08), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  mid.position.set(0, 0.02, 0); scene.add(mid);
  // 육각 칸
  const tileG = new THREE.CylinderGeometry(0.93, 0.98, 0.26, 6);
  const tiles = new THREE.InstancedMesh(tileG, toon('#ffffff'), 56);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) {
    const p = hexPos(r, c), i = r * 7 + c;
    m4.makeTranslation(p.x, -0.13, p.z); tiles.setMatrixAt(i, m4);
    const mine = r >= 4, alt = (r + c) % 2;
    tiles.setColorAt(i, col.set(mine ? (alt ? '#7fc3e6' : '#93cfec') : (alt ? '#f0a983' : '#f4b998')));
  }
  tiles.receiveShadow = true; scene.add(tiles);
  // 대기석(벤치) 나무판
  const plank = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.32, 1.9), toon('#c48a55'));
  plank.position.set(0, -0.24, BENCH_Z); plank.receiveShadow = true; scene.add(plank);
  for (let i = 0; i < 9; i++) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.1, 1.24), toon(i % 2 ? '#e2b27c' : '#deaa72'));
    pad.position.copy(benchPos(i)).setY(-0.04); pad.receiveShadow = true; scene.add(pad);
  }
  // 나무 · 바위 · 꽃
  const trunkM = toon('#8a5a36'), leafs = ['#5fb85a', '#4aa556', '#79c45d'].map(c => toon(c)), rockM = toon('#b7b2a8');
  const tree = (x, z, s) => {
    const g = new THREE.Group(); g.position.set(x, -1.05, z); g.scale.setScalar(s); scene.add(g);
    part(g, geo('trunk', () => new THREE.CylinderGeometry(0.16, 0.22, 1.1, 7)), trunkM, 0, 0.55, 0);
    const lm = leafs[Math.floor(R() * 3)];
    part(g, geo('leaf1', () => new THREE.IcosahedronGeometry(0.95, 0)), lm, 0, 1.6, 0, 0.04);
    part(g, geo('leaf2', () => new THREE.IcosahedronGeometry(0.7, 0)), lm, 0.35, 2.25, 0.1, 0.05);
  };
  const spots = [[-11, -9], [-13.5, -4], [-12, 2], [-14, 7], [11.5, -8.5], [13.5, -3], [12.2, 3.5], [14, 8.5], [-6, -11.5], [-1, -12.5], [4.5, -11.8], [8.5, -11], [-9, -12], [17, -1], [-17, 1], [-16.5, -8], [16.5, -9]];
  for (const [x, z] of spots) tree(x + (R() - 0.5), z + (R() - 0.5), 0.8 + R() * 0.6);
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2, d = 10 + R() * 8, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9;
    if (z > 9) continue;
    const rk = part(scene, geo('rock', () => new THREE.DodecahedronGeometry(0.5, 0)), rockM, x, -0.9, z);
    rk.scale.set(0.6 + R(), 0.4 + R() * 0.5, 0.6 + R()); rk.rotation.y = R() * 3;
  }
  const flowerCols = ['#ff7aa2', '#ffd447', '#ffffff', '#b38cff'].map(c => toon(c));
  for (let i = 0; i < 40; i++) {
    const x = (R() - 0.5) * 34, z = -14 + R() * 26;
    if (Math.abs(x) < 9 && z < 11) continue;
    part(scene, geo('flower', () => new THREE.SphereGeometry(0.12, 6, 5)), flowerCols[i % 4], x, -0.95, z);
  }
  // 깃발
  for (const [x, c] of [[-7.3, '#4aa3ff'], [7.3, '#ff6b4a']]) {
    const pole = part(scene, geo('pole', () => new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6)), trunkM, x, 0.3, -6.4);
    const flag = new THREE.Mesh(geo('flag', () => new THREE.PlaneGeometry(1, 0.6)), toon(c, { side: THREE.DoubleSide }));
    flag.position.set(0.5 * Math.sign(-x), 0.95, 0); pole.add(flag);
  }
  return tiles;
}
buildWorld();

// 놓을 자리 표시
const hlHex = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 6), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75 }));
const hlSq = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 1.2), hlHex.material);
hlHex.visible = hlSq.visible = false; scene.add(hlHex, hlSq);

// ───── 캐릭터 만들기 ─────
function hairParts(L, head, m, hat) {
  const cap = (th) => geo('cap' + th, () => new THREE.SphereGeometry(0.4, 24, 14, 0, Math.PI * 2, 0, Math.PI * th));
  const back = (th, ps = Math.PI, pl = Math.PI, r = 0.405) => geo(`bk${th}_${ps.toFixed(2)}_${pl.toFixed(2)}_${r}`, () => new THREE.SphereGeometry(r, 22, 14, ps, pl, 0, Math.PI * th));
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
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, y = 0.22 + (i % 2) * 0.1; add(geo('curl', () => new THREE.SphereGeometry(0.12, 8, 6)), Math.cos(a) * 0.3, y, Math.sin(a) * 0.3 - 0.02); }
      add(geo('curl', () => new THREE.SphereGeometry(0.12, 8, 6)), 0, 0.38, 0); break;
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
  const M = c => { const m = toon(c); mats.push(m); return m; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skin = M(L.skin), outfit = M(TRAITS[def.traits[0]].color), accentC = TRAITS[def.traits[1]].color;
  const pants = M('#3b3f5c'), hairM = M(L.hairColor), hat = M(L.hatColor || L.hairColor), dark = M('#2a2135'), white = M('#ffffff');
  const legG = geo('leg', () => new THREE.CapsuleGeometry(0.1, 0.16, 4, 8));
  const legL = part(body, legG, pants, -0.12, 0.2, 0, 0.09), legR = part(body, legG, pants, 0.12, 0.2, 0, 0.09);
  for (const lg of [legL, legR]) part(lg, geo('shoe', () => new THREE.SphereGeometry(0.11, 10, 8)), dark, 0, -0.13, 0.04).scale.set(1, 0.6, 1.4);
  part(body, geo('torso', () => new THREE.CapsuleGeometry(0.27, 0.2, 6, 14)), outfit, 0, 0.6, 0, 0.06);
  part(body, geo('belt', () => new THREE.CylinderGeometry(0.285, 0.285, 0.07, 16)), M(accentC), 0, 0.47, 0);
  part(body, geo('collar', () => new THREE.TorusGeometry(0.17, 0.04, 6, 16)), M('#fffaf0'), 0, 0.84, 0.02).rotation.x = Math.PI / 2;
  const arm = side => {
    const g = new THREE.Group(); g.position.set(side * 0.34, 0.8, 0); body.add(g);
    part(g, geo('arm', () => new THREE.CapsuleGeometry(0.075, 0.2, 4, 8)), outfit, 0, -0.14, 0, 0.1);
    const hand = new THREE.Group(); hand.position.set(0, -0.3, 0); g.add(hand);
    part(hand, geo('hand', () => new THREE.SphereGeometry(0.085, 10, 8)), skin, 0, 0, 0, 0.1);
    g.rotation.z = side * 0.18; return { g, hand };
  };
  const aL = arm(-1), aR = arm(1);
  const head = new THREE.Group(); head.position.set(0, 1.14, 0); body.add(head);
  part(head, geo('head', () => new THREE.SphereGeometry(0.37, 26, 18)), skin, 0, 0, 0, 0.05);
  for (const s of [-1, 1]) {
    part(head, geo('eye', () => new THREE.SphereGeometry(0.05, 10, 8)), dark, s * 0.13, 0, 0.33).scale.set(0.85, 1.3, 0.6);
    part(head, geo('eyehl', () => new THREE.SphereGeometry(0.017, 6, 6)), white, s * 0.13 + 0.016, 0.03, 0.372);
    part(head, geo('ear', () => new THREE.SphereGeometry(0.07, 8, 6)), skin, s * 0.36, -0.02, 0);
  }
  part(head, geo('mouth', () => new THREE.TorusGeometry(0.05, 0.013, 6, 12, Math.PI)), dark, 0, -0.12, 0.345).rotation.z = Math.PI;
  if (L.blush) for (const s of [-1, 1]) { const b = part(head, geo('blush', () => new THREE.CircleGeometry(0.06, 14)), M('#ff8fa3'), s * 0.21, -0.07, 0.305); b.rotation.y = s * 0.6; b.castShadow = false; }
  hairParts(L, head, hairM, hat);
  for (const a of L.acc || []) accessory(a, head, M, L);
  propParts(L.prop, aR.hand, aL.hand, M, accentC);
  if (def.cost >= 4) {
    const cape = part(body, geo('cape', () => new THREE.PlaneGeometry(0.62, 0.72)), toon(def.cost === 5 ? '#d23c4a' : '#5b4fc9', { side: THREE.DoubleSide }), 0, 0.5, -0.29);
    cape.rotation.x = 0.16; mats.push(cape.material);
  }
  if (def.cost === 5) {
    const crown = part(head, geo('crown', () => new THREE.CylinderGeometry(0.17, 0.2, 0.15, 6, 1, true)), toon('#ffcf3a', { side: THREE.DoubleSide }), 0, 0.47, 0);
    crown.rotation.z = -0.12; mats.push(crown.material);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(crown, geo('gem', () => new THREE.SphereGeometry(0.035, 6, 5)), M(i % 2 ? '#ff5c7a' : '#5ad1ff'), Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17); }
  }
  return { root, body, head, armL: aL.g, armR: aR.g, legL, legR, mats, height: 1.62, kind: 'human' };
}
function makeMonster(def) {
  const mats = [], M = c => { const m = toon(c); mats.push(m); return m; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const dark = M('#2a2135'), white = M('#ffffff'), c = M(def.color);
  const eyes = (parent, x, y, z, s = 1) => { for (const k of [-1, 1]) { part(parent, geo('meye', () => new THREE.SphereGeometry(0.06, 8, 6)), dark, x + k * 0.14 * s, y, z).scale.setScalar(s); part(parent, geo('eyehl', () => new THREE.SphereGeometry(0.017, 6, 6)), white, x + k * 0.14 * s + 0.02, y + 0.03, z + 0.05 * s); } };
  let height = 1, scale = 1, head = body;
  if (def.id === 'm1' || def.id === 'm2') {
    const s = part(body, geo('slime', () => new THREE.SphereGeometry(0.5, 22, 16)), toon(def.color, { transparent: true, opacity: 0.92 }), 0, 0.36, 0, 0.05);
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
const ringG = new THREE.RingGeometry(0.46, 0.58, 30);
const hitG = new THREE.CylinderGeometry(0.7, 0.7, 2.2, 8);
const hitM = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const fxLayer = document.getElementById('fx');
const stunG = new THREE.OctahedronGeometry(0.07), stunM = new THREE.MeshBasicMaterial({ color: 0xffd447 });

function createModel(def, star) {
  const m = def.monster ? makeMonster(def) : makeHuman(def);
  m.def = def; m.star = star;
  const s = def.monster ? m.baseScale * CHAR : STAR_SCALE[star];
  m.body.scale.setScalar(s); m.scale = s;
  m.ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: def.monster ? 0x6f8a5a : COST_COLOR[def.cost], transparent: true, opacity: 0.95 }));
  m.ring.rotation.x = -Math.PI / 2; m.ring.position.y = 0.03; m.ring.scale.setScalar(def.monster ? Math.min(1.5, m.baseScale) : 1.12); m.root.add(m.ring);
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
const projG = new THREE.SphereGeometry(0.1, 10, 8);
function projectile(fromM, toM, color, big) {
  const mesh = new THREE.Mesh(projG, new THREE.MeshBasicMaterial({ color })); mesh.scale.setScalar(big ? 1.8 : 1);
  scene.add(mesh); effects.push({ k: 'proj', mesh, from: fromM, to: toM, t: 0, life: big ? 0.28 : 0.2 });
}
function ring(pos, radius, color) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.copy(pos).setY(0.08); scene.add(mesh);
  effects.push({ k: 'ring', mesh, t: 0, life: 0.5, r: (radius + 0.6) * S3 });
}
function bubble(m, color) {
  const mesh = new THREE.Mesh(geo('bubble', () => new THREE.SphereGeometry(0.75, 20, 14)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
  mesh.position.y = 0.75; m.root.add(mesh); effects.push({ k: 'bubble', mesh, owner: m, t: 0, life: 0.6 });
}
function burst(pos, color) {
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(stunG, new THREE.MeshBasicMaterial({ color })); mesh.scale.setScalar(1.4);
    mesh.position.copy(pos).setY(0.6); scene.add(mesh);
    const a = i / 14 * Math.PI * 2;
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
    } else if (e.k === 'ring') { e.mesh.scale.setScalar(e.r * (0.35 + 0.65 * k)); e.mesh.material.opacity = 1 - k; }
    else if (e.k === 'bubble') { e.mesh.scale.setScalar(0.9 + 0.3 * k); e.mesh.material.opacity = 0.4 * (1 - k); }
    else if (e.k === 'spark') { e.v.y -= 9 * dt; e.mesh.position.addScaledVector(e.v, dt); e.mesh.rotation.x += dt * 8; }
  }
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    if (e.t >= e.life) { (e.mesh.parent || scene).remove(e.mesh); if (e.mesh.geometry !== projG && e.mesh.geometry !== stunG && e.k === 'ring') e.mesh.geometry.dispose(); e.mesh.material.dispose(); effects.splice(i, 1); }
  }
}

// ───── 전투 이벤트 → 연출 ─────
let battleRef = null;
const bkey = u => 'b' + u.uid;
function consumeEvents() {
  const B = G && G.battle; if (!B || !B.events) return;
  const mm = u => models.get(bkey(u));
  for (const e of B.events) {
    if (e.k === 'atk') { const a = mm(e.from), b = mm(e.to); if (a) a.atkT = 0.3; if (a && b && e.ranged) projectile(a, b, 0xfff0b0, false); }
    else if (e.k === 'bolt') { const a = mm(e.from), b = mm(e.to); if (a && b) projectile(a, b, new THREE.Color(e.color).getHex(), true); }
    else if (e.k === 'dmg') { const m = mm(e.u); if (m) { m.flashT = 0.12; floatText(m, e.v, e.crit ? 'crit' : e.kind === 'magic' ? 'magic' : 'phys'); } }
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
    m.ring.visible = false;
  } else m.ring.visible = true;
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

// ───── 카메라 맞추기: 보드가 HUD 사이 빈 공간에 꽉 차게 ─────
let W = 1, H = 1;
const camTarget = new THREE.Vector3(0, 0, 0.9), EL = THREE.MathUtils.degToRad(47);
const camDir = new THREE.Vector3(0, Math.sin(EL), Math.cos(EL));
const BOUNDS = [[-6.7, 0, -6.7], [6.7, 0, -6.7], [-6.6, 0, 8.4], [6.6, 0, 8.4], [-6.2, 2.2, -6.2], [6.2, 2.2, -6.2], [0, 2.4, -6.2]];
function placeCam(d) { camera.position.copy(camTarget).addScaledVector(camDir, d); camera.lookAt(camTarget); camera.updateMatrixWorld(); }
function fits(fr) {
  for (const b of BOUNDS) { const s = screenOf(tmpV.set(...b), scr); if (s.x < fr.left || s.x > fr.right || s.y < fr.top || s.y > fr.bottom) return false; }
  return true;
}
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  renderer.setSize(W, H, false); camera.aspect = W / H;
  const fr = document.getElementById('stage').getBoundingClientRect();
  const cx = fr.left + fr.width / 2, cy = fr.top + fr.height / 2;
  camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  let lo = 4, hi = 160;
  for (let i = 0; i < 26; i++) { const d = (lo + hi) / 2; placeCam(d); if (fits(fr)) hi = d; else lo = d; }
  placeCam(hi);
  scene.fog.near = hi * 1.1; scene.fog.far = hi * 3.2;
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(document.getElementById('stage'));

// ───── 끌어서 배치 ─────
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pointerRay(e) { ndc.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1); ray.setFromCamera(ndc, camera); }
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
function overShop(e) { const r = document.getElementById('shopbar').getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }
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
    sellZone.classList.remove('hidden');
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
  if (overShop(e)) { sellLoc(d.loc); return; }
  moveUnit(d.loc, locFromPoint(groundPoint(e)));
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', () => { drag = null; hlHex.visible = hlSq.visible = false; sellZone.classList.add('hidden'); });

// ───── 초상화(상점 카드 · 도감용) ─────
function makePortraits() {
  const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(200, 200);
  const sc = new THREE.Scene(); addLights(sc, false);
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
window.View = { cancelDrag() { drag = null; hlHex.visible = hlSq.visible = false; sellZone.classList.add('hidden'); } };
window.PORTRAITS = makePortraits();
renderCodex();
resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  gameTick(dt);
  consumeEvents();
  sync();
  const sdt = dt * (G && G.phase === 'combat' ? G.speed : 1);
  for (const m of models.values()) animate(m, G && G.phase === 'combat' && m.mode === 'battle' ? sdt : dt);
  updateEffects(sdt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.body.classList.add('ready');
