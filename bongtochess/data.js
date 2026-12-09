'use strict';
// ───────── 게임 데이터: 기물(가명) · 시너지 · 경제 수치 ─────────
// 기물 이름은 모두 테스트용 가명이에요. 실제 친구 이름은 나중에 UNITS의 name만 바꾸면 돼요.

const COST_COLOR = { 1: '#a3aab3', 2: '#4cc36a', 3: '#3d95f0', 4: '#b76af5', 5: '#f2b53a' };
const POOL_SIZE = { 1: 22, 2: 18, 3: 14, 4: 10, 5: 8 };   // 8명이 함께 쓰는 기물 풀(종류당 개수)
const SHOP_ODDS = {                                        // 레벨별 상점 등장 확률(%) 1~5코스트
  1: [100, 0, 0, 0, 0], 2: [100, 0, 0, 0, 0], 3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0], 5: [45, 33, 20, 2, 0], 6: [30, 40, 25, 5, 0],
  7: [20, 32, 35, 12, 1], 8: [16, 24, 33, 23, 4], 9: [12, 18, 28, 30, 12],
};
const XP_NEED = { 1: 2, 2: 2, 3: 6, 4: 10, 5: 20, 6: 36, 7: 50, 8: 70 };
const MAX_LEVEL = 9;
const BENCH_SIZE = 9;
const REROLL_COST = 2, XP_COST = 4, XP_GAIN = 4;
const STAGE_DMG = { 1: 0, 2: 2, 3: 4, 4: 7, 5: 10, 6: 13, 7: 17, 8: 20, 9: 24 };

// 시너지: bp = 발동 인원, lv = 단계별 효과
const TRAITS = {
  '운동부': { color: '#ff8a4c', bp: [2, 4], desc: '운동부 기물의 최대 체력이 늘어나요.', lv: ['체력 +20%', '체력 +45%'] },
  '게이머': { color: '#5ad1ff', bp: [2, 4], desc: '게이머 기물의 공격 속도가 빨라져요.', lv: ['공격 속도 +20%', '공격 속도 +50%'] },
  '먹보':   { color: '#ffcf5a', bp: [2, 4], desc: '전투 시작 시 먹보 기물이 보호막을 얻어요.', lv: ['최대 체력 25% 보호막', '최대 체력 50% 보호막 · 공격력 +15%'] },
  '모범생': { color: '#9b8cff', bp: [2, 4], desc: '모범생 기물의 스킬 피해가 늘어나요.', lv: ['스킬 피해 +25%', '스킬 피해 +60% · 시작 마나 +20'] },
  '인싸':   { color: '#ff6fb5', bp: [2, 4], desc: '아군 전체의 공격력이 늘어나요.', lv: ['아군 공격력 +8%', '아군 공격력 +20%'] },
  '야행성': { color: '#7f8cff', bp: [2, 3], desc: '야행성 기물의 치명타 확률이 늘어나요.', lv: ['치명타 확률 +25%', '치명타 확률 +50%'] },
  '탱커':   { color: '#8fa3b8', bp: [2, 4], desc: '탱커 기물의 방어력과 마법 저항력이 늘어나요.', lv: ['방어·마저 +30', '방어·마저 +70'] },
  '저격수': { color: '#64e0a0', bp: [2, 4], desc: '저격수 기물의 공격력이 늘어나요.', lv: ['공격력 +20%', '공격력 +50%'] },
  '전사':   { color: '#ff5c5c', bp: [2, 4], desc: '전사 기물이 준 피해의 일부만큼 체력을 회복해요.', lv: ['피해 흡혈 15%', '피해 흡혈 30%'] },
  '서포터': { color: '#7de8e8', bp: [2, 3], desc: '3초마다 아군 전체가 체력을 회복해요.', lv: ['최대 체력 3% 회복', '최대 체력 6% 회복'] },
  '암살자': { color: '#c070ff', bp: [2, 3], desc: '전투 시작 시 적 후열로 뛰어들고, 치명타 피해가 늘어나요.', lv: ['치명타 피해 +30%', '치명타 피해 +60%'] },
};

// 역할(마지막 시너지)별 기본 능력치. 코스트가 높을수록 강해져요.
const ROLE_BASE = {
  '탱커':   { hp: 600, ad: 52, as: 0.60, range: 1, armor: 45, mr: 35 },
  '전사':   { hp: 520, ad: 64, as: 0.70, range: 1, armor: 30, mr: 25 },
  '암살자': { hp: 440, ad: 72, as: 0.75, range: 1, armor: 20, mr: 20 },
  '저격수': { hp: 400, ad: 64, as: 0.70, range: 4, armor: 15, mr: 15 },
  '서포터': { hp: 450, ad: 44, as: 0.65, range: 3, armor: 20, mr: 25 },
};

// 스킬 type: shieldSelf · nuke · healLow · shieldLow · healAll · volley · aoeSelf · aoeTarget · haste · dash
// power/p2는 별 단계에 따라 ×1 / ×1.6 / ×2.6 으로 커져요.
const UNITS = [
  // 1코스트
  { id: 'u01', name: '철수', cost: 1, traits: ['운동부', '탱커'], role: '탱커',
    skill: { name: '철벽 수비', type: 'shieldSelf', mana: 70, start: 20, power: 260, desc: '{p}의 보호막을 얻어요.' } },
  { id: 'u02', name: '영희', cost: 1, traits: ['모범생', '저격수'], role: '저격수',
    skill: { name: '필기 폭격', type: 'nuke', mana: 60, start: 0, power: 220, desc: '대상에게 {p}의 마법 피해를 줘요.' } },
  { id: 'u03', name: '민수', cost: 1, traits: ['먹보', '전사'], role: '전사',
    skill: { name: '한입만', type: 'nuke', mana: 60, start: 0, power: 170, p2: 150, p2kind: 'heal', desc: '대상에게 {p}의 마법 피해를 주고 체력을 {p2} 회복해요.' } },
  { id: 'u04', name: '지은', cost: 1, traits: ['게이머', '암살자'], role: '암살자',
    skill: { name: '기습 콤보', type: 'nuke', mana: 50, start: 0, power: 210, desc: '대상에게 {p}의 마법 피해를 줘요.' } },
  { id: 'u05', name: '태호', cost: 1, traits: ['인싸', '서포터'], role: '서포터',
    skill: { name: '분위기 메이커', type: 'healLow', mana: 70, start: 20, power: 220, desc: '체력 비율이 가장 낮은 아군의 체력을 {p} 회복해요.' } },
  // 2코스트
  { id: 'u06', name: '수빈', cost: 2, traits: ['야행성', '저격수'], role: '저격수',
    skill: { name: '새벽 연사', type: 'volley', mana: 70, start: 0, power: 150, n: 3, desc: '무작위 적 3명에게 각각 {p}의 마법 피해를 줘요.' } },
  { id: 'u07', name: '도윤', cost: 2, traits: ['운동부', '전사'], role: '전사',
    skill: { name: '태클', type: 'nuke', mana: 70, start: 0, power: 160, stun: 1.5, desc: '대상에게 {p}의 마법 피해를 주고 1.5초 기절시켜요.' } },
  { id: 'u08', name: '하은', cost: 2, traits: ['모범생', '서포터'], role: '서포터',
    skill: { name: '필기 공유', type: 'shieldLow', mana: 60, start: 10, power: 260, desc: '체력 비율이 가장 낮은 아군에게 {p}의 보호막을 줘요.' } },
  { id: 'u09', name: '준호', cost: 2, traits: ['먹보', '탱커'], role: '탱커',
    skill: { name: '배부른 쿵', type: 'aoeSelf', mana: 90, start: 30, power: 130, radius: 1, stun: 1, desc: '주변 1칸 적에게 {p}의 마법 피해를 주고 1초 기절시켜요.' } },
  { id: 'u10', name: '서연', cost: 2, traits: ['게이머', '저격수'], role: '저격수',
    skill: { name: '풀 집중', type: 'haste', mana: 60, start: 0, power: 60, dur: 5, desc: '5초 동안 공격 속도가 {p}% 빨라져요.' } },
  // 3코스트
  { id: 'u11', name: '현우', cost: 3, traits: ['야행성', '암살자'], role: '암살자',
    skill: { name: '그림자 습격', type: 'dash', mana: 60, start: 0, power: 330, desc: '체력이 가장 낮은 적 옆으로 순간이동해 {p}의 마법 피해를 줘요.' } },
  { id: 'u12', name: '예린', cost: 3, traits: ['인싸', '서포터'], role: '서포터',
    skill: { name: '단톡방 응원', type: 'healAll', mana: 80, start: 20, power: 140, desc: '아군 전체의 체력을 {p} 회복해요.' } },
  { id: 'u13', name: '지훈', cost: 3, traits: ['운동부', '탱커'], role: '탱커',
    skill: { name: '주장 완장', type: 'aoeSelf', mana: 100, start: 40, power: 160, radius: 1, stun: 1.5, desc: '주변 1칸 적에게 {p}의 마법 피해를 주고 1.5초 기절시켜요.' } },
  { id: 'u14', name: '유나', cost: 3, traits: ['게이머', '전사'], role: '전사',
    skill: { name: '콤보 입력', type: 'aoeTarget', mana: 60, start: 0, power: 230, radius: 1, desc: '대상과 그 주변 1칸 적에게 {p}의 마법 피해를 줘요.' } },
  // 4코스트
  { id: 'u15', name: '승우', cost: 4, traits: ['먹보', '탱커'], role: '탱커',
    skill: { name: '회식 2차', type: 'aoeSelf', mana: 90, start: 30, power: 180, radius: 1, p2: 450, p2kind: 'shield', desc: '{p2}의 보호막을 얻고 주변 1칸 적에게 {p}의 마법 피해를 줘요.' } },
  { id: 'u16', name: '나래', cost: 4, traits: ['모범생', '저격수'], role: '저격수',
    skill: { name: '전교 1등', type: 'aoeTarget', mana: 70, start: 0, power: 380, radius: 1, desc: '대상과 그 주변 1칸 적에게 {p}의 마법 피해를 줘요.' } },
  { id: 'u17', name: '동현', cost: 4, traits: ['인싸', '전사'], role: '전사',
    skill: { name: '핵인싸 회오리', type: 'aoeSelf', mana: 70, start: 10, power: 280, radius: 1, p2: 220, p2kind: 'heal', desc: '주변 1칸 적에게 {p}의 마법 피해를 주고 체력을 {p2} 회복해요.' } },
  // 5코스트
  { id: 'u18', name: '건우', cost: 5, traits: ['운동부', '인싸', '전사'], role: '전사',
    skill: { name: '전원 집합', type: 'aoeSelf', mana: 110, start: 40, power: 300, radius: 2, stun: 2, desc: '주변 2칸 적에게 {p}의 마법 피해를 주고 2초 기절시켜요.' } },
  { id: 'u19', name: '소희', cost: 5, traits: ['모범생', '게이머', '저격수'], role: '저격수',
    skill: { name: '만렙 화살비', type: 'volley', mana: 90, start: 0, power: 230, n: 99, desc: '모든 적에게 {p}의 마법 피해를 줘요.' } },
  { id: 'u20', name: '재원', cost: 5, traits: ['먹보', '야행성', '암살자'], role: '암살자',
    skill: { name: '야식 사냥', type: 'dash', mana: 70, start: 20, power: 650, desc: '체력이 가장 낮은 적 옆으로 순간이동해 {p}의 마법 피해를 줘요.' } },
];

// PvE 몬스터
const MONSTERS = {
  slime:  { id: 'm1', name: '슬라임', monster: true, color: '#58b368', hp: 260, ad: 26, as: 0.6, range: 1, armor: 10, mr: 10 },
  bigSlime: { id: 'm2', name: '왕슬라임', monster: true, color: '#3f8f50', hp: 560, ad: 40, as: 0.55, range: 1, armor: 20, mr: 20 },
  wolf:   { id: 'm3', name: '늑대', monster: true, color: '#8a8f99', hp: 650, ad: 60, as: 0.8, range: 1, armor: 25, mr: 20 },
  golem:  { id: 'm4', name: '골렘', monster: true, color: '#9a7b52', hp: 1500, ad: 80, as: 0.5, range: 1, armor: 60, mr: 40 },
  dragon: { id: 'm5', name: '드래곤', monster: true, color: '#d2553a', hp: 4200, ad: 150, as: 0.6, range: 2, armor: 60, mr: 60 },
};

const SKILL_MUL = [0, 1, 1.6, 2.6];
const STAR_MUL = [0, 1, 1.8, 3.24];
const UNIT_BY_ID = Object.fromEntries(UNITS.map(u => [u.id, u]));

function skillText(def) {
  const s = def.skill; if (!s) return '';
  const f = v => SKILL_MUL.slice(1).map(m => Math.round(v * m)).join(' / ');
  return s.desc.replace('{p}', f(s.power)).replace('{p2}', f(s.p2 || 0));
}

// 보드 위 기물 목록(def 배열) → 시너지 현황. 같은 기물은 1명으로 셉니다.
function traitStatus(defs) {
  const seen = new Set(), count = {};
  for (const d of defs) {
    if (!d || d.monster || seen.has(d.id)) continue;
    seen.add(d.id);
    for (const t of d.traits) count[t] = (count[t] || 0) + 1;
  }
  return Object.keys(count).map(name => {
    const bp = TRAITS[name].bp; let level = 0;
    for (let i = 0; i < bp.length; i++) if (count[name] >= bp[i]) level = i + 1;
    return { name, count: count[name], level, bp };
  }).sort((a, b) => (b.level - a.level) || (b.count - a.count));
}

// ───────── 3D 외형 (친구 모습에 맞게 바꾸면 돼요) ─────────
// hair: short · buzz · spiky · bob · long · pony · twin · curly · beanie · capHat · hood
// acc: glasses · sunglasses · headband · headphones · mask   prop: shield · sword · bat · dagger · bow · book · megaphone · wand · drumstick
const LOOKS = {
  u01: { skin: '#f3c9a5', hair: 'buzz', hairColor: '#2a2420', acc: ['headband'], accColor: '#ff5c5c', prop: 'shield' },
  u02: { skin: '#ffdcc2', hair: 'long', hairColor: '#1e1a22', acc: ['glasses'], prop: 'bow' },
  u03: { skin: '#f0c19a', hair: 'short', hairColor: '#5a3a24', blush: true, prop: 'drumstick' },
  u04: { skin: '#ffe0c8', hair: 'bob', hairColor: '#3b2d55', acc: ['mask'], accColor: '#2f2840', prop: 'dagger' },
  u05: { skin: '#e9b48c', hair: 'curly', hairColor: '#6b4428', blush: true, prop: 'megaphone' },
  u06: { skin: '#ffdcc2', hair: 'beanie', hairColor: '#24324f', hatColor: '#2e4a8a', prop: 'bow' },
  u07: { skin: '#eab792', hair: 'spiky', hairColor: '#1d1d24', acc: ['headband'], accColor: '#ffffff', prop: 'bat' },
  u08: { skin: '#ffe2cc', hair: 'pony', hairColor: '#7a4b2a', acc: ['glasses'], blush: true, prop: 'book' },
  u09: { skin: '#f0c19a', hair: 'capHat', hairColor: '#2a2420', hatColor: '#e2483d', blush: true, prop: 'shield' },
  u10: { skin: '#ffe0cc', hair: 'twin', hairColor: '#ff86b4', acc: ['headphones'], accColor: '#2f2840', prop: 'bow' },
  u11: { skin: '#f3d2b8', hair: 'hood', hairColor: '#d8dde6', hatColor: '#2f2b3d', acc: ['mask'], accColor: '#1c1a26', prop: 'dagger' },
  u12: { skin: '#ffdcc2', hair: 'long', hairColor: '#e8b85a', blush: true, prop: 'wand' },
  u13: { skin: '#e2a982', hair: 'short', hairColor: '#1d1d24', acc: ['headband'], accColor: '#4aa3ff', prop: 'shield' },
  u14: { skin: '#ffe0c8', hair: 'pony', hairColor: '#20202a', acc: ['headphones'], accColor: '#5ad1ff', prop: 'sword' },
  u15: { skin: '#e9b48c', hair: 'buzz', hairColor: '#3a2a20', blush: true, prop: 'shield' },
  u16: { skin: '#ffe2cc', hair: 'bob', hairColor: '#1e1a22', acc: ['glasses'], prop: 'bow' },
  u17: { skin: '#f0c19a', hair: 'spiky', hairColor: '#f2cf5b', acc: ['sunglasses'], prop: 'sword' },
  u18: { skin: '#e2a982', hair: 'spiky', hairColor: '#2a2420', acc: ['headband'], accColor: '#ff8a4c', prop: 'sword' },
  u19: { skin: '#ffe0cc', hair: 'twin', hairColor: '#8a6cff', acc: ['glasses'], prop: 'bow' },
  u20: { skin: '#eab792', hair: 'hood', hairColor: '#1d1d24', hatColor: '#3b2a1e', acc: ['mask'], accColor: '#b0332b', prop: 'dagger' },
};
for (const u of UNITS) u.look = LOOKS[u.id];

// 시너지 아이콘 (24×24 SVG)
const TRAIT_ICON = {
  '운동부': '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c-3.5 3-3.5 13 0 16M12 4c3.5 3 3.5 13 0 16"/>',
  '게이머': '<path d="M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.4 1.8L15.5 15h-7l-1.1 1.8A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5z"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="16" cy="11.5" r="1"/><circle cx="18.2" cy="13.6" r="1"/>',
  '먹보': '<path d="M3 12h18a9 7 0 0 1-18 0z"/><path d="M6.5 12c.5-3 3-4.5 5.5-4.5s5 1.5 5.5 4.5"/><path d="M14 2.5 12.5 9M18.5 3.5 15 9.5"/>',
  '모범생': '<path d="M4 20l1.2-4.8L15.5 4.9l3.6 3.6L8.8 18.8z"/><path d="M13.5 6.9l3.6 3.6"/>',
  '인싸': '<path d="M4 5h16v10.5H11l-4.5 4v-4H4z"/><circle cx="8.5" cy="10.3" r=".9"/><circle cx="12" cy="10.3" r=".9"/><circle cx="15.5" cy="10.3" r=".9"/>',
  '야행성': '<path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z"/><path d="M19 4.5v3M17.5 6h3"/>',
  '탱커': '<path d="M12 3l8 3v6c0 5-3.8 8-8 9-4.2-1-8-4-8-9V6z"/><path d="M12 7v10M8 11h8"/>',
  '저격수': '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  '전사': '<path d="M14.5 3.5H20v5.5L9.5 19.5l-5-5z"/><path d="M6 13l5 5M3 21l3.5-3.5"/>',
  '서포터': '<path d="M12 20s-8-5-8-11a4.2 4.2 0 0 1 8-1.8A4.2 4.2 0 0 1 20 9c0 6-8 11-8 11z"/><path d="M12 9.5v5M9.5 12h5"/>',
  '암살자': '<path d="M12 2l3 9-3 3-3-3z"/><path d="M7.5 14.5h9M12 14.5V21"/>',
};
function traitIcon(name, cls = '') { return `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${TRAIT_ICON[name]}</svg>`; }
