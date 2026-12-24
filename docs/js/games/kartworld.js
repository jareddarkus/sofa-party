// What a circuit looks like, and the car. All shapes are our own.
import { box, cyl, ball, mesh, label, THREE } from '../stage.js';
import { prop } from '../props.js';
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
  return m;
}

export function world(stage, track, def, rng) {
  const rnd = (a, b) => a + rng() * (b - a), any = list => list[Math.floor(rng() * list.length)];
  const land = mesh(new THREE.CircleGeometry(175, 72), def.ground, 0, FLOOR, 0);
  land.rotation.x = -Math.PI / 2;
  land.castShadow = false;
  land.userData.surface = def.surface;
  land.userData.mown = true;                                      // far too big to grow blades on
  stage.add(land);
  const sea = water({ size: 900, y: FLOOR - .7, wave: .3, segments: 140 });
  stage.add(sea);

  stage.add(strip(track, -HALF, HALF, .02, def.road));
  for (const side of [-1, 1]) {
    stage.add(strip(track, side * HALF, side * (HALF + 1), .06, i => def.curb[(i >> 2) & 1]));
    stage.add(strip(track, side * (HALF + 1), side * (HALF + 1.2), .02, def.side, { dropA: true }));
  }
  stage.add(strip(track, -.18, .18, .05, '#fff3b0', { keep: i => i % 8 < 4 }));
  // arrows of light up each ramp, so you know to keep your foot down
  for (const j of track.jumps) for (let k = 1; k <= 3; k++) {
    const i = track.wrap(j.from + Math.round((j.lip - j.from + SAMPLES) % SAMPLES * k / 4)), s = track.sample(i);
    for (const side of [-1, 1]) {
      const chevron = box(3.2, .1, .8, '#ffd23f', 0, 0, 0, { emissive: '#e08a00', emissiveIntensity: .9 });
      chevron.position.copy(track.point(i, side * 1.4, .14));
      chevron.rotation.y = Math.atan2(s.fx, s.fz) + side * .55;
      stage.add(chevron);
    }
    const lava = mesh(new THREE.PlaneGeometry(HALF * 2 + 8, 14), def.liquid, 0, 0, 0, { emissive: def.liquid, emissiveIntensity: .25 });
    const mid = track.sample(j.lip + 7);
    lava.position.set(mid.x, FLOOR + .06, mid.z);
    lava.rotation.set(-Math.PI / 2, 0, Math.atan2(mid.fx, mid.fz));
    lava.userData.surface = null;
    if (k === 1) stage.add(lava);
  }
  // a fence of little posts all the way round
  const posts = [];
  for (let i = 0; i < SAMPLES; i += 4) for (const side of [-1, 1]) {
    if (track.sample(i).gap) continue;
    const p = track.point(i, side * (HALF + 1.1), .55);
    posts.push({ x: p.x, y: p.y, z: p.z, colour: def.curb[(i >> 2) & 1] });
  }
  stage.add(scatter(new THREE.CapsuleGeometry(.24, .65, 4, 8), '#ffffff', posts));
  // start and finish
  const start = track.sample(0), heading = Math.atan2(start.fx, start.fz);
  for (let x = 0; x < 10; x++) for (let z = 0; z < 2; z++) {
    const tile = box(HALF / 5, .08, 1.1, (x + z) % 2 ? '#222233' : '#ffffff', 0, 0, 0);
    tile.position.copy(track.point(0, -HALF + HALF / 10 + x * HALF / 5, .08 + 0));
    tile.position.x += start.fx * (z - .5) * 1.1; tile.position.z += start.fz * (z - .5) * 1.1;
    tile.rotation.y = heading;
    stage.add(tile);
  }
  const arch = new THREE.Group();
  for (const x of [-1, 1]) arch.add(cyl(.55, .7, 9, def.curb[0], x * (HALF + 2), 4.5, 0, 16));
  arch.add(box(HALF * 2 + 5.4, 2.2, .6, '#ffffff', 0, 9.6, 0));
  const sign = label('🏁 WeParty! 🏁', { size: 1.9, width: 7, color: '#2f6fe4' });
  sign.position.set(0, 9.6, -.32);
  sign.rotation.y = Math.PI;
  arch.add(sign);
  arch.position.copy(track.point(0));
  arch.rotation.y = heading;
  stage.add(arch);

  // ---------- scenery beside the road, never on it ----------
  const roadside = [];
  for (let i = 0; i < SAMPLES; i += 6) roadside.push(track.sample(i));
  const clear = (x, z, room) => roadside.every(s => Math.hypot(s.x - x, s.z - z) > HALF + room);
  function beside(count, near, far, room) {
    const out = [];
    for (let n = 0; n < count * 3 && out.length < count; n++) {
      const i = Math.floor(rng() * SAMPLES), side = rng() < .5 ? -1 : 1, p = track.point(i, side * (HALF + rnd(near, far)));
      if (clear(p.x, p.z, room) && Math.hypot(p.x, p.z) < 168) out.push({ x: p.x, y: FLOOR, z: p.z, ry: rnd(0, 6), s: rnd(.75, 1.35) });
    }
    return out;
  }
  const models = (list, names, size, key = 'h') => list.forEach(o => stage.add(prop(any(names), { at: [o.x, o.y, o.z], ry: o.ry, [key]: size * o.s, shadow: false })));
  if (def.decor === 'beach') {
    models(beside(110, 4, 26, 3), ['island/palm-bend.glb', 'island/palm-straight.glb', 'island/palm-detailed-bend.glb', 'island/palm-detailed-straight.glb'], 8);
    models(beside(40, 4, 30, 3), ['island/rocks-sand-a.glb', 'island/rocks-sand-b.glb', 'island/rocks-a.glb', 'island/patch-grass-foliage.glb'], 4.5, 'w');
    for (const [a, name, h] of [[.6, 'tower-complete-large', 24], [2.9, 'tower-watch', 16], [4.6, 'tower-complete-large', 20]]) stage.add(prop(`island/${name}.glb`, { at: [Math.cos(a) * 30, FLOOR, Math.sin(a) * 30], h, shadow: false }));
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; stage.add(prop(`island/${any(['ship-small', 'ship-medium', 'ship-pirate-medium', 'boat-row-small'])}.glb`, { at: [Math.cos(a) * rnd(190, 230), FLOOR - .6, Math.sin(a) * rnd(190, 230)], w: rnd(9, 15), ry: rnd(0, 6), shadow: false })); }
  } else if (def.decor === 'forest') {
    models(beside(130, 4, 28, 3), ['nature/trees_A_large', 'nature/trees_B_large', 'nature/trees_B_medium', 'nature/tree_single_A', 'nature/tree_single_B'], 7.5);
    models(beside(35, 3, 20, 2.5), ['nature/rock_single_A', 'nature/rock_single_B'], 2.2);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 8 + (i % 3) * 16; if (clear(Math.cos(a) * r, Math.sin(a) * r, 18)) stage.add(prop(`nature/mountain_${any(['A_grass_trees', 'B_grass_trees', 'C_grass'])}`, { at: [Math.cos(a) * r, FLOOR, Math.sin(a) * r], w: rnd(30, 46), ry: rnd(0, 6), shadow: false })); }
  } else if (def.decor === 'desert') {
    const cacti = beside(80, 4, 26, 3);
    const trunk = new THREE.CapsuleGeometry(.55, 3.4, 6, 12), arm = new THREE.CapsuleGeometry(.34, 1.5, 4, 10);
    stage.add(scatter(trunk, '#4f9e5a', cacti.map(c => ({ ...c, y: FLOOR + 2 * c.s }))));
    for (const side of [-1, 1]) stage.add(scatter(arm, '#5aad66', cacti.map(c => ({ ...c, x: c.x + side * .9 * c.s, y: FLOOR + (side > 0 ? 3 : 2.3) * c.s }))));
    // flat-topped red mesas
    const mesas = [...beside(26, 14, 40, 11), ...Array.from({ length: 6 }, (_, i) => ({ x: Math.cos(i) * 24, z: Math.sin(i) * 24, y: FLOOR, s: 1.3 })).filter(o => clear(o.x, o.z, 14))];
    for (const [h, r, colour, up] of [[5, 6, '#b8583a', 2.5], [3.5, 4.6, '#d4744a', 6.7], [2, 3.6, '#e89460', 9.4]])
      stage.add(scatter(new THREE.CylinderGeometry(r * .86, r, h, 9), colour, mesas.map(o => ({ ...o, y: FLOOR + up * o.s })), { flatShading: true }));
  } else {
    const pines = beside(150, 4, 30, 3);
    stage.add(scatter(new THREE.CylinderGeometry(.3, .4, 1.4, 8), '#8a6440', pines.map(o => ({ ...o, y: FLOOR + .7 * o.s }))));
    for (const [r, h, y, colour] of [[2.3, 3, 2.6, '#2f7d62'], [1.8, 2.6, 4.2, '#388e70'], [1.2, 2.2, 5.7, '#ffffff']])
      stage.add(scatter(new THREE.ConeGeometry(r, h, 10), colour, pines.map(o => ({ ...o, y: FLOOR + y * o.s }))));
    for (const o of beside(14, 3, 8, 2.5)) {
      const man = new THREE.Group();
      man.add(ball(1.1, '#ffffff', 0, .9, 0), ball(.75, '#ffffff', 0, 2.4, 0), ball(.52, '#ffffff', 0, 3.45, 0), cyl(.36, .36, .7, '#2b2030', 0, 4.1, 0, 14), mesh(new THREE.ConeGeometry(.12, .6, 8), '#ff8a1f', 0, 3.45, .7));
      man.children.at(-1).rotation.x = Math.PI / 2;
      man.position.set(o.x, FLOOR, o.z);
      man.lookAt(0, FLOOR, 0);
      stage.add(man);
    }
  }
  // bunches of balloons and clouds
  const balloons = [];
  for (const o of beside(34, 2.5, 6, 2)) for (let k = 0; k < 3; k++) balloons.push({ x: o.x + rnd(-.9, .9), y: rnd(3.5, 6), z: o.z + rnd(-.9, .9), colour: any(['#ef6f6c', '#f7d154', '#4f8fe0', '#8d7bd6', '#4fb286', '#ee6fb0']) });
  stage.add(scatter(new THREE.SphereGeometry(.65, 14, 12), '#ffffff', balloons, { roughness: .3 }));
  for (let i = 0; i < 36; i++) {
    const a = rnd(0, 6.28), r = rnd(30, 290);
    stage.add(prop(`nature/cloud_${any(['big', 'small'])}`, { at: [Math.cos(a) * r, rnd(34, 58), Math.sin(a) * r], w: rnd(10, 22), shadow: false }));
  }
}

// a chunky little car: rounded shell, fat tyres, a seat for the driver
export function car(colour) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const shell = (points, width, c, bevel = .18) => {
    const shape = new THREE.Shape();
    shape.moveTo(...points[0]);
    for (const p of points.slice(1)) p.length === 4 ? shape.quadraticCurveTo(...p) : shape.lineTo(...p);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12 });
    geo.translate(0, 0, -(width - bevel * 2) / 2);
    geo.rotateY(-Math.PI / 2);                                    // the drawing is the side view: x is forward
    return mesh(geo, c, 0, 0, 0, { roughness: .3, metalness: .15 });
  };
  body.add(
    shell([[-1.3, .35], [1.25, .35], [1.7, .4, 1.55, .65], [1.2, .95, .55, .85], [.35, .65], [-.55, .65], [-.75, 1.15, -1.2, 1.05], [-1.55, .9, -1.3, .35]], 1.45, colour),
    shell([[.7, .42], [1.5, .42], [1.85, .5, 1.6, .62], [.9, .7]], .9, '#ffffff', .08),
    box(1.9, .12, .4, '#ffffff', 0, 1.08, -1.55),
    box(.12, .3, .12, '#3a3348', -.55, .9, -1.45), box(.12, .3, .12, '#3a3348', .55, .9, -1.45),
    box(2, .22, .3, '#3a3348', 0, .42, 1.62),
    ball(.14, '#fff6b0', -.45, .6, 1.62, { emissive: '#ffdf60', emissiveIntensity: 1 }), ball(.14, '#fff6b0', .45, .6, 1.62, { emissive: '#ffdf60', emissiveIntensity: 1 }),
    cyl(.1, .13, .55, '#9aa0b4', -.4, .65, -1.6, 10), cyl(.1, .13, .55, '#9aa0b4', .4, .65, -1.6, 10),
  );
  for (const p of body.children.slice(-2)) p.rotation.x = Math.PI / 2;
  const wheels = [];
  for (const [x, z, r] of [[-.95, 1.05, .42], [.95, 1.05, .42], [-1, -.95, .54], [1, -.95, .54]]) {
    const hub = new THREE.Group(), spin = new THREE.Group();
    hub.position.set(x, r, z);
    const tyre = mesh(new THREE.TorusGeometry(r * .66, r * .36, 12, 24), '#26222e', 0, 0, 0);
    tyre.rotation.y = Math.PI / 2;
    const cap = cyl(r * .42, r * .42, .34, '#f4f4fa', 0, 0, 0, 16);
    cap.rotation.z = Math.PI / 2;
    spin.add(tyre, cap, box(.37, r * .7, .1, colour, 0, 0, 0));
    hub.add(spin);
    g.add(hub);
    wheels.push({ hub, spin, front: z > 0, r });
  }
  const flames = [-.4, .4].map(x => {
    const f = mesh(new THREE.ConeGeometry(.2, 1.1, 10), '#ffb020', x, .65, -2.3, { emissive: '#ff7a00', emissiveIntensity: 1.4 });
    f.rotation.x = -Math.PI / 2;
    f.visible = false;
    body.add(f);
    return f;
  });
  const sparks = [-1, 1].map(x => {
    const s = new THREE.Group();
    for (let i = 0; i < 5; i++) s.add(ball(.1, '#6fd0ff', 0, 0, 0, { emissive: '#2f9fff', emissiveIntensity: 1.5 }));
    s.position.set(x * 1.05, .15, -1.35);
    s.visible = false;
    g.add(s);
    return s;
  });
  const bubble = ball(2.2, '#8fe8ff', 0, .9, 0, { transparent: true, opacity: .28, roughness: .1 });
  bubble.visible = false;
  bubble.castShadow = false;
  g.add(bubble);
  return { g, body, wheels, flames, sparks, bubble };
}
