// Balón gigante: chunky football with a ball taller than the players.
import { box, cyl, mesh, THREE } from '../stage.js';
import { clamp, teams, chip, nameTag } from './common.js';
import { goalNet } from './goalnet.js';

const W = 12, D = 7.5, GOAL = 3.2, BR = 1.5, PR = .7, TIME = 180, TARGET = 5;
const GRAVITY = 20, BOUNCE = .62, BAR = 3.4, REACH = PR + BR + 1.1;
const COLORS = ['#2f6fe4', '#e8443f'];        // blue team first, so player one wears their own colour

// A real football: 12 black pentagons, 20 white hexagons and the stitched seams between them.
const PHI = (1 + Math.sqrt(5)) / 2;
const round = ([a, b, c]) => [[a, b, c], [b, c, a], [c, a, b]];
const signs = (x, y, z) => [...new Set([-1, 1].flatMap(i => [-1, 1].flatMap(j => [-1, 1].map(k => `${x * i || 0},${y * j || 0},${z * k || 0}`))))].map(s => s.split(',').map(Number));
const PENTAGONS = signs(0, 1, PHI).flatMap(round);
const HEXAGONS = [...signs(1, 1, 1), ...signs(0, PHI, 1 / PHI).flatMap(round)];
// each patch is a face of the real solid: its direction and how far it sits from the centre
const patches = (list, depth) => list.map(v => { const n = Math.hypot(...v) * depth; return `look(d, vec3(${v.map(c => (c / n).toFixed(6)).join(', ')}), `; });

function leather(radius) {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .38 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 hide;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  hide = position;');
    shader.fragmentShader = `varying vec3 hide;
float first, second, black;
void look(vec3 d, vec3 n, float dark) {
  float s = dot(d, n);
  if (s > first) { second = first; first = s; black = dark; } else second = max(second, s);
}
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  vec3 d = normalize(hide);
  first = second = -9.; black = 0.;
  ${patches(PENTAGONS, 2.3274).map(p => p + '1.);').join('\n  ')}
  ${patches(HEXAGONS, 2.2673).map(p => p + '0.);').join('\n  ')}
  float gap = first - second;
  vec3 skin = mix(vec3(.93, .92, .9), vec3(.012, .012, .016), black);
  diffuseColor.rgb = mix(vec3(.07), skin, smoothstep(.0022, .0062, gap)) * mix(.86, 1., smoothstep(.006, .04, gap));`);
  };
  material.customProgramCacheKey = () => 'football';
  const skin = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), material);
  skin.castShadow = true;
  return skin;
}

export default {
  create(ctx) {
    const t = teams(ctx);
    ctx.stage.floor('#5d9e52', 70, -.06);
    // mown stripes
    for (let i = 0; i < 10; i++) {
      const stripe = box(W / 5, .04, D * 2, i % 2 ? '#7cc84f' : '#93d862', -W + W / 10 + i * W / 5, -.02, 0);
      // short turf on the pitch, and none over the chalk
      Object.assign(stripe.userData, { surface: 'grass', blade: .32, bare: (x, z) => Math.abs(x) < .16 || Math.abs(Math.hypot(x, z) - 2.4) < .16 });
      ctx.stage.add(stripe);
    }
    ctx.stage.add(box(.14, .02, D * 2, '#fff', 0, .02, 0));
    const circle = mesh(new THREE.TorusGeometry(2.4, .07, 8, 48), '#ffffff', 0, .02, 0);
    circle.rotation.x = Math.PI / 2;
    ctx.stage.add(circle);
    for (const z of [-D, D]) ctx.stage.add(box(W * 2, .7, .25, '#fffaf0', 0, .35, z * 1.02));
    for (const [side, x] of [-W, W].entries()) {
      for (const z of [-1, 1]) ctx.stage.add(box(.25, .7, D - GOAL, '#fffaf0', x * 1.01, .35, z * (D + GOAL) / 2), cyl(.16, .16, 3.4, COLORS[side], x, 1.7, z * GOAL));
      ctx.stage.add(box(.25, .25, GOAL * 2, COLORS[side], x, 3.4, 0));
    }
    const nets = [0, 1].map(side => goalNet(ctx.stage, side, W, GOAL, 3.4));
    const ball = new THREE.Group();
    ball.add(leather(BR));
    ball.position.set(0, BR, 0);
    ctx.stage.add(ball);
    ctx.stage.camera([0, 22, 17], [0, 0, .6], true);

    const players = ctx.players.map((p, i) => {
      const s = t.of(p.id), k = Math.floor(i / 2);
      const actor = ctx.stage.actor(p, .85);
      nameTag(ctx, actor);
      const ring = mesh(new THREE.TorusGeometry(.72, .09, 8, 32), COLORS[s], 0, .06, 0);
      ring.rotation.x = Math.PI / 2;
      actor.group.add(ring);
      return { p, id: p.id, s, actor, home: [(s ? 1 : -1) * (4 + (k % 2) * 3), [0, -3, 3, 0][k]], input: [0, 0], dash: 0, cool: 0, kickCool: 0, kick: 0, safe: 0, h: 0, vh: 0, kx: 0, kz: 0, stun: 0, face: s ? -Math.PI / 2 : Math.PI / 2, moving: false };
    });
    // position, velocity and spin (radians a second round each axis)
    const b = { x: 0, z: 0, vx: 0, vz: 0, y: BR, vy: 0, wx: 0, wy: 0, wz: 0 };
    const goals = [0, 0];
    let left = TIME, pause = 0, done = false, golden = false;

    function reset() {
      Object.assign(b, { x: 0, z: 0, vx: 0, vz: 0, y: BR + 3, vy: 0, wx: 0, wy: 0, wz: 0 });      // dropped in from the air
      for (const c of players) { [c.x, c.z] = c.home; c.vx = c.vz = 0; c.dash = 0; c.kick = 0; c.h = c.vh = c.kx = c.kz = c.stun = 0; c.air = false; c.face = c.s ? -Math.PI / 2 : Math.PI / 2; c.actor.place(c.x, 0, c.z, c.s ? -Math.PI / 2 : Math.PI / 2); c.moving = false; c.actor.play('Idle'); }
      pause = 1.5;
      ball.visible = true;
      ball.position.set(b.x, b.y, b.z);
    }
    const hud = () => ctx.hud(`<div class="bar">${chip({ name: t.name(0), color: COLORS[0] })}<span class="pill big">${goals[0]} - ${goals[1]}</span>${chip({ name: t.name(1), color: COLORS[1] })}<span class="pill">⏱ ${Math.ceil(left)}</span></div>`);

    // bots run behind the ball, on the far side from the goal they attack
    function botMove(c) {
      const gx = c.s ? -W : W;
      if (ctx.time > (c.aimUntil ?? 0)) { c.aimUntil = ctx.time + 2 + ctx.rng() * 2; c.aimZ = (ctx.rng() - .5) * GOAL * 4; }
      const dx = gx - b.x, dz = c.aimZ - b.z, d = Math.hypot(dx, dz) || 1;
      let tx = b.x - dx / d * 1.9, tz = b.z - dz / d * 1.9;
      // cannot get behind a ball by the wall: come in from the middle instead
      if (Math.abs(tz) > D - PR || Math.abs(tx) > W - PR) { tx = b.x * .8; tz = b.z - Math.sign(b.z || 1) * 1.9; }
      const behind = (b.x - c.x) * dx + (b.z - c.z) * dz > 0;
      if (behind && Math.hypot(c.x - tx, c.z - tz) < 1.6) { tx = b.x; tz = b.z; if (ctx.rng() < .1 && c.cool <= 0) return { press: 'dash' }; }
      const near = Math.hypot(b.x - c.x, b.z - c.z);
      if (near < REACH && b.y > BR + 1.2 && c.h <= 0 && ctx.rng() < .35) return { press: 'jump' };
      if (c.kickCool <= 0 && players.some(o => o !== c && o.s !== c.s && Math.hypot(o.x - c.x, o.z - c.z) < 1.8) && ctx.rng() < .12) return { press: 'kick' };
      if (behind && c.kickCool <= 0 && near < REACH - .2 && b.y < BR + 1.5 + c.h && ctx.rng() < .5) return { press: 'kick' };
      else if (!behind) tz += c.z > b.z ? 2.4 : -2.4;
      const mx = tx - c.x, mz = tz - c.z, m = Math.hypot(mx, mz) || 1;
      return { stick: [mx / m, mz / m] };
    }
    players.forEach(c => ctx.view(c.id, { k: 'stick', title: `Equipo ${c.s ? 'rojo 🔴 (atacas a la izquierda)' : 'azul 🔵 (atacas a la derecha)'}`, buttons: [{ id: 'kick', label: '⚽ Patada' }, { id: 'jump', label: '⤴️ Salto' }, { id: 'dash', label: '💨 Placaje' }], bot: () => botMove(c), botEvery: .15 }));

    function goal(side) {
      goals[side]++;
      ctx.sound('goal');
      ctx.banner('¡GOOOL!', 2.5);
      players.forEach(c => c.actor.play(c.s === side ? 'Cheer' : 'Sit_Floor_Idle'));
      players.forEach(c => ctx.buzz(c.id));
      hud();
      pause = 99;
      // the ball blows up in the net and throws everyone near it back
      const x = clamp(b.x, -W - 1, W + 1);
      ball.visible = false;
      ctx.stage.fx.boom(x, b.y, b.z, COLORS[side], 1.2);
      for (const net of nets) net.blast(x, b.y, b.z);
      for (const c of players) { if (c.s !== side) c.actor.feel('surprised', 1.2); }
      for (const c of players) shove(c, c.x - x, c.z - b.z, 24 / (1 + Math.hypot(c.x - x, c.z - b.z) * .18));
      b.x = 0; b.z = 0; b.y = -20; b.vx = b.vy = b.vz = 0;                 // out of the net's way until the kick-off
      ctx.wait(2.8, () => (goals[side] >= TARGET || left <= 0 || golden) ? finish() : reset());
    }
    function finish() {
      if (done) return;
      done = true;
      const s = goals[0] === goals[1] ? -1 : goals[0] > goals[1] ? 0 : 1;
      ctx.end({ winners: s < 0 ? [] : t.ids(s), scores: Object.fromEntries(players.map(c => [c.id, goals[c.s]])), title: s < 0 ? `Empate ${goals[0]}-${goals[1]}` : `¡Gana ${t.name(s)} ${goals[s]}-${goals[1 - s]}!` });
    }

    // knocked flying: it dies away by itself
    function shove(c, dx, dz, power) {
      const d = Math.hypot(dx, dz) || 1;
      c.kx = dx / d * power; c.kz = dz / d * power;
      c.stun = .4;
    }
    // the boot works on people too, team mates included
    function boot(c) {
      const fx = Math.sin(c.face), fz = Math.cos(c.face);
      for (const o of players) {
        if (o === c || o.safe > 0) continue;
        const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || .001;
        if (d > 2.6 || (d > 1.6 && (dx * fx + dz * fz) / d < 0) || Math.abs(o.h - c.h) > 1.5) continue;
        shove(o, dx + fx * .4, dz + fz * .4, 17);
        o.safe = 1.4;
        o.vh = Math.max(o.vh, 4);
        o.actor.play('Hit', true, .5);
        o.air = false;
        ctx.stage.fx.hit(o.x, 1.4 + o.h, o.z, COLORS[c.s]);
        ctx.sound('hit');
        ctx.buzz(o.id);
      }
    }
    // how people move while knocked about or up in the air
    function carry(c, dt) {
      c.x = clamp(c.x + c.kx * dt, -W + PR, W - PR);
      c.z = clamp(c.z + c.kz * dt, -D + PR, D - PR);
      const slow = Math.exp(-dt * 5);
      c.kx *= slow; c.kz *= slow;
      c.stun -= dt;
      if (c.h > 0 || c.vh > 0) {
        c.vh -= 28 * dt;
        c.h += c.vh * dt;
        if (c.h <= 0) { c.h = c.vh = 0; ctx.stage.fx.dust(c.x, 0, c.z, 5, '#e8f5d8', .8); }
      }
    }

    // two players shoulder each other out of the way
    function bump(a, o) {
      const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz) || .001;
      if (d >= PR * 2 || Math.abs(a.h - o.h) > 1.6) return;
      const nx = dx / d, nz = dz / d, overlap = (PR * 2 - d) / 2;
      a.x -= nx * overlap; a.z -= nz * overlap; o.x += nx * overlap; o.z += nz * overlap;
    }

    // the ball against a player: an upright capsule, so it can also bounce off a head or sail over it
    function touch(c) {
      const dx = b.x - c.x, dy = b.y - clamp(b.y, PR + c.h, 1.7 + c.h), dz = b.z - c.z, d = Math.hypot(dx, dy, dz) || .001;
      if (d >= PR + BR) return false;
      const nx = dx / d, ny = dy / d, nz = dz / d, overlap = PR + BR - d;
      b.x += nx * overlap * .8; b.y += ny * overlap * .8; b.z += nz * overlap * .8;
      c.x -= nx * overlap * .2; c.z -= nz * overlap * .2;
      const closing = (b.vx - c.vx) * nx + b.vy * ny + (b.vz - c.vz) * nz;
      if (closing < 0) {
        const j = -closing * (c.dash > 0 ? 1.4 : 1.15);          // a body only gets in the way: shooting is for the leg
        b.vx += nx * j; b.vy += ny * j; b.vz += nz * j;
        if (c.dash > 0) b.vy += 3;
        b.vy = Math.min(b.vy, 8);                                   // bodies never launch it into orbit
        if (-closing > 7) { c.actor.feel('surprised', 1); ctx.sound('hit'); ctx.stage.fx.hit(b.x - nx * BR, b.y - ny * BR, b.z - nz * BR, '#ffffff', .8); }
      }
      // it never sits on anyone's head: off it rolls, to one side
      if (ny > .55) {
        const flat = Math.hypot(nx, nz), a = flat > .08 ? Math.atan2(nx, nz) : c.face;
        if (Math.hypot(b.vx, b.vz) < 6) { b.vx += Math.sin(a) * 6; b.vz += Math.cos(a) * 6; }
        b.vy = Math.max(b.vy, 4.5);
      }
      return true;
    }

    // only the leg can shoot: from the hip to the boot, wherever in the air the player happens to be
    function legTouches(c) {
      const fx = Math.sin(c.face), fz = Math.cos(c.face);
      if ((b.x - c.x) * fx + (b.z - c.z) * fz <= 0) return false;
      const ax = c.x, ay = 1.1 + c.h, az = c.z, lx = fx * 1.25, ly = -.65, lz = fz * 1.25;
      const k = clamp(((b.x - ax) * lx + (b.y - ay) * ly + (b.z - az) * lz) / (lx * lx + ly * ly + lz * lz), 0, 1);
      return Math.hypot(b.x - ax - lx * k, b.y - ay - ly * k, b.z - az - lz * k) <= BR + .35;
    }

    // A kick: the faster the ball comes in, the harder and higher it goes back; running adds power,
    // and striking across the ball gives it swerve.
    function strike(c) {
      const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz) || .001;
      if (!legTouches(c)) return false;
      const fx = Math.sin(c.face), fz = Math.cos(c.face);
      let ax = dx / d * .65 + fx * .35, az = dz / d * .65 + fz * .35;
      const a = Math.hypot(ax, az) || 1;
      ax /= a; az /= a;
      const incoming = Math.max(0, -(b.vx * ax + b.vz * az));
      const run = Math.max(0, c.vx * ax + c.vz * az);
      const power = 10 + run * .55 + incoming * .6;
      const across = c.vx * -az + c.vz * ax;                       // sideways movement while striking
      b.vx = ax * power; b.vz = az * power;
      b.vy = clamp(3 + incoming * .25 + run * .2 - Math.max(0, b.y - BR - c.h * .4) * 2.5, -4, 9);      // a volley is driven down, not up
      b.wx = az * power * .25; b.wz = -ax * power * .25;          // backspin off the boot
      b.wy = clamp(across * 1.6 + b.wy * .4, -12, 12);
      ctx.stage.fx.hit(b.x - ax * BR, b.y, b.z - az * BR, COLORS[c.s], 1.2);
      ctx.stage.fx.dust(c.x, 0, c.z, 4, '#e8f5d8', .8);
      ctx.sound('hit');
      ctx.buzz(c.id);
      return true;
    }

    function flight(dt) {
      const air = b.y > BR + .02;
      if (air) {
        // spin bends the path (Magnus) and the air slows it down
        const k = .035;
        const ax = (b.wy * b.vz - b.wz * b.vy) * k, ay = (b.wz * b.vx - b.wx * b.vz) * k, az = (b.wx * b.vy - b.wy * b.vx) * k;
        b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
        const drag = Math.exp(-dt * .22);
        b.vx *= drag; b.vz *= drag;
      }
      b.vy -= GRAVITY * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y <= BR) {
        b.y = BR;
        if (b.vy < -2.5) { if (b.vy < -6) ctx.sound('pop'); b.vy *= -BOUNCE; }
        else b.vy = 0;
        // grass grips the ball: sliding turns into rolling
        const slipX = b.vx + b.wz * BR, slipZ = b.vz - b.wx * BR, grip = Math.min(1, dt * 9) / 2.5;
        const dvx = -slipX * grip, dvz = -slipZ * grip;
        b.vx += dvx; b.vz += dvz;
        b.wx -= 1.5 * dvz / BR; b.wz += 1.5 * dvx / BR;
        const roll = Math.exp(-dt * .55);
        b.vx *= roll; b.vz *= roll; b.wx *= roll; b.wz *= roll;
        b.wy *= Math.exp(-dt * 2.5);
      }
    }

    const spin = new THREE.Vector3();
    function turnBall(dt) {
      spin.set(b.wx, b.wy, b.wz);
      const rate = spin.length();
      if (rate > .01) ball.rotateOnWorldAxis(spin.divideScalar(rate), rate * dt);
    }

    reset();
    hud();
    return {
      input(id, msg) {
        const c = players.find(c => c.id === id);
        if (!c) return;
        if (msg.stick) c.input = [clamp(+msg.stick[0] || 0, -1, 1), clamp(+msg.stick[1] || 0, -1, 1)];
        if (msg.press === 'kick' && c.kickCool <= 0 && pause <= 0 && c.stun <= 0) { c.kick = .22; c.kickCool = .6; c.actor.feel('angry', .6); c.actor.avatar?.kick?.(); ctx.sound('swish'); boot(c); }
        if (msg.press === 'jump' && c.h <= 0 && pause <= 0 && c.stun <= 0) { c.vh = 10.5; c.h = .01; ctx.stage.fx.dust(c.x, 0, c.z, 5, '#e8f5d8', .8); ctx.sound('swish'); }
        if (msg.press === 'dash' && c.cool <= 0 && c.stun <= 0) { c.dash = .25; c.cool = 1.6; ctx.stage.fx.dust(c.x, 0, c.z, 7, '#e8f5d8'); ctx.sound('swish'); }
      },
      tick(dt) {
        if (done) return;
        for (const net of nets) net.update(dt, b, BR);
        if (pause > 0) {
          pause -= dt;
          // after a goal people still go flying from the blast
          if (pause > 10) for (const c of players) { carry(c, dt); c.actor.group.position.set(c.x, c.h, c.z); }
          return;
        }
        const before = Math.ceil(left);
        left -= dt;
        for (const c of players) {
          const [ix, iz] = c.input, speed = c.dash > 0 ? 13 : 6;
          c.cool -= dt; c.dash -= dt; c.kickCool -= dt; c.safe -= dt;
          c.vx += (ix * speed - c.vx) * Math.min(1, dt * 9);
          c.vz += (iz * speed - c.vz) * Math.min(1, dt * 9);
          c.x = clamp(c.x + c.vx * dt, -W + PR, W - PR);
          c.z = clamp(c.z + c.vz * dt, -D + PR, D - PR);
          carry(c, dt);
          if (Math.hypot(c.vx, c.vz) > 1) c.face = Math.atan2(c.vx, c.vz);
        }
        for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) bump(players[i], players[j]);
        // small steps, so a hard shot never passes through anything
        for (let n = 0; n < 3; n++) {
          flight(dt / 3);
          // the boot stays live for a moment, so a kick pressed a little early still connects
          for (const c of players) if (c.kick > 0) c.kick = strike(c) ? 0 : c.kick - dt / 3;
          for (const c of players) if (touch(c) && c.dash > 0) { c.dash = 0; ctx.sound('hit'); }
          if (Math.abs(b.z) > D - BR) { b.z = Math.sign(b.z) * (D - BR); b.vz *= -.75; b.wy *= .5; }
          // past the posts or over the bar the ball comes back off the boards
          const mouth = Math.abs(b.z) < GOAL - BR * .4 && b.y < BAR - BR * .3;
          if (Math.abs(b.x) > W - BR && !mouth && Math.abs(b.x) < W) { b.x = Math.sign(b.x) * (W - BR); b.vx *= -.75; if (b.y > BAR - BR) ctx.sound('pop'); }
        }
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 22) { b.vx *= 22 / speed; b.vz *= 22 / speed; }
        // the field curves up slightly at the edges, so the ball never gets stuck against a wall
        if (b.y < BR + .1) {
          if (Math.abs(b.z) > D - BR - 1) b.vz -= Math.sign(b.z) * 5 * dt;
          if (Math.abs(b.x) > W - BR - 1 && Math.abs(b.z) > GOAL - BR) { b.vx -= Math.sign(b.x) * 5 * dt; b.vz -= Math.sign(b.z) * 5 * dt; }
        }
        ball.position.set(b.x, b.y, b.z);
        turnBall(dt);
        ctx.stage.camera([b.x * .28, 21, 16 + b.z * .2], [b.x * .34, 0, .6 + b.z * .25]);
        for (const c of players) {
          const moving = Math.hypot(c.vx, c.vz) > 1;
          c.actor.group.rotation.y = c.face;
          if (c.h > 0) { if (!c.air) { c.air = true; c.actor.play('Jump_Idle'); } }
          else if (c.air || moving !== c.moving) { c.air = false; c.moving = moving; c.actor.play(moving ? 'Running_A' : 'Idle'); }
          c.actor.group.position.set(c.x, c.h, c.z);
        }
        if (b.x > W + .2) return goal(0);
        if (b.x < -W - .2) return goal(1);
        // a ball stuck against a wall goes back to the middle a little
        if (speed < .3 && (Math.abs(b.z) > D - BR - .1 || Math.abs(b.x) > W - BR - .1)) { b.vx -= Math.sign(b.x) * 2; b.vz -= Math.sign(b.z) * 2; }
        if (Math.ceil(left) !== before) hud();
        if (left <= 0) {
          if (goals[0] !== goals[1] || golden) return finish();
          golden = true;
          left = 60;
          ctx.banner('⚡ ¡Gol de oro!', 3);
          ctx.sound('bell');
        }
      },
    };
  },
};
