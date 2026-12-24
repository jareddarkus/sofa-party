// Guantazos: a round ring over the water. Punch the others off; last one standing takes the round.
import { cyl, ball, mesh, box, THREE } from '../stage.js';
import { clamp, scoreboard, nameTag } from './common.js';

const ROUNDS = 3, RADIUS = 7.5, BODY = .65, WATER = -2.6;

export default {
  create(ctx) {
    const score = Object.fromEntries(ctx.players.map(p => [p.id, 0]));
    // the platform: a striped ring on pillars
    const deck = new THREE.Group();
    deck.add(cyl(RADIUS, RADIUS * .96, .6, '#f4ead2', 0, -.3, 0, 64), cyl(RADIUS * .72, RADIUS * .72, .04, '#ffb457', 0, .01, 0, 64), cyl(RADIUS * .36, RADIUS * .36, .04, '#ff7d6b', 0, .025, 0, 64));
    const rim = mesh(new THREE.TorusGeometry(RADIUS, .2, 10, 72), '#e2483d', 0, -.02, 0);
    rim.rotation.x = Math.PI / 2;
    deck.add(rim);
    ctx.stage.add(deck);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.stage.add(cyl(.45, .55, 3.4, '#8a6440', Math.cos(a) * 4, -2, Math.sin(a) * 4, 14)); }
    ctx.stage.ground = WATER;
    ctx.stage.camera([0, 11.5, 13.5], [0, -.5, .5], true);

    const glove = color => {
      const g = new THREE.Group();
      const fist = ball(.42, color, 0, 0, 0);
      fist.scale.set(1, .95, 1.15);
      const thumb = ball(.18, color, .3, .05, .15);
      const cuff = cyl(.24, .27, .26, '#fff', 0, 0, -.5);
      cuff.rotation.x = Math.PI / 2;
      g.add(fist, thumb, cuff);
      g.position.set(.1, 1.15, .75);
      return g;
    };
    const fighters = ctx.players.map(p => {
      const actor = ctx.stage.actor(p);
      nameTag(ctx, actor);
      const hand = glove(p.color);
      actor.group.add(hand);
      return { p, id: p.id, actor, hand, input: [0, 0] };
    });
    const drops = [];
    let round = 0, ring = RADIUS, time = 0, out = [], between = 2.5, done = false, lastWinner = null;

    function splash(x, z) {
      for (let i = 0; i < 26; i++) {
        const m = ctx.stage.add(ball(.1 + ctx.rng() * .16, i % 3 ? '#bfefff' : '#ffffff', x, WATER, z));
        const a = ctx.rng() * 6.28, v = 1 + ctx.rng() * 3;
        drops.push({ m, vx: Math.cos(a) * v, vy: 4 + ctx.rng() * 6, vz: Math.sin(a) * v });
      }
    }
    const hud = text => ctx.hud(`${scoreboard(ctx.players, p => score[p.id])}<div class="panel low big">${text}</div>`);

    function newRound() {
      round++;
      ring = RADIUS; time = 0; out = []; between = 1.8;
      deck.scale.set(1, 1, 1);
      fighters.forEach((f, i) => {
        const a = i / fighters.length * Math.PI * 2 + .4;
        Object.assign(f, { x: Math.cos(a) * 4.6, z: Math.sin(a) * 4.6, y: 0, vx: 0, vz: 0, vy: 0, alive: true, punch: 0, cool: 0, stun: 0, wet: false, moving: false, face: Math.atan2(-Math.cos(a), -Math.sin(a)) });
        f.actor.group.visible = true;
        f.actor.play('Idle');
        f.actor.group.position.set(f.x, 0, f.z);
        f.actor.group.rotation.y = f.face;
      });
      hud(`Ronda ${round} de ${ROUNDS}`);
    }

    function botMove(f) {
      if (!f.alive) return { stick: [0, 0] };
      const rivals = fighters.filter(o => o !== f && o.alive);
      const near = rivals.sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
      const edge = Math.hypot(f.x, f.z) / ring;
      if (edge > .78) return { stick: [-f.x / ring, -f.z / ring] };
      if (!near) return { stick: [0, 0] };
      const dx = near.x - f.x, dz = near.z - f.z, d = Math.hypot(dx, dz) || 1;
      if (d < 2 && f.cool <= 0 && ctx.rng() < .45) return { press: 'punch' };
      return { stick: [dx / d * .8, dz / d * .8] };
    }
    for (const f of fighters) ctx.view(f.id, { k: 'stick', title: '🥊 ¡Guantazos!', text: 'Muévete y pulsa Puñetazo. ¡No te caigas al agua!', buttons: [{ id: 'punch', label: '🥊 Puñetazo' }], bot: () => botMove(f), botEvery: .2 });

    function punch(f) {
      if (!f.alive || f.cool > 0 || between > 0) return;
      f.cool = .8;
      f.punch = .28;
      f.actor.play('Interact', true, .35);
      f.actor.feel('angry', .6);
      ctx.sound('swish');
      const fx = Math.sin(f.face), fz = Math.cos(f.face);
      f.vx += fx * 3; f.vz += fz * 3;
      for (const o of fighters) {
        if (o === f || !o.alive) continue;
        const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
        if (d > 2.5 || (d > .2 && (dx * fx + dz * fz) / d < .45)) continue;
        o.vx += (fx * .6 + dx / (d || 1) * .4) * 13; o.vz += (fz * .6 + dz / (d || 1) * .4) * 13;
        o.stun = .3;
        o.actor.play('Hit', true, .5);
        ctx.stage.fx.hit((o.x + f.x) / 2, 1.4, (o.z + f.z) / 2);
        ctx.sound('hit');
        ctx.buzz(o.id);
      }
    }

    function fall(f) {
      f.alive = false;
      f.vy = 2;
      out.push(f);
      f.actor.play('Jump_Idle');
      f.actor.feel('surprised', 3);
      ctx.sound('fall');
      ctx.buzz(f.id);
    }

    function endRound() {
      const alive = fighters.filter(f => f.alive);
      // one point for everybody you outlast, and two more for winning
      out.forEach((f, i) => score[f.id] += i);
      alive.forEach(f => score[f.id] += out.length + (alive.length === 1 ? 2 : 0));
      if (alive.length === 1) lastWinner = alive[0].id;
      alive.forEach(f => f.actor.play('Cheer'));
      hud(alive.length === 1 ? `¡${alive[0].p.name} gana la ronda!` : '¡Todos al agua!');
      ctx.sound('goal');
      between = 99;
      ctx.wait(3.5, () => {
        if (round < ROUNDS) return newRound();
        done = true;
        const order = [...fighters].sort((a, b) => score[b.id] - score[a.id] || (b.id === lastWinner) - (a.id === lastWinner));
        ctx.end({ winners: [order[0].id], scores: score, ranking: order.map(f => f.id) });
      });
    }

    newRound();
    return {
      input(id, msg) {
        const f = fighters.find(f => f.id === id);
        if (!f || done) return;
        if (msg.stick) f.input = [clamp(+msg.stick[0] || 0, -1, 1), clamp(+msg.stick[1] || 0, -1, 1)];
        if (msg.press === 'punch') punch(f);
      },
      tick(dt) {
        if (done) return;
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy -= 18 * dt;
          d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
          if (d.m.position.y < WATER - .3) { ctx.stage.root.remove(d.m); drops.splice(i, 1); }
        }
        if (between > 0 && between < 90) { between -= dt; if (between <= 0) { hud('¡Ya!'); ctx.sound('bell'); } return; }
        const playing = between <= 0;
        if (playing) {
          time += dt;
          if (time > 12) ring = Math.max(1.4, ring - dt * .22);       // the ring closes in so nobody hides for ever
          deck.scale.set(ring / RADIUS, 1, ring / RADIUS);
        }
        for (const f of fighters) {
          f.cool -= dt; f.stun -= dt; f.punch = Math.max(0, f.punch - dt);
          f.hand.position.z = .75 + Math.sin(f.punch / .28 * Math.PI) * 1.2;
          const g = f.actor.group;
          if (!f.alive) {
            if (f.wet) continue;
            f.vy -= 16 * dt;
            f.y += f.vy * dt; f.x += f.vx * dt; f.z += f.vz * dt;
            g.position.set(f.x, f.y, f.z);
            g.rotation.x += dt * 4;
            if (f.y < WATER) { f.wet = true; g.visible = false; g.rotation.x = 0; splash(f.x, f.z); ctx.sound('pop'); }
            continue;
          }
          g.rotation.x = 0;
          if (!playing) continue;
          const [ix, iz] = f.stun > 0 ? [0, 0] : f.input;
          const grip = Math.min(1, dt * (f.stun > 0 ? 1.6 : 6));
          f.vx += (ix * 5.2 - f.vx) * grip; f.vz += (iz * 5.2 - f.vz) * grip;
          f.x += f.vx * dt; f.z += f.vz * dt;
          if (Math.hypot(ix, iz) > .15) f.face = Math.atan2(ix, iz);
          const moving = Math.hypot(ix, iz) > .15;
          if (moving !== f.moving && !(f.actor.busy > 0)) { f.moving = moving; f.actor.play(moving ? 'Running_A' : 'Idle'); }
        }
        const alive = fighters.filter(f => f.alive);
        if (playing) for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
          const a = alive[i], b = alive[j], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
          if (d >= BODY * 2) continue;
          const nx = d > .001 ? dx / d : 1, nz = d > .001 ? dz / d : 0, push = (BODY * 2 - d) / 2;
          a.x += nx * push; a.z += nz * push; b.x -= nx * push; b.z -= nz * push;
          a.vx += nx * push * 6; a.vz += nz * push * 6; b.vx -= nx * push * 6; b.vz -= nz * push * 6;
        }
        for (const f of alive) {
          f.actor.group.position.set(f.x, 0, f.z);
          f.actor.group.rotation.y = f.face;
          if (playing && Math.hypot(f.x, f.z) > ring + .1) fall(f);
        }
        if (playing && fighters.filter(f => f.alive).length <= (fighters.length > 1 ? 1 : 0)) endRound();
      },
    };
  },
};
