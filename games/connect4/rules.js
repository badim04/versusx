// 4 in a Row: drop discs into the grid; first to line up four (across, down or diagonal) wins.
// 2 players on the classic 7×6 grid; 3 players on 9×7 and 4 players on 10×8, everyone for themselves,
// turns going round the table. Pure JS (no Node imports) so the browser can use it too.
export const COLS = 7, ROWS = 6;
export const SIZES = { 2: [7, 6], 3: [9, 7], 4: [10, 8] };
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
// older saved games have no size or seat list: they are the classic 1v1
const dims = (s) => [s.cols ?? COLS, s.rows ?? ROWS];
const seatsOf = (s) => s.sides ?? ['w', 'b'];

export function newGame({ sides = ['w', 'b'] } = {}) {
  const [cols, rows] = SIZES[sides.length] || SIZES[2];
  return { sides, cols, rows, board: Array(cols * rows).fill(null), turn: sides[0], ply: 0, result: null, lastMove: null };
}

export const legalCols = (s) => {
  const [cols] = dims(s);
  return s.result ? [] : [...Array(cols).keys()].filter((c) => s.board[c] == null);
};
export const canMove = (s, side) => !s.result && s.turn === side;

// The four (or more) cells that won, if (r, c) completes a line.
function winningLine(board, cols, rows, r, c) {
  const at = (a, b) => a * cols + b;
  const who = board[at(r, c)];
  for (const [dr, dc] of DIRS) {
    const line = [[r, c]];
    for (const sgn of [1, -1]) {
      let rr = r + dr * sgn, cc = c + dc * sgn;
      while (rr >= 0 && rr < rows && cc >= 0 && cc < cols && board[at(rr, cc)] === who) {
        line.push([rr, cc]);
        rr += dr * sgn; cc += dc * sgn;
      }
    }
    if (line.length >= 4) return line.map(([a, b]) => at(a, b));
  }
  return null;
}

// move: { col }. Returns a new state; throws on an illegal move.
export function applyMove(s, move) {
  const [cols, rows] = dims(s), sides = seatsOf(s);
  const c = move?.col;
  if (s.result || !Number.isInteger(c) || c < 0 || c >= cols || s.board[c] != null) throw new Error('illegal move');
  let r = rows - 1;
  while (s.board[r * cols + c] != null) r--;
  const board = s.board.slice();
  board[r * cols + c] = s.turn;
  const line = winningLine(board, cols, rows, r, c);
  const full = board.every((x) => x != null);
  return {
    sides, cols, rows, board, turn: sides[(sides.indexOf(s.turn) + 1) % sides.length], ply: s.ply + 1, lastMove: { col: c, row: r },
    result: line ? { winner: s.turn, reason: 'four', line } : full ? { winner: null, reason: 'full' } : null,
  };
}

export const view = (s) => {
  const [cols, rows] = dims(s);
  return { sides: seatsOf(s), cols, rows, board: s.board, turn: s.turn, ply: s.ply, result: s.result, lastMove: s.lastMove };
};

// ---------- computer opponent ----------
// Score the board for `me`: windows of four that only I (or only one other player) can still fill.
function scoreBoard(s, me) {
  const [cols, rows] = dims(s), board = s.board;
  let score = 0;
  const mid = Math.floor(cols / 2);
  for (let r = 0; r < rows; r++) if (board[r * cols + mid] === me) score += 3; // the centre column is worth most
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dr, dc] of DIRS) {
        const er = r + dr * 3, ec = c + dc * 3;
        if (er < 0 || er >= rows || ec < 0 || ec >= cols) continue;
        let mine = 0, theirs = 0;
        const others = new Set();
        for (let k = 0; k < 4; k++) {
          const v = board[(r + dr * k) * cols + c + dc * k];
          if (v === me) mine++;
          else if (v) { theirs++; others.add(v); }
        }
        if (mine && theirs) continue;
        if (others.size > 1) continue; // two different opponents block each other
        score += [0, 1, 5, 50, 0][mine] - [0, 1, 6, 60, 0][theirs];
      }
    }
  }
  return score;
}

function search(s, depth, alpha, beta, me) {
  if (s.result) return s.result.winner == null ? 0 : s.result.winner === me ? 100000 + depth : -100000 - depth;
  if (depth === 0) return scoreBoard(s, me);
  const [cols] = dims(s), mid = (cols - 1) / 2;
  const order = legalCols(s).sort((a, b) => Math.abs(mid - a) - Math.abs(mid - b));
  const maximise = s.turn === me;
  let best = maximise ? -Infinity : Infinity;
  for (const c of order) {
    const v = search(applyMove(s, { col: c }), depth - 1, alpha, beta, me);
    if (maximise) { best = Math.max(best, v); alpha = Math.max(alpha, v); }
    else { best = Math.min(best, v); beta = Math.min(beta, v); }
    if (alpha >= beta) break;
  }
  return best;
}

const LEVELS = { easy: { depth: 2, noise: 40 }, medium: { depth: 4, noise: 8 }, hard: { depth: 7, noise: 0 } };

export function chooseMove(s, level = 'medium', random = Math.random) {
  const { depth, noise } = LEVELS[level] || LEVELS.medium;
  const me = s.turn, sides = seatsOf(s);
  // more than two players: everyone else is treated as one opponent ("paranoid" search), a little shallower
  const d = sides.length > 2 ? Math.min(depth, level === 'hard' ? 4 : 3) : depth;
  const scored = legalCols(s).map((c) => ({ c, v: search(applyMove(s, { col: c }), d - 1, -Infinity, Infinity, me) }));
  if (sides.length > 2) {
    // always take a win; otherwise never leave a one-move win for the next player
    const win = scored.find((x) => applyMove(s, { col: x.c }).result?.winner === me);
    if (win) return { col: win.c };
    const next = sides[(sides.indexOf(me) + 1) % sides.length];
    const threat = legalCols({ ...s, turn: next }).find((c) => applyMove({ ...s, turn: next }, { col: c }).result?.winner === next);
    if (threat != null && level !== 'easy') return { col: threat };
  }
  const top = Math.max(...scored.map((x) => x.v));
  const ok = scored.filter((x) => x.v >= top - noise);
  return { col: ok[Math.floor(random() * ok.length)].c };
}
