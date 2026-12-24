// Rounds off the low-poly characters: every triangle becomes four, and the new points bulge
// out along the surface normals (Phong tessellation). Sharp creases stay sharp.
import { THREE } from './stage.js';

const CREASE = Math.cos(THREE.MathUtils.degToRad(62)), BULGE = .7;
const done = new WeakMap(), puffed = new WeakMap();

// `around` grows the shape a little about that point: hair must sit clear of the rounded skull
export function smooth(geometry, around = null) {
  if (!done.has(geometry)) done.set(geometry, tessellate(geometry));
  const round = done.get(geometry);
  if (!around) return round;
  if (!puffed.has(round)) {
    const bigger = round.clone();
    bigger.translate(-around.x, -around.y, -around.z).scale(1.07, 1.07, 1.07).translate(around.x, around.y, around.z);
    puffed.set(round, bigger);
  }
  return puffed.get(round);
}

function tessellate(source) {
  const g = source.index ? source.toNonIndexed() : source;
  const pos = g.attributes.position, n = pos.count;
  const v = i => new THREE.Vector3().fromBufferAttribute(pos, i);
  const key = i => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;

  // smooth normals: average the faces that meet at a point, leaving out those past the crease
  const faces = [], at = new Map();
  for (let i = 0; i < n; i += 3) {
    const a = v(i), face = v(i + 1).sub(a).cross(v(i + 2).sub(a));
    faces.push({ normal: face.clone().normalize(), area: face });
    for (let k = 0; k < 3; k++) {
      const id = key(i + k);
      if (!at.has(id)) at.set(id, []);
      at.get(id).push(faces.length - 1);
    }
  }
  const normals = Array.from({ length: n }, (_, i) => {
    const own = faces[Math.floor(i / 3)].normal, sum = new THREE.Vector3();
    for (const f of at.get(key(i))) if (faces[f].normal.dot(own) > CREASE) sum.add(faces[f].area);
    return sum.lengthSq() ? sum.normalize() : own.clone();
  });

  const names = Object.keys(g.attributes).filter(k => k !== 'normal');
  const out = Object.fromEntries(names.map(k => [k, []])), outNormals = [];
  const read = (attr, i) => Array.from({ length: attr.itemSize }, (_, c) => attr.getComponent(i, c));
  const corner = i => ({ p: v(i), n: normals[i], data: Object.fromEntries(names.filter(k => k !== 'position').map(k => [k, read(g.attributes[k], i)])) });

  function middle(a, b) {
    const flat = a.p.clone().add(b.p).multiplyScalar(.5);
    const onto = c => flat.clone().addScaledVector(c.n, -flat.clone().sub(c.p).dot(c.n));
    const curved = onto(a).add(onto(b)).multiplyScalar(.5);
    const data = {};
    for (const k of Object.keys(a.data)) if (k !== 'skinIndex' && k !== 'skinWeight') data[k] = a.data[k].map((x, c) => (x + b.data[k][c]) / 2);
    if (a.data.skinIndex) {
      const weight = new Map();
      for (const c of [a, b]) c.data.skinIndex.forEach((bone, j) => weight.set(bone, (weight.get(bone) ?? 0) + c.data.skinWeight[j] / 2));
      const top = [...weight].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const total = top.reduce((s, x) => s + x[1], 0) || 1;
      while (top.length < 4) top.push([0, 0]);
      data.skinIndex = top.map(x => x[0]);
      data.skinWeight = top.map(x => x[1] / total);
    }
    return { p: flat.lerp(curved, BULGE), n: a.n.clone().add(b.n).normalize(), data };
  }
  const push = c => {
    out.position.push(c.p.x, c.p.y, c.p.z);
    outNormals.push(c.n.x, c.n.y, c.n.z);
    for (const k of Object.keys(c.data)) out[k].push(...c.data[k]);
  };

  for (let i = 0; i < n; i += 3) {
    const a = corner(i), b = corner(i + 1), c = corner(i + 2);
    const ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
    [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca].forEach(push);
  }
  const result = new THREE.BufferGeometry();
  for (const k of names) {
    const attr = g.attributes[k];
    // decoded values are read back through getComponent, so joints stay integers and the rest floats
    result.setAttribute(k, k === 'skinIndex' ? new THREE.Uint16BufferAttribute(out[k], attr.itemSize) : new THREE.Float32BufferAttribute(out[k], attr.itemSize));
  }
  result.setAttribute('normal', new THREE.Float32BufferAttribute(outNormals, 3));
  return result;
}
