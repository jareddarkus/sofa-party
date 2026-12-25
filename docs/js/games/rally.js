// Shared engine for tennis and ping pong: the ball flies between two ends, you swing when it reaches you.
import { box, cyl, ball as sphere, THREE } from '../stage.js';
import { esc, clamp, teams, chip, nameTag } from './common.js';
import { athlete, length } from '../athlete.js';
import { spinName } from '../paddle.js';

export function rally(ctx, cfg) {
  const t = teams(ctx);
  const { halfW, halfL, netH, ballR, flight } = cfg;
  const ball = ctx.stage.add(sphere(ballR, cfg.ballColor, 0, 1, 0, { emissive: cfg.ballColor, emissiveIntensity: .25 }));
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(ballR * .98, ballR * .14, 6, 24), new THREE.MeshBasicMaterial({ color: '#c2410c' }));
  ball.add(stripe);                                                    // so that the spin can be seen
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
    // where this player's shot will land: it follows their phone
    const mark = ctx.stage.add(cyl(halfW * .13, halfW * .13, .02, p.color, 0, cfg.surface + .02, 0, 24));
    mark.visible = false;
    players.push({ p, id: p.id, s, dir, lane, actor, racket, mark, aim: 0, act: null, dest: [lane, dir * cfg.stand], body: athlete(actor, 'guard'), home: [lane, dir * cfg.stand] });
  }));
  const points = [0, 0];
  let state = 'serve', shot = null, serverSide = 0, shots = 0, timer, hitter = null;

  const label = () => cfg.label(points);
  function hud(message = '', small = false) {
    ctx.hud(`<div class="bar">${chip({ name: t.name(0), color: players[0].p.color }, ` · ${label()[0]}`)}${chip({ name: t.name(1), color: players.find(p => p.s === 1).p.color }, ` · ${label()[1]}`)}</div>
      ${message ? `<div class="panel ${small ? 'timing' : 'low big'}">${esc(message)}</div>` : ''}`);
  }
  const padView = (s, title, text) => ({ k: 'paddle', title, text, round: 0, botEvery: 0 });
  const spot = (p, power = .6) => ({ x: p.aim * halfW * .86, z: -p.dir * halfL * (.5 + power * .35) });

  function serveSetup() {
    state = 'serve';
    shot = null; shots = 0;
    const server = t.mover(serverSide).id;
    hitter = players.find(p => p.id === server);
    hud(`Saca ${hitter.p.name}`);
    for (const p of players) {
      p.dest = [...p.home]; p.act = null;
      ctx.view(p.id, { ...padView(p.s, p === hitter ? '¡Tu saque!' : 'Atento…', p === hitter ? 'Haz un swing para sacar' : 'Golpea cuando la bola llegue a ti'),
        bot: p === hitter ? () => ({ swing: { power: .5, aim: ctx.rng() - .5 } }) : undefined, botDelay: 1.2 });
    }
    ctx.buzz(hitter.id);
    ctx.cancel(timer);
    timer = ctx.wait(12, () => hit(hitter, { power: .4 }));
  }

  // send the ball to the other end
  function launch(from, p, swing, quality, early) {
    const power = clamp(+swing.power || .5, .1, 1);
    const toDir = -p.dir;
    // the ball goes exactly where the marker was; only bad timing pushes it off
    const bounce = spot(p, power);
    let top = clamp(+swing.top || 0, -1, 1), side = clamp(+swing.side || 0, -1, 1), fault = '';
    // with a real paddle, the angle of the face matters, and so does the spin coming at it
    if (swing.face != null) {
      const face = clamp(+swing.face || 0, -1, 1), coming = shot?.top ?? 0;
      // topspin jumps off the blade upwards (close it), backspin dives (open it, or brush up)
      const kick = face + coming * .45 + (coming < 0 ? Math.max(0, top) * .35 : 0);
      if (kick > .7) { fault = '¡Larga!'; bounce.z = -p.dir * halfL * 1.25; }
      else if (kick < -.7) { fault = '¡A la red!'; bounce.z = 0; }
      else bounce.z *= 1 + kick * .18;
      bounce.x += (shot?.side ?? 0) * halfW * .2;
    }
    if (quality < .4) { bounce.x += (early ? -1 : 1) * (.4 - quality) * halfW * 2.4; bounce.z *= 1 + (.4 - quality) * 3; }
    const x = bounce.x;
    const net = fault === '¡A la red!';
    const out = !!fault || Math.abs(x) > halfW || Math.abs(bounce.z) > halfL;
    const speed = flight * (1.35 - power * .55) * Math.max(.72, 1 - shots * .025);
    const receiver = players.filter(o => o.s !== p.s).sort((a, b) => Math.abs(a.lane - x) - Math.abs(b.lane - x))[0];
    const end = { x: x + (x - from.x) * .28, z: toDir * cfg.stand * .93 };
    end.x = clamp(end.x + side * halfW * .45, -halfW * 1.25, halfW * 1.25);        // sidespin kicks off the bounce
    end.z *= 1 + Math.min(0, top) * .18;                                          // backspin sits up short
    // topspin dips and then shoots forward; backspin floats and then dawdles
    shot = { from: { ...from }, bounce, end, t: 0, t1: speed * (1 - top * .08), t2: speed * .55 * (1 - top * .3), out, net, why: fault || '¡Fuera!', top, side, receiver, swung: false, by: p.s };
    const named = spinName(top, side);
    if (named && !out) ctx.banner(named, .8);
    // forehand or backhand depending on which side the ball comes to
    const fore = (end.x - receiver.actor.group.position.x) * receiver.dir >= -.15;
    receiver.dest = [clamp(end.x - receiver.dir * (fore ? .62 : -.1) * cfg.scale, -halfW * 1.4, halfW * 1.4), end.z + receiver.dir * .25];
    receiver.act = { name: fore ? 'fore' : 'back', at: ctx.time + speed * 1.5, waiting: true };
    ctx.view(receiver.id, { ...padView(receiver.s, '¡Va a por ti!', 'Golpea cuando llegue'),
      // bots time their swing on the moment the ball arrives
      bot: () => ({ swing: { power: .35 + ctx.rng() * .65, aim: ctx.rng() * 1.7 - .85, top: ctx.rng() * 1.4 - .5, side: ctx.rng() - .5 } }),
      botDelay: out ? 99 : botMoment(ctx.rng()) });
  }

  // mostly on time, now and then early, now and then not at all
  const botMoment = r => r < .8 ? shot.t1 + shot.t2 * (.75 + ctx.rng() * .3) : r < .9 ? shot.t1 + shot.t2 * .05 : 99;

  function hit(p, swing, quality = 1, early = false) {
    ctx.cancel(timer);
    if (state === 'serve') hud();
    state = 'play';
    shots++;
    if (shots % 6 === 0) { ctx.banner(`🔥 ¡Peloteo de ${shots}!`, 1.2); ctx.sound('good'); }
    hitter = p;
    p.act = { name: p.act?.name ?? 'fore', at: ctx.time + .03 };
    ctx.sound(cfg.sound);
    const from = { x: p.actor.group.position.x + p.dir * .4, z: p.actor.group.position.z - p.dir * .3 };
    ctx.stage.fx.hit(from.x + p.dir * .4, 1.6, from.z, '#ffffff', .55);
    launch(from, p, swing, quality, early);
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
      const end = s.net ? cfg.surface + netH * .5 : cfg.surface;
      const arc = netH * (s.net ? .4 : 1.5 * (1 - s.top * .4));
      return [s.from.x + (s.bounce.x - s.from.x) * k - s.side * halfW * .35 * Math.sin(k * Math.PI), (1 - k) * cfg.contact + k * end + ballR + Math.sin(k ** (1 + s.top * .35) * Math.PI) * arc, s.from.z + (s.bounce.z - s.from.z) * k];
    }
    const k = (s.t - s.t1) / s.t2;
    return [s.bounce.x + (s.end.x - s.bounce.x) * k, cfg.surface + ballR + Math.sin(Math.min(1, k * .75) * Math.PI) * cfg.contact * (.9 - Math.abs(s.top) * (s.top > 0 ? .15 : .35)), s.bounce.z + (s.end.z - s.bounce.z) * k];
  }

  serveSetup();
  return {
    input(id, msg) {
      const p = players.find(p => p.id === id);
      if (p && msg.aim != null) p.aim = clamp(+msg.aim || 0, -1, 1);
      if (p && Array.isArray(msg.pad) && msg.pad.length === 6 && msg.pad.every(Number.isFinite)) {
        // team 1 faces the other way
        const [nx, ny, nz, ux, uy, uz] = msg.pad, d = p.dir;
        p.held = { n: new THREE.Vector3(nx * d, ny, nz * d), u: new THREE.Vector3(ux * d, uy, uz * d) };
      }
      if (!p || !msg.swing) return;
      if (msg.swing.aim != null) p.aim = clamp(+msg.swing.aim || 0, -1, 1);
      // swinging non-stop is not a way to return everything: a swing straight after another is a whiff
      const hasty = ctx.time - (p.lastSwing ?? -9) < .7;
      p.lastSwing = ctx.time;
      if (hasty) return;
      if (state === 'serve') { if (p === hitter) hit(p, msg.swing); return; }
      if (state !== 'play' || p !== shot.receiver || shot.swung || shot.out) return;
      // judged at the moment the swing was made, not when the message got here (phone, network and screen all add delay)
      const k = (shot.t - clamp(+msg.swing.lag || 0, 0, .25) - shot.t1) / shot.t2;
      if (k < -.35) return;                    // much too early: nothing happens yet
      shot.swung = true;
      if (k > 1.45) return;
      const quality = 1 - Math.min(1, Math.abs(k - .9) / 1.1);
      ctx.buzz(id);
      const word = quality > .75 ? '¡Perfecto!' : quality > .4 ? '¡Bien!' : k < .9 ? '¡Muy pronto!' : '¡Muy tarde!';
      hud(word, true);
      hit(p, msg.swing, quality, k < .9);
    },
    tick(dt) {
      if (state === 'serve' && hitter) {
        const g = hitter.actor.group.position;
        ball.position.set(g.x + hitter.dir * .5, cfg.contact + Math.abs(Math.sin(ctx.time * 4)) * .3, g.z - hitter.dir * .2);
      }
      if (state === 'play') {
        shot.t += dt;
        ball.rotation.x -= dt * shot.top * 22 * (shot.by ? -1 : 1);
        ball.rotation.y += dt * shot.side * 22;
        if (shot.out && shot.t >= shot.t1) point(1 - shot.by, shot.why);
        else if (shot.t >= shot.t1 + shot.t2 * 1.45) point(shot.by, '¡No llega!');
        if (shot.t <= shot.t1 + shot.t2 * 1.5) ball.position.set(...ballAt());
      }
      // the camera leans after the ball
      ctx.stage.eye.x += (ball.position.x * .22 - ctx.stage.eye.x) * Math.min(1, dt * 3);
      ctx.stage.look.x += (ball.position.x * .14 - ctx.stage.look.x) * Math.min(1, dt * 3);
      shadow.position.x = ball.position.x; shadow.position.z = ball.position.z;
      for (const p of players) {
        const g = p.actor.group.position;
        // side steps, always facing the net
        const dx = p.dest[0] - g.x, dz = p.dest[1] - g.z, far = Math.hypot(dx, dz), step = Math.min(far, dt * Math.min(7, 2 + far * 5));
        if (far > .001) { g.x += dx / far * step; g.z += dz / far * step; }
        p.actor.group.rotation.y = p.dir > 0 ? Math.PI : 0;
        let t = p.act ? ctx.time - p.act.at : 0;
        if (p.act?.waiting) t = Math.min(t, -.17);          // racket back, waiting for the real swing
        if (p.act && t > length(p.act.name)) p.act = null;
        p.body.update(dt, p.act?.name, t, false, Math.min(1, far * 2.5));
        // the racket is in the hand, pointing away from the chest
        const hand = p.body.s.fist.lengthSq() ? p.body.s.fist : p.body.s.hand;
        p.racket.position.copy(hand);
        const out = hand.clone().sub(new THREE.Vector3(g.x, 1.15 * cfg.scale, g.z));
        out.y = out.y * .4 + .5 * cfg.scale;
        p.racket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.normalize());
        if (p.held) {
          // exactly as the phone is held: every tilt and twist of it
          const y = p.held.u.clone().normalize(), z = p.held.n.clone().addScaledVector(y, -p.held.n.dot(y)).normalize();
          p.racket.quaternion.slerpQuaternions(p.racket.userData.was ?? p.racket.quaternion, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)), Math.min(1, dt * 30));
          p.racket.userData.was = p.racket.quaternion.clone();
          // held out to the side, where the player's own back does not hide it
          p.racket.position.x += y.x * .2 + p.dir * .34; p.racket.position.z += y.z * .2;
        }
        p.racket.scale.setScalar(cfg.scale * (p.held ? 1.1 : .75));
        p.mark.visible = (state === 'serve' && p === hitter) || (state === 'play' && p === shot?.receiver && !shot.swung);
        if (p.mark.visible) { const m = spot(p); p.mark.position.set(m.x, cfg.surface + .02, m.z); }
      }
    },
  };
}
