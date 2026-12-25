// The phone as a ping pong paddle or tennis racket. Held upright with the screen towards you,
// the back of the phone is the face of the paddle and its top end is the top of the blade.
// Vectors here are in the player's frame: x right, y up, z back towards the player.
import { axes, toPlayer } from './sword.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a); return l > 1e-6 ? a.map(x => x / l) : [0, 0, -1]; };

// which way is forward when "Centrar" is pressed: where the back of the phone looks,
// or where its top points if it is lying flat
export function forwardOf({ top, face }) {
  const v = Math.hypot(face[0], face[1]) > .35 ? [-face[0], -face[1]] : top;
  return Math.atan2(-v[0], v[1]);
}

export function orientation(alpha, beta, gamma, heading) {
  const raw = axes(alpha, beta, gamma);
  const game = v => { const [right, up, forward] = toPlayer(v, heading ?? forwardOf(raw)); return [right, up, -forward]; };
  const u = game(raw.top), n = game(raw.face.map(x => -x));
  return { raw, u, n };
}

// a direction measured by the phone's accelerometer (right of screen, top, out of screen) into the player's frame
export function toWorld([x, y, z], { u, n }) {
  const face = n.map(v => -v);
  const right = [u[1] * face[2] - u[2] * face[1], u[2] * face[0] - u[0] * face[2], u[0] * face[1] - u[1] * face[0]];
  return [0, 1, 2].map(i => right[i] * x + u[i] * y + face[i] * z);
}

// What a stroke does to the ball. `velocity` is where the blade was going, `n` where its face looked.
// Brushing up the back of the ball is topspin, down is backspin, across is sidespin.
export function stroke(velocity, n, power) {
  const face = n[2] > 0 ? n.map(v => -v) : n;                      // either side of the blade can hit
  const way = unit([velocity[0], velocity[1], -Math.abs(velocity[2]) - .15 * Math.hypot(...velocity)]);   // a stroke goes forwards
  const into = dot(way, face);
  const brush = way.map((v, i) => v - into * face[i]);
  const grip = 1.5 + power * .6;
  return {
    top: clamp(brush[1] * grip, -1, 1),
    side: clamp(brush[0] * grip, -1, 1),
    aim: clamp(Math.atan2(face[0], -face[2]) / .6 + way[0] * .35, -1, 1),
    face: clamp(face[1], -1, 1),                                     // open (up) or closed (down)
  };
}

export const spinName = (top, side) => Math.max(Math.abs(top), Math.abs(side)) < .3 ? '' : Math.abs(side) > Math.abs(top) ? 'Efecto lateral' : top > 0 ? 'Liftado' : 'Cortado';
