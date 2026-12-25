// Chess rules. Board: 64 cells, index 0 = a8, 63 = h1. Pieces: "wP", "bK"…
export function newGame() {
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  const board = Array(64).fill(null);
  for (let c = 0; c < 8; c++) { board[c] = 'b' + back[c]; board[8 + c] = 'bP'; board[48 + c] = 'wP'; board[56 + c] = 'w' + back[c]; }
  return { board, turn: 'w', castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null, half: 0, history: {} };
}

const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const other = s => s === 'w' ? 'b' : 'w';

export function attacked(board, sq, by) {
  const r = sq >> 3, c = sq & 7, pr = by === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) if (inside(r + pr, c + dc) && board[(r + pr) * 8 + c + dc] === by + 'P') return true;
  for (const [dr, dc] of KNIGHT) if (inside(r + dr, c + dc) && board[(r + dr) * 8 + c + dc] === by + 'N') return true;
  for (const [dirs, slider] of [[DIAG, 'B'], [ORTHO, 'R']]) for (const [dr, dc] of dirs) {
    for (let i = 1; inside(r + dr * i, c + dc * i); i++) {
      const p = board[(r + dr * i) * 8 + c + dc * i];
      if (!p) continue;
      if (p[0] === by && (p[1] === slider || p[1] === 'Q' || (i === 1 && p[1] === 'K'))) return true;
      break;
    }
  }
  return false;
}
export const inCheck = (s, side = s.turn) => attacked(s.board, s.board.indexOf(side + 'K'), other(side));

function pseudo(s) {
  const { board, turn } = s, moves = [];
  const add = (from, to, extra) => moves.push({ from, to, ...extra });
  for (let from = 0; from < 64; from++) {
    const p = board[from];
    if (!p || p[0] !== turn) continue;
    const r = from >> 3, c = from & 7;
    const step = (dr, dc) => {
      if (!inside(r + dr, c + dc)) return false;
      const to = (r + dr) * 8 + c + dc, t = board[to];
      if (t && t[0] === turn) return false;
      add(from, to);
      return !t;
    };
    if (p[1] === 'P') {
      const d = turn === 'w' ? -1 : 1, last = turn === 'w' ? 0 : 7, start = turn === 'w' ? 6 : 1;
      const push = (to, extra) => {
        if (to >> 3 === last) for (const promo of ['Q', 'R', 'B', 'N']) add(from, to, { ...extra, promo });
        else add(from, to, extra);
      };
      if (!board[from + 8 * d]) {
        push(from + 8 * d);
        if (r === start && !board[from + 16 * d]) add(from, from + 16 * d, { double: true });
      }
      for (const dc of [-1, 1]) {
        if (!inside(r + d, c + dc)) continue;
        const to = (r + d) * 8 + c + dc;
        if (board[to] && board[to][0] !== turn) push(to);
        else if (to === s.ep) add(from, to, { enPassant: true });
      }
    } else if (p[1] === 'N') KNIGHT.forEach(([dr, dc]) => step(dr, dc));
    else if (p[1] === 'K') {
      [...DIAG, ...ORTHO].forEach(([dr, dc]) => step(dr, dc));
      const home = turn === 'w' ? 60 : 4;
      if (from === home && !inCheck(s)) {
        if (s.castle[turn + 'K'] && board[home + 3] === turn + 'R' && !board[home + 1] && !board[home + 2] && !attacked(board, home + 1, other(turn))) add(from, home + 2, { castle: 'K' });
        if (s.castle[turn + 'Q'] && board[home - 4] === turn + 'R' && !board[home - 1] && !board[home - 2] && !board[home - 3] && !attacked(board, home - 1, other(turn))) add(from, home - 2, { castle: 'Q' });
      }
    } else for (const [dr, dc] of p[1] === 'B' ? DIAG : p[1] === 'R' ? ORTHO : [...DIAG, ...ORTHO])
      for (let i = 1; i < 8 && step(dr * i, dc * i); i++);
  }
  return moves;
}

export function apply(s, m) {
  const board = [...s.board], p = board[m.from], side = p[0];
  const capture = board[m.to] || (m.enPassant ? other(side) + 'P' : null);
  board[m.to] = m.promo ? side + m.promo : p;
  board[m.from] = null;
  if (m.enPassant) board[m.to + (side === 'w' ? 8 : -8)] = null;
  if (m.castle) {
    const [a, b] = m.castle === 'K' ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1];
    board[b] = board[a]; board[a] = null;
  }
  const castle = { ...s.castle };
  if (p[1] === 'K') castle[side + 'K'] = castle[side + 'Q'] = false;
  for (const [sq, key] of [[63, 'wK'], [56, 'wQ'], [7, 'bK'], [0, 'bQ']]) if (m.from === sq || m.to === sq) castle[key] = false;
  return { board, turn: other(side), castle, ep: m.double ? (m.from + m.to) / 2 : null, half: p[1] === 'P' || capture ? 0 : s.half + 1, history: s.history, capture };
}

export const legalMoves = s => pseudo(s).filter(m => !inCheck(apply(s, m), s.turn));

// call once after every real move; returns null or { winner: 'w'|'b'|null, why }
export function status(s) {
  // a position is only different for the en passant square if a pawn can really take there
  const ep = s.ep !== null && legalMoves(s).some(m => m.enPassant) ? s.ep : null;
  const key = s.board.map(p => p ?? '.').join('') + s.turn + Object.values(s.castle).join('') + ep;
  s.history[key] = (s.history[key] ?? 0) + 1;
  if (!legalMoves(s).length) return inCheck(s) ? { winner: other(s.turn), why: 'Jaque mate' } : { winner: null, why: 'Ahogado: tablas' };
  if (s.half >= 100) return { winner: null, why: 'Tablas por 50 jugadas' };
  if (s.history[key] >= 3) return { winner: null, why: 'Tablas por repetición' };
  const rest = s.board.map((p, i) => p && p[1] !== 'K' ? { type: p[1], shade: ((i >> 3) + i) % 2 } : null).filter(Boolean);
  if (!rest.length || (rest.length === 1 && 'BN'.includes(rest[0].type)) || rest.every(p => p.type === 'B' && p.shade === rest[0].shade)) return { winner: null, why: 'Tablas: no hay material' };
  return null;
}

export const VALUE = { P: 1, N: 3, B: 3.2, R: 5, Q: 9, K: 0 };
export function evaluate(s, side) {
  let v = 0;
  s.board.forEach((p, i) => {
    if (!p) return;
    const r = i >> 3, c = i & 7, centre = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5));
    let w = VALUE[p[1]] * 100;
    if (p[1] === 'P') w += (p[0] === 'w' ? 6 - r : r - 1) * 8 + centre * 4;
    else if (p[1] !== 'K' && p[1] !== 'R') w += centre * 8;
    v += p[0] === side ? w : -w;
  });
  return v;
}
export function botMove(s, rng = Math.random, depth = 2) {
  const order = list => list.sort((a, b) => (s.board[b.to] ? 1 : 0) - (s.board[a.to] ? 1 : 0));
  function search(st, d, alpha, beta) {
    if (d === 0) return evaluate(st, st.turn);
    const moves = legalMoves(st);
    if (!moves.length) return inCheck(st) ? -100000 - d : 0;
    for (const m of moves) {
      const v = -search(apply(st, m), d - 1, -beta, -alpha);
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  let best = null, bestValue = -Infinity;
  for (const m of order(legalMoves(s))) {
    const v = -search(apply(s, m), depth - 1, -Infinity, -bestValue + 25) + rng() * 20;
    if (v > bestValue) { bestValue = v; best = m; }
  }
  return best;
}
