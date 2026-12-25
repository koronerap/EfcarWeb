// Softer edges for every shadow. three.js takes five samples and turns them from pixel
// to pixel, which leaves a pattern of dots on paint and walls. More samples in the same
// places for every pixel blend into one another instead.
import { ShaderChunk } from 'three';

const SAMPLES = 14;

const { shadowmap_pars_fragment: before } = ShaderChunk;
const noisy = /shadow = \(\s*(?:texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\+?\s*){5}\) \* 0\.2;/;
if (noisy.test(before)) {
  ShaderChunk.shadowmap_pars_fragment = before.replace(
    noisy,
    `shadow = 0.0;
    for (int i = 0; i < ${SAMPLES}; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, ${SAMPLES}, 0.0) * radius, shadowCoord.z));
    shadow /= ${SAMPLES.toFixed(1)};`,
  );
} else console.error('This version of three.js draws its shadows in another way, so they stay as they are.');
