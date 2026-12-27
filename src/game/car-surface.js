// Windows one can look through, and rain drops that stand on the car.
import * as THREE from 'three';
import { ease } from './math.js';

const uniforms = { beadWet: { value: 0 }, beadTime: { value: 0 }, beadSize: { value: new THREE.Vector2(1, 1) }, beadBend: { value: 0 } };

// `rain` goes from 0 to 1 and the rest are the `beads` of effects.json. The car takes a
// while to get wet and longer to dry.
export function wetCar(rain, { size, large, bend, seconds, soakSeconds, drySeconds }, dt) {
  const { beadWet } = uniforms;
  const wanted = Math.sqrt(rain);
  beadWet.value = ease(beadWet.value, wanted, 1 / (wanted > beadWet.value ? soakSeconds : drySeconds), dt);
  if (beadWet.value < 0.01) beadWet.value = 0;
  uniforms.beadTime.value = (uniforms.beadTime.value + dt / seconds) % 1000;
  uniforms.beadSize.value.set(size, large);
  uniforms.beadBend.value = bend;
}

function extend(material, name, change) {
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    change(shader);
  };
  material.customProgramCacheKey = () => `${key} ${name}`;
  return material;
}

// Drops come, grow and run off. They are drawn from the place on the car, and fade out
// before they get smaller than a pixel.
export const addBeads = (material) => extend(material, 'beads', (shader) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBead;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBead = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vBead; uniform mat3 normalMatrix; uniform float beadWet, beadTime, beadBend; uniform vec2 beadSize;
      float beadChance(vec2 cell) { return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453); }
      // Which way the surface of a drop leans here.
      vec2 beads(vec2 at, float size) {
        float seen = 1.0 - smoothstep(0.14, 0.35, max(fwidth(at.x), fwidth(at.y)) / size);
        if (seen <= 0.0) return vec2(0.0);
        vec2 cell = floor(at / size);
        float life = beadTime + beadChance(cell + 5.1);
        cell += floor(life) * 17.0;
        life = fract(life);
        vec2 middle = vec2(beadChance(cell + 7.3), beadChance(cell + 3.1)) * 0.4 - 0.2;
        float radius = mix(0.14, 0.3, beadChance(cell + 11.7)) * smoothstep(0.0, 0.25, life) * smoothstep(1.0, 0.85, life);
        vec2 from = (fract(at / size) - 0.5 - middle) / max(radius, 0.001);
        return from * smoothstep(1.0, 0.75, length(from)) * step(beadChance(cell), beadWet * 0.8) * seen;
      }`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      if (beadWet > 0.0) {
        vec3 turned = abs(cross(dFdx(vBead), dFdy(vBead)));
        bool top = turned.y >= max(turned.x, turned.z), aside = turned.x >= turned.z;
        vec2 plane = top ? vBead.xz : aside ? vBead.zy : vBead.xy;
        vec2 lean = beads(plane, beadSize.x) + beads(plane + 0.37, beadSize.y);
        normal = normalize(normal + normalMatrix * (top ? vec3(lean.x, 0.0, lean.y) : aside ? vec3(0.0, lean.y, lean.x) : vec3(lean, 0.0)) * beadBend);
      }`,
    );
});

// The lens of a lamp has ribs, which are brighter where they face the eye. `ribs` is how
// many there are in a metre and `depth` how much darker it is between them.
const lens = { lensRibs: { value: 1 }, lensDepth: { value: 0 } };
export function setLens({ ribs, depth }) {
  lens.lensRibs.value = ribs;
  lens.lensDepth.value = depth;
}
export const addLens = (material) => extend(material, 'lens', (shader) => {
  Object.assign(shader.uniforms, lens);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLens;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLens = position;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLens; uniform float lensRibs, lensDepth;').replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    {
      float at = vLens.x * lensRibs;
      float seen = 1.0 - smoothstep(0.25, 0.6, fwidth(at));
      float rib = mix(0.5, pow(abs(sin(at * 3.14159)), 0.7), seen);
      float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance *= mix(1.0, rib * (0.4 + 0.6 * facing), lensDepth);
    }`,
  );
});

// What the glass mirrors stays as bright as before, however clear the glass is.
export const addClearGlass = (material) => extend(material, 'clear', (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `if (diffuseColor.a < 1.0) {
      float clear = diffuseColor.a;
      vec3 mirroredLight = outgoingLight - totalDiffuse;
      diffuseColor.a = clamp(max(clear, max(mirroredLight.r, max(mirroredLight.g, mirroredLight.b))), 0.0, 1.0);
      outgoingLight = (totalDiffuse * clear + mirroredLight) / diffuseColor.a;
    }
    #include <opaque_fragment>`,
  );
});
