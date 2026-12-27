// The clear lacquer over the paint. It mirrors the street sharply, whatever the paint below
// it is like, and the lamps nearby run over it from the place where they really stand.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { nearestLights } from '../town/nearest-lights.js';
import { surroundingsCode, surroundingsUniforms } from './surroundings.js';

const LIGHTS = 8;
const uniforms = {
  coatMirror: { value: 0 }, // What it mirrors when seen from straight above.
  coatEdge: { value: 1 }, // The same from the side.
  coatRoughness: { value: 0 },
  coatBright: { value: new THREE.Vector2() }, // From which brightness on things are mirrored brighter, and how much.
  coatLamp: { value: new THREE.Vector4() }, // Strength, metres of the lamp, strength and metres of its glow.
  coatPlaces: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, // The last number is how large it is.
  coatColors: { value: Array.from({ length: LIGHTS }, () => new THREE.Color(0)) },
};

function applyData() {
  const { mirror, edge, roughness, bright, lamp } = data.effects.coat;
  uniforms.coatMirror.value = mirror;
  uniforms.coatEdge.value = edge;
  uniforms.coatRoughness.value = roughness;
  uniforms.coatBright.value.set(bright.from, bright.strength);
  uniforms.coatLamp.value.set(lamp.strength, lamp.size, lamp.glow, lamp.glowSize);
}
applyData();
onDataChange('effects', applyData);

// `lights` are those of the town, or none where there is no town.
export function shineOnCoat(lights, car) {
  const { lamp, sign } = data.effects.coat;
  const near = nearestLights(lights, car, LIGHTS, lamp.reach);
  for (let i = 0; i < LIGHTS; i++) {
    const color = uniforms.coatColors.value[i].set(0);
    if (!near[i]) continue;
    const { light, share } = near[i];
    uniforms.coatPlaces.value[i].set(light.x, light.y, light.z, light.halo ? 1 : sign.size);
    color.set(light.color).multiplyScalar(share * (light.halo ? 1 : sign.strength));
  }
}

// How much of a coat the material has is set with the function this returns. It goes on
// after the surroundings, and before the glass is made clear.
export function addCoat(material) {
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  const own = { coatShare: { value: 0 }, coatFlakes: { value: 0 } };
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, surroundingsUniforms, own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCoat;
        uniform float coatShare, coatFlakes, coatMirror, coatEdge, coatRoughness; uniform vec2 coatBright; uniform vec4 coatLamp;
        uniform vec4 coatPlaces[${LIGHTS}]; uniform vec3 coatColors[${LIGHTS}];
        vec3 coatFlake(vec3 cell) {
          return fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453) - 0.5;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 coatNormal = normal; // The lacquer is smooth, the flakes below it are not.
        if (coatFlakes > 0.0) {
          vec3 grain = vCoat * 420.0;
          float seen = 1.0 - smoothstep(0.35, 1.1, length(fwidth(grain)));
          if (seen > 0.0) normal = normalize(normal + coatFlake(floor(grain)) * coatFlakes * seen);
        }
        #include <emissivemap_fragment>`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (coatShare > 0.0) {
          vec3 toEye = normalize(vViewPosition);
          float share = coatShare * (coatMirror + (coatEdge - coatMirror) * pow(1.0 - clamp(dot(coatNormal, toEye), 0.0, 1.0), 5.0));
          // A tight bend squeezes much of the street into a pixel, which would flicker.
          float bend = length(fwidth(coatNormal));
          vec3 way = inverseTransformDirection(reflect(-toEye, coatNormal), viewMatrix);
          vec3 seen = vec3(0.0);
          if (aroundShare > 0.0) {
            seen = ${surroundingsCode('way', 'min(1.0, coatRoughness + bend)')} * aroundShare;
            seen *= 1.0 + coatBright.y * smoothstep(coatBright.x, coatBright.x * 4.0, max(seen.r, max(seen.g, seen.b)));
          }
          vec3 place = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
          for (int i = 0; i < ${LIGHTS}; i++) {
            vec3 to = coatPlaces[i].xyz - place;
            float along = dot(to, way);
            if (along <= 0.0) continue;
            // By how many metres the mirrored look misses the lamp.
            float miss = length(to - way * along) / coatPlaces[i].w;
            float size = coatLamp.y + bend * along;
            float lamp = coatLamp.x * coatLamp.y / size * smoothstep(size, size * 0.4, miss);
            float glow = coatLamp.z * exp(-miss * miss / (coatLamp.w * coatLamp.w));
            seen += coatColors[i] * (lamp + glow);
          }
          outgoingLight = outgoingLight * (1.0 - share) + seen * share;
        }
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `${key} coat`;
  return (coat = 0, flakes = 0) => {
    own.coatShare.value = coat;
    own.coatFlakes.value = flakes;
  };
}
