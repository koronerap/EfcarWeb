// The lens is focused on somebody or something. What lies far behind gets soft, and the lamps
// there grow into discs. Nothing in front of it is blurred.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { createPass, depthTools } from './pass.js';

const TAPS = 22;

export function createFocus(renderer, shared) {
  const half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const uniforms = { ...shared, picture: { value: null }, range: { value: new THREE.Vector2(1, 2) }, radius: { value: 0 }, aspect: { value: 1 } };
  const softness = `${depthTools}
    uniform sampler2D picture; uniform vec2 range; uniform float radius, aspect;
    // From 0 where the picture is sharp to 1.
    float softAt(vec2 uv) { float share = clamp((metresAt(uv) - range.x) / (range.y - range.x), 0.0, 1.0); return share * (2.0 - share); }`;
  const gather = createPass(
    renderer,
    uniforms,
    `${softness}
    void main() {
      float here = softAt(vUv);
      vec3 color = min(textureLod(picture, vUv, 0.0).rgb, 24.0);
      if (here <= 0.0) { gl_FragColor = vec4(color, 0.0); return; }
      float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 sum = color;
      float total = 1.0;
      for (int i = 0; i < ${TAPS}; i++) {
        float away = sqrt((float(i) + 0.5) / ${TAPS.toFixed(1)});
        float angle = turn + float(i) * 2.3999632;
        vec2 uv = vUv + vec2(cos(angle) / aspect, sin(angle)) * away * radius * here;
        // Sharp things in front do not bleed into what is behind them.
        float weight = smoothstep(0.0, 0.25, softAt(uv));
        sum += min(textureLod(picture, uv, 0.0).rgb, 24.0) * weight;
        total += weight;
      }
      gl_FragColor = vec4(sum / total, here);
    }`,
  );
  const lay = createPass(
    renderer,
    { ...uniforms, soft: { value: half.texture } },
    `${softness}
    uniform sampler2D soft;
    void main() {
      vec3 color = textureLod(picture, vUv, 0.0).rgb;
      float share = softAt(vUv);
      // A smooth picture of half the size hides its grain between two pixels.
      vec2 texel = 0.5 / vec2(textureSize(soft, 0));
      vec3 blurred = vec3(0.0);
      if (share > 0.0) for (int i = 0; i < 4; i++) blurred += textureLod(soft, vUv + texel * vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0), 0.0).rgb * 0.25;
      gl_FragColor = vec4(mix(color, blurred, smoothstep(0.0, 0.2, share)), 1.0);
    }`,
  );
  return {
    // `metres` is how far the thing in focus is away, and `lens` one of those in effects.json.
    draw(source, target, { metres, lens, more = 1 }) {
      const { from, to, blur } = data.effects.focus[lens];
      uniforms.range.value.set(from[0] + metres * from[1], to[0] + metres * to[1]);
      uniforms.radius.value = blur * more;
      uniforms.aspect.value = source.width / source.height;
      uniforms.picture.value = source.texture;
      half.setSize(Math.ceil(source.width / 2), Math.ceil(source.height / 2));
      gather.draw(half);
      lay.draw(target);
    },
  };
}
