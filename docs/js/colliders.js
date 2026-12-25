// Solid bodies that follow the skeleton: a ball round each head and a capsule along every limb,
// sized from that character's own mesh, so hats and big heads count and nothing is guessed.
import * as THREE from '../vendor/three.module.js';

const LIMBS = [['Body', 'Torso', 'body'], ['Torso', 'Head', 'body'], ...['R', 'L'].flatMap(k => [
  ['UpperArm' + k, 'LowerArm' + k, 'arm' + k], ['LowerArm' + k, 'Fist' + k, 'arm' + k], ['UpperLeg' + k, 'LowerLeg' + k, 'leg'], ['LowerLeg' + k, 'Foot' + k, 'leg']])];
const line = new THREE.Line3(), near = new THREE.Vector3();
const percentile = (list, p) => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * p)];

// null until the character has loaded
export function bodyRig(root) {
  root.updateMatrixWorld(true);
  const bone = n => root.getObjectByName(n), head = bone('Head');
  if (!head || LIMBS.some(([a, b]) => !bone(a) || !bone(b))) return null;
  const ends = LIMBS.map(([a, b]) => [bone(a).getWorldPosition(new THREE.Vector3()), bone(b).getWorldPosition(new THREE.Vector3())]);
  const skull = [], spread = LIMBS.map(() => []), v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const isHead = o.userData.part === 'head';
    for (let i = 0; i < o.geometry.attributes.position.count; i += 3) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      if (isHead) { skull.push(v.clone()); continue; }
      let best = 0, d = 9;
      ends.forEach(([a, b], k) => { line.set(a, b).closestPointToPoint(v, true, near); const x = near.distanceTo(v); if (x < d) { d = x; best = k; } });
      spread[best].push(d);
    }
  });
  if (!skull.length) return null;
  const centre = new THREE.Box3().setFromPoints(skull).getCenter(new THREE.Vector3());
  const radius = percentile(skull.map(p => p.distanceTo(centre)), .82);
  const local = (n, p) => bone(n).worldToLocal(p.clone());
  const parts = [{ part: 'head', from: head, a: local('Head', centre), to: head, b: local('Head', centre), r: radius }];
  LIMBS.forEach(([a, b, part], k) => parts.push({ part, from: bone(a), a: new THREE.Vector3(), to: bone(b), b: new THREE.Vector3(), r: Math.max(.09, Math.min(.46, spread[k].length ? percentile(spread[k], .8) : .12)) }));
  return parts;
}

// where those parts are right now
export const capsules = (rig, out = []) => {
  rig.forEach((p, i) => {
    const c = out[i] ??= { part: p.part, r: p.r, a: new THREE.Vector3(), b: new THREE.Vector3() };
    p.from.localToWorld(c.a.copy(p.a));
    p.to.localToWorld(c.b.copy(p.b));
  });
  return out;
};

// stand-ins while a character is still loading (and in the headless tests)
export const simple = z => [['head', 1.85, 1.86, .55], ['body', .6, 1.3, .38], ['leg', .1, .6, .2]]
  .map(([part, lo, hi, r]) => ({ part, r, a: new THREE.Vector3(0, lo, z), b: new THREE.Vector3(0, hi, z) }));
