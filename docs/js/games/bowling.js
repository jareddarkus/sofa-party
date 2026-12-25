import { box, cyl, ball, lathe, THREE } from '../stage.js';
import { score, progress } from '../rules/bowling.js';
import { esc, clamp } from './common.js';
import { pinDeck } from './pins.js';
import { athlete, length } from '../athlete.js';

const FRAMES = 5, HALF = 1.6, BALL_R = .34, PIN_R = .16, START = 6, DECK = -12;
const SPOTS = [];
for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) SPOTS.push([(i - row / 2) * .72, DECK - row * .62]);

export default {
  create(ctx) {
    const players = ctx.players.map(p => ({ p, id: p.id, rolls: [] }));
    let act = null, plan = { aim: 0, pos: 0 }, turn = 0, standing = SPOTS.map(() => true), rolling = null, timer, waiting = false, quiet = 0;
    ctx.stage.floor('#5b4a6e', 80, -.3);
    ctx.stage.add(box(HALF * 2, .2, 24, '#e0ac6d', 0, -.1, -4), box(HALF * 2 + 2, .1, 6, '#9a6b45', 0, -.12, 11));
    for (const x of [-1, 1]) ctx.stage.add(box(.7, .1, 24, '#3a3348', x * (HALF + .35), -.2, -4), box(.25, .5, 24, '#8d7bd6', x * (HALF + .85), .1, -4));
    ctx.stage.add(box(6, 2.6, .4, '#2f2942', 0, 1, DECK - 4));
    for (let i = -2; i <= 2; i++) ctx.stage.add(cyl(.09, .09, .02, '#8a5a3c', i * .5, .01, -1, 3));
    const pins = SPOTS.map(() => {
      const g = new THREE.Group();
      g.add(lathe([[0, 0], [.11, 0], [.17, .22], [.15, .36], [.07, .5], [.1, .66], [.07, .76], [0, .78]], '#fbf7ee'), cyl(.085, .085, .06, '#e0524f', 0, .52, 0, 16));
      return { g: ctx.stage.add(g) };
    });
    const sim = pinDeck({ half: HALF, deck: DECK });
    pins.forEach((pin, i) => pin.body = sim.make(...SPOTS[i]));
    const bowl = ctx.stage.add(ball(BALL_R, '#4f8fe0', 0, BALL_R, START));
    for (const [x, y, z] of [[-.3, .9, .3], [.3, .9, .3], [0, .75, .66]]) {          // finger holes, so you see it roll
      const n = new THREE.Vector3(x, y, z).normalize().multiplyScalar(BALL_R * .96);
      bowl.add(ball(BALL_R * .13, '#1d2433', n.x, n.y, n.z));
    }
    players.forEach((s, i) => {
      s.actor = ctx.stage.actor(s.p);
      s.seat = [(i % 2 ? 1 : -1) * (3.4 + Math.floor(i / 4)), 7.5 - Math.floor(i / 2) % 2 * 2.4];
      s.actor.place(s.seat[0], -.1, s.seat[1], Math.PI);
      s.body = athlete(s.actor, 'hold');
    });
    // the arrow on the lane: where the ball will head
    const arrow = new THREE.Group();
    for (let i = 0; i < 9; i++) arrow.add(ball(.09 - i * .004, '#ffffff', 0, 0, -i * .75));
    const tip = cyl(0, .26, .6, '#ffd23f', 0, 0, -9 * .75 - .15, 12);
    tip.rotation.x = -Math.PI / 2;
    arrow.add(tip);
    ctx.stage.add(arrow);
    // across the lane: where the bowler stands, and the spot among the pins being aimed at
    const from = () => plan.pos * 1.05, to = () => plan.aim * HALF * 1.1;
    // one unbroken move: from behind the bowler, along the lane with the ball, stopping short of the pins
    ctx.stage.calm(2.4);
    const camAt = k => ctx.stage.camera([0, 4.2 + .4 * k, 12.5 - 16 * k], [0, 0, -3 - 10 * k]);
    const camHome = () => camAt(0);

    function rack() {
      standing = SPOTS.map(() => true);
    }
    function place() {
      pins.forEach((pin, i) => {
        sim.reset(pin.body, ...SPOTS[i]);
        pin.body.out = !standing[i];
        pin.g.visible = standing[i];
      });
      draw();
    }
    function draw() {
      pins.forEach((pin, i) => {
        if (!standing[i]) return;
        sim.base(pin.body, pin.g.position);
        pin.g.quaternion.copy(pin.body.q);
        pin.g.visible = pin.body.pos.y > -.6;
      });
    }

    function hud(message = '') {
      const rows = players.map((s, i) => {
        const marks = s.rolls.map((r, k) => r === 10 ? 'X' : r === 0 ? '–' : String(r)).join(' ');
        return `<tr style="${i === turn ? 'background:#fff1b8' : ''}"><td style="color:${s.p.color};font-weight:900;text-align:left">${esc(s.p.name)}</td><td style="letter-spacing:.1em">${marks}</td><td><b>${score(s.rolls, FRAMES)}</b></td></tr>`;
      }).join('');
      const s = players[turn], at = progress(s.rolls, FRAMES);
      ctx.hud(`<div class="panel" style="left:1em;top:1em;transform:none"><table style="border-spacing:.6em .1em">${rows}</table></div>
        <div class="panel low"><div class="big">${esc(message || `Lanza ${s.p.name}`)}</div><div>Tanda ${at.frame + 1}/${FRAMES}</div></div>`);
    }

    function turnStart() {
      const s = players[turn];
      if (progress(s.rolls, FRAMES).fresh) rack();
      place();
      rolling = null;
      waiting = true;
      bowl.position.set(0, BALL_R, START);
      bowl.material = bowl.material.clone();
      bowl.material.color.set(s.p.color);
      plan = { aim: 0, pos: 0 }; act = null;
      s.actor.walkTo(-.45, START + 1.5, 5, () => s.actor.face(-.45, -20));
      camHome();
      hud();
      players.forEach(o => ctx.view(o.id, o === s
        ? { k: 'bowl', round: s.rolls.length, title: '🎳 ¡Te toca!', botEvery: 0, botDelay: 1.5,
          bot: () => ({ swing: { aim: ctx.rng() * .7 - .35, pos: ctx.rng() * .6 - .3, power: .4 + ctx.rng() * .5, spin: 0 } }) }
        : { k: 'msg', title: `Lanza ${s.p.name}`, text: 'Prepárate.' }));
      ctx.buzz(s.id);
      ctx.cancel(timer);
      timer = ctx.wait(60, () => release({ power: .6 }));
    }

    function release(swing) {
      if (!waiting) return;
      waiting = false;
      ctx.cancel(timer);
      const s = players[turn], power = clamp(+swing.power || .5, .1, 1);
      aimAt(swing);
      act = { name: 'bowl', at: ctx.time + .95 };              // steps, backswing, and the ball leaves at the bottom of the swing
      ctx.view(s.id, { k: 'msg', title: '¡Ahí va!' });
      ctx.wait(.95, () => {
        const x = from(), vz = 8 + power * 9;
        // no luck involved: it travels to the spot aimed at, plus whatever hook was given
        rolling = { x, z: START, vx: (to() - x) / ((START - DECK) / vz), vz: -vz, curve: clamp(+swing.spin || 0, -1, 1) * 2.2, gutter: false, time: 0 };
        quiet = 0;
        ctx.sound('swish');
      });
    }

    function aimAt(v) {
      if (v.aim != null) plan.aim = clamp(+v.aim || 0, -1, 1);
      if (v.pos != null) plan.pos = clamp(+v.pos || 0, -1, 1);
    }

    let lastClack = 0;
    function physics(dt) {
      const b = rolling;
      if (!b.gutter) b.vx += b.curve * dt * (b.z < 0 ? 1 : .25);
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (!b.gutter && Math.abs(b.x) > HALF - BALL_R * .4 && b.z > DECK + .4) { b.gutter = true; b.x = Math.sign(b.x) * (HALF + .3); b.vx = 0; ctx.sound('bad'); }
      b.y = b.gutter ? BALL_R - .15 : BALL_R;
      const knock = sim.step(dt, b.z < DECK - 3.4 ? null : b, BALL_R);
      if (knock > 1.2 && ctx.time - lastClack > .08) { lastClack = ctx.time; ctx.stage.fx.hit(b.x, 1, b.z, '#ffffff', Math.min(1, knock / 6)); ctx.sound('pins'); }
    }
    function settle() {
      const s = players[turn];
      let count = 0;
      pins.forEach((pin, i) => { if (standing[i] && sim.down(pin.body)) { standing[i] = false; count++; } });
      const before = progress(s.rolls, FRAMES);
      s.rolls.push(count);
      const all = standing.every(x => !x);
      const message = all && before.fresh ? '¡PLENO! 🎉' : all ? '¡Semipleno!' : count ? `${count} bolo${count > 1 ? 's' : ''}` : 'Ni uno…';
      act = null; s.actor.avatar?.fence(null);
      if (all) { s.actor.play('Cheer', false, 2.5); ctx.stage.fx.boom(0, 1.5, DECK - 1.5, '#ffd23f', .6); ctx.sound('win'); ctx.banner(message); }
      else if (!count) s.actor.play('Sit_Floor_Idle', false, 2);
      rolling = null;
      hud(`${s.p.name}: ${message}`);
      ctx.wait(2.5, () => {
        const at = progress(s.rolls, FRAMES);
        if (all && !at.done) rack();
        if (at.done || at.ball === 0) {
          s.actor.walkTo(s.seat[0], s.seat[1], 5);
          if (players.every(o => progress(o.rolls, FRAMES).done)) return finish();
          do turn = (turn + 1) % players.length; while (progress(players[turn].rolls, FRAMES).done);
        }
        turnStart();
      });
    }
    function finish() {
      const best = Math.max(...players.map(s => score(s.rolls, FRAMES)));
      ctx.end({ winners: players.filter(s => score(s.rolls, FRAMES) === best).map(s => s.id), scores: Object.fromEntries(players.map(s => [s.id, score(s.rolls, FRAMES)])) });
    }

    turnStart();
    return {
      input(id, msg) {
        if (id !== players[turn].id) return;
        if (msg.set && waiting) aimAt(msg.set);
        if (msg.swing) release(msg.swing);
      },
      tick(dt) {
        const s = players[turn], g = s.actor.group, arrived = !s.actor.target;
        arrow.visible = waiting;
        if (waiting || act) {
          const t = act ? ctx.time - act.at : 0;
          if (arrived) {
            // sideways to the chosen spot, then the approach carries them to the line
            const k = act ? clamp((t + .95) / .95, 0, 1) : 0;
            g.position.x += (from() - .42 - g.position.x) * Math.min(1, dt * 9);
            g.position.z = START + 1.5 - k * k * (3 - 2 * k) * 1.25;
            g.rotation.y = Math.PI;
          }
          s.body.update(dt, act?.name, t, !arrived, act && t < -.34 ? 1 : 0);
          if (arrived && (waiting || (act && t < 0))) {
            const hand = s.body.s.fist.lengthSq() ? s.body.s.fist : s.body.s.hand;
            bowl.position.set(hand.x, Math.max(BALL_R, hand.y - .12), hand.z);
          }
          if (waiting) {
            arrow.position.set(from(), .06, START - 1);
            arrow.rotation.y = Math.atan2(from() - to(), START - DECK);
          }
          if (act && t > length('bowl')) { act = null; s.actor.avatar?.fence(null); }
        }
        if (rolling) {
          rolling.time += dt;
          const n = Math.max(1, Math.ceil(dt / .006));
          for (let i = 0; i < n; i++) physics(dt / n);
          bowl.position.set(rolling.x, rolling.y, rolling.z);
          bowl.rotation.x += rolling.vz * dt / BALL_R;
          bowl.rotation.z -= rolling.vx * dt / BALL_R;
          if (rolling.z < DECK - 3.6) { rolling.vz = 0; rolling.vx = 0; rolling.curve = 0; bowl.visible = false; }
          else bowl.visible = true;
          const gone = clamp((START - 2 - rolling.z) / 14, 0, 1);
          camAt(gone * gone * (3 - 2 * gone));
          if (rolling.z < DECK - 3.5 && !sim.moving()) quiet += dt;
          draw();
          if (quiet > .8 || rolling.time > 8) { bowl.visible = true; settle(); }
        }
      },
    };
  },
};
