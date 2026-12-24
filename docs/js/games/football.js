// Balón gigante: chunky football with a ball taller than the players.
import { box, cyl, mesh, THREE } from '../stage.js';
import { clamp, teams, chip, nameTag } from './common.js';

const W = 12, D = 7.5, GOAL = 3.2, BR = 1.5, PR = .7, TIME = 180, TARGET = 5;
const COLORS = ['#ef6f6c', '#4f8fe0'];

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
    ctx.stage.add(box(W * 2, .04, D * 2, '#7cc264', 0, -.02, 0), box(.14, .02, D * 2, '#fff', 0, .02, 0));
    const circle = mesh(new THREE.TorusGeometry(2.4, .07, 8, 48), '#ffffff', 0, .02, 0);
    circle.rotation.x = Math.PI / 2;
    ctx.stage.add(circle);
    for (const z of [-D, D]) ctx.stage.add(box(W * 2, .7, .25, '#fffaf0', 0, .35, z * 1.02));
    for (const [side, x] of [-W, W].entries()) {
      for (const z of [-1, 1]) ctx.stage.add(box(.25, .7, D - GOAL, '#fffaf0', x * 1.01, .35, z * (D + GOAL) / 2), cyl(.16, .16, 3.4, COLORS[side], x, 1.7, z * GOAL));
      ctx.stage.add(box(.25, .25, GOAL * 2, COLORS[side], x, 3.4, 0), box(.1, 3.4, GOAL * 2, '#dfe8ee', x * 1.14, 1.7, 0, { transparent: true, opacity: .35 }));
    }
    const ball = new THREE.Group();
    ball.add(leather(BR));
    ctx.stage.add(ball);
    ctx.stage.camera([0, 22, 17], [0, 0, .6], true);

    const players = ctx.players.map((p, i) => {
      const s = t.of(p.id), k = Math.floor(i / 2);
      const actor = ctx.stage.actor(p, .85);
      nameTag(ctx, actor);
      const ring = mesh(new THREE.TorusGeometry(.72, .09, 8, 32), COLORS[s], 0, .06, 0);
      ring.rotation.x = Math.PI / 2;
      actor.group.add(ring);
      return { p, id: p.id, s, actor, home: [(s ? 1 : -1) * (4 + (k % 2) * 3), [0, -3, 3, 0][k]], input: [0, 0], dash: 0, cool: 0, moving: false };
    });
    const b = { x: 0, z: 0, vx: 0, vz: 0, y: BR };
    const goals = [0, 0];
    let left = TIME, pause = 0, done = false, golden = false;

    function reset() {
      Object.assign(b, { x: 0, z: 0, vx: 0, vz: 0 });
      for (const c of players) { [c.x, c.z] = c.home; c.vx = c.vz = 0; c.dash = 0; c.actor.place(c.x, 0, c.z, c.s ? -Math.PI / 2 : Math.PI / 2); c.moving = false; c.actor.play('Idle'); }
      pause = 1.5;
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
      else if (!behind) tz += c.z > b.z ? 2.4 : -2.4;
      const mx = tx - c.x, mz = tz - c.z, m = Math.hypot(mx, mz) || 1;
      return { stick: [mx / m, mz / m] };
    }
    players.forEach(c => ctx.view(c.id, { k: 'stick', title: `Equipo ${c.s ? 'azul 🔵 (atacas a la izquierda)' : 'rojo 🔴 (atacas a la derecha)'}`, buttons: [{ id: 'dash', label: '💨 Placaje' }], bot: () => botMove(c), botEvery: .15 }));

    function goal(side) {
      goals[side]++;
      ctx.sound('goal');
      ctx.banner('¡GOOOL!', 2.5);
      players.forEach(c => c.actor.play(c.s === side ? 'Cheer' : 'Sit_Floor_Idle'));
      players.forEach(c => ctx.buzz(c.id));
      hud();
      pause = 99;
      ctx.wait(2.8, () => (goals[side] >= TARGET || left <= 0 || golden) ? finish() : reset());
    }
    function finish() {
      if (done) return;
      done = true;
      const s = goals[0] === goals[1] ? -1 : goals[0] > goals[1] ? 0 : 1;
      ctx.end({ winners: s < 0 ? [] : t.ids(s), scores: Object.fromEntries(players.map(c => [c.id, goals[c.s]])), title: s < 0 ? `Empate ${goals[0]}-${goals[1]}` : `¡Gana ${t.name(s)} ${goals[s]}-${goals[1 - s]}!` });
    }

    function bump(a, bx, mass, dist) {
      const dx = bx.x - a.x, dz = bx.z - a.z, d = Math.hypot(dx, dz) || .001;
      if (d >= dist) return false;
      const nx = dx / d, nz = dz / d, overlap = dist - d;
      a.x -= nx * overlap * mass; a.z -= nz * overlap * mass; bx.x += nx * overlap * (1 - mass); bx.z += nz * overlap * (1 - mass);
      const rel = (a.vx - bx.vx) * nx + (a.vz - bx.vz) * nz;
      if (rel > 0) { bx.vx += nx * rel * (1 - mass) * 1.7; bx.vz += nz * rel * (1 - mass) * 1.7; a.vx -= nx * rel * mass; a.vz -= nz * rel * mass; }
      return true;
    }

    reset();
    hud();
    return {
      input(id, msg) {
        const c = players.find(c => c.id === id);
        if (!c) return;
        if (msg.stick) c.input = [clamp(+msg.stick[0] || 0, -1, 1), clamp(+msg.stick[1] || 0, -1, 1)];
        if (msg.press === 'dash' && c.cool <= 0) { c.dash = .25; c.cool = 1.6; c.actor.play('Unarmed_Melee_Attack_Kick', true, .5); ctx.sound('swish'); }
      },
      tick(dt) {
        if (done) return;
        if (pause > 0) { pause -= dt; return; }
        const before = Math.ceil(left);
        left -= dt;
        for (const c of players) {
          const [ix, iz] = c.input, speed = c.dash > 0 ? 13 : 6;
          c.cool -= dt; c.dash -= dt;
          c.vx += (ix * speed - c.vx) * Math.min(1, dt * 9);
          c.vz += (iz * speed - c.vz) * Math.min(1, dt * 9);
          c.x = clamp(c.x + c.vx * dt, -W + PR, W - PR);
          c.z = clamp(c.z + c.vz * dt, -D + PR, D - PR);
        }
        for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) bump(players[i], players[j], .5, PR * 2);
        for (const c of players) if (bump(c, b, .4, PR + BR) && c.dash > 0) { b.vx += c.vx * .5; b.vz += c.vz * .5; c.dash = 0; ctx.sound('hit'); for (const o of players) if (o !== c && Math.hypot(o.x - b.x, o.z - b.z) < PR + BR + .3) o.actor.play('Hit', true, .5); }
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 15) { b.vx *= 15 / speed; b.vz *= 15 / speed; }
        b.x += b.vx * dt; b.z += b.vz * dt;
        b.vx *= Math.exp(-dt * .7); b.vz *= Math.exp(-dt * .7);
        if (Math.abs(b.z) > D - BR) { b.z = Math.sign(b.z) * (D - BR); b.vz *= -.75; }
        if (Math.abs(b.x) > W - BR && Math.abs(b.z) > GOAL - BR * .6) { b.x = Math.sign(b.x) * (W - BR); b.vx *= -.75; }
        // the field curves up slightly at the edges, so the ball never gets stuck against a wall
        if (Math.abs(b.z) > D - BR - 1) b.vz -= Math.sign(b.z) * 5 * dt;
        if (Math.abs(b.x) > W - BR - 1 && Math.abs(b.z) > GOAL - BR) { b.vx -= Math.sign(b.x) * 5 * dt; b.vz -= Math.sign(b.z) * 5 * dt; }
        ball.position.set(b.x, BR, b.z);
        ctx.stage.camera([b.x * .28, 21, 16 + b.z * .2], [b.x * .34, 0, .6 + b.z * .25]);
        ball.rotation.z -= b.vx * dt / BR;
        ball.rotation.x += b.vz * dt / BR;
        for (const c of players) {
          const moving = Math.hypot(c.vx, c.vz) > 1;
          if (moving) c.actor.group.rotation.y = Math.atan2(c.vx, c.vz);
          if (moving !== c.moving) { c.moving = moving; c.actor.play(moving ? 'Running_A' : 'Idle'); }
          c.actor.group.position.set(c.x, 0, c.z);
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
