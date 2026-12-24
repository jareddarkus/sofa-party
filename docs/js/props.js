// Ready-made models (KayKit, CC0). In the headless tests there is no page, so they stay empty.
import * as THREE from '../vendor/three.module.js';

const cache = new Map();
let loader;

export function load(name) {
  if (!cache.has(name)) cache.set(name, (async () => {
    loader ??= new (await import('../vendor/addons/loaders/GLTFLoader.js')).GLTFLoader();
    const { scene } = await loader.loadAsync(new URL(`../assets/props/${name}${name.endsWith('.glb') ? '' : '.gltf'}`, import.meta.url).href);
    scene.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    const box = new THREE.Box3().setFromObject(scene);
    return { scene, size: box.getSize(new THREE.Vector3()), low: box.min.y };
  })());
  return cache.get(name);
}

// resolves once everything asked for so far has arrived
export const settled = () => Promise.allSettled([...cache.values()]);

// prop('nature/rock_single_A', { at: [x, y, z], w: 1.2 }) stands on y, scaled to that width (or height h)
export function prop(name, { at = [0, 0, 0], ry = 0, w, h, shadow = true } = {}) {
  const holder = new THREE.Group();
  holder.position.set(...at);
  holder.rotation.y = ry;
  if (!globalThis.document) return holder;
  load(name).then(({ scene, size, low }) => {
    const copy = scene.clone();
    const s = h ? h / size.y : w ? w / Math.max(size.x, size.z) : 1;
    copy.scale.setScalar(s);
    copy.position.y = -low * s;
    if (!shadow) copy.traverse(o => { if (o.isMesh) o.castShadow = false; });
    holder.add(copy);
  }).catch(e => console.warn('model', name, e));
  return holder;
}
