// Draughts, international rules:
// 10x10 board, 20 men each, white moves first, men move forward but capture
// both ways, kings fly, captures are mandatory and you must take the most pieces.
// Squares use standard notation 1..50 (1 = top-left dark square, black starts on 1-20).

export const WHITE = 'w';
export const BLACK = 'b';
const SIZE = 10;
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

const onBoard = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const colorOf = (p) => p && p.toLowerCase();
const isKing = (p) => p === 'W' || p === 'B';
export const opponent = (side) => (side === WHITE ? BLACK : WHITE);

export function squareToIndex(n) {
  const i = n - 1, r = Math.floor(i / 5), k = i % 5;
  return r * SIZE + (r % 2 === 0 ? 2 * k + 1 : 2 * k);
}
export function indexToSquare(idx) {
  const r = Math.floor(idx / SIZE), c = idx % SIZE;
  return r * 5 + Math.floor(c / 2) + 1;
}

export function newGame({ maxCapture = true } = {}) {
  const board = new Array(SIZE * SIZE).fill(null);
  for (let n = 1; n <= 20; n++) board[squareToIndex(n)] = 'b';
  for (let n = 31; n <= 50; n++) board[squareToIndex(n)] = 'w';
  return fromBoard(board, WHITE, { maxCapture });
}

// Build a game from any position, e.g. { w: [31, 32], W: [5], b: [18], B: [] }.
export function fromPosition(pieces, turn = WHITE, rules = {}) {
  const board = new Array(SIZE * SIZE).fill(null);
  for (const [p, squares] of Object.entries(pieces)) for (const n of squares) board[squareToIndex(n)] = p;
  return fromBoard(board, turn, rules);
}

function fromBoard(board, turn, { maxCapture = true } = {}) {
  const state = {
    board, turn, ply: 0,
    rules: { maxCapture },
    kingOnlyPlies: 0,           // 25 king-only moves each without capture = draw
    endgame: { kind: null, plies: 0 },
    seen: [positionKey(board, turn)], // positions since the last irreversible move
    result: null,
  };
  if (legalMoves(state).length === 0) state.result = { winner: opponent(turn), reason: 'no-moves' };
  return state;
}

const positionKey = (board, turn) => turn + board.map((p) => p || '.').join('');

function captureSequences(board, from) {
  const piece = board[from], side = colorOf(piece), king = isKing(piece);
  const b = board.slice();
  b[from] = null; // the moving piece may pass back over its starting square
  const caps = [], out = [];

  (function search(pos, path) {
    let extended = false;
    const r0 = Math.floor(pos / SIZE), c0 = pos % SIZE;
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc;
      if (king) while (onBoard(r, c) && b[r * SIZE + c] === null) { r += dr; c += dc; }
      if (!onBoard(r, c)) continue;
      const mid = r * SIZE + c, p = b[mid];
      // captured pieces stay on the board until the move ends: they block and can't be jumped twice
      if (!p || colorOf(p) === side || caps.includes(mid)) continue;
      let lr = r + dr, lc = c + dc;
      while (onBoard(lr, lc) && b[lr * SIZE + lc] === null) {
        const land = lr * SIZE + lc;
        extended = true;
        caps.push(mid);
        search(land, [...path, land]);
        caps.pop();
        if (!king) break;
        lr += dr; lc += dc;
      }
    }
    if (!extended && caps.length) out.push({ path, captures: caps.slice() });
  })(from, [from]);

  return out;
}

function simpleMoves(board, from) {
  const piece = board[from], king = isKing(piece), out = [];
  const r0 = Math.floor(from / SIZE), c0 = from % SIZE;
  const forward = colorOf(piece) === WHITE ? -1 : 1;
  for (const [dr, dc] of DIRS) {
    if (!king && dr !== forward) continue;
    let r = r0 + dr, c = c0 + dc;
    while (onBoard(r, c) && board[r * SIZE + c] === null) {
      out.push({ path: [from, r * SIZE + c], captures: [] });
      if (!king) break;
      r += dr; c += dc;
    }
  }
  return out;
}

export const toPublicMove = ({ path, captures }) => ({
  from: indexToSquare(path[0]),
  to: indexToSquare(path[path.length - 1]),
  path: path.map(indexToSquare),
  captures: captures.map(indexToSquare),
});

// Raw legal moves ({ path, captures } as board indexes) for any board. Used by the engine.
export function generateMoves(board, turn, maxCapture = true) {
  const own = [];
  for (let i = 0; i < board.length; i++) if (colorOf(board[i]) === turn) own.push(i);
  let caps = [];
  for (const i of own) caps.push(...captureSequences(board, i));
  if (!caps.length) return own.flatMap((i) => simpleMoves(board, i));

  if (maxCapture) {
    const most = Math.max(...caps.map((m) => m.captures.length));
    caps = caps.filter((m) => m.captures.length === most);
  }
  // a king can reach the same square taking the same pieces by different routes: one move
  const unique = new Map();
  for (const m of caps) {
    const key = `${m.path[0]}-${m.path[m.path.length - 1]}x${[...m.captures].sort((a, b) => a - b).join(',')}`;
    if (!unique.has(key)) unique.set(key, m);
  }
  return [...unique.values()];
}

// Board after a raw move, with promotion.
export function playOnBoard(board, { path, captures }) {
  const b = board.slice();
  const from = path[0], to = path[path.length - 1], piece = b[from];
  b[from] = null;
  for (const i of captures) b[i] = null;
  const lastRow = colorOf(piece) === WHITE ? 0 : SIZE - 1;
  b[to] = !isKing(piece) && Math.floor(to / SIZE) === lastRow ? piece.toUpperCase() : piece;
  return b;
}

// All legal moves for the side to move, as { from, to, path, captures } in square numbers.
export function legalMoves(state) {
  if (state.result) return [];
  return generateMoves(state.board, state.turn, state.rules.maxCapture).map(toPublicMove);
}

const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

// Find the legal move matching { from, to, captures? }. Throws if illegal or ambiguous.
export function findMove(state, { from, to, captures }) {
  const matches = legalMoves(state).filter(
    (m) => m.from === from && m.to === to && (!captures || sameSet(m.captures, captures)),
  );
  if (matches.length === 0) throw new Error('illegal move');
  if (matches.length > 1) throw new Error('ambiguous move: pass captures');
  return matches[0];
}

// Returns a new state; the input state is not modified.
export function applyMove(state, move) {
  if (state.result) throw new Error('game is over');
  const m = findMove(state, move);
  const piece = state.board[squareToIndex(m.from)];
  const board = playOnBoard(state.board, { path: m.path.map(squareToIndex), captures: m.captures.map(squareToIndex) });

  const turn = opponent(state.turn);
  const irreversible = m.captures.length > 0 || !isKing(piece);
  const key = positionKey(board, turn);
  const kind = endgameKind(board);
  const next = {
    board, turn,
    ply: state.ply + 1,
    rules: state.rules,
    kingOnlyPlies: irreversible ? 0 : state.kingOnlyPlies + 1,
    endgame: { kind, plies: kind && kind === state.endgame.kind ? state.endgame.plies + 1 : 0 },
    seen: irreversible ? [key] : [...state.seen, key],
    result: null,
    lastMove: m,
  };

  if (legalMoves(next).length === 0) next.result = { winner: state.turn, reason: 'no-moves' };
  else if (next.seen.filter((k) => k === key).length >= 3) next.result = { winner: null, reason: 'repetition' };
  else if (next.kingOnlyPlies >= 50) next.result = { winner: null, reason: '25-move-rule' };
  else if (kind === 'lone-king-vs-3' && next.endgame.plies >= 32) next.result = { winner: null, reason: '16-move-rule' };
  else if (kind === 'lone-king-vs-2' && next.endgame.plies >= 10) next.result = { winner: null, reason: '5-move-rule' };
  return next;
}

// A lone king against up to three pieces including a king is a draw after 16 moves each
// (three pieces) or 5 moves each (one or two pieces).
function endgameKind(board) {
  const count = { w: { men: 0, kings: 0 }, b: { men: 0, kings: 0 } };
  for (const p of board) if (p) count[colorOf(p)][isKing(p) ? 'kings' : 'men']++;
  for (const side of [WHITE, BLACK]) {
    const weak = count[side], strong = count[opponent(side)];
    const total = strong.men + strong.kings;
    if (weak.kings === 1 && weak.men === 0 && strong.kings >= 1) {
      if (total === 3) return 'lone-king-vs-3';
      if (total <= 2) return 'lone-king-vs-2';
    }
  }
  return null;
}

export function resign(state, side) {
  return { ...state, result: { winner: opponent(side), reason: 'resign' } };
}

// Board as text, white at the bottom. Handy for logs and tests.
export function render(state) {
  const rows = [];
  for (let r = 0; r < SIZE; r++) {
    let row = '';
    for (let c = 0; c < SIZE; c++) row += (r + c) % 2 ? state.board[r * SIZE + c] || '.' : ' ';
    rows.push(row);
  }
  return rows.join('\n');
}
