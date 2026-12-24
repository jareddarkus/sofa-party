// Avionetas: one lap round the island through the rings. Most points wins; ties go to who landed first.
import { box, cyl, ball, mesh, lathe, label, THREE } from '../stage.js';
import { prop } from '../props.js';
import { water } from '../water.js';
import { clamp, scoreboard } from './common.js';

const SPEED = 22, TURBO = 15, WIDE = 11, HIGH = 6, ROOM = 2.8;

// the lap: a wavy loop over the beach
const course = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => {
  const a = i / 12 * Math.PI * 2, r = 168 + [0, 22, -14, 6, -24, 14, 0, 26, -10, 8, -20, 10][i];
  return new THREE.Vector3(Math.cos(a) * r, 15 + [0, 6, 12, 4, -2, 8, 14, 6, 0, 9, 3, -1][i], Math.sin(a) * r);
}), true);
const LENGTH = course.getLength();

function frameAt(s) {
  const t = ((s / LENGTH) % 1 + 1) % 1;
  const at = course.getPointAt(t), ahead = course.getTangentAt(t);
  const right = new THREE.Vector3(-ahead.z, 0, ahead.x).normalize();
  return { at, ahead, right };
}
const place = (s, u, v) => { const f = frameAt(s); return { ...f, p: f.at.clone().addScaledVector(f.right, u).add(new THREE.Vector3(0, v, 0)) }; };

function plane(color) {
  const g = new THREE.Group();
  const body = lathe([[0, -1.7], [.18, -1.6], [.42, -.8], [.58, .2], [.55, .9], [.38, 1.35], [0, 1.45]], color);
  body.rotation.x = Math.PI / 2;
  const wing = (w, d, c, y, z) => {
    const m = mesh(new THREE.CapsuleGeometry(d / 2, w - d, 6, 16), c, 0, y, z);
    m.rotation.z = Math.PI / 2;
    m.scale.set(.18, 1, 1);
    return m;
  };
  g.add(body, wing(4.6, 1.05, '#fff8ea', -.12, .35), wing(4.6, .8, color, 1.05, .45), wing(1.9, .6, color, .12, -1.35));
  for (const x of [-1.3, 1.3]) g.add(cyl(.05, .05, 1.15, '#8a6440', x, .46, .4, 8));
  const fin = mesh(new THREE.CapsuleGeometry(.28, .5, 6, 12), color, 0, .5, -1.4);
  fin.scale.x = .2;
  g.add(fin, ball(.2, '#f7d154', 0, 0, 1.5));
  for (const x of [-.6, .6]) {
    g.add(cyl(.05, .05, .5, '#555a66', x, -.65, .55, 8));
    const wheel = mesh(new THREE.TorusGeometry(.18, .09, 8, 18), '#2b2030', x, -.92, .55);
    wheel.rotation.y = Math.PI / 2;
    g.add(wheel);
  }
  const prop = new THREE.Group();
  prop.add(box(1.7, .14, .05, '#7a5a3a', 0, 0, 0), box(.14, 1.7, .05, '#7a5a3a', 0, 0, 0));
  prop.position.z = 1.68;
  g.add(prop);
  g.userData.prop = prop;
  return g;
}

function island(stage, rng) {
  const rnd = (a, b) => a + rng() * (b - a), any = list => list[Math.floor(rng() * list.length)];
  stage.add(water({ size: 900, y: 0, wave: .5, segments: 220 }));
  const beach = cyl(186, 205, 3, '#f4dc9b', 0, -.2, 0, 72), lawn = cyl(150, 158, 3, '#7ec46a', 0, 1.1, 0, 72);
  beach.userData.surface = 'sand'; lawn.userData.surface = 'grass';
  stage.add(beach, lawn);
  // mountains in the middle, and some right beside the lap to fly between
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 18 + (i % 4) * 26;
    stage.add(prop(`nature/mountain_${any(['A_grass_trees', 'B_grass_trees', 'C_grass'])}`, { at: [Math.cos(a) * r, 2, Math.sin(a) * r], w: rnd(42, 68), ry: rnd(0, 6), shadow: false }));
  }
  for (let s = 140; s < LENGTH; s += 190) for (const side of [-1, 1]) {
    const f = place(s + side * 25, side * rnd(30, 36), 0);
    stage.add(prop(`nature/mountain_${side < 0 ? 'A' : 'B'}_grass_trees`, { at: [f.p.x, .5, f.p.z], w: rnd(24, 34), ry: rnd(0, 6), shadow: false }));
  }
  const palms = ['palm-bend', 'palm-straight', 'palm-detailed-bend', 'palm-detailed-straight'];
  for (let i = 0; i < 230; i++) {
    const a = i / 230 * Math.PI * 2 + rnd(-.02, .02), r = rnd(152, 184), x = Math.cos(a) * r, z = Math.sin(a) * r;
    stage.add(prop(`island/${any(palms)}.glb`, { at: [x, 1.2, z], h: rnd(5, 9), ry: rnd(0, 6), shadow: false }));
    if (i % 3 === 0) for (let k = 0; k < 3; k++) stage.add(ball(.45, '#8a5a34', x + rnd(-1.4, 1.4), 1.6, z + rnd(-1.4, 1.4)));
    if (i % 4 === 0) stage.add(prop(`island/${any(['rocks-a', 'rocks-b', 'rocks-c', 'rocks-sand-a', 'rocks-sand-b', 'patch-grass-foliage'])}.glb`, { at: [x + rnd(-6, 6), 1.2, z + rnd(-6, 6)], w: rnd(3, 7), ry: rnd(0, 6), shadow: false }));
  }
  for (let i = 0; i < 90; i++) {
    const a = rnd(0, 6.28), r = rnd(95, 147);
    stage.add(prop(`nature/${any(['trees_A_large', 'trees_B_large', 'tree_single_A', 'rock_single_B'])}`, { at: [Math.cos(a) * r, 2.4, Math.sin(a) * r], h: rnd(4, 8), shadow: false }));
  }
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + rnd(-.1, .1), r = rnd(212, 250);
    stage.add(prop(`island/${any(['ship-small', 'ship-medium', 'ship-pirate-medium', 'boat-row-small', 'rocks-a', 'rocks-c'])}.glb`, { at: [Math.cos(a) * r, -.3, Math.sin(a) * r], w: rnd(8, 15), ry: rnd(0, 6), shadow: false }));
  }
  for (const [a, name, h] of [[.5, 'tower-complete-large', 22], [2.6, 'tower-watch', 14], [4.4, 'tower-complete-large', 18]]) stage.add(prop(`island/${name}.glb`, { at: [Math.cos(a) * 149, 2.4, Math.sin(a) * 149], h, shadow: false }));
  for (let i = 0; i < 40; i++) {
    const a = rnd(0, 6.28), r = rnd(60, 280);
    stage.add(prop(`nature/cloud_${any(['big', 'small'])}`, { at: [Math.cos(a) * r, rnd(38, 60), Math.sin(a) * r], w: rnd(10, 22), shadow: false }));
  }
}

export default {
  create(ctx) {
    ctx.stage.sky = '#8fc9f4';
    island(ctx.stage, ctx.rng);
    const score = Object.fromEntries(ctx.players.map(p => [p.id, 0]));
    const n = ctx.players.length;

    // gates of rings; every ring can be taken once, by whoever gets there first
    const rings = [];
    for (let s = 70; s < LENGTH - 50; s += 46) {
      const count = 1 + Math.ceil(n / 3);
      const cu = (ctx.rng() - .5) * WIDE, cv = (ctx.rng() - .5) * HIGH;
      for (let k = 0; k < count; k++) {
        const gold = k === 0 && ctx.rng() < .55;
        const u = clamp(cu + (k - (count - 1) / 2) * 6.5, -WIDE + 1, WIDE - 1), v = clamp(cv + (ctx.rng() - .5) * 5, -HIGH + 1, HIGH - 1);
        const r = gold ? 1.9 : 2.7, at = place(s + k * 3, u, v);
        const m = mesh(new THREE.TorusGeometry(r, gold ? .32 : .26, 10, 36), gold ? '#ffc629' : '#ff5e7a', 0, 0, 0, { emissive: gold ? '#c98a00' : '#b3203c', emissiveIntensity: .8 });
        m.position.copy(at.p);
        m.lookAt(at.p.clone().add(at.ahead));
        ctx.stage.add(m);
        rings.push({ s: s + k * 3, u, v, r, points: gold ? 3 : 1, m, taken: false, fade: 0 });
      }
    }
    const goal = place(LENGTH, 0, 0);
    const arch = new THREE.Group();
    for (let i = 0; i <= 24; i++) {
      const a = i / 24 * Math.PI;
      arch.add(ball(1.1, i % 2 ? '#ffffff' : '#2b2030', Math.cos(a) * (WIDE + 2), Math.sin(a) * (HIGH + 7) - HIGH, 0));
    }
    const banner = label('🏁 META 🏁', { size: 3, width: 5, bg: '#2f2957', color: '#ffe08a' });
    banner.position.y = HIGH + 3.4;
    banner.rotation.y = Math.PI;
    arch.add(banner);
    arch.position.copy(goal.p);
    arch.lookAt(goal.p.clone().add(goal.ahead));
    ctx.stage.add(arch);

    const fliers = ctx.players.map((p, i) => {
      const g = plane(p.color);
      ctx.stage.add(g);
      const pilot = ctx.stage.actor(p, .62);
      pilot.idle = 'Sit_Chair_Idle';
      pilot.place(0, -.35, -.25).play('Sit_Chair_Idle');
      g.add(pilot.group);
      const tag = label(p.name, { size: .55, bg: p.color, color: '#fff', width: 4 });
      ctx.stage.add(tag);
      ctx.stage.faces.push(tag);
      return { p, id: p.id, g, tag, s: -i * .4, u: (i - (n - 1) / 2) * 3.2, v: (i % 2) * 2 - 1, du: 0, dv: 0, input: [0, 0], fuel: 1, turbo: 0, done: 0, bumped: 0 };
    });
    let time = -3.5, finished = 0, firstAt = null, over = false, shown = '';

    function hud(banner) {
      const html = `${scoreboard(ctx.players, p => score[p.id])}<div class="bar" style="flex-direction:column;gap:.5em">${banner ? `<div class="pill big">${banner}</div>` : ''}</div>
        <div class="panel low" style="flex-direction:row;gap:1.2em;width:auto">${fliers.map(f => `<span style="display:inline-block;min-width:5em"><b style="color:${f.p.color}">${f.done ? '🏁' : '🚀'}</b><span style="display:block;height:.6em;border-radius:9px;background:#eadfc8"><span style="display:block;height:100%;border-radius:9px;background:${f.p.color};width:${Math.round(f.fuel * 10) * 10}%"></span></span></span>`).join('')}</div>`;
      if (html !== shown) ctx.hud(shown = html);
    }

    function botMove(f) {
      const next = rings.find(r => !r.taken && r.s > f.s + 6 && r.s < f.s + 60 && Math.abs(r.u - f.u) < (r.s - f.s) * .55);
      const u = next?.u ?? 0, v = next?.v ?? 0;
      if (f.fuel > .9 && ctx.rng() < .08) return { press: 'boost' };
      return { stick: [clamp((u - f.u) / 3, -1, 1), clamp(-(v - f.v) / 3, -1, 1)] };
    }
    for (const f of fliers) ctx.view(f.id, { k: 'stick', title: '✈️ ¡A volar!', text: 'Palanca: izquierda, derecha, subir y bajar. Turbo se recarga solo.', buttons: [{ id: 'boost', label: '🚀 Turbo' }], bot: () => botMove(f), botEvery: .2 });

    function draw(f, dt) {
      const at = place(f.s, f.u, f.v);
      f.g.position.copy(at.p);
      f.g.lookAt(at.p.clone().add(at.ahead));
      f.g.rotateZ(f.du * .055);
      f.g.rotateX(-f.dv * .04);
      f.g.userData.prop.rotation.z += dt * (f.turbo > 0 ? 45 : 26);
      f.tag.position.copy(at.p).y += 2.5;
    }
    function camera() {
      const flying = fliers.filter(f => !f.done);
      const s = flying.length ? flying.reduce((a, f) => a + f.s, 0) / flying.length : LENGTH + 12;
      const eye = place(s - 23, 0, 7).p, look = place(s + 14, 0, .2).p;
      ctx.stage.camera(eye.toArray(), look.toArray(), true);
    }
    fliers.forEach(f => draw(f, 0));
    camera();
    hud('✈️');

    function land() {
      over = true;
      // most points, and between equals whoever crossed the line first
      const order = [...fliers].sort((a, b) => score[b.id] - score[a.id] || (a.done || 99) - (b.done || 99) || b.s - a.s);
      ctx.end({ winners: [order[0].id], scores: score, ranking: order.map(f => f.id), title: `¡Gana ${order[0].p.name} con ${score[order[0].id]} puntos!` });
    }

    return {
      input(id, msg) {
        const f = fliers.find(f => f.id === id);
        if (!f) return;
        if (msg.stick) f.input = [clamp(+msg.stick[0] || 0, -1, 1), clamp(+msg.stick[1] || 0, -1, 1)];
        if (msg.press === 'boost' && f.fuel >= .45 && f.turbo <= 0 && time > 0) { f.fuel -= .45; f.turbo = 1.6; ctx.sound('swish'); ctx.buzz(id); }
      },
      tick(dt) {
        if (over) return;
        const before = time;
        time += dt;
        if (time < 0) { camera(); fliers.forEach(f => draw(f, dt)); hud(String(Math.ceil(time + .5) || 1)); return; }
        if (before < 0) ctx.sound('bell');
        const lead = Math.max(...fliers.map(f => f.s));
        for (const f of fliers) {
          f.du += (f.input[0] * 12 - f.du) * Math.min(1, dt * 4) + 0;
          f.dv += (-f.input[1] * 9 - f.dv) * Math.min(1, dt * 4);
          f.turbo = Math.max(0, f.turbo - dt);
          f.fuel = Math.min(1, f.fuel + dt * .11);
          const before = f.s;
          // a gentle catch-up keeps the whole pack on screen
          let speed = SPEED + (f.turbo > 0 ? TURBO : 0) + clamp((lead - f.s - 8) * .7, 0, 14);
          f.s += speed * dt * Math.min(1, time / 1.5);
          f.u = clamp(f.u + f.du * dt, -WIDE, WIDE);
          f.v = clamp(f.v + f.dv * dt, -HIGH, HIGH);
          if (!f.done) for (const r of rings) {
            if (r.taken || r.s <= before || r.s > f.s || Math.hypot(r.u - f.u, r.v - f.v) > r.r + .5) continue;
            r.taken = true;
            score[f.id] += r.points;
            ctx.stage.fx.hit(f.g.position.x, f.g.position.y, f.g.position.z, r.points > 1 ? '#ffd23f' : '#8fe8ff', 1.3);
            ctx.sound(r.points > 1 ? 'good' : 'pop');
            ctx.buzz(f.id);
          }
          if (!f.done && f.s >= LENGTH) {
            f.done = ++finished;
            firstAt ??= time;
            ctx.sound(f.done === 1 ? 'goal' : 'good');
            ctx.view(f.id, { k: 'msg', title: `🏁 ¡Meta! ${f.done}º`, text: `${score[f.id]} puntos` });
          }
        }
        // planes are solid: a knock sends both the other way
        for (let i = 0; i < fliers.length; i++) for (let j = i + 1; j < fliers.length; j++) {
          const a = fliers[i], b = fliers[j];
          const du = a.u - b.u, dv = a.v - b.v, ds = a.s - b.s, d = Math.hypot(du, dv * 1.4, ds * .9);
          if (d >= ROOM) continue;
          const flat = Math.hypot(du, dv) || 1, nx = du / flat || 1, ny = dv / flat, push = (ROOM - d) * .55;
          a.u = clamp(a.u + nx * push, -WIDE, WIDE); b.u = clamp(b.u - nx * push, -WIDE, WIDE);
          a.v = clamp(a.v + ny * push, -HIGH, HIGH); b.v = clamp(b.v - ny * push, -HIGH, HIGH);
          a.du = nx * 7; b.du = -nx * 7; a.dv = ny * 4; b.dv = -ny * 4;
          if (time - a.bumped > .8) { a.bumped = b.bumped = time; ctx.stage.fx.hit((a.g.position.x + b.g.position.x) / 2, (a.g.position.y + b.g.position.y) / 2, (a.g.position.z + b.g.position.z) / 2, '#ffe45c', 1.4); ctx.sound('hit'); ctx.buzz(a.id); ctx.buzz(b.id); }
        }
        for (const r of rings) {
          if (!r.taken) { r.m.rotateZ(dt * .8); continue; }
          if (r.fade < 1) { r.fade = Math.min(1, r.fade + dt * 3); r.m.scale.setScalar(1 + r.fade * .7); r.m.visible = r.fade < 1; }
        }
        fliers.forEach(f => draw(f, dt));
        camera();
        const left = fliers.filter(f => !f.done);
        hud(left.length === 0 ? '🏁' : `Quedan ${Math.max(0, Math.round((LENGTH - lead) / 10) * 10)} m`);
        if (!left.length || (firstAt !== null && time - firstAt > 7) || time > 120) land();
      },
    };
  },
};
