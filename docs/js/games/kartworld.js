// What a circuit looks like, and the car. All shapes are our own.
import { box, cyl, ball, mesh, label, THREE } from '../stage.js';
import { load } from '../props.js';
import { audience, stand } from '../scenery.js';
import { water } from '../water.js';
import { HALF, FLOOR, SAMPLES } from './tracks.js';

// a strip of road between two sideways offsets, coloured slice by slice; skirts hang down to the ground
function strip(track, a, b, lift, colour, { dropA = false, keep = () => true, surface } = {}) {
  const at = [], tint = [], c = new THREE.Color();
  for (let i = 0; i < SAMPLES; i++) {
    const s = track.sample(i), t = track.sample(i + 1);
    if (s.gap || t.gap || !keep(i)) continue;
    const p = (q, side, low) => { const v = [q.x + q.rx * side, low ? FLOOR : q.h + lift, q.z + q.rz * side]; return v; };
    const q = [p(s, a), p(s, b, dropA), p(t, a), p(t, b, dropA)];
    at.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]);
    c.set(typeof colour === 'function' ? colour(i) : colour);
    for (let k = 0; k < 6; k++) tint.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  if (surface) m.userData.surface = surface;
  return m;
}

// many copies of one shape for the price of one
function scatter(geometry, colour, spots, opts) {
  const m = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .85, ...opts }), spots.length);
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  spots.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.setScalar(s.s ?? 1);
    dummy.rotation.y = s.ry ?? 0;
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    m.setColorAt(i, tint.set(s.colour ?? colour));
  });
  m.frustumCulled = false;
  m.castShadow = m.receiveShadow = true;
  return m;
}

const rgb = ['#ef6f6c', '#f7d154', '#4f8fe0', '#8d7bd6', '#4fb286', '#ee6fb0', '#ff8a1f'];

// many copies of a downloaded model: one draw for all of them. size is the height (or width) each gets.
function crop(stage, name, spots, size, key = 'h') {
  if (!globalThis.document || !spots.length) return;
  load(name).then(({ scene, size: dim }) => {
    scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(scene), mid = bounds.getCenter(new THREE.Vector3());
    const scale = size / (key === 'h' ? dim.y : Math.max(dim.x, dim.z));
    const centre = new THREE.Matrix4().makeTranslation(-mid.x, -bounds.min.y, -mid.z), dummy = new THREE.Object3D(), m = new THREE.Matrix4();
    scene.traverse(o => {
      if (!o.isMesh) return;
      const many = new THREE.InstancedMesh(o.geometry, o.material, spots.length);
      spots.forEach((s, i) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.ry ?? 0, 0);
        dummy.scale.setScalar(scale * (s.s ?? 1));
        dummy.updateMatrix();
        many.setMatrixAt(i, m.copy(dummy.matrix).multiply(centre).multiply(o.matrixWorld));
      });
      many.frustumCulled = false;
      many.castShadow = many.receiveShadow = !name.includes('cloud');
      stage.add(many);
    });
  }).catch(e => console.warn('model', name, e));
}

const glowing = (c, k = .8) => ({ emissive: c, emissiveIntensity: k });

export function world(stage, track, def, rng) {
  const rnd = (a, b) => a + rng() * (b - a), any = list => list[Math.floor(rng() * list.length)];
  const moving = [];                                               // everything that is alive: f(dt, time)
  const at = f => track.wrap(Math.round(f * SAMPLES));
  const land = mesh(new THREE.CircleGeometry(175, 72), def.ground, 0, FLOOR, 0);
  land.rotation.x = -Math.PI / 2;
  land.castShadow = false;
  land.userData.surface = def.surface;
  land.userData.mown = true;                                      // far too big to grow blades on
  stage.add(land);
  stage.add(water({ size: 900, y: FLOOR - .7, wave: .3, segments: 140 }));

  stage.add(strip(track, -HALF, HALF, .02, def.road));
  for (const side of [-1, 1]) {
    stage.add(strip(track, side * HALF, side * (HALF + 1), .06, i => def.curb[(i >> 2) & 1]));
    stage.add(strip(track, side * (HALF + 1), side * (HALF + 1.2), .02, def.side, { dropA: true }));
    stage.add(strip(track, side * (HALF - .7), side * (HALF - .35), .04, '#ffffff'));
  }
  stage.add(strip(track, -.18, .18, .05, '#fff3b0', { keep: i => i % 8 < 4 }));

  for (const j of track.jumps) {
    for (let k = 1; k <= 3; k++) {
      const i = track.wrap(j.from + Math.round((j.lip - j.from + SAMPLES) % SAMPLES * k / 4)), s = track.sample(i);
      for (const side of [-1, 1]) {
        const chevron = box(3.2, .1, .8, '#ffd23f', 0, 0, 0, glowing('#e08a00', .9));
        chevron.position.copy(track.point(i, side * 1.4, .14));
        chevron.rotation.y = Math.atan2(s.fx, s.fz) + side * .55;
        stage.add(chevron);
      }
    }
    const pool = mesh(new THREE.PlaneGeometry(HALF * 2 + 8, 14), def.liquid, 0, 0, 0, glowing(def.liquid, .3));
    const mid = track.sample(j.lip + 7);
    pool.position.set(mid.x, FLOOR + .06, mid.z);
    pool.rotation.set(-Math.PI / 2, 0, Math.atan2(mid.fx, mid.fz));
    pool.userData.surface = null;
    stage.add(pool);
    // bubbles (or spray) rising out of the gap
    const bubbles = Array.from({ length: 14 }, () => stage.add(ball(.3, def.liquid, mid.x, FLOOR, mid.z, glowing(def.liquid, .6))));
    moving.push((dt, time) => bubbles.forEach((b, i) => {
      const t = (time * .8 + i * .37) % 1;
      b.position.set(mid.x + Math.sin(i * 4.1) * 6, FLOOR + Math.sin(t * Math.PI) * 1.4, mid.z + Math.cos(i * 2.7) * 4);
      b.scale.setScalar(.3 + Math.sin(t * Math.PI));
    }));
  }

  // ---------- where things may stand ----------
  const roadside = [];
  for (let i = 0; i < SAMPLES; i += 4) roadside.push(track.sample(i));
  const clear = (x, z, room) => roadside.every(s => Math.hypot(s.x - x, s.z - z) > HALF + room);
  const taken = [];
  const free = (x, z, r) => Math.hypot(x, z) < 168 && clear(x, z, r + 1.5) && taken.every(t => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const claim = (x, z, r) => (taken.push({ x, z, r }), { x, y: FLOOR, z });
  const facing = (x, z, i) => { const p = track.sample(i); return Math.atan2(p.x - x, p.z - z); };
  // beside the road in a stretch of it, looking at it
  function beside(count, near, far, room, from = 0, to = 1) {
    const out = [];
    for (let n = 0; n < count * 6 && out.length < count; n++) {
      const i = at(from + rng() * (to - from)), side = rng() < .5 ? -1 : 1, p = track.point(i, side * (HALF + rnd(near, far)));
      if (free(p.x, p.z, room)) out.push({ ...claim(p.x, p.z, room), ry: facing(p.x, p.z, i), s: rnd(.8, 1.25) });
    }
    return out;
  }
  // a spot for something big, as near as possible to a point of the road
  function landmark(f, side, r, far = 6) {
    for (let d = far; d < far + 70; d += 3) for (const s of [side, -side]) for (const slip of [0, .03, -.03, .06, -.06]) {
      const i = at(f + slip), p = track.point(i, s * (HALF + r + d));
      if (free(p.x, p.z, r)) return { ...claim(p.x, p.z, r), ry: facing(p.x, p.z, i), i };
    }
    return null;
  }
  const group = (spot, ...parts) => { if (!spot) return null; const g = new THREE.Group(); g.add(...parts); g.position.set(spot.x, spot.y, spot.z); g.rotation.y = spot.ry; stage.add(g); return g; };

  // ---------- the start: stands full of people, pits, flags and a gantry ----------
  const seats = [];
  for (const i of [-34, -6, 22, 50]) {
    const p = track.point(i, -(HALF + 7)), s = track.sample(i), turn = Math.atan2(s.rx, s.rz);
    const t = stand(13, 4, rgb[Math.abs(i) % rgb.length]);
    t.group.position.set(p.x, FLOOR + Math.max(0, p.y - 1), p.z);
    t.group.rotation.y = turn;
    t.group.updateMatrix();
    for (const seat of t.seats) {
      const v = new THREE.Vector3(seat.x, seat.y, seat.z).applyMatrix4(t.group.matrix);
      seats.push({ x: v.x, y: v.y, z: v.z, ry: turn, order: seats.length % 40 / 40 });
    }
    stage.add(t.group);
    claim(p.x, p.z, 8);
  }
  const crowd = audience(seats);
  stage.add(crowd.group);
  crowd.react('cheer', 8);
  let next = 6;
  moving.push(dt => { crowd.update(dt); if ((next -= dt) < 0) { next = 3 + rng() * 4; crowd.react(rng() < .5 ? 'cheer' : 'clap', 2); } });

  crop(stage, 'racing/pitsGarage.glb', [-24, -2, 20].map(i => { const p = track.point(i, HALF + 9), s = track.sample(i); claim(p.x, p.z, 5); return { x: p.x, y: FLOOR, z: p.z, ry: Math.atan2(-s.rx, -s.rz) }; }), 9, 'w');
  const flags = [], posts = [];
  for (let i = -44; i <= 64; i += 12) for (const side of [-1, 1]) {
    const p = track.point(i, side * (HALF + 2.4)), s = track.sample(i);
    (i % 24 === 0 ? posts : flags).push({ x: p.x, y: FLOOR, z: p.z, ry: Math.atan2(s.fx, s.fz) });
  }
  crop(stage, 'racing/flagCheckers.glb', flags, 6);
  crop(stage, 'racing/lightPostLarge.glb', posts, 9);
  const start = track.sample(0), heading = Math.atan2(start.fx, start.fz);
  for (let x = 0; x < 10; x++) for (let z = 0; z < 2; z++) {
    const tile = box(HALF / 5, .08, 1.1, (x + z) % 2 ? '#222233' : '#ffffff', 0, 0, 0);
    tile.position.copy(track.point(0, -HALF + HALF / 10 + x * HALF / 5, .08));
    tile.position.x += start.fx * (z - .5) * 1.1; tile.position.z += start.fz * (z - .5) * 1.1;
    tile.rotation.y = heading;
    stage.add(tile);
  }
  const arch = new THREE.Group();
  for (const x of [-1, 1]) {
    for (let k = 0; k < 9; k++) arch.add(cyl(.7, .7, 1, k % 2 ? '#ffffff' : def.curb[0], x * (HALF + 2), .5 + k, 0, 16));
    arch.add(ball(1, '#ffd23f', x * (HALF + 2), 11.6, 0, glowing('#c98a00', .5)));
  }
  arch.add(box(HALF * 2 + 5.4, 2.6, .8, '#2f2957', 0, 9.8, 0));
  for (let k = 0; k < 5; k++) arch.add(ball(.45, '#ff4d4d', -3 + k * 1.5, 8, -.3, glowing('#ff2222', 1)));
  const sign = label('🏁 WeParty! 🏁', { size: 2.1, width: 7, color: '#ffffff' });
  sign.position.set(0, 9.8, -.43);
  sign.rotation.y = Math.PI;
  arch.add(sign);
  arch.position.copy(track.point(0));
  arch.rotation.y = heading;
  stage.add(arch);

  // ---------- along the lap: hoardings, tyre walls on the bends, little fence posts ----------
  const words = ['WeParty!', '🏎️ TURBO', '🍌 BANANA', '⭐ STAR', 'WeParty!', '🚀 GO!'];
  for (let n = 0; n < 9; n++) {
    const spot = landmark(.1 + n * .097, n % 2 ? 1 : -1, 3, 1);
    if (!spot) continue;
    const text = label(words[n % words.length], { size: 2.3, width: 4, bg: rgb[n % rgb.length], color: '#ffffff' });
    text.position.set(0, 3.6, .2);
    group(spot, box(9.6, 2.9, .3, '#ffffff', 0, 3.6, 0), cyl(.2, .2, 3, '#8a8fa6', -3.4, 1.2, 0), cyl(.2, .2, 3, '#8a8fa6', 3.4, 1.2, 0), text);
  }
  const barriers = { red: [], white: [] }, fence = [], rails = [];
  for (let i = 0; i < SAMPLES; i += 4) {
    const s = track.sample(i), far = track.sample(i + 16);
    const bend = s.fx * far.fz - s.fz * far.fx;                   // which way the road turns here
    for (const side of [-1, 1]) {
      if (s.gap) continue;
      const p = track.point(i, side * (HALF + 1.6));
      if (Math.abs(bend) > .28 && side === -Math.sign(bend)) barriers[(i >> 2) & 1 ? 'red' : 'white'].push({ x: p.x, y: p.y, z: p.z, ry: Math.atan2(s.fx, s.fz) + Math.PI / 2 });
      else if (i % 8 === 0 && !track.sample(i + 8).gap) {
        const q = track.point(i + 8, side * (HALF + 1.6));
        fence.push({ x: p.x, y: p.y + .55, z: p.z, colour: def.curb[(i >> 3) & 1] });
        rails.push({ a: p, b: q });
      }
    }
  }
  crop(stage, 'racing/barrierRed.glb', barriers.red, 3.2, 'w');
  crop(stage, 'racing/barrierWhite.glb', barriers.white, 3.2, 'w');
  stage.add(scatter(new THREE.CylinderGeometry(.16, .2, 1.2, 8), '#ffffff', fence));
  for (const lift of [.55, .95]) {
    const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .16, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6 }), rails.length), dummy = new THREE.Object3D();
    rails.forEach(({ a, b }, n) => {
      dummy.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + lift, (a.z + b.z) / 2);
      dummy.scale.z = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      dummy.lookAt(b.x, b.y + lift, b.z);
      dummy.updateMatrix();
      rail.setMatrixAt(n, dummy.matrix);
    });
    rail.frustumCulled = false;
    rail.castShadow = true;
    stage.add(rail);
  }

  // a tunnel of hoops over one stretch of road, different on every circuit
  function hoops(from, to, colour, opts, thick = .55) {
    for (let f = from, n = 0; f <= to; f += .012, n++) {
      const i = at(f), s = track.sample(i);
      if (s.gap) continue;
      const hoop = mesh(new THREE.TorusGeometry(HALF + 2.2, thick, 10, 36, Math.PI), colour(n), 0, 0, 0, opts?.(n));
      hoop.position.copy(track.point(i));
      hoop.rotation.y = Math.atan2(s.fx, s.fz);
      stage.add(hoop);
    }
  }
  const spin = (object, axis, speed) => moving.push(dt => object.rotation[axis] += speed * dt);

  if (def.decor === 'beach') {
    hoops(.29, .39, n => ['#ff8fab', '#ffd166', '#7ee8c8'][n % 3]);                       // coral arches
    // a big wheel that really turns
    const wheel = new THREE.Group(), cabins = [];
    wheel.add(mesh(new THREE.TorusGeometry(14, .5, 8, 48), '#ffffff', 0, 0, 0), mesh(new THREE.TorusGeometry(10, .3, 8, 48), '#ff8fab', 0, 0, 0));
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * 6.283, spoke = box(.3, 14, .3, '#dfe6f5', -Math.sin(a) * 7, Math.cos(a) * 7, 0);
      spoke.rotation.z = a;
      const cabin = box(2.4, 2, 2, rgb[k % rgb.length], Math.cos(a) * 14, Math.sin(a) * 14, 0);
      cabins.push(cabin);
      wheel.add(spoke, cabin);
    }
    wheel.position.y = 17;
    group(landmark(.2, -1, 15), wheel, box(1, 19, 1, '#8d7bd6', -5, 8.5, 1.5), box(1, 19, 1, '#8d7bd6', 5, 8.5, 1.5));
    moving.push(dt => { wheel.rotation.z += dt * .25; cabins.forEach(c => c.rotation.z = -wheel.rotation.z); });
    // lighthouse with a turning beam
    const tower = [];
    for (let k = 0; k < 6; k++) tower.push(cyl(3 - k * .28 - .28, 3 - k * .28, 3.4, k % 2 ? '#ffffff' : '#ef4f4f', 0, 1.7 + k * 3.4, 0, 20));
    const beam = new THREE.Group();
    beam.add(mesh(new THREE.ConeGeometry(2.4, 18, 20, 1, true), '#fff3b0', 0, 0, 9, { transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide, ...glowing('#ffe680', .8) }));
    beam.children[0].rotation.x = -Math.PI / 2;
    beam.position.y = 22;
    group(landmark(.5, 1, 5), ...tower, ball(1.6, '#fff3b0', 0, 22, 0, glowing('#ffd23f', 1)), mesh(new THREE.ConeGeometry(2.4, 2.4, 20), '#2f4a7d', 0, 24.4, 0), beam);
    spin(beam, 'y', 1.1);
    // beach life: umbrellas, towels and balls
    for (const o of beside(34, 3, 16, 2.6, .55, .98)) {
      const c = any(rgb);
      group(o, cyl(.12, .12, 3.4, '#f4f0e8', 0, 1.7, 0, 8), mesh(new THREE.ConeGeometry(2.4, 1.1, 8), c, 0, 3.7, 0), mesh(new THREE.ConeGeometry(2.42, 1.12, 8, 1, false, 0, Math.PI / 4), '#ffffff', 0, 3.72, 0),
        box(1.5, .1, 2.8, any(rgb), 2, .06, .6), ball(.55, any(rgb), -1.6, .55, 1.2));
    }
    crop(stage, 'island/palm-bend.glb', beside(46, 3, 24, 2.2), 9);
    crop(stage, 'island/palm-detailed-straight.glb', beside(46, 3, 30, 2.2), 8);
    crop(stage, 'island/palm-detailed-bend.glb', beside(30, 6, 34, 2.2, .1, .5), 10);
    crop(stage, 'island/rocks-sand-a.glb', beside(20, 3, 30, 3), 5, 'w');
    crop(stage, 'island/rocks-sand-b.glb', beside(20, 3, 30, 3), 4, 'w');
    crop(stage, 'island/patch-grass-foliage.glb', beside(50, 2.5, 20, 1.5), 3, 'w');
    for (const [name, f, h] of [['tower-complete-large', .68, 20], ['tower-watch', .86, 13]]) crop(stage, `island/${name}.glb`, [landmark(f, -1, 5)].filter(Boolean), h);
    const ships = ['ship-small', 'ship-medium', 'ship-pirate-medium', 'boat-row-small'];
    ships.forEach((name, k) => crop(stage, `island/${name}.glb`, Array.from({ length: 4 }, (_, i) => { const a = (i * 4 + k) / 16 * 6.283; return { x: Math.cos(a) * rnd(188, 225), y: FLOOR - .7, z: Math.sin(a) * rnd(188, 225), ry: rnd(0, 6) }; }), 14, 'w'));
  } else if (def.decor === 'forest') {
    hoops(.17, .27, () => '#8a8578', null, 1.3);                                           // old stone tunnel
    // giant mushrooms
    for (const o of beside(26, 3, 12, 2.5, .58, .76)) {
      const c = any(['#e8503f', '#f2a33c', '#8d7bd6']), h = o.s * rnd(3, 6);
      const cap = mesh(new THREE.SphereGeometry(2.3, 18, 10, 0, 6.283, 0, Math.PI / 2), c, 0, h, 0);
      cap.scale.y = .75;
      group(o, cyl(.6, .9, h, '#f4ead8', 0, h / 2, 0, 14), cap, ...[0, 1, 2, 3, 4].map(k => ball(.32, '#ffffff', Math.cos(k * 1.26) * 1.6, h + 1.2, Math.sin(k * 1.26) * 1.6)), ball(.4, '#ffffff', 0, h + 1.7, 0));
    }
    // windmills
    for (const [f, side] of [[.4, -1], [.82, 1]]) {
      const sails = new THREE.Group();
      for (let k = 0; k < 4; k++) { const arm = new THREE.Group(); arm.add(box(.3, 8, .2, '#8a6440', 0, 4, 0), box(1.8, 6, .12, '#fbf3df', .9, 4.6, 0)); arm.rotation.z = k * Math.PI / 2; sails.add(arm); }
      sails.position.set(0, 11.5, 3.4);
      group(landmark(f, side, 6), cyl(2.2, 3.6, 12, '#f1e3c6', 0, 6, 0, 16), mesh(new THREE.ConeGeometry(3, 3.4, 16), '#c65a46', 0, 13.7, 0), box(1.4, 2.4, .3, '#8a5a3c', 0, 1.2, 3.4), sails);
      spin(sails, 'z', .7);
    }
    cabins(beside(7, 7, 20, 6, .86, .98), false);
    crop(stage, 'racing/tent.glb', beside(8, 4, 14, 3.5, .3, .42), 6, 'w');
    for (const [name, n, h] of [['trees_A_large', 46, 9], ['trees_B_large', 46, 8], ['trees_B_medium', 40, 6], ['tree_single_A', 40, 7], ['tree_single_B', 30, 5]]) crop(stage, `nature/${name}`, beside(n, 3, 34, 2.4), h);
    crop(stage, 'nature/rock_single_A', beside(18, 2.5, 20, 1.6), 2.4);
    crop(stage, 'nature/rock_single_B', beside(18, 2.5, 20, 1.6), 1.8);
    for (let k = 0; k < 6; k++) crop(stage, `nature/mountain_${['A_grass_trees', 'B_grass_trees', 'C_grass'][k % 3]}`, [landmark(k / 6 + .08, 1, 17, 14)].filter(Boolean), 40, 'w');
    flowers(420);
  } else if (def.decor === 'desert') {
    hoops(.44, .53, () => '#c4683f', () => ({ flatShading: true }), 1.5);                    // natural rock arches
    // a stepped temple with a golden top
    group(landmark(.2, 1, 17, 8), ...[0, 1, 2, 3, 4].map(k => box(28 - k * 5.2, 3.4, 28 - k * 5.2, k % 2 ? '#e2b36b' : '#d39b54', 0, 1.7 + k * 3.4, 0)),
      box(4, 16, 1, '#a9743f', 0, 7.6, 13.2), mesh(new THREE.OctahedronGeometry(3), '#ffd23f', 0, 21.5, 0, glowing('#c98a00', .8)));
    // the ribs of something enormous, arching over the road
    for (let f = .8, n = 0; f < .9; f += .016, n++) {
      const i = at(f), s = track.sample(i), size = HALF + 2.6 + Math.sin(n / 5 * Math.PI) * 2;
      for (const side of [-1, 1]) {
        const rib = mesh(new THREE.TorusGeometry(size, .42, 8, 20, Math.PI * .38), '#f4ead2', 0, 0, 0);
        rib.position.copy(track.point(i));
        rib.rotation.set(0, Math.atan2(s.fx, s.fz), 0);
        rib.rotateZ(side > 0 ? 0 : Math.PI * .62);
        stage.add(rib);
      }
    }
    const cacti = beside(90, 3, 30, 1.8);
    const trunk = new THREE.CapsuleGeometry(.55, 3.4, 6, 12), arm = new THREE.CapsuleGeometry(.34, 1.5, 4, 10);
    stage.add(scatter(trunk, '#4f9e5a', cacti.map(c => ({ ...c, y: FLOOR + 2 * c.s }))));
    for (const side of [-1, 1]) stage.add(scatter(arm, '#5aad66', cacti.map(c => ({ ...c, x: c.x + side * .9 * c.s, y: FLOOR + (side > 0 ? 3 : 2.3) * c.s }))));
    const mesas = [...beside(24, 14, 40, 7)];
    for (const [h, r, colour, up] of [[5, 6, '#b8583a', 2.5], [3.5, 4.6, '#d4744a', 6.7], [2, 3.6, '#e89460', 9.4]])
      stage.add(scatter(new THREE.CylinderGeometry(r * .86, r, h, 9), colour, mesas.map(o => ({ ...o, y: FLOOR + up * o.s })), { flatShading: true }));
    crop(stage, 'island/rocks-a.glb', beside(30, 3, 30, 2.6), 5, 'w');
    crop(stage, 'island/rocks-c.glb', beside(30, 3, 30, 2.6), 3.5, 'w');
    crop(stage, 'night/tree_dead_large', beside(20, 4, 26, 2.2, .55, .78), 7);
    crop(stage, 'racing/tentLong.glb', beside(6, 4, 14, 4, .08, .18), 8, 'w');
    crop(stage, 'island/chest.glb', beside(10, 2.5, 8, 1.4, .14, .26), 2.4, 'w');
    train(154, '#d98a4a');
  } else {
    hoops(.45, .54, () => '#aee6ff', () => ({ transparent: true, opacity: .55, ...glowing('#5ac8ff', .5) }), 1.6);   // ice tunnel
    cabins(beside(9, 6, 18, 6, .04, .18), true);
    cabins(beside(7, 6, 18, 6, .84, .98), true);
    crop(stage, 'holiday/tree-decorated-snow.glb', beside(16, 3, 9, 2, .04, .2), 8);
    crop(stage, 'holiday/candy-cane-red.glb', beside(26, 2.2, 4, 1, .6, .72), 4);
    crop(stage, 'holiday/candy-cane-green.glb', beside(26, 2.2, 4, 1, .6, .72), 4);
    crop(stage, 'holiday/present-a-cube.glb', beside(14, 3, 10, 2, .58, .74), 3);
    crop(stage, 'holiday/present-b-cube.glb', beside(14, 3, 10, 2, .58, .74), 2.4);
    crop(stage, 'holiday/snowman-hat.glb', beside(16, 2.5, 9, 1.8), 4);
    crop(stage, 'holiday/reindeer.glb', beside(10, 3, 12, 2, .3, .42), 3.4);
    crop(stage, 'holiday/lantern.glb', beside(36, 2, 3, .8), 3.2);
    for (const name of ['tree-snow-a', 'tree-snow-b', 'tree-snow-c']) crop(stage, `holiday/${name}.glb`, beside(60, 3.5, 36, 2.4), 8);
    crop(stage, 'holiday/rocks-large.glb', beside(20, 3, 30, 2.6), 5, 'w');
    crop(stage, 'holiday/snow-pile.glb', beside(40, 2.5, 20, 1.5), 3, 'w');
    // snowy peaks
    for (let k = 0; k < 7; k++) {
      const spot = landmark(k / 7 + .05, 1, 14, 16);
      if (!spot) continue;
      const h = rnd(20, 34);
      group(spot, mesh(new THREE.ConeGeometry(14, h, 7), '#8fa3c4', 0, h / 2, 0, { flatShading: true }), mesh(new THREE.ConeGeometry(14 * .42, h * .42, 7), '#ffffff', 0, h * .8, 0, { flatShading: true }));
    }
    train(154, '#7fb4ff');
    // falling snow
    const flakes = new Float32Array(1800 * 3);
    for (let i = 0; i < flakes.length; i += 3) flakes.set([rnd(-150, 150), rnd(0, 40), rnd(-150, 150)], i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
    const snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: .28, transparent: true, opacity: .9 }));
    snow.frustumCulled = false;
    stage.add(snow);
    moving.push((dt, time) => { for (let i = 0; i < flakes.length; i += 3) { flakes[i] += Math.sin(time + i) * dt * .6; if ((flakes[i + 1] -= dt * 3.2) < FLOOR) flakes[i + 1] = 40; } g.attributes.position.needsUpdate = true; });
  }

  function cabins(spots, snowy) {
    for (const o of spots) {
      const parts = [];
      const piece = (name, x, y, z, ry = 0) => {
        const holder = new THREE.Group();
        holder.position.set(x * 3, y * 3, z * 3);
        holder.rotation.y = ry;
        holder.scale.setScalar(3);
        if (globalThis.document) load(`holiday/${name}.glb`).then(({ scene }) => holder.add(scene.clone()));
        parts.push(holder);
      };
      // two bays wide, one deep: walls all round (each sits on the +z edge of its square), a gable each end, two roof slopes
      for (const x of [-.5, .5]) { piece(x < 0 ? 'cabin-doorway-center' : 'cabin-window-a', x, 0, 0); if (x < 0) piece('cabin-wall', x, 0, 0); piece('cabin-window-b', x, 0, 0, Math.PI); }
      piece('cabin-wall', -.5, 0, 0, -Math.PI / 2);
      piece('cabin-wall', .5, 0, 0, Math.PI / 2);
      piece(snowy ? 'cabin-roof-snow' : 'cabin-roof', .5, 1, 0);
      piece(snowy ? 'cabin-roof-snow' : 'cabin-roof', -.5, 1, 0, Math.PI);
      const gable = new THREE.Shape([new THREE.Vector2(-3, 0), new THREE.Vector2(3, 0), new THREE.Vector2(0, 3.3)]);
      for (const z of [-1.55, 1.25]) parts.push(mesh(new THREE.ExtrudeGeometry(gable, { depth: .3, bevelEnabled: false }), '#a8613f', 0, 3, z));
      group(o, ...parts);
    }
  }
  // a little train running round the outside of the island
  function train(radius, colour) {
    stage.add(mesh(new THREE.TorusGeometry(radius, .25, 6, 160), '#6b5848', 0, FLOOR + .25, 0)).rotation.x = Math.PI / 2;
    const cars = ['train-locomotive', 'train-tender', 'train-wagon', 'train-wagon-logs', 'train-wagon'].map((name, k) => {
      const g = new THREE.Group();
      if (globalThis.document) load(`holiday/${name}.glb`).then(({ scene }) => { const c = scene.clone(); c.scale.setScalar(5); g.add(c); });
      return stage.add(g);
    });
    moving.push((dt, time) => cars.forEach((c, k) => {
      const a = time * .09 - k * 7.2 / radius;
      c.position.set(Math.cos(a) * radius, FLOOR + .4, Math.sin(a) * radius);
      c.rotation.y = -a;                                            // nose along the rails
    }));
  }
  function flowers(count) {
    const spots = [];
    for (let n = 0; n < count; n++) {
      const i = Math.floor(rng() * SAMPLES), p = track.point(i, (rng() < .5 ? -1 : 1) * (HALF + rnd(2.2, 12)));
      if (clear(p.x, p.z, 1.8)) spots.push({ x: p.x, y: FLOOR + .3, z: p.z, s: rnd(.6, 1.3), colour: any(rgb.concat('#ffffff')) });
    }
    stage.add(scatter(new THREE.IcosahedronGeometry(.3, 0), '#ffffff', spots));
  }

  // ---------- the sky: balloons on the verge, hot-air balloons, a blimp and clouds ----------
  const balloons = [];
  for (const o of beside(24, 2.4, 5, 1)) for (let k = 0; k < 3; k++) balloons.push({ x: o.x + rnd(-.9, .9), y: rnd(3.5, 6), z: o.z + rnd(-.9, .9), colour: any(rgb) });
  stage.add(scatter(new THREE.SphereGeometry(.65, 14, 12), '#ffffff', balloons, { roughness: .3 }));
  for (let k = 0; k < 6; k++) {
    const g = new THREE.Group(), a = k * 1.1, r = 60 + (k % 3) * 45, y = 26 + (k % 3) * 8;
    const bag = ball(5, rgb[k % rgb.length], 0, 0, 0);
    bag.scale.y = 1.2;
    const stripe = mesh(new THREE.TorusGeometry(4.95, .7, 8, 32), '#ffffff', 0, 0, 0);
    stripe.rotation.x = Math.PI / 2;
    g.add(bag, stripe, box(2, 1.6, 2, '#8a5a3c', 0, -8.4, 0), cyl(.06, .06, 3, '#4a3428', -.8, -6.4, 0, 6), cyl(.06, .06, 3, '#4a3428', .8, -6.4, 0, 6));
    stage.add(g);
    moving.push((dt, time) => g.position.set(Math.cos(a + time * .02) * r, y + Math.sin(time * .7 + k) * 1.2, Math.sin(a + time * .02) * r));
  }
  const blimp = new THREE.Group();
  const hull = ball(5, '#ffffff', 0, 0, 0);
  hull.scale.set(1, .9, 2.6);
  blimp.add(hull, box(.4, 4, 3, '#2f6fe4', 0, 3, -11), box(7, .4, 3, '#2f6fe4', 0, 0, -11), box(2, 1.2, 4, '#8a8fa6', 0, -5, 0));
  for (const side of [-1, 1]) { const t = label('WeParty!', { size: 4.2, width: 4, color: '#2f6fe4' }); t.position.set(side * 5.15, 0, 0); t.rotation.y = side * Math.PI / 2; blimp.add(t); }
  stage.add(blimp);
  moving.push((dt, time) => { const a = time * .07; blimp.position.set(Math.cos(a) * 85, 30, Math.sin(a) * 85); blimp.rotation.y = -a; });
  const clouds = Array.from({ length: 34 }, () => { const a = rnd(0, 6.28), r = rnd(30, 290); return { x: Math.cos(a) * r, y: rnd(40, 62), z: Math.sin(a) * r, ry: rnd(0, 6), s: rnd(.6, 1.4) }; });
  crop(stage, 'nature/cloud_big', clouds.slice(0, 17), 18, 'w');
  crop(stage, 'nature/cloud_small', clouds.slice(17), 11, 'w');

  let time = 0;
  moving.forEach(f => f(0, 0));
  return { update(dt) { time += dt; for (const f of moving) f(dt, time); } };
}

// ---------- the car: a Kenney go-kart, painted in the player's colour ----------
const MODELS = ['kart-oobi', 'kart-oodi', 'kart-ooli', 'kart-oopi', 'kart-oozi'], SIZE = 2.9;
function paint(material, colour) {
  const m = material.clone(), tone = { value: new THREE.Color(colour) };
  m.roughness = .35;
  m.onBeforeCompile = shader => {
    shader.uniforms.tone = tone;
    shader.fragmentShader = 'uniform vec3 tone;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  // the coloured bodywork takes the player's colour; greys, blacks and whites stay as they are
  float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  diffuseColor.rgb = mix(diffuseColor.rgb, tone * clamp(hi * 1.35, .45, 1.15), smoothstep(.35, .55, (hi - lo) / max(hi, .001)));`);
  };
  m.customProgramCacheKey = () => 'paint';
  return m;
}

export function car(colour, n = 0) {
  const g = new THREE.Group(), body = new THREE.Group(), wheels = [];
  g.add(body);
  if (globalThis.document) load(`karts/${MODELS[n % MODELS.length]}.glb`).then(({ scene }) => {
    const kart = scene.clone();
    kart.getObjectByName('character')?.removeFromParent();          // our own characters drive
    kart.scale.setScalar(SIZE);
    kart.updateMatrixWorld(true);
    const found = [];
    kart.traverse(o => { if (o.name.startsWith('wheel')) found.push(o); else if (o.isMesh && !o.parent?.name.startsWith('wheel')) o.material = paint(o.material, colour); });
    body.add(kart);
    for (const hub of found) {
      hub.rotation.order = 'YXZ';
      wheels.push({ hub, spin: hub, front: hub.name.includes('front'), r: .21 * SIZE });
    }
  });
  const flames = [-.45, .45].map(x => {
    const f = mesh(new THREE.ConeGeometry(.2, 1.1, 10), '#ffb020', x, .75, -2.3, { emissive: '#ff7a00', emissiveIntensity: 1.4 });
    f.rotation.x = -Math.PI / 2;
    f.visible = false;
    body.add(f);
    return f;
  });
  const sparks = [-1, 1].map(x => {
    const s = new THREE.Group();
    for (let i = 0; i < 5; i++) s.add(ball(.1, '#6fd0ff', 0, 0, 0, { emissive: '#2f9fff', emissiveIntensity: 1.5 }));
    s.position.set(x * 1.15, .15, -1.3);
    s.visible = false;
    g.add(s);
    return s;
  });
  const bubble = ball(2.3, '#8fe8ff', 0, 1, 0, { transparent: true, opacity: .28, roughness: .1 });
  bubble.visible = false;
  bubble.castShadow = false;
  g.add(bubble);
  return { g, body, wheels, flames, sparks, bubble };
}
