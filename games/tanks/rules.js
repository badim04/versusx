// Tanks: turn-based artillery, 1v1. Set your angle and power, pick a weapon, fire.
// The wind changes every turn. Shells carve the ground; the closer the blast, the more damage.
// Each player has 100 health and a set number of shots. Knock the other tank out, or have
// more health when the shots run out. Before firing you can drive left or right (4 moves a game).
// Out of time: the shot is lost.
import { fly, blast, makeTerrain, groundAt, WEAPONS, W, H, VMAX } from './physics.js';

export function newGame({ sides = ['w', 'b'], shots = 8, rnd = Math.random } = {}) {
  const bumps = Array.from({ length: 5 }, () => ({ at: rnd(), width: 0.08 + rnd() * 0.15, height: (rnd() - 0.35) * H * 0.35 }));
  const terrain = makeTerrain(bumps);
  const xs = [W * (0.1 + rnd() * 0.08), W * (0.82 + rnd() * 0.08)];
  const tanks = sides.map((side, i) => ({ side, x: Math.round(xs[i]), y: groundAt(terrain, xs[i]) }));
  return {
    sides, terrain, tanks, turn: sides[0], wind: newWind(rnd), ply: 0, round: 1, result: null,
    hp: Object.fromEntries(sides.map((s) => [s, 100])), shotsLeft: Object.fromEntries(sides.map((s) => [s, shots])), shots,
    ammo: Object.fromEntries(sides.map((s) => [s, Object.fromEntries(Object.entries(WEAPONS).filter(([, w]) => w.uses !== Infinity).map(([k, w]) => [k, w.uses]))])),
    lastShot: null, log: [], moves: Object.fromEntries(sides.map((s) => [s, MOVES])),
  };
}
export const MOVES = 4, MOVE_PX = 36;
const newWind = (rnd) => Math.round((rnd() - 0.5) * 2 * 60); // px/s², sideways

export const canMove = (s, side) => !s.result && s.turn === side;
export const pending = canMove;

// move: { action: 'fire', angle (degrees, 0 = right, 90 = up), power (0..100), weapon }
//    or { action: 'drive', dir: -1 | 1 } (keeps your turn) or { action: 'skip' } (out of time: the shot is lost)
export function applyMove(state, move, side, rnd = Math.random) {
  if (!canMove(state, side)) throw new Error('not your turn');
  if (move?.action === 'drive') {
    const dir = Math.sign(Number(move.dir));
    if (!dir) throw new Error('illegal move');
    if (!((state.moves?.[side] ?? MOVES) > 0)) throw new Error('No moves left');
    const s = structuredClone(state);
    s.ply++;
    s.moves ||= Object.fromEntries(s.sides.map((x) => [x, MOVES]));
    const me = s.tanks.find((t) => t.side === side), other = s.tanks.find((t) => t.side !== side);
    let nx = Math.max(20, Math.min(W - 20, me.x + dir * MOVE_PX));
    if (Math.abs(nx - other.x) < 40) nx = other.x - Math.sign(other.x - me.x) * 40; // can't drive through them
    if (nx === me.x) throw new Error("Can't drive that way");
    s.lastShot = null;
    s.lastDrive = { side, from: me.x, to: nx };
    me.x = nx; me.y = groundAt(s.terrain, nx);
    s.moves[side]--;
    return s;
  }
  if (move?.action === 'skip') {
    const s = structuredClone(state);
    s.ply++;
    s.shotsLeft[side]--;
    s.lastShot = null;
    s.log.push({ side, weapon: 'timeout', damage: {} });
    if (s.log.length > 8) s.log.shift();
    if (s.sides.every((x) => s.shotsLeft[x] <= 0)) {
      const [a1, b1] = s.sides;
      s.result = { winner: s.hp[a1] === s.hp[b1] ? null : s.hp[a1] > s.hp[b1] ? a1 : b1, reason: 'health' };
      return s;
    }
    s.turn = s.sides.find((x) => x !== side);
    s.wind = newWind(rnd);
    s.round++;
    return s;
  }
  const angle = Number(move?.angle), power = Number(move?.power), weapon = move?.weapon || 'shell';
  if (move?.action !== 'fire' || !Number.isFinite(angle) || !Number.isFinite(power) || !WEAPONS[weapon]) throw new Error('illegal move');
  if (weapon !== 'shell' && !(state.ammo[side][weapon] > 0)) throw new Error('out of that weapon');
  const s = structuredClone(state);
  s.ply++;
  if (weapon !== 'shell') s.ammo[side][weapon]--;
  const me = s.tanks.find((t) => t.side === side);
  const a = (Math.max(0, Math.min(180, angle)) * Math.PI) / 180, p = Math.max(5, Math.min(100, power)) / 100;
  const w = WEAPONS[weapon];
  const angles = weapon === 'triple' ? [a - w.spread, a, a + w.spread] : [a];
  const x0 = me.x, y0 = me.y + 14;
  const shells = angles.map((ang) => ({ vx: Math.round(Math.cos(ang) * VMAX * p * 4096) / 4096, vy: Math.round(Math.sin(ang) * VMAX * p * 4096) / 4096 }));
  const before = { terrain: s.terrain, tanks: s.tanks.map((t) => ({ ...t })) };
  const hits = [];
  const damage = Object.fromEntries(s.sides.map((x) => [x, 0]));
  for (const sh of shells) {
    const r = fly(s.terrain, s.tanks, x0, y0, sh.vx, sh.vy, s.wind, { from: side });
    hits.push({ x: r.x, y: r.y, hit: r.hit });
    if (r.hit === 'off') continue;
    s.terrain = blast(s.terrain, r.x, r.y, w.radius);
    for (const t of s.tanks) {
      const dx = t.x - r.x, dy = t.y + 7 - r.y, d = Math.sqrt(dx * dx + dy * dy);
      const reach = w.radius + 10;
      if (d < reach) damage[t.side] += Math.round(w.damage * (1 - d / reach) + (r.hit === 'tank' && d < 16 ? 8 : 0));
    }
  }
  for (const t of s.tanks) {
    s.hp[t.side] = Math.max(0, s.hp[t.side] - damage[t.side]);
    t.y = groundAt(s.terrain, t.x); // tanks settle onto what's left of the ground
  }
  s.shotsLeft[side]--;
  s.lastShot = { side, weapon, x0, y0, shells, wind: s.wind, before, hits, damage };
  s.lastDrive = null;
  s.log.push({ side, weapon, damage });
  if (s.log.length > 8) s.log.shift();
  const out = s.sides.filter((x) => s.hp[x] <= 0);
  if (out.length) {
    const alive = s.sides.filter((x) => s.hp[x] > 0);
    s.result = { winner: alive.length === 1 ? alive[0] : null, reason: 'knockout' };
    return s;
  }
  if (s.sides.every((x) => s.shotsLeft[x] <= 0)) {
    const [a1, b1] = s.sides;
    s.result = { winner: s.hp[a1] === s.hp[b1] ? null : s.hp[a1] > s.hp[b1] ? a1 : b1, reason: 'health' };
    return s;
  }
  s.turn = s.sides.find((x) => x !== side);
  s.wind = newWind(rnd);
  s.round++;
  return s;
}

export function view(s) {
  return {
    sides: s.sides, terrain: s.terrain, tanks: s.tanks, turn: s.turn, wind: s.wind, hp: s.hp, shotsLeft: s.shotsLeft,
    shots: s.shots, ammo: s.ammo, lastShot: s.lastShot, lastDrive: s.lastDrive || null, log: s.log, ply: s.ply, result: s.result,
    moves: s.moves || Object.fromEntries(s.sides.map((x) => [x, MOVES])),
  };
}

// computer player: search angles and powers with the real physics, aim at the other tank
export function chooseMove(s, side, level = 'medium') {
  if (!canMove(s, side)) return null;
  const me = s.tanks.find((t) => t.side === side), foe = s.tanks.find((t) => t.side !== side);
  const left = foe.x < me.x;
  let best = { d: Infinity, angle: left ? 135 : 45, power: 60 };
  for (let angle = 20; angle <= 80; angle += 4) {
    for (let power = 30; power <= 100; power += 3) {
      const ang = ((left ? 180 - angle : angle) * Math.PI) / 180;
      const r = fly(s.terrain, s.tanks, me.x, me.y + 14, Math.cos(ang) * VMAX * power / 100, Math.sin(ang) * VMAX * power / 100, s.wind, { from: side });
      if (r.hit === 'off') continue;
      const d = Math.abs(r.x - foe.x) + Math.abs(r.y - foe.y) * 0.5;
      if (d < best.d) best = { d, angle: left ? 180 - angle : angle, power };
    }
  }
  const err = { easy: 16, medium: 8, hard: 3 }[level] ?? 8;
  const ammo = s.ammo[side];
  const weapon = level !== 'easy' && best.d < 30 && ammo.big > 0 ? 'big' : ammo.triple > 0 && Math.random() < 0.25 ? 'triple' : 'shell';
  return { action: 'fire', angle: best.angle + (Math.random() - 0.5) * err, power: Math.min(100, best.power + (Math.random() - 0.5) * err), weapon };
}
