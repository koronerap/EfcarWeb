// Ambient occlusion: corners and the ground under things get less light from the sky.
// It only needs the depth of the picture and works at half its size.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { settings } from '../settings.js';
import { createPass, depthTools } from './pass.js';

const MOST_SAMPLES = 16;

export function createOcclusion(renderer, shared) {
  const options = { format: THREE.RedFormat, depthBuffer: false };
  const [raw, smooth] = [new THREE.WebGLRenderTarget(1, 1, options), new THREE.WebGLRenderTarget(1, 1, options)];
  const texel = { value: new THREE.Vector2() };
  const measure = createPass(
    renderer,
    { ...shared, texel, samples: { value: 0 }, radius: { value: 1 }, bias: { value: 0 }, power: { value: 1 } },
    `${depthTools}
    uniform vec2 texel; uniform int samples; uniform float radius, bias, power;
    // Sixteen numbers in a square of four by four pixels, neighbours far apart.
    float turnAt(ivec2 pixel) {
      ivec2 low = pixel & 1, high = (pixel >> 1) & 1;
      return float(((low.x ^ low.y) * 8 + low.y * 4) + (high.x ^ high.y) * 2 + high.y) / 16.0;
    }
    void main() {
      float metres = metresAt(vUv);
      if (metres > 180.0) { gl_FragColor = vec4(1.0); return; }
      vec3 place = placeAt(vUv, metres);
      // The surface from its neighbours, taking the closer one on each side of an edge.
      vec3 right = placeAt(vUv + vec2(texel.x, 0.0), metresAt(vUv + vec2(texel.x, 0.0))) - place;
      vec3 left = place - placeAt(vUv - vec2(texel.x, 0.0), metresAt(vUv - vec2(texel.x, 0.0)));
      vec3 up = placeAt(vUv + vec2(0.0, texel.y), metresAt(vUv + vec2(0.0, texel.y))) - place;
      vec3 down = place - placeAt(vUv - vec2(0.0, texel.y), metresAt(vUv - vec2(0.0, texel.y)));
      vec3 normal = normalize(cross(abs(right.z) < abs(left.z) ? right : left, abs(up.z) < abs(down.z) ? up : down));
      vec2 reach = radius / (metres * 2.0 * lens.zw);
      reach *= min(1.0, 0.22 / reach.y);
      ivec2 pixel = ivec2(gl_FragCoord.xy);
      float turn = turnAt(pixel) * 6.2831853;
      float apart = turnAt(pixel.yx + ivec2(1, 2));
      float hidden = 0.0;
      for (int i = 0; i < ${MOST_SAMPLES}; i++) {
        if (i >= samples) break;
        float share = (float(i) + apart) / float(samples);
        float angle = turn + float(i) * 2.3999632;
        vec2 uv = vUv + vec2(cos(angle), sin(angle)) * reach * share;
        vec3 away = placeAt(uv, metresAt(uv)) - place;
        float square = dot(away, away);
        float fade = max(0.0, 1.0 - square / (radius * radius));
        hidden += fade * max(0.0, dot(away, normal) / sqrt(square + 0.0001) - bias - metres * 0.0006);
      }
      gl_FragColor = vec4(pow(clamp(1.0 - 2.0 * hidden / float(samples), 0.0, 1.0), power));
    }`,
  );
  // The turns repeat every four pixels, so the mean of four by four is smooth.
  const soften = createPass(
    renderer,
    { ...shared, texel, picture: { value: raw.texture } },
    `${depthTools}
    uniform vec2 texel; uniform sampler2D picture;
    void main() {
      float metres = metresAt(vUv);
      vec2 sum = vec2(0.0001, 0.0001);
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
        vec2 uv = vUv + (vec2(x, y) + 0.5) * texel;
        float weight = max(0.0, 1.0 - abs(metresAt(uv) - metres) / (0.05 * metres + 0.05));
        sum += vec2(textureLod(picture, uv, 0.0).r, 1.0) * weight;
      }
      gl_FragColor = vec4(sum.x / sum.y);
    }`,
  );

  return {
    texture: smooth.texture,
    get on() {
      return settings.graphics.occlusion > 0 && data.effects.occlusion.strength > 0;
    },
    draw(width, height) {
      const { radius, bias, power } = data.effects.occlusion;
      const { uniforms } = measure;
      raw.setSize(width, height);
      smooth.setSize(width, height);
      texel.value.set(1 / width, 1 / height);
      uniforms.samples.value = Math.min(MOST_SAMPLES, Math.round(settings.graphics.occlusion));
      uniforms.radius.value = radius;
      uniforms.bias.value = bias;
      uniforms.power.value = power;
      measure.draw(raw);
      soften.draw(smooth);
    },
  };
}
