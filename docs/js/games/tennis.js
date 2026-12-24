import { box, cyl } from '../stage.js';
import { rally } from './rally.js';

const NAMES = ['0', '15', '30', '40'];
export default {
  create(ctx) {
    const W = 4.5, L = 9;
    ctx.stage.floor('#6fae64', 60, -.06);
    ctx.stage.add(box(W * 2 + 2, .08, L * 2 + 3, '#3f8f6b', 0, -.04, 0), box(W * 2, .02, L * 2, '#4f8fe0', 0, .005, 0));
    for (const x of [-W, W]) ctx.stage.add(box(.12, .02, L * 2, '#fff', x, .02, 0));
    for (const z of [-L, -L / 2, L / 2, L]) ctx.stage.add(box(W * 2, .02, .12, '#fff', 0, .02, z));
    ctx.stage.add(box(.12, .02, L, '#fff', 0, .02, 0), box(W * 2 + .8, .06, .08, '#fff', 0, 1, 0), box(W * 2 + .8, .8, .03, '#dfe8ee', 0, .55, 0, { transparent: true, opacity: .45 }));
    for (const x of [-W - .4, W + .4]) ctx.stage.add(cyl(.09, .09, 1.1, '#555', x, .55, 0));
    for (let i = -3; i <= 3; i++) ctx.stage.add(box(2.6, 1.4, .6, i % 2 ? '#ef6f6c' : '#f7d154', i * 2.7, .7, -L - 4));
    ctx.stage.camera([0, 14, 19], [0, 0, 1.2], true);
    return rally(ctx, {
      halfW: W, halfL: L, netH: 1.1, ballR: .2, ballColor: '#d8f24a', flight: 1.35, contact: 1.2, surface: .02, stand: L + .4, scale: 1, racket: .36, sound: 'hit',
      // first to 3 games; a game is won at 4 points with 2 clear
      label: points => games(points).text,
      winner: points => games(points).winner,
      server: points => (games(points).games[0] + games(points).games[1]) % 2,
    });
  },
};

export function games(points) {
  // points here are running totals per team; replay them as tennis games
  games.log ??= new WeakMap();
  let state = games.log.get(points);
  if (!state) games.log.set(points, state = { seen: [0, 0], cur: [0, 0], games: [0, 0] });
  for (const s of [0, 1]) while (state.seen[s] < points[s]) {
    state.seen[s]++;
    state.cur[s]++;
    if (state.cur[s] >= 4 && state.cur[s] - state.cur[1 - s] >= 2) { state.games[s]++; state.cur = [0, 0]; }
  }
  const [a, b] = state.cur;
  const word = (x, y) => x >= 3 && y >= 3 ? (x > y ? 'Ventaja' : x === y ? 'Iguales' : '—') : NAMES[x];
  return {
    games: state.games,
    text: [`${state.games[0]} juegos · ${word(a, b)}`, `${state.games[1]} juegos · ${word(b, a)}`],
    winner: state.games[0] >= 2 ? 0 : state.games[1] >= 2 ? 1 : -1,
  };
}
