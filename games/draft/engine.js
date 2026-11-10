// Draft computer opponent: alpha-beta search with capture extension.
// Pure JS so it runs both on the server (cheat analysis) and in the browser (vs computer).
import { generateMoves, playOnBoard, toPublicMove, squareToIndex, WHITE, BLACK } from './rules.js';

const WIN = 100000;
const TIMEOUT = Symbol('timeout');

export const LEVELS = {
  easy: { depth: 2, noise: 140 },
  medium: { depth: 4, noise: 30 },
  hard: { depth: 30, timeMs: 1500, noise: 0 },
};

const centre = (c) => (c >= 3 && c <= 6 ? 6 : c === 0 || c === 9 ? -4 : 0);

// Score from white's point of view, in hundredths of a man.
export function evaluate(board) {
  let s = 0;
  for (let i = 0; i < 100; i++) {
    const p = board[i];
    if (!p) continue;
    const r = (i / 10) | 0, c = i % 10;
    if (p === 'w') s += 100 + (9 - r) * 4 + centre(c) + (r === 9 ? 8 : 0);
    else if (p === 'b') s -= 100 + r * 4 + centre(c) + (r === 0 ? 8 : 0);
    else if (p === 'W') s += 330;
    else s -= 330;
  }
  return s;
}

function search(board, turn, depth, alpha, beta, ply, ctx) {
  if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) throw TIMEOUT;
  const moves = generateMoves(board, turn, ctx.maxCapture);
  if (!moves.length) return -WIN + ply;
  const capturing = moves[0].captures.length > 0;
  // keep searching while captures are pending so we never stop mid-exchange
  if (depth <= 0 && (!capturing || depth < -10)) return turn === WHITE ? evaluate(board) : -evaluate(board);
  const next = moves.length === 1 && ply < 40 ? depth : depth - 1; // forced moves are free
  const other = turn === WHITE ? BLACK : WHITE;
  let best = -Infinity;
  for (const m of moves) {
    const score = -search(playOnBoard(board, m), other, next, -beta, -alpha, ply + 1, ctx);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

// Score every legal move (from the mover's view) at a fixed depth.
export function scoreMoves(state, depth, { deadline = Infinity } = {}) {
  const ctx = { nodes: 0, deadline, maxCapture: state.rules.maxCapture };
  const other = state.turn === WHITE ? BLACK : WHITE;
  return generateMoves(state.board, state.turn, state.rules.maxCapture)
    .map((m) => ({ move: m, score: -search(playOnBoard(state.board, m), other, depth - 1, -WIN * 2, WIN * 2, 1, ctx) }))
    .sort((a, b) => b.score - a.score);
}

// Iterative deepening with a time limit; returns the best move found.
function bestWithinTime(state, maxDepth, timeMs) {
  const deadline = Date.now() + timeMs;
  const ctx = { nodes: 0, deadline, maxCapture: state.rules.maxCapture };
  const other = state.turn === WHITE ? BLACK : WHITE;
  let moves = generateMoves(state.board, state.turn, state.rules.maxCapture);
  let best = moves[0];
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      let alpha = -WIN * 2, bestThis = null;
      for (const m of moves) {
        const score = -search(playOnBoard(state.board, m), other, depth - 1, -WIN * 2, -alpha, 1, ctx);
        if (score > alpha || !bestThis) { alpha = score; bestThis = m; }
      }
      best = bestThis;
      moves = [best, ...moves.filter((m) => m !== best)]; // search the best move first next time
      if (alpha > WIN / 2) break; // found a forced win
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      break;
    }
  }
  return best;
}

// Pick a move for the computer player. random() is injectable for tests.
export function chooseMove(state, level = 'medium', random = Math.random) {
  const cfg = LEVELS[level] || LEVELS.medium;
  const moves = generateMoves(state.board, state.turn, state.rules.maxCapture);
  if (moves.length <= 1) return moves[0] && toPublicMove(moves[0]);
  if (cfg.timeMs) return toPublicMove(bestWithinTime(state, cfg.depth, cfg.timeMs));
  const scored = scoreMoves(state, cfg.depth);
  const ok = scored.filter((s) => s.score >= scored[0].score - cfg.noise);
  return toPublicMove(ok[Math.floor(random() * ok.length)].move);
}

// For cheat analysis: rank of the played move among engine choices and the score it gave up.
export function judgeMove(state, played, depth = 6) {
  const scored = scoreMoves(state, depth);
  const from = squareToIndex(played.from), to = squareToIndex(played.to);
  const i = scored.findIndex((s) => s.move.path[0] === from && s.move.path[s.move.path.length - 1] === to);
  return {
    choices: scored.length,
    best: i >= 0 && scored[i].score === scored[0].score,
    loss: i >= 0 ? scored[0].score - scored[i].score : null,
  };
}
