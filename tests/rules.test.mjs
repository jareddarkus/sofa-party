import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../docs/js/rules/chess.js';
import { best, compare, payouts, HANDS } from '../docs/js/rules/poker.js';
import { winner, bestMove, dropCell } from '../docs/js/rules/lines.js';
import { score, progress } from '../docs/js/rules/bowling.js';
import { buildQuestions } from '../docs/js/rules/questions.js';

const perft = (s, d) => d === 0 ? 1 : C.legalMoves(s).reduce((n, m) => n + perft(C.apply(s, m), d - 1), 0);

test('chess move generator matches the known counts', () => {
  const s = C.newGame();
  assert.equal(perft(s, 1), 20);
  assert.equal(perft(s, 2), 400);
  assert.equal(perft(s, 3), 8902);
});

test('chess: a position full of castles, pins and en passant', () => {
  // "Kiwipete"
  const rows = ['r...k..r', 'p.ppqpb.', 'bn..pnp.', '...PN...', '.p..P...', '..N..Q.p', 'PPPBBPPP', 'R...K..R'];
  const board = rows.join('').split('').map(c => c === '.' ? null : (c === c.toUpperCase() ? 'w' : 'b') + c.toUpperCase());
  const s = { board, turn: 'w', castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null, half: 0, history: {} };
  assert.equal(perft(s, 1), 48);
  assert.equal(perft(s, 2), 2039);
  assert.equal(perft(s, 3), 97862);
});

test('chess detects mate', () => {
  let s = C.newGame();
  const sq = n => (8 - +n[1]) * 8 + 'abcdefgh'.indexOf(n[0]);
  for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) s = C.apply(s, C.legalMoves(s).find(m => m.from === sq(a) && m.to === sq(b)));
  assert.deepEqual(C.status(s), { winner: 'b', why: 'Jaque mate' });
});

test('poker ranks hands', () => {
  const name = cards => HANDS[best(cards.split(' '))[0]];
  assert.equal(name('A♠ K♠ Q♠ J♠ T♠ 2♥ 3♦'), 'Escalera de color');
  assert.equal(name('9♠ 9♥ 9♦ 9♣ T♠ 2♥ 3♦'), 'Póker');
  assert.equal(name('9♠ 9♥ 9♦ 4♣ 4♠ 2♥ 3♦'), 'Full');
  assert.equal(name('A♠ 2♥ 3♦ 4♣ 5♠ 9♥ J♦'), 'Escalera');
  assert.equal(name('A♠ 7♠ 3♠ 4♠ 9♠ 9♥ 9♦'), 'Color');
  assert.ok(compare(best('A♠ A♥ K♦ 7♣ 2♠'.split(' ')), best('A♦ A♣ Q♦ 7♥ 2♥'.split(' '))) > 0, 'kicker decides');
});

test('poker side pots add up', () => {
  const out = payouts([{ id: 'a', total: 100, folded: false, score: [5] }, { id: 'b', total: 300, folded: false, score: [3] }, { id: 'c', total: 300, folded: false, score: [1] }, { id: 'd', total: 50, folded: true }]);
  assert.deepEqual(out, { a: 350, b: 400, c: 0, d: 0 });
});

test('line games: wins and a bot that blocks', () => {
  const n = null;
  assert.equal(winner([0, 0, 0, n, n, n, n, n, n], 3, 3, 3).side, 0);
  assert.equal(bestMove([0, 0, n, n, 1, n, n, n, n], 3, 3, 3, 1, false, 4, () => .9), 2);
  const c4 = Array(42).fill(null);
  for (const col of [0, 1, 2]) c4[dropCell(c4, 7, 6, col)] = 0;
  assert.equal(bestMove(c4, 7, 6, 4, 1, true, 3, () => .9), 3);
});

test('bowling scores', () => {
  assert.equal(score(Array(12).fill(10), 10), 300);
  assert.equal(score(Array(20).fill(4), 10), 80);
  assert.equal(score([10, 10, 10, 10, 10, 10, 10], 5), 150);
  assert.equal(progress([10, 10, 10, 10], 5).done, false);
  assert.equal(progress([3, 4, 3, 4, 3, 4, 3, 4, 3, 4], 5).done, true);
  assert.equal(progress([3, 4, 3, 4, 3, 4, 3, 4, 6, 4], 5).done, false);
});

test('trivia has thousands-scale, well formed questions', () => {
  const list = buildQuestions();
  assert.ok(list.length > 1200, `only ${list.length}`);
  for (const q of list) {
    assert.ok(q.q && q.a && q.wrong.length >= 1, JSON.stringify(q));
    assert.ok(!q.wrong.includes(q.a), JSON.stringify(q));
    assert.equal(new Set(q.wrong).size, q.wrong.length, JSON.stringify(q));
  }
});
