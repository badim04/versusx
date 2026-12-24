// Chess, standard FIDE rules: castling, en passant, promotion, check, checkmate, stalemate,
// fifty-move rule, threefold repetition and insufficient material.
// Pure JS (no Node imports) so the browser can use it too (legal-move highlights).
//
// Board: 64 squares, index 0 = a8 … 7 = h8 … 56 = a1 … 63 = h1. Pieces: 'PNBRQK' white, 'pnbrqk' black.
export const FILES = 'abcdefgh';
export const sq = (name) => FILES.indexOf(name[0]) + (8 - Number(name[1])) * 8;
export const name = (i) => FILES[i & 7] + (8 - (i >> 3));
const isWhite = (p) => p && p === p.toUpperCase();
const colorOf = (p) => (p ? (isWhite(p) ? 'w' : 'b') : null);
const other = (c) => (c === 'w' ? 'b' : 'w');

const N = [-17, -15, -10, -6, 6, 10, 15, 17];
const KING = [-9, -8, -7, -1, 1, 7, 8, 9];
const DIAG = [-9, -7, 7, 9];
const ORTH = [-8, -1, 1, 8];
// does a step from i by d stay on the board (no wrapping round the edge)?
const fileStep = (i, d) => {
  const f = i & 7, t = i + d;
  if (t < 0 || t > 63) return false;
  return Math.abs((t & 7) - f) <= 2;
};

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function fromFen(fen = START) {
  const [rows, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  const board = [];
  for (const ch of rows.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let k = 0; k < Number(ch); k++) board.push(null);
    else board.push(ch);
  }
  if (board.length !== 64) throw new Error('bad position');
  const s = {
    board, turn, castling: castling === '-' ? '' : castling, ep: ep === '-' ? null : sq(ep),
    half: Number(half) || 0, fullmove: Number(full) || 1, ply: 0, result: null, lastMove: null, seen: {},
  };
  s.seen[key(s)] = 1;
  return s;
}
export const newGame = () => fromFen(START);

// position key for repetition: pieces, side to move, castling rights, en passant square
const key = (s) => s.board.map((p) => p || '.').join('') + s.turn + s.castling + (s.ep ?? '-');

function attacked(board, i, by) {
  // pawns
  const pawn = by === 'w' ? 'P' : 'p';
  for (const d of by === 'w' ? [7, 9] : [-7, -9]) {
    const f = i + d;
    if (fileStep(i, d) && Math.abs((f & 7) - (i & 7)) === 1 && board[f] === pawn) return true;
  }
  const knight = by === 'w' ? 'N' : 'n';
  for (const d of N) if (fileStep(i, d) && board[i + d] === knight) return true;
  const king = by === 'w' ? 'K' : 'k';
  for (const d of KING) if (fileStep(i, d) && Math.abs(((i + d) & 7) - (i & 7)) <= 1 && board[i + d] === king) return true;
  const slide = (dirs, kinds) => {
    for (const d of dirs) {
      let t = i;
      while (fileStep(t, d) && Math.abs(((t + d) & 7) - (t & 7)) <= 1) {
        t += d;
        const p = board[t];
        if (!p) continue;
        if (colorOf(p) === by && kinds.includes(p.toLowerCase())) return true;
        break;
      }
    }
    return false;
  };
  return slide(DIAG, 'bq') || slide(ORTH, 'rq');
}

export const kingSquare = (board, c) => board.indexOf(c === 'w' ? 'K' : 'k');
export const inCheck = (s, c = s.turn) => attacked(s.board, kingSquare(s.board, c), other(c));

// every move that obeys how pieces move, before checking for check
function pseudo(s) {
  const { board, turn } = s, out = [];
  const add = (from, to, extra = {}) => out.push({ from, to, ...extra });
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || colorOf(p) !== turn) continue;
    const k = p.toLowerCase();
    if (k === 'p') {
      const dir = turn === 'w' ? -8 : 8, startRow = turn === 'w' ? 6 : 1, lastRow = turn === 'w' ? 0 : 7;
      const push = (from, to, extra) => {
        if ((to >> 3) === lastRow) for (const promo of 'qrbn') add(from, to, { ...extra, promo });
        else add(from, to, extra);
      };
      const one = i + dir;
      if (one >= 0 && one < 64 && !board[one]) {
        push(i, one);
        if ((i >> 3) === startRow && !board[one + dir]) add(i, one + dir, { double: true });
      }
      for (const side of [-1, 1]) {
        const t = one + side;
        if (t < 0 || t > 63 || Math.abs((t & 7) - (i & 7)) !== 1) continue;
        if (board[t] && colorOf(board[t]) !== turn) push(i, t);
        else if (t === s.ep) add(i, t, { enPassant: true });
      }
    } else if (k === 'n' || k === 'k') {
      for (const d of k === 'n' ? N : KING) {
        if (!fileStep(i, d)) continue;
        const t = i + d;
        if (k === 'k' && Math.abs((t & 7) - (i & 7)) > 1) continue;
        if (!board[t] || colorOf(board[t]) !== turn) add(i, t);
      }
      if (k === 'k') {
        const row = turn === 'w' ? 56 : 0, [ks, qs] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
        if (i === row + 4 && !attacked(board, i, other(turn))) {
          if (s.castling.includes(ks) && !board[row + 5] && !board[row + 6] && board[row + 7] === (turn === 'w' ? 'R' : 'r')
            && !attacked(board, row + 5, other(turn)) && !attacked(board, row + 6, other(turn))) add(i, row + 6, { castle: 'k' });
          if (s.castling.includes(qs) && !board[row + 3] && !board[row + 2] && !board[row + 1] && board[row] === (turn === 'w' ? 'R' : 'r')
            && !attacked(board, row + 3, other(turn)) && !attacked(board, row + 2, other(turn))) add(i, row + 2, { castle: 'q' });
        }
      }
    } else {
      const dirs = k === 'b' ? DIAG : k === 'r' ? ORTH : [...DIAG, ...ORTH];
      for (const d of dirs) {
        let t = i;
        while (fileStep(t, d) && Math.abs(((t + d) & 7) - (t & 7)) <= 1) {
          t += d;
          if (!board[t]) { add(i, t); continue; }
          if (colorOf(board[t]) !== turn) add(i, t);
          break;
        }
      }
    }
  }
  return out;
}

// the board after a move (no legality check, no bookkeeping beyond pieces/castling/ep)
function play(s, m) {
  const board = s.board.slice(), p = board[m.from], turn = s.turn;
  board[m.to] = m.promo ? (turn === 'w' ? m.promo.toUpperCase() : m.promo) : p;
  board[m.from] = null;
  if (m.enPassant) board[m.to + (turn === 'w' ? 8 : -8)] = null;
  if (m.castle) {
    const row = turn === 'w' ? 56 : 0;
    if (m.castle === 'k') { board[row + 5] = board[row + 7]; board[row + 7] = null; }
    else { board[row + 3] = board[row]; board[row] = null; }
  }
  let castling = s.castling;
  const drop = (chars) => { for (const c of chars) castling = castling.replace(c, ''); };
  if (p === 'K') drop('KQ'); if (p === 'k') drop('kq');
  for (const [i, c] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === i || m.to === i) drop(c);
  return { board, castling, ep: m.double ? (m.from + m.to) / 2 : null };
}

export function legalMoves(s) {
  if (s.result) return [];
  return pseudo(s).filter((m) => {
    const { board } = play(s, m);
    return !attacked(board, kingSquare(board, s.turn), other(s.turn));
  });
}

function insufficient(board) {
  const left = board.filter((p) => p && p.toLowerCase() !== 'k');
  if (!left.length) return true;
  if (left.length === 1 && 'bn'.includes(left[0].toLowerCase())) return true;
  // only bishops, all on the same colour of square
  if (left.every((p) => p.toLowerCase() === 'b')) {
    const shades = new Set(board.map((p, i) => (p && p.toLowerCase() === 'b' ? ((i >> 3) + (i & 7)) % 2 : null)).filter((x) => x != null));
    return shades.size === 1;
  }
  return false;
}

// Short algebraic notation (e4, Nf3, exd5, O-O, e8=Q+) for the move list.
function san(s, m, legal, after) {
  const p = s.board[m.from].toUpperCase();
  let out;
  if (m.castle) out = m.castle === 'k' ? 'O-O' : 'O-O-O';
  else {
    const capture = !!s.board[m.to] || m.enPassant;
    if (p === 'P') out = (capture ? FILES[m.from & 7] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
    else {
      const rivals = legal.filter((x) => x.to === m.to && x.from !== m.from && s.board[x.from] === s.board[m.from]);
      let dis = '';
      if (rivals.length) {
        if (!rivals.some((x) => (x.from & 7) === (m.from & 7))) dis = FILES[m.from & 7];
        else if (!rivals.some((x) => (x.from >> 3) === (m.from >> 3))) dis = name(m.from)[1];
        else dis = name(m.from);
      }
      out = p + dis + (capture ? 'x' : '') + name(m.to);
    }
  }
  if (after.result?.reason === 'checkmate') return out + '#';
  return out + (inCheck(after) ? '+' : '');
}

// move: { from: 'e2', to: 'e4', promo?: 'q'|'r'|'b'|'n' }. Returns a new state; throws on an illegal move.
export function applyMove(s, move) {
  if (s.result) throw new Error('game over');
  const from = typeof move?.from === 'string' ? sq(move.from) : -1, to = typeof move?.to === 'string' ? sq(move.to) : -1;
  const legal = legalMoves(s);
  const hits = legal.filter((x) => x.from === from && x.to === to);
  if (hits[0]?.promo && !move.promo) throw new Error('pick a piece'); // never chosen for you
  const m = hits.find((x) => !x.promo || x.promo === move.promo);
  if (!m) throw new Error('illegal move');
  const { board, castling, ep } = play(s, m);
  const moved = s.board[m.from].toLowerCase(), captured = !!s.board[m.to] || !!m.enPassant;
  const next = {
    board, castling, ep, turn: other(s.turn), half: moved === 'p' || captured ? 0 : s.half + 1,
    fullmove: s.fullmove + (s.turn === 'b' ? 1 : 0), ply: s.ply + 1, result: null, seen: { ...s.seen },
    lastMove: { from: name(m.from), to: name(m.to), promo: m.promo || null, captured, castle: m.castle || null },
  };
  // en passant only counts for repetition if it can really be played; keep it simple: drop it when no pawn can take
  if (next.ep != null && !pseudo(next).some((x) => x.enPassant)) next.ep = null;
  const k = key(next);
  next.seen[k] = (next.seen[k] || 0) + 1;
  const replies = legalMoves(next);
  if (!replies.length) next.result = inCheck(next) ? { winner: s.turn, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  else if (next.seen[k] >= 3) next.result = { winner: null, reason: 'repetition' };
  else if (next.half >= 100) next.result = { winner: null, reason: 'fifty-move' };
  else if (insufficient(next.board)) next.result = { winner: null, reason: 'insufficient' };
  next.lastMove.san = san(s, m, legal, next);
  return next;
}

export const canMove = (s, side) => !s.result && s.turn === side;

// what the browser needs: the board, whose turn, the last move, and check
export function view(s) {
  return {
    board: s.board, turn: s.turn, ply: s.ply, result: s.result, lastMove: s.lastMove,
    castling: s.castling, ep: s.ep, half: s.half, fullmove: s.fullmove, check: !s.result && inCheck(s) ? name(kingSquare(s.board, s.turn)) : null,
  };
}

// count leaf positions to a depth (used by tests to prove the move generator is exact)
export function perft(s, depth) {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of pseudo(s)) {
    const { board, castling, ep } = play(s, m);
    if (attacked(board, kingSquare(board, s.turn), other(s.turn))) continue;
    n += depth === 1 ? 1 : perft({ board, castling, ep, turn: other(s.turn), result: null }, depth - 1);
  }
  return n;
}

// ---------- computer player: alpha-beta search with simple piece-square tables ----------
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
// score from white's point of view
function evaluate(board) {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    const k = p.toLowerCase();
    if (isWhite(p)) v += VAL[k] + PST[k][i];
    else v -= VAL[k] + PST[k][(7 - (i >> 3)) * 8 + (i & 7)];
  }
  return v;
}
function search(s, depth, alpha, beta, nodes) {
  const moves = legalMoves(s);
  if (!moves.length) return inCheck(s) ? -100000 - depth : 0;
  if (depth === 0 || nodes.n++ > 60_000) return (s.turn === 'w' ? 1 : -1) * evaluate(s.board);
  // captures first: better cut-offs
  moves.sort((a, b) => (s.board[b.to] ? VAL[s.board[b.to].toLowerCase()] : 0) - (s.board[a.to] ? VAL[s.board[a.to].toLowerCase()] : 0));
  for (const m of moves) {
    const { board, castling, ep } = play(s, m);
    const v = -search({ board, castling, ep, turn: other(s.turn), result: null }, depth - 1, -beta, -alpha, nodes);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
// level: easy | medium | hard. Returns a public move { from, to, promo }.
export function chooseMove(s, level = 'medium') {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  const depth = { easy: 1, medium: 2, hard: 3 }[level] ?? 2;
  const noise = { easy: 120, medium: 25, hard: 0 }[level] ?? 25;
  let best = null, bestV = -Infinity;
  const nodes = { n: 0 };
  for (const m of moves) {
    const { board, castling, ep } = play(s, m);
    const v = -search({ board, castling, ep, turn: other(s.turn), result: null }, depth - 1, -Infinity, Infinity, nodes) + Math.random() * noise;
    if (v > bestV) { bestV = v; best = m; }
  }
  return { from: name(best.from), to: name(best.to), promo: best.promo || undefined };
}
