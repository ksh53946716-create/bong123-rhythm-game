'use strict';
// ───────── 자동 전투 엔진 (육각 보드 7×8, 아래 4줄 = 팀0, 위 4줄 = 팀1) ─────────
const COLS = 7, ROWS = 8, DT = 1 / 30, MAX_T = 35, MOVE_TIME = 0.42;

function cube(r, c) { const x = c - ((r - (r & 1)) >> 1); return [x, r, -x - r]; }
function hexDist(r1, c1, r2, c2) {
  const a = cube(r1, c1), b = cube(r2, c2);
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}
function hexNeighbors(r, c) {
  const d = (r & 1) ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
  const out = [];
  for (const [dr, dc] of d) { const nr = r + dr, nc = c + dc; if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) out.push([nr, nc]); }
  return out;
}
function mirrorCell(r, c) { return [ROWS - 1 - r, COLS - 1 - c]; }

function buildUnit(def, star, team, r, c) {
  let s;
  if (def.monster) s = { hp: def.hp, ad: def.ad, as: def.as, range: def.range, armor: def.armor, mr: def.mr };
  else {
    const b = ROLE_BASE[def.role], k = def.cost - 1;
    s = { hp: Math.round(b.hp * (1 + 0.17 * k) * STAR_MUL[star]), ad: Math.round(b.ad * (1 + 0.18 * k) * STAR_MUL[star]),
      as: b.as * (1 + 0.03 * k), range: b.range, armor: b.armor, mr: b.mr };
  }
  return {
    def, star, team, r, c, pr: r, pc: c, mt: 0, mtMax: MOVE_TIME, alive: true,
    hp: s.hp, maxHp: s.hp, ad: s.ad, baseAs: s.as, asMul: 1, haste: 0, hasteT: 0, range: s.range, armor: s.armor, mr: s.mr,
    mana: def.skill ? def.skill.start : 0, maxMana: def.skill ? def.skill.mana : 0,
    crit: def.monster ? 0 : 0.25, critDmg: 1.5, lifesteal: 0, spellAmp: 1, shield: 0, stun: 0,
    atkCd: 0.15 + Math.random() * 0.35, target: null, lunge: 0, flash: 0, dmgDone: 0, deadT: 0,
  };
}

class Battle {
  // teamA / teamB: [{def, star, r, c}] — 각자 자기 기준 좌표(4~7행). B는 뒤집어서 위쪽에 놓여요.
  constructor(teamA, teamB, opt = {}) {
    this.t = 0; this.units = []; this.grid = new Map(); this.done = false; this.winner = null;
    this.events = opt.visual ? [] : null;
    for (const x of teamA) this.add(buildUnit(x.def, x.star, 0, x.r, x.c));
    for (const x of teamB) { const [r, c] = mirrorCell(x.r, x.c); this.add(buildUnit(x.def, x.star, 1, r, c)); }
    this.support = [0, 0]; this.supportT = [0, 0];
    this.traits = [traitStatus(teamA.map(x => x.def)), traitStatus(teamB.map(x => x.def))];
    this.applyTraits(0); this.applyTraits(1);
  }
  key(r, c) { return r * COLS + c; }
  add(u) { u.uid = this.units.length; this.units.push(u); this.grid.set(this.key(u.r, u.c), u); }
  ev(e) { if (this.events) this.events.push(e); }
  dist(a, b) { return hexDist(a.r, a.c, b.r, b.c); }

  applyTraits(team) {
    const mine = this.units.filter(u => u.team === team);
    const order = Object.keys(TRAITS);
    const st = [...this.traits[team]].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
    for (const { name, level } of st) {
      if (!level) continue;
      const L = level - 1, has = mine.filter(u => u.def.traits && u.def.traits.includes(name));
      switch (name) {
        case '운동부': for (const u of has) { const m = [1.2, 1.45][L]; u.maxHp = Math.round(u.maxHp * m); u.hp = u.maxHp; } break;
        case '게이머': for (const u of has) u.asMul += [0.2, 0.5][L]; break;
        case '먹보': for (const u of has) { u.shield += u.maxHp * [0.25, 0.5][L]; if (L === 1) u.ad *= 1.15; } break;
        case '모범생': for (const u of has) { u.spellAmp += [0.25, 0.6][L]; if (L === 1) u.mana = Math.min(u.maxMana, u.mana + 20); } break;
        case '인싸': for (const u of mine) u.ad *= 1 + [0.08, 0.2][L]; break;
        case '야행성': for (const u of has) u.crit += [0.25, 0.5][L]; break;
        case '탱커': for (const u of has) { u.armor += [30, 70][L]; u.mr += [30, 70][L]; } break;
        case '저격수': for (const u of has) u.ad *= 1 + [0.2, 0.5][L]; break;
        case '전사': for (const u of has) u.lifesteal += [0.15, 0.3][L]; break;
        case '서포터': this.support[team] = [0.03, 0.06][L]; break;
        case '암살자':
          for (const u of has) {
            u.critDmg += [0.3, 0.6][L];
            const rows = team === 0 ? [0, 1, 2] : [7, 6, 5];
            outer: for (const rr of rows) {
              const cols = [...Array(COLS).keys()].sort((a, b) => Math.abs(a - u.c) - Math.abs(b - u.c));
              for (const cc of cols) if (!this.grid.has(this.key(rr, cc))) { this.moveTo(u, rr, cc, 0.5); break outer; }
            }
          }
          break;
      }
    }
  }

  moveTo(u, r, c, dur) {
    this.grid.delete(this.key(u.r, u.c));
    u.pr = u.r; u.pc = u.c; u.r = r; u.c = c; u.mt = dur; u.mtMax = dur;
    this.grid.set(this.key(r, c), u);
  }

  enemies(u) { return this.units.filter(e => e.alive && e.team !== u.team); }
  allies(u) { return this.units.filter(e => e.alive && e.team === u.team); }
  nearestEnemy(u) {
    let best = null, bd = 1e9;
    for (const e of this.enemies(u)) { const d = this.dist(u, e) + Math.random() * 0.2; if (d < bd) { bd = d; best = e; } }
    return best;
  }

  step() {
    if (this.done) return;
    this.t += DT;
    for (let team = 0; team < 2; team++) {
      if (!this.support[team]) continue;
      this.supportT[team] += DT;
      if (this.supportT[team] >= 3) {
        this.supportT[team] = 0;
        for (const u of this.units) if (u.alive && u.team === team) this.heal(u, u.maxHp * this.support[team]);
      }
    }
    for (const u of this.units) if (u.alive) this.tick(u);
    for (const u of this.units) if (!u.alive) u.deadT += DT;
    const a = this.units.some(u => u.alive && u.team === 0), b = this.units.some(u => u.alive && u.team === 1);
    if (!a || !b) { this.done = true; this.winner = a ? 0 : b ? 1 : -1; }
    else if (this.t >= MAX_T) { this.done = true; this.winner = -1; }
  }

  tick(u) {
    if (u.lunge > 0) u.lunge -= DT;
    if (u.flash > 0) u.flash -= DT;
    if (u.hasteT > 0) { u.hasteT -= DT; if (u.hasteT <= 0) u.haste = 0; }
    if (u.mt > 0) { u.mt -= DT; return; }
    if (u.stun > 0) { u.stun -= DT; return; }
    u.atkCd -= DT;
    if (!u.target || !u.target.alive) u.target = this.nearestEnemy(u);
    if (!u.target) return;
    let d = this.dist(u, u.target);
    if (d > u.range) {
      let best = null, bd = 1e9;
      for (const e of this.enemies(u)) { const dd = this.dist(u, e); if (dd <= u.range && dd < bd) { bd = dd; best = e; } }
      if (best) { u.target = best; d = bd; }
    }
    if (d <= u.range) {
      if (u.maxMana > 0 && u.mana >= u.maxMana) { u.mana = 0; this.cast(u); u.atkCd = Math.max(u.atkCd, 0.3); return; }
      if (u.atkCd <= 0) { this.attack(u, u.target); u.atkCd = 1 / (u.baseAs * (u.asMul + u.haste)); }
    } else this.moveToward(u);
  }

  bfs(u, goal) {
    const start = this.key(u.r, u.c), prev = new Map([[start, -1]]), q = [[u.r, u.c]];
    for (let i = 0; i < q.length; i++) {
      const [r, c] = q[i];
      for (const [nr, nc] of hexNeighbors(r, c)) {
        const k = this.key(nr, nc);
        if (prev.has(k) || this.grid.has(k)) continue;
        prev.set(k, this.key(r, c));
        if (goal(nr, nc)) {
          let cur = k; while (prev.get(cur) !== start) cur = prev.get(cur);
          return [Math.floor(cur / COLS), cur % COLS];
        }
        q.push([nr, nc]);
      }
    }
    return null;
  }

  moveToward(u) {
    const t = u.target;
    let step = this.bfs(u, (r, c) => hexDist(r, c, t.r, t.c) <= u.range);
    if (!step) {
      const es = this.enemies(u);
      step = this.bfs(u, (r, c) => es.some(e => hexDist(r, c, e.r, e.c) <= u.range));
      if (step) u.target = null;
    }
    if (step) this.moveTo(u, step[0], step[1], MOVE_TIME);
  }

  attack(u, t) {
    const crit = Math.random() < u.crit;
    const dmg = u.ad * (crit ? u.critDmg : 1);
    u.lunge = 0.12;
    this.ev({ k: 'atk', from: u, to: t, ranged: u.range > 1 });
    this.damage(u, t, dmg, 'phys', crit);
    if (u.maxMana > 0) u.mana = Math.min(u.maxMana, u.mana + 10);
  }

  damage(src, t, amt, kind, crit) {
    if (!t || !t.alive) return 0;
    const m = kind === 'phys' ? 100 / (100 + t.armor) : kind === 'magic' ? 100 / (100 + t.mr) : 1;
    const d = amt * m; let rest = d;
    if (t.shield > 0) { const a = Math.min(t.shield, rest); t.shield -= a; rest -= a; }
    t.hp -= rest; t.flash = 0.1;
    if (t.maxMana > 0) t.mana = Math.min(t.maxMana, t.mana + Math.min(15, amt * 0.012 + d * 0.03));
    if (src) { src.dmgDone += d; if (src.lifesteal > 0 && src.alive) this.heal(src, d * src.lifesteal, true); }
    this.ev({ k: 'dmg', u: t, v: Math.round(d), kind, crit });
    if (t.hp <= 0) { t.hp = 0; t.alive = false; this.grid.delete(this.key(t.r, t.c)); this.ev({ k: 'die', u: t }); }
    return d;
  }

  heal(u, amt, silent) {
    if (!u.alive) return;
    const before = u.hp; u.hp = Math.min(u.maxHp, u.hp + amt);
    if (!silent && u.hp - before >= 1) this.ev({ k: 'heal', u, v: Math.round(u.hp - before) });
  }

  cast(u) {
    const s = u.def.skill, mul = SKILL_MUL[u.star];
    const P = s.power * mul * u.spellAmp, P2 = (s.p2 || 0) * mul;
    this.ev({ k: 'cast', u, name: s.name });
    const lowest = list => list.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    const stun = t => { if (s.stun && t.alive) t.stun = Math.max(t.stun, s.stun); };
    const extra = () => { if (s.p2kind === 'heal') this.heal(u, P2); else if (s.p2kind === 'shield') { u.shield += P2; this.ev({ k: 'shield', u }); } };
    switch (s.type) {
      case 'shieldSelf': u.shield += P; this.ev({ k: 'shield', u }); break;
      case 'nuke': {
        const t = u.target; if (!t) break;
        this.ev({ k: 'bolt', from: u, to: t, color: '#c9a5ff' });
        this.damage(u, t, P, 'magic'); stun(t); extra(); break;
      }
      case 'healLow': { const a = lowest(this.allies(u)); if (a) this.heal(a, P); break; }
      case 'shieldLow': { const a = lowest(this.allies(u)); if (a) { a.shield += P; this.ev({ k: 'shield', u: a }); } break; }
      case 'healAll': for (const a of this.allies(u)) this.heal(a, P); break;
      case 'volley': {
        const es = this.enemies(u).sort(() => Math.random() - 0.5).slice(0, s.n);
        for (const e of es) { this.ev({ k: 'bolt', from: u, to: e, color: '#9ff0c0' }); this.damage(u, e, P, 'magic'); }
        break;
      }
      case 'aoeSelf': case 'aoeTarget': {
        const c = s.type === 'aoeSelf' ? u : u.target; if (!c) break;
        const cr = c.r, cc = c.c;
        this.ev({ k: 'ring', r: cr, c: cc, radius: s.radius, color: s.stun ? '#ffd76a' : '#ff8f6a' });
        for (const e of this.enemies(u)) if (hexDist(cr, cc, e.r, e.c) <= s.radius) { this.damage(u, e, P, 'magic'); stun(e); }
        extra(); break;
      }
      case 'haste': u.haste = P / 100; u.hasteT = s.dur; this.ev({ k: 'shield', u, color: '#5ad1ff' }); break;
      case 'dash': {
        const t = lowest(this.enemies(u)); if (!t) break;
        const spot = hexNeighbors(t.r, t.c).find(([r, c]) => !this.grid.has(this.key(r, c)));
        if (spot) this.moveTo(u, spot[0], spot[1], 0.2);
        u.target = t;
        this.ev({ k: 'ring', r: t.r, c: t.c, radius: 0, color: '#c070ff' });
        this.damage(u, t, P, 'magic'); break;
      }
    }
  }

  runToEnd() { while (!this.done) this.step(); return this; }
  survivors(team) { return this.units.filter(u => u.alive && u.team === team); }
}
