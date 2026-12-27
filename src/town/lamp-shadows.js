// The shadows that houses and trees throw in the light of the lamps. Nothing of it moves,
// so it is worked out once, while the town is built: the town is drawn from above and from
// below as two pictures of heights, and from every spot of the ground a ray looks for the
// lamps between them.
import * as THREE from 'three';
import { createPass } from '../picture/pass.js';
import { createHeightMap } from './height-map.js';

const NOTHING = -100; // Metres. Lower than any ground.
const STEPS = 28;
const RAYS = 4; // Towards a lamp of some width, for soft edges.
const NEAR = 0.8; // Metres at both ends of a ray that count as free.

const flat = { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

// `area` is x, z, width and depth in metres. `drawTown(materialFor)` draws everything that
// stands in the town with the material that the function gives for a house or another thing.
// Lights are { x, y, z, radius, brightness }. Returns a target with 1 where nothing is in the
// way. `also` gets the pictures of heights and that target before they are thrown away.
export function drawLampShadows(renderer, { area, cell, lampSize, terrain, lights, falloff }, drawTown, also) {
  const [width, height] = [Math.round(area.z / cell), Math.round(area.w / cell)];
  const target = renderer.getRenderTarget();
  const { autoClear } = renderer;
  const clearColor = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  const top = new THREE.WebGLRenderTarget(width, height, flat);
  const bottom = new THREE.WebGLRenderTarget(width, height, flat);
  const ground = createHeightMap(terrain);

  // Straight down on the map, and the other way round. A house is solid down to the ground.
  const heightMaterial = (down, isSolid) =>
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { area: { value: area } },
      vertexShader: `uniform vec4 area; varying float vHeight;
        void main() {
          vec4 place = vec4(position, 1.0);
          #ifdef USE_INSTANCING
          place = instanceMatrix * place;
          #endif
          place = modelMatrix * place;
          vHeight = place.y;
          gl_Position = vec4((place.xz - area.xy) / area.zw * 2.0 - 1.0, ${down ? '-' : ''}place.y / 200.0, 1.0);
        }`,
      fragmentShader: `varying float vHeight; void main() { gl_FragColor = vec4(${isSolid ? NOTHING.toFixed(1) : 'vHeight'}, 0.0, 0.0, 1.0); }`,
    });
  renderer.autoClear = true;
  for (const [picture, down] of [[top, true], [bottom, false]]) {
    const [house, other] = [heightMaterial(down, !down), heightMaterial(down, false)];
    renderer.setRenderTarget(picture);
    renderer.setClearColor(new THREE.Color(down ? NOTHING : -NOTHING, 0, 0), 1);
    renderer.clear();
    renderer.autoClear = false;
    drawTown((isHouse) => (isHouse ? house : other));
    house.dispose();
    other.dispose();
  }

  // Every lamp adds its light to the spots around it: what arrives, and what would without shadows.
  const sums = new THREE.WebGLRenderTarget(width, height, { ...flat, format: THREE.RGFormat, depthBuffer: false });
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  quad.setAttribute('lamp', new THREE.InstancedBufferAttribute(Float32Array.from(lights.flatMap(({ x, y, z, radius }) => [x, y, z, radius])), 4));
  quad.setAttribute('brightness', new THREE.InstancedBufferAttribute(Float32Array.from(lights.flatMap(({ brightness, reach }) => [brightness, reach])), 2));
  quad.instanceCount = lights.length;
  const adding = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    side: THREE.DoubleSide,
    uniforms: { area: { value: area }, top: { value: top.texture }, bottom: { value: bottom.texture }, ground: { value: ground.texture }, groundArea: { value: ground.area } },
    vertexShader: `uniform vec4 area; attribute vec4 lamp; attribute vec2 brightness; varying vec2 vPlace; flat varying vec4 vLamp; flat varying vec2 vBrightness;
      void main() {
        vLamp = lamp;
        vBrightness = brightness;
        vPlace = lamp.xz + position.xy * lamp.w;
        gl_Position = vec4((vPlace - area.xy) / area.zw * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: `uniform vec4 area, groundArea; uniform sampler2D top, bottom, ground;
      varying vec2 vPlace; flat varying vec4 vLamp; flat varying vec2 vBrightness;
      ${falloff}
      // Lamps under a roof of their own shine out from below it.
      float isFree(vec3 from, vec3 to) {
        float metres = length(to - from);
        bool outside = false;
        for (int i = 0; i < ${STEPS}; i++) {
          float along = metres * (float(i) + 0.5) / float(${STEPS});
          if (along < ${NEAR.toFixed(1)} || metres - along < ${NEAR.toFixed(1)}) continue;
          vec3 place = mix(from, to, along / metres);
          vec2 at = (place.xz - area.xy) / area.zw;
          bool hits = place.y < texture2D(top, at).r && place.y > texture2D(bottom, at).r;
          if (!hits) outside = true;
          else if (outside) return 0.0;
        }
        return 1.0;
      }
      void main() {
        float light = lampFalloff(length(vPlace - vLamp.xz), vLamp.w, vBrightness.y) * vBrightness.x;
        if (light <= 0.0) discard;
        vec3 to = vec3(vPlace.x, texture2D(ground, (vPlace - groundArea.xy) / groundArea.zw).r + 0.1, vPlace.y);
        float open = 0.0;
        for (int i = 0; i < ${RAYS}; i++) {
          float turn = (float(i) + 0.5) * ${((Math.PI * 2) / RAYS).toFixed(4)};
          open += isFree(vLamp.xyz + vec3(cos(turn), 0.0, sin(turn)) * ${lampSize.toFixed(2)}, to);
        }
        gl_FragColor = vec4(light * open / float(${RAYS}), light, 0.0, 1.0);
      }`,
  });
  const lamps = new THREE.Mesh(quad, adding);
  lamps.frustumCulled = false;
  renderer.setRenderTarget(sums);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.autoClear = false;
  renderer.render(new THREE.Scene().add(lamps), new THREE.Camera());

  // The share that arrives, with the steps between the spots smoothed.
  const result = new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const share = createPass(
    renderer,
    { sums: { value: sums.texture } },
    `uniform sampler2D sums;
    void main() {
      ivec2 last = textureSize(sums, 0) - 1, here = ivec2(gl_FragCoord.xy);
      vec2 sum = vec2(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sum += texelFetch(sums, clamp(here + ivec2(x, y), ivec2(0), last), 0).rg * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
      gl_FragColor = vec4(sum.g > 0.0001 ? sum.r / sum.g : 1.0, 0.0, 0.0, 1.0);
    }`,
  );
  share.draw(result);
  const soft = also({ top: top.texture, bottom: bottom.texture, ground: ground.texture, groundArea: ground.area, shadows: result.texture });

  renderer.setRenderTarget(target);
  renderer.setClearColor(clearColor, clearAlpha);
  renderer.autoClear = autoClear;
  for (const thing of [top, bottom, sums, ground.texture, quad, adding, share.material]) thing.dispose();
  return { shadows: result, soft };
}
