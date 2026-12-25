// Player characters: Quaternius "Ultimate Animated Character Pack" (CC0). Every person is split into a head
// (hair, hat, face) and a body (outfit) on one shared skeleton, so any head goes with any outfit.
import { smooth } from './smooth.js';
import { fencePose } from './fence.js';
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { clone } from '../vendor/addons/utils/SkeletonUtils.js';

// The ten people of the party: five women and five men, each one told apart at a glance.
// [id, model, name, woman, colours]
export const ROSTER = [
  ['leo', 'Casual_Male', 'Leo', false, { body: 'e8453c', body2: '2f4a7a', hair: '5a3320' }],
  ['luna', 'Ninja_Female', 'Luna', true, { hair: '2fb8a6' }],
  ['tex', 'Cowboy_Male', 'Tex', false, {}],
  ['rosa', 'Kimono_Female', 'Rosa', true, { hair: 'f0609a', body: 'ffd3e2' }],
  ['olaf', 'Viking_Male', 'Olaf', false, { hair: 'd9622b' }],
  ['ruby', 'Casual2_Female', 'Ruby', true, { hair: 'b02a1e', body: 'f7c948', body2: '3b3f63' }],
  ['jack', 'Pirate_Male', 'Jack', false, {}],
  ['sol', 'Worker_Female', 'Sol', true, { hair: 'f2c14e' }],
  ['merlin', 'Wizard', 'Merlín', false, {}],
  ['nix', 'Witch', 'Nix', true, { hair: '8a4fd6' }],
];
export const PEOPLE = ROSTER.map(r => r[0]);
const who = id => ROSTER.find(r => r[0] === id);
export const about = id => { const [, , name, woman] = who(id); return { name, woman }; };

const NOT_CLOTHES = ['Skin', 'Face', 'Hair', 'Moustache', 'Bones', 'Guts', 'Brain', 'Teeth'];

export const preset = id => {
  const [, model, , woman, colors] = who(id) ?? ROSTER[0];
  return { id: who(id) ? id : PEOPLE[0], head: model, body: model, woman, mouth: 'smile', nose: 'button', height: 1, width: 1, colors: { skin: 'f5c9a3', ...colors } };
};
export const randomLook = (rng = Math.random) => preset(PEOPLE[Math.floor(rng() * PEOPLE.length)]);
// anything saved by an older version becomes one of the ten
const sane = look => look && PEOPLE.includes(look.id) ? preset(look.id) : randomLook();

// The names the games use -> [clip, speed, how]: 'hold' stays on the last pose, 'freeze' holds the first one.
const CLIPS = {
  Idle: ['Idle'], Walking_A: ['Walk', 1.15], Running_A: ['Run', 1.1], Carry_Walk: ['Walk_Carry', 1.15], Carry_Run: ['Run_Carry', 1.1],
  Cheer: ['Victory'], Sit_Floor_Idle: ['Defeat', .8], Sit_Chair_Idle: ['SitDown', 1, 'hold'], Death_A: ['Death', 1, 'hold'], Lie_Idle: ['Death', 1, 'hold'],
  Throw: ['SwordSlash', .9], Bowl: ['PickUp', 1.5], Interact: ['PickUp'], Jump_Idle: ['Jump', .8], Hit: ['RecieveHit'],
  '1H_Melee_Attack_Chop': ['Punch', 1.2], '1H_Melee_Attack_Slice_Diagonal': ['SwordSlash', 1.4], '2H_Ranged_Aiming': ['Shoot_OneHanded', 1, 'freeze'],
  '2H_Ranged_Shoot': ['Shoot_OneHanded'], Unarmed_Melee_Attack_Kick: ['Roll', 1.3],
};
const SCALE = .76;

const loader = new GLTFLoader();
const cache = new Map();
const url = name => new URL(`../assets/people/${name}`, import.meta.url).href;
// the pack's sitting clip leaves the right arm sticking out: use a mirror image of the left one
function mendSitting(gltf) {
  const clip = THREE.AnimationClip.findByName(gltf.animations, 'SitDown');
  clip.tracks = clip.tracks.filter(t => !/^(Shoulder|UpperArm|LowerArm|Fist)R\./.test(t.name));
  for (const left of clip.tracks.filter(t => /^(Shoulder|UpperArm|LowerArm|Fist)L\.quaternion/.test(t.name))) {
    const right = left.clone();
    right.name = left.name.replace('L.', 'R.');
    for (let i = 0; i < right.values.length; i += 4) { right.values[i + 1] *= -1; right.values[i + 2] *= -1; }
    clip.tracks.push(right);
  }
  return gltf;
}
export function loadFile(file) {
  if (!cache.has(file)) cache.set(file, loader.loadAsync(url(`${file}.glb`)).then(g => file === 'anims' ? mendSitting(g) : g));
  return cache.get(file);
}
let partsPromise;
const loadParts = () => partsPromise ??= fetch(url('parts.json')).then(r => r.json());
export const jobs = () => [() => loadFile('anims'), loadParts, ...ROSTER.map(r => () => loadFile(r[1]))];
export const preload = () => Promise.all(jobs().map(job => job()));

const flat = color => new THREE.MeshStandardMaterial({ color, roughness: .8 });

// little mouths and noses, placed under the eyes and then stuck to the head bone
function features(look, at) {
  const group = new THREE.Group();
  const dark = flat('#4a2630'), add = (geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); group.add(m); return m; };
  const y = at.y - .3, z = at.z + .01;
  if (look.woman) {
    const lash = flat('#2a1724'), blush = new THREE.MeshBasicMaterial({ color: '#ff7f96', transparent: true, opacity: .45 });
    dark.color.set('#d0325e');
    const eye = Math.max(.14, at.half * .72);
    for (const side of [-1, 1]) {
      for (const [dx, dy, tilt] of [[.02, .075, 1.0], [.062, .055, .6], [.085, .02, .25]]) {
        add(new THREE.BoxGeometry(.075, .02, .012), lash, side * (eye + dx), at.y + dy, z + .012).rotation.z = side * tilt;
      }
      add(new THREE.CircleGeometry(.055, 16), blush, side * (eye + .06), at.y - .14, z + .004);
    }
  }
  if (look.mouth === 'smile') add(new THREE.TorusGeometry(.1, .022, 6, 16, Math.PI), dark, 0, y + .05, z).rotation.z = Math.PI;
  else if (look.mouth === 'big') add(new THREE.CircleGeometry(.12, 16, Math.PI, Math.PI), dark, 0, y + .05, z + .01);
  else if (look.mouth === 'oh') add(new THREE.CircleGeometry(.065, 16), dark, 0, y, z + .01);
  else if (look.mouth === 'flat') add(new THREE.BoxGeometry(.18, .03, .02), dark, 0, y, z);
  const skin = flat('#' + look.colors.skin);
  skin.color.multiplyScalar(.82);
  if (look.nose === 'button') add(new THREE.SphereGeometry(.055, 10, 8), skin, 0, at.y - .13, z);
  else if (look.nose === 'big') add(new THREE.SphereGeometry(.095, 12, 8), skin, 0, at.y - .14, z + .01);
  else if (look.nose === 'pointy') add(new THREE.ConeGeometry(.055, .2, 8), skin, 0, at.y - .13, z + .06).rotation.x = Math.PI / 2;
  return group;
}

// Faces that react: our own simple cartoon eyes and mouths, big enough to read from the sofa.
// Built once per character, stuck to the head, and swapped in for the normal face for a moment.
const white = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
const ink = new THREE.MeshBasicMaterial({ color: '#2a1724' });
const tongue = new THREE.MeshBasicMaterial({ color: '#f0647c' });
const water = new THREE.MeshBasicMaterial({ color: '#6fd0ff', toneMapped: false });
export const FEELINGS = ['surprised', 'happy', 'sad', 'angry', 'dizzy'];
function expression(kind, eyes, z, mouthY) {
  const group = new THREE.Group();
  group.visible = false;
  const add = (geometry, material, x, y, lift = 0, turn = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z + .03 + lift); m.rotation.z = turn; group.add(m); return m; };
  const disc = r => new THREE.CircleGeometry(r, 24);
  const half = r => new THREE.CircleGeometry(r, 24, Math.PI, Math.PI);
  const arc = (r, w) => new THREE.TorusGeometry(r, w, 6, 20, Math.PI);
  const bar = (w, h) => new THREE.BoxGeometry(w, h, .01);
  for (const [side, eye] of [[-1, eyes[0]], [1, eyes[1]]]) {
    const { x, y } = eye;
    if (kind === 'surprised') { add(disc(.155), ink, x, y); add(disc(.13), white, x, y, .004); add(disc(.042), ink, x, y, .008); }
    else if (kind === 'happy') add(arc(.095, .03), ink, x, y - .03);
    else if (kind === 'dizzy') { add(bar(.2, .045), ink, x, y, 0, .8); add(bar(.2, .045), ink, x, y, .002, -.8); }
    else {
      add(disc(.07), ink, x, y - .02); add(disc(.022), white, x + .02, y + .005, .004);
      add(bar(.2, .045), ink, x, y + .11, .006, side * (kind === 'angry' ? .45 : -.4));       // brows do the talking
      if (kind === 'sad' && side > 0) add(disc(.045), water, x + .04, y - .15, .008).scale.y = 1.6;
    }
  }
  if (kind === 'surprised') { add(disc(.085), ink, 0, mouthY - .02).scale.y = 1.25; }
  else if (kind === 'happy') { add(half(.17), ink, 0, mouthY + .06); add(half(.09), tongue, 0, mouthY - .015, .004).scale.y = .6; }
  else if (kind === 'sad') add(arc(.1, .025), ink, 0, mouthY - .08);
  else if (kind === 'angry') { add(bar(.22, .09), ink, 0, mouthY - .01); add(bar(.17, .028), white, 0, mouthY + .008, .006); }
  else for (let i = -2; i <= 2; i++) add(bar(.075, .028), ink, i * .055, mouthY + (i % 2 ? .022 : -.022), i * .001, (i % 2 ? 0 : i < 0 ? .7 : -.7));
  return group;
}

// A character: .group to place in the scene, .play(anim), .update(dt)
export function createAvatar(look) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  let current = { name: 'Idle', once: false }, version = 0, rig = null, kicking = 0, moved = [], stance = null;
  let feeling = null, felt = 0, faces = null;
  function show() {
    if (!faces) return;
    for (const [kind, face] of Object.entries(faces.made)) face.visible = kind === feeling;
    for (const part of faces.usual) part.visible = !feeling;
  }

  // The pack has no kick, so the right leg is swung by hand on top of whatever is playing.
  // (The feet are not children of the legs in this skeleton: the foot is carried round the hip with them.)
  const KICK = .42;
  function swing() {
    const leg = inner.getObjectByName('UpperLegR'), foot = inner.getObjectByName('FootR');
    if (!leg || !foot) return;
    const t = 1 - kicking / KICK;                                   // wind back, strike, follow through
    const angle = t < .25 ? .8 * (t / .25) : t < .55 ? .8 - 2.4 * ((t - .25) / .3) : -1.6 * (1 - (t - .55) / .45);
    group.updateMatrixWorld(true);
    moved = [leg, foot].map(bone => ({ bone, q: bone.quaternion.clone(), p: bone.position.clone() }));
    const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
    const turn = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    const hip = leg.getWorldPosition(new THREE.Vector3());
    const at = foot.getWorldPosition(new THREE.Vector3()).sub(hip).applyQuaternion(turn).add(hip);
    for (const bone of [leg, foot]) {
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
    }
    foot.position.copy(foot.parent.worldToLocal(at));
  }

  function start(fade) {
    if (!rig) return;
    const [clipName, speed = 1, how] = CLIPS[current.name] ?? CLIPS.Idle;
    const clip = THREE.AnimationClip.findByName(rig.clips, clipName);
    const next = rig.mixer.clipAction(clip);
    const same = rig.action === next;
    if (same && how === 'hold') return;                  // already lying or sitting: do not fall over again
    next.reset();
    const single = current.once || how === 'hold';
    next.setLoop(single ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = single;
    next.timeScale = how === 'freeze' ? 0 : speed * (single ? 1 : .94 + Math.random() * .12);    // crowds never move in lockstep
    if (clipName === 'Idle') next.time = Math.random() * clip.duration;
    next.play();
    if (rig.action && !same) rig.action.crossFadeTo(next, fade, false);
    rig.action = next;
    rig.base = next.timeScale;
  }

  async function set(newLook) {
    look = sane(newLook);
    const mine = ++version, wanted = look;
    const [anims, parts, headFile, bodyFile] = await Promise.all([loadFile('anims'), loadParts(), loadFile(wanted.head), loadFile(wanted.body)]);
    if (mine !== version) return;

    const colors = { skin: 'f5c9a3', eyes: '2b2030', ...wanted.colors };
    const clothes = parts[wanted.body].body.filter(m => !NOT_CLOTHES.includes(m));
    const paintOf = (name, part) => name === 'Skin' ? colors.skin : name === 'Face' ? colors.eyes : name === 'Hair' || name === 'Moustache' ? colors.hair
      : part === 'head' ? (name === 'Teeth' || name === 'Brain' ? null : colors.hat) : name === clothes[0] ? colors.body : name === clothes[1] ? colors.body2 : null;

    // the head file brings the skeleton; the other file's body is bound onto that same skeleton
    const model = clone(headFile.scene), other = clone(bodyFile.scene);
    const skinned = scene => { const list = []; scene.traverse(o => o.isSkinnedMesh && list.push(o)); return list; };
    const isPart = (o, part) => o.name.startsWith(part) || o.parent?.name.startsWith(part);
    const headMeshes = skinned(model).filter(o => isPart(o, 'head'));
    for (const o of skinned(model)) if (!headMeshes.includes(o)) o.removeFromParent();
    const skeleton = headMeshes[0].skeleton;
    const bodyMeshes = skinned(other).filter(o => isPart(o, 'body'));
    for (const o of bodyMeshes) {
      const bones = o.skeleton.bones.map(b => model.getObjectByName(b.name));
      const bindMatrix = o.bindMatrix.clone();
      headMeshes[0].parent.add(o);
      o.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses), bindMatrix);
    }
    const face = headMeshes.find(o => o.material.name.startsWith('Skin'));
    face?.geometry.computeBoundingBox();
    const skull = face?.geometry.boundingBox.getCenter(new THREE.Vector3()) ?? null;
    for (const [part, list] of [['head', headMeshes], ['body', bodyMeshes]]) for (const o of list) {
      o.geometry = smooth(o.geometry, part === 'head' && /^Hair/.test(o.material.name) ? skull : null);
      o.frustumCulled = false;
      o.userData.part = part;
      o.castShadow = true;
      const color = paintOf(o.material.name.replace(/\.\d+$/, ''), part);
      o.material = o.material.clone();
      o.material.roughness = .85;
      o.material.metalness = 0;
      if (color) o.material.color.set('#' + color);
    }

    // where are the eyes? mouths and noses go just below them
    model.updateMatrixWorld(true);
    const eyes = headMeshes.find(o => o.material.name.startsWith('Face'));
    const bone = skeleton.bones.find(b => b.name === 'Head');
    if (eyes && bone) {
      const box = new THREE.Box3(), v = new THREE.Vector3();
      for (let i = 0; i < eyes.geometry.attributes.position.count; i++) box.expandByPoint(eyes.getVertexPosition(i, v).applyMatrix4(eyes.matrixWorld));
      const extra = features({ ...wanted, colors }, { y: box.getCenter(v).y, z: box.max.z, half: (box.max.x - box.min.x) / 2, top: box.max.y });
      model.add(extra);
      model.updateMatrixWorld(true);
      bone.attach(extra);
    }
    faces = null;
    if (eyes && bone) {
      // the middle of each eye, from the two halves of the eye mesh
      const sides = [new THREE.Box3(), new THREE.Box3()], v = new THREE.Vector3();
      for (let i = 0; i < eyes.geometry.attributes.position.count; i++) { eyes.getVertexPosition(i, v).applyMatrix4(eyes.matrixWorld); sides[v.x < 0 ? 0 : 1].expandByPoint(v); }
      if (!sides[0].isEmpty() && !sides[1].isEmpty()) {
        const at = sides.map(b => b.getCenter(new THREE.Vector3()));
        const spread = Math.max(.17, (at[1].x - at[0].x) / 2), mid = (at[0].y + at[1].y) / 2, front = Math.max(sides[0].max.z, sides[1].max.z);
        const spots = [{ x: -spread, y: mid }, { x: spread, y: mid }];
        const made = {};
        for (const kind of FEELINGS) { made[kind] = expression(kind, spots, front, mid - .3); model.add(made[kind]); }
        model.updateMatrixWorld(true);
        for (const face of Object.values(made)) bone.attach(face);
        faces = { made, usual: [eyes, ...bone.children.filter(o => o.isGroup && !Object.values(made).includes(o))] };
      }
    }
    show();

    inner.clear();
    inner.add(model);
    inner.scale.set((wanted.width ?? 1) * SCALE, (wanted.height ?? 1) * SCALE, (wanted.width ?? 1) * SCALE);
    rig = { mixer: new THREE.AnimationMixer(model), clips: anims.animations, action: null };
    start(0);
    rig.mixer.update(0);
  }

  const api = {
    group,
    ready: null,
    set,
    play(name, once = false, fade = .18) {
      if (current.name === name && !once) return;
      current = { name, once };
      start(fade);
    },
    // pull a face for a while, then go back to normal
    express(kind, seconds = 1.4) {
      feeling = kind; felt = seconds;
      show();
    },
    update(dt) {
      if (feeling && (felt -= dt) <= 0) { feeling = null; show(); }
      for (const m of moved) { m.bone.quaternion.copy(m.q); m.bone.position.copy(m.p); }
      moved = [];
      rig?.mixer.update(dt);
      if (kicking > 0) { swing(); kicking -= dt; }
      inner.rotation.y = (stance?.twist ?? 0) * (stance?.weight ?? 1);         // side on, sword shoulder forward
      if (stance && rig) moved = fencePose(inner, stance);
    },
    fence(s) { stance = s; },
    // apply the pose right now, so that what collides is what gets drawn
    settle() {
      if (!rig) return;
      for (const m of moved) { m.bone.quaternion.copy(m.q); m.bone.position.copy(m.p); }
      moved = [];
      inner.rotation.y = (stance?.twist ?? 0) * (stance?.weight ?? 1);
      if (stance) moved = fencePose(inner, stance);
      group.updateMatrixWorld(true);
    },
    kick() { kicking = KICK; },
    // play the current movement faster or slower, to match the feet to the ground
    pace(k) { if (rig?.action) rig.action.timeScale = rig.base * k; },
  };
  api.ready = set(look);
  return api;
}
