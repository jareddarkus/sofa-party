// Effects for every game: sparks, smoke, blasts and the little faces that pop up over people.
// Particle pictures from Kenney (CC0); the anime-style symbols are Google's Noto Emoji (Apache 2.0).
import * as THREE from '../vendor/three.module.js';

const cache = new Map();
function picture(name) {
  if (!cache.has(name)) {
    const t = new THREE.TextureLoader().load(new URL(`../assets/fx/${name}.png`, import.meta.url).href);
    t.colorSpace = THREE.SRGBColorSpace;
    cache.set(name, t);
  }
  return cache.get(name);
}
const rnd = (a, b) => a + Math.random() * (b - a);

// which symbol goes with which pose
const SYMBOLS = {
  Cheer: ['2728', '2764', '1f3b5', '1f31f'],                 // sparkles, heart, note, star
  Sit_Floor_Idle: ['1f4a2', '1f4a6', '1f4a7', '1f494', '1f4a8'],   // anger mark, sweat, drop, broken heart, sigh
  Death_A: ['1f4ab'], Lie_Idle: ['1f4ab'],
  Hit: ['1f4a2', '2757'],
};

export class FX {
  constructor(stage) {
    this.stage = stage;
    this.group = new THREE.Group();
    this.top = new THREE.Scene();      // drawn over the finished picture, so the lens blur never touches it
    this.live = [];
  }
  clear() {
    for (const p of this.live) p.o.material.dispose();
    this.live = [];
    this.group.clear();
    this.top.clear();
  }
  add(o, life, step, into = this.group) {
    if (this.group.parent !== this.stage.root) this.stage.root.add(this.group);
    if (this.live.length > 420) this.drop(0);
    into.add(o);
    this.live.push({ o, life, age: 0, step });
    return o;
  }
  drop(i) {
    const [p] = this.live.splice(i, 1);
    p.o.removeFromParent();
    p.o.material.dispose();
  }
  // one picture that moves, grows, turns and fades
  puff(name, x, y, z, { color = '#ffffff', size = 1, grow = 0, life = .6, v = [0, 0, 0], gravity = 0, drag = 0, spin = 0, glow = false, opacity = 1 } = {}) {
    if (!globalThis.document) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture(name), color, transparent: true, depthWrite: false, opacity, rotation: rnd(0, 6.28), blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    let [vx, vy, vz] = v;
    this.add(s, life, (t, dt, age) => {
      const slow = Math.exp(-drag * dt);
      vx *= slow; vy = vy * slow - gravity * dt; vz *= slow;
      s.position.x += vx * dt; s.position.y += vy * dt; s.position.z += vz * dt;
      s.scale.setScalar(size + grow * age);
      s.material.rotation += spin * dt;
      s.material.opacity = opacity * Math.min(1, (1 - t) * 1.8);
    });
  }
  // two things crash: a flash and a ring of stars
  hit(x, y, z, color = '#ffe45c', size = 1) {
    this.puff('flare_01', x, y, z, { size: 2 * size, grow: 9 * size, life: .18, glow: true });
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.28 + rnd(-.2, .2), s = rnd(4, 8) * size;
      this.puff(i % 2 ? 'star_06' : 'spark_04', x, y, z, { color: i % 3 ? color : '#ffffff', size: rnd(.5, 1) * size, life: rnd(.25, .45), v: [Math.cos(a) * s, rnd(0, 4), Math.sin(a) * s], drag: 5, spin: rnd(-6, 6) });
    }
  }
  // dust kicked up off the ground
  dust(x, y, z, n = 6, color = '#f1e6d0', size = 1) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28), s = rnd(.5, 2.5) * size;
      this.puff(i % 2 ? 'smoke_01' : 'smoke_07', x, y + .2, z, { color, size: rnd(.4, .9) * size, grow: 2.2 * size, life: rnd(.35, .7), v: [Math.cos(a) * s, rnd(.3, 1.4), Math.sin(a) * s], drag: 3, spin: rnd(-2, 2), opacity: .7 });
    }
  }
  // a big blast in a team's colour: flash, shock rings, sparks, smoke and flying pieces
  boom(x, y, z, color = '#ffb02e', size = 1) {
    if (!globalThis.document) return;
    this.puff('flare_01', x, y, z, { size: 6 * size, grow: 40 * size, life: .35, glow: true });
    this.puff('light_01', x, y, z, { color, size: 8 * size, grow: 12 * size, life: .9, glow: true });
    for (const [flat, tint, speed] of [[true, color, 16], [false, '#ffffff', 11]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), new THREE.MeshBasicMaterial({ color: tint, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      ring.position.set(x, flat ? .2 : y, z);
      if (flat) ring.rotation.x = -Math.PI / 2;
      this.add(ring, .6, t => { ring.scale.setScalar(.5 + t * speed * size); ring.material.opacity = 1 - t; });
    }
    for (let i = 0; i < 70; i++) {
      const a = rnd(0, 6.28), up = rnd(-.2, 1), s = rnd(6, 20) * size, flat = Math.sqrt(1 - Math.min(1, up * up));
      this.puff(['spark_04', 'star_04', 'star_06', 'circle_05'][i % 4], x, y, z, { color: i % 4 === 0 ? '#ffffff' : color, size: rnd(.35, 1.1) * size, life: rnd(.6, 1.5), v: [Math.cos(a) * flat * s, up * s, Math.sin(a) * flat * s], gravity: 9, drag: 2, spin: rnd(-8, 8), glow: i % 3 === 0 });
    }
    for (let i = 0; i < 18; i++) this.puff(i % 2 ? 'smoke_04' : 'smoke_07', x + rnd(-1, 1), y + rnd(-.5, 1), z + rnd(-1, 1), { color: i % 2 ? color : '#ffffff', size: rnd(1, 2) * size, grow: 3.5 * size, life: rnd(.7, 1.4), v: [rnd(-5, 5), rnd(0, 5), rnd(-5, 5)], drag: 2.5, spin: rnd(-1.5, 1.5), opacity: .75 });
    for (let i = 0; i < 22; i++) {
      const bit = new THREE.Mesh(new THREE.CircleGeometry(rnd(.18, .4) * size, i % 2 ? 5 : 6), new THREE.MeshStandardMaterial({ color: i % 2 ? '#1a1a22' : '#f4f2ee', side: THREE.DoubleSide, transparent: true }));
      bit.position.set(x, y, z);
      let vx = rnd(-11, 11), vy = rnd(3, 14), vz = rnd(-11, 11);
      const rx = rnd(-10, 10), rz = rnd(-10, 10);
      this.add(bit, rnd(1.2, 2), (t, dt) => {
        vy -= 22 * dt;
        bit.position.x += vx * dt; bit.position.y += vy * dt; bit.position.z += vz * dt;
        if (bit.position.y < .1) { bit.position.y = .1; vy *= -.4; vx *= .7; vz *= .7; }
        bit.rotation.x += rx * dt; bit.rotation.z += rz * dt;
        bit.material.opacity = Math.min(1, (1 - t) * 3);
      });
    }
  }
  // a symbol pops up over whoever strikes a pose, and follows them
  emote(actor, pose) {
    const list = SYMBOLS[pose];
    if (!list || !globalThis.document || actor.felt === pose) return;
    actor.felt = pose;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture('anime_' + list[Math.floor(Math.random() * list.length)]), transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    const size = actor.group.scale.x;
    this.add(s, 1.8, (t, dt, age) => {
      actor.group.getWorldPosition(s.position);
      s.position.y += (3.6 + Math.sin(age * 5) * .08) * size;
      const pop = Math.min(1, age * 6), over = 1 + Math.sin(Math.min(1, age * 3) * Math.PI) * .3;
      s.scale.setScalar(1.15 * size * pop * over);
      s.material.rotation = Math.sin(age * 7) * .12;
      s.material.opacity = Math.min(1, (1 - t) * 4);
      if (t > .9) actor.felt = null;
    }, this.top);
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.age += dt;
      if (p.age >= p.life) this.drop(i);
      else p.step(p.age / p.life, dt, p.age);
    }
  }
}
