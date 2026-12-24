// Grain for every floor (ambientCG, CC0). The pictures are grey, so each floor keeps its own colour.
import * as THREE from '../vendor/three.module.js';

const TILE = { grass: 6, sand: 8, wood: 4, court: 6, fabric: 3 };
const cache = new Map();
function map(kind) {
  if (!cache.has(kind)) {
    const t = new THREE.TextureLoader().load(new URL(`../assets/tex/${kind}.jpg`, import.meta.url).href);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    cache.set(kind, t);
  }
  return cache.get(kind);
}

// laid out by position in the world, so any shape tiles the same without stretching
function textured(material, kind) {
  const m = material.clone();
  m.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: map(kind) };
    shader.vertexShader = 'varying vec3 grainAt;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  grainAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = 'uniform sampler2D grain; varying vec3 grainAt;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  // two sizes mixed, so the repeat does not show
  float g = texture2D(grain, vec2(grainAt.x, -grainAt.z) / ${TILE[kind].toFixed(1)}).r;      // tufts point away from the camera
  ${kind === 'grass' || kind === 'sand' ? 'diffuseColor.rgb *= g * 1.1;' : `diffuseColor.rgb *= g * texture2D(grain, grainAt.zx / ${(TILE[kind] * 4.7).toFixed(1)}).r * 1.3;`}`);
  };
  m.customProgramCacheKey = () => 'grain-' + kind;
  return m;
}

function guess(color) {
  const { r, g, b } = color.clone().convertLinearToSRGB();
  if (g > r * 1.08 && g > b) return 'grass';
  if (r > g && g > b) return r + g > 1.45 ? 'sand' : 'wood';
  return b > r && r > g * .95 ? 'fabric' : 'court';
}

// ---------- blades that stick up out of the lawn and lean with the wind ----------
const clock = { value: 0 };
let tuft, blades;
function tuftParts() {
  if (tuft) return;
  const at = [], normal = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = .03 + (i % 3) * .06, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .05, h = .65 + (i * 37 % 10) / 28;
    const dx = Math.cos(a + 1.6) * w, dz = Math.sin(a + 1.6) * w, lx = Math.cos(a) * h * .35, lz = Math.sin(a) * h * .35;
    at.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lx, h, z + lz);
    for (let k = 0; k < 3; k++) normal.push(0, 1, 0);                    // lit like the ground it grows from
  }
  tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  tuft.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  blades = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide });
  blades.onBeforeCompile = shader => {
    shader.uniforms.wind = clock;
    shader.vertexShader = 'uniform float wind; varying float tall;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  tall = position.y;
  vec2 root = instanceMatrix[3].xz;
  float gust = sin(wind * 1.7 + root.x * .35 + root.y * .27) * .22 + sin(wind * 3.9 + root.x * 1.3 - root.y) * .07;
  transformed.x += gust * position.y * position.y;
  transformed.z += gust * .5 * position.y * position.y;`);
    shader.fragmentShader = 'varying float tall;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= mix(.82, 1.5, clamp(tall, 0., 1.));`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);');
  };
  blades.customProgramCacheKey = () => 'blades';
}

// scatter tufts over the upward faces of a lawn, leaving out whatever something else is lying on
function sow(o, covers, rand, room) {
  const g = o.geometry, at = g.attributes.position, index = g.index, faces = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let total = 0;
  for (let i = 0; i < (index ? index.count : at.count); i += 3) {
    const [p, q, r] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
    n.copy(q).sub(p).cross(c.copy(r).sub(p));
    const area = n.length() / 2;
    if (area < 1e-4 || n.y / (area * 2) < .9) continue;
    total += area;
    faces.push({ p, q, r, upto: total });
  }
  const height = o.userData.blade ?? .42, spots = [];
  const tries = Math.min(Math.round(total * (height < .3 ? 9 : 5)), 40000);
  const top = new THREE.Box3().setFromObject(o).max.y;
  for (let i = 0; i < tries && spots.length < room; i++) {
    const pick = rand() * total, f = faces.find(f => f.upto >= pick);
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    a.copy(f.p).addScaledVector(b.copy(f.q).sub(f.p), u).addScaledVector(c.copy(f.r).sub(f.p), v);
    if (Math.abs(a.x) > 30 || a.z < -26 || a.z > 30) continue;                    // only where the camera looks closely
    if (o.userData.bare?.(a.x, a.z)) continue;
    if (covers.some(k => k.o !== o && k.box.max.y > top + .005 && a.x > k.box.min.x && a.x < k.box.max.x && a.z > k.box.min.z && a.z < k.box.max.z)) continue;
    spots.push({ x: a.x, y: a.y, z: a.z, h: height * (.7 + rand() * .7) });
  }
  if (!spots.length) return null;
  tuftParts();
  const mesh = new THREE.InstancedMesh(tuft, blades, spots.length), dummy = new THREE.Object3D(), tint = new THREE.Color();
  spots.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.y = rand() * 6.28;
    dummy.scale.set(s.h * 1.5, s.h, s.h * 1.5);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tint.copy(o.material.color).multiplyScalar(.92 + rand() * .2));
  });
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => { clock.value = performance.now() / 1000 % 1000; };
  return mesh;
}

const box = new THREE.Box3(), size = new THREE.Vector3();
// every broad, flat thing under the roots is a floor of some kind
export function dressFloors(...roots) {
  const floors = [];
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.material.isMeshStandardMaterial || o.material.map || o.material.transparent || o.material.vertexColors) return;      // painted roads stay smooth
      let kind = o.userData.surface;
      box.setFromObject(o).getSize(size);
      if (!kind) {
        if (size.y > .7 || size.x * size.z < 12 || size.x < 2 || size.z < 2) return;
        kind = guess(o.material.color);
      }
      o.material = textured(o.material, kind);
      floors.push({ o, kind, box: box.clone(), area: size.x * size.z });
    });
  }
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let room = 14000;
  // the highest lawns first, so a pitch gets its blades before the meadow round it
  for (const f of floors.filter(f => f.kind === 'grass' && f.area > 30 && f.box.max.y < .5 && !f.o.userData.mown).sort((a, b) => b.box.max.y - a.box.max.y)) {
    const lawn = sow(f.o, floors, rand, room);
    if (!lawn) continue;
    room -= lawn.count;
    roots[0].add(lawn);
  }
}
