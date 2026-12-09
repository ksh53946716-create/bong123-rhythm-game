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
  if (p.human) toast(`<b>${UNIT_BY_ID[id].name}</b> ${'★'.repeat(star + 1)} 업그레이드!`);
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
  G = { players: [], stage: 1, round: 1, phase: 'plan', timer: 0, timerMax: 1, pool: {}, view: 0, battle: null, fights: [], speed: 1, acc: 0, endWait: 0, over: false };
  for (const u of UNITS) G.pool[u.id] = POOL_SIZE[u.cost];
  for (let i = 0; i < 8; i++) G.players.push({
    idx: i, name: i === 0 ? '나' : BOT_NAMES[i - 1], human: i === 0, color: PCOLORS[i], hp: 100, gold: 0, level: 1, xp: 0,
    bench: Array(BENCH_SIZE).fill(null), board: {}, shop: [], streak: 0, alive: true, place: 0, fav: pickFav(), lastOpp: -1, last: null,
  });
  const avatars = shuffle(UNITS.map(u => u.id));
  let savedAv = null; try { savedAv = localStorage.getItem('bongto_avatar'); } catch (e) {}
  G.players.forEach((p, i) => { p.avatar = i === 0 && savedAv ? savedAv : avatars[i]; });
  G.hist = {};
  for (const p of G.players) { const id = drawFromPool(1); if (id) p.bench[0] = mkUnit(id); }
  closeInfo();
  startPlanning(true);
}

function startPlanning(first) {
  G.phase = 'plan'; G.battle = null; G.view = 0;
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
  G.timer = G.timerMax = G.stage === 1 ? 20 : 30;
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
  if (window.View) View.cancelDrag(); G.view = 0;
  autoFill(me());
  G.phase = 'combat'; G.acc = 0; G.endWait = 1.6;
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
  if (my && me().alive) G.hist[roundLabel()] = (isPvE() ? 'p' : '') + (my.w ? 'W' : 'L');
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
  $('#over').dataset.place = place === 1 ? 'win' : place <= 4 ? 'top' : 'low';
  $('#overSub').textContent = place === 1 ? '8명 중 마지막까지 살아남았어요.' : place <= 4 ? '상위권 달성! 조금만 더 하면 우승이에요.' : '다음 판에는 시너지를 노려보세요.';
  const rows = [...G.players].sort((a, b) => a.place - b.place).map(q =>
    `<div class="orow${q.human ? ' me' : ''}"><b>${q.place}</b><i style="--pc:${q.color}">${window.PORTRAITS && PORTRAITS[q.avatar] ? `<img src="${PORTRAITS[q.avatar]}" alt="">` : esc(q.name[0])}</i>${esc(q.name)}</div>`).join('');
  $('#overRank').innerHTML = rows;
  $('#over').classList.remove('hidden');
}

