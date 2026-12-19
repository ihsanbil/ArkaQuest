// Bahan "tanah liat" untuk gaya Diorama: MeshStandardMaterial doff (roughness 1)
// dengan tambahan shader kecil:
//   - butiran halus (seperti permukaan gerabah) dari noise posisi dunia,
//   - sisi atas sedikit lebih terang, bagian bawah sedikit lebih gelap,
//     sehingga setiap kotak terlihat seperti lempengan yang dibentuk tangan.
// Bekerja untuk mesh biasa maupun instanced (Instances drei).

import * as THREE from "three";

const cache = new Map<string, THREE.MeshStandardMaterial>();

type Opsi = { butir?: number; flat?: boolean; vertexColors?: boolean };

export function bahanTanahLiat(warna: string, { butir = 0.07, flat = false, vertexColors = false }: Opsi = {}) {
  const kunci = `${warna}|${butir}|${flat}|${vertexColors}`;
  const ada = cache.get(kunci);
  if (ada) return ada;
  const m = new THREE.MeshStandardMaterial({ color: warna, roughness: 1, metalness: 0, flatShading: flat, vertexColors });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uButir = { value: butir };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPosDunia;\nvarying vec3 vNormDunia;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 pd = vec4(transformed, 1.0);
        vec3 nd = objectNormal;
        #ifdef USE_INSTANCING
          pd = instanceMatrix * pd;
          nd = mat3(instanceMatrix) * nd;
        #endif
        vPosDunia = (modelMatrix * pd).xyz;
        vNormDunia = normalize(mat3(modelMatrix) * nd);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uButir;
        varying vec3 vPosDunia;
        varying vec3 vNormDunia;
        float hashTL(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float noiseTL(vec3 p) {
          vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          float a = mix(mix(hashTL(i), hashTL(i + vec3(1,0,0)), f.x), mix(hashTL(i + vec3(0,1,0)), hashTL(i + vec3(1,1,0)), f.x), f.y);
          float b = mix(mix(hashTL(i + vec3(0,0,1)), hashTL(i + vec3(1,0,1)), f.x), mix(hashTL(i + vec3(0,1,1)), hashTL(i + vec3(1,1,1)), f.x), f.y);
          return mix(a, b, f.z);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float butirTL = noiseTL(vPosDunia * 2.3) * 0.6 + noiseTL(vPosDunia * 9.0) * 0.4;
        diffuseColor.rgb *= 1.0 - uButir + butirTL * uButir * 2.0;
        diffuseColor.rgb *= mix(0.86, 1.08, smoothstep(-0.6, 0.9, vNormDunia.y));`,
      );
  };
  m.customProgramCacheKey = () => `tanahLiat-${butir}-${flat}-${vertexColors}`;
  cache.set(kunci, m);
  return m;
}
