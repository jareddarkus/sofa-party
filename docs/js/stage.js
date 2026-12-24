// The 3D set every game builds on: shapes, actors (player characters) and the camera target.
import * as THREE from '../vendor/three.module.js';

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
    let px = 80;
    do g.font = `900 ${px}px system-ui, "Segoe UI Emoji", sans-serif`; while (g.measureText(t).width > canvas.width - 30 && (px -= 4) > 16);
    g.fillText(t, canvas.width / 2, 68);
    texture.needsUpdate = true;
  };
  plane.userData.set(text);
  return plane;
}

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
  }
  place(x, y, z, ry = 0) { this.group.position.set(x, y, z); this.group.rotation.y = ry; this.target = null; return this; }
  face(x, z) { this.group.rotation.y = Math.atan2(x - this.group.position.x, z - this.group.position.z); return this; }
  walkTo(x, z, speed = 3, done) {
    this.target = { x, z, done };
    this.speed = speed;
    this.avatar?.play(speed > 3.5 ? 'Running_A' : 'Walking_A');
    return this;
  }
  play(name, once = false, seconds = 0) { this.avatar?.play(name, once); this.busy = seconds; return this; }
  update(dt) {
    if (this.target) {
      const p = this.group.position, dx = this.target.x - p.x, dz = this.target.z - p.z, d = Math.hypot(dx, dz), step = this.speed * dt;
      if (d <= step) {
        p.x = this.target.x; p.z = this.target.z;
        const done = this.target.done;
        this.target = null;
        this.avatar?.play(this.idle);
        done?.();
      } else { p.x += dx / d * step; p.z += dz / d * step; this.group.rotation.y = Math.atan2(dx, dz); }
    } else if (this.busy > 0 && (this.busy -= dt) <= 0) this.avatar?.play(this.idle);
    this.avatar?.update(dt);
  }
}

export class Stage {
  constructor(makeAvatar = () => null) {
    this.makeAvatar = makeAvatar;
    this.root = new THREE.Group();
    this.actors = [];
    this.eye = new THREE.Vector3(0, 8, 14);
    this.look = new THREE.Vector3(0, 1, 0);
    this.sky = '#b2def4';
  }
  add(...objects) { this.root.add(...objects); return objects[0]; }
  camera(eye, look, snap = false) { this.eye.set(...eye); this.look.set(...look); this.snap ||= snap; }
  actor(player, scale = 1) {
    const actor = new Actor(player, this.makeAvatar(player.look));
    actor.group.scale.setScalar(scale);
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
  update(dt) { for (const a of this.actors) a.update(dt); }
  // name tags always face the screen, however the character turns
  billboard(camera) { for (const a of this.actors) if (a.tag) a.tag.quaternion.copy(a.group.quaternion).invert().multiply(camera.quaternion); }
  clear() {
    this.root.clear();
    this.actors = [];
    this.ground = null;
    this.sky = '#b2def4';
  }
}
