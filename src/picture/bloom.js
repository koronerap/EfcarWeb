// The glow around lamps, windows and tail lights. The bright parts of the picture are
// halved again and again, then added up from the smallest to the largest.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { settings } from '../settings.js';
import { createPass } from './pass.js';

const LEVELS = 6;

export function createBloom(renderer, exposure) {
  const targets = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  const uniforms = { picture: { value: null }, texel: { value: new THREE.Vector2() } };
  // Four soft samples around the middle and four further out never miss a small lamp.
  const halve = `uniform sampler2D picture; uniform vec2 texel;
    vec3 halved(vec2 uv) {
      vec3 sum = textureLod(picture, uv, 0.0).rgb * 0.125;
      for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) {
        sum += min(textureLod(picture, uv + vec2(x, y) * texel, 0.0).rgb, 60.0) * 0.125;
        sum += min(textureLod(picture, uv + vec2(x, y) * texel * 2.0, 0.0).rgb, 60.0) * 0.03125;
      }
      sum += (textureLod(picture, uv + vec2(texel.x * 2.0, 0.0), 0.0).rgb + textureLod(picture, uv - vec2(texel.x * 2.0, 0.0), 0.0).rgb) * 0.0625;
      sum += (textureLod(picture, uv + vec2(0.0, texel.y * 2.0), 0.0).rgb + textureLod(picture, uv - vec2(0.0, texel.y * 2.0), 0.0).rgb) * 0.0625;
      return sum;
    }`;
  const bright = createPass(
    renderer,
    { ...uniforms, exposure, threshold: { value: 1 }, softness: { value: 0.5 } },
    `${halve}
    uniform float exposure, threshold, softness;
    void main() {
      vec3 light = halved(vUv);
      float level = max(light.r, max(light.g, light.b)) * exposure;
      float knee = threshold * softness + 0.0001;
      float soft = clamp(level - threshold + knee, 0.0, 2.0 * knee);
      float over = max(soft * soft / (4.0 * knee), level - threshold);
      gl_FragColor = vec4(light * over / max(level, 0.0001), 1.0);
    }`,
  );
  const down = createPass(renderer, uniforms, `${halve}\nvoid main() { gl_FragColor = vec4(halved(vUv), 1.0); }`);
  const up = createPass(
    renderer,
    { ...uniforms, spread: { value: 1 } },
    `uniform sampler2D picture; uniform vec2 texel; uniform float spread;
    void main() {
      vec3 sum = textureLod(picture, vUv, 0.0).rgb * 4.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) continue;
        sum += textureLod(picture, vUv + vec2(x, y) * texel, 0.0).rgb * (x == 0 || y == 0 ? 2.0 : 1.0);
      }
      gl_FragColor = vec4(sum / 16.0 * spread, 1.0);
    }`,
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true },
  );

  const read = (target) => {
    uniforms.picture.value = target.texture;
    uniforms.texel.value.set(1 / target.width, 1 / target.height);
  };
  return {
    texture: targets[0].texture,
    get on() {
      return settings.graphics.bloom && data.effects.bloom.strength > 0;
    },
    draw(source) {
      const { threshold, softness, spread } = data.effects.bloom;
      targets.forEach((target, i) => target.setSize(Math.max(1, source.width >> (i + 1)), Math.max(1, source.height >> (i + 1))));
      bright.uniforms.threshold.value = threshold;
      bright.uniforms.softness.value = softness;
      up.uniforms.spread.value = spread;
      read(source);
      bright.draw(targets[0]);
      for (let i = 1; i < LEVELS; i++) {
        read(targets[i - 1]);
        down.draw(targets[i]);
      }
      for (let i = LEVELS - 1; i > 0; i--) {
        read(targets[i]);
        up.draw(targets[i - 1]);
      }
    },
  };
}
