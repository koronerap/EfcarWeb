// The moving net of light that waves throw on shallow ground and on the walls beside
// the water: the edges between two layers of drifting cells.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';

export const causticUniforms = {
  causticBeat: { value: 0 },
  causticSize: { value: 1 },
  causticSharpness: { value: 1 },
  causticSea: { value: 0 },
  causticQuay: { value: 0 },
  causticReach: { value: 1 },
  shallowColor: { value: new THREE.Color() },
  seaHeight: { value: 0 },
  moonOnWater: { value: new THREE.Color() },
};

function applyData() {
  const { caustics } = data.effects;
  causticUniforms.causticSize.value = caustics.size;
  causticUniforms.causticSharpness.value = caustics.sharpness;
  causticUniforms.causticSea.value = caustics.sea;
  causticUniforms.causticQuay.value = caustics.quay;
  causticUniforms.causticReach.value = caustics.reach;
  causticUniforms.shallowColor.value.set(caustics.shallow);
}
applyData();
onDataChange('effects', applyData);

export function moveCaustics(dt) {
  causticUniforms.causticBeat.value = (causticUniforms.causticBeat.value + (dt / data.effects.caustics.seconds) * Math.PI * 2) % (Math.PI * 2);
}

// Needs `hash`, which gives a number from 0 to 1 for a cell.
export const caustics = `
uniform float causticBeat, causticSize, causticSharpness, causticSea, causticQuay, causticReach, seaHeight;
uniform vec3 shallowColor, moonOnWater;
float cellEdge(vec2 at, float beat) {
  vec2 cell = floor(at), inside = fract(at);
  float first = 9.0, second = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 next = vec2(x, y);
    vec2 seed = vec2(hash(cell + next), hash(cell + next + 31.0));
    vec2 to = next + 0.5 + 0.4 * sin(beat + 6.2831853 * seed) - inside;
    float square = dot(to, to);
    if (square < first) { second = first; first = square; } else if (square < second) second = square;
  }
  return sqrt(second) - sqrt(first);
}
float causticsAt(vec2 at) {
  at /= causticSize;
  float one = 1.0 - smoothstep(0.0, 0.45, cellEdge(at, causticBeat));
  float two = 1.0 - smoothstep(0.0, 0.5, cellEdge(at * 1.43 + 3.7, 2.0 - causticBeat));
  return pow(min(1.0, one * 0.75 + two * 0.45), causticSharpness);
}
// On things that stand at the water, up to a good metre above it.
vec3 causticsBeside(vec3 place, vec3 lamps) {
  float low = smoothstep(1.35, 0.1, place.y - seaHeight);
  if (low <= 0.0 || causticQuay <= 0.0) return vec3(0.0);
  return (moonOnWater + lamps) * causticsAt(vec2(place.x + place.z, place.y * 1.6 + place.x * 0.3)) * low * causticQuay;
}`;
