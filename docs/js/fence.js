// The fencer's body, posed by hand on top of whatever clip is playing: both feet placed, legs and sword arm
// solved to reach them, hips low, chest leaning with the fight. Everything is given in the world.
import * as THREE from '../vendor/three.module.js';

const Y = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion(), parent = new THREE.Quaternion(), delta = new THREE.Quaternion();
const at = bone => bone.getWorldPosition(new THREE.Vector3());

// turn a bone by a rotation given in the world
function turn(bone, rotation) {
  bone.parent.getWorldQuaternion(parent);
  bone.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent));
  bone.updateWorldMatrix(false, true);
}
// point a bone (they all run along their own Y) somewhere
function aim(bone, direction) {
  bone.getWorldQuaternion(q);
  turn(bone, delta.setFromUnitVectors(Y.clone().applyQuaternion(q), direction.clone().normalize()));
}
// two bones reaching for a target, the middle joint bending towards `pole`
function reach(upper, lower, a, b, target, pole) {
  const root = at(upper), to = target.clone().sub(root);
  const d = Math.min(a + b - .001, Math.max(Math.abs(a - b) + .001, to.length()));
  to.normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d), side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
  const joint = root.clone().addScaledVector(to, a * cos).addScaledVector(side, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  aim(upper, joint.clone().sub(root));
  aim(lower, root.clone().addScaledVector(to, d).sub(joint));
  return root.addScaledVector(to, d);
}

const NAMES = ['Body', 'Abdomen', 'Torso', 'Head', 'UpperArmR', 'LowerArmR', 'FistR', 'UpperArmL', 'LowerArmL', 'FistL', 'UpperLegR', 'LowerLegR', 'FootR', 'UpperLegL', 'LowerLegL', 'FootL'];

// s: { forward, right, twist, yaw, crouch, shift, pitch, roll, feet: [right, left], hand, fist }
// Returns what it changed, to be put back before the next frame of animation.
export function fencePose(root, s) {
  const b = Object.fromEntries(NAMES.map(n => [n, root.getObjectByName(n)]));
  if (NAMES.some(n => !b[n])) return [];
  root.updateMatrixWorld(true);
  const moved = NAMES.map(n => ({ bone: b[n], q: b[n].quaternion.clone(), p: b[n].position.clone() }));
  const size = b.UpperArmR.getWorldScale(new THREE.Vector3()).y;
  const legA = .454 * size, legB = .52 * size, armA = .528 * size, armB = .425 * size;

  // hips down and over the front or back foot
  const body = at(b.Body).addScaledVector(Y, -s.crouch).addScaledVector(s.forward, s.shift);
  b.Body.position.copy(b.Body.parent.worldToLocal(body));
  b.Body.updateWorldMatrix(false, true);
  turn(b.Abdomen, new THREE.Quaternion().setFromAxisAngle(s.right, -s.pitch));
  turn(b.Torso, new THREE.Quaternion().setFromAxisAngle(s.forward, s.roll));
  // shoulders follow the sword round
  for (const bone of [b.Abdomen, b.Torso]) turn(bone, new THREE.Quaternion().setFromAxisAngle(Y, s.yaw / 2));
  turn(b.Head, new THREE.Quaternion().setFromAxisAngle(Y, -s.twist * .9 - s.yaw * .8));      // eyes on the other one
  turn(b.Head, new THREE.Quaternion().setFromAxisAngle(s.right, s.pitch * .7));

  [['R', 1], ['L', -1]].forEach(([k, side], i) => {
    const foot = b['Foot' + k];
    const pole = s.forward.clone().addScaledVector(s.right, side * .45);
    reach(b['UpperLeg' + k], b['LowerLeg' + k], legA, legB, s.feet[i], pole);
    foot.position.copy(foot.parent.worldToLocal(s.feet[i].clone()));
    foot.updateWorldMatrix(false, true);
  });
  // the sword arm, elbow low and out; the other one up behind for balance
  reach(b.UpperArmR, b.LowerArmR, armA, armB, s.hand, s.elbows?.[0] ?? s.right.clone().addScaledVector(Y, -1.2));
  const back = s.off ?? at(b.UpperArmL).addScaledVector(s.forward, -.34 - s.shift * .5).addScaledVector(s.right, -.3).addScaledVector(Y, .24 - s.crouch);
  reach(b.UpperArmL, b.LowerArmL, armA, armB, back, s.elbows?.[1] ?? Y.clone().negate().addScaledVector(s.right, -1));
  b.FistR.getWorldPosition(s.fist);
  // part of the way there, when fading in from the clip that is playing
  const rest = 1 - (s.weight ?? 1);
  if (rest > 0) for (const m of moved) { m.bone.quaternion.slerp(m.q, rest); m.bone.position.lerp(m.p, rest); }
  return moved;
}
