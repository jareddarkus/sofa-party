// Drops unused animation clips from the site copies of the KayKit GLBs (meshes and textures untouched).
import fs from 'node:fs';
const KEEP = ['Idle', 'Walking_A', 'Running_A', 'Cheer', 'Sit_Floor_Idle', 'Sit_Chair_Idle', 'Jump_Idle', 'Jump_Full_Short', 'Death_A', 'Death_A_Pose', 'Hit_A', 'Interact', 'PickUp', 'Throw', 'Use_Item', 'Lie_Idle',
  '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Ranged_Aiming', '2H_Ranged_Shoot', 'Unarmed_Melee_Attack_Kick', 'Spellcast_Shoot'];
const dir = new URL('../docs/assets/kaykit/', import.meta.url);
for (const name of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const data = fs.readFileSync(new URL(name, dir));
  const jsonLen = data.readUInt32LE(12);
  const json = JSON.parse(data.subarray(20, 20 + jsonLen).toString());
  const bin = data.subarray(28 + jsonLen);
  json.animations = json.animations.filter(a => KEEP.includes(a.name));
  const used = new Set();
  for (const m of json.meshes) for (const p of m.primitives) {
    Object.values(p.attributes).forEach(i => used.add(i));
    if (p.indices !== undefined) used.add(p.indices);
    if (p.targets) throw new Error('morph targets not handled');
  }
  for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) used.add(s.inverseBindMatrices);
  for (const a of json.animations) for (const s of a.samplers) { used.add(s.input); used.add(s.output); }
  const accessorMap = new Map(), accessors = [], viewMap = new Map(), views = [], chunks = [];
  let offset = 0;
  const addView = i => {
    if (viewMap.has(i)) return viewMap.get(i);
    const v = { ...json.bufferViews[i] };
    const chunk = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    v.byteOffset = offset;
    chunks.push(chunk, Buffer.alloc((4 - chunk.length % 4) % 4));
    offset += chunk.length + (4 - chunk.length % 4) % 4;
    viewMap.set(i, views.length);
    views.push(v);
    return views.length - 1;
  };
  [...used].sort((a, b) => a - b).forEach(i => {
    const a = { ...json.accessors[i] };
    if (a.sparse) throw new Error('sparse accessor not handled');
    a.bufferView = addView(a.bufferView);
    accessorMap.set(i, accessors.length);
    accessors.push(a);
  });
  for (const img of json.images ?? []) if (img.bufferView !== undefined) img.bufferView = addView(img.bufferView);
  for (const m of json.meshes) for (const p of m.primitives) {
    for (const k in p.attributes) p.attributes[k] = accessorMap.get(p.attributes[k]);
    if (p.indices !== undefined) p.indices = accessorMap.get(p.indices);
  }
  for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = accessorMap.get(s.inverseBindMatrices);
  for (const a of json.animations) for (const s of a.samplers) { s.input = accessorMap.get(s.input); s.output = accessorMap.get(s.output); }
  json.accessors = accessors;
  json.bufferViews = views;
  json.buffers = [{ byteLength: offset }];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 0x20)]);
  const head = Buffer.alloc(20), binHead = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + offset, 8);
  head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  binHead.writeUInt32LE(offset, 0); binHead.write('BIN\0', 4);
  fs.writeFileSync(new URL(name, dir), Buffer.concat([head, text, binHead, ...chunks]));
  console.log(name, (data.length / 1e6).toFixed(2), '->', ((28 + text.length + offset) / 1e6).toFixed(2), 'MB', json.animations.length, 'clips');
}
