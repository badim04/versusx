// Tanks physics, deterministic (only + - * / and sqrt): the server and the browser fly the same shell.
export const W = 960, H = 540, COLS = 240, COL_W = W / COLS;
export const G = 260; // gravity, px/s²
export const VMAX = 620; // shell speed at 100% power
export const DT = 1 / 120;
export const TANK_W = 26, TANK_H = 14;

export const WEAPONS = {
  shell: { name: 'Shell', radius: 30, damage: 32, uses: Infinity },
  big: { name: 'Big Bertha', radius: 52, damage: 46, uses: 2 },
  triple: { name: 'Triple', radius: 24, damage: 22, uses: 2, spread: 0.07 },
  digger: { name: 'Digger', radius: 64, damage: 12, uses: 1 },
};

export const groundAt = (terrain, x) => {
  const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / COL_W)));
  return terrain[c]; // height of the ground (from the bottom)
};

// Fly one shell from (x, y) with velocity (vx, vy) and wind (px/s²).
// tanks: [{ side, x, y }]. Returns { x, y, hit: 'ground'|'tank'|'off', path: [[x, y], …] }.
export function fly(terrain, tanks, x, y, vx, vy, wind, { from } = {}) {
  const path = [[x, y]];
  for (let i = 0; i < 20 * 120; i++) {
    vx += wind * DT;
    vy -= G * DT;
    x += vx * DT;
    y += vy * DT;
    if (i % 2 === 0) path.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    if (x < -50 || x > W + 50 || y < -50) return { x, y, hit: 'off', path };
    if (x >= 0 && x <= W && y <= groundAt(terrain, x)) return { x, y: groundAt(terrain, x), hit: 'ground', path };
    for (const t of tanks) {
      // can't hit yourself in the first moments after firing
      if (t.side === from && i < 30) continue;
      if (Math.abs(x - t.x) < TANK_W / 2 && y >= t.y && y <= t.y + TANK_H) return { x, y, hit: 'tank', path };
    }
  }
  return { x, y, hit: 'off', path };
}

// carve a round hole in the ground
export function blast(terrain, x, y, r) {
  const out = terrain.slice();
  for (let c = 0; c < COLS; c++) {
    const cx = c * COL_W + COL_W / 2, dx = cx - x;
    if (dx * dx >= r * r) continue;
    const half = Math.sqrt(r * r - dx * dx), bottom = y - half, top = y + half;
    if (out[c] > bottom) out[c] = Math.max(0, bottom + Math.max(0, out[c] - top));
  }
  return out;
}

// rolling hills from a few smooth bumps (the server picks the bumps)
export function makeTerrain(bumps) {
  const t = [];
  for (let c = 0; c < COLS; c++) {
    const x = c / COLS;
    let h = H * 0.32;
    for (const b of bumps) {
      const d = (x - b.at) / b.width;
      h += b.height / (1 + d * d * 4);
    }
    t.push(Math.max(40, Math.min(H * 0.7, Math.round(h))));
  }
  return t;
}
