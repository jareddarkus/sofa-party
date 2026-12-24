import { box } from '../stage.js';
import { rally } from './rally.js';

export default {
  create(ctx) {
    const W = 1.9, L = 3.4, H = 1;
    ctx.stage.floor('#c9906a', 40);
    ctx.stage.add(box(W * 2, .14, L * 2, '#2f7f6a', 0, H - .07, 0), box(.06, .02, L * 2, '#fff', 0, H + .005, 0));
    for (const x of [-W + .04, W - .04]) ctx.stage.add(box(.08, .02, L * 2, '#fff', x, H + .006, 0));
    for (const z of [-L + .04, L - .04]) ctx.stage.add(box(W * 2, .02, .08, '#fff', 0, H + .007, z));
    ctx.stage.add(box(W * 2 + .4, .3, .04, '#eef2f4', 0, H + .15, 0, { transparent: true, opacity: .75 }));
    for (const x of [-W + .3, W - .3]) for (const z of [-L + .4, L - .4]) ctx.stage.add(box(.18, H - .14, .18, '#3a3a44', x, (H - .14) / 2, z));
    ctx.stage.camera([0, 9.6, 11.4], [0, .2, .9], true);
    return rally(ctx, {
      halfW: W, halfL: L, netH: .45, ballR: .12, ballColor: '#ffd08a', flight: 1.05, contact: 1.5, surface: H, stand: L + .9, scale: .7, racket: .28, sound: 'tap',
      // first to 7, two clear; the serve changes every two points
      label: p => p.map(String),
      winner: p => Math.max(...p) >= 7 && Math.abs(p[0] - p[1]) >= 2 || Math.max(...p) >= 11 ? (p[0] > p[1] ? 0 : 1) : -1,
      server: p => Math.floor((p[0] + p[1]) / 2) % 2,
    });
  },
};
