// Volleyball movement: each gesture is a short string of key poses timed round the moment of contact (0 s),
// so the body gets ready before the ball arrives and follows through after it.
// Hands are [to the right, up, forward] of the player, feet the same; yaw < 0 turns the shoulders to the right.
import * as THREE from '../vendor/three.module.js';

const pose = (crouch, pitch, yaw, handR, handL, footR = [.3, 0, .08], footL = [-.3, 0, -.1]) => ({ crouch, pitch, yaw, handR, handL, footR, footL });
const P = {
  ready: pose(.2, .32, 0, [.3, .82, .46], [-.3, .82, .46]),
  bumpLoad: pose(.36, .48, 0, [.08, .6, .56], [-.08, .6, .56], [.36, 0, .2], [-.34, 0, -.18]),
  bumpHit: pose(.14, .24, 0, [.08, 1.04, .7], [-.08, 1.04, .7], [.36, 0, .2], [-.34, 0, -.18]),
  bumpThrough: pose(.05, .08, 0, [.1, 1.24, .62], [-.1, 1.24, .62], [.34, 0, .18], [-.32, 0, -.16]),
  setLoad: pose(.28, .06, 0, [.44, 1.55, .34], [-.44, 1.55, .34], [.26, 0, .2], [-.26, 0, -.16]),
  setHit: pose(.04, -.12, 0, [.4, 1.98, .3], [-.4, 1.98, .3], [.26, 0, .2], [-.26, 0, -.16]),
  setThrough: pose(0, -.04, 0, [.46, 2.05, .46], [-.46, 2.05, .46], [.26, .03, .2], [-.26, .03, -.16]),
  toss: pose(.2, -.2, -.6, [.58, 1.66, -.3], [-.22, 1.9, .46], [.3, 0, -.3], [-.24, 0, .28]),
  serveHit: pose(.04, .18, .34, [.22, 2.08, .46], [-.5, 1.05, .2], [.28, .05, -.2], [-.24, 0, .3]),
  serveThrough: pose(.22, .46, .6, [-.28, .78, .56], [-.46, .9, -.1], [.3, 0, .26], [-.26, 0, -.06]),
  approach: pose(.4, .46, 0, [.5, .66, -.5], [-.5, .66, -.5], [.26, 0, -.34], [-.26, 0, .26]),
  takeoff: pose(.04, -.1, -.3, [.48, 1.85, .2], [-.48, 1.85, .2], [.2, .06, -.1], [-.2, .06, .02]),
  cock: pose(0, -.38, -.85, [.6, 1.72, -.46], [-.24, 2.02, .52], [.22, .34, -.36], [-.22, .28, -.28]),
  spikeHit: pose(.02, .34, .34, [.2, 1.98, .56], [-.44, 1.2, .18], [.22, .18, -.1], [-.22, .16, -.04]),
  spikeThrough: pose(.08, .62, .72, [-.34, .84, .52], [-.46, .92, -.08], [.24, .1, .16], [-.24, .1, .1]),
  land: pose(.4, .38, .1, [.36, .76, .34], [-.36, .76, .34], [.34, 0, .12], [-.34, 0, -.08]),
  blockLoad: pose(.34, .2, 0, [.42, 1.12, .34], [-.42, 1.12, .34]),
  blockUp: pose(0, .04, 0, [.46, 2.12, .34], [-.46, 2.12, .34], [.2, .08, -.06], [-.2, .08, -.06]),
  guard: pose(.24, .34, 0, [.34, 1.05, .56], [-.34, .95, .42], [.42, 0, .05], [-.42, 0, -.05]),
  foreLoad: pose(.3, .3, -.75, [.86, .98, -.28], [-.2, 1.05, .56], [.46, 0, -.2], [-.34, 0, .18]),
  foreHit: pose(.22, .34, .12, [.62, 1.08, .66], [-.46, 1, .2], [.44, 0, -.12], [-.34, 0, .2]),
  foreThrough: pose(.14, .24, .7, [-.3, 1.62, .46], [-.5, .9, -.1], [.38, .06, .04], [-.34, 0, .16]),
  backLoad: pose(.3, .36, .7, [-.42, .95, .14], [-.6, .95, -.1], [.3, 0, .22], [-.44, 0, -.16]),
  backHit: pose(.22, .34, 0, [.1, 1.08, .74], [-.62, 1, .06], [.34, 0, .2], [-.42, 0, -.1]),
  backThrough: pose(.14, .24, -.55, [.8, 1.45, .3], [-.56, .9, -.16], [.36, 0, .14], [-.4, .05, -.06]),
  hold: pose(.1, .14, 0, [.2, 1.1, .46], [-.06, 1.04, .44], [.2, 0, .04], [-.22, 0, -.04]),
  step: pose(.16, .24, 0, [.42, .9, .34], [-.5, 1, .3], [.18, .02, -.34], [-.22, 0, .34]),
  back: pose(.22, .42, -.35, [.46, 1.5, -.66], [-.78, 1.1, .2], [.14, 0, .34], [-.2, .08, -.3]),
  release: pose(.46, .55, 0, [.3, .34, .62], [-.8, .95, -.1], [.0, .1, -.72], [-.2, 0, .48]),
  finish: pose(.34, .3, .2, [.24, 1.9, .56], [-.76, .9, -.2], [-.06, .12, -.66], [-.2, 0, .46]),
};
// [seconds from contact, pose, height off the sand]
const MOVES = {
  receive: [[-.6, 'ready'], [-.28, 'bumpLoad'], [0, 'bumpHit'], [.18, 'bumpThrough'], [.55, 'ready']],
  set: [[-.55, 'ready'], [-.24, 'setLoad'], [0, 'setHit'], [.16, 'setThrough'], [.55, 'ready']],
  serve: [[-.8, 'ready'], [-.38, 'toss'], [-.14, 'toss'], [0, 'serveHit'], [.2, 'serveThrough'], [.65, 'ready']],
  spike: [[-.82, 'ready'], [-.52, 'approach'], [-.32, 'takeoff', .55], [-.14, 'cock', 1.25], [0, 'spikeHit', 1.35], [.16, 'spikeThrough', .95], [.38, 'land'], [.75, 'ready']],
  block: [[-.5, 'ready'], [-.3, 'blockLoad'], [-.05, 'blockUp', .95], [.18, 'blockUp', .85], [.45, 'land'], [.75, 'ready']],
};

MOVES.fore = [[-.55, 'guard'], [-.2, 'foreLoad'], [0, 'foreHit'], [.17, 'foreThrough'], [.5, 'guard']];
MOVES.back = [[-.55, 'guard'], [-.2, 'backLoad'], [0, 'backHit'], [.17, 'backThrough'], [.5, 'guard']];
MOVES.bowl = [[-.95, 'hold'], [-.68, 'step'], [-.34, 'back'], [0, 'release'], [.28, 'finish'], [.8, 'finish'], [1.3, 'ready']];
const KEYS = ['handR', 'handL', 'footR', 'footL'];
const mix = (a, b, k) => a + (b - a) * k;
// the pose of a move at `t` seconds from contact (the ready pose when there is no move)
export function sample(name, t, idle = 'ready') {
  const track = MOVES[name] ?? [[0, idle]];
  let i = 0;
  while (i < track.length - 1 && t > track[i + 1][0]) i++;
  const [t0, a, ja = 0] = track[i], [t1, b, jb = 0] = track[Math.min(i + 1, track.length - 1)];
  let k = t1 > t0 ? Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) : 0;
  const whip = b.endsWith('Hit');                       // hits speed up into the ball, the rest ease
  k = whip ? k * k : k * k * (3 - 2 * k);
  const A = P[a], B = P[b];
  const out = { crouch: mix(A.crouch, B.crouch, k), pitch: mix(A.pitch, B.pitch, k), yaw: mix(A.yaw, B.yaw, k), jump: mix(ja, jb, k) };
  for (const key of KEYS) out[key] = A[key].map((v, n) => mix(v, B[key][n], k));
  return out;
}
export const length = name => MOVES[name].at(-1)[0];

// One player's body: follows the sampled pose smoothly and hands it to the skeleton, in world coordinates.
export function athlete(actor, idle = 'ready') {
  const v = () => new THREE.Vector3();
  const s = { forward: v(), right: v(), feet: [v(), v()], hand: v(), off: v(), fist: v(), elbows: [v(), v()], twist: 0, yaw: 0, crouch: .2, shift: 0, pitch: .3, roll: 0, weight: 0 };
  let now = sample(null, 0), clock = Math.random() * 6;
  return {
    s,
    get jump() { return now.jump; },
    // `stepping` 0..1 makes the feet shuffle while the body is carried sideways
    update(dt, name, t, busy, stepping = 0) {
      clock += dt;
      const want = sample(name, t, idle), ease = Math.min(1, dt * 24);
      for (const k of ['crouch', 'pitch', 'yaw', 'jump']) now[k] += (want[k] - now[k]) * ease;
      for (const k of KEYS) now[k] = now[k].map((x, i) => x + (want[k][i] - x) * ease);
      // running uses the running clip; the gesture fades in as they arrive
      s.weight += ((busy ? 0 : 1) - s.weight) * Math.min(1, dt * 11);
      const g = actor.group, ry = g.rotation.y, air = now.jump, size = g.scale.x;
      g.position.y = air;
      s.forward.set(Math.sin(ry), 0, Math.cos(ry));
      s.right.set(-Math.cos(ry), 0, Math.sin(ry));
      const bounce = air < .05 ? Math.sin(clock * 7) * .018 : 0;          // alive on their toes
      const place = (target, p, lift = 0) => target.copy(g.position).addScaledVector(s.right, p[0] * size).addScaledVector(s.forward, p[2] * size).setY(air + (p[1] + lift) * size);
      const lift = i => .02 + Math.max(0, Math.sin(clock * 17 + i * Math.PI)) * .16 * stepping;
      place(s.feet[0], now.footR, lift(0)); place(s.feet[1], now.footL, lift(1));
      place(s.hand, now.handR, -now.crouch * .35 + bounce); place(s.off, now.handL, -now.crouch * .35 + bounce);
      // elbows go out and down when the hands are low, out to the side when they are up
      [1, -1].forEach((side, i) => s.elbows[i].copy(s.right).multiplyScalar(side).addScaledVector(s.forward, -.25).setY(now[i ? 'handL' : 'handR'][1] > 1.5 ? -.1 : -1));
      s.crouch = (now.crouch + bounce) * size; s.pitch = now.pitch; s.yaw = now.yaw; s.roll = now.yaw * -.12;
      actor.avatar?.fence(s.weight > .02 ? s : null);
    },
  };
}
