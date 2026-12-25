// Beach volleyball, two a side. Nobody steers: your character runs to the ball, you time the hit.
// Up: serve, receive and set. Down: spike. Up on the third touch: a soft drop. Up while they spike: block.
// A ring closes on the sand (or in the air); hit when it meets the inner one.
import { box, cyl, ball as sphere, mesh, THREE } from '../stage.js';
import { clamp, chip, nameTag, teams, esc } from './common.js';
import { athlete, length } from '../athlete.js';

const W = 4.5, L = 8, BIG = 1.3, NET = 2.7,           // big people, so every gesture reads from the sofa
   TARGET = 7, EARLY = .55, LATE = .3;
const zone = side => side < -.3 ? -1 : side > .3 ? 1 : 0;

export default {
  create(ctx) {
    const stage = ctx.stage, t = teams(ctx);
    stage.floor('#f1d69a', 70, -.05);
    stage.add(box(W * 2 + 1.6, .06, L * 2 + 1.6, '#f7dfa8', 0, -.02, 0));
    for (const x of [-W, W]) stage.add(box(.1, .03, L * 2, '#2f7fd6', x, .02, 0));
    for (const z of [-L, L]) stage.add(box(W * 2, .03, .1, '#2f7fd6', 0, .02, z));
    stage.add(box(W * 2 + .6, .09, .07, '#ffffff', 0, NET, 0), box(W * 2 + .6, .9, .02, '#ffffff', 0, NET - .5, 0, { transparent: true, opacity: .3 }));
    for (const x of [-W - .35, W + .35]) stage.add(cyl(.1, .12, NET + .2, '#e2483d', x, (NET + .2) / 2, 0));
    stage.camera([0, 11.6, 17.6], [0, .7, -.7], true);

    const ball = stage.add(sphere(.34, '#ffffff', 0, 1, 0, { emissive: '#ffe680', emissiveIntensity: .18 }));
    for (const [rx, ry, color] of [[0, 0, '#2f7fd6'], [Math.PI / 2, 0, '#f2b63c'], [0, Math.PI / 2, '#2f7fd6']]) {
      const stripe = mesh(new THREE.TorusGeometry(.33, .035, 6, 32), color, 0, 0, 0);
      stripe.rotation.set(rx, ry, 0);
      ball.add(stripe);
    }
    const shadow = stage.add(cyl(.34, .34, .02, '#b8955a', 0, .03, 0));

    // the timing rings: hit when the big one meets the small one
    const ring = (r, w, color) => { const m = mesh(new THREE.TorusGeometry(r, w, 8, 48), color, 0, 0, 0, { emissive: color, emissiveIntensity: .5 }); m.visible = false; m.castShadow = false; return stage.add(m); };
    const goal = ring(.6, .05, '#ffffff'), closing = ring(.6, .09, '#2f6fe4');
    // and an arrow over whoever's turn it is: which way to move the phone
    const arrow = color => {
      const g = new THREE.Group();
      g.add(cyl(.14, .14, .6, color, 0, -.2, 0, 16), mesh(new THREE.ConeGeometry(.38, .5, 24), color, 0, .32, 0, { emissive: color, emissiveIntensity: .35 }));
      g.visible = false;
      return stage.add(g);
    };
    const arrows = { up: arrow('#2fae66'), down: arrow('#e2483d'), block: arrow('#2f6fe4') };

    const players = [];
    t.sides.forEach((side, s) => side.forEach((p, i) => {
      const dir = s ? -1 : 1;                              // team 0 plays near the camera
      const home = [(side.length === 1 ? 0 : i ? 1 : -1) * 2.1, dir * 5];
      const actor = stage.actor(p, BIG);
      actor.place(home[0], 0, home[1], dir > 0 ? Math.PI : 0);
      nameTag(ctx, actor);
      players.push({ p, id: p.id, s, dir, home, actor, body: athlete(actor), act: null, last: -9 });
    }));
    const mate = p => players.find(o => o.s === p.s && o !== p) ?? p;
    const rivals = p => players.filter(o => o.s !== p.s);

    const points = [0, 0];
    let turn = null, flight = null, done = false, served = [0, 0], serveSide = 0, crossings = 0, played = 0, blocker = null, clock = 0;

    let shown = ['', ''], note = '';
    // how the last touch went, in the same box as what to do next
    function say(word) { note = word; hud(...shown); }
    function hud(main = '', sub = '') {
      shown = [main, sub];
      const bar = `<div class="bar">${chip({ name: t.name(0), color: players[0].p.color }, ` · ${points[0]}`)}${chip({ name: t.name(1), color: players.find(p => p.s === 1).p.color }, ` · ${points[1]}`)}</div>`;
      ctx.hud(bar + (main ? `<div class="panel volley-cue">${note ? `<em>${esc(note)}</em>` : ''}${esc(main)}${sub ? `<br><small>${esc(sub)}</small>` : ''}</div>` : ''));
    }
    const CUES = {
      serve: ['¡Saca!', 'Golpe hacia ARRIBA'], receive: ['¡Recibe!', 'Golpe hacia ARRIBA'], set: ['¡Coloca!', 'Golpe hacia ARRIBA'],
      spike: ['¡Remata!', 'Latigazo hacia ABAJO (o arriba para dejada)'], block: ['¡Bloquea!', 'Sube el móvil e inclínalo al lado'],
      wait: ['Atento…', 'Espera tu turno'],
    };
    const WAY = { serve: 'up', receive: 'up', set: 'up', spike: 'down', block: 'block', wait: 'wait' };
    const tell = (p, kind) => ctx.view(p.id, { k: 'volley', cue: WAY[kind], title: CUES[kind][0], text: CUES[kind][1], botEvery: 0 });

    // a ball in the air: from a to b over `time`, rising `lift` above the straight line
    const fly = (from, to, time, lift, then) => { flight = { from: [...from], to: [...to], time, lift, t: 0, then }; };

    function ask(p, kind, time) {
      turn = { p, kind, at: ctx.time + time, time, hit: null, window: LATE };
      p.act = { name: kind, at: turn.at };                 // the body starts getting ready now
      for (const o of players) if (o !== p && o !== blocker?.p) tell(o, 'wait');
      tell(p, kind);
      ctx.buzz(p.id);
      hud(`${p.p.name}: ${CUES[kind][0]}`, CUES[kind][1]);
      if (p.p.bot) {
        const good = ctx.rng() > .09 + Math.min(.3, crossings * .025);
        turn.botAt = good ? turn.at - .08 + ctx.rng() * .16 : Infinity;
      }
    }

    function serve() {
      blocker = null; crossings = 0;
      for (const o of players) o.act = null;
      const side = serveSide;
      const p = players.filter(o => o.s === side)[served[side] % t.sides[side].length];
      for (const o of players) o.actor.walkTo(o.home[0], o.home[1], 7, () => o.actor.face(o.home[0], 0));
      p.actor.walkTo(p.home[0], p.dir * (L + .2), 8, () => p.actor.face(p.home[0], 0));
      const at = [p.home[0], 2.7, p.dir * (L - .3)];
      flight = null;
      ball.position.set(...at);
      ask(p, 'serve', 1.6);
      turn.patient = true;                                  // the server takes their time
    }

    // the ball crosses the net towards the other team
    function over(from, p, side, speed, kind) {
      crossings++;
      const foes = rivals(p);
      const x = zone(side) * 3 + (ctx.rng() - .5) * .5;
      const z = -p.dir * (kind === 'drop' ? 1.5 : kind === 'spike' ? 4.2 : 5.2);
      const receiver = [...foes].sort((a, b) => Math.hypot(a.actor.group.position.x - x, a.actor.group.position.z - z) - Math.hypot(b.actor.group.position.x - x, b.actor.group.position.z - z))[0];
      receiver.actor.walkTo(x, z + receiver.dir * .5, 9, () => receiver.actor.face(x * .4, 0));
      fly(from, [x, 1.25, z], speed, kind === 'spike' ? .25 : kind === 'drop' ? 2.2 : 3.6, () => land(p.s));
      ask(receiver, 'receive', speed);
    }

    // the player whose turn it was got there in time
    function strike(hit, quality) {
      const p = turn.p, kind = turn.kind, at = [ball.position.x, ball.position.y, ball.position.z];
      p.act = { name: kind, at: Math.min(ctx.time, p.act?.at ?? ctx.time) };
      if (kind === 'serve' || ctx.time - turn.at > .08) p.act.at = ctx.time;
      turn = null;
      const word = quality > .72 ? '¡Perfecto!' : quality > .38 ? '¡Bien!' : hit.early ? 'Un poco pronto' : 'Un poco tarde';
      note = word;
      ctx.sound(kind === 'spike' && !hit.up ? 'hit' : 'pop');
      ctx.buzz(p.id);
      stage.fx.hit(at[0], at[1], at[2], quality > .72 ? '#ffe14d' : '#ffffff', kind === 'spike' && !hit.up ? 1 : .5);
      if (kind === 'serve') {
        served[p.s]++;
        ctx.wait(.45, () => p.actor.walkTo(p.home[0], p.home[1], 6, () => p.actor.face(p.home[0], 0)));
        return over(at, p, hit.side, 2.1 - quality * .35, 'serve');
      }
      if (kind === 'receive') {
        blocker = null;
        const other = mate(p), x = p.actor.group.position.x * .35, z = p.dir * 1.8;
        const time = 1.25 + quality * .35;
        other.actor.walkTo(x, z + p.dir * .2, 9, () => other.actor.face(x, 0));
        fly(at, [x, 2.85, z], time, 3, () => land(1 - p.s));
        return ask(other, 'set', time);
      }
      if (kind === 'set') {
        const spiker = mate(p), x = clamp(hit.side * 2.5, -2.5, 2.5), z = p.dir * 1.2;
        const time = 1.3 + quality * .3;
        spiker.actor.walkTo(x, z + p.dir * .45, 8, () => spiker.actor.face(x, 0));
        // one of the others goes up to the net
        const up = rivals(p)[ctx.rand(rivals(p).length)];
        blocker = { p: up, hit: null, botAt: up.p.bot && ctx.rng() < .5 ? ctx.time + time - .1 : Infinity, botSide: ctx.rand(3) - 1, at: ctx.time + time };
        up.actor.walkTo(x, -p.dir * .8, 9, () => up.actor.face(x, 0));
        fly(at, [x, 4.2, z], time, 2, () => land(1 - p.s));
        ask(spiker, 'spike', time);
        tell(up, 'block');
        ctx.buzz(up.id);
        return;
      }
      // the third touch: over the net
      if (hit.up) { note = '¡Dejada!'; over(at, p, hit.side, 1.35, 'drop'); return; }
      if (quality < .12) { fly(at, [at[0], .2, p.dir * .4], .5, 0, () => point(1 - p.s, '¡A la red!')); hud(); return; }
      const b = blocker;
      if (b?.hit && zone(b.hit.side) === zone(hit.side)) {
        ctx.sound('hit'); ctx.buzz(b.p.id);
        stage.fx.hit(at[0], NET + .4, 0, '#2f6fe4', 1.2);
        fly(at, [at[0], .2, p.dir * 2.4], .55, 0, () => point(b.p.s, '¡Bloqueado!'));
        hud();
        return;
      }
      over(at, p, hit.side, 1.3 - quality * .35 - hit.power * .12, 'spike');
      if (quality > .72) turn.window = .18;                  // a perfect spike is hard to dig
    }

    // nobody got to it
    function land(winner) { point(winner, turn?.kind === 'serve' ? '¡Saque perdido!' : '¡Al suelo!'); }

    function point(side, why) {
      if (done) return;
      turn = null; flight = null; blocker = null;
      points[side]++; played++; note = '';
      serveSide = side;
      ctx.sound('good');
      for (const p of players) { p.act = null; p.cheering = 1.8; p.actor.target = null; p.actor.play(p.s === side ? 'Cheer' : 'Sit_Floor_Idle', false, 1.6); tell(p, 'wait'); }
      hud(why, `Punto para ${t.name(side)}`);
      if (points[side] < TARGET) return ctx.wait(2.4, serve);
      done = true;
      ctx.sound('goal');
      ctx.wait(3, () => ctx.end({ winners: t.ids(side), scores: Object.fromEntries(players.map(p => [p.id, points[p.s]])) }));
    }

    function swing(p, hit) {
      if (done || ctx.time - p.last < .45) return;           // flailing is not a way to reach everything
      p.last = ctx.time;
      p.actor.feel('angry', .4);
      if (blocker?.p === p && !blocker.hit) {
        if (hit.up && ctx.time > blocker.at - .9) { blocker.hit = hit; p.act = { name: 'block', at: Math.max(ctx.time + .2, blocker.at) }; ctx.sound('swish'); }
        return;
      }
      if (!turn || turn.p !== p || turn.hit) return;
      const off = ctx.time - turn.at;
      if (!turn.patient && off < -EARLY) return say('¡Pronto!');
      if (turn.kind !== 'spike' && !hit.up) return say('¡Hacia arriba!');
      const quality = turn.patient ? (off < -EARLY ? .5 : 1 - Math.min(1, Math.abs(off) / .6)) : 1 - Math.min(1, Math.abs(off) / .5);
      turn.hit = { ...hit, early: off < 0, quality };        // played when the ball gets there
      if (off >= 0) strike(turn.hit, quality);
    }

    serve();
    return {
      input(id, msg) {
        const p = players.find(p => p.id === id), h = msg.hit;
        if (!p || !h) return;
        swing(p, { up: !!h.up, side: clamp(+h.side || 0, -1, 1), power: clamp(+h.power || .5, 0, 1) });
      },
      tick(dt) {
        if (done) return;
        clock += dt;
        if (flight) {
          flight.t += dt;
          const f = flight, k = Math.min(1.25, f.t / f.time);
          ball.position.set(f.from[0] + (f.to[0] - f.from[0]) * Math.min(1, k), Math.max(.34, f.from[1] + (f.to[1] - f.from[1]) * k + 4 * f.lift * k * (1 - k)), f.from[2] + (f.to[2] - f.from[2]) * Math.min(1, k));
          ball.rotation.x += dt * 5;
          // a ball nobody has to play (a block, the net) lands by itself; the rest are settled by whoever's turn it is
          if (k >= 1 && !turn && f.then) { const then = f.then; f.then = null; then(); }
        }
        if (blocker?.p.p.bot && !blocker.hit && ctx.time >= blocker.botAt) swing(blocker.p, { up: true, side: blocker.botSide, power: .7 });
        if (turn) {
          if (turn.p.p.bot && !turn.hit && ctx.time >= turn.botAt) {
            const up = turn.kind !== 'spike' || ctx.rng() < .18;
            swing(turn.p, { up, side: ctx.rng() * 2 - 1, power: ctx.rng() });
          }
        }
        if (turn?.hit && ctx.time >= turn.at) strike(turn.hit, turn.hit.quality);
        if (turn && !turn.hit && ctx.time > turn.at + turn.window) {
          // a server who never swings serves a soft one
          if (turn.patient) { if (ctx.time > turn.at + 6) strike({ up: true, side: 0, power: .3 }, .4); }
          else point(1 - turn.p.s, '¡Al suelo!');
        }
        shadow.position.x = ball.position.x; shadow.position.z = ball.position.z;

        // the rings and the arrow
        goal.visible = closing.visible = !!turn && !done;
        for (const a of Object.values(arrows)) a.visible = false;
        if (turn) {
          const high = turn.kind === 'spike' || turn.kind === 'serve';
          const spot = flight ? flight.to : [ball.position.x, ball.position.y, ball.position.z];
          for (const r of [goal, closing]) {
            r.position.set(spot[0], high ? spot[1] : .08, spot[2]);
            r.rotation.x = high ? 0 : Math.PI / 2;
          }
          const left = turn.patient ? Math.abs(Math.sin(clock * 2.2)) * .9 : Math.max(0, turn.at - ctx.time);
          closing.scale.setScalar(1 + Math.min(2.6, left * 2.2));
          const g = turn.p.actor.group.position, a = arrows[WAY[turn.kind]];
          a.visible = true;
          a.position.set(g.x, 5.4 + Math.sin(clock * 9) * .18 * (turn.kind === 'spike' ? -1 : 1), g.z);
          a.rotation.z = turn.kind === 'spike' ? Math.PI : 0;
        }
        if (blocker && !blocker.hit) {
          const g = blocker.p.actor.group.position, a = arrows.block;
          a.visible = true;
          a.position.set(g.x, 5.4, g.z);
        }
        for (const p of players) {
          p.cheering = Math.max(0, (p.cheering ?? 0) - dt);
          // the serve waits, poised, until it is struck
          if (turn?.patient && turn.p === p && p.act && !turn.hit) p.act.at = ctx.time + .6;
          let t = p.act ? ctx.time - p.act.at : 0;
          if (p.act && t > length(p.act.name)) p.act = null;
          const far = p.actor.target && Math.hypot(p.actor.target.x - p.actor.group.position.x, p.actor.target.z - p.actor.group.position.z) > .5;
          p.body.update(dt, p.act?.name, t, far || p.cheering > 0);
        }
      },
    };
  },
};
