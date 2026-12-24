// Every game is played to the end by bots, headless, with several player counts and seeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, loadGame } from '../docs/js/games/index.js';
import { createMatch } from '../docs/js/engine.js';
import { Stage } from '../docs/js/stage.js';

function seeded(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function play(game, count, seed, limit = 3600) {
  const players = Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: 'J' + i, color: '#888888', look: {}, bot: true }));
  const stage = new Stage();
  let result = null, views = 0;
  const match = createMatch(game, players, { stage, rng: seeded(seed), onEnd: r => result = r, sendView: (id, view) => { JSON.stringify(view); views++; } });
  let time = 0;
  while (!result && time < limit) {
    match.tick(.05);
    stage.update(.05);
    time += .05;
  }
  return { result, time, views, players };
}

for (const info of GAMES) {
  const counts = [...new Set([info.min, Math.min(info.max, 4), info.max])];
  test(`${info.id} finishes with ${counts.join('/')} players`, async () => {
    const game = await loadGame(info.id);
    for (const count of counts) for (const seed of [1, 2, 3]) {
      const { result, time, views } = play(game, count, seed * 101 + count);
      assert.ok(result, `${info.id} with ${count} players (seed ${seed}) did not finish in ${Math.round(time)}s`);
      assert.ok(views >= count, 'phones were told what to show');
      for (const id of result.winners) assert.match(id, /^p\d$/);
      for (const v of Object.values(result.scores)) assert.ok(Number.isFinite(v), 'scores are numbers');
    }
  });
}
