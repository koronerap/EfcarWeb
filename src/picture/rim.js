// A thin light along the edges of things, as if the sky behind them shone around them.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';

const uniforms = { rimColor: { value: new THREE.Color() }, rimPower: { value: 3 }, rimSky: { value: 1 } };
const strengths = { car: { value: 0 }, people: { value: 0 }, town: { value: 0 } };

function applyData() {
  const { rim } = data.effects;
  uniforms.rimColor.value.set(rim.color);
  uniforms.rimPower.value = rim.power;
  for (const [name, strength] of Object.entries(strengths)) strength.value = rim[name];
}
applyData();
onDataChange('effects', applyData);

// How bright the sky is, from 0 to 1.
export const setRimSky = (level) => (uniforms.rimSky.value = level);

// `kind` is one of the strengths in effects.json. Keeps what the material changed before.
export function addRim(material, kind) {
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, { rimStrength: strengths[kind] });
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimPower, rimSky, rimStrength;').replace(
      '#include <opaque_fragment>',
      `{
        float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        // The sky reaches what looks up, the ground only gives back a little.
        float sky = 0.55 + 0.45 * inverseTransformDirection(normal, viewMatrix).y;
        // Colours in the corners of a triangle can end up below 0 on its edge.
        float bright = max(0.0, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
        outgoingLight += rimColor * pow(edge, rimPower) * sky * rimSky * rimStrength * (0.35 + 0.65 * sqrt(bright));
      }
      #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => `${key} rim`;
  return material;
}
