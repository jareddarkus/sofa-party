// Builds a player character out of the original KayKit pieces. Models are never edited: pieces are
// shown or hidden, and colours are changed while drawing.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { clone } from '../vendor/addons/utils/SkeletonUtils.js';

export const FILES = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Skeleton_Warrior', 'Skeleton_Mage', 'Skeleton_Rogue', 'Skeleton_Minion'];
export const NAMES = { Knight: 'Caballero', Barbarian: 'Bárbaro', Mage: 'Mago', Rogue: 'Pícara', Rogue_Hooded: 'Encapuchada',
  Skeleton_Warrior: 'Esq. guerrero', Skeleton_Mage: 'Esq. mago', Skeleton_Rogue: 'Esq. pícaro', Skeleton_Minion: 'Esqueleto', none: 'Nada' };
export const SLOTS = { head: 'Cabeza', hat: 'Gorro', body: 'Ropa', arms: 'Brazos', legs: 'Piernas', cape: 'Capa' };
export const COLORS = ['ef6f6c', 'f6a04d', 'f7d154', '8cc66d', '4fb7a5', '6ab6e8', '4f6d9a', '8d7bd6', 'ee8fb7', 'f4ead9', '8a8f98', '3a3a44', '8a5a44'];
export const SKINS = ['ffe0c4', 'f0b491', 'd39067', 'a96b45', '7a4a30', '9ed48a', '9fc3f0'];
export const PAINT = { skin: 'Piel', hair: 'Pelo', eyes: 'Ojos', hat: 'Gorro', body: 'Ropa', body2: 'Ropa 2', arms: 'Brazos', legs: 'Piernas', cape: 'Capa' };

// which characters have each optional piece
const HATS = ['Knight', 'Barbarian', 'Mage', 'Skeleton_Warrior', 'Skeleton_Mage', 'Skeleton_Rogue'];
const CAPES = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Skeleton_Warrior', 'Skeleton_Rogue', 'Skeleton_Minion'];
export const optionsFor = slot => slot === 'hat' ? [...HATS, 'none'] : slot === 'cape' ? [...CAPES, 'none'] : FILES;

export const preset = f => ({ head: f, hat: HATS.includes(f) ? f : 'none', body: f, arms: f, legs: f, cape: CAPES.includes(f) ? f : 'none', height: 1, width: 1, colors: {} });
export function randomLook(rng = Math.random) {
  const pick = a => a[Math.floor(rng() * a.length)];
  const file = () => pick(FILES.slice(0, 5));
  const look = { head: file(), hat: rng() < .5 ? 'none' : pick(HATS.slice(0, 3)), body: file(), arms: file(), legs: file(), cape: rng() < .6 ? 'none' : pick(CAPES.slice(0, 4)), height: .9 + rng() * .2, width: .9 + rng() * .2, colors: {} };
  for (const k of ['hair', 'body', 'arms', 'legs']) if (rng() < .7) look.colors[k] = pick(COLORS);
  return look;
}

const slotOf = n => /_(Hat|Helmet|Hood)(_\d+)?$/.test(n) ? 'hat' : /_(Cape|Cloak)/.test(n) ? 'cape' : /_(Head|Skull|Jaw|Eyes)/.test(n) ? 'head' : /_Body/.test(n) ? 'body' : /_Arm/.test(n) ? 'arms' : 'legs';
const pieceNode = o => {
  while (o && !/_(Head|Skull|Jaw|Eyes|Body|Arm|Leg|Hat|Helmet|Hood|Cape|Cloak)/.test(o.name)) o = o.parent;
  return o;
};

// the two most common hues of a piece (skin aside), by surface area, read from its texture
const colourCache = new Map();
function mainColours(mesh) {
  if (colourCache.has(mesh.geometry)) return colourCache.get(mesh.geometry);
  const image = mesh.material.map.image;
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, image.width, image.height).data;
  const uv = mesh.geometry.attributes.uv, index = mesh.geometry.index, pos = mesh.geometry.attributes.position, groups = [];
  const wrap = v => ((v % 1) + 1) % 1, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < index.count; f += 3) {
    let u = 0, v = 0;
    for (let k = 0; k < 3; k++) { u += uv.getX(index.getX(f + k)) / 3; v += uv.getY(index.getX(f + k)) / 3; }
    const o = 4 * (Math.floor(wrap(v) * image.height) * image.width + Math.floor(wrap(u) * image.width));
    const r = data[o] / 255, gg = data[o + 1] / 255, bb = data[o + 2] / 255;
    if (r > .8 && gg > .53 && bb > .4 && r > gg && gg > bb && r - bb < .48) continue;     // skin
    const top = Math.max(r, gg, bb, .01);
    const hue = Math.atan2(Math.sqrt(3) * (gg - bb), 2 * r - gg - bb);
    const chroma = (top - Math.min(r, gg, bb)) / top < .2 ? [0, 0, 2] : [Math.cos(hue), Math.sin(hue), 0];
    let group = groups.find(x => Math.hypot(...x.chroma.map((q, i) => q - chroma[i])) < .4);
    if (!group) groups.push(group = { chroma, n: 0, value: 0 });
    a.fromBufferAttribute(pos, index.getX(f)); b.fromBufferAttribute(pos, index.getX(f + 1)); c.fromBufferAttribute(pos, index.getX(f + 2));
    const area = b.sub(a).cross(c.sub(a)).length();
    group.n += area; group.value += top * area;
  }
  groups.sort((x, y) => y.n - x.n);
  const out = groups.slice(0, 2).map(x => ({ chroma: new THREE.Vector3(...x.chroma), value: x.value / x.n }));
  colourCache.set(mesh.geometry, out);
  return out;
}

function paint(mesh, slot, isEyes, uniforms) {
  if (!mesh.material.map) return;
  const main = slot === 'head' ? [] : mainColours(mesh);
  const none = { chroma: new THREE.Vector3(9, 9, 9), value: 1 };
  const first = main[0] ?? none, second = main[1] ?? none;
  const own = slot === 'head' ? uniforms.hair : uniforms[slot];
  const other = slot === 'body' ? uniforms.body2 : own;
  mesh.material = mesh.material.clone();
  if (slot === 'head' && !mesh.geometry.attributes.eye) {
    // eyes are the small dark parts at the front of the face
    const pos = mesh.geometry.attributes.position, mask = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++)
      mask[i] = isEyes || (pos.getZ(i) > .33 && Math.abs(pos.getX(i)) > .12 && Math.abs(pos.getX(i)) < .29 && pos.getY(i) > 1.52 && pos.getY(i) < 1.68) ? 1 : 0;
    mesh.geometry.setAttribute('eye', new THREE.BufferAttribute(mask, 1));
  }
  mesh.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      cSkin: uniforms.skin.color, onSkin: uniforms.skin.on, cEye: uniforms.eyes.color, onEye: uniforms.eyes.on,
      cA: own.color, onA: own.on, cB: other.color, onB: other.on,
      chromaA: { value: first.chroma }, valueA: { value: first.value }, chromaB: { value: second.chroma }, valueB: { value: second.value } });
    if (slot === 'head') shader.vertexShader = 'attribute float eye; varying float vEye;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEye = eye;');
    shader.fragmentShader = `uniform vec3 cSkin, cEye, cA, cB, chromaA, chromaB; uniform float onSkin, onEye, onA, onB, valueA, valueB;
      ${slot === 'head' ? 'varying float vEye;' : ''}\n` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 s = pow(diffuseColor.rgb, vec3(1.0 / 2.2));
        float top = max(max(s.r, s.g), max(s.b, 0.01));
        float low = min(min(s.r, s.g), s.b);
        float hue = atan(1.7320508 * (s.g - s.b), 2.0 * s.r - s.g - s.b + 0.0001);
        vec3 chroma = (top - low) / top < .2 ? vec3(0.0, 0.0, 2.0) : vec3(cos(hue), sin(hue), 0.0);
        bool skin = s.r > .8 && s.g > .53 && s.b > .4 && s.r > s.g && s.g > s.b && s.r - s.b < .48;
        vec3 cs = pow(cSkin, vec3(1.0 / 2.2)), ce = pow(cEye, vec3(1.0 / 2.2)), ca = pow(cA, vec3(1.0 / 2.2)), cb = pow(cB, vec3(1.0 / 2.2));
        ${slot === 'head' ? `
        if (vEye > .5 && !skin) { if (onEye > .5) s = ce * (0.55 + top); }
        else if (skin) { if (onSkin > .5) s *= cs / vec3(.94, .71, .57); }
        else if (onA > .5) s = ca * clamp(top / .55, .35, 1.25);` : `
        if (skin) { if (onSkin > .5) s *= cs / vec3(.94, .71, .57); }
        else if (onA > .5 && distance(chroma, chromaA) < .4) s = ca * clamp(top / valueA, .5, 1.3);
        else if (onB > .5 && distance(chroma, chromaB) < .4) s = cb * clamp(top / valueB, .5, 1.3);`}
        diffuseColor.rgb = pow(clamp(s, 0.0, 1.0), vec3(2.2));
      }`);
  };
  mesh.material.customProgramCacheKey = () => slot === 'head' ? 'head' : 'piece';
}

const loader = new GLTFLoader();
const cache = new Map();
export function loadFile(file) {
  if (!cache.has(file)) cache.set(file, loader.loadAsync(new URL(`../assets/kaykit/${file}.glb`, import.meta.url).href));
  return cache.get(file);
}

// A character: .group to place in the scene, .play(anim), .update(dt)
export function createAvatar(look) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const uniforms = {};
  for (const k of Object.keys(PAINT)) uniforms[k] = { color: { value: new THREE.Color() }, on: { value: 0 } };
  const loaded = new Map();   // file -> { model, mixer, clips, action }
  let current = { name: 'Idle', once: false }, version = 0;

  function start(part, fade) {
    const clip = THREE.AnimationClip.findByName(part.clips, current.name) ?? THREE.AnimationClip.findByName(part.clips, 'Idle');
    const next = part.mixer.clipAction(clip);
    next.reset();
    next.setLoop(current.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = current.once;
    next.play();
    if (part.action && part.action !== next) part.action.crossFadeTo(next, fade, false);
    part.action = next;
  }

  async function set(newLook) {
    look = newLook || randomLook();
    const mine = ++version;
    for (const [k, u] of Object.entries(uniforms)) {
      u.on.value = look.colors?.[k] ? 1 : 0;
      if (look.colors?.[k]) u.color.value.set('#' + look.colors[k]);
    }
    inner.scale.set(look.width ?? 1, look.height ?? 1, look.width ?? 1);
    const wanted = new Set(Object.keys(SLOTS).map(s => look[s]).filter(f => FILES.includes(f)));
    const gltfs = await Promise.all([...wanted].map(f => loaded.has(f) ? null : loadFile(f)));
    if (mine !== version) return;
    [...wanted].forEach((file, i) => {
      if (loaded.has(file)) return;
      const model = clone(gltfs[i].scene);
      const meshes = [];
      model.traverse(o => o.isMesh && meshes.push(o));
      for (const o of meshes) {
        o.frustumCulled = false;
        const node = pieceNode(o);
        o.userData.slot = node ? slotOf(node.name) : null;
        o.visible = false;
        if (node) paint(o, o.userData.slot, /_Eyes/.test(node.name), uniforms);
      }
      const part = { model, meshes, mixer: new THREE.AnimationMixer(model), clips: gltfs[i].animations, action: null };
      inner.add(model);
      loaded.set(file, part);
      start(part, 0);
      // keep in step with the pieces already on screen
      const sibling = [...loaded.values()].find(p => p !== part && p.action);
      if (sibling) part.action.time = sibling.action.time;
    });
    for (const [file, part] of loaded)
      for (const o of part.meshes) o.visible = !!o.userData.slot && look[o.userData.slot] === file;
  }

  const api = {
    group,
    ready: set(look),
    set,
    play(name, once = false, fade = .2) {
      if (current.name === name && !once) return;
      current = { name, once };
      for (const part of loaded.values()) start(part, fade);
    },
    update(dt) { for (const part of loaded.values()) part.mixer.update(dt); },
  };
  return api;
}
