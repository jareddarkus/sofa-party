import { box, cyl, ball, lathe, THREE } from '../stage.js';
import { score, progress } from '../rules/bowling.js';
import { esc, clamp } from './common.js';

const FRAMES = 5, HALF = 1.6, BALL_R = .34, PIN_R = .16, START = 6, DECK = -12;
const SPOTS = [];
for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) SPOTS.push([(i - row / 2) * .72, DECK - row * .62]);

export default {
  create(ctx) {
    const players = ctx.players.map(p => ({ p, id: p.id, rolls: [] }));
    let turn = 0, standing = SPOTS.map(() => true), rolling = null, timer, waiting = false, quiet = 0;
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
    const bowl = ctx.stage.add(ball(BALL_R, '#4f8fe0', 0, BALL_R, START));
    players.forEach((s, i) => {
      s.actor = ctx.stage.actor(s.p);
      s.seat = [(i % 2 ? 1 : -1) * (3.4 + Math.floor(i / 4)), 7.5 - Math.floor(i / 2) % 2 * 2.4];
      s.actor.place(s.seat[0], -.1, s.seat[1], Math.PI);
    });
    const camHome = () => ctx.stage.camera([0, 4.2, 12.5], [0, 0, -3]);

    function rack() {
      standing = SPOTS.map(() => true);
    }
    function place() {
      pins.forEach((pin, i) => {
        const [x, z] = SPOTS[i];
        Object.assign(pin, { x, z, vx: 0, vz: 0, down: false, fall: 0, axis: new THREE.Vector3(1, 0, 0) });
        pin.g.position.set(x, 0, z);
        pin.g.quaternion.identity();
        pin.g.visible = standing[i];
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
      s.actor.walkTo(-.75, START + .9, 5, () => s.actor.face(-.75, -20));
      camHome();
      hud();
      players.forEach(o => ctx.view(o.id, o === s
        ? { k: 'swing', hold: true, round: s.rolls.length, title: '🎳 ¡Te toca!', text: 'La fuerza y la dirección de tu gesto mandan.', botEvery: 0, botDelay: 1.5 }
        : { k: 'msg', title: `Lanza ${s.p.name}`, text: 'Prepárate.' }));
      ctx.buzz(s.id);
      ctx.cancel(timer);
      timer = ctx.wait(40, () => release({ power: .6, dir: ctx.rng() * .4 - .2, spin: 0 }));
    }

    function release(swing) {
      if (!waiting) return;
      waiting = false;
      ctx.cancel(timer);
      const s = players[turn], power = clamp(+swing.power || .5, .1, 1);
      s.actor.play('Throw', true, 1);
      const x = clamp((+swing.dir || 0) * .5, -.8, .8);
      ctx.wait(.35, () => {
        rolling = { x, z: START, vx: clamp(+swing.dir || 0, -1, 1) * .7 + (ctx.rng() - .5) * .2, vz: -(8 + power * 9), curve: clamp(+swing.spin || 0, -1, 1) * 2.2, gutter: false, time: 0 };
        quiet = 0;
        ctx.sound('swish');
        ctx.view(s.id, { k: 'msg', title: '¡Ahí va!' });
      });
    }

    function hitCircle(a, b, dist, ma, mb) {
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= dist || d === 0) return false;
      const nx = dx / d, nz = dz / d, rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      const push = (dist - d) / 2;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      if (rel <= 0) return false;
      const j = 1.75 * rel / (1 / ma + 1 / mb);
      a.vx -= j / ma * nx; a.vz -= j / ma * nz; b.vx += j / mb * nx; b.vz += j / mb * nz;
      return true;
    }
    let lastClack = 0;
    function physics(dt) {
      const b = rolling;
      if (!b.gutter) b.vx += b.curve * dt * (b.z < 0 ? 1 : .25);
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (!b.gutter && Math.abs(b.x) > HALF - BALL_R * .4 && b.z > DECK + .4) { b.gutter = true; b.x = Math.sign(b.x) * (HALF + .3); b.vx = 0; ctx.sound('bad'); }
      const live = pins.filter((p, i) => standing[i]);
      for (const pin of live) {
        if (!b.gutter && b.z > DECK - 3.4 && hitCircle(b, pin, BALL_R + PIN_R, 5, 1) && ctx.time - lastClack > .08) { lastClack = ctx.time; ctx.sound('pins'); }
      }
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++)
        if (hitCircle(live[i], live[j], PIN_R * 2 + (live[i].down || live[j].down ? .22 : 0), 1, 1)) live[j].vx += (ctx.rng() - .5) * .4;
      for (const pin of live) {
        pin.x += pin.vx * dt; pin.z += pin.vz * dt;
        pin.vx *= Math.exp(-dt * 2.2); pin.vz *= Math.exp(-dt * 2.2);
        const speed = Math.hypot(pin.vx, pin.vz);
        if (!pin.down && speed > .7) { pin.down = true; pin.axis.set(pin.vz, 0, -pin.vx).normalize(); }
      }
    }
    function settle() {
      const s = players[turn];
      let count = 0;
      pins.forEach((pin, i) => { if (standing[i] && pin.down) { standing[i] = false; count++; } });
      const before = progress(s.rolls, FRAMES);
      s.rolls.push(count);
      const all = standing.every(x => !x);
      const message = all && before.fresh ? '¡PLENO! 🎉' : all ? '¡Semipleno!' : count ? `${count} bolo${count > 1 ? 's' : ''}` : 'Ni uno…';
      if (all) { s.actor.play('Cheer', false, 2.5); ctx.sound('win'); ctx.banner(message); }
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
      input(id, msg) { if (id === players[turn].id && msg.swing) release(msg.swing); },
      tick(dt) {
        if (rolling) {
          rolling.time += dt;
          for (let i = 0; i < 4; i++) physics(dt / 4);
          bowl.position.set(rolling.x, rolling.gutter ? BALL_R - .15 : BALL_R, rolling.z);
          bowl.rotation.x -= dt * 14;
          if (rolling.z < DECK - 3.6) { rolling.vz = 0; rolling.vx = 0; rolling.curve = 0; bowl.visible = false; }
          else bowl.visible = true;
          if (rolling.z < -5) ctx.stage.camera([0, 4.6, -3.5], [0, 0, DECK - 1]);
          const moving = pins.some((p, i) => standing[i] && Math.hypot(p.vx, p.vz) > .15);
          if (rolling.z < DECK - 3.5 && !moving) quiet += dt;
          if (quiet > .8 || rolling.time > 8) { bowl.visible = true; settle(); }
        }
        pins.forEach((pin, i) => {
          if (!standing[i]) return;
          if (pin.down) pin.fall = Math.min(1, pin.fall + dt * 4);
          pin.g.position.set(pin.x, pin.fall * .14, pin.z);
          pin.g.quaternion.setFromAxisAngle(pin.axis, pin.fall * 1.5);
        });
      },
    };
  },
};
