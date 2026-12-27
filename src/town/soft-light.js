// The light that does not come straight from a lamp: what lit ground and pavements throw
// back, and how much of the sky is to be seen between the houses. It is worked out once,
// from the pictures of heights that the shadows of the lamps need as well.
import * as THREE from 'three';
import { createPass } from '../picture/pass.js';

const CELL = 2; // Metres.
const WAYS = 12; // Directions in which to look for the sky,
const STEPS = 16; // and places on each,
const FAR = 45; // up to this many metres.
const HOUSE = 2; // Metres above the ground.

// `lampLight` is GLSL with vec3 lightAt(vec2 at), the light on the ground. `spread` is how far
// in metres it is thrown. Returns a target with the root of the light and, in alpha, the sky.
export function drawSoftLight(renderer, { area, top, bottom, ground, groundArea, uniforms, lampLight, spread, brightest }) {
  const size = [Math.round(area.z / CELL), Math.round(area.w / CELL)];
  const exact = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const places = `uniform vec4 area, groundArea; uniform sampler2D top, bottom, ground;
    float groundAt(vec2 at) { return texture2D(ground, (at - groundArea.xy) / groundArea.zw).r; }
    // The roof of a house, or the ground. Trees let the sky through.
    float solidAt(vec2 at) {
      vec2 spot = (at - area.xy) / area.zw;
      float low = groundAt(at), high = texture2D(top, spot).r;
      return texture2D(bottom, spot).r < low - 50.0 ? max(high, low) : low;
    }`;
  const shared = { area: { value: area }, groundArea: { value: groundArea }, top: { value: top }, bottom: { value: bottom }, ground: { value: ground } };
  // Inside of houses there is nothing to know. Alpha is 0 there.
  const light = new THREE.WebGLRenderTarget(...size, exact);
  const lightPass = createPass(renderer, { ...shared, ...uniforms }, `${places}\n${lampLight}
    void main() {
      vec2 at = area.xy + vUv * area.zw;
      vec3 sum = vec3(0.0);
      for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) sum += lightAt(at + (vec2(x, y) - 0.5) * ${(CELL / 2).toFixed(1)});
      gl_FragColor = solidAt(at) > groundAt(at) + ${HOUSE.toFixed(1)} ? vec4(0.0) : vec4(sum / 4.0, 1.0);
    }`);
  const sky = new THREE.WebGLRenderTarget(...size, exact);
  const skyPass = createPass(renderer, shared, `${places}
    void main() {
      vec2 at = area.xy + vUv * area.zw;
      float from = groundAt(at), seen = 0.0;
      for (int i = 0; i < ${WAYS}; i++) {
        float turn = float(i) * ${((Math.PI * 2) / WAYS).toFixed(5)};
        float steepest = 0.0;
        for (int n = 1; n <= ${STEPS}; n++) {
          float away = ${FAR.toFixed(1)} * pow(float(n) / float(${STEPS}), 1.5);
          steepest = max(steepest, (solidAt(at + vec2(cos(turn), sin(turn)) * away) - from) / away);
        }
        seen += 1.0 / (1.0 + steepest * steepest); // The square of the cosine of the angle.
      }
      gl_FragColor = solidAt(at) > from + ${HOUSE.toFixed(1)} ? vec4(0.0) : vec4(seen / float(${WAYS}), 0.0, 0.0, 1.0);
    }`);
  const result = new THREE.WebGLRenderTarget(...size, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const reach = Math.ceil((spread * 2.5) / CELL);
  const join = createPass(renderer, { light: { value: light.texture }, sky: { value: sky.texture } }, `uniform sampler2D light, sky;
    void main() {
      ivec2 last = textureSize(light, 0) - 1, here = ivec2(gl_FragCoord.xy);
      vec4 thrown = vec4(0.0);
      vec2 open = vec2(0.0);
      for (int y = -${reach}; y <= ${reach}; y++) for (int x = -${reach}; x <= ${reach}; x++) {
        ivec2 at = clamp(here + ivec2(x, y), ivec2(0), last);
        float square = float(x * x + y * y);
        thrown += texelFetch(light, at, 0) * exp(-square * ${((CELL * CELL) / (2 * spread * spread)).toFixed(5)});
        if (square < 9.0) open += texelFetch(sky, at, 0).ra * exp(-square * 0.6);
      }
      gl_FragColor = vec4(sqrt(min(thrown.rgb / max(thrown.a, 0.001) / ${brightest.toFixed(1)}, 1.0)), open.g > 0.0001 ? open.r / open.g : 0.5);
    }`);
  lightPass.draw(light);
  skyPass.draw(sky);
  join.draw(result);
  for (const thing of [light, sky, lightPass.material, skyPass.material, join.material]) thing.dispose();
  return result;
}
