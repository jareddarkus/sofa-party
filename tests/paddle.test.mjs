import test from 'node:test';
import assert from 'node:assert/strict';
import { orientation, stroke, toWorld } from '../docs/js/paddle.js';

const near = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${a} != ${b}`));

test('phone held upright, screen to the player: blade up, face forward', () => {
  for (const alpha of [0, 90, 213]) {
    const { u, n } = orientation(alpha, 90, 0);
    near(u, [0, 1, 0]);
    near(n, [0, 0, -1]);
    near(toWorld([1, 0, 0], { u, n }), [1, 0, 0]);       // right of the screen is the player's right
    near(toWorld([0, 0, 1], { u, n }), [0, 0, 1]);       // out of the screen is towards the player
  }
});

test('brushing up is topspin, down is backspin, across is sidespin', () => {
  const flat = [0, 0, -1];
  assert.ok(stroke([0, 2, -2], flat, .5).top > .6);
  assert.ok(stroke([0, -2, -2], flat, .5).top < -.6);
  assert.ok(stroke([2, 0, -2], flat, .5).side > .6);
  assert.ok(Math.abs(stroke([0, 0, -3], flat, .5).top) < .05);
  assert.ok(stroke([0, 0, -3], [0, -.4, -.92], .5).top > .4, 'closed face');
  assert.ok(stroke([0, 0, -3], [0, .4, -.92], .5).top < -.4, 'open face');
  assert.ok(stroke([0, 0, -3], [.4, 0, -.92], .5).aim > .5);
});
