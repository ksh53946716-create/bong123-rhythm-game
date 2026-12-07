'use strict';
// ───────── 게임 진행 · AI 플레이어 · 화면 ─────────
const $ = s => document.querySelector(s);
const BOT_NAMES = ['파란하늘', '졸린곰', '치킨러버', '새벽감성', '만두킹', '고양이집사', '라면장인'];
const PCOLORS = ['#f2b53a', '#4cc36a', '#3d95f0', '#ff6fb5', '#b76af5', '#ff8a4c', '#5ad1ff', '#e05252'];
const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

let G = null, uidSeq = 1;
const me = () => G.players[0];
const mkUnit = (id, star = 1) => ({ uid: uidSeq++, id, star });
const defOf = u => UNIT_BY_ID[u.id];

// ───── 기물 풀 · 상점 ─────
function drawFromPool(cost) {
  const cands = UNITS.filter(u => u.cost === cost && G.pool[u.id] > 0);
  const tot = cands.reduce((s, u) => s + G.pool[u.id], 0);
  if (!tot) return null;
  let x = Math.random() * tot;
  for (const u of cands) { x -= G.pool[u.id]; if (x < 0) { G.pool[u.id]--; return u.id; } }
  const u = cands[cands.length - 1]; G.pool[u.id]--; return u.id;
}
function rollCost(level) {
  const o = SHOP_ODDS[level]; let x = Math.random() * 100;
  for (let i = 0; i < 5; i++) { x -= o[i]; if (x < 0) return i + 1; }
  return 1;
}
function rollShop(p) {
  for (const id of p.shop) if (id) G.pool[id]++;
  p.shop = [];
  for (let i = 0; i < 5; i++) {
    const c = rollCost(p.level); let id = drawFromPool(c);
    for (let k = 1; !id && k < 5; k++) id = drawFromPool(c - k) || drawFromPool(c + k);
    p.shop.push(id);
  }
}
const returnUnit = u => { G.pool[u.id] += 3 ** (u.star - 1); };

// ───── 보드 · 벤치 ─────
function boardUnits(p) {
  return Object.entries(p.board).map(([k, u]) => { const [r, c] = k.split(',').map(Number); return { u, r, c, k }; });
}
const boardCount = p => Object.keys(p.board).length;
const benchCount = p => p.bench.filter(Boolean).length;
const freeBench = p => p.bench.findIndex(x => !x);
const teamOf = p => boardUnits(p).map(({ u, r, c }) => ({ def: defOf(u), star: u.star, r, c }));
function ownedCount(p, id, star) {
  let n = 0;
  for (const { u } of boardUnits(p)) if (u.id === id && (star == null || u.star === star)) n++;
  for (const u of p.bench) if (u && u.id === id && (star == null || u.star === star)) n++;
  return n;
}
function tryMerge(p, id, star, extra) {
  if (star >= 3) return false;
  const locs = [];
  for (const { u, k } of boardUnits(p)) if (u.id === id && u.star === star) locs.push({ t: 'b', k });
  p.bench.forEach((u, i) => { if (u && u.id === id && u.star === star) locs.push({ t: 'n', i }); });
  if (extra && extra.star === star) locs.push({ t: 'x' });
  if (locs.length < 3) return false;
  const use = locs.slice(0, 3);
  for (const l of use) { if (l.t === 'b') delete p.board[l.k]; else if (l.t === 'n') p.bench[l.i] = null; }
  const nu = mkUnit(id, star + 1), f = use[0];
  if (f.t === 'b') p.board[f.k] = nu; else p.bench[f.i] = nu;
  if (p.human) { toast(`<b>${UNIT_BY_ID[id].name}</b> ${'★'.repeat(star + 1)} 업그레이드!`); sfx.merge = 0.6; }
  tryMerge(p, id, star + 1);
  return true;
}
function canBuy(p, slot) {
  const id = p.shop[slot]; if (!id) return false;
  if (p.gold < UNIT_BY_ID[id].cost) return false;
  return freeBench(p) >= 0 || ownedCount(p, id, 1) >= 2;
}
function buy(p, slot) {
  if (!canBuy(p, slot)) return false;
  const id = p.shop[slot]; p.gold -= UNIT_BY_ID[id].cost; p.shop[slot] = null;
  const u = mkUnit(id, 1);
  if (ownedCount(p, id, 1) >= 2) tryMerge(p, id, 1, u);
  else p.bench[freeBench(p)] = u;
  return true;
}
const sellValue = u => { const c = defOf(u).cost; return u.star === 1 ? c : c * 3 ** (u.star - 1) - (c > 1 ? 1 : 0); };
function sellAt(p, loc) {
  const u = loc.t === 'b' ? p.board[loc.k] : p.bench[loc.i];
  if (!u) return;
  if (loc.t === 'b') delete p.board[loc.k]; else p.bench[loc.i] = null;
  p.gold += sellValue(u); returnUnit(u);
}
function addXp(p, n) {
  if (p.level >= MAX_LEVEL) return;
  p.xp += n;
  while (p.level < MAX_LEVEL && p.xp >= XP_NEED[p.level]) { p.xp -= XP_NEED[p.level]; p.level++; if (p.human) toast(`레벨 업! <b>Lv ${p.level}</b> · 배치 ${p.level}명`); }
  if (p.level >= MAX_LEVEL) p.xp = 0;
}
function buyXp(p) { if (p.gold < XP_COST || p.level >= MAX_LEVEL) return false; p.gold -= XP_COST; addXp(p, XP_GAIN); return true; }
function reroll(p) { if (p.gold < REROLL_COST) return false; p.gold -= REROLL_COST; rollShop(p); return true; }

// 배치: 근거리는 앞줄, 원거리는 뒷줄
function placeUnits(p, list) {
  const free = (rows) => { for (const r of rows) for (const c of COL_ORDER) if (!p.board[`${r},${c}`]) return `${r},${c}`; return null; };
  for (const u of list) {
    const melee = ROLE_BASE[defOf(u).role].range === 1;
    const k = free(melee ? [4, 5, 6, 7] : [7, 6, 5, 4]);
    if (k) p.board[k] = u;
  }
}
const unitScore = (p, u) => defOf(u).cost * [0, 1, 3, 8][u.star] + defOf(u).traits.filter(t => p.fav.includes(t)).length * 1.5;
function autoFill(p) {
  const room = p.level - boardCount(p); if (room <= 0) return;
  const cand = p.bench.map((u, i) => ({ u, i })).filter(x => x.u).sort((a, b) => unitScore(p, b.u) - unitScore(p, a.u)).slice(0, room);
  for (const { i } of cand) p.bench[i] = null;
  placeUnits(p, cand.map(x => x.u));
}

// ───── AI 플레이어 ─────
function levelTarget() {
  const s = G.stage, r = G.round;
  if (s <= 1) return 1; if (s === 2) return r >= 5 ? 5 : 4; if (s === 3) return r >= 2 ? 6 : 5;
  if (s === 4) return 7; if (s === 5) return 8; return 9;
}
function botSellWorst(p, keepId) {
  let worst = -1, ws = 1e9;
  p.bench.forEach((u, i) => {
    if (!u || u.id === keepId || ownedCount(p, u.id, u.star) >= 2) return;
    const s = unitScore(p, u); if (s < ws) { ws = s; worst = i; }
  });
  if (worst < 0) return false;
  sellAt(p, { t: 'n', i: worst }); return true;
}
function botBuyPass(p, reserve) {
  for (let i = 0; i < 5; i++) {
    const id = p.shop[i]; if (!id) continue;
    const d = UNIT_BY_ID[id], triple = ownedCount(p, id, 1) >= 2;
    if (p.gold < d.cost || (p.gold - d.cost < reserve && !triple)) continue;
    const owned = ownedCount(p, id) > 0, fav = d.traits.some(t => p.fav.includes(t));
    const room = boardCount(p) + benchCount(p) < p.level + 2;
    if (!(owned || fav || room)) continue;
    if (freeBench(p) < 0 && !triple && !botSellWorst(p, id)) continue;
    buy(p, i);
  }
}
function botArrange(p) {
  const all = [...boardUnits(p).map(x => x.u), ...p.bench.filter(Boolean)];
  p.board = {}; p.bench = Array(BENCH_SIZE).fill(null);
  all.sort((a, b) => unitScore(p, b) - unitScore(p, a));
  const chosen = [];
  for (const u of all) if (chosen.length < p.level && !chosen.some(c => c.id === u.id)) chosen.push(u);
  for (const u of all) if (chosen.length < p.level && !chosen.includes(u)) chosen.push(u);
  const tankFirst = { '탱커': 0, '전사': 1, '암살자': 2, '서포터': 3, '저격수': 4 };
  chosen.sort((a, b) => tankFirst[defOf(a).role] - tankFirst[defOf(b).role]);
  placeUnits(p, chosen);
  const rest = all.filter(u => !chosen.includes(u));
  rest.forEach((u, i) => { if (i < BENCH_SIZE) p.bench[i] = u; else { p.gold += sellValue(u); returnUnit(u); } });
}
function botPlan(p) {
  const s = G.stage, low = p.hp <= 40;
  const reserve = low ? 0 : s <= 2 ? (s === 2 ? 10 : 0) : s === 3 ? 30 : 50;
  const target = levelTarget() + (low && s >= 4 ? 1 : 0);
  while (p.level < Math.min(MAX_LEVEL, target) && p.gold >= XP_COST && (p.gold - XP_COST >= Math.min(reserve, 20) || low)) buyXp(p);
  botBuyPass(p, reserve);
  for (let g = 0; g < 25; g++) {
    const want = (low && p.gold >= REROLL_COST + 2) || (s >= 3 && p.gold >= reserve + 6) || (s >= 5 && p.gold >= 20);
    if (!want) break;
    reroll(p); botBuyPass(p, low ? 0 : reserve);
  }
  while (p.gold >= 56 && p.level < MAX_LEVEL) buyXp(p);
  botArrange(p);
}

// ───── 라운드 진행 ─────
const roundLabel = () => `${G.stage}-${G.round}`;
const isPvE = () => G.stage === 1 || G.round === 6;
function nextRound() {
  G.round++;
  if (G.stage === 1 && G.round > 3) { G.stage = 2; G.round = 1; }
  else if (G.round > 6) { G.stage++; G.round = 1; }
}
function pickFav() { const names = Object.keys(TRAITS); return shuffle(names.slice()).slice(0, 2); }

function newGame() {
  uidSeq = 1;
  G = { players: [], stage: 1, round: 1, phase: 'plan', timer: 0, pool: {}, view: 0, battle: null, fights: [], fx: [], speed: 1, acc: 0, endWait: 0, over: false };
  for (const u of UNITS) G.pool[u.id] = POOL_SIZE[u.cost];
  for (let i = 0; i < 8; i++) G.players.push({
    idx: i, name: i === 0 ? '나' : BOT_NAMES[i - 1], human: i === 0, color: PCOLORS[i], hp: 100, gold: 0, level: 1, xp: 0,
    bench: Array(BENCH_SIZE).fill(null), board: {}, shop: [], streak: 0, alive: true, place: 0, fav: pickFav(), lastOpp: -1, last: null,
  });
  for (const p of G.players) { const id = drawFromPool(1); if (id) p.bench[0] = mkUnit(id); }
  closeInfo();
  startPlanning(true);
}

function startPlanning(first) {
  G.phase = 'plan'; G.battle = null; G.view = 0; G.fx = [];
  for (const p of G.players) {
    if (!p.alive) continue;
    if (!first) {
      const base = G.stage === 1 ? 3 : 5, interest = Math.min(5, Math.floor(p.gold / 10));
      const s = Math.abs(p.streak), sb = s >= 5 ? 3 : s >= 4 ? 2 : s >= 2 ? 1 : 0;
      p.gold += base + interest + sb; addXp(p, 2);
      if (p.human) toast(`+${base + interest + sb}G <small>기본 ${base} · 이자 ${interest}${sb ? ` · ${p.streak > 0 ? '연승' : '연패'} ${sb}` : ''}</small>`);
    } else p.gold = 3;
    rollShop(p);
  }
  for (const p of G.players) if (p.alive && !p.human) botPlan(p);
  G.timer = G.stage === 1 ? 20 : 30;
  banner(`${roundLabel()}`, isPvE() ? '몬스터 라운드 · 준비' : '플레이어 대전 · 준비');
  renderAll();
}

function monstersFor() {
  const s = G.stage, r = G.round, M = MONSTERS;
  const scale = (d, k) => k === 1 ? d : { ...d, hp: Math.round(d.hp * k), ad: Math.round(d.ad * k) };
  let list;
  if (s === 1) list = r === 1 ? [M.slime, M.slime] : r === 2 ? [M.slime, M.slime, M.slime] : [M.slime, M.bigSlime, M.slime];
  else if (s === 2) list = [M.wolf, M.wolf, M.wolf];
  else if (s === 3) list = [M.wolf, M.golem, M.golem, M.wolf];
  else if (s === 4) list = [M.dragon];
  else list = [M.golem, M.dragon, M.golem].map(d => scale(d, 1 + 0.35 * (s - 4)));
  const cols = { 1: [3], 2: [2, 4], 3: [2, 3, 4], 4: [1, 2, 4, 5] }[list.length] || COL_ORDER;
  return list.map((def, i) => ({ def, star: 1, r: 5, c: cols[i] }));
}

function pairPlayers(alive) {
  let best = null, bestScore = 1e9;
  for (let t = 0; t < 40; t++) {
    const a = shuffle(alive.slice()); let sc = 0;
    for (let i = 0; i + 1 < a.length; i += 2) if (a[i].lastOpp === a[i + 1].idx) sc++;
    if (sc < bestScore) { bestScore = sc; best = a; if (!sc) break; }
  }
  const fights = [];
  for (let i = 0; i + 1 < best.length; i += 2) {
    let a = best[i], b = best[i + 1];
    if (b.human) [a, b] = [b, a];
    fights.push({ a, b });
  }
  if (best.length % 2) {
    const a = best[best.length - 1], others = best.filter(p => p !== a);
    fights.push({ a, b: others[rnd(others.length)], ghost: true });
  }
  return fights;
}

function startCombat() {
  if (G.phase !== 'plan') return;
  drag = null; G.view = 0;
  autoFill(me());
  G.phase = 'combat'; G.acc = 0; G.endWait = 1.4; G.fx = [];
  const alive = G.players.filter(p => p.alive);
  G.fights = isPvE() ? alive.map(a => ({ a, mon: monstersFor() })) : pairPlayers(alive);
  for (const f of G.fights) {
    const visual = f.a.human;
    f.battle = new Battle(teamOf(f.a), f.mon || teamOf(f.b), { visual });
    if (visual) { G.battle = f.battle; G.myFight = f; } else f.battle.runToEnd();
  }
  const f = G.myFight;
  banner(roundLabel(), f.mon ? '몬스터 등장!' : `vs ${f.b.name}${f.ghost ? ' (유령)' : ''}`);
  renderAll();
}

function pveReward(p) {
  const cost = G.stage === 1 ? 1 + rnd(2) : Math.min(5, G.stage - 1);
  const id = drawFromPool(cost);
  const slot = freeBench(p);
  if (id && slot >= 0) {
    const u = mkUnit(id);
    if (ownedCount(p, id, 1) >= 2) tryMerge(p, id, 1, u); else p.bench[slot] = u;
    if (p.human) toast(`전리품: <b style="color:${COST_COLOR[cost]}">${UNIT_BY_ID[id].name}</b> 획득!`);
  } else { if (id) G.pool[id]++; p.gold += cost + 1; if (p.human) toast(`전리품: +${cost + 1}G`); }
  if (G.stage > 1) p.gold += 2;
}

function endCombat() {
  const stg = G.stage, surv = (b, t) => b.survivors(t);
  const value = list => list.reduce((s, u) => s + (u.def.monster ? 1 : u.star + (u.def.cost >= 4 ? 1 : 0)), 0);
  const win = p => { p.streak = p.streak > 0 ? p.streak + 1 : 1; p.gold += 1; p.last = { w: true }; };
  const lose = (p, d) => { p.streak = p.streak < 0 ? p.streak - 1 : -1; p.hp -= d; p.last = { w: false, d }; };
  for (const f of G.fights) {
    const B = f.battle, w = B.winner;
    if (f.mon) {
      if (w === 0) { pveReward(f.a); f.a.last = { w: true }; }
      else { const d = value(surv(B, 1)) + Math.ceil(STAGE_DMG[stg] / 2); f.a.hp -= d; f.a.last = { w: false, d }; }
      continue;
    }
    const d0 = STAGE_DMG[stg] + value(surv(B, 0)), d1 = STAGE_DMG[stg] + value(surv(B, 1));
    if (w === 0) { win(f.a); if (!f.ghost) lose(f.b, d0); }
    else if (w === 1) { lose(f.a, d1); if (!f.ghost) win(f.b); }
    else { lose(f.a, d1); if (!f.ghost) lose(f.b, d0); }
    f.a.lastOpp = f.b.idx; if (!f.ghost) f.b.lastOpp = f.a.idx;
  }
  const my = me().last;
  if (my) toast(my.w ? '<b style="color:#7be08a">승리!</b>' : `<b style="color:#ff7a6b">패배</b> · 체력 -${my.d}`);

  let aliveN = G.players.filter(p => p.alive).length;
  const dead = G.players.filter(p => p.alive && p.hp <= 0).sort((a, b) => a.hp - b.hp);
  for (const p of dead) {
    p.place = aliveN--; p.alive = false; p.hp = 0;
    for (const { u } of boardUnits(p)) returnUnit(u);
    for (const u of p.bench) if (u) returnUnit(u);
    for (const id of p.shop) if (id) G.pool[id]++;
    p.shop = []; p.board = {}; p.bench = Array(BENCH_SIZE).fill(null);
    if (!p.human) toast(`<b>${esc(p.name)}</b> 탈락 (${p.place}위)`);
  }
  const alive = G.players.filter(p => p.alive);
  if (alive.length === 1) alive[0].place = 1;
  if (!me().alive || alive.length <= 1) { gameOver(); return; }
  nextRound(); startPlanning(false);
}

function gameOver() {
  G.phase = 'over'; G.over = true; renderAll();
  const p = me(), place = p.place || 1;
  $('#overTitle').textContent = place === 1 ? '우승!' : `${place}위`;
  $('#overTitle').style.color = place === 1 ? '#f2d36b' : place <= 4 ? '#9fd7ff' : '#ff9a8a';
  $('#overSub').textContent = place === 1 ? '8명 중 마지막까지 살아남았어요.' : place <= 4 ? '상위권 달성! 조금만 더 하면 우승이에요.' : '다음 판에는 시너지를 노려보세요.';
  const rows = [...G.players].sort((a, b) => a.place - b.place).map(q =>
    `<div class="orow${q.human ? ' me' : ''}"><b>${q.place}위</b><i style="background:${q.color}"></i>${esc(q.name)}</div>`).join('');
  $('#overRank').innerHTML = rows;
  $('#over').classList.remove('hidden');
}

// ───── 화면: 캔버스 ─────
const cv = $('#cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, R = 20, HW = 34, OX = 0, OY = 0, BX = 0, BY = 0, SLOT = 30;
const sfx = { merge: 0 };
function resize() {
  const box = $('#stage').getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  W = box.width; H = box.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s3 = Math.sqrt(3);
  R = Math.max(8, Math.min((W - 12) / (7.5 * s3), (H - 12) / 14.7));
  HW = s3 * R; const bw = 7.5 * HW; SLOT = bw / BENCH_SIZE;
  OX = (W - bw) / 2; OY = (H - (12.5 * R + 0.7 * R + SLOT)) / 2;
  BX = OX; BY = OY + 12.5 * R + 0.7 * R;
}
const hexCenter = (r, c) => [OX + HW * (c + 0.5 + ((r & 1) ? 0.5 : 0)), OY + R + r * 1.5 * R];
const benchCenter = i => [BX + SLOT * (i + 0.5), BY + SLOT / 2];
function hexPath(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
  ctx.closePath();
}
function hitCell(x, y) {
  let best = null, bd = 1e9;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const [hx, hy] = hexCenter(r, c), d = (x - hx) ** 2 + (y - hy) ** 2;
    if (d < bd) { bd = d; best = [r, c]; }
  }
  return bd <= R * R ? best : null;
}
function hitBench(x, y) {
  if (y < BY || y > BY + SLOT) return -1;
  const i = Math.floor((x - BX) / SLOT); return i >= 0 && i < BENCH_SIZE ? i : -1;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function drawUnit(x, y, def, star, o = {}) {
  const rad = R * 0.72;
  ctx.save(); ctx.globalAlpha = o.alpha ?? 1;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + rad * 0.9, rad * 0.85, rad * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  const col = def.monster ? def.color : TRAITS[def.traits[0]].color;
  const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad);
  g.addColorStop(0, shade(col, 0.25)); g.addColorStop(1, shade(col, -0.55));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(2, R * 0.12);
  ctx.strokeStyle = def.monster ? '#1f2a1f' : COST_COLOR[def.cost]; ctx.stroke();
  if (o.team === 1) { ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,90,80,.9)'; ctx.beginPath(); ctx.arc(x, y, rad + ctx.lineWidth + 2, 0, Math.PI * 2); ctx.stroke(); }
  if (o.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${o.flash * 5})`; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); }
  // 이름
  let fs = Math.round(rad * 0.66);
  ctx.font = `${fs}px "Black Han Sans", sans-serif`;
  const tw = ctx.measureText(def.name).width;
  if (tw > rad * 1.75) { fs = Math.floor(fs * rad * 1.75 / tw); ctx.font = `${fs}px "Black Han Sans", sans-serif`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(def.name, x, y - rad * 0.05);
  ctx.fillStyle = '#fff'; ctx.fillText(def.name, x, y - rad * 0.05);
  // 별
  if (!def.monster) {
    const sc = ['', '#d9d9d9', '#f6cf55', '#7fe3ff'][star];
    ctx.font = `${Math.round(rad * 0.48)}px sans-serif`;
    const s = '★'.repeat(star);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(s, x, y + rad * 0.78);
    ctx.fillStyle = sc; ctx.fillText(s, x, y + rad * 0.78);
  }
  if (o.stun > 0) { ctx.font = `${Math.round(rad * 0.6)}px sans-serif`; ctx.fillStyle = '#ffd76a'; ctx.fillText('✦', x + rad * 0.8, y - rad * 0.8); }
  // 체력 · 마나 바
  if (o.bars) {
    const bw = rad * 2.1, bh = Math.max(4, R * 0.16), bx = x - bw / 2, by = y - rad - bh * 2 - 4;
    const tot = Math.max(o.maxHp, o.hp + o.shield);
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2 + (o.maxMana ? bh * 0.6 + 1 : 0));
    ctx.fillStyle = o.team === 0 ? '#59d16b' : '#ee5a4f'; ctx.fillRect(bx, by, bw * o.hp / tot, bh);
    if (o.shield > 0) { ctx.fillStyle = '#f4f4f4'; ctx.fillRect(bx + bw * o.hp / tot, by, bw * o.shield / tot, bh); }
    if (o.maxMana) { ctx.fillStyle = '#4aa3ff'; ctx.fillRect(bx, by + bh + 1, bw * Math.min(1, o.mana / o.maxMana), bh * 0.6); }
  }
  ctx.restore();
}

function unitPos(u) {
  let [x, y] = hexCenter(u.r, u.c);
  if (u.mt > 0) { const [x0, y0] = hexCenter(u.pr, u.pc), k = 1 - u.mt / u.mtMax; x = x0 + (x - x0) * k; y = y0 + (y - y0) * k; }
  if (u.lunge > 0 && u.target && u.range === 1) {
    const [tx, ty] = hexCenter(u.target.r, u.target.c), dx = tx - x, dy = ty - y, L = Math.hypot(dx, dy) || 1, k = Math.sin(u.lunge / 0.12 * Math.PI) * R * 0.3;
    x += dx / L * k; y += dy / L * k;
  }
  return [x, y];
}

let drag = null, hover = null, pointer = { x: 0, y: 0 };
function viewPlayer() { return G.players[G.view] || me(); }

function render() {
  ctx.clearRect(0, 0, W, H);
  if (!G) return;
  const combat = G.phase === 'combat' && G.battle && G.view === 0;
  const dropCell = drag && drag.moved ? hitCell(pointer.x, pointer.y) : null;
  const dropBench = drag && drag.moved ? hitBench(pointer.x, pointer.y) : -1;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const [x, y] = hexCenter(r, c);
    hexPath(x, y, R * 0.95);
    const mine = r >= 4;
    ctx.fillStyle = mine ? 'rgba(216,181,106,.08)' : 'rgba(230,110,90,.05)';
    if (dropCell && dropCell[0] === r && dropCell[1] === c) ctx.fillStyle = mine ? 'rgba(240,220,150,.35)' : 'rgba(255,80,60,.12)';
    ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = mine ? 'rgba(216,181,106,.28)' : 'rgba(230,120,100,.16)'; ctx.stroke();
  }
  const [, ly] = hexCenter(3, 0);
  ctx.strokeStyle = 'rgba(216,181,106,.35)'; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(OX, ly + R * 0.75); ctx.lineTo(OX + 7.5 * HW, ly + R * 0.75); ctx.stroke(); ctx.setLineDash([]);

  if (combat) {
    const B = G.battle;
    for (const u of B.units) {
      if (!u.alive && u.deadT > 0.45) continue;
      const [x, y] = unitPos(u);
      drawUnit(x, y, u.def, u.star, { alpha: u.alive ? 1 : 1 - u.deadT / 0.45, bars: u.alive, hp: u.hp, maxHp: u.maxHp, shield: u.shield, mana: u.mana, maxMana: u.maxMana, team: u.team, flash: u.flash, stun: u.stun });
    }
  } else {
    const p = viewPlayer();
    if (G.phase === 'plan' && G.view === 0) {
      ctx.fillStyle = 'rgba(239,230,210,.18)'; ctx.font = `${Math.round(R * 0.5)}px "Black Han Sans", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const [, y2] = hexCenter(1, 0); ctx.fillText('상대 진영', OX + 3.75 * HW, y2 + R * 0.75);
    }
    for (const { u, r, c, k } of boardUnits(p)) {
      if (drag && drag.moved && drag.from.t === 'b' && drag.from.k === k) continue;
      const [x, y] = hexCenter(r, c); drawUnit(x, y, defOf(u), u.star);
    }
  }
  // 벤치
  const p = viewPlayer();
  for (let i = 0; i < BENCH_SIZE; i++) {
    const [x, y] = benchCenter(i);
    ctx.fillStyle = dropBench === i ? 'rgba(240,220,150,.3)' : 'rgba(255,255,255,.04)';
    ctx.strokeStyle = 'rgba(216,181,106,.22)'; ctx.lineWidth = 1;
    const s = SLOT * 0.92; ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, 6); ctx.fill(); ctx.stroke();
    const u = p.bench[i];
    if (u && !(drag && drag.moved && drag.from.t === 'n' && drag.from.i === i)) drawUnit(x, y, defOf(u), u.star);
  }
  // 효과
  for (const f of G.fx) drawFx(f);
  // 끌고 있는 기물
  if (drag && drag.moved) drawUnit(pointer.x, pointer.y - R * 0.3, defOf(drag.u), drag.u.star, { alpha: 0.9 });
}

// ───── 전투 효과 ─────
function consumeEvents() {
  const B = G.battle; if (!B || !B.events) return;
  for (const e of B.events) {
    if (e.k === 'atk' && e.ranged) G.fx.push({ k: 'proj', from: e.from, to: e.to, t: 0, life: 0.18, color: '#ffe7a8' });
    else if (e.k === 'bolt') G.fx.push({ k: 'proj', from: e.from, to: e.to, t: 0, life: 0.25, color: e.color, big: true });
    else if (e.k === 'dmg') {
      const [x, y] = unitPos(e.u);
      G.fx.push({ k: 'num', x: x + (Math.random() - 0.5) * R * 0.6, y: y - R * 0.5, text: e.v, t: 0, life: 0.7,
        color: e.crit ? '#ffd23f' : e.kind === 'magic' ? '#c9a5ff' : '#fff1dd', size: e.crit ? 1.25 : e.kind === 'magic' ? 1.05 : 0.85 });
    } else if (e.k === 'heal') { const [x, y] = unitPos(e.u); G.fx.push({ k: 'num', x, y: y - R * 0.6, text: '+' + e.v, t: 0, life: 0.7, color: '#7be08a', size: 0.9 }); }
    else if (e.k === 'cast') G.fx.push({ k: 'label', u: e.u, text: e.name, t: 0, life: 0.9 });
    else if (e.k === 'ring') { const [x, y] = hexCenter(e.r, e.c); G.fx.push({ k: 'ring', x, y, rad: (e.radius + 0.6) * HW, t: 0, life: 0.45, color: e.color }); }
    else if (e.k === 'shield') G.fx.push({ k: 'aura', u: e.u, t: 0, life: 0.5, color: e.color || '#ffffff' });
  }
  B.events.length = 0;
}
function drawFx(f) {
  const k = f.t / f.life;
  ctx.save();
  if (f.k === 'proj') {
    const [x0, y0] = unitPos(f.from), [x1, y1] = unitPos(f.to);
    const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k;
    ctx.fillStyle = f.color; ctx.shadowColor = f.color; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(x, y, f.big ? R * 0.22 : R * 0.12, 0, Math.PI * 2); ctx.fill();
  } else if (f.k === 'num') {
    ctx.globalAlpha = 1 - k * k; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(R * 0.55 * f.size)}px "Black Han Sans", sans-serif`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; const y = f.y - k * R * 0.9;
    ctx.strokeText(f.text, f.x, y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, y);
  } else if (f.k === 'label') {
    const [x, y] = unitPos(f.u);
    ctx.globalAlpha = k < 0.8 ? 1 : (1 - k) * 5; ctx.textAlign = 'center';
    ctx.font = `${Math.round(R * 0.42)}px "Black Han Sans", sans-serif`;
    const ty = y - R * 1.55 - k * R * 0.3;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(f.text, x, ty); ctx.fillStyle = '#ffe08a'; ctx.fillText(f.text, x, ty);
  } else if (f.k === 'ring') {
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.color; ctx.lineWidth = 3 + 4 * (1 - k);
    ctx.beginPath(); ctx.arc(f.x, f.y, f.rad * (0.4 + 0.6 * k), 0, Math.PI * 2); ctx.stroke();
  } else if (f.k === 'aura') {
    const [x, y] = unitPos(f.u); ctx.globalAlpha = 0.7 * (1 - k); ctx.strokeStyle = f.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, R * (0.75 + 0.35 * k), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// ───── 입력: 끌어서 배치 ─────
function locAt(x, y) {
  const cell = hitCell(x, y);
  if (cell && cell[0] >= 4) return { t: 'b', k: `${cell[0]},${cell[1]}` };
  const i = hitBench(x, y);
  return i >= 0 ? { t: 'n', i } : null;
}
const unitAt = (p, loc) => !loc ? null : loc.t === 'b' ? p.board[loc.k] : p.bench[loc.i];
function setAt(p, loc, u) { if (loc.t === 'b') { if (u) p.board[loc.k] = u; else delete p.board[loc.k]; } else p.bench[loc.i] = u || null; }
function overShop(cx, cy) { const r = $('#shopbar').getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }

cv.addEventListener('pointerdown', e => {
  if (!G || G.over) return;
  const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  pointer = { x, y };
  if (G.phase === 'combat' && G.battle && G.view === 0) {
    const cell = hitCell(x, y);
    const u = cell && G.battle.units.find(u => u.alive && u.r === cell[0] && u.c === cell[1]);
    if (u) showUnitInfo(u.def, u.star); else closeInfo();
    return;
  }
  const p = viewPlayer();
  let loc = locAt(x, y);
  if (!loc && G.view !== 0) { const cell = hitCell(x, y); if (cell) loc = { t: 'b', k: `${cell[0]},${cell[1]}` }; }
  const u = unitAt(p, loc);
  if (!u) { closeInfo(); return; }
  if (G.view !== 0 || G.phase !== 'plan') { showUnitInfo(defOf(u), u.star); return; }
  drag = { from: loc, u, sx: x, sy: y, moved: false, cx: e.clientX, cy: e.clientY };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  const b = cv.getBoundingClientRect(); pointer = { x: e.clientX - b.left, y: e.clientY - b.top };
  hover = G && G.phase === 'plan' && G.view === 0 ? locAt(pointer.x, pointer.y) : null;
  if (!drag) return;
  drag.cx = e.clientX; drag.cy = e.clientY;
  if (!drag.moved && Math.hypot(pointer.x - drag.sx, pointer.y - drag.sy) > 6) { drag.moved = true; $('#sellZone').classList.remove('hidden'); $('#sellZone').textContent = `여기에 놓으면 판매 +${sellValue(drag.u)}G`; }
  if (drag.moved) $('#sellZone').classList.toggle('on', overShop(e.clientX, e.clientY));
});
function endDrag(e) {
  if (!drag) return;
  const d = drag; drag = null; $('#sellZone').classList.add('hidden');
  if (!d.moved) { showUnitInfo(defOf(d.u), d.u.star, d.from); return; }
  const p = me();
  if (overShop(e.clientX, e.clientY)) { sellAt(p, d.from); closeInfo(); renderAll(); return; }
  const to = locAt(pointer.x, pointer.y);
  if (!to || (to.t === d.from.t && (to.k === d.from.k && to.i === d.from.i))) return;
  const other = unitAt(p, to);
  if (to.t === 'b' && d.from.t === 'n' && !other && boardCount(p) >= p.level) { toast(`배치 가능 인원은 <b>${p.level}명</b>이에요. 레벨을 올려보세요.`); return; }
  setAt(p, d.from, other); setAt(p, to, d.u);
  renderAll();
}
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', () => { drag = null; $('#sellZone').classList.add('hidden'); });

document.addEventListener('keydown', e => {
  if (!G || G.phase !== 'plan' || G.over || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'd') doReroll(); else if (k === 'f') doXp();
  else if (k === 'e' && hover) { if (unitAt(me(), hover)) { sellAt(me(), hover); closeInfo(); renderAll(); } }
});

// ───── 화면: DOM ─────
function doReroll() { if (G.phase === 'plan' && reroll(me())) renderAll(); }
function doXp() { if (G.phase === 'plan' && buyXp(me())) renderAll(); }
$('#rollBtn').onclick = doReroll;
$('#xpBtn').onclick = doXp;
$('#readyBtn').onclick = () => { if (G && G.phase === 'plan') startCombat(); };
$('#speedBtn').onclick = () => { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 4 : 1; $('#speedBtn').textContent = `×${G.speed}`; };
$('#backBtn').onclick = () => { G.view = 0; closeInfo(); renderAll(); };

function renderAll() { renderHud(); renderShop(); renderPlayers(); renderTraits(); }

function renderHud() {
  const p = me();
  $('#rnd').textContent = roundLabel();
  $('#phase').textContent = G.phase === 'plan' ? (isPvE() ? '몬스터 · 준비' : '대전 · 준비') : G.phase === 'combat' ? '전투 중' : '게임 종료';
  $('#hp').textContent = Math.max(0, p.hp);
  $('#gold').textContent = p.gold;
  $('#lv').textContent = p.level;
  const need = XP_NEED[p.level];
  $('#xpTxt').textContent = p.level >= MAX_LEVEL ? 'MAX' : `${p.xp}/${need}`;
  $('#xpFill').style.width = p.level >= MAX_LEVEL ? '100%' : `${100 * p.xp / need}%`;
  const bc = boardCount(p), cnt = $('#boardCnt');
  cnt.textContent = `배치 ${bc}/${p.level}`;
  cnt.classList.toggle('warn', G.phase === 'plan' && bc < p.level && benchCount(p) > 0);
  const plan = G.phase === 'plan';
  $('#readyBtn').classList.toggle('hidden', !plan);
  $('#speedBtn').classList.toggle('hidden', G.phase !== 'combat');
  $('#rollBtn').disabled = !plan || p.gold < REROLL_COST;
  $('#xpBtn').disabled = !plan || p.gold < XP_COST || p.level >= MAX_LEVEL;
  const odds = SHOP_ODDS[p.level];
  $('#odds').innerHTML = odds.map((v, i) => `<span style="color:${COST_COLOR[i + 1]}">${v}%</span>`).join('');
  const scouting = G.view !== 0;
  $('#scout').classList.toggle('hidden', !scouting);
  if (scouting) $('#scoutName').textContent = `${viewPlayer().name}의 보드 정찰 중`;
  $('#streak').textContent = p.streak >= 2 ? `🔥${p.streak}연승` : p.streak <= -2 ? `💧${-p.streak}연패` : '';
}

function renderShop() {
  const p = me(), plan = G.phase === 'plan';
  $('#shop').innerHTML = p.shop.map((id, i) => {
    if (!id) return `<div class="card empty"></div>`;
    const d = UNIT_BY_ID[id], owned = ownedCount(p, id), will = ownedCount(p, id, 1) >= 2;
    const dis = !plan || !canBuy(p, i);
    return `<button class="card${will ? ' glow' : ''}" data-i="${i}" ${dis ? 'disabled' : ''} style="--cc:${COST_COLOR[d.cost]};--tc:${TRAITS[d.traits[0]].color}">
      <span class="cname">${d.name}</span>
      <span class="ctr">${d.traits.map(t => `<i style="color:${TRAITS[t].color}">${t}</i>`).join('')}</span>
      <span class="ccost">${d.cost}G</span>
      ${owned ? `<span class="cown">${will ? '★★ 가능' : '보유 ' + owned}</span>` : ''}
      <span class="cinfo" data-info="${id}">i</span>
    </button>`;
  }).join('');
}
$('#shop').addEventListener('click', e => {
  const inf = e.target.closest('[data-info]');
  if (inf) { e.stopPropagation(); showUnitInfo(UNIT_BY_ID[inf.dataset.info], 1); return; }
  const c = e.target.closest('.card[data-i]');
  if (c && G.phase === 'plan' && buy(me(), +c.dataset.i)) renderAll();
});

function renderPlayers() {
  const list = [...G.players].sort((a, b) => (b.alive - a.alive) || (b.hp - a.hp) || (a.place - b.place));
  const opp = G.phase === 'combat' && G.myFight && G.myFight.b ? G.myFight.b.idx : -1;
  $('#players').innerHTML = list.map(p => `
    <button class="pl${p.human ? ' me' : ''}${p.alive ? '' : ' dead'}${G.view === p.idx ? ' view' : ''}" data-p="${p.idx}">
      <i class="pdot" style="background:${p.color}"></i>
      <span class="pname">${esc(p.name)}${opp === p.idx ? ' <b class="vs">⚔</b>' : ''}</span>
      <span class="php">${p.alive ? p.hp : p.place + '위'}</span>
      <span class="pbar"><i style="width:${Math.max(0, p.hp)}%;background:${p.color}"></i></span>
      <span class="plv">Lv${p.level}</span>
    </button>`).join('');
}
$('#players').addEventListener('click', e => {
  const b = e.target.closest('.pl'); if (!b || !G) return;
  const i = +b.dataset.p, p = G.players[i];
  if (G.phase !== 'plan') { toast('정찰은 준비 단계에서만 할 수 있어요.'); return; }
  if (!p.alive) return;
  G.view = i; closeInfo(); renderAll();
});

function renderTraits() {
  const p = G.phase === 'combat' ? me() : viewPlayer();
  const st = traitStatus(boardUnits(p).map(x => defOf(x.u)));
  $('#traits').innerHTML = st.length ? st.map(t => {
    const T = TRAITS[t.name], tier = t.level === 0 ? '' : t.level === t.bp.length ? 'gold' : 'bronze';
    return `<button class="tr ${tier}" data-t="${t.name}" style="--tc:${T.color}">
      <span class="ticon">${t.name[0]}</span>
      <span class="tname">${t.name}</span>
      <span class="tbp">${t.bp.map(b => `<b class="${t.count >= b ? 'on' : ''}">${b}</b>`).join('<i>›</i>')}</span>
      <span class="tcnt">${t.count}</span>
    </button>`;
  }).join('') : '<div class="tempty">기물을 보드에 올리면<br>시너지가 표시돼요</div>';
}
$('#traits').addEventListener('click', e => { const b = e.target.closest('.tr'); if (b) showTraitInfo(b.dataset.t); });

function showUnitInfo(def, star, loc) {
  const u = buildUnit(def, star, 0, 0, 0);
  const owned = loc && G && G.phase === 'plan' && G.view === 0;
  const s = def.skill;
  $('#info').innerHTML = `
    <div class="ihead" style="--cc:${def.monster ? def.color : COST_COLOR[def.cost]}">
      <b>${def.name}</b>${def.monster ? '' : `<span class="istar">${'★'.repeat(star)}</span><span class="icost">${def.cost}코스트</span>`}
      <button class="ix" onclick="closeInfo()">×</button>
    </div>
    ${def.monster ? '<p class="idesc">PvE 몬스터예요. 이기면 전리품을 얻어요.</p>' : `<div class="itr">${def.traits.map(t => `<button class="chip" style="--tc:${TRAITS[t].color}" onclick="showTraitInfo('${t}')">${t}</button>`).join('')}</div>`}
    <div class="istats">
      <span>체력 <b>${u.maxHp}</b></span><span>공격력 <b>${Math.round(u.ad)}</b></span><span>공격 속도 <b>${u.baseAs.toFixed(2)}</b></span>
      <span>사거리 <b>${u.range}</b></span><span>방어력 <b>${u.armor}</b></span><span>마법 저항 <b>${u.mr}</b></span>
    </div>
    ${s ? `<div class="iskill"><div><b>${s.name}</b><small>마나 ${s.start}/${s.mana}</small></div><p>${skillText(def)}</p></div>` : ''}
    ${owned ? `<button class="isell" onclick="sellFromInfo()">판매 +${sellValue(unitAt(me(), loc))}G <small>(E)</small></button>` : ''}`;
  $('#info').dataset.loc = loc ? JSON.stringify(loc) : '';
  $('#info').classList.remove('hidden');
}
function sellFromInfo() {
  const loc = JSON.parse($('#info').dataset.loc || 'null'); if (!loc) return;
  sellAt(me(), loc); closeInfo(); renderAll();
}
function showTraitInfo(name) {
  const T = TRAITS[name];
  const units = UNITS.filter(u => u.traits.includes(name)).sort((a, b) => a.cost - b.cost);
  $('#info').innerHTML = `
    <div class="ihead" style="--cc:${T.color}"><b>${name}</b><button class="ix" onclick="closeInfo()">×</button></div>
    <p class="idesc">${T.desc}</p>
    <ul class="ilv">${T.bp.map((b, i) => `<li><b>(${b})</b> ${T.lv[i]}</li>`).join('')}</ul>
    <div class="iunits">${units.map(u => `<span style="--cc:${COST_COLOR[u.cost]}">${u.name}<small>${u.cost}</small></span>`).join('')}</div>`;
  $('#info').dataset.loc = '';
  $('#info').classList.remove('hidden');
}
function closeInfo() { $('#info').classList.add('hidden'); }

let toastT = 0;
function toast(html) {
  const el = document.createElement('div'); el.className = 'tst'; el.innerHTML = html;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2200); setTimeout(() => el.remove(), 2600);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}
function banner(big, small) {
  const b = $('#banner'); b.innerHTML = `<b>${big}</b><span>${esc(small)}</span>`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

// ───── 메인 루프 ─────
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (G && !G.over) {
    if (G.phase === 'plan') {
      G.timer -= dt;
      const t = Math.max(0, Math.ceil(G.timer)); $('#timer').textContent = t; $('#timer').classList.toggle('low', t <= 5);
      if (G.timer <= 0) startCombat();
    } else if (G.phase === 'combat' && G.battle) {
      $('#timer').textContent = Math.floor(G.battle.t); $('#timer').classList.remove('low');
      G.acc += dt * G.speed;
      while (G.acc >= DT && !G.battle.done) { G.battle.step(); G.acc -= DT; }
      consumeEvents();
      if (G.battle.done) { G.endWait -= dt; if (G.endWait <= 0) endCombat(); }
    }
    for (const f of G.fx) f.t += dt * (G.phase === 'combat' ? G.speed : 1);
    G.fx = G.fx.filter(f => f.t < f.life);
  }
  render();
  requestAnimationFrame(frame);
}

// ───── 시작 화면 · 도감 ─────
function renderCodex() {
  $('#codexList').innerHTML = [1, 2, 3, 4, 5].map(c => `
    <div class="crow"><span class="clab" style="color:${COST_COLOR[c]}">${c}코스트</span>
      ${UNITS.filter(u => u.cost === c).map(u => `<button class="cu" data-id="${u.id}" style="--cc:${COST_COLOR[c]};--tc:${TRAITS[u.traits[0]].color}"><b>${u.name}</b><small>${u.traits.join(' · ')}</small></button>`).join('')}
    </div>`).join('') +
    `<div class="ctraits">${Object.keys(TRAITS).map(t => `<button class="chip" style="--tc:${TRAITS[t].color}" data-t="${t}">${t} <small>${TRAITS[t].bp.join('/')}</small></button>`).join('')}</div>`;
}
$('#codexList').addEventListener('click', e => {
  const u = e.target.closest('.cu'); if (u) { showUnitInfo(UNIT_BY_ID[u.dataset.id], 1); return; }
  const t = e.target.closest('[data-t]'); if (t) showTraitInfo(t.dataset.t);
});
$('#startBtn').onclick = () => { $('#start').classList.add('hidden'); closeInfo(); newGame(); };
$('#codexBtn').onclick = () => { $('#codex').classList.toggle('hidden'); };
$('#againBtn').onclick = () => { $('#over').classList.add('hidden'); newGame(); };
$('#helpBtn').onclick = () => { $('#start').classList.remove('hidden'); };

window.addEventListener('resize', resize);
new ResizeObserver(resize).observe($('#stage'));
renderCodex(); resize(); requestAnimationFrame(frame);
