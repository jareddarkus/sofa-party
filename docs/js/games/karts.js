// Karts: three laps of one of four circuits, with drifting, jumping and surprise boxes.
// Every car is identical; what differs is how you drive and what the boxes give you.
import { box, ball, mesh, label, THREE } from '../stage.js';
import { TRACKS, buildTrack, HALF, FLOOR, SAMPLES } from './tracks.js';
import { world, car } from './kartworld.js';
import { esc, clamp } from './common.js';

const LAPS = 3, TOP = 30, BOOST = 43, STAR = 37, GRAVITY = 30, HOP = 7.5, RADIUS = 1.25;
export const ITEMS = {
  turbo: ['🚀', 'Turbo'], banana: ['🍌', 'Plátano'], rocket: ['🎯', 'Cohete'], shield: ['🛡️', 'Escudo'], star: ['⭐', 'Estrella'],
};
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

export default {
  create(ctx) {
    const def = ctx.pick(TRACKS), track = buildTrack(def);
    ctx.stage.sky = def.sky;
    const scene = world(ctx.stage, track, def, ctx.rng);
    const n = ctx.players.length;

    const karts = ctx.players.map((p, i) => {
      const index = -8 - Math.floor(i / 2) * 7, side = i % 2 ? 3 : -3, s = track.sample(index);
      const model = car(p.color, i);
      ctx.stage.add(model.g);
      const driver = ctx.stage.actor(p, .8);
      driver.idle = 'Sit_Chair_Idle';
      driver.place(0, .5, -.35).play('Sit_Chair_Idle');
      model.body.add(driver.group);
      const tag = label(p.name, { size: .45, bg: p.color, color: '#fff', width: 4 });
      tag.userData.isTag = true;
      ctx.stage.add(tag);
      const shade = mesh(new THREE.CircleGeometry(1.7, 24), '#000000', 0, 0, 0, { transparent: true, opacity: .28, depthWrite: false });
      shade.rotation.x = -Math.PI / 2;
      shade.castShadow = false;
      ctx.stage.add(shade);
      const at = track.point(index, side), heading = Math.atan2(s.fx, s.fz);
      return { p, id: p.id, ...model, driver, tag, shade, x: at.x, y: at.y, z: at.z, heading, course: heading, camera: heading, speed: 0, vy: 0, air: false,
        index, side, steer: 0, input: [0, 0], drifting: false, drift: 0, charge: 0, boost: 0, spin: 0, shield: 0, star: 0, item: null, rolling: 0, done: 0, lap: 1, roll: 0 };
    });
    const humans = karts.filter(k => !k.p.bot);

    // ---------- boxes, bananas and rockets ----------
    const boxes = [], bananas = [], rockets = [];
    for (const where of [.14, .4, .62, .85]) {
      let i = Math.round(where * SAMPLES);
      while (track.sample(i).gap || track.sample(i).ramp) i += 12;
      for (const side of [-4.5, -1.5, 1.5, 4.5]) {
        const g = new THREE.Group();
        g.add(box(1.2, 1.2, 1.2, '#ffd23f', 0, 0, 0, { transparent: true, opacity: .75, emissive: '#d98a00', emissiveIntensity: .5 }));
        const mark = label('?', { size: 1.1, width: 1, color: '#ffffff' });
        mark.position.z = .62;
        const back = mark.clone();
        back.position.z = -.62;
        back.rotation.y = Math.PI;
        g.add(mark, back);
        g.position.copy(track.point(i, side, 1.1));
        ctx.stage.add(g);
        boxes.push({ g, back: 0 });
      }
    }

    let time = -3.8, finished = 0, firstAt = null, over = false, hudAt = 0, shown = '';
    const progress = k => k.done ? 1e7 - k.done : k.index;
    const order = () => [...karts].sort((a, b) => progress(b) - progress(a));
    const place = k => order().indexOf(k) + 1;

    function title(k) {
      if (k.done) return `🏁 ¡Meta! ${k.done}º`;
      return '🏎️ ¡A correr!';
    }
    function phone(k) {
      const item = k.item && !k.done ? ITEMS[k.item] : null;
      ctx.view(k.id, { k: 'stick', title: title(k), kart: { status: title(k), icon: item?.[0] ?? '', name: item?.[1] ?? '' },
        buttons: [{ id: 'drift', label: '🌀 Derrape', hold: true }, { id: 'jump', label: '⤴️ Salto' }, { id: 'item', label: '🎁 Objeto' }], bot: () => botMove(k), botEvery: .12 });
    }

    // bots aim a little way ahead, and use what they get
    function botMove(k) {
      if (k.item && k.rolling <= 0 && ctx.rng() < .04) return { press: 'item' };
      if (ctx.time > (k.lineUntil ?? 0)) { k.lineUntil = ctx.time + 2 + ctx.rng() * 3; k.line = (ctx.rng() - .5) * HALF * 1.1; }
      const to = track.point(k.index + 14, k.line);
      const turn = angle(Math.atan2(to.x - k.x, to.z - k.z) - k.heading);
      return { stick: [clamp(-turn * 3.4, -1, 1), 0] };
    }

    function give(k) {
      const behind = (place(k) - 1) / Math.max(1, n - 1);           // the further back, the better the odds of something quick
      const pool = behind < .34 ? ['banana', 'banana', 'shield', 'shield', 'turbo', 'rocket']
        : behind < .67 ? ['turbo', 'turbo', 'rocket', 'rocket', 'banana', 'shield'] : ['turbo', 'turbo', 'star', 'star', 'rocket'];
      k.item = ctx.pick(pool);
      k.rolling = 1;
    }
    function use(k) {
      if (!k.item || k.rolling > 0 || k.spin > 0 || time < 0) return;
      const item = k.item;
      k.item = null;
      if (item === 'turbo') { k.boost = 1.5; ctx.sound('swish'); }
      else if (item === 'star') { k.star = 5.5; ctx.sound('good'); }
      else if (item === 'shield') { k.shield = 9; ctx.sound('pop'); }
      else if (item === 'banana') {
        const g = mesh(new THREE.TorusGeometry(.5, .2, 8, 14, Math.PI * 1.2), '#ffe135', 0, 0, 0, { emissive: '#8a6a00', emissiveIntensity: .4 });
        g.rotation.x = -Math.PI / 2;
        const x = k.x - Math.sin(k.heading) * 3, z = k.z - Math.cos(k.heading) * 3, i = track.near(x, z, track.wrap(k.index));
        const ground = track.on(x, z, i).height;
        g.position.set(x, (Number.isFinite(ground) ? ground : k.y) + .3, z);
        ctx.stage.add(g);
        bananas.push({ g, x, z, age: 0 });
        if (bananas.length > 14) bananas.shift().g.removeFromParent();
        ctx.sound('tap');
      } else {
        const g = new THREE.Group();
        const nose = mesh(new THREE.ConeGeometry(.45, 1.1, 14), '#ef4444', 0, 0, .9), tube = mesh(new THREE.CapsuleGeometry(.4, .9, 6, 14), '#ffffff', 0, 0, 0);
        nose.rotation.x = tube.rotation.x = Math.PI / 2;
        g.add(nose, tube, ball(.3, '#ffb020', 0, 0, -.95, { emissive: '#ff7a00', emissiveIntensity: 1.5 }));
        ctx.stage.add(g);
        rockets.push({ g, owner: k, index: track.wrap(k.index) + 4, side: k.side, along: 0, life: 4 });
        ctx.sound('swish');
      }
      phone(k);
    }
    // something hit this car
    function knock(k) {
      if (k.star > 0 || k.spin > 0) return;
      if (k.shield > 0) { k.shield = 0; ctx.sound('pop'); return; }
      k.spin = 1.1;
      k.driver.feel('surprised', 1.4);
      k.boost = 0;
      ctx.stage.fx.hit(k.x, k.y + 1.2, k.z, '#ffb02e', 1.8);
      ctx.stage.fx.dust(k.x, k.y, k.z, 10, '#ffffff', 1.6);
      ctx.sound('hit');
      ctx.buzz(k.id);
    }

    function drive(k, dt) {
      const [ix, iy] = k.done ? [clamp(-angle(Math.atan2(track.point(k.index + 14).x - k.x, track.point(k.index + 14).z - k.z) - k.heading) * 2, -1, 1), 0] : k.input;
      k.steer += (ix - k.steer) * Math.min(1, dt * 9);
      k.boost -= dt; k.spin -= dt; k.shield -= dt; k.star -= dt;
      if (k.rolling > 0 && (k.rolling -= dt) <= 0) phone(k);

      // drifting: hold the button while turning; the longer it lasts, the bigger the kick on letting go
      if (k.drifting && !k.drift && Math.abs(k.steer) > .25 && k.speed > 16 && !k.air) k.drift = Math.sign(k.steer);
      if (k.drift && (!k.drifting || k.speed < 12 || k.spin > 0)) {
        if (k.charge > 2) k.boost = 1.3; else if (k.charge > 1) k.boost = .7;
        if (k.charge > 1) ctx.sound('swish');
        k.drift = 0; k.charge = 0;
      }
      if (k.drift && !k.air) k.charge += dt * (.6 + Math.max(0, k.steer * k.drift) * .9);

      const s = track.sample(k.index);
      let turn = k.drift ? k.drift * (1.35 + k.steer * k.drift * .85) : k.steer * 1.5 * Math.min(1, k.speed / 9);       // gentle: tight corners are what drifting is for
      if (k.air) turn *= .45;
      if (k.spin <= 0) k.heading -= turn * dt;
      // a gentle hand on the wheel when you are not steering
      if (Math.abs(k.steer) < .2 && !k.drift && !k.air) k.heading += angle(Math.atan2(s.fx, s.fz) - k.heading) * Math.min(1, dt * 1.3) * (1 - Math.abs(k.steer) * 5);

      const max = k.spin > 0 ? 5 : k.boost > 0 ? BOOST : k.star > 0 ? STAR : iy > .6 ? 8 : TOP;
      const rate = k.boost > 0 ? 5 : max < k.speed ? (k.spin > 0 ? 3 : 1.8) : 1.15;
      if (!k.air || k.boost > 0) k.speed += (max - k.speed) * Math.min(1, dt * rate);
      k.course += angle(k.heading - k.course) * Math.min(1, dt * (k.air ? .8 : k.drift ? 4 : 10));

      k.x += Math.sin(k.course) * k.speed * dt;
      k.z += Math.cos(k.course) * k.speed * dt;
      k.index += track.near(k.x, k.z, track.wrap(k.index)) - track.wrap(k.index);
      let road = track.on(k.x, k.z, k.index);
      // the fence: slide along it, losing a little
      const limit = HALF - .6;
      if (Math.abs(road.side) > limit && k.y < (Number.isFinite(road.height) ? road.height : k.y) + 2) {
        const sl = track.sample(k.index), out = road.side - Math.sign(road.side) * limit;
        k.x -= sl.rx * out; k.z -= sl.rz * out;
        const along = angle(Math.atan2(sl.fx, sl.fz) - k.course);
        k.course += along * Math.min(1, dt * 12);
        k.heading += angle(Math.atan2(sl.fx, sl.fz) - k.heading) * Math.min(1, dt * 5);
        k.speed *= 1 - Math.min(.5, Math.abs(along)) * dt * 3;
        if (k.speed > 12 && Math.abs(along) > .12 && ctx.rng() < dt * 14) ctx.stage.fx.hit(k.x + sl.rx * Math.sign(road.side), k.y + .6, k.z + sl.rz * Math.sign(road.side), '#ffb02e', .5);
        road = track.on(k.x, k.z, k.index);
      }
      k.side = road.side;

      // up and down: real gravity, so a ramp only clears the gap with enough speed
      const ground = road.height;
      if (!k.air) {
        const free = k.y + (k.vy - GRAVITY * dt) * dt;
        if (ground < free - .02) { k.air = true; k.vy -= GRAVITY * dt; k.y = free; }
        else { k.vy = clamp((ground - k.y) / dt, -14, 14); k.y = ground; }
      } else {
        k.vy -= GRAVITY * dt;
        k.y += k.vy * dt;
        if (Number.isFinite(ground) && k.y <= ground && k.y > ground - 1.3) {
          k.y = ground;
          if (k.vy < -6) ctx.stage.fx.dust(k.x, ground, k.z, 9, '#f1e6d0', 1.5);
          if (k.vy < -9) { ctx.sound('tap'); k.speed *= .96; }
          k.vy = 0; k.air = false;
        }
      }
      // missed the jump: fished out and put back on the far side
      if (k.y < FLOOR - .3) {
        const jump = track.jumps.reduce((a, b) => Math.abs(angle((track.wrap(k.index) - a.lip) / SAMPLES * 6.283)) < Math.abs(angle((track.wrap(k.index) - b.lip) / SAMPLES * 6.283)) ? a : b);
        let ahead = track.wrap(jump.to - track.wrap(k.index));
        if (ahead > SAMPLES / 2) ahead -= SAMPLES;
        k.index += ahead + 4;
        const back = track.point(k.index, 0, 3), sl = track.sample(k.index);
        Object.assign(k, { x: back.x, y: back.y, z: back.z, vy: 0, air: true, speed: 9, boost: 0, drift: 0, charge: 0, heading: Math.atan2(sl.fx, sl.fz), course: Math.atan2(sl.fx, sl.fz) });
        ctx.sound('fall');
        ctx.buzz(k.id);
      }

      // laps
      if (!k.done) {
        const lap = clamp(Math.floor(k.index / SAMPLES) + 1, 1, LAPS);
        if (lap > k.lap) { k.lap = lap; ctx.sound(lap === LAPS ? 'bell' : 'good'); }
        if (k.index >= LAPS * SAMPLES) {
          k.done = ++finished;
          k.driver.feel(k.done === 1 ? 'happy' : 'surprised', 4);
          firstAt ??= time;
          ctx.sound(k.done === 1 ? 'goal' : 'good');
          phone(k);
        }
      }
    }

    // smoke off the back wheels while drifting, fire behind a turbo
    function trail(k, dt) {
      if ((k.puff = (k.puff ?? 0) - dt) > 0) return;
      k.puff = .045;
      const fx = Math.sin(k.heading), fz = Math.cos(k.heading), drifting = k.drift !== 0 && !k.air;
      if (drifting) for (const side of [-1, 1]) ctx.stage.fx.puff('smoke_07', k.x - fx * 1.4 + fz * side * 1.1, k.y + .35, k.z - fz * 1.4 - fx * side * 1.1, { size: .8, grow: 3, life: .5, v: [-fx * 2, 1, -fz * 2], opacity: .6, spin: side * 2 });
      if (k.boost > 0) ctx.stage.fx.puff('flame_05', k.x - fx * 2.6, k.y + .8, k.z - fz * 2.6, { color: '#ffb02e', size: 1.5, grow: -2.5, life: .28, v: [-fx * 5, .5, -fz * 5], glow: true });
      if (k.star > 0) ctx.stage.fx.puff('star_06', k.x + (ctx.rng() - .5) * 2.4, k.y + 1 + ctx.rng(), k.z + (ctx.rng() - .5) * 2.4, { color: ['#ff9a2f', '#ffe04a', '#6fd0ff'][Math.floor(ctx.rng() * 3)], size: .9, life: .45, v: [0, 1.5, 0], glow: true });
    }
    function draw(k, dt) {
      trail(k, dt);
      k.g.position.set(k.x, k.y, k.z);
      const lean = k.drift * .32;
      k.roll += dt * 14;
      k.g.rotation.set(0, k.heading - lean + (k.spin > 0 ? k.spin / 1.1 * Math.PI * 4 : 0), 0);
      k.body.rotation.z += (k.steer * .08 * Math.min(1, k.speed / 20) - k.body.rotation.z) * Math.min(1, dt * 8);
      k.body.rotation.x += (clamp(-k.vy * .022, -.3, .3) - k.body.rotation.x) * Math.min(1, dt * 8);
      for (const w of k.wheels) { w.spin.rotation.x += k.speed * dt / w.r; if (w.front) w.hub.rotation.y = -k.steer * .45; }
      for (const f of k.flames) { f.visible = k.boost > 0; f.scale.y = 1 + Math.sin(k.roll * 3) * .3; }
      for (const s of k.sparks) {
        s.visible = k.drift !== 0 && !k.air;
        const colour = k.charge > 2 ? '#ff9a2f' : k.charge > 1 ? '#ffe04a' : '#6fd0ff';
        s.children.forEach((c, i) => {
          const t = (k.roll * .7 + i / 5) % 1;
          c.position.set((i % 2 ? 1 : -1) * t * .5, t * (1 - t) * 2.2, -t * 1.6);
          c.material = sparkle[colour];
        });
      }
      k.bubble.visible = k.shield > 0 || k.star > 0;
      k.bubble.material = k.star > 0 ? sparkle[['#ff9a2f', '#ffe04a', '#6fd0ff'][Math.floor(k.roll) % 3]] : shieldSkin;
      k.tag.position.set(k.x, k.y + 3.4, k.z);
      const ground = track.on(k.x, k.z, k.index).height;
      k.shade.visible = Number.isFinite(ground);
      if (k.shade.visible) k.shade.position.set(k.x, ground + .12, k.z);
    }
    const sparkle = Object.fromEntries(['#ff9a2f', '#ffe04a', '#6fd0ff'].map(c => [c, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, transparent: true, opacity: .55 })]));
    const shieldSkin = new THREE.MeshStandardMaterial({ color: '#8fe8ff', transparent: true, opacity: .28, roughness: .1 });

    // ---------- one window each ----------
    const watching = humans.length ? humans : [null];               // nobody playing: follow the leader
    const cols = watching.length <= 2 ? 1 : watching.length <= 4 ? 2 : watching.length <= 6 ? 3 : 4;
    const rows = watching.length === 1 ? 1 : 2;
    const eyes = Array.from({ length: cols * rows }, (_, i) => ({ rect: [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows], eye: null, look: null }));
    function cameras(dt, snap) {
      eyes.forEach((view, i) => {
        const k = watching.length === 1 ? watching[0] ?? order()[0] : watching[i] ?? order()[0];
        const spare = watching.length > 1 && !watching[i];
        k.camera += angle(k.heading - k.drift * .12 - k.camera) * (snap ? 1 : Math.min(1, dt * 6)) * (view.kart === k || snap ? 1 : 0);
        if (view.kart !== k) k.camera = k.heading;
        const fx = Math.sin(k.camera), fz = Math.cos(k.camera);
        const back = spare ? 24 : 8.6 + (k.boost > 0 ? 1.2 : 0), up = spare ? 16 : 4.3;
        const eye = [k.x - fx * back, Math.max(k.y, 0) + up, k.z - fz * back];
        const look = [k.x + fx * 5, Math.max(k.y, 0) + 1.1, k.z + fz * 5];
        const ease = snap || view.kart !== k ? 1 : Math.min(1, dt * 14);
        view.eye = view.eye ? view.eye.map((v, j) => v + (eye[j] - v) * ease) : eye;
        view.look = view.look ? view.look.map((v, j) => v + (look[j] - v) * ease) : look;
        view.kart = k;
        view.hide = spare ? null : k.tag;
      });
      ctx.stage.split = eyes;
      ctx.stage.camera(eyes[0].eye, eyes[0].look, true);
    }

    const outline = Array.from({ length: 90 }, (_, i) => { const s = track.sample(i * 8); return `${s.x.toFixed(0)},${(s.z).toFixed(0)}`; }).join(' ');
    function hud() {
      const count = time < 0 ? String(Math.ceil(time)  === 0 ? 3 : Math.min(3, Math.ceil(-time))) : time < 1 ? '¡Ya!' : '';
      const tiles = eyes.map((view, i) => {
        const k = view.kart, [x, y, w, h] = view.rect.map(v => v * 100);
        const own = watching.length === 1 || watching[i];
        const item = own && k.item ? (k.rolling > 0 ? Object.values(ITEMS)[Math.floor(time * 12 + 60) % 5][0] : ITEMS[k.item][0]) : '';
        return `<div class="kview" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">
          <span class="kname" style="background:${k.p.color}">${esc(k.p.name)}</span>
          <span class="kplace">${place(k)}º</span><span class="klap">Vuelta ${k.lap}/${LAPS}</span>
          ${item ? `<span class="kitem">${item}</span>` : ''}${k.done && own ? `<span class="kdone">🏁 ${k.done}º</span>` : ''}</div>`;
      }).join('');
      const dots = karts.map(k => `<circle cx="${k.x.toFixed(0)}" cy="${k.z.toFixed(0)}" r="12" fill="${k.p.color}" stroke="#fff" stroke-width="3"/>`).join('');
      const map = `<svg class="kmap ${watching.length === 1 ? 'solo' : ''}" viewBox="-135 -135 270 270"><polygon points="${outline}" fill="none" stroke="#fff" stroke-width="14" stroke-linejoin="round"/><polygon points="${outline}" fill="none" stroke="#4a4460" stroke-width="7"/>${dots}</svg>`;
      const html = `${tiles}${map}${count ? `<div class="kcount">${count}</div>` : ''}${time < 3 ? `<div class="ktrack">${def.name}</div>` : ''}`;
      if (html !== shown) ctx.hud(shown = html);
    }

    karts.forEach(k => { phone(k); draw(k, 0); });
    cameras(0, true);
    hud();

    function finish() {
      over = true;
      const list = order();
      ctx.end({ winners: [list[0].id], scores: Object.fromEntries(list.map((k, i) => [k.id, n - i])), ranking: list.map(k => k.id), title: `¡Gana ${list[0].p.name}!` });
    }

    function world_(dt) {
      // cars bump into each other
      for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
        const a = karts[i], b = karts[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .001;
        if (d >= RADIUS * 2 || Math.abs(a.y - b.y) > 1.5) continue;
        const nx = dx / d, nz = dz / d, push = (RADIUS * 2 - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        if (a.star > 0) knock(b); else if (b.star > 0) knock(a);
      }
      for (const c of boxes) {
        c.back -= dt;
        c.g.visible = c.back <= 0;
        c.g.rotation.y += dt * 1.6;
        if (c.back > 0) continue;
        for (const k of karts) if (!k.done && Math.hypot(k.x - c.g.position.x, k.z - c.g.position.z) < 1.9 && Math.abs(k.y + 1 - c.g.position.y) < 2) {
          c.back = 3;
          ctx.sound('pop');
          if (!k.item) { give(k); ctx.buzz(k.id); }
          break;
        }
      }
      for (let i = bananas.length - 1; i >= 0; i--) {
        const b = bananas[i];
        b.age += dt;
        const k = karts.find(k => Math.hypot(k.x - b.x, k.z - b.z) < 1.5 && k.y < b.g.position.y + .8 && b.age > .3);
        if (k) { knock(k); b.g.removeFromParent(); bananas.splice(i, 1); }
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.life -= dt;
        r.along += 58 * dt;
        while (r.along >= track.step) { r.along -= track.step; r.index++; }
        const i0 = track.wrap(r.index);
        const target = karts.filter(k => k !== r.owner && track.wrap(k.index - i0) < 45).sort((a, b) => track.wrap(a.index - i0) - track.wrap(b.index - i0))[0];
        if (target) r.side += clamp(target.side - r.side, -14 * dt, 14 * dt);
        const s = track.sample(r.index);
        r.g.position.copy(track.point(r.index, r.side, 1));
        r.g.position.x += s.fx * r.along; r.g.position.z += s.fz * r.along;
        r.g.rotation.y = Math.atan2(s.fx, s.fz);
        const hit = karts.find(k => k !== r.owner && Math.hypot(k.x - r.g.position.x, k.z - r.g.position.z) < 2 && Math.abs(k.y + 1 - r.g.position.y) < 2);
        if (hit) knock(hit);
        if (hit || r.life <= 0) { r.g.removeFromParent(); rockets.splice(i, 1); }
      }
    }

    return {
      input(id, msg) {
        const k = karts.find(k => k.id === id);
        if (!k) return;
        if (msg.stick) k.input = [clamp(+msg.stick[0] || 0, -1, 1), clamp(+msg.stick[1] || 0, -1, 1)];
        if (msg.press === 'drift') k.drifting = msg.down !== false;
        if (msg.press === 'jump' && !k.air && k.spin <= 0 && time > 0) { k.vy = HOP; k.air = true; k.y += .05; ctx.sound('swish'); }
        if (msg.press === 'item') use(k);
      },
      tick(dt) {
        if (over) return;
        const before = time;
        time += dt;
        if (time >= 0) {
          if (before < 0) ctx.sound('bell');
          const n = Math.max(1, Math.ceil(dt / .017));
          for (let i = 0; i < n; i++) { for (const k of karts) drive(k, dt / n); world_(dt / n); }
        } else if (Math.ceil(before) !== Math.ceil(time)) ctx.sound('tick');
        karts.forEach(k => draw(k, dt));
        cameras(dt);
        scene.update(dt);
        if (ctx.time >= hudAt) { hudAt = ctx.time + .1; hud(); }
        const racers = humans.length ? humans : karts;
        if (racers.every(k => k.done) || (firstAt !== null && time - firstAt > 20) || time > 240) finish();
      },
    };
  },
};
