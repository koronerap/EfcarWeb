// The eye gets used to the dark and to bright places. One pixel remembers how bright the
// picture was lately, and the film is exposed a little longer or shorter for it.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { createPass } from './pass.js';

const ACROSS = 24; // Places to look at, and how many
const DOWN = 14; // rows of them.

export function createEye(renderer) {
  const options = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  let [seen, next] = [new THREE.WebGLRenderTarget(1, 1, options), new THREE.WebGLRenderTarget(1, 1, options)];
  const gain = { value: seen.texture };
  let isFresh = true;
  const look = createPass(
    renderer,
    { picture: { value: null }, before: { value: null }, exposure: { value: 1 }, usual: { value: 1 }, strength: { value: 0 }, least: { value: 1 }, most: { value: 1 }, toDark: { value: 1 }, toLight: { value: 1 } },
    `uniform sampler2D picture, before; uniform float exposure, usual, strength, least, most, toDark, toLight;
    void main() {
      // Lamps count no more than a white wall, or every one of them would dim the picture.
      float sum = 0.0;
      for (int y = 0; y < ${DOWN}; y++) for (int x = 0; x < ${ACROSS}; x++) {
        vec3 light = textureLod(picture, (vec2(x, y) + 0.5) / vec2(${ACROSS}, ${DOWN}), 0.0).rgb * exposure;
        sum += log(clamp(dot(light, vec3(0.2126, 0.7152, 0.0722)), 0.002, 1.0));
      }
      float level = exp(sum / ${(ACROSS * DOWN).toFixed(1)});
      float wanted = clamp(pow(usual / level, strength), least, most);
      float now = texelFetch(before, ivec2(0), 0).r;
      gl_FragColor = vec4(mix(now, wanted, wanted > now ? toDark : toLight), level, 0.0, 1.0);
    }`,
  );
  return {
    gain, // A texture of one pixel. Red is what the light is multiplied with, green how bright the picture is.
    // Another view, such as the next shot of a scene, starts with an eye that knows it.
    restart: () => (isFresh = true),
    draw(source, exposure, dt) {
      const { usual, strength, least, most, darkSeconds, lightSeconds } = data.effects.eye;
      const { uniforms } = look;
      const share = (seconds) => (isFresh ? 1 : 1 - Math.exp(-dt / Math.max(seconds, 0.001)));
      Object.entries({ picture: source.texture, before: seen.texture, exposure, usual, strength, least, most, toDark: share(darkSeconds), toLight: share(lightSeconds) }).forEach(([name, value]) => (uniforms[name].value = value));
      look.draw(next);
      [seen, next] = [next, seen];
      gain.value = seen.texture;
      isFresh = false;
    },
  };
}
