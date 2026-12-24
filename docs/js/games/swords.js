// Espadas: the phone is the sword. A duel on a pier over the water, each duellist with their own half of the screen.
// Cut to push the other one back; a blade held across the cut stops it and leaves the attacker open.
import { box, cyl, ball, THREE } from '../stage.js';
import { clamp, esc } from './common.js';

const GAP = 2.9, HALF = 5.2, PUSH = .8, WATER = -2.6, LIMIT = 60;          // five good hits put somebody in
const FAST = 4.5, SLOW = 2.5, CUT = .75;          // rad/s to start a cut, to end it, and how far it must travel

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, k) => unit([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
const vec = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) && Math.hypot(...v) > .2;

// The blade stops a cut when, seen from in front, it lies across the cut's path.
export function blocks(guard, cut) {
  const gx = -guard[0], gy = guard[1];            // the two face each other, so left and right swap
  const g = Math.hypot(gx, gy), c = Math.hypot(cut[0], cut[1]);
  if (g < .5) return false;                       // pointing at the other one covers nothing
  if (c < .2) return true;
  return Math.abs(gx * cut[0] + gy * cut[1]) / (g * c) < .68;
}

export default {
  create(ctx) {
    const stage = ctx.stage;
    stage.floor('#3fa9d6', 90, WATER);
    stage.sky = '#9fd8f5';
    for (let z = -HALF; z < HALF; z += .8) stage.add(box(3.4, .3, .74, (Math.round((z + HALF) / .8) % 2) ? '#c89565' : '#b9824f', 0, -.15, z + .4));
    for (const x of [-1.5, 1.5]) for (const z of [-HALF + .4, 0, HALF - .4]) stage.add(cyl(.22, .28, 3, '#7a5232', x, -1.6, z, 12));
    for (const end of [-1, 1]) stage.add(box(3.4, .06, .35, '#e2483d', 0, .03, end * (HALF - .18)));
    stage.camera([11, 6, 0], [0, 0, 0], true);

    const sword = color => {
      const g = new THREE.Group();
      g.add(box(.16, 2, .05, '#f4f7ff', 0, 1.25, 0), box(.06, 2, .07, color, 0, 1.25, 0), ball(.09, '#f4f7ff', 0, 2.27, 0),
        box(.56, .12, .16, color, 0, .22, 0), cyl(.075, .075, .42, '#3b2a22', 0, 0, 0, 10), ball(.11, color, 0, -.24, 0));
      return g;
    };
    const fighters = ctx.players.map(p => {
      const actor = stage.actor(p), blade = sword(p.color);
      stage.add(blade);
      actor.group.visible = blade.visible = false;
      actor.fx = null;                          // no reaction bubbles: they would cover half a window
      const pose = { forward: new THREE.Vector3(), right: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], hand: new THREE.Vector3(), fist: new THREE.Vector3(), twist: .6, yaw: 0, crouch: .12, shift: 0, pitch: 0, roll: 0 };
      return { p, id: p.id, actor, blade, pose };
    });

    const queue = ctx.shuffle(fighters), out = [];
    let duel = null, done = false;
    const drops = [];

    function splash(x, z) {
      for (let i = 0; i < 28; i++) {
        const m = stage.add(ball(.1 + ctx.rng() * .16, i % 3 ? '#bfefff' : '#ffffff', x, WATER, z));
        const a = ctx.rng() * 6.28, v = 1 + ctx.rng() * 3;
        drops.push({ m, vx: Math.cos(a) * v, vy: 4 + ctx.rng() * 6, vz: Math.sin(a) * v });
      }
    }

    const hud = text => {
      // the dots are the steps left before the water: one less with every hit
      const steps = f => Math.max(0, Math.ceil((HALF - f.side * spot(f) + .001) / PUSH));
      const name = f => `<span class="pill" style="border-color:${f.p.color}">${esc(f.p.name)} <b style="color:${f.p.color};letter-spacing:2px">${'●'.repeat(steps(f))}</b></span>`;
      ctx.hud(`<div class="bar">${name(duel.a)}<span class="pill">${duel.left > 0 ? Math.ceil(duel.left) : 0}</span>${name(duel.b)}</div>${text ? `<div class="panel low big">${esc(text)}</div>` : ''}`);
    };

    // where each one stands: `mid` slides along the pier as hits land
    const spot = f => duel.mid + f.side * GAP / 2;
    // the player's right, up and forward, in the world
    const world = (f, v) => new THREE.Vector3(v[0] * f.side, v[1], -v[2] * f.side);

    function nextDuel() {
      const a = queue.shift(), b = queue.shift();
      duel = { a, b, mid: 0, view: 0, left: LIMIT, ready: 2.5, over: false, shown: LIMIT };
      for (const f of fighters) f.actor.group.visible = f.blade.visible = f === a || f === b;
      [a, b].forEach((f, i) => {
        f.side = i ? -1 : 1;                      // +1 starts on the near end and looks towards -z
        Object.assign(f, { dir: unit([0, .75, .65]), want: unit([0, .75, .65]), flat: [0, 0, 1], cutting: null, cool: 0, stun: 0, attack: 0, hurt: 0, walk: 0, at: 0, fall: null, wet: false, bot: { next: 1 + ctx.rng() * 1.5, move: null, send: 0 } });
        f.actor.group.rotation.set(0, 0, 0);
        f.at = spot(f);
        f.actor.place(0, 0, f.at, f.side > 0 ? Math.PI : 0);
        f.actor.play('Idle');
        f.actor.pose = 'fence';                       // the footwork is ours, not the walking clip
        f.pose.fist.set(0, 0, 0);
      });
      for (const f of fighters) ctx.view(f.id, f === a || f === b
        ? { k: 'sword', title: '¡En guardia!', botEvery: 0 }
        : { k: 'msg', title: 'Ahora miras', text: 'Tu duelo llega enseguida.' });
      hud(`${a.p.name} contra ${b.p.name}`);
    }

    const other = f => f === duel.a ? duel.b : duel.a;

    // a new reading of where f's blade points, and how fast it is turning
    function feed(f, b, speed, flat) {
      if (!duel || duel.over || (f !== duel.a && f !== duel.b)) return;
      const before = f.want, now = unit(b);
      f.want = now;
      if (vec(flat)) f.flat = unit(flat);
      if (duel.ready > 0 || f.stun > 0) { f.cutting = null; return; }
      if (speed < SLOW) { f.cutting = null; return; }
      if (!f.cutting && speed > FAST && f.cool <= 0) f.cutting = { from: before, ahead: before[2], t: 0 };
      const c = f.cutting;
      if (!c) return;
      c.ahead = Math.max(c.ahead, now[2]);
      const travelled = Math.acos(clamp(dot(c.from, now), -1, 1));
      const windUp = now[2] < c.from[2] - .35 && now[2] < .3;      // pulling the sword back is not a cut
      if (travelled > CUT && c.ahead > .3 && !windUp) strike(f, [now[0] - c.from[0], now[1] - c.from[1]]);
    }

    function strike(f, cut) {
      const o = other(f);
      f.cutting = null;
      f.cool = .5;
      f.attack = .5;
      f.actor.feel('angry', .55);
      ctx.sound('swish');
      const at = duel.mid;
      if (o.stun <= 0 && blocks(o.want, cut)) {
        f.stun = .9;                               // the sword bounces off and the way is open
        f.hurt = .5;
        o.actor.feel('happy', .7);
        stage.fx.hit(0, 1.7, at);
        ctx.sound('clang');
        ctx.buzz(f.id); ctx.buzz(o.id);
        return;
      }
      duel.mid -= f.side * PUSH;                   // forward for f is -z when f stands at +z
      hud('');
      o.hurt = .6;
      o.actor.feel('surprised', .9);
      o.stun = Math.max(o.stun, .25);
      stage.fx.hit(0, 1.3, spot(o));
      ctx.sound('hit');
      ctx.buzz(o.id);
      if (Math.abs(spot(o)) > HALF) win(f, o);
    }

    function win(f, o) {
      duel.over = true;
      out.push(o);
      o.fall = { vy: 4, y: 0, z: spot(o), vz: o.side * 3.5 };
      for (const x of [f, o]) x.actor.avatar?.fence(null);
      o.actor.play('Jump_Idle');
      o.actor.feel('surprised', 3);
      f.actor.play('Cheer');
      f.blade.visible = false;
      ctx.sound('fall');
      ctx.sound('goal');
      ctx.buzz(o.id);
      hud(`¡Gana ${f.p.name}!`);
      queue.push(f);
      ctx.wait(3.2, () => {
        if (queue.length > 1) return nextDuel();
        done = true;
        const order = [queue[0], ...out.slice().reverse()];
        ctx.end({ winners: [order[0].id], scores: Object.fromEntries(order.map((f, i) => [f.id, order.length - 1 - i])), ranking: order.map(f => f.id) });
      });
    }

    // bots hold a guard, now and then cut, and sometimes see a cut coming
    const GUARDS = [[-.9, .15, .4], [.9, .15, .4], [-.55, .75, .35], [.55, .75, .35], [0, .75, .65]].map(unit);
    const CUTS = [[[0, 1, -.2], [0, -.5, .85]], [[1, .2, .1], [-1, -.1, .3]], [[-1, .2, .1], [1, -.1, .3]], [[.8, .7, 0], [-.7, -.5, .5]]].map(c => c.map(unit));
    function botThink(f, dt) {
      const b = f.bot;
      b.send -= dt; b.next -= dt;
      if (!b.move && b.next <= 0) {
        const attack = ctx.rng() < .65;
        b.move = attack ? { t: -.3, cut: CUTS[ctx.rand(CUTS.length)] } : { t: 0, guard: GUARDS[ctx.rand(GUARDS.length)] };
        b.next = .9 + ctx.rng() * 1.3;
      }
      if (b.send > 0) return;
      b.send = .05;
      let aim = f.want, speed = 1;
      const m = b.move;
      if (m?.cut) {
        m.t += .05;
        if (m.t < 0) aim = mix(f.want, m.cut[0], .5);
        else {
          aim = mix(m.cut[0], m.cut[1], Math.min(1, m.t / .2));
          speed = 9;
          if (m.t >= .25) { b.move = null; speed = 1; }
        }
      } else if (m?.guard) { aim = mix(f.want, m.guard, .45); if (dot(aim, m.guard) > .97) b.move = null; }
      feed(f, aim, speed);
    }

    const basis = new THREE.Matrix4(), side = new THREE.Vector3();
    let clock = 0;
    function place(f, dt) {
      const g = f.actor.group, s = f.pose;
      f.attack -= dt; f.hurt -= dt;
      f.dir = mix(f.dir, f.want, Math.min(1, dt * 28));
      let shown = f.dir;
      if (f.stun > .45) shown = mix(f.dir, [f.dir[0], .9, -.5], .7);      // knocked back
      // gliding to the new spot with quick little steps
      const was = f.at;
      if (!f.fall) f.at += (spot(f) - f.at) * Math.min(1, dt * 4.5);
      const moving = Math.min(1, Math.abs(f.at - was) / Math.max(dt, .001) / 1.2);
      f.walk += dt * (moving > .08 ? 17 : 5);
      if (!f.fall) g.position.set(0, 0, f.at);

      const lunge = f.attack > 0 ? Math.sin(Math.min(1, (.5 - f.attack) / .5) * Math.PI) : 0;
      const hurt = Math.max(0, Math.min(1, f.hurt / .5));
      const ease = Math.min(1, dt * 16), to = (k, v) => s[k] += (v - s[k]) * ease;
      const breathe = Math.sin(clock * 5 + f.side);
      to('twist', .6 - lunge * .25 + shown[0] * .25);
      to('crouch', .13 + breathe * .022 + lunge * .1 - hurt * .05 + Math.max(0, -shown[1]) * .1);
      to('yaw', -shown[0] * .85);
      to('shift', lunge * .3 - hurt * .26);
      to('pitch', .14 + lunge * .34 - hurt * .55 + shown[2] * .1 - shown[1] * .28);
      to('roll', shown[0] * .34 + Math.sin(f.walk * .5) * .03);

      s.forward.set(0, 0, -f.side); s.right.set(f.side, 0, 0);
      const step = Math.sin(f.walk), lift = moving > .08 ? .14 * moving : .012;
      const foot = (i, ahead, out, up) => s.feet[i].set(0, .02 + up, f.at).addScaledVector(s.forward, ahead).addScaledVector(s.right, out);
      // front foot lunges with the cut; the back one stays planted and takes the weight
      foot(0, .4 + lunge * .55 - hurt * .2 + step * moving * .12, .14, Math.max(0, step) * lift + (f.attack > .25 ? lunge * .12 : 0));
      foot(1, -.4 - hurt * .32 - step * moving * .12, -.24, Math.max(0, -step) * lift);
      s.hand.set(0, 1.02 + shown[1] * .34 - s.crouch, f.at)
        .addScaledVector(s.forward, .38 + shown[2] * .22 + lunge * .4 - hurt * .3)
        .addScaledVector(s.right, .24 + shown[0] * .42);
      if (!f.fall && !duel.over) f.actor.avatar?.fence(s);

      const up = world(f, shown).normalize(), face = world(f, f.flat);
      face.addScaledVector(up, -face.dot(up));
      if (face.lengthSq() < 1e-4) face.set(1, 0, 0).addScaledVector(up, -up.x);
      face.normalize();
      side.crossVectors(up, face);
      f.blade.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, face));
      // in the fist (or, with no body to hold it, where the fist would be)
      if (s.fist.lengthSq()) f.blade.position.copy(s.fist).addScaledVector(up, .06);
      else f.blade.position.copy(s.hand);
      if (f.fall) f.blade.position.set(f.side * .45, 1.1 + f.fall.y, f.fall.z - f.side * .5);
    }

    // one window behind each duellist, so their right is the screen's right
    function windows(dt = 0) {
      duel.view += (duel.mid - duel.view) * Math.min(1, dt * 1.6);      // trailing, so being pushed back shows
      stage.split = [duel.a, duel.b].map((f, i) => ({
        rect: [i * .5, 0, .5, 1],
        eye: [f.side * 1.7, 3.5, duel.view + f.side * (GAP / 2 + 3.6)],
        look: [f.side * .15, 1.15, duel.view - f.side * GAP / 2],
      }));
    }

    nextDuel();
    windows();

    return {
      input(id, msg) {
        const f = fighters.find(f => f.id === id);
        if (f && !done && vec(msg.b)) feed(f, msg.b, clamp(+msg.s || 0, 0, 40), msg.n);
      },
      tick(dt) {
        clock += dt;
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy -= 18 * dt;
          d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
          if (d.m.position.y < WATER - .3) { stage.root.remove(d.m); drops.splice(i, 1); }
        }
        if (done) return;
        if (duel.ready > 0) { if ((duel.ready -= dt) <= 0) { hud('¡Ya!'); ctx.sound('bell'); ctx.wait(1, () => !duel.over && hud('')); } }
        else if (!duel.over) {
          duel.left -= dt;
          if (Math.ceil(duel.left) < duel.shown) { duel.shown = Math.ceil(duel.left); hud(''); }
          // time up: whoever has been pushed further goes in the water
          if (duel.left <= 0) {
            const lead = duel.mid * -duel.a.side || (ctx.rng() < .5 ? 1 : -1);
            const [f, o] = lead > 0 ? [duel.a, duel.b] : [duel.b, duel.a];
            win(f, o);
          }
        }
        for (const f of [duel.a, duel.b]) {
          f.cool -= dt; f.stun -= dt;
          if (f.p.bot && duel.ready <= 0 && !duel.over && f.stun <= 0) botThink(f, dt);
          if (f.fall && !f.wet) {
            const a = f.fall, g = f.actor.group;
            a.vy -= 14 * dt; a.y += a.vy * dt; a.z += a.vz * dt;
            g.position.set(0, a.y, a.z);
            g.rotation.x -= dt * 3;
            if (a.y < WATER) { f.wet = true; g.visible = f.blade.visible = false; g.rotation.x = 0; splash(0, a.z); ctx.sound('pop'); }
          }
          place(f, dt);
        }
        windows(dt);
      },
    };
  },
};
