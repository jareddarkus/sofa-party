import { box, cyl, ball, mesh, THREE } from '../stage.js';
import { prop } from '../props.js';
import { esc, clamp, scoreboard, nameTag } from './common.js';

const ARROWS = 5, RADIUS = 2, DIST = 22, H = 2.6;
export const ringScore = d => d > RADIUS ? 0 : 10 - Math.floor(d / RADIUS * 10 - 1e-9);

export default {
  create(ctx) {
    const players = ctx.players.map(p => ({ p, id: p.id, total: 0, shots: 0, last: [] }));
    let turn = 0, wind = 0, aim = null, flying = null, waiting = false, timer;
    ctx.stage.floor('#8cc66d', 90);
    const target = new THREE.Group();
    ['#f4f4f4', '#f4f4f4', '#3a3a44', '#3a3a44', '#4f8fe0', '#4f8fe0', '#ef6f6c', '#ef6f6c', '#f7d154', '#f7d154'].forEach((c, i) => {
      const ring = mesh(new THREE.CircleGeometry(RADIUS * (10 - i) / 10, 48), c, 0, 0, i * .004, { emissive: c, emissiveIntensity: .18 });
      target.add(ring);
    });
    target.position.set(0, H, -DIST);
    ctx.stage.add(target, box(RADIUS * 2.3, RADIUS * 2.3, .3, '#d9b375', 0, H, -DIST - .2), box(.3, H + 1.6, .3, '#8a6440', -1.8, (H + 1.6) / 2 - 1, -DIST - .5), box(.3, H + 1.6, .3, '#8a6440', 1.8, (H + 1.6) / 2 - 1, -DIST - .5));
    for (let i = 0; i < 12; i++) for (const x of [-1, 1]) ctx.stage.add(prop(`nature/tree_single_${i % 2 ? 'A' : 'B'}`, { at: [x * (7.4 + i % 3 * .7), 0, 2 - i * 2.4], h: 2.4 + i % 3 * .4 }), prop(`nature/rock_single_${'ABCDE'[i % 5]}`, { at: [x * (6 + i % 2), 0, .8 - i * 2.4], w: .7 }));
    const flag = ctx.stage.add(box(1.4, .6, .04, '#ef6f6c', 0, H + RADIUS + 1.2, -DIST));
    ctx.stage.add(cyl(.05, .05, 1.6, '#555', 0, H + RADIUS + .8, -DIST));
    const sight = new THREE.Group();
    sight.add(mesh(new THREE.TorusGeometry(.28, .05, 8, 24), '#222', 0, 0, 0), ball(.06, '#ef6f6c', 0, 0, 0));
    ctx.stage.add(sight);
    const arrows = new THREE.Group();
    ctx.stage.add(arrows);
    players.forEach((s, i) => {
      s.actor = ctx.stage.actor(s.p);
      s.seat = [(i % 2 ? 1 : -1) * (3 + Math.floor(i / 4)), 1 - Math.floor(i / 2) % 2 * 2];
      s.actor.place(s.seat[0], 0, s.seat[1], Math.PI);
      nameTag(ctx, s.actor);
    });
    const bow = mesh(new THREE.TorusGeometry(.6, .05, 8, 24, Math.PI), '#8a5a3c');
    bow.rotation.set(0, Math.PI / 2, -Math.PI / 2);
    ctx.stage.add(bow);
    const arrowMesh = color => { const g = new THREE.Group(); g.add(box(.05, .05, 1.1, '#e9d3a8', 0, 0, .5), box(.2, .02, .25, color, 0, 0, 1), box(.02, .2, .25, color, 0, 0, 1)); return g; };
    const wide = () => ctx.stage.camera([1.1, 3.4, 8.5], [0, 2.2, -DIST * .6]);

    const hud = (message = '') => ctx.hud(`${scoreboard(players.map(s => s.p), p => players.find(s => s.id === p.id).total)}
      <div class="bar"><span class="pill">💨 ${wind > 0 ? '→' : '←'} ${Math.abs(wind * 10).toFixed(0)} · Flecha ${Math.min(ARROWS, players[turn].shots + 1)}/${ARROWS}</span></div>
      <div class="panel low big">${esc(message || `Dispara ${players[turn].p.name}`)}</div>`);

    function turnStart() {
      const s = players[turn];
      wind = (ctx.rng() - .5) * 1.6;
      aim = [0, 0];
      waiting = true;
      flag.position.x = wind > 0 ? .7 : -.7;
      s.actor.walkTo(-.8, 2.4, 5, () => { s.actor.face(-.8, -30); s.actor.play('2H_Ranged_Aiming'); });
      wide();
      hud();
      players.forEach(o => ctx.view(o.id, o === s ? { k: 'aim', round: s.shots, title: '🏹 ¡Tu turno!', text: `Viento ${wind > 0 ? 'a la derecha →' : 'a la izquierda ←'}`, botEvery: 0, botDelay: 2,
        bot: rng => ({ shoot: { x: -wind * .28 + (rng() - .5) * .5, y: (rng() - .5) * .45, power: .8 + rng() * .2 } }) }
        : { k: 'msg', title: `Dispara ${s.p.name}`, text: 'Silencio…' }));
      ctx.buzz(s.id);
      ctx.cancel(timer);
      timer = ctx.wait(40, () => shoot({ x: 0, y: 0, power: .6 }));
    }

    function shoot(shot) {
      if (!waiting) return;
      waiting = false;
      ctx.cancel(timer);
      const s = players[turn], power = clamp(+shot.power || .5, .4, 1);
      const x = clamp(+shot.x || 0, -1, 1) * 2.8 + wind * (1.9 - power) + (ctx.rng() - .5) * .25;
      const y = H + clamp(+shot.y || 0, -1, 1) * 2.8 - (1 - power) * 2.6 + (ctx.rng() - .5) * .25;
      const g = arrowMesh(s.p.color);
      arrows.add(g);
      s.actor.play('2H_Ranged_Shoot', true, 1.5);
      flying = { g, from: new THREE.Vector3(-.5, 1.6, 1.6), to: new THREE.Vector3(x, y, -DIST + .05), t: 0, time: 1.25 - power * .4, s };
      ctx.sound('swish');
      ctx.view(s.id, { k: 'msg', title: '¡Flecha en el aire!' });
    }

    function land() {
      const { s, to } = flying;
      flying = null;
      const points = ringScore(Math.hypot(to.x, to.y - H));
      s.total += points;
      s.shots++;
      ctx.stage.fx.hit(to.x, to.y, to.z + .4, points >= 9 ? '#ffd23f' : '#ffffff', points >= 9 ? 1.2 : .6);
      if (points === 10) ctx.stage.fx.boom(to.x, to.y, to.z + .4, '#ffd23f', .35);
      ctx.sound(points >= 9 ? 'win' : points ? 'hit' : 'bad');
      if (points === 10) ctx.banner('¡DIANA! 🎯');
      s.actor.play(points >= 8 ? 'Cheer' : points ? 'Idle' : 'Sit_Floor_Idle', false, 2);
      ctx.view(s.id, { k: 'msg', title: `${points} puntos` });
      hud(`${s.p.name}: ${points} puntos`);
      ctx.wait(2.6, () => {
        s.actor.walkTo(s.seat[0], s.seat[1], 5);
        if (players.every(o => o.shots >= ARROWS)) {
          const best = Math.max(...players.map(o => o.total));
          return ctx.end({ winners: players.filter(o => o.total === best).map(o => o.id), scores: Object.fromEntries(players.map(o => [o.id, o.total])) });
        }
        do turn = (turn + 1) % players.length; while (players[turn].shots >= ARROWS);
        turnStart();
      });
    }

    turnStart();
    return {
      input(id, msg) {
        if (id !== players[turn].id || !waiting) return;
        if (Array.isArray(msg.aim)) aim = [clamp(+msg.aim[0] || 0, -1, 1), clamp(+msg.aim[1] || 0, -1, 1)];
        else if (msg.shoot) shoot(msg.shoot);
      },
      tick(dt) {
        const s = players[turn], g = s.actor.group.position;
        bow.position.set(g.x + .35, g.y + 1.3, g.z - .55);
        bow.visible = waiting;
        sight.visible = waiting;
        // the sight wobbles, so a perfect aim still takes a steady hand
        sight.position.set(aim[0] * 2.8 + Math.sin(ctx.time * 2.3) * .22, H + aim[1] * 2.8 + Math.sin(ctx.time * 3.1) * .18, -DIST + .3);
        if (!flying) return;
        flying.t = Math.min(1, flying.t + dt / flying.time);
        const k = flying.t, at = k => flying.from.clone().lerp(flying.to, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 1.2, 0));
        flying.g.position.copy(at(k));
        flying.g.lookAt(at(k - .02));
        const zoom = k > .35;
        ctx.stage.camera(zoom ? [1.6, H + 1, -DIST + 8] : [1.1, 3.4, 8.5], zoom ? [0, H, -DIST] : [0, 2.2, -DIST * .6]);
        if (k === 1) land();
      },
    };
  },
};
