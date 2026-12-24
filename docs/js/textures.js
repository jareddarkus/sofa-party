// Grain for every floor (ambientCG, CC0). The pictures are grey, so each floor keeps its own colour.
import * as THREE from '../vendor/three.module.js';

const TILE = { grass: 4, sand: 5, wood: 4, court: 6, fabric: 3 };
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
  float g = texture2D(grain, grainAt.xz / ${TILE[kind].toFixed(1)}).r * texture2D(grain, grainAt.zx / ${(TILE[kind] * 4.7).toFixed(1)}).r;
  diffuseColor.rgb *= g * 1.3;`);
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

const box = new THREE.Box3(), size = new THREE.Vector3();
// every broad, flat thing under root is a floor of some kind
export function dressFloors(root) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.material.isMeshStandardMaterial || o.material.map || o.material.transparent) return;
    let kind = o.userData.surface;
    if (!kind) {
      box.setFromObject(o).getSize(size);
      if (size.y > .7 || size.x * size.z < 12 || size.x < 2 || size.z < 2) return;
      kind = guess(o.material.color);
    }
    o.material = textured(o.material, kind);
  });
}
