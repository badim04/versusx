// Block Duel: the board logic, shared by the server and the browser (so a block you drop lands at once).
// No secrets in here: which pieces come next is decided on the server.
export const N = 8;
const S = (rows) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[r, c]] : [])));
// every shape: its cells, a colour (1..7) and how often it comes up
const RAW = [
  [['#'], 7, 2], [['##'], 6, 3], [['#', '#'], 6, 3], [['###'], 5, 5], [['#', '#', '#'], 5, 5], [['####'], 4, 5], [['#', '#', '#', '#'], 4, 5],
  [['#####'], 1, 3], [['#', '#', '#', '#', '#'], 1, 3], [['##', '##'], 3, 8], [['###', '###', '###'], 1, 4], [['###', '###'], 2, 4], [['##', '##', '##'], 2, 4],
  [['##', '#.'], 7, 3], [['##', '.#'], 7, 3], [['#.', '##'], 7, 3], [['.#', '##'], 7, 3],
  [['#.', '#.', '##'], 4, 2], [['.#', '.#', '##'], 4, 2], [['##', '#.', '#.'], 4, 2], [['##', '.#', '.#'], 4, 2],
  [['###', '#..'], 2, 2], [['###', '..#'], 2, 2], [['#..', '###'], 2, 2], [['..#', '###'], 2, 2],
  [['###', '.#.'], 6, 2], [['.#.', '###'], 6, 2], [['#.', '##', '#.'], 6, 2], [['.#', '##', '.#'], 6, 2],
  [['##.', '.##'], 3, 2], [['.##', '##.'], 3, 2], [['#.', '##', '.#'], 3, 2], [['.#', '##', '#.'], 3, 2],
  [['###', '#..', '#..'], 5, 2], [['###', '..#', '..#'], 5, 2], [['#..', '#..', '###'], 5, 2], [['..#', '..#', '###'], 5, 2],
];
export const SHAPES = RAW.map(([rows, color, weight]) => ({ cells: S(rows), color, weight, h: rows.length, w: rows[0].length }));
export const JAM_COST = 50;

export const emptyBoard = () => new Array(N * N).fill(0);
export function canPlace(board, shape, r, c) {
  const p = SHAPES[shape];
  if (!p || !Number.isInteger(r) || !Number.isInteger(c)) return false;
  return p.cells.every(([y, x]) => r + y >= 0 && r + y < N && c + x >= 0 && c + x < N && !board[(r + y) * N + c + x]);
}
export function fitsAnywhere(board, shape) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (canPlace(board, shape, r, c)) return true;
  return false;
}
// the full rows and columns once this piece is down (the browser lights them up while you drag)
export function linesAfter(board, shape, r, c) {
  const b = [...board], p = SHAPES[shape];
  for (const [y, x] of p.cells) b[(r + y) * N + c + x] = p.color;
  const rows = [], cols = [];
  for (let i = 0; i < N; i++) {
    let row = true, col = true;
    for (let j = 0; j < N; j++) { row &&= !!b[i * N + j]; col &&= !!b[j * N + i]; }
    if (row) rows.push(i);
    if (col) cols.push(i);
  }
  return { board: b, rows, cols };
}
export const newPlayer = (tray) => ({ board: emptyBoard(), tray, score: 0, combo: 0, dry: 0, n: 0, lines: 0, jams: 0 });

// Put tray piece `slot` at (r, c). refill(): the next three pieces, or null if we don't know them yet (the browser).
// Returns { p: the player after the move, ev: what happened, for the animation }.
export function place(p0, slot, r, c, refill = () => null) {
  const shape = p0.tray?.[slot];
  if (shape == null || !canPlace(p0.board, shape, r, c)) throw new Error("It doesn't fit there");
  const p = { ...p0, tray: [...p0.tray], n: p0.n + 1 };
  const { board, rows, cols } = linesAfter(p.board, shape, r, c);
  const lines = rows.length + cols.length;
  let pts = SHAPES[shape].cells.length;
  const before = [...board];
  for (const i of rows) for (let j = 0; j < N; j++) board[i * N + j] = 0;
  for (const i of cols) for (let j = 0; j < N; j++) board[j * N + i] = 0;
  let perfect = false;
  if (lines) {
    p.combo++; p.dry = 0; p.lines += lines;
    pts += Math.round(5 * lines * (lines + 1) * (1 + 0.5 * (Math.min(p.combo, 7) - 1))); // 10, 30, 60, 100… times the streak
    perfect = board.every((v) => !v);
    if (perfect) pts += 150;
  } else if (++p.dry >= 3) { p.combo = 0; p.dry = 0; } // three drops without a line: the streak is over
  p.board = board; p.score += pts;
  p.tray[slot] = null;
  if (p.tray.every((x) => x == null)) p.tray = refill() || p.tray;
  const left = p.tray.filter((x) => x != null);
  const jam = left.length > 0 && !left.some((x) => fitsAnywhere(p.board, x));
  const ev = { n: p.n, slot, shape, r, c, rows, cols, pts, combo: p.combo, perfect, jam, before };
  if (jam) { ev.stuck = p.board; p.board = emptyBoard(); p.score = Math.max(0, p.score - JAM_COST); p.combo = 0; p.dry = 0; p.jams++; }
  return { p, ev };
}
