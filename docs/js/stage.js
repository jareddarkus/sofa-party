// The 3D set every game builds on: shapes, actors (player characters) and the camera target.
import * as THREE from '../vendor/three.module.js';
import { FX } from './fx.js';

export { THREE };
const materials = new Map();
export function mat(color, opts) {
  if (opts) return new THREE.MeshStandardMaterial({ color, roughness: .85, ...opts });
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .85 }));
  return materials.get(color);
}
export function mesh(geometry, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(geometry, mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const box = (w, h, d, color, x, y, z, opts) => mesh(new THREE.BoxGeometry(w, h, d), color, x, y, z, opts);
export const cyl = (rt, rb, h, color, x, y, z, seg = 24, opts) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, opts);
export const ball = (r, color, x, y, z, opts) => mesh(new THREE.SphereGeometry(r, 24, 16), color, x, y, z, opts);
export const lathe = (points, color, opts) => mesh(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 20), color, 0, 0, 0, opts);

// flat text on a transparent plane (empty object when there is no canvas, as in tests)
import { tr } from './i18n.js';

export function label(text, { size = 1, color = '#4a3428', bg = null, width = 4 } = {}) {
  if (!globalThis.document) return new THREE.Object3D();
  const canvas = document.createElement('canvas');
  canvas.width = 128 * width; canvas.height = 128;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size * width, size), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
  plane.userData.set = (t, c = color, b = bg) => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (b) { g.fillStyle = b; g.beginPath(); g.roundRect(4, 4, canvas.width - 8, 120, 48); g.fill(); }
    g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle';
    t = tr(String(t));
    let px = 80;
    do g.font = `900 ${px}px system-ui, "Segoe UI Emoji", sans-serif`; while (g.measureText(t).width > canvas.width - 30 && (px -= 4) > 16);
    g.fillText(t, canvas.width / 2, 68);
    texture.needsUpdate = true;
  };
  plane.userData.set(text);
  return plane;
}

// the face that goes with a pose: [feeling, how long]
const MOODS = { Cheer: ['happy', 2.6], Sit_Floor_Idle: ['sad', 3], Death_A: ['dizzy', 4], Lie_Idle: ['dizzy', 4], Hit: ['surprised', 1] };

// the poses that give way to walking when the character is on the move
const LEGS = ['Idle', 'Walking_A', 'Running_A'];

export class Actor {
  constructor(player, avatar) {
    this.player = player;
    this.avatar = avatar;
    this.group = new THREE.Group();
    if (avatar) this.group.add(avatar.group);
    this.target = null;
    this.speed = 3;
    this.idle = 'Idle';
    this.busy = 0;
    this.pose = 'Idle';
  }
  // Legs follow the ground: whoever is moving walks or runs at that speed, and turns smoothly.
  move(dt) {
    const p = this.group.position, yaw = this.group.rotation.y;
    const last = this.last ??= { x: p.x, z: p.z, yaw, speed: 0 };
    let speed = dt > 0 ? Math.hypot(p.x - last.x, p.z - last.z) / dt : 0;
    if (speed > 16) speed = 0;                                   // put somewhere else, not walked
    last.x = p.x; last.z = p.z;
    last.speed += (speed - last.speed) * Math.min(1, dt * 12);
    const turn = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw));
    last.yaw += turn * Math.min(1, dt * 11);
    if (!this.avatar) return;
    this.avatar.group.rotation.y = last.yaw - yaw;
    const free = this.busy <= 0 && LEGS.includes(this.pose);
    this.avatar.group.rotation.x = free ? Math.min(.14, last.speed * .022) : 0;      // lean into the run
    if (!free) return;
    const v = last.speed, was = this.gait ?? 'Idle';
    // a little slack either side, so the gait never flickers
    const gait = v > (was === 'Running_A' ? 2.6 : 3.2) ? 'Running_A' : v > (was === 'Idle' ? .6 : .3) ? 'Walking_A' : 'Idle';
    this.gait = gait;
    this.avatar.play(gait, false, .25);
    if (gait !== 'Idle') this.avatar.pace(Math.max(.7, Math.min(1.7, v / (gait === 'Running_A' ? 4.6 : 2))));
  }
  place(x, y, z, ry = 0) {
    this.last = null; this.group.position.set(x, y, z); this.group.rotation.y = ry; this.target = null; return this; }
  face(x, z) { this.group.rotation.y = Math.atan2(x - this.group.position.x, z - this.group.position.z); return this; }
  walkTo(x, z, speed = 3, done) {
    this.walking = 0;
    this.target = { x, z, done };
    this.speed = speed;
    this.pose = 'Idle';
    return this;
  }
  play(name, once = false, seconds = 0) { this.pose = name; this.gait = null; this.avatar?.play(name, once); this.busy = seconds; this.fx?.emote(this, name); if (MOODS[name]) this.feel(...MOODS[name]); return this; }
  feel(kind, seconds) { this.avatar?.express?.(kind, seconds); return this; }
  update(dt) {
    if (this.target) {
      const p = this.group.position, dx = this.target.x - p.x, dz = this.target.z - p.z, d = Math.hypot(dx, dz), step = this.speed * dt;
      if (d <= step) {
        p.x = this.target.x; p.z = this.target.z;
        const done = this.target.done;
        this.target = null;
        this.pose = this.idle;
        this.avatar?.play(this.idle);
        done?.();
      } else { p.x += dx / d * step; p.z += dz / d * step; this.group.rotation.y = Math.atan2(dx, dz); }
    } else if (this.busy > 0 && (this.busy -= dt) <= 0) { this.pose = this.idle; this.gait = null; this.avatar?.play(this.idle); }
    this.avatar?.update(dt);
  }
}

export class Stage {
  constructor(makeAvatar = () => null) {
    this.makeAvatar = makeAvatar;
    this.root = new THREE.Group();
    this.actors = [];
    this.faces = [];
    this.eye = new THREE.Vector3(0, 8, 14);
    this.look = new THREE.Vector3(0, 1, 0);
    this.sky = '#b2def4';
    this.fx = new FX(this);
  }
  add(...objects) { this.root.add(...objects); return objects[0]; }
  // a game can ask for a steadier camera: how fast it follows, how much it drifts, whether hits jolt it
  calm(ease, sway = 0) { this.ease = ease; this.sway = sway; }
  camera(eye, look, snap = false) { this.eye.set(...eye); this.look.set(...look); this.snap ||= snap; }
  actor(player, scale = 1) {
    const actor = new Actor(player, this.makeAvatar(player.look));
    actor.group.scale.setScalar(scale);
    actor.fx = this.fx;
    this.actors.push(actor);
    this.root.add(actor.group);
    return actor;
  }
  floor(color = '#9fd07a', size = 60, y = 0) {
    const m = mesh(new THREE.CircleGeometry(size / 2, 48), color, 0, y, 0);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
    this.ground = Math.min(this.ground ?? y, y);
    return this.add(m);
  }
  update(dt) {
    for (const a of this.actors) a.update(dt);
    this.fx.update(dt);
    this.separate(dt);
    for (const a of this.actors) if (a.group.parent === this.root) a.move(dt);
  }
  // nobody walks through anybody: each character is an upright pill, and walkers step round
  separate(dt) {
    for (const a of this.actors) {
      if (!a.target || a.group.parent !== this.root) continue;
      if ((a.walking = (a.walking ?? 0) + dt) > 4) continue;       // never stuck for ever
      const p = a.group.position;
      for (const b of this.actors) {
        if (b === a || b.group.parent !== this.root) continue;
        const q = b.group.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
        const room = .5 * (a.group.scale.x + b.group.scale.x);
        if (d >= room || Math.abs(p.y - q.y) > 1) continue;
        const nx = d > .001 ? dx / d : 1, nz = d > .001 ? dz / d : 0, push = room - d;
        p.x += (nx - nz * .8) * push;                              // away, and a little to one side
        p.z += (nz + nx * .8) * push;
      }
    }
  }
  // name tags always face the screen, however the character turns
  billboard(camera) { for (const f of this.faces) f.quaternion.copy(camera.quaternion); for (const a of this.actors) if (a.tag) a.tag.quaternion.copy(a.group.quaternion).invert().multiply(camera.quaternion); }
  clear() {
    this.fx.clear();
    this.root.clear();
    this.actors = [];
    this.ground = null;
    this.faces = [];
    this.sky = '#b2def4';
    this.ease = this.sway = undefined;
    this.split = null;                     // several windows, one per racer
  }
}
