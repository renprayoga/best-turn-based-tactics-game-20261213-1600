'use strict';
/* Lanternfall Tactics — an original turn-based grid tactics game.
   The tide took the causeway towns. Five lantern-keepers hold the last
   lit road against the Drowned, who come up out of the marsh at dusk.
   Initiative order, terrain cover, high ground, five hero classes with
   cooldown abilities, four enemy kinds with real AI, three missions. */

const W = 1280, H = 720, COLS = 12, ROWS = 9, TILE = 62;
const BX = 18, BY = 84;                 // board origin
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');

// ---------- seeded RNG (deterministic battles, ?seed= to replay) ----------
let seed = 20261214;
const qs = new URLSearchParams(location.search);
if (qs.get('seed')) seed = (+qs.get('seed')) >>> 0;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;

// ---------- terrain ----------
const TERRAIN = {
  '.': { name: 'Marsh grass', cost: 1, cover: 0,    c1: '#3d6b4f', c2: '#356047' },
  '=': { name: 'Causeway',    cost: 1, cover: 0,    c1: '#8a7a5c', c2: '#7d6e52' },
  'f': { name: 'Reedwood',    cost: 2, cover: 0.35, c1: '#2c5238', c2: '#274a32' },
  '^': { name: 'High stone',  cost: 2, cover: 0.15, c1: '#6e6a72', c2: '#625e68', high: true },
  '~': { name: 'Deep water',  cost: 99, cover: 0,   c1: '#1d4e63', c2: '#1a455a', water: true },
  '#': { name: 'Ruined wall', cost: 99, cover: 0,   c1: '#4c4a52', c2: '#43414a', block: true },
  '*': { name: 'Lantern shrine', cost: 1, cover: 0.1, c1: '#7a6a42', c2: '#6e603a', shrine: true },
};

// ---------- classes ----------
const HEROES = [
  { cls: 'Warden',    name: 'Mara',  hp: 34, move: 4, range: [1, 1], dmg: [9, 13], spd: 6,  color: '#e8b64c', cloak: '#8c3b2e', weapon: 'sword',
    ability: { name: 'Aegis Lantern', cd: 3, kind: 'self', desc: 'Shield self + adjacent allies for 8' } },
  { cls: 'Lantern Archer', name: 'Ivo', hp: 24, move: 4, range: [2, 4], dmg: [7, 11], spd: 8, color: '#7fd4a8', cloak: '#2e5d4b', weapon: 'bow',
    ability: { name: 'Flare Volley', cd: 3, kind: 'aoe', range: 4, desc: '3x3 flare: 6 dmg, reveals + burns' } },
  { cls: 'Tidecaller', name: 'Senn', hp: 26, move: 4, range: [1, 3], dmg: [6, 10], spd: 7, color: '#6fc3e8', cloak: '#274b73', weapon: 'staff',
    ability: { name: 'Tidal Push', cd: 2, kind: 'aoe', range: 3, desc: 'Wave: 5 dmg and shove enemies back' } },
  { cls: 'Ember Alchemist', name: 'Pell', hp: 23, move: 5, range: [1, 3], dmg: [6, 9], spd: 9, color: '#f08a4b', cloak: '#6e3421', weapon: 'flask',
    ability: { name: 'Cinder Flask', cd: 2, kind: 'aoe', range: 3, desc: '3x3 fire: 7 dmg + burn 3/turn' } },
  { cls: 'Skirmisher', name: 'Wren', hp: 27, move: 6, range: [1, 1], dmg: [8, 12], spd: 11, color: '#d8c9f0', cloak: '#4b3a6e', weapon: 'dagger',
    ability: { name: 'Second Wind', cd: 3, kind: 'self', desc: 'Heal 10 and move again' } },
];
const FOES = {
  husk:   { cls: 'Marsh Husk',  hp: 20, move: 4, range: [1, 1], dmg: [6, 9],  spd: 5,  color: '#9fb8a4', cloak: '#3a4a3e', weapon: 'claw' },
  spitter:{ cls: 'Gloam Spitter', hp: 17, move: 4, range: [2, 4], dmg: [5, 8], spd: 7, color: '#b7d97a', cloak: '#46582a', weapon: 'spit' },
  brute:  { cls: 'Drowned Brute', hp: 42, move: 3, range: [1, 1], dmg: [10, 15], spd: 4, color: '#8fb6c9', cloak: '#2c4453', weapon: 'anchor' },
  wraith: { cls: 'Lantern Wraith', hp: 19, move: 6, range: [1, 2], dmg: [7, 11], spd: 10, color: '#cfe8ff', cloak: '#33415e', weapon: 'wisp' },
  boss:   { cls: 'The Drowned King', hp: 78, move: 4, range: [1, 2], dmg: [12, 17], spd: 8, color: '#ffd97a', cloak: '#1e2c3d', weapon: 'trident' },
};

// ---------- missions (maps end: win, lose, or survive) ----------
const MISSIONS = [
  { title: 'I. First Lanterns', goal: 'Defeat every Drowned on the causeway.',
    map: [
      '~~..ff....~~',
      '~...ff..=...',
      '..f....==..f',
      '.f..##===...',
      '....#*=.....',
      '..f...==..f.',
      '.^^...==....',
      '.^^.f....ff.',
      '~~....ff..~~'],
    heroes: [[1, 7], [2, 8], [0, 6], [3, 8], [1, 5]],
    foes: [['husk', 9, 1], ['husk', 10, 3], ['spitter', 11, 2], ['husk', 8, 5], ['wraith', 10, 6], ['spitter', 9, 7]] },
  { title: 'II. The Shrine at Low Tide', goal: 'Hold the shrine: survive 8 rounds or clear the marsh.',
    survive: 8,
    map: [
      'f...~~....f.',
      '..f.~~..^^..',
      '....==..^^.f',
      '.f..==......',
      '....=*=#....',
      '..f.==..##..',
      '....==......',
      '.^^.~~..f.f.',
      '.^^.~~......'],
    heroes: [[4, 3], [3, 4], [4, 5], [2, 4], [5, 6]],
    foes: [['husk', 10, 1], ['spitter', 11, 3], ['wraith', 10, 5], ['brute', 9, 7], ['husk', 1, 0], ['spitter', 0, 2], ['wraith', 11, 8], ['husk', 10, 8]] },
  { title: 'III. The Drowned King', goal: 'Slay the Drowned King before the last lantern drowns.',
    map: [
      '~~.f....f.~~',
      '~....^^....~',
      '..f.^^^^..f.',
      '....=**=....',
      '.f..====..f.',
      '....=##=....',
      '..f......f..',
      '.^^..ff..^^.',
      '~~...ff...~~'],
    heroes: [[4, 7], [3, 8], [5, 8], [2, 7], [6, 7]],
    foes: [['boss', 6, 2], ['brute', 4, 2], ['wraith', 8, 3], ['spitter', 2, 2], ['spitter', 9, 2], ['husk', 5, 4], ['husk', 7, 4], ['wraith', 3, 3]] },
];

// ---------- state ----------
let S = null;
function newGame(missionIdx, keepHp) {
  const m = MISSIONS[missionIdx];
  const units = [];
  m.heroes.forEach(([x, y], i) => {
    const h = HEROES[i];
    units.push({ id: 'h' + i, side: 'hero', ...h, x, y, maxhp: h.hp,
      hp: keepHp && keepHp[i] ? Math.max(8, keepHp[i]) : h.hp,
      cd: 0, shield: 0, burn: 0, slow: 0, acted: false, moved: false, alive: true, face: 1 });
  });
  m.foes.forEach(([kind, x, y], i) => {
    const f = FOES[kind];
    units.push({ id: 'e' + i, side: 'foe', kind, name: f.cls, ...f, x, y, maxhp: f.hp, hp: f.hp,
      cd: 0, shield: 0, burn: 0, slow: 0, acted: false, moved: false, alive: true, face: -1 });
  });
  S = { mission: missionIdx, map: m.map, units, round: 1, screen: 'play',
    order: [], turn: 0, mode: 'move', cursor: { x: 1, y: 7 }, hover: null,
    log: ['Round 1 — the lanterns are lit. ' + m.goal], floaters: [], particles: [],
    shake: 0, banner: m.title, bannerT: 2.2, busy: false, score: 0, kills: 0,
    undo: null, help: false, time: 0 };
  startRound();
  return S;
}
const tileAt = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? '~' : S.map[y][x];
const terr = (x, y) => TERRAIN[tileAt(x, y)];
const unitAt = (x, y) => S.units.find(u => u.alive && u.x === x && u.y === y);
const active = () => S.units.find(u => u.id === S.order[S.turn]);
const alive = side => S.units.filter(u => u.alive && u.side === side);

function startRound() {
  S.order = S.units.filter(u => u.alive)
    .sort((a, b) => (b.spd + (b.slow ? -3 : 0)) - (a.spd + (a.slow ? -3 : 0)) || a.id.localeCompare(b.id))
    .map(u => u.id);
  S.turn = 0;
  for (const u of S.units) { u.acted = false; u.moved = false; if (u.cd > 0) u.cd--; }
  beginTurn();
}
function beginTurn() {
  // skip the dead, apply start-of-turn effects, end the map when it ends
  while (S.turn < S.order.length) {
    const u = active();
    if (u && u.alive) break;
    S.turn++;
  }
  if (checkEnd()) return;
  if (S.turn >= S.order.length) {
    S.round++;
    log('— Round ' + S.round + ' —');
    if (MISSIONS[S.mission].survive && S.round > MISSIONS[S.mission].survive) return winMap('The shrine still burns at dawn.');
    startRound(); return;
  }
  const u = active();
  S.mode = 'move'; S.undo = null;
  S.cursor = { x: u.x, y: u.y };
  if (u.burn > 0) { hurt(u, 3, 'burn'); u.burn--; if (!u.alive) { nextTurn(); return; } }
  if (terr(u.x, u.y).shrine && u.side === 'hero') { heal(u, 4); log(u.name + ' rests in lantern light (+4).'); }
  if (u.side === 'foe') { S.busy = true; setTimeout(() => aiTurn(u), 650); }
  else S.busy = false;
}
function nextTurn() { S.turn++; beginTurn(); }
function checkEnd() {
  if (!S || S.screen !== 'play') return true;
  if (alive('hero').length === 0) { S.screen = 'lose'; return true; }
  const boss = S.units.find(u => u.kind === 'boss');
  if (boss && !boss.alive) { winMap('The Drowned King sinks. The road stays lit.'); return true; }
  if (alive('foe').length === 0) { winMap('The causeway is clear and every lantern still burns.'); return true; }
  return false;
}
function winMap(msg) {
  S.screen = S.mission >= MISSIONS.length - 1 ? 'campaign' : 'win';
  S.winMsg = msg;
  S.score += alive('hero').reduce((a, u) => a + u.hp, 0) * 10 + Math.max(0, 12 - S.round) * 50;
}
function log(t) { S.log.push(t); if (S.log.length > 40) S.log.shift(); }
function floater(x, y, text, color) { S.floaters.push({ x, y, text, color, t: 0 }); }
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 14); i++)
    S.particles.push({ x: BX + x * TILE + 31, y: BY + y * TILE + 31,
      vx: (rnd() - .5) * 190, vy: -rnd() * 170 - 30, t: 0, life: .5 + rnd() * .5, color });
}

// ---------- movement (Dijkstra over terrain costs) ----------
function moveRange(u) {
  const budget = u.move - (u.slow ? 2 : 0);
  const best = new Map([[key(u.x, u.y), 0]]), prev = new Map(), q = [[0, u.x, u.y]];
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = q.shift();
    if (c > best.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const t = terr(nx, ny);
      if (t.cost > 90) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;          // cannot pass enemies
      const nc = c + t.cost;
      if (nc <= budget && nc < (best.get(key(nx, ny)) ?? 1e9)) {
        best.set(key(nx, ny), nc); prev.set(key(nx, ny), key(x, y)); q.push([nc, nx, ny]);
      }
    }
  }
  for (const k of [...best.keys()]) {                    // cannot stop on a unit
    const [x, y] = k.split(',').map(Number), occ = unitAt(x, y);
    if (occ && occ !== u) best.delete(k);
  }
  return { tiles: best, prev };
}
function pathTo(u, tx, ty) {
  const { prev } = moveRange(u), path = [];
  let k = key(tx, ty);
  if (!prev.has(k) && k !== key(u.x, u.y)) return path;
  while (k && k !== key(u.x, u.y)) { const [x, y] = k.split(',').map(Number); path.unshift([x, y]); k = prev.get(k); }
  return path;
}
// ranged line of sight: ruined walls block, reedwood does not
function los(a, b) {
  let x = a.x, y = a.y; const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1; let err = dx - dy, guard = 0;
  while (!(x === b.x && y === b.y) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (!(x === b.x && y === b.y) && terr(x, y).block) return false;
  }
  return true;
}
function rangeOf(u) { const hi = terr(u.x, u.y).high && u.range[1] > 1 ? 1 : 0; return [u.range[0], u.range[1] + hi]; }
function canHit(u, t) {
  const [lo, hi] = rangeOf(u), d = dist(u, t);
  return d >= lo && d <= hi && (d <= 1 || los(u, t));
}
function targetsInRange(u) {
  return S.units.filter(t => t.alive && t.side !== u.side && canHit(u, t));
}
function attackTiles(u) {   // every tile the active unit could strike
  const [lo, hi] = rangeOf(u), out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= lo && d <= hi && (d <= 1 || los(u, { x, y }))) out.push([x, y]);
  }
  return out;
}

// ---------- combat ----------
function hurt(u, amount, why) {
  let left = amount;
  if (u.shield > 0) { const s = Math.min(u.shield, left); u.shield -= s; left -= s; }
  u.hp -= left;
  floater(u.x, u.y, '-' + amount + (why ? ' ' + why : ''), u.side === 'hero' ? '#ff9d8a' : '#ffe28a');
  burst(u.x, u.y, u.side === 'hero' ? '#ff8a70' : '#ffd97a', 10);
  if (u.hp <= 0 && u.alive) {
    u.alive = false; u.hp = 0;
    log(u.name + ' falls into the marsh.');
    burst(u.x, u.y, '#cfe8ff', 26);
    if (u.side === 'foe') { S.kills++; S.score += u.kind === 'boss' ? 500 : 100; }
  }
}
function heal(u, amount) {
  const got = Math.min(u.maxhp - u.hp, amount);
  if (got > 0) { u.hp += got; floater(u.x, u.y, '+' + got, '#9fe8b0'); }
}
function strike(u, t) {
  const cover = terr(t.x, t.y).cover;
  const highBonus = terr(u.x, u.y).high && !terr(t.x, t.y).high ? 2 : 0;
  const crit = rnd() < 0.12;
  let dmg = Math.round((ri(u.dmg[0], u.dmg[1]) + highBonus) * (1 - cover) * (crit ? 1.6 : 1));
  dmg = Math.max(1, dmg);
  u.face = t.x >= u.x ? 1 : -1;
  log(u.name + ' hits ' + t.name + ' for ' + dmg + (crit ? ' — CRITICAL!' : '') + (cover ? ' (cover)' : '') + '.');
  if (crit) S.shake = 0.35;
  hurt(t, dmg, crit ? 'crit' : '');
  sfx(crit ? 'crit' : 'hit');
  u.acted = true;
}
function useAbility(u, tx, ty) {
  const ab = u.ability;
  u.cd = ab.cd; u.acted = true;
  if (ab.name === 'Aegis Lantern') {
    for (const a of alive('hero')) if (dist(u, a) <= 1) { a.shield += 8; floater(a.x, a.y, 'shield 8', '#ffe9a8'); }
    log(u.name + ' raises the Aegis Lantern.'); burst(u.x, u.y, '#ffe9a8', 22); sfx('buff');
  } else if (ab.name === 'Second Wind') {
    heal(u, 10); u.moved = false; u.acted = false; S.mode = 'move';
    log(u.name + ' catches a second wind.'); sfx('buff'); return false;   // keeps the turn
  } else {
    const dmg = ab.name === 'Flare Volley' ? 6 : ab.name === 'Tidal Push' ? 5 : 7;
    log(u.name + ' uses ' + ab.name + '!');
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      burst(x, y, ab.name === 'Tidal Push' ? '#6fc3e8' : '#f0a04b', 8);
      const t = unitAt(x, y);
      if (!t || t.side === u.side) continue;
      hurt(t, dmg, '');
      if (ab.name === 'Cinder Flask' || ab.name === 'Flare Volley') t.burn = Math.max(t.burn, 2);
      if (ab.name === 'Tidal Push' && t.alive) {           // shove away from caster
        const dx = Math.sign(t.x - u.x), dy = Math.sign(t.y - u.y);
        const nx = t.x + dx, ny = t.y + dy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && terr(nx, ny).cost < 90 && !unitAt(nx, ny)) { t.x = nx; t.y = ny; }
        t.slow = 1;
      }
    }
    S.shake = 0.3; sfx('boom');
  }
  return true;
}

// ---------- enemy AI: pick the tile+target with the best trade ----------
function aiTurn(u) {
  if (S.screen !== 'play' || !u.alive) { S.busy = false; nextTurn(); return; }
  const { tiles } = moveRange(u);
  let best = null;
  for (const k of tiles.keys()) {
    const [x, y] = k.split(',').map(Number);
    const ghost = { ...u, x, y };
    for (const t of alive('hero')) {
      if (!canHit(ghost, t)) continue;
      const expected = (u.dmg[0] + u.dmg[1]) / 2 * (1 - terr(t.x, t.y).cover);
      let value = expected + (expected >= t.hp ? 40 : 0) + (t.hp <= 10 ? 8 : 0)
        + terr(x, y).cover * 6 + (terr(x, y).high ? 3 : 0) - tiles.get(k) * 0.2;
      if (u.range[1] > 1) value -= Math.max(0, 3 - dist(ghost, t)) * 2;  // ranged keeps distance
      if (!best || value > best.value) best = { x, y, target: t, value };
    }
  }
  if (!best) {  // nobody reachable: advance on the nearest hero, prefer cover
    let bd = 1e9;
    for (const k of tiles.keys()) {
      const [x, y] = k.split(',').map(Number);
      const d = Math.min(...alive('hero').map(t => Math.abs(x - t.x) + Math.abs(y - t.y)));
      const v = d - terr(x, y).cover * 2;
      if (v < bd) { bd = v; best = { x, y, target: null }; }
    }
  }
  if (best && (best.x !== u.x || best.y !== u.y)) { u.face = best.x >= u.x ? 1 : -1; u.x = best.x; u.y = best.y; u.moved = true; sfx('step'); }
  setTimeout(() => {
    if (S.screen === 'play' && u.alive && best && best.target && best.target.alive && canHit(u, best.target)) strike(u, best.target);
    else if (S.screen === 'play') log(u.name + ' waits in the reeds.');
    S.busy = false;
    if (!checkEnd()) setTimeout(nextTurn, 420);
  }, 480);
}

// ---------- sound (generated, no files) ----------
let AC = null;
function sfx(kind) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    const f = { hit: 180, crit: 520, boom: 90, buff: 660, step: 240, select: 440, win: 784 }[kind] || 330;
    o.type = kind === 'boom' ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f * 0.55), t + 0.16);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.22);
  } catch (e) { /* silent */ }
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(t, x, y, size, color, align, bold) {
  ctx.font = (bold ? 'bold ' : '') + size + 'px Georgia, serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
const px = x => BX + x * TILE, py = y => BY + y * TILE;

function drawTerrain(x, y, t) {
  const c = tileAt(x, y), tr = TERRAIN[c], X = px(x), Y = py(y);
  ctx.fillStyle = (x + y) % 2 ? tr.c1 : tr.c2;
  ctx.fillRect(X, Y, TILE, TILE);
  const hsh = ((x * 37 + y * 91) % 10) / 10;
  if (tr.water) {
    ctx.strokeStyle = 'rgba(160,220,240,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = Y + 18 + i * 26 + Math.sin(t * 1.6 + x + i) * 3;
      ctx.beginPath(); ctx.moveTo(X + 8, wy);
      ctx.quadraticCurveTo(X + 31, wy - 6, X + 54, wy); ctx.stroke();
    }
  } else if (c === 'f') {
    for (let i = 0; i < 5; i++) {
      const tx = X + 10 + ((i * 23 + x * 7) % 42), ty = Y + 52;
      ctx.strokeStyle = '#1e3d28'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.sin(t + i) * 3, ty - 22, tx + (hsh - .5) * 10, ty - 34 - (i % 3) * 6); ctx.stroke();
      ctx.fillStyle = '#7a9a4e'; ctx.beginPath();
      ctx.ellipse(tx + (hsh - .5) * 10, ty - 36 - (i % 3) * 6, 3.5, 7, 0, 0, 7); ctx.fill();
    }
  } else if (c === '^') {
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.beginPath(); ctx.moveTo(X + 8, Y + 50); ctx.lineTo(X + 31, Y + 12); ctx.lineTo(X + 54, Y + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d8894'; ctx.beginPath();
    ctx.moveTo(X + 22, Y + 50); ctx.lineTo(X + 40, Y + 24); ctx.lineTo(X + 54, Y + 50); ctx.closePath(); ctx.fill();
  } else if (c === '#') {
    ctx.fillStyle = '#5d5a66'; ctx.fillRect(X + 6, Y + 16, 50, 38);
    ctx.fillStyle = '#6d6a78'; ctx.fillRect(X + 6, Y + 16, 50, 9);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
    ctx.strokeRect(X + 6, Y + 16, 50, 38);
    ctx.beginPath(); ctx.moveTo(X + 6, Y + 35); ctx.lineTo(X + 56, Y + 35);
    ctx.moveTo(X + 31, Y + 16); ctx.lineTo(X + 31, Y + 35); ctx.stroke();
  } else if (c === '=') {
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    ctx.fillRect(X + 6 + hsh * 8, Y + 12, 16, 10); ctx.fillRect(X + 34, Y + 38, 18, 10);
    ctx.strokeStyle = 'rgba(60,45,25,.5)'; ctx.lineWidth = 2;
    ctx.strokeRect(X + 3, Y + 3, TILE - 6, TILE - 6);
  } else if (tr.shrine) {
    const glow = 0.55 + Math.sin(t * 3 + x) * 0.2;
    const g = ctx.createRadialGradient(X + 31, Y + 30, 4, X + 31, Y + 30, 44);
    g.addColorStop(0, 'rgba(255,214,120,' + glow + ')'); g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g; ctx.fillRect(X - 12, Y - 12, TILE + 24, TILE + 24);
    ctx.fillStyle = '#4a3a22'; ctx.fillRect(X + 27, Y + 26, 8, 28);
    ctx.fillStyle = '#ffd97a'; rr(X + 21, Y + 8, 20, 22, 5); ctx.fill();
    ctx.strokeStyle = '#8c6a2e'; ctx.lineWidth = 2; rr(X + 21, Y + 8, 20, 22, 5); ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,240,.10)';
    for (let i = 0; i < 3; i++) ctx.fillRect(X + 10 + ((i * 29 + y * 13) % 40), Y + 14 + ((i * 17 + x * 11) % 36), 3, 7);
  }
  ctx.strokeStyle = 'rgba(10,20,16,.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(X + .5, Y + .5, TILE - 1, TILE - 1);
}

function drawUnit(u, t, isActive) {
  const X = px(u.x) + 31, Y = py(u.y) + 34, bob = Math.sin(t * 2.4 + u.x * 2 + u.y) * 1.6;
  const boss = u.kind === 'boss', sc = boss ? 1.3 : u.kind === 'brute' ? 1.18 : 1;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(X, Y + 20 * sc, 17 * sc, 6, 0, 0, 7); ctx.fill();
  if (isActive) {
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(X, Y + 20 * sc, 21 + Math.sin(t * 5) * 2, 8, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.moveTo(X - 8, Y - 52 * sc); ctx.lineTo(X + 8, Y - 52 * sc); ctx.lineTo(X, Y - 40 * sc); ctx.closePath(); ctx.fill();
  }
  ctx.save(); ctx.translate(X, Y + bob); ctx.scale(u.face * sc, sc);
  // cloak
  ctx.fillStyle = u.cloak;
  ctx.beginPath(); ctx.moveTo(-13, 20); ctx.quadraticCurveTo(-16, -8, -6, -20);
  ctx.lineTo(8, -20); ctx.quadraticCurveTo(16, -6, 13, 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = u.color; ctx.fillRect(-13, 14, 26, 5);              // sash
  // head / hood
  ctx.fillStyle = u.side === 'hero' ? '#f0c8a0' : '#b9c9bd';
  ctx.beginPath(); ctx.arc(1, -24, 9, 0, 7); ctx.fill();
  ctx.fillStyle = u.cloak;
  ctx.beginPath(); ctx.arc(0, -27, 10.5, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.strokeStyle = u.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, -27, 10.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.fillStyle = u.side === 'hero' ? '#2b2118' : '#bfefff';
  ctx.beginPath(); ctx.arc(5, -24, 1.8, 0, 7); ctx.fill();            // eye
  if (boss) { ctx.fillStyle = '#ffd97a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 7 - 3, -32); ctx.lineTo(i * 7, -42); ctx.lineTo(i * 7 + 3, -32); ctx.closePath(); ctx.fill(); } }
  // weapon
  ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const wx = 14, wy = -6;
  if (u.weapon === 'sword' || u.weapon === 'dagger') {
    const L = u.weapon === 'sword' ? 24 : 15;
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + L * .7, wy - L * .7); ctx.stroke();
    ctx.strokeStyle = '#c9a24b'; ctx.beginPath(); ctx.moveTo(wx - 3, wy + 3); ctx.lineTo(wx + 4, wy - 4); ctx.stroke();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#8c6a3e'; ctx.beginPath(); ctx.arc(wx, wy - 4, 15, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(wx + 5, wy - 18); ctx.lineTo(wx + 5, wy + 10); ctx.stroke();
  } else if (u.weapon === 'staff' || u.weapon === 'trident') {
    ctx.strokeStyle = '#7a5a34'; ctx.beginPath(); ctx.moveTo(wx, wy + 18); ctx.lineTo(wx + 4, wy - 26); ctx.stroke();
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(wx + 4, wy - 29, 5.5, 0, 7); ctx.fill();
    if (u.weapon === 'trident') { ctx.strokeStyle = '#d8c98a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(wx + 4 + i * 6, wy - 26); ctx.lineTo(wx + 4 + i * 6, wy - 38); ctx.stroke(); } }
  } else if (u.weapon === 'flask') {
    ctx.fillStyle = '#f08a4b'; ctx.beginPath(); ctx.arc(wx + 3, wy - 8, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe2b0'; ctx.beginPath(); ctx.arc(wx + 1, wy - 11, 2.4, 0, 7); ctx.fill();
  } else if (u.weapon === 'anchor') {
    ctx.strokeStyle = '#9fb4c0'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wx, wy - 16); ctx.lineTo(wx, wy + 14); ctx.stroke();
    ctx.beginPath(); ctx.arc(wx, wy + 8, 11, 0.2, Math.PI - 0.2); ctx.stroke();
  } else {  // claw / spit / wisp
    ctx.strokeStyle = u.color; ctx.lineWidth = 2.6;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(wx, wy + i * 5); ctx.lineTo(wx + 13, wy + i * 8 - 3); ctx.stroke(); }
    if (u.weapon === 'wisp') { ctx.fillStyle = 'rgba(190,230,255,.85)'; ctx.beginPath(); ctx.arc(wx + 6, wy - 20, 5 + Math.sin(t * 6) * 1.2, 0, 7); ctx.fill(); }
  }
  if (u.side === 'hero') {  // every keeper carries a lantern
    const g = ctx.createRadialGradient(-15, -2, 2, -15, -2, 26);
    g.addColorStop(0, 'rgba(255,214,120,.75)'); g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g; ctx.fillRect(-42, -29, 54, 54);
    ctx.fillStyle = '#ffd97a'; rr(-19, -8, 8, 11, 2); ctx.fill();
  }
  ctx.restore();
  // hp bar + status
  const bw = 44 * sc, bx = X - bw / 2, byy = py(u.y) + 3;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(bx - 1, byy - 1, bw + 2, 8, 3); ctx.fill();
  ctx.fillStyle = u.side === 'hero' ? '#7fe08f' : '#ff8a70';
  rr(bx, byy, bw * clamp(u.hp / u.maxhp, 0, 1), 6, 3); ctx.fill();
  if (u.shield > 0) { ctx.fillStyle = '#ffe9a8'; rr(bx, byy, bw * clamp(u.shield / u.maxhp, 0, 1), 3, 2); ctx.fill(); }
  let sx = bx;
  if (u.burn > 0) { text('🔥', sx + 6, byy + 15, 11, '#fff', 'center'); sx += 15; }
  if (u.slow > 0) { text('❄', sx + 6, byy + 15, 11, '#cfe8ff', 'center'); }
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(13,28,38,.92)'; rr(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,.45)'; ctx.lineWidth = 1.5; rr(x, y, w, h, 12); ctx.stroke();
}

let buttons = [];
function button(x, y, w, h, label, action, enabled, hot) {
  buttons.push({ x, y, w, h, action, enabled: enabled !== false });
  ctx.fillStyle = enabled === false ? 'rgba(70,80,88,.6)' : hot ? '#8c6a2e' : 'rgba(38,66,82,.95)';
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = hot ? '#ffd97a' : 'rgba(180,220,235,.5)'; ctx.lineWidth = 1.4; rr(x, y, w, h, 8); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 15, enabled === false ? '#8a949c' : '#f3e9d2', 'center', true);
}

function drawOrder() {
  text('TURN ORDER', 20, 26, 13, '#c9b98a', 'left', true);
  let x = 118;
  const seq = S.order.slice(S.turn).concat(S.order.slice(0, S.turn));
  for (const id of seq) {
    const u = S.units.find(v => v.id === id);
    if (!u || !u.alive) continue;
    const isA = id === S.order[S.turn];
    ctx.fillStyle = u.side === 'hero' ? 'rgba(46,93,75,.95)' : 'rgba(94,44,40,.95)';
    rr(x, 10, 76, 34, 8); ctx.fill();
    ctx.strokeStyle = isA ? '#ffd97a' : 'rgba(255,255,255,.25)'; ctx.lineWidth = isA ? 2.6 : 1.2;
    rr(x, 10, 76, 34, 8); ctx.stroke();
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(x + 14, 27, 8, 0, 7); ctx.fill();
    text(u.name.split(' ').pop().slice(0, 8), x + 26, 22, 12.5, '#fff', 'left', true);
    text(u.hp + ' hp', x + 26, 36, 11, '#d8e6dc', 'left');
    x += 82;
    if (x > 760) break;
  }
  text('ROUND ' + S.round + (MISSIONS[S.mission].survive ? ' / ' + MISSIONS[S.mission].survive : ''), 1258, 20, 16, '#ffd97a', 'right', true);
  text('Score ' + S.score + '   Foes down ' + S.kills, 1258, 42, 13, '#c9d8de', 'right');
}

function drawSide() {
  const X = 782, u = active();
  panel(X, 84, 480, 558);
  text(MISSIONS[S.mission].title, X + 20, 108, 20, '#ffd97a', 'left', true);
  text(MISSIONS[S.mission].goal, X + 20, 132, 13.5, '#d8e6dc', 'left');
  if (!u) return;
  // active unit card
  ctx.fillStyle = u.side === 'hero' ? 'rgba(46,93,75,.55)' : 'rgba(94,44,40,.55)';
  rr(X + 16, 148, 448, 118, 10); ctx.fill();
  ctx.strokeStyle = u.color; ctx.lineWidth = 1.6; rr(X + 16, 148, 448, 118, 10); ctx.stroke();
  const keep = { x: u.x, y: u.y }; u.x = -10; // draw portrait by hand instead
  ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(X + 52, 196, 24, 0, 7); ctx.fill();
  ctx.fillStyle = u.cloak; ctx.beginPath(); ctx.arc(X + 52, 188, 25, Math.PI, 0); ctx.fill();
  ctx.fillStyle = u.side === 'hero' ? '#f0c8a0' : '#b9c9bd';
  ctx.beginPath(); ctx.arc(X + 52, 198, 14, 0, 7); ctx.fill();
  u.x = keep.x;
  text(u.name + ' — ' + u.cls, X + 90, 170, 19, '#fff', 'left', true);
  const [lo, hi] = rangeOf(u);
  text('HP ' + u.hp + '/' + u.maxhp + (u.shield ? '  (+' + u.shield + ' shield)' : '') +
       '    Move ' + u.move + '    Range ' + lo + (hi > lo ? '–' + hi : '') +
       '    Dmg ' + u.dmg[0] + '–' + u.dmg[1], X + 90, 196, 14.5, '#e8f0e4', 'left');
  const tr = terr(u.x, u.y);
  text('Standing: ' + tr.name + (tr.cover ? '  (cover −' + Math.round(tr.cover * 100) + '% dmg)' : '') +
       (tr.high ? '  (+1 range)' : '') + (u.burn ? '   🔥burning' : '') + (u.slow ? '   ❄slowed' : ''),
       X + 90, 220, 13.5, '#c9d8de', 'left');
  text(u.side === 'hero'
    ? (S.mode === 'move' && !u.moved ? 'Blue tiles: click to move. Then strike a red tile.'
      : S.mode === 'ability' ? 'Choose a target tile for ' + u.ability.name + '.'
      : 'Red tiles: click an enemy to strike, or use an ability.')
    : u.name + ' is moving…', X + 90, 244, 13.5, '#ffd97a', 'left');
  // actions
  const byy = 280;
  if (u.side === 'hero' && S.screen === 'play') {
    button(X + 16, byy, 140, 40, '⚔ Attack [A]', () => { S.mode = 'attack'; }, !u.acted, S.mode === 'attack');
    const ab = u.ability;
    button(X + 164, byy, 180, 40, '✦ ' + ab.name + (u.cd ? ' (' + u.cd + ')' : '') + ' [Q]',
      () => { if (ab.kind === 'self') { if (useAbility(u, u.x, u.y)) endActivation(); } else S.mode = 'ability'; },
      !u.acted && u.cd === 0, S.mode === 'ability');
    button(X + 352, byy, 112, 40, 'End turn ⏎', () => endActivation(), true, false);
    button(X + 16, byy + 48, 140, 34, '↩ Undo move [U]', () => undoMove(), !!S.undo && !u.acted, false);
    button(X + 164, byy + 48, 180, 34, '? How to play [H]', () => { S.help = !S.help; }, true, S.help);
    button(X + 352, byy + 48, 112, 34, 'Restart [R]', () => newGame(S.mission), true, false);
    text(u.ability.name + ': ' + u.ability.desc, X + 16, byy + 100, 13, '#c9b98a', 'left');
  }
  // roster
  let ry = 398;
  text('LANTERN-KEEPERS', X + 20, ry, 13, '#9fe8b0', 'left', true);
  text('THE DROWNED', X + 258, ry, 13, '#ff9d8a', 'left', true);
  const heroes = S.units.filter(v => v.side === 'hero'), foes = S.units.filter(v => v.side === 'foe');
  for (let i = 0; i < Math.max(heroes.length, foes.length); i++) {
    ry += 21;
    for (const [list, ox] of [[heroes, X + 20], [foes, X + 258]]) {
      const v = list[i]; if (!v) continue;
      ctx.fillStyle = v.color; ctx.beginPath(); ctx.arc(ox + 6, ry, 6, 0, 7); ctx.fill();
      text(v.name, ox + 18, ry, 13, v.alive ? '#f3e9d2' : '#6a747c', 'left', v === u);
      ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ox + 118, ry - 5, 62, 10, 4); ctx.fill();
      ctx.fillStyle = v.side === 'hero' ? '#7fe08f' : '#ff8a70';
      if (v.alive) { rr(ox + 118, ry - 5, 62 * v.hp / v.maxhp, 10, 4); ctx.fill(); }
      text(v.alive ? v.hp + '' : '✝', ox + 186, ry, 12, '#d8e6dc', 'left');
    }
  }
  // log
  const ly = 398 + (Math.max(heroes.length, foes.length) + 1) * 21 + 14;
  text('BATTLE LOG', X + 20, ly, 13, '#c9b98a', 'left', true);
  S.log.slice(-4).forEach((l, i) => text(l.length > 56 ? l.slice(0, 55) + '…' : l, X + 20, ly + 20 + i * 18, 12.5, i === 3 ? '#f3e9d2' : '#a9bcc2', 'left'));
}

function drawBoard(t) {
  const u = active();
  ctx.save();
  if (S.shake > 0) ctx.translate((rnd() - .5) * 8 * S.shake, (rnd() - .5) * 8 * S.shake);
  ctx.fillStyle = '#0d212e'; rr(BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,.5)'; ctx.lineWidth = 2; rr(BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(x, y, t);
  // highlights
  if (S.screen === 'play' && u && u.side === 'hero' && !S.busy) {
    if (S.mode === 'move' && !u.moved) {
      const { tiles } = moveRange(u);
      for (const k of tiles.keys()) {
        const [x, y] = k.split(',').map(Number);
        if (x === u.x && y === u.y) continue;
        ctx.fillStyle = 'rgba(90,170,255,.34)'; ctx.fillRect(px(x) + 3, py(y) + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = 'rgba(160,210,255,.8)'; ctx.lineWidth = 1.6;
        ctx.strokeRect(px(x) + 3, py(y) + 3, TILE - 6, TILE - 6);
      }
      const hov = S.hover || S.cursor;
      if (hov && tiles.has(key(hov.x, hov.y))) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(px(u.x) + 31, py(u.y) + 31);
        for (const [x, y] of pathTo(u, hov.x, hov.y)) ctx.lineTo(px(x) + 31, py(y) + 31);
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (S.mode === 'attack' || (S.mode === 'move' && u.moved) || S.mode === 'ability') {
      const tiles = S.mode === 'ability'
        ? (() => { const out = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
            if (Math.abs(x - u.x) + Math.abs(y - u.y) <= u.ability.range) out.push([x, y]); return out; })()
        : attackTiles(u);
      for (const [x, y] of tiles) {
        const foe = unitAt(x, y);
        ctx.fillStyle = foe && foe.side === 'foe' ? 'rgba(255,70,50,.45)' : 'rgba(255,110,80,.20)';
        ctx.fillRect(px(x) + 3, py(y) + 3, TILE - 6, TILE - 6);
        if (foe && foe.side === 'foe') {
          ctx.strokeStyle = '#ff5a40'; ctx.lineWidth = 2.6;
          ctx.strokeRect(px(x) + 3, py(y) + 3, TILE - 6, TILE - 6);
          const label = S.mode === 'ability'
            ? (u.ability.name === 'Tidal Push' ? '5 + shove' : u.ability.name === 'Flare Volley' ? '6 + burn' : '7 + burn')
            : Math.round(u.dmg[0] * (1 - terr(x, y).cover)) + '–' + Math.round(u.dmg[1] * (1 - terr(x, y).cover)) + ' dmg';
          ctx.fillStyle = 'rgba(0,0,0,.65)'; rr(px(x) + 6, py(y) + TILE - 20, 50, 16, 4); ctx.fill();
          text(label, px(x) + 31, py(y) + TILE - 12, 11, '#ffd9c9', 'center', true);
        }
      }
      if (S.mode === 'ability' && (S.hover || S.cursor)) {
        const c = S.hover || S.cursor;
        ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3;
        ctx.strokeRect(px(c.x - 1) + 2, py(c.y - 1) + 2, TILE * 3 - 4, TILE * 3 - 4);
      }
    }
  }
  // cursor
  if (S.screen === 'play') {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.4;
    ctx.strokeRect(px(S.cursor.x) + 1, py(S.cursor.y) + 1, TILE - 2, TILE - 2);
  }
  const sorted = [...S.units].filter(v => v.alive).sort((a, b) => a.y - b.y);
  for (const v of sorted) drawUnit(v, t, v === u && S.screen === 'play');
  // particles + floaters
  for (const p of S.particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const f of S.floaters)
    text(f.text, px(f.x) + 31, py(f.y) + 6 - f.t * 34, 17, f.color, 'center', true);
  ctx.restore();
}

function overlay(title, lines, btnLabel, action) {
  ctx.fillStyle = 'rgba(6,14,20,.72)'; ctx.fillRect(0, 0, W, H);
  panel(340, 150, 600, 400);
  text(title, 640, 216, 44, '#ffd97a', 'center', true);
  lines.forEach((l, i) => text(l, 640, 272 + i * 30, 17, '#e8f0e4', 'center'));
  button(490, 452, 300, 54, btnLabel, action, true, true);
}
function drawTitle(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#122c3d'); g.addColorStop(0.6, '#173a3a'); g.addColorStop(1, '#0a1a24');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {  // stars + drifting lantern motes
    const x = (i * 173) % W, y = (i * 97) % 300;
    ctx.fillStyle = 'rgba(255,240,200,' + (0.25 + 0.5 * Math.abs(Math.sin(t + i))) + ')';
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
  }
  // marsh silhouettes + lantern posts
  ctx.fillStyle = '#0d222b';
  ctx.beginPath(); ctx.moveTo(0, 560);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 545 + Math.sin(x * 0.01) * 22);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const x = 90 + i * 185, y = 585 + Math.sin(i * 2.1) * 16;
    ctx.fillStyle = '#08161e'; ctx.fillRect(x - 3, y - 74, 6, 78);
    const glow = 0.6 + Math.sin(t * 2.6 + i * 1.7) * 0.25;
    const rg = ctx.createRadialGradient(x, y - 84, 3, x, y - 84, 52);
    rg.addColorStop(0, 'rgba(255,214,120,' + glow + ')'); rg.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - 52, y - 136, 104, 104);
    ctx.fillStyle = '#ffd97a'; rr(x - 9, y - 95, 18, 22, 4); ctx.fill();
  }
  text('🏮 LANTERNFALL TACTICS', 640, 128, 58, '#ffd97a', 'center', true);
  text('Hold the drowned causeway. Five lantern-keepers, three missions, one long dusk.', 640, 176, 19, '#d8e6dc', 'center');
  const feats = ['♟ Initiative turn order — speed decides who acts', '🗺 Terrain: reedwood cover, high stone +range, shrines heal',
    '✦ 5 hero classes, cooldown abilities, burn / slow / shield', '👹 Enemy AI that hunts the wounded and uses cover'];
  feats.forEach((f, i) => text(f, 640, 232 + i * 32, 17, '#c9d8de', 'center'));
  MISSIONS.forEach((m, i) =>
    button(300 + i * 240, 392, 220, 52, m.title, () => { newGame(i); sfx('select'); }, true, i === 0));
  text('Mouse: click blue tiles to move, red enemies to strike   •   Keys: arrow cursor, Enter confirm, A attack, Q ability, U undo, Space end turn, H help', 640, 486, 14.5, '#9fb4bc', 'center');
}
function drawHelp() {
  ctx.fillStyle = 'rgba(6,14,20,.78)'; ctx.fillRect(0, 0, W, H);
  panel(290, 90, 700, 540);
  text('How to play', 640, 132, 32, '#ffd97a', 'center', true);
  const lines = [
    'Units act in initiative order (speed, top bar) — heroes and Drowned interleaved.',
    'On a hero turn: click a blue tile to move (terrain costs apply), then click a',
    'red enemy to strike, or press Q for the class ability. Space ends the turn.',
    '',
    '🌿 Reedwood: costs 2 to enter, −35% damage taken.   ⛰ High stone: +1 range, +2 dmg.',
    '🏮 Lantern shrine: heroes heal 4 at turn start.   🌊 Deep water & walls block movement.',
    '🔥 Burn ticks 3/turn.  ❄ Slow cuts move and initiative.  Shields soak damage first.',
    '',
    'The Drowned hunt wounded heroes, keep their distance when ranged, and use cover.',
    'Win each map by clearing it (mission II can also be survived); lose if all keepers fall.',
    'Keys: arrows + Enter, A attack, Q ability, U undo move, Space end, R restart, H close.',
  ];
  lines.forEach((l, i) => text(l, 640, 182 + i * 30, 16, '#e8f0e4', 'center'));
  button(540, 552, 200, 46, 'Close [H]', () => { S.help = false; }, true, true);
}

function draw(t) {
  buttons = [];
  ctx.clearRect(0, 0, W, H);
  if (S.screen === 'title') { drawTitle(t); return; }
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#10252f'); g.addColorStop(1, '#0a1a24');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  drawOrder(); drawBoard(t); drawSide();
  text('Click blue = move • red = strike • A attack • Q ability • U undo • Space end turn • H help • R restart',
    392, 678, 14, '#9fb4bc', 'center');
  if (S.bannerT > 0 && S.screen === 'play') {
    ctx.globalAlpha = clamp(S.bannerT, 0, 1);
    ctx.fillStyle = 'rgba(6,14,20,.55)'; ctx.fillRect(0, 300, 782, 84);
    text(S.banner, 392, 332, 36, '#ffd97a', 'center', true);
    text(MISSIONS[S.mission].goal, 392, 364, 16, '#e8f0e4', 'center');
    ctx.globalAlpha = 1;
  }
  if (S.help) drawHelp();
  if (S.screen === 'win') overlay('🏮 Mission complete!', [S.winMsg, 'Rounds: ' + S.round + '   Foes down: ' + S.kills + '   Score: ' + S.score,
    'The keepers carry their lanterns to the next stretch of road.'],
    'Next mission →', () => newGame(S.mission + 1, S.units.filter(u => u.side === 'hero').map(u => u.hp)));
  if (S.screen === 'campaign') overlay('🌅 Dawn on the causeway', [S.winMsg, 'All three missions complete. Score: ' + S.score,
    'Every lantern on the road still burns because you held it.'],
    'Play again', () => { S.screen = 'title'; });
  if (S.screen === 'lose') overlay('🌊 The lanterns drown', ['The last keeper falls and the marsh takes the road.',
    'Rounds survived: ' + S.round + '   Foes down: ' + S.kills + '   Score: ' + S.score],
    'Try the mission again', () => newGame(S.mission));
}

// ---------- input ----------
function endActivation() {
  if (S.screen !== 'play' || S.busy) return;
  const u = active(); if (!u || u.side !== 'hero') return;
  u.acted = true; log(u.name + ' ends their turn.');
  if (!checkEnd()) nextTurn();
}
function undoMove() {
  const u = active();
  if (!S.undo || !u || u.acted) return;
  u.x = S.undo.x; u.y = S.undo.y; u.moved = false; S.undo = null; S.mode = 'move';
  log(u.name + ' steps back.');
}
function clickTile(x, y) {
  const u = active();
  if (S.screen !== 'play' || S.busy || S.help || !u || u.side !== 'hero') return;
  S.cursor = { x, y };
  const t = unitAt(x, y);
  if (S.mode === 'ability') {
    if (Math.abs(x - u.x) + Math.abs(y - u.y) <= u.ability.range) {
      if (useAbility(u, x, y)) { if (!checkEnd()) nextTurn(); }
    }
    return;
  }
  if (t && t.side === 'foe' && !u.acted && canHit(u, t)) {
    strike(u, t);
    if (!checkEnd()) setTimeout(nextTurn, 450);
    return;
  }
  if (!u.moved && !u.acted) {
    const { tiles } = moveRange(u);
    if (tiles.has(key(x, y)) && !(x === u.x && y === u.y)) {
      S.undo = { x: u.x, y: u.y };
      u.face = x >= u.x ? 1 : -1; u.x = x; u.y = y; u.moved = true; S.mode = 'attack';
      log(u.name + ' moves to ' + terr(x, y).name.toLowerCase() + '.');
      sfx('step');
      return;
    }
  }
  if (t === u && !u.moved) S.mode = 'move';
}
function toLocal(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousemove', e => {
  const p = toLocal(e);
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  S.hover = (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
  if (S.hover) S.cursor = S.hover;
});
cv.addEventListener('click', e => {
  const p = toLocal(e);
  for (const b of buttons)
    if (b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  if (x >= 0 && y >= 0 && x < COLS && y < ROWS) clickTile(x, y);
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (S.screen === 'title') { if (k === 'enter' || k === ' ') newGame(0); return; }
  if (k === 'h') { S.help = !S.help; return; }
  if (k === 'r') { newGame(S.mission); return; }
  if (S.screen !== 'play') { if (k === 'enter') { const b = buttons.find(b => b.enabled); if (b) b.action(); } return; }
  const u = active();
  if (k === 'arrowleft' || k === 'a' && e.shiftKey) S.cursor.x = clamp(S.cursor.x - 1, 0, COLS - 1);
  else if (k === 'arrowright' || k === 'd') S.cursor.x = clamp(S.cursor.x + 1, 0, COLS - 1);
  else if (k === 'arrowup' || k === 'w') S.cursor.y = clamp(S.cursor.y - 1, 0, ROWS - 1);
  else if (k === 'arrowdown' || k === 's') S.cursor.y = clamp(S.cursor.y + 1, 0, ROWS - 1);
  else if (k === 'a') { if (u && u.side === 'hero') S.mode = 'attack'; }
  else if (k === 'q') {
    if (u && u.side === 'hero' && !u.acted && u.cd === 0) {
      if (u.ability.kind === 'self') { if (useAbility(u, u.x, u.y)) endActivation(); }
      else S.mode = 'ability';
    }
  }
  else if (k === 'u') undoMove();
  else if (k === ' ' || k === 'e') { e.preventDefault(); endActivation(); }
  else if (k === 'enter') clickTile(S.cursor.x, S.cursor.y);
  else if (k === 'escape') S.mode = u && !u.moved ? 'move' : 'attack';
  S.hover = S.cursor;
});

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.time += dt;
  if (S.bannerT > 0) S.bannerT -= dt;
  if (S.shake > 0) S.shake -= dt;
  for (const f of S.floaters) f.t += dt;
  S.floaters = S.floaters.filter(f => f.t < 1.15);
  for (const p of S.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; }
  S.particles = S.particles.filter(p => p.t < p.life);
  draw(S.time);
  requestAnimationFrame(frame);
}

// ---------- boot + screenshot staging (?shot=1..4, real game states) ----------
newGame(0);
S.screen = 'title';
const shot = qs.get('shot');
if (shot === '2') {           // mid-battle: archer selected, move range shown
  newGame(0); S.bannerT = 0;
  const ivo = S.units[1]; ivo.x = 5; ivo.y = 4;
  S.units[0].x = 6; S.units[0].y = 5; S.units[4].x = 6; S.units[4].y = 3;
  S.units[5].hp = 13; S.units[7].hp = 9; S.units[6].hp = 18;
  S.round = 3; S.kills = 1; S.score = 100;
  S.order = [ivo.id, ...S.order.filter(id => id !== ivo.id)]; S.turn = 0;
  S.mode = 'move'; S.cursor = { x: 7, y: 4 }; S.hover = S.cursor;
  log('Ivo lines up a shot from the causeway.');
} else if (shot === '3') {    // ability targeting on the shrine mission
  newGame(1); S.bannerT = 0;
  const pell = S.units[3]; pell.x = 6; pell.y = 4;
  S.units[0].x = 5; S.units[0].y = 4; S.units[1].x = 4; S.units[1].y = 3;
  const brute = S.units.find(u => u.kind === 'brute'); brute.x = 8; brute.y = 4; brute.hp = 31;
  S.units[5].x = 8; S.units[5].y = 3; S.units[5].hp = 12;
  S.units[6].x = 9; S.units[6].y = 5;
  S.round = 5; S.kills = 3; S.score = 350;
  S.order = [pell.id, ...S.order.filter(id => id !== pell.id)]; S.turn = 0;
  S.mode = 'ability'; S.cursor = { x: 8, y: 4 }; S.hover = S.cursor;
  log('Pell uncorks a cinder flask over the brute.');
} else if (shot === '4') {    // victory over the boss map
  newGame(2); S.bannerT = 0;
  for (const u of S.units) if (u.side === 'foe') { u.alive = false; u.hp = 0; }
  S.units[0].hp = 21; S.units[1].hp = 14; S.units[2].hp = 19; S.units[3].hp = 9; S.units[4].hp = 24;
  S.round = 9; S.kills = 8; S.score = 1240;
  winMap('The Drowned King sinks. The road stays lit.');
}
requestAnimationFrame(frame);
