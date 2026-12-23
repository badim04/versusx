// Sea Battle: the fleet rules, shared by the server and the browser (placing ships). No secrets in here.
export const FLEETS = { 8: [4, 3, 2, 2], 10: [5, 4, 3, 3, 2] };
// a ship: { r, c, len, v } from its top-left cell, v = standing up (down the rows)
export const cellsOf = (s) => Array.from({ length: s.len }, (_, i) => [s.r + (s.v ? i : 0), s.c + (s.v ? 0 : i)]);
const key = (r, c) => r * 100 + c;
// can this ship sit here? ships never touch each other, not even at the corners
export function fits(n, ships, ship) {
  const cells = cellsOf(ship);
  if (!cells.every(([r, c]) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < n && c < n)) return false;
  const near = new Set(ships.flatMap(cellsOf).flatMap(([r, c]) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => key(r + a, c + b)))));
  return cells.every(([r, c]) => !near.has(key(r, c)));
}
export function validFleet(n, ships) {
  if (!Array.isArray(ships) || ships.length !== FLEETS[n].length) return false;
  if (ships.map((s) => s?.len).sort().join() !== [...FLEETS[n]].sort().join()) return false;
  return ships.every((s, i) => fits(n, ships.slice(0, i), s));
}
export function randomFleet(n, rnd = Math.random) {
  for (;;) {
    const ships = [];
    for (const len of FLEETS[n]) {
      for (let k = 0; k < 200; k++) {
        const v = rnd() < 0.5, ship = { len, v, r: Math.floor(rnd() * (v ? n - len + 1 : n)), c: Math.floor(rnd() * (v ? n : n - len + 1)) };
        if (fits(n, ships, ship)) { ships.push(ship); break; }
      }
    }
    if (ships.length === FLEETS[n].length) return ships;
  }
}
// the water around a sunk ship (always empty, since ships never touch)
export const around = (n, ship) => {
  const own = new Set(cellsOf(ship).map(([r, c]) => key(r, c))), out = new Map();
  for (const [r, c] of cellsOf(ship)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const y = r + a, x = c + b;
    if (y >= 0 && x >= 0 && y < n && x < n && !own.has(key(y, x))) out.set(key(y, x), [y, x]);
  }
  return [...out.values()];
};
