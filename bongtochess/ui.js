'use strict';
// ───────── HUD: 상점 · 시너지 · 플레이어 · 정보창 (3D 장면 위에 얹는 화면) ─────────
const portrait = id => (window.PORTRAITS || {})[id] || '';
const viewPlayer = () => G.players[G.view] || me();
const unitAt = (p, loc) => !loc ? null : loc.t === 'b' ? p.board[loc.k] : p.bench[loc.i];
function setAt(p, loc, u) { if (loc.t === 'b') { if (u) p.board[loc.k] = u; else delete p.board[loc.k]; } else p.bench[loc.i] = u || null; }
const sameLoc = (a, b) => a && b && a.t === b.t && a.k === b.k && a.i === b.i;
const canEdit = () => G && !G.over && G.phase === 'plan' && G.view === 0;
const ICON_PVP = '<svg class="ico" viewBox="0 0 24 24"><path d="M14.5 3.5H20v5.5L9.5 19.5 4.5 14.5z"/><path d="M7 12l5 5M3.5 20.5l3-3"/></svg>';
const ICON_MON = '<svg class="ico" viewBox="0 0 24 24"><path d="M5 3.5l2.5 4.5M19 3.5L16.5 8"/><path d="M4.5 14a7.5 7.5 0 0 1 15 0v3a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z"/><path d="M9 13.5h.01M15 13.5h.01M10 17.5h4"/></svg>';
let lastPhase = null;
function setShopOpen(on) { document.body.classList.toggle('shopOpen', !!on && document.body.classList.contains('mob')); }

// ───── 화면 방향 · 전체화면 ─────
// 휴대폰·태블릿은 항상 가로. 방향 고정이 안 되면(아이폰 등) 화면 전체를 90° 돌려서 보여줌.
const IS_PHONE = matchMedia('(hover: none) and (pointer: coarse)').matches;
const ORIENT = { rot: false };
function logicalSize() { return ORIENT.rot ? [innerHeight, innerWidth] : [innerWidth, innerHeight]; }
function logicalPt(e) { return ORIENT.rot ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }
function applyOrient() {
  const b = document.body;
  ORIENT.rot = IS_PHONE && innerHeight > innerWidth;
  b.classList.toggle('rot', ORIENT.rot);
  const [lw, lh] = logicalSize(), rs = document.documentElement.style;
  rs.setProperty('--lw', lw + 'px'); rs.setProperty('--lh', lh + 'px');
  const wasMob = b.classList.contains('mob'), mob = lh <= 560;
  b.classList.toggle('mob', mob);
  b.classList.toggle('narrow', !mob && lw <= 1100);
  if (mob !== wasMob) setShopOpen(G && G.phase === 'plan' && G.view === 0);
}
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function goFullscreen() {
  const el = document.documentElement;
  try {
    if (!isFull()) {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    }
  } catch (e) { /* 브라우저가 거절하면 그냥 진행 */ }
  if (IS_PHONE && screen.orientation && screen.orientation.lock) { try { await screen.orientation.lock('landscape'); } catch (e) { /* 미지원 */ } }
  applyOrient();
}
function exitFullscreen() { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* 무시 */ } }
addEventListener('resize', applyOrient);
addEventListener('orientationchange', () => setTimeout(applyOrient, 60));
document.addEventListener('fullscreenchange', applyOrient);
// 휴대폰은 화면을 누를 때마다 전체화면이 풀려 있으면 다시 전체화면으로
if (IS_PHONE) document.addEventListener('pointerdown', () => { if (!isFull()) goFullscreen(); }, { capture: true, passive: true });
applyOrient();

// 3D 화면(view3d.js)이 부르는 함수들
function moveUnit(from, to) {
  if (!canEdit() || !to || sameLoc(from, to)) return false;
  const p = me(), u = unitAt(p, from); if (!u) return false;
  const other = unitAt(p, to);
  if (to.t === 'b' && from.t === 'n' && !other && boardCount(p) >= p.level) {
    toast(`지금은 <b>${p.level}명</b>까지 배치할 수 있어요. 레벨을 올려보세요.`); return false;
  }
  setAt(p, from, other); setAt(p, to, u); renderAll(); return true;
}
function sellLoc(loc) { if (!canEdit() || !unitAt(me(), loc)) return; sellAt(me(), loc); closeInfo(); renderAll(); }
function boardFullFor(from) { const p = me(); return from.t === 'n' && boardCount(p) >= p.level; }

function gameTick(dt) {
  if (!G || G.over) return;
  if (G.phase === 'plan') {
    G.timer -= dt;
    const t = Math.max(0, G.timer);
    $('#timerFill').style.width = `${100 * t / G.timerMax}%`;
    $('#timerTxt').textContent = Math.ceil(t);
    $('#roundBox').classList.toggle('low', t <= 5);
    if (G.timer <= 0) startCombat();
  } else if (G.phase === 'combat' && G.battle) {
    G.acc += dt * G.speed;
    while (G.acc >= DT && !G.battle.done) { G.battle.step(); G.acc -= DT; }
    $('#timerFill').style.width = `${100 * Math.min(1, G.battle.t / MAX_T)}%`;
    $('#timerTxt').textContent = Math.floor(G.battle.t);
    if (G.battle.done) { G.endWait -= dt; if (G.endWait <= 0) endCombat(); }
  }
}

// ───── 그리기 ─────
function renderAll() { if (!G) return; renderHud(); renderShop(); renderPlayers(); renderTraits(); }

function renderHud() {
  const p = me(), plan = G.phase === 'plan';
  $('#rnd').textContent = roundLabel();
  $('#phase').textContent = plan ? (isPvE() ? '몬스터 대비' : '준비 시간') : G.phase === 'combat' ? (G.myFight && G.myFight.b ? `vs ${G.myFight.b.name}` : '몬스터 전투') : '게임 종료';
  $('#roundBox').classList.toggle('fight', G.phase === 'combat');
  const n = G.stage === 1 ? 3 : 6;
  $('#stageDots').innerHTML = Array.from({ length: n }, (_, i) => {
    const r = i + 1, pve = G.stage === 1 || r === 6, key = `${G.stage}-${r}`, h = (G.hist || {})[key] || '';
    const res = h.endsWith('W') ? 'W' : h.endsWith('L') ? 'L' : '';
    const st = r === G.round ? 'now' : res;
    const label = `${key} ${pve ? '몬스터' : '플레이어 대전'}${res === 'W' ? ' · 승리' : res === 'L' ? ' · 패배' : ''}`;
    return `<span class="rd ${st}" title="${label}" aria-label="${label}">${pve ? ICON_MON : ICON_PVP}</span>`;
  }).join('');
  $('#gold').textContent = p.gold;
  $('#lv').textContent = p.level;
  const need = XP_NEED[p.level], max = p.level >= MAX_LEVEL;
  $('#xpTxt').textContent = max ? 'MAX' : `${p.xp}/${need}`;
  $('#xpFill').style.width = max ? '100%' : `${100 * p.xp / need}%`;
  const bc = boardCount(p), cnt = $('#boardCnt');
  cnt.innerHTML = `배치 <b>${bc}/${p.level}</b>`;
  cnt.classList.toggle('warn', plan && bc < p.level && benchCount(p) > 0);
  $('#readyBtn').classList.toggle('hidden', !plan);
  $('#speedBtn').classList.toggle('hidden', G.phase !== 'combat');
  $('#speedBtn').textContent = `속도 ×${G.speed}`;
  $('#rollBtn').disabled = !plan || p.gold < REROLL_COST;
  $('#xpBtn').disabled = !plan || p.gold < XP_COST || max;
  $('#odds').innerHTML = SHOP_ODDS[p.level].map((v, i) => `<span class="c${i + 1}">${v}%</span>`).join('');
  const scouting = G.view !== 0;
  $('#scout').classList.toggle('hidden', !scouting);
  if (scouting) $('#scoutName').textContent = `${viewPlayer().name}의 보드를 보고 있어요`;
  $('#mGold').textContent = p.gold;
  $('#mLv').textContent = p.level;
  $('#mXpRing').style.strokeDashoffset = (100.53 * (1 - (max ? 1 : p.xp / need))).toFixed(1);
  $('#mXp').disabled = $('#xpBtn').disabled;
  $('#mRoll').disabled = $('#rollBtn').disabled;
  if (G.phase !== lastPhase) { lastPhase = G.phase; setShopOpen(plan && G.view === 0); }
  const s = p.streak;
  $('#streak').className = s >= 2 ? 'win' : s <= -2 ? 'lose' : 'hidden';
  $('#streak').textContent = s >= 2 ? `${s}연승` : s <= -2 ? `${-s}연패` : '';
}

function renderShop() {
  const p = me(), plan = G.phase === 'plan';
  $('#shop').innerHTML = p.shop.map((id, i) => {
    if (!id) return `<div class="card empty"><span>구매 완료</span></div>`;
    const d = UNIT_BY_ID[id], owned = ownedCount(p, id), will = ownedCount(p, id, 1) >= 2;
    const dis = !plan || !canBuy(p, i);
    return `<button class="card c${d.cost}${will ? ' ready' : ''}" data-i="${i}" ${dis ? 'disabled' : ''}>
      <span class="cimg"><img src="${portrait(id)}" alt="" draggable="false"></span>
      <span class="ctr">${d.traits.map(t => `<span style="--tc:${TRAITS[t].color}">${traitIcon(t)}${t}</span>`).join('')}</span>
      <span class="cfoot"><b class="cname">${d.name}</b><span class="ccost"><i class="coin"></i>${d.cost}</span></span>
      ${will ? '<span class="cflag">★★ 완성</span>' : owned ? `<span class="cflag own">보유 ${owned}</span>` : ''}
      <span class="cinfo" data-info="${id}" title="정보">?</span>
    </button>`;
  }).join('');
}

function renderPlayers() {
  const list = [...G.players].sort((a, b) => (b.alive - a.alive) || (b.hp - a.hp) || (a.place - b.place));
  const opp = G.phase === 'combat' && G.myFight && G.myFight.b ? G.myFight.b.idx : -1;
  $('#players').innerHTML = list.map(p => `
    <button class="pl${p.human ? ' me' : ''}${p.alive ? '' : ' dead'}${G.view === p.idx ? ' view' : ''}${opp === p.idx ? ' opp' : ''}" data-p="${p.idx}" style="--pc:${p.color}">
      <span class="pav">${portrait(p.avatar) ? `<img src="${portrait(p.avatar)}" alt="">` : esc(p.name[0])}</span>
      <span class="pname">${esc(p.name)}</span>
      <span class="php">${p.alive ? Math.max(0, p.hp) : p.place + '위'}</span>
      <span class="pbar"><i style="width:${Math.max(0, p.hp)}%"></i></span>
      ${opp === p.idx ? '<span class="ptag">상대</span>' : ''}
    </button>`).join('');
}

function renderTraits() {
  const p = G.phase === 'combat' ? me() : viewPlayer();
  const st = traitStatus(boardUnits(p).map(x => defOf(x.u)));
  $('#traits').innerHTML = st.length ? st.map(t => {
    const tier = t.level === 0 ? 'off' : t.level === t.bp.length ? 'gold' : t.level > 1 ? 'silver' : 'bronze';
    return `<button class="tr ${tier}" data-t="${t.name}" style="--tc:${TRAITS[t.name].color}">
      <span class="thex">${traitIcon(t.name)}</span>
      <span class="tname">${t.name}</span>
      <span class="tbp">${t.bp.map(b => `<b class="${t.count >= b ? 'on' : ''}">${b}</b>`).join('<i>/</i>')}</span>
      <span class="tcnt">${t.count}</span>
    </button>`;
  }).join('') : '<p class="tempty">보드에 기물을 올리면 시너지가 보여요</p>';
}

function showUnitInfo(def, star, loc) {
  const u = buildUnit(def, star, 0, 0, 0), s = def.skill;
  const owned = loc && canEdit() && unitAt(me(), loc);
  const color = def.monster ? def.color : COST_COLOR[def.cost];
  $('#info').innerHTML = `
    <div class="ihead" style="--cc:${color}">
      <span class="iimg"><img src="${portrait(def.id)}" alt=""></span>
      <span class="ititle"><b>${def.name}</b>${def.monster ? '<small>몬스터</small>' : `<small><span class="istar">${'★'.repeat(star)}</span> ${def.cost}코스트 · ${def.role}</small>`}</span>
      <button class="ix" onclick="closeInfo()" aria-label="닫기">×</button>
    </div>
    ${def.monster ? '<p class="idesc">몬스터 라운드에 나와요. 이기면 전리품을 얻어요.</p>' :
      `<div class="itr">${def.traits.map(t => `<button class="chip" style="--tc:${TRAITS[t].color}" onclick="showTraitInfo('${t}')">${traitIcon(t)}${t}</button>`).join('')}</div>`}
    <dl class="istats">
      <div><dt>체력</dt><dd>${u.maxHp}</dd></div><div><dt>공격력</dt><dd>${Math.round(u.ad)}</dd></div><div><dt>공격 속도</dt><dd>${u.baseAs.toFixed(2)}</dd></div>
      <div><dt>사거리</dt><dd>${u.range}</dd></div><div><dt>방어력</dt><dd>${u.armor}</dd></div><div><dt>마법 저항</dt><dd>${u.mr}</dd></div>
    </dl>
    ${s ? `<div class="iskill"><div><b>${s.name}</b><small>마나 ${s.start}/${s.mana}</small></div><p>${skillText(def)}</p><small class="ihint">별 1 / 2 / 3 단계 수치</small></div>` : ''}
    ${owned ? `<button class="btn red isell" onclick='sellLoc(${JSON.stringify(loc)})'>판매하고 ${sellValue(owned)}골드 받기 <kbd>E</kbd></button>` : ''}`;
  $('#info').classList.remove('hidden');
}
function showTraitInfo(name) {
  const T = TRAITS[name];
  const cnt = G ? new Set(boardUnits(viewPlayer()).map(x => x.u.id).filter(id => UNIT_BY_ID[id] && UNIT_BY_ID[id].traits.includes(name))).size : 0;
  const units = UNITS.filter(u => u.traits.includes(name)).sort((a, b) => a.cost - b.cost);
  $('#info').innerHTML = `
    <div class="ihead" style="--cc:${T.color}">
      <span class="iimg trait" style="--tc:${T.color}">${traitIcon(name)}</span>
      <span class="ititle"><b>${name}</b><small>시너지 · ${T.bp.join(' / ')}명</small></span>
      <button class="ix" onclick="closeInfo()" aria-label="닫기">×</button>
    </div>
    <p class="idesc">${T.desc}</p>
    <ul class="ilv">${T.bp.map((b, i) => `<li class="${cnt >= b ? 'on' : ''}"><b>${b}명</b>${T.lv[i]}</li>`).join('')}</ul>
    <div class="iunits">${units.map(u => `<button class="mini c${u.cost}" onclick="showUnitInfo(UNIT_BY_ID['${u.id}'],1)"><img src="${portrait(u.id)}" alt=""><span>${u.name}</span></button>`).join('')}</div>`;
  $('#info').classList.remove('hidden');
}
function closeInfo() { $('#info').classList.add('hidden'); }

function toast(html) {
  const el = document.createElement('div'); el.className = 'tst'; el.innerHTML = html;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2300); setTimeout(() => el.remove(), 2700);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}
function banner(big, small) {
  const b = $('#banner'); b.innerHTML = `<b>${esc(big)}</b><span>${esc(small)}</span>`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

// ───── 입력 ─────
$('#shop').addEventListener('click', e => {
  const inf = e.target.closest('[data-info]');
  if (inf) { e.stopPropagation(); e.preventDefault(); showUnitInfo(UNIT_BY_ID[inf.dataset.info], 1); return; }
  const c = e.target.closest('.card[data-i]');
  if (c && canEdit() && buy(me(), +c.dataset.i)) renderAll();
});
$('#players').addEventListener('click', e => {
  const b = e.target.closest('.pl'); if (!b || !G) return;
  const p = G.players[+b.dataset.p];
  if (G.phase !== 'plan') { toast('다른 보드 구경은 준비 시간에만 할 수 있어요.'); return; }
  if (!p.alive) return;
  G.view = p.idx; closeInfo(); renderAll(); if (p.idx !== 0) setShopOpen(false);
});
$('#traits').addEventListener('click', e => { const b = e.target.closest('.tr'); if (b) showTraitInfo(b.dataset.t); });
function doReroll() { if (canEdit() && reroll(me())) renderAll(); }
function doXp() { if (canEdit() && buyXp(me())) renderAll(); }
$('#rollBtn').onclick = doReroll;
$('#xpBtn').onclick = doXp;
$('#mRoll').onclick = doReroll;
$('#mXp').onclick = doXp;
$('#mShop').onclick = () => setShopOpen(!document.body.classList.contains('shopOpen'));
$('#fsBtn').onclick = () => { if (isFull()) exitFullscreen(); else goFullscreen(); };
$('#readyBtn').onclick = () => { if (G && G.phase === 'plan') startCombat(); };
$('#speedBtn').onclick = () => { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 4 : 1; renderHud(); };
$('#backBtn').onclick = () => { G.view = 0; closeInfo(); renderAll(); setShopOpen(G.phase === 'plan'); };
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeInfo(); return; }
  if (!canEdit() || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'd') doReroll(); else if (k === 'f') doXp();
  else if (k === 'e' && window.hoverLoc) sellLoc(window.hoverLoc);
});

// ───── 시작 화면 · 도감 ─────
function renderCodex() {
  $('#codexList').innerHTML = [1, 2, 3, 4, 5].map(c => `
    <section class="crow"><h3 class="c${c}">${c}코스트</h3><div>
      ${UNITS.filter(u => u.cost === c).map(u => `<button class="mini c${c}" data-id="${u.id}"><img src="${portrait(u.id)}" alt=""><span>${u.name}</span></button>`).join('')}
    </div></section>`).join('') +
    `<section class="crow"><h3>시너지</h3><div class="ctraits">${Object.keys(TRAITS).map(t => `<button class="chip" style="--tc:${TRAITS[t].color}" data-t="${t}">${traitIcon(t)}${t}</button>`).join('')}</div></section>`;
}
$('#codexList').addEventListener('click', e => {
  const u = e.target.closest('[data-id]'); if (u) { showUnitInfo(UNIT_BY_ID[u.dataset.id], 1); return; }
  const t = e.target.closest('[data-t]'); if (t) showTraitInfo(t.dataset.t);
});
$('#startBtn').onclick = () => { $('#start').classList.add('hidden'); $('#codex').classList.add('hidden'); closeInfo(); document.body.classList.add('ingame'); lastPhase = null; goFullscreen(); newGame(); };
$('#codexBtn').onclick = () => $('#codex').classList.remove('hidden');
$('#codexClose').onclick = () => { $('#codex').classList.add('hidden'); closeInfo(); };
$('#titleBtn').onclick = () => { $('#over').classList.add('hidden'); document.body.classList.remove('ingame', 'shopOpen'); G = null; closeInfo(); $('#start').classList.remove('hidden'); };
$('#againBtn').onclick = () => { $('#over').classList.add('hidden'); lastPhase = null; newGame(); };
$('#helpBtn').onclick = () => $('#help').classList.remove('hidden');
$('#helpClose').onclick = () => $('#help').classList.add('hidden');
