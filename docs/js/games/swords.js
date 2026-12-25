// Espadas: the phone is the sword. A duel on a pier over the water, each duellist with their own half of the screen.
// Steel and bodies are solid: a blade stops on whatever it meets. Knock the other one off, best of three.
import { box, cyl, ball, THREE } from '../stage.js';
import { clamp, esc } from './common.js';
import { bodyRig, capsules, simple } from '../colliders.js';

const GAP = 2.9, HALF = 5.2, PUSH = .75, WATER = -2.6, LIMIT = 45, ROUNDS = 2;   // no health: the room left behind you is your life
const FAST = 4.5, HURTS = 3.2, BLADE = 2.3, ROOT = .28, THICK = .06;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, k) => unit([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
const vec = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) && Math.hypot(...v) > .2;
const between = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));

// closest points of two segments
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vr = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
export function nearest(p1, q1, p2, q2) {
  va.subVectors(q1, p1); vb.subVectors(q2, p2); vr.subVectors(p1, p2);
  const a = va.lengthSq(), e = vb.lengthSq(), b = va.dot(vb), c = va.dot(vr), f = vb.dot(vr), d = a * e - b * b;
  let s = a > 1e-9 && d > 1e-9 ? clamp((b * f - c * e) / d, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-c / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - c) / a, 0, 1) : 0; }
  c1.copy(p1).addScaledVector(va, s); c2.copy(p2).addScaledVector(vb, t);
  return { distance: c1.distanceTo(c2), point: c2.clone().lerp(c1, .3) };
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

    // a tapered, bevelled blade that catches the light, with a crossguard and a wrapped grip
    const sword = color => {
      const g = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(-.085, 0); shape.lineTo(.085, 0); shape.lineTo(.068, 1.8); shape.lineTo(0, 2.08); shape.lineTo(-.068, 1.8); shape.closePath();
      const steel = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .02, bevelEnabled: true, bevelSize: .018, bevelThickness: .016, bevelSegments: 2 }),
        new THREE.MeshStandardMaterial({ color: '#e8eefc', metalness: .75, roughness: .22, emissive: color, emissiveIntensity: .06 }));
      steel.position.set(0, .26, -.01);
      steel.castShadow = true;
      g.add(steel, box(.03, 1.7, .065, color, 0, 1.12, 0), box(.6, .11, .17, color, 0, .22, 0), ball(.085, '#ffd36b', -.31, .22, 0), ball(.085, '#ffd36b', .31, .22, 0),
        cyl(.07, .065, .42, '#3b2a22', 0, -.02, 0, 12), ball(.11, color, 0, -.27, 0));
      for (let i = 0; i < 4; i++) g.add(cyl(.078, .078, .03, '#6b4a38', 0, -.16 + i * .09, 0, 12));
      g.userData.steel = steel.material;
      return g;
    };
    // the streak a swing leaves: a strip joining where the blade has just been
    const ribbon = color => {
      const n = 12, geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      geometry.setIndex([...Array(n - 1).keys()].flatMap(i => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]));
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      mesh.frustumCulled = false;
      stage.add(mesh);
      return { mesh, tint: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .5), points: [] };
    };

    const fighters = ctx.players.map(p => {
      const actor = stage.actor(p), blade = sword(p.color);
      stage.add(blade);
      actor.group.visible = blade.visible = false;
      actor.fx = null;                          // no reaction bubbles: they would cover half a window
      const pose = { forward: new THREE.Vector3(), right: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], hand: new THREE.Vector3(), fist: new THREE.Vector3(), twist: .6, yaw: 0, crouch: .12, shift: 0, pitch: 0, roll: 0 };
      const stars = [0, 1, 2].map(() => stage.add(ball(.09, '#ffd23f', 0, -9, 0, { emissive: '#ffb02e', emissiveIntensity: .8 })));
      return { p, id: p.id, actor, blade, pose, stars, trail: ribbon(p.color), rig: null, solid: [] };
    });

    const queue = ctx.shuffle(fighters), out = [];
    let duel = null, done = false, clock = 0;
    const drops = [];

    function splash(x, z) {
      for (let i = 0; i < 40; i++) {
        const m = stage.add(ball(.1 + ctx.rng() * .18, i % 3 ? '#bfefff' : '#ffffff', x, WATER, z));
        const a = ctx.rng() * 6.28, v = 1 + ctx.rng() * 3.5;
        drops.push({ m, vx: Math.cos(a) * v, vy: 4 + ctx.rng() * 7, vz: Math.sin(a) * v });
      }
    }

    const hud = (text = duel.note) => {
      duel.note = text;
      const name = f => `<span class="pill" style="border-color:${f.p.color}">${esc(f.p.name)} ${'●'.repeat(f.rounds)}${'○'.repeat(ROUNDS - f.rounds)}</span>`;
      ctx.hud(`<div class="bar">${name(duel.a)}<span class="pill">${Math.max(0, Math.ceil(duel.left))}</span>${name(duel.b)}</div>${text ? `<div class="panel low big">${esc(text)}</div>` : ''}`);
    };
    const say = (text, seconds = 1) => {
      hud(text);
      const mine = duel;
      ctx.cancel(mine.hush);
      mine.hush = ctx.wait(seconds, () => mine === duel && !mine.over && hud(''));
    };

    // where each one stands: `mid` slides along the pier as hits land
    const spot = f => duel.mid + f.side * GAP / 2;
    // the player's right, up and forward, in the world
    const world = (f, v) => new THREE.Vector3(v[0] * f.side, v[1], -v[2] * f.side);
    const other = f => f === duel.a ? duel.b : duel.a;

    function newRound() {
      Object.assign(duel, { mid: 0, view: 0, left: LIMIT, shown: LIMIT, ready: 2.2, over: false, freeze: 0, slow: 0, shake: 0 });
      for (const f of [duel.a, duel.b]) {
        Object.assign(f, { dir: unit([0, .75, .65]), want: unit([0, .75, .65]), flat: [0, 0, 1], speed: 0, recoil: 0, away: 9, on: null, flash: 0, cool: 0, stun: 0, attack: 0, hurt: 0, walk: 0, open: 0, charge: 0, fall: null, wet: false, bot: { next: .8 + ctx.rng(), move: null, send: 0 } });
        f.actor.group.rotation.set(0, 0, 0);
        f.actor.group.visible = f.blade.visible = true;
        f.at = spot(f);
        f.actor.place(0, 0, f.at, f.side > 0 ? Math.PI : 0);
        f.actor.play('Idle');
        f.actor.pose = 'fence';                       // the footwork is ours, not the walking clip
        f.pose.fist.set(0, 0, 0);
        f.trail.points.length = 0;
      }
      ctx.sound('bell');
      hud(`Ronda ${duel.a.rounds + duel.b.rounds + 1}`);
    }

    function nextDuel() {
      const a = queue.shift(), b = queue.shift();
      duel = { a, b, note: '' };
      for (const f of fighters) { f.actor.group.visible = f.blade.visible = false; f.trail.mesh.visible = false; f.stars.forEach(s => s.position.y = -9); }
      [a, b].forEach((f, i) => { f.side = i ? -1 : 1; f.rounds = 0; });      // +1 starts on the near end and looks towards -z
      newRound();
      for (const f of fighters) ctx.view(f.id, f === a || f === b
        ? { k: 'sword', title: '¡En guardia!', botEvery: 0 }
        : { k: 'msg', title: 'Ahora miras', text: 'Tu duelo llega enseguida.' });
    }

    // a new reading of where f's blade points, and how fast it is turning
    function feed(f, b, speed, flat) {
      if (!duel || duel.over || (f !== duel.a && f !== duel.b)) return;
      f.want = unit(b);
      if (vec(flat)) f.flat = unit(flat);
      f.speed = Math.max(f.speed, speed);
      // a fast swing is a lunge: the step in is what puts the other one within reach
      if (speed > FAST && f.attack <= 0 && f.stun <= 0 && duel.ready <= 0) { f.attack = .5; f.actor.feel('angry', .55); ctx.sound('swish'); }
    }

    // ---------- what is solid ----------
    const segment = (f, dir) => {
      const up = world(f, dir).normalize(), hand = f.pose.fist.lengthSq() ? f.pose.fist : f.pose.hand;
      return [hand.clone().addScaledVector(up, ROOT), hand.clone().addScaledVector(up, BLADE)];
    };
    // What the blade of f would be inside if it pointed `dir`, and how deep. `steel` = count the other blade too.
    function touching(f, dir, steel) {
      const o = other(f), [a, b] = segment(f, dir);
      let found = null;
      const add = (deep, what, point, part) => { if (deep > 0 && (!found || deep > found.deep)) found = { deep, what, point, part }; };
      if (steel) { const hit = nearest(a, b, ...segment(o, o.dir)); add(THICK * 2 + .02 - hit.distance, 'blade', hit.point); }
      for (const c of o.solid) { const hit = nearest(a, b, c.a, c.b); add(c.r + THICK - hit.distance, 'body', hit.point, c.part); }
      // their own head, chest and legs stop it too
      for (const c of f.solid) if (c.part !== 'armR') { const hit = nearest(a, b, c.a, c.b); add(c.r * .8 + THICK - hit.distance, 'self', hit.point); }
      if (b.y < .05 && Math.abs(b.z) < HALF) add(.05 - b.y, 'floor', b);
      return found;
    }
    // directions `angle` away from `dir`, all the way round
    function around(dir, angle) {
      const d = new THREE.Vector3(...dir), u = new THREE.Vector3(0, 1, 0).cross(d);
      if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
      u.normalize();
      const w = d.clone().cross(u);
      return Array.from({ length: 12 }, (_, i) => {
        const a = i / 12 * Math.PI * 2;
        const v = d.clone().multiplyScalar(Math.cos(angle)).addScaledVector(u, Math.sin(angle) * Math.cos(a)).addScaledVector(w, Math.sin(angle) * Math.sin(a));
        return [v.x, v.y, v.z];
      });
    }
    // Moves the blade towards `goal`, sliding over whatever is in the way and never through it.
    function swingTo(f, goal, steel) {
      let hit = touching(f, f.dir, steel);
      if (hit) {                                  // something moved into it: push it out the shortest way
        report(f, hit);
        for (let angle = .06; angle <= Math.PI && hit; angle += .09) {
          const free = around(f.dir, angle).filter(d => !touching(f, d, steel)).sort((a, b) => between(a, goal) - between(b, goal))[0];
          if (free) { f.dir = free; hit = null; }
        }
        return;
      }
      let left = between(f.dir, goal), blocked = false;
      for (let i = 0; i < 70 && left > .01; i++) {
        const step = Math.min(.05, left), next = mix(f.dir, goal, step / left);
        const stop = touching(f, next, steel);
        if (!stop) { f.dir = next; left -= step; continue; }
        if (!blocked) report(f, stop);
        blocked = true;
        const slide = around(f.dir, step).filter(d => between(d, goal) < left - step * .25 && !touching(f, d, steel)).sort((a, b) => between(a, goal) - between(b, goal))[0];
        if (!slide) break;
        f.dir = slide; left = between(f.dir, goal);
      }
      if (!blocked) { f.away += 1 / 60; if (f.away > .1) f.on = null; }
    }

    // the blade of f has arrived on something
    function report(f, hit) {
      const fresh = f.on !== hit.what;
      f.on = hit.what; f.away = 0;
      if (!fresh || duel.ready > 0 || duel.over) return;
      const o = other(f), p = hit.point;
      if (hit.what === 'blade') {
        if (Math.max(f.speed, o.speed) < 2.5) return;
        const [fast, still] = f.speed >= o.speed ? [f, o] : [o, f];
        stage.fx.hit(p.x, p.y, p.z, '#fff3b0', 1.3);
        stage.fx.hit(p.x, p.y, p.z, '#ffffff', .6);
        ctx.sound('clang'); ctx.buzz(f.id); ctx.buzz(o.id);
        duel.freeze = .08; duel.shake = .15;
        fast.recoil = .22; still.speed = 0;
        if (fast.stun > 0) return;
        fast.stun = .85; fast.hurt = .25; fast.speed = 0;      // the attack bounces off and leaves them dizzy
        still.open = 1.3; still.charge = Math.min(3, still.charge + 1);
        still.actor.feel('happy', .6); fast.actor.feel('dizzy', .85);
        say(still.charge === 3 ? '¡Espada cargada!' : '¡Bloqueo!', .8);
        return;
      }
      if (hit.what !== 'body' || f.speed < HURTS || f.stun > 0 || f.cool > 0 || o.fall) return;   // resting a blade on somebody is not a cut
      const counter = f.open > 0, special = f.charge >= 3, head = hit.part === 'head';
      const force = clamp(f.speed / 9, .65, 1.35) * (head ? 1.3 : hit.part === 'body' ? 1 : .75) * (counter ? 1.5 : 1) * (special ? 2 : 1);
      f.cool = .55; f.open = 0;
      if (special) f.charge = 0;
      stage.fx.hit(p.x, p.y, p.z, special ? '#ffd23f' : '#ff5a4f', 1.1 * force);
      stage.fx.hit(p.x, p.y, p.z, '#ffffff', .8);
      if (special || counter) stage.fx.boom(p.x, p.y, p.z, special ? '#ffd23f' : f.p.color, .35);
      duel.mid -= f.side * PUSH * force;                                  // forward for f is -z when f stands at +z
      duel.freeze = .09 + .05 * Math.min(2, force); duel.shake = .25 * Math.min(2, force);
      o.hurt = .6; o.stun = Math.max(o.stun, .3); o.flash = .22; o.recoil = .15;
      o.actor.feel('surprised', .9); f.actor.feel('happy', .6);
      ctx.sound('hit'); ctx.buzz(o.id); ctx.buzz(o.id);
      if (special || counter || head) say(special ? '¡Golpe especial!' : counter ? '¡Contraataque!' : '¡A la cabeza!', .9);
      if (Math.abs(spot(o)) > HALF) knockout(f, o);
    }

    function knockout(f, o) {
      duel.over = true;
      duel.slow = 1.1;                                      // the fall in slow motion
      f.rounds++;
      o.fall = { vy: 4.5, y: 0, z: spot(o), vz: o.side * 3.5 };
      for (const x of [f, o]) x.actor.avatar?.fence(null);
      o.actor.play('Jump_Idle');
      o.actor.feel('surprised', 3);
      f.actor.play('Cheer');
      f.blade.visible = false;
      o.stars.forEach(s => s.position.y = -9);
      ctx.sound('fall');
      ctx.sound('goal');
      ctx.buzz(o.id);
      const match = f.rounds >= ROUNDS;
      hud(match ? `¡Gana ${f.p.name}!` : `¡Ronda para ${f.p.name}!`);
      ctx.wait(3.2, () => {
        if (!match) return newRound();
        out.push(o);
        queue.push(f);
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

    // where the body goes this frame
    function stand(f, dt) {
      const g = f.actor.group, s = f.pose, shown = f.dir;
      f.attack -= dt; f.hurt -= dt; f.flash -= dt;
      // gliding to the new spot with quick little steps
      const was = f.at;
      if (!f.fall) f.at += (spot(f) - f.at) * Math.min(1, dt * 4.5);
      const moving = Math.min(1, Math.abs(f.at - was) / Math.max(dt, .001) / 1.2);
      f.walk += dt * (moving > .08 ? 17 : 5);
      if (!f.fall) g.position.set(f.flash > 0 ? Math.sin(f.flash * 90) * .12 : 0, 0, f.at);

      const lunge = f.attack > 0 ? Math.sin(Math.min(1, (.5 - f.attack) / .5) * Math.PI) : 0;
      const hurt = Math.max(0, Math.min(1, f.hurt / .5));
      const ease = Math.min(1, dt * 16), to = (k, v) => s[k] += (v - s[k]) * ease;
      const breathe = Math.sin(clock * 5 + f.side);
      to('twist', .6 - lunge * .25 + shown[0] * .25);
      to('crouch', .13 + breathe * .022 + lunge * .1 - hurt * .05 + Math.max(0, -shown[1]) * .1);
      to('yaw', -shown[0] * .85);
      to('shift', lunge * .3 - hurt * .26);
      to('pitch', .14 + lunge * .3 - hurt * .55 + shown[2] * .1 - shown[1] * .24);
      to('roll', shown[0] * .34 + Math.sin(f.walk * .5) * .03 + (f.stun > .3 ? Math.sin(clock * 11) * .18 : 0));

      s.forward.set(0, 0, -f.side); s.right.set(f.side, 0, 0);
      const step = Math.sin(f.walk), lift = moving > .08 ? .14 * moving : .012;
      const foot = (i, ahead, out, up) => s.feet[i].set(0, .02 + up, f.at).addScaledVector(s.forward, ahead).addScaledVector(s.right, out);
      // front foot lunges with the cut; the back one stays planted and takes the weight
      foot(0, .4 + lunge * .5 - hurt * .2 + step * moving * .12, .14, Math.max(0, step) * lift + (f.attack > .25 ? lunge * .12 : 0));
      foot(1, -.4 - hurt * .32 - step * moving * .12, -.24, Math.max(0, -step) * lift);
      s.hand.set(0, 1.02 + shown[1] * .34 - s.crouch, f.at)
        .addScaledVector(s.forward, .36 + shown[2] * .2 + lunge * .32 - hurt * .3)
        .addScaledVector(s.right, .3 + shown[0] * .42);
      if (!f.fall && !duel.over) f.actor.avatar?.fence(s);
      f.actor.avatar?.settle?.();
      const avatar = f.actor.avatar;
      f.rig ??= avatar ? bodyRig(avatar.group) : null;
      f.solid = f.rig ? capsules(f.rig, f.solid) : simple(f.at);
    }

    // then the steel: the calmer blade first, so a guard holds firm and the attack is what gets stopped
    function steel(dt) {
      const order = [duel.a, duel.b].sort((x, y) => x.speed - y.speed);
      order.forEach((f, i) => {
        f.recoil -= dt;
        const goal = f.recoil > 0 ? unit([f.dir[0], f.dir[1] + .35, f.dir[2] - .35]) : mix(f.dir, f.want, Math.min(1, dt * 60));
        if (f.fall || duel.over) f.dir = goal; else swingTo(f, goal, i === 1);
        f.speed *= Math.exp(-dt * 7);
      });
    }

    const basis = new THREE.Matrix4(), side = new THREE.Vector3();
    function dress(f, dt) {
      const s = f.pose, up = world(f, f.dir).normalize(), face = world(f, f.flat);
      face.addScaledVector(up, -face.dot(up));
      if (face.lengthSq() < 1e-4) face.set(1, 0, 0).addScaledVector(up, -up.x);
      face.normalize();
      side.crossVectors(up, face);
      f.blade.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, face));
      // in the fist (or, with no body to hold it, where the fist would be)
      f.blade.position.copy(s.fist.lengthSq() ? s.fist : s.hand);
      if (f.fall) f.blade.position.set(f.side * .45, 1.1 + f.fall.y, f.fall.z - f.side * .5);
      const charged = f.charge >= 3;
      f.blade.userData.steel.emissive.set(charged ? '#ffb000' : f.p.color);
      f.blade.userData.steel.emissiveIntensity = charged ? .9 + Math.sin(clock * 14) * .3 : .06 + f.charge * .08;
      if (charged && ctx.rng() < dt * 14) { const at = f.blade.position.clone().addScaledVector(up, .4 + ctx.rng() * 1.6); stage.fx.hit(at.x, at.y, at.z, '#ffd23f', .22); }
      f.open -= dt;
      // dizzy stars over the head of whoever was blocked
      const head = f.solid[0];
      f.stars.forEach((star, i) => {
        if (f.stun > .3 && !f.fall && head) star.position.set(head.a.x + Math.cos(clock * 8 + i * 2.1) * .55, head.a.y + head.r + .15, head.a.z + Math.sin(clock * 8 + i * 2.1) * .55);
        else star.position.y = -9;
      });
      // the streak
      const t = f.trail, fast = f.speed > 3.5 && f.blade.visible;
      t.points.unshift(fast ? segment(f, f.dir) : null);
      t.points.length = Math.min(t.points.length, 12);
      const position = t.mesh.geometry.attributes.position, colour = t.mesh.geometry.attributes.color;
      let last = segment(f, f.dir);
      for (let i = 0; i < 12; i++) {
        const seg = t.points[i], glow = seg ? (1 - i / 12) * .7 : 0;
        last = seg ?? last;
        position.setXYZ(i * 2, last[0].x, last[0].y, last[0].z);
        position.setXYZ(i * 2 + 1, last[1].x, last[1].y, last[1].z);
        colour.setXYZ(i * 2, 0, 0, 0);
        colour.setXYZ(i * 2 + 1, t.tint.r * glow, t.tint.g * glow, t.tint.b * glow);
      }
      position.needsUpdate = colour.needsUpdate = true;
      t.mesh.visible = f.blade.visible;
    }

    // one window behind each duellist, so their right is the screen's right
    function windows(dt = 0) {
      duel.view += (duel.mid - duel.view) * Math.min(1, dt * 1.6);      // trailing, so being pushed back shows
      duel.shake *= Math.exp(-dt * 9);
      const jolt = () => (Math.random() - .5) * duel.shake;
      const close = duel.slow > 0 ? .8 : 1;                              // the camera leans in on a knockout
      stage.split = [duel.a, duel.b].map((f, i) => ({
        rect: [i * .5, 0, .5, 1],
        eye: [f.side * 1.7 + jolt(), 3.5 * close + jolt(), duel.view + f.side * (GAP / 2 + 3.6) * close],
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
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy -= 18 * dt;
          d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
          if (d.m.position.y < WATER - .3) { stage.root.remove(d.m); drops.splice(i, 1); }
        }
        if (done) return;
        // the split second everything stops on contact is what makes a blow feel heavy
        if (duel.freeze > 0) { duel.freeze -= dt; windows(dt); return; }
        if (duel.slow > 0) { duel.slow -= dt; dt *= .35; }
        clock += dt;
        if (duel.ready > 0) { if ((duel.ready -= dt) <= 0) say('¡Ya!'); }
        else if (!duel.over) {
          duel.left -= dt;
          if (Math.ceil(duel.left) < duel.shown) { duel.shown = Math.ceil(duel.left); hud(); }
          // time up: whoever has been pushed further goes in the water
          if (duel.left <= 0) {
            const lead = duel.mid * -duel.a.side || (ctx.rng() < .5 ? 1 : -1);
            knockout(...(lead > 0 ? [duel.a, duel.b] : [duel.b, duel.a]));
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
          stand(f, dt);
        }
        steel(dt);
        for (const f of [duel.a, duel.b]) dress(f, dt);
        windows(dt);
      },
    };
  },
};
