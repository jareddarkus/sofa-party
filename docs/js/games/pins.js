// Ten-pin physics: every pin is a solid body with weight and spin that topples, slides and knocks others over.
import { THREE } from '../stage.js';

const V = () => new THREE.Vector3();
const COM = .3, G = 14, INV_MASS = 1, BALL_INV_MASS = 1 / 5;
const INV_I = new THREE.Vector3(1 / .05, 1 / .009, 1 / .05);
// the pin's shape: balls up its axis, plus a flat ring to stand on
const BALLS = [[.17, .165], [.36, .15], [.53, .08], [.69, .082]];
const BASE = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * .115, 0, Math.sin(i * Math.PI / 4) * .115]);

export function pinDeck({ half, deck }) {
  const pins = [];
  const floorAt = (x, z) => z < deck - 2.5 ? -1.2 : Math.abs(x) > half ? -.2 : 0;

  function make(x, z) {
    const pin = { pos: V().set(x, COM, z), q: new THREE.Quaternion(), v: V(), w: V(), awake: false, out: false, calm: 0 };
    pins.push(pin);
    return pin;
  }
  const point = (pin, x, y, z) => V().set(x, y - COM, z).applyQuaternion(pin.q);   // from the centre of weight
  const inv = pin => pin.q.clone().invert();
  const spin = (pin, torque) => torque.applyQuaternion(inv(pin)).multiply(INV_I).applyQuaternion(pin.q);
  const velocity = (body, r) => body.ball ? body.v.clone() : body.w.clone().cross(r).add(body.v);
  function weight(body, r, n) {                                  // how hard this point is to push along n
    if (body.ball) return BALL_INV_MASS * (n.x * n.x + n.z * n.z);
    return INV_MASS + spin(body, r.clone().cross(n)).cross(r).dot(n);
  }
  function push(body, r, impulse) {
    if (body.ball) { body.v.x += impulse.x * BALL_INV_MASS; body.v.z += impulse.z * BALL_INV_MASS; return; }
    body.v.addScaledVector(impulse, INV_MASS);
    body.w.add(spin(body, r.clone().cross(impulse)));
  }
  // one touching pair: bounce a little, rub a little, and come apart
  function contact(a, ra, b, rb, n, depth, bounce, rub) {
    const rel = velocity(a, ra); if (b) rel.sub(velocity(b, rb));
    const along = rel.dot(n);
    const w = weight(a, ra, n) + (b ? weight(b, rb, n) : 0);
    if (along < 0 && w > 0) {
      const j = -(1 + (along < -1 ? bounce : 0)) * along / w;
      const side = rel.clone().addScaledVector(n, -along), slide = side.length();
      push(a, ra, n.clone().multiplyScalar(j));
      if (b) push(b, rb, n.clone().multiplyScalar(-j));
      if (slide > 1e-4) {
        side.divideScalar(slide);
        const jt = Math.min(rub * j, slide / (weight(a, ra, side) + (b ? weight(b, rb, side) : 0) || 1));
        push(a, ra, side.clone().multiplyScalar(-jt));
        if (b) push(b, rb, side.clone().multiplyScalar(jt));
      }
    }
    const fix = Math.max(0, depth - .002) * .25;
    if (!a.ball) a.pos.addScaledVector(n, b && !b.ball ? fix / 2 : fix);
    if (b && !b.ball) b.pos.addScaledVector(n, -fix / 2);
  }

  const UP = V().set(0, 1, 0);
  function floor(pin) {
    const touch = (r, radius) => {
      const at = pin.pos.clone().add(r);
      const depth = floorAt(at.x, at.z) - (at.y - radius);
      if (depth > 0) contact(pin, r.clone().setY(r.y - radius), null, null, UP, depth, .25, .45);
    };
    for (const p of BASE) touch(point(pin, ...p), 0);
    for (const [y, radius] of BALLS) touch(point(pin, 0, y, 0), radius);
  }

  // ball: { x, z, vx, vz, y } is changed in place; returns how hard it struck
  function step(h, ball, ballRadius) {
    let knock = 0;
    for (const p of pins) if (p.awake && !p.out) { p.v.y -= G * h; p.w.multiplyScalar(Math.exp(-h * .6)); }
    const solid = ball && { ball: true, pos: V().set(ball.x, ball.y, ball.z), v: V().set(ball.vx, 0, ball.vz) };
    const centres = pins.map(p => p.out ? [] : BALLS.map(([y, radius]) => ({ r: point(p, 0, y, 0), radius })));
    for (let i = 0; i < pins.length; i++) {
      const a = pins[i];
      if (a.out) continue;
      if (solid && solid.pos.distanceTo(a.pos) < ballRadius + .6) for (const s of centres[i]) {
        const n = a.pos.clone().add(s.r).sub(solid.pos), d = n.length(), depth = ballRadius + s.radius - d;
        if (depth <= 0 || !d) continue;
        n.divideScalar(d);
        a.awake = true;
        knock = Math.max(knock, solid.v.clone().sub(a.v).dot(n));
        contact(a, s.r.clone().addScaledVector(n, -s.radius), solid, V(), n, depth, .55, .2);
      }
      for (let j = i + 1; j < pins.length; j++) {
        const b = pins[j];
        if (b.out || (!a.awake && !b.awake) || a.pos.distanceTo(b.pos) > 1.2) continue;
        for (const s of centres[i]) for (const t of centres[j]) {
          const n = a.pos.clone().add(s.r).sub(b.pos).sub(t.r), d = n.length(), depth = s.radius + t.radius - d;
          if (depth <= 0 || !d) continue;
          n.divideScalar(d);
          a.awake = b.awake = true;
          knock = Math.max(knock, velocity(b, t.r).sub(velocity(a, s.r)).dot(n) * .7);
          contact(a, s.r.clone().addScaledVector(n, -s.radius), b, t.r.clone().addScaledVector(n, t.radius), n, depth, .5, .25);
        }
      }
    }
    if (solid) { ball.vx = solid.v.x; ball.vz = solid.v.z; }
    for (const p of pins) {
      if (!p.awake || p.out) continue;
      floor(p);
      p.pos.addScaledVector(p.v, h);
      const rate = p.w.length();
      if (rate > 1e-5) p.q.premultiply(new THREE.Quaternion().setFromAxisAngle(p.w.clone().divideScalar(rate), rate * h)).normalize();
      // the side boards keep them in the alley
      const wall = half + .55;
      if (Math.abs(p.pos.x) > wall) { p.pos.x = Math.sign(p.pos.x) * wall; p.v.x *= -.4; }
      if (p.pos.y < -.7) p.out = true;
      // a pin barely moving settles down and stays put
      p.calm = p.v.lengthSq() < .02 && p.w.lengthSq() < .08 ? p.calm + h : 0;
      if (p.calm > .4) { p.awake = false; p.v.set(0, 0, 0); p.w.set(0, 0, 0); }
    }
    return knock;
  }

  return {
    pins, make, step,
    reset(pin, x, z) { pin.pos.set(x, COM, z); pin.q.identity(); pin.v.set(0, 0, 0); pin.w.set(0, 0, 0); pin.awake = pin.out = false; pin.calm = 0; },
    moving: () => pins.some(p => p.awake && !p.out && (p.v.lengthSq() > .05 || p.w.lengthSq() > .3)),
    down: pin => pin.out || pin.pos.y < .2 || V().set(0, 1, 0).applyQuaternion(pin.q).y < .75,
    // where the drawing of the pin goes: its base, not its centre of weight
    base: (pin, into) => into.set(0, -COM, 0).applyQuaternion(pin.q).add(pin.pos),
  };
}
