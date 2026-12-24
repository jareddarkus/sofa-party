// Shared engine for tennis and ping pong: the ball flies between two ends, you swing when it reaches you.
import { box, cyl, ball as sphere, THREE } from '../stage.js';
import { esc, clamp, teams, chip, nameTag } from './common.js';

export function rally(ctx, cfg) {
  const t = teams(ctx);
  const { halfW, halfL, netH, ballR, flight } = cfg;
  const ball = ctx.stage.add(sphere(ballR, cfg.ballColor, 0, 1, 0, { emissive: cfg.ballColor, emissiveIntensity: .25 }));
  const shadow = ctx.stage.add(cyl(ballR, ballR, .02, '#20402c', 0, cfg.surface + .012, 0));
  const players = [];
  t.sides.forEach((side, s) => side.forEach((p, i) => {
    const dir = s ? -1 : 1;           // team 0 plays near the camera
    const lane = side.length === 1 ? 0 : (i ? 1 : -1) * halfW * .55;
    const actor = ctx.stage.actor(p, cfg.scale);
    actor.place(lane, 0, dir * cfg.stand, dir > 0 ? Math.PI : 0);
    nameTag(ctx, actor);
    const racket = new THREE.Group();
    racket.add(box(.09, .5, .09, '#5a3d2b', 0, .25, 0));
    const face = cyl(cfg.racket, cfg.racket, .08, p.color, 0, .5 + cfg.racket, 0);
    face.rotation.x = Math.PI / 2;
    racket.add(face);
    ctx.stage.add(racket);
    players.push({ p, id: p.id, s, dir, lane, actor, racket, swingT: 0, home: [lane, dir * cfg.stand] });
  }));
  const points = [0, 0];
  let state = 'serve', shot = null, serverSide = 0, shots = 0, timer, hitter = null;

  const label = () => cfg.label(points);
  function hud(message = '') {
    ctx.hud(`<div class="bar">${chip({ name: t.name(0), color: players[0].p.color }, ` · ${label()[0]}`)}${chip({ name: t.name(1), color: players.find(p => p.s === 1).p.color }, ` · ${label()[1]}`)}</div>
      ${message ? `<div class="panel low big">${esc(message)}</div>` : ''}`);
  }
  const padView = (s, title, text) => ({ k: 'swing', hold: false, title, text, round: 0, botEvery: 0 });

  function serveSetup() {
    state = 'serve';
    shot = null; shots = 0;
    const server = t.mover(serverSide).id;
    hitter = players.find(p => p.id === server);
    hud(`Saca ${hitter.p.name}`);
    for (const p of players) {
      p.actor.walkTo(p.home[0], p.home[1], 6, () => p.actor.face(p.home[0], 0));
      ctx.view(p.id, { ...padView(p.s, p === hitter ? '¡Tu saque!' : 'Atento…', p === hitter ? 'Haz un swing para sacar' : 'Golpea cuando la bola llegue a ti'),
        bot: p === hitter ? () => ({ swing: { power: .5, dir: ctx.rng() - .5, spin: 0 } }) : undefined, botDelay: 1.2 });
    }
    ctx.buzz(hitter.id);
    ctx.cancel(timer);
    timer = ctx.wait(8, () => hit(hitter, { power: .4, dir: 0, spin: 0 }));
  }

  // send the ball to the other end
  function launch(from, p, swing, quality) {
    const power = clamp(+swing.power || .5, .1, 1);
    const toDir = -p.dir;
    const wild = quality < .45 ? (1 - quality) * halfW * .9 : 0;
    const x = clamp((+swing.dir || 0) * halfW * 1.1 * p.dir, -halfW * .95, halfW * .95) + (ctx.rng() - .5) * (wild * 2 + halfW * .2);
    // hard, badly timed shots can sail long
    const depth = halfL * (.45 + power * .45) + (quality < .5 && power > .8 ? halfL * .35 : 0);
    const bounce = { x, z: toDir * depth };
    const out = Math.abs(x) > halfW || Math.abs(bounce.z) > halfL;
    const speed = flight * (1.35 - power * .55) * Math.max(.72, 1 - shots * .025);
    const receiver = players.filter(o => o.s !== p.s).sort((a, b) => Math.abs(a.lane - x) - Math.abs(b.lane - x))[0];
    const end = { x: x + (x - from.x) * .28 + (+swing.spin || 0) * halfW * .35, z: toDir * cfg.stand * .93 };
    end.x = clamp(end.x, -halfW * 1.15, halfW * 1.15);
    shot = { from: { ...from }, bounce, end, t: 0, t1: speed, t2: speed * .55, out, receiver, swung: false, side: p.s };
    receiver.actor.walkTo(end.x - receiver.dir * .55, end.z + receiver.dir * .05, 7, () => receiver.actor.face(receiver.actor.group.position.x, 0));
    ctx.view(receiver.id, { ...padView(receiver.s, '¡Va a por ti!', 'Golpea cuando llegue'),
      // bots time their swing on the moment the ball arrives
      bot: () => ({ swing: { power: .35 + ctx.rng() * .65, dir: ctx.rng() * 1.6 - .8, spin: ctx.rng() - .5 } }),
      botDelay: out ? 99 : shot.t1 + shot.t2 * (ctx.rng() < .85 ? .75 + ctx.rng() * .3 : .1) });
  }

  function hit(p, swing, quality = 1) {
    ctx.cancel(timer);
    state = 'play';
    shots++;
    if (shots % 6 === 0) { ctx.banner(`🔥 ¡Peloteo de ${shots}!`, 1.2); ctx.sound('good'); }
    hitter = p;
    p.swingT = .35;
    p.actor.play('1H_Melee_Attack_Slice_Diagonal', true, .6);
    ctx.sound(cfg.sound);
    const from = { x: p.actor.group.position.x + p.dir * .4, z: p.actor.group.position.z - p.dir * .3 };
    ctx.stage.fx.hit(from.x + p.dir * .4, 1.6, from.z, '#ffffff', .55);
    launch(from, p, swing, quality);
  }

  function point(side, why) {
    if (state !== 'play') return;
    state = 'point';
    points[side]++;
    serverSide = cfg.server(points, serverSide);
    t.advance(serverSide);
    ctx.sound('good');
    players.forEach(p => p.actor.play(p.s === side ? 'Cheer' : 'Sit_Floor_Idle', false, 1.8));
    const winner = cfg.winner(points);
    hud(`${why} Punto para ${t.name(side)}`);
    if (winner >= 0) {
      ctx.banner(`¡${t.name(winner)} gana el partido!`, 3);
      players.forEach(p => ctx.view(p.id, { k: 'msg', title: p.s === winner ? '¡Habéis ganado! 🏆' : 'Partido perdido' }));
      ctx.wait(3.5, () => ctx.end({ winners: t.ids(winner), scores: Object.fromEntries(players.map(p => [p.id, points[p.s]])) }));
    } else ctx.wait(2.2, serveSetup);
  }

  function ballAt() {
    const s = shot;
    if (s.t <= s.t1) {
      const k = s.t / s.t1;
      return [s.from.x + (s.bounce.x - s.from.x) * k, (1 - k) * cfg.contact + k * cfg.surface + ballR + Math.sin(k * Math.PI) * (netH * 1.5), s.from.z + (s.bounce.z - s.from.z) * k];
    }
    const k = (s.t - s.t1) / s.t2;
    return [s.bounce.x + (s.end.x - s.bounce.x) * k, cfg.surface + ballR + Math.sin(Math.min(1, k * .75) * Math.PI) * cfg.contact * .9, s.bounce.z + (s.end.z - s.bounce.z) * k];
  }

  serveSetup();
  return {
    input(id, msg) {
      const p = players.find(p => p.id === id);
      if (!p || !msg.swing) return;
      // swinging non-stop is not a way to return everything: a swing straight after another is a whiff
      const hasty = ctx.time - (p.lastSwing ?? -9) < .7;
      p.lastSwing = ctx.time;
      if (hasty) return;
      p.swingT = .3;
      if (state === 'serve') { if (p === hitter) hit(p, msg.swing); return; }
      if (state !== 'play' || p !== shot.receiver || shot.swung || shot.out) return;
      // the swing counts from the bounce until a little after the ball arrives
      const k = (shot.t - shot.t1) / shot.t2;
      if (k < -.35) return;                    // much too early: nothing happens yet
      shot.swung = true;
      if (k > 1.45) return;
      const quality = 1 - Math.min(1, Math.abs(k - .9) / 1.1);
      ctx.buzz(id);
      hit(p, msg.swing, quality);
    },
    tick(dt) {
      if (state === 'serve' && hitter) {
        const g = hitter.actor.group.position;
        ball.position.set(g.x + hitter.dir * .5, cfg.contact + Math.abs(Math.sin(ctx.time * 4)) * .3, g.z - hitter.dir * .2);
      }
      if (state === 'play') {
        shot.t += dt;
        if (shot.out && shot.t >= shot.t1) point(1 - shot.side, '¡Fuera!');
        else if (shot.t >= shot.t1 + shot.t2 * 1.45) point(shot.side, '¡No llega!');
        if (shot.t <= shot.t1 + shot.t2 * 1.5) ball.position.set(...ballAt());
      }
      // the camera leans after the ball
      ctx.stage.eye.x += (ball.position.x * .22 - ctx.stage.eye.x) * Math.min(1, dt * 3);
      ctx.stage.look.x += (ball.position.x * .14 - ctx.stage.look.x) * Math.min(1, dt * 3);
      shadow.position.x = ball.position.x; shadow.position.z = ball.position.z;
      for (const p of players) {
        const g = p.actor.group.position;
        p.swingT = Math.max(0, p.swingT - dt);
        p.racket.position.set(g.x + p.dir * .55 * cfg.scale, g.y + .8 * cfg.scale, g.z - p.dir * .1);
        p.racket.rotation.set(0, 0, -p.dir * (.5 - Math.sin(p.swingT / .35 * Math.PI) * 2.2));
      }
    },
  };
}
