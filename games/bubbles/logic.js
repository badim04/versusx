// Bubble Shooter: the board logic, shared by the server and the browser (the shot you see is the shot that
// counts). Only + - * / and sqrt, which give the same answer on every device.
// One bubble is 1 unit wide. Rows hold 9 bubbles, or 8 when they are shifted half a bubble to the right.
export const COLS = 9, W = 9, ROW_H = 0.8660254037844386, MAX_ROWS = 12;
export const SHOOTER = { x: W / 2, y: 0.5 + ROW_H * 13.1 };
export const COLORS = 5, ROW_PER_ATTACK = 11, MISSES = 5;
const HIT = 0.86 * 0.86, STEP = 0.06;

// grid: { rows: [[colour 0..5, 0 = empty]], odd: is row 0 a shifted one (0/1) }
export const shifted = (g, r) => (r + g.odd) % 2 === 1;
export const rowLen = (g, r) => (shifted(g, r) ? COLS - 1 : COLS);
export const cellX = (g, r, c) => c + (shifted(g, r) ? 1 : 0.5);
export const cellY = (r) => 0.5 + r * ROW_H;
const at = (g, r, c) => g.rows[r]?.[c] || 0;
export function neighbours(g, r, c) {
  const k = shifted(g, r) ? 0 : -1;
  return [[r, c - 1], [r, c + 1], [r - 1, c + k], [r - 1, c + k + 1], [r + 1, c + k], [r + 1, c + k + 1]]
    .filter(([y, x]) => y >= 0 && x >= 0 && x < rowLen(g, y));
}
// the straightest you may shoot sideways, and a direction of length 1; null if it makes no sense
export function aimDir(dx, dy) {
  dx = Number(dx); dy = Number(dy);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return null;
  dx /= d; dy /= d;
  if (dy > -0.16) { dy = -0.16; dx = (dx < 0 ? -1 : 1) * Math.sqrt(1 - dy * dy); }
  return { dx, dy };
}
// Fly a bubble from the shooter. Returns { path: [[x, y]] (corners), r, c (where it sticks) }.
export function fly(g, dx, dy) {
  let { x, y } = SHOOTER;
  const path = [[x, y]];
  for (let i = 0; i < 1200; i++) {
    x += dx * STEP; y += dy * STEP;
    if (x < 0.5) { x = 1 - x; dx = -dx; path.push([0.5, y]); } else if (x > W - 0.5) { x = 2 * W - 1 - x; dx = -dx; path.push([W - 0.5, y]); }
    let hit = y <= 0.5;
    for (let r = 0; r < g.rows.length && !hit; r++) {
      const ey = cellY(r) - y;
      if (ey * ey > 1) continue;
      for (let c = 0; c < rowLen(g, r); c++) {
        if (!at(g, r, c)) continue;
        const ex = cellX(g, r, c) - x;
        if (ex * ex + ey * ey < HIT) { hit = true; break; }
      }
    }
    if (!hit) continue;
    // the nearest free place that touches something (or the ceiling)
    let best = null, bd = 9e9;
    for (let r = 0; r <= g.rows.length; r++) for (let c = 0; c < rowLen(g, r); c++) {
      if (at(g, r, c) || (r > 0 && !neighbours(g, r, c).some(([a, b]) => at(g, a, b)))) continue;
      const ex = cellX(g, r, c) - x, ey = cellY(r) - y, d = ex * ex + ey * ey;
      if (d < bd) { bd = d; best = [r, c]; }
    }
    path.push([x, y]);
    return { path, r: best[0], c: best[1] };
  }
  return null;
}
function flood(g, start, ok) {
  const seen = new Set(start.map(([r, c]) => r * COLS + c)), out = [...start];
  for (let i = 0; i < out.length; i++) for (const [r, c] of neighbours(g, out[i][0], out[i][1])) {
    const k = r * COLS + c;
    if (!seen.has(k) && at(g, r, c) && ok(at(g, r, c))) { seen.add(k); out.push([r, c]); }
  }
  return out;
}
const tidy = (rows) => { while (rows.length && rows[rows.length - 1].every((v) => !v)) rows.pop(); };
// Stick a bubble at (r, c): three or more of a colour pop, and whatever they held up falls.
export function stick(g0, r, c, color) {
  const g = { odd: g0.odd, rows: g0.rows.map((x) => [...x]) };
  while (g.rows.length <= r) g.rows.push(new Array(COLS).fill(0));
  g.rows[r][c] = color;
  const same = flood(g, [[r, c]], (v) => v === color);
  const popped = same.length >= 3 ? same : [], dropped = [];
  if (popped.length) {
    for (const [a, b] of popped) g.rows[a][b] = 0;
    const held = new Set(flood(g, g.rows[0].flatMap((v, x) => (v ? [[0, x]] : [])), () => true).map(([a, b]) => a * COLS + b));
    g.rows.forEach((row, a) => row.forEach((v, b) => { if (v && !held.has(a * COLS + b)) { dropped.push([a, b, v]); row[b] = 0; } }));
  }
  tidy(g.rows);
  return { g, popped, dropped };
}
export function addRow(g, row) {
  const odd = g.odd ? 0 : 1;
  return { odd, rows: [odd ? [...row.slice(0, COLS - 1), 0] : [...row], ...g.rows] };
}
