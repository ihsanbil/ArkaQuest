// Optimasi karakter KayKit Adventurers (CC0) untuk web mobile.
//
// Satu file asli = ±3,6 MB (76 animasi + senjata/perisai/topi). Kelima karakter memakai
// rig 41 tulang yang identik, jadi dipecah menjadi:
//   - <karakter>.glb  : mesh tubuh + rig, TANPA animasi            (±110 KB)
//   - animations.glb  : rig + 11 klip yang dipakai game, TANPA mesh  (±340 KB)
// Klip diputar ke karakter mana pun lewat THREE.AnimationMixer (nama tulang sama).
//
// Pemakaian:
//   npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node tools/optimize-characters.mjs <sumber.glb> <tujuan.glb> character
//   node tools/optimize-characters.mjs Rogue.glb public/models/characters/animations.glb animations
//
// Geometri & animasi dikompres EXT_meshopt_compression → di klien pakai MeshoptDecoder
// (useGLTF dari drei sudah mengaktifkannya secara default).
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptEncoder.ready;
const KEEP_ANIMS = ['Unarmed_Idle','Running_A','Walking_A','Jump_Start','Jump_Idle','Jump_Land','Hit_A','Cheer','Death_A','Interact','Sit_Floor_Idle'];
const KEEP_MESH = /_(ArmLeft|ArmRight|Body|Head|Head_Hooded|LegLeft|LegRight)$/;
const [src, dst, mode] = process.argv.slice(2);   // mode: 'character' | 'animations'
const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src); const r = doc.getRoot();
const dropAnim = (a) => { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); };
for (const n of r.listNodes()) {
  if (!n.getMesh()) continue;
  if (mode === 'animations' || !KEEP_MESH.test(n.getName())) n.dispose();
}
for (const a of r.listAnimations()) if (mode === 'character' || !KEEP_ANIMS.includes(a.getName())) dropAnim(a);
if (mode === 'animations') { for (const s of r.listSkins()) s.dispose(); for (const t of r.listTextures()) t.dispose(); for (const m of r.listMaterials()) m.dispose(); }
await doc.transform(prune({ keepLeaves: true }), dedup(), resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(dst, doc);
console.log(dst.split('/').pop().padEnd(22), (fs.statSync(dst).size/1024).toFixed(0).padStart(4)+' KB | anims', r.listAnimations().length, '| meshes', r.listMeshes().length, '| skins', r.listSkins().length);
