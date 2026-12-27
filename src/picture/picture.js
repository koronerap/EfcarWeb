// From the scene to the screen. The scene is drawn with its true brightness, then come
// ambient occlusion, mist, speed blur, the cockpit, the glow of bright things and at
// last the film: the ACES curve, black and white with the sorrow of a drift, and grain.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { clamp } from '../game/math.js';
import { settings } from '../settings.js';
import { createBloom } from './bloom.js';
import { createEye } from './eye.js';
import { createMist } from './mist.js';
import { createOcclusion } from './occlusion.js';
import { createPass, depthTools, setLens } from './pass.js';
import './soft-shadow.js';

const SAMPLES = 4; // Smooth edges.
const CUT = 5; // Metres. A camera that moves further in one frame shows another view.
const PLAIN = { shadows: [1, 1, 1], lights: [1, 1, 1], saturation: 1 };

export function createPicture(renderer) {
  const open = { type: THREE.HalfFloatType };
  const world = new THREE.WebGLRenderTarget(1, 1, { ...open, samples: SAMPLES, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const mixed = new THREE.WebGLRenderTarget(1, 1, { ...open, depthBuffer: false });
  const blurred = new THREE.WebGLRenderTarget(1, 1, { ...open, depthBuffer: false });
  const small = new THREE.WebGLRenderTarget(1, 1, { ...open, samples: SAMPLES });
  const size = new THREE.Vector2();
  const exposure = { value: 1 };
  const shared = { depth: { value: world.depthTexture }, lens: { value: new THREE.Vector4() } };
  const occlusion = createOcclusion(renderer, shared);
  const mist = createMist(renderer, shared);
  const bloom = createBloom(renderer, exposure);
  const eye = createEye(renderer);
  const before = new THREE.Vector3(Infinity, 0, 0);

  // Lays the half-size pictures over the scene without crossing its edges.
  const combine = createPass(
    renderer,
    { ...shared, scene: { value: world.texture }, hidden: { value: occlusion.texture }, air: { value: mist.texture }, halfSize: { value: new THREE.Vector2(1, 1) }, shade: { value: 0 }, misty: { value: 0 }, fog: { value: 0 }, exposure },
    `${depthTools}
    uniform sampler2D scene, hidden, air; uniform vec2 halfSize; uniform float shade, misty, fog, exposure;
    void main() {
      vec3 color = textureLod(scene, vUv, 0.0).rgb;
      float metres = metresAt(vUv);
      vec2 at = vUv * halfSize - 0.5;
      vec2 corner = floor(at), share = at - corner;
      vec4 both = vec4(0.0);
      float open = 0.0, total = 0.0;
      for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
        vec2 uv = (corner + vec2(x, y) + 0.5) / halfSize;
        float weight = (x == 0 ? 1.0 - share.x : share.x) * (y == 0 ? 1.0 - share.y : share.y) + 0.001;
        weight *= 1.0 / (0.02 + abs(metresAt(uv) - metres) / metres);
        both += textureLod(air, uv, 0.0) * weight;
        open += textureLod(hidden, uv, 0.0).r * weight;
        total += weight;
      }
      // Lamps stay bright and fog has no corners.
      float seen = exp(-fog * fog * metres * metres);
      float glow = smoothstep(0.7, 2.0, max(color.r, max(color.g, color.b)) * exposure);
      color *= mix(1.0, open / total, shade * seen * (1.0 - glow));
      both /= total;
      gl_FragColor = vec4(misty > 0.0 ? color * both.a + both.rgb : color, 1.0);
    }`,
  );

  // Streaks the edges outward at high speed.
  const streak = createPass(
    renderer,
    { picture: { value: null }, amount: { value: 0 }, center: { value: new THREE.Vector2() }, clearRadius: { value: 0 }, aspect: { value: 1 } },
    `uniform sampler2D picture; uniform float amount, clearRadius, aspect; uniform vec2 center;
    void main() {
      vec2 outward = vUv - center;
      float away = length(outward * vec2(aspect, 1.0));
      float reach = amount * smoothstep(clearRadius, clearRadius + 0.55, away);
      float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 12; i++) sum += min(textureLod(picture, vUv - outward * reach * (float(i) + jitter) / 12.0, 0.0).rgb, 16.0);
      gl_FragColor = vec4(sum / 12.0, 1.0);
    }`,
  );

  const film = createPass(
    renderer,
    { picture: { value: null }, glow: { value: bloom.texture }, glowing: { value: 0 }, sorrow: { value: 0 }, contrast: { value: 0 }, grain: { value: 0 }, grainSize: { value: 1 }, frame: { value: 0 }, sharpness: { value: 0 }, eye: eye.gain, used: { value: 0 }, shadows: { value: new THREE.Vector3(1, 1, 1) }, lights: { value: new THREE.Vector3(1, 1, 1) }, saturation: { value: 1 }, exposure },
    `uniform sampler2D picture, glow, eye; uniform float used, saturation; uniform vec3 shadows, lights; uniform float exposure, sharpness, glowing, sorrow, contrast, grain, grainSize, frame;
    float speck(vec2 at) {
      vec3 p = fract(vec3(at.xyx + frame * 17.13) * vec3(0.1031, 0.1030, 0.0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float grains(vec2 at) {
      vec2 cell = floor(at), f = fract(at);
      return mix(mix(speck(cell), speck(cell + vec2(1, 0)), f.x), mix(speck(cell + vec2(0, 1)), speck(cell + 1.0), f.x), f.y) - 0.5;
    }
    // Brightness squeezed below 1, so that a lamp does not outshine its neighbours.
    vec3 squeezed(vec2 uv) {
      vec3 light = textureLod(picture, uv, 0.0).rgb * exposure;
      return light / (1.0 + max(light.r, max(light.g, light.b)));
    }
    // A picture with fewer pixels than the screen gets its edges back.
    vec3 sharpened() {
      vec2 texel = 1.0 / vec2(textureSize(picture, 0));
      vec3 here = squeezed(vUv);
      vec3 a = squeezed(vUv + vec2(texel.x, 0.0)), b = squeezed(vUv - vec2(texel.x, 0.0));
      vec3 c = squeezed(vUv + vec2(0.0, texel.y)), d = squeezed(vUv - vec2(0.0, texel.y));
      vec3 lowest = min(here, min(min(a, b), min(c, d))), highest = max(here, max(max(a, b), max(c, d)));
      vec3 result = clamp(here + (here - (a + b + c + d) * 0.25) * sharpness, lowest, highest);
      return result / (1.0 - max(result.r, max(result.g, result.b))) / exposure;
    }
    void main() {
      vec3 light = sharpness > 0.0 ? sharpened() : textureLod(picture, vUv, 0.0).rgb;
      if (glowing > 0.0) light += textureLod(glow, vUv, 0.0).rgb * glowing;
      light *= mix(1.0, texelFetch(eye, ivec2(0), 0).r, used);
      gl_FragColor = vec4(light, 1.0);
      #include <tonemapping_fragment>
      // The colours of the region, one for the dark parts and one for the bright ones.
      float level = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      gl_FragColor.rgb = max(mix(vec3(level), gl_FragColor.rgb, saturation), 0.0) * mix(shadows, lights, smoothstep(0.05, 0.6, sqrt(level)));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), sorrow);
      #include <colorspace_fragment>
      vec3 shown = gl_FragColor.rgb;
      shown = mix(shown, shown * shown * (3.0 - 2.0 * shown), contrast);
      // Grain shows most between black and white. A last bit of noise hides colour steps.
      float grey = dot(shown, vec3(0.333));
      shown += grains(gl_FragCoord.xy / grainSize) * grain * (0.35 + 2.6 * grey * (1.0 - grey));
      gl_FragColor.rgb = shown + (speck(gl_FragCoord.xy) - 0.5) / 255.0;
    }`,
    { toneMapped: true },
  );
  // Behind the cockpit, in the same drawing, since a smooth target forgets the one before.
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { picture: { value: null } },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform sampler2D picture; void main() { gl_FragColor = vec4(textureLod(picture, vUv, 0.0).rgb, 1.0); }',
    }),
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1000;
  let time = 0;
  renderer.info.autoReset = false; // One frame is several drawings.

  function develop(source, width, sorrow, dt, look, target = null) {
    const { bloom: tuning, sorrow: mood, sharpness } = data.effects;
    const { uniforms } = film;
    exposure.value = renderer.toneMappingExposure;
    const glowing = bloom.on && target === null;
    if (glowing) bloom.draw(source);
    time = (time + dt) % 1000;
    uniforms.picture.value = source.texture;
    uniforms.used.value = look ? 1 : 0;
    if (look) eye.draw(source, exposure.value, dt);
    setLook(look);
    uniforms.sharpness.value = source.width < width ? sharpness : 0;
    uniforms.glowing.value = glowing ? tuning.strength : 0;
    const share = clamp((sorrow - mood.startsAt) / (mood.fullAt - mood.startsAt), 0, 1);
    const sad = share * share * (3 - 2 * share);
    uniforms.sorrow.value = sad * mood.blackWhite;
    uniforms.contrast.value = sad * mood.contrast;
    uniforms.grain.value = sad * mood.grain;
    uniforms.grainSize.value = Math.max(1, (mood.grainSize * width) / 1920);
    uniforms.frame.value = Math.floor(time * mood.framesPerSecond) % 97;
    film.draw(target);
  }

  function setLook({ shadows, lights, saturation } = PLAIN) {
    const { uniforms } = film;
    uniforms.shadows.value.fromArray(shadows);
    uniforms.lights.value.fromArray(lights);
    uniforms.saturation.value = saturation;
  }

  return {
    // The same shaders that `draw` will use, prepared ahead of time.
    compile(scene, camera) {
      renderer.setRenderTarget(world);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return ready;
    },
    // `scenery` is what the mist needs, and without it there is none. `blur` streaks the
    // edges: { amount, center, clearRadius }. `inside` draws the cockpit over the road.
    // `sorrow` from 0 to 1 takes the colours away.
    draw(scene, camera, { scenery, blur, inside, sorrow = 0, dt = 0 } = {}) {
      renderer.info.reset();
      renderer.getDrawingBufferSize(size);
      const { x: across, y: down } = size;
      const [width, height] = [across, down].map((length) => Math.max(1, Math.round(length * settings.resolution)));
      world.setSize(width, height);
      renderer.setRenderTarget(world);
      renderer.render(scene, camera);

      let source = world;
      const [shaded, misty] = [occlusion.on, mist.on && Boolean(scenery)];
      if (shaded || misty) {
        const half = [Math.ceil(width / 2), Math.ceil(height / 2)];
        setLens(shared.lens.value, camera);
        exposure.value = renderer.toneMappingExposure;
        if (shaded) occlusion.draw(...half);
        if (misty) mist.draw(...half, camera, scenery, dt);
        const { uniforms } = combine;
        uniforms.halfSize.value.set(...half);
        uniforms.shade.value = shaded ? data.effects.occlusion.strength : 0;
        uniforms.misty.value = misty ? 1 : 0;
        uniforms.fog.value = scene.fog?.density ?? 0;
        mixed.setSize(width, height);
        combine.draw(mixed);
        source = mixed;
      }
      if (blur?.amount > 0.002) {
        const { uniforms } = streak;
        uniforms.picture.value = source.texture;
        uniforms.amount.value = blur.amount;
        uniforms.center.value.copy(blur.center);
        uniforms.clearRadius.value = blur.clearRadius;
        uniforms.aspect.value = width / height;
        blurred.setSize(width, height);
        streak.draw(blurred);
        source = blurred;
      }
      if (inside) {
        // The target of the scene is used again, so its picture has to be somewhere else.
        if (source === world) {
          combine.uniforms.shade.value = combine.uniforms.misty.value = 0;
          mixed.setSize(width, height);
          combine.draw(mixed);
          source = mixed;
        }
        backdrop.material.uniforms.picture.value = source.texture;
        renderer.setRenderTarget(world);
        inside(backdrop);
        source = world;
      }
      if (before.distanceTo(camera.position) > CUT) eye.restart();
      before.copy(camera.position);
      develop(source, across, sorrow, dt, scenery?.look);
    },
    // A small picture in the lower left corner of the canvas, without effects.
    snapshot(scene, camera, width, height) {
      small.setSize(width, height);
      renderer.setRenderTarget(small);
      renderer.render(scene, camera);
      const ratio = renderer.getPixelRatio();
      renderer.getSize(size);
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, width / ratio, height / ratio);
      setLook();
      film.uniforms.used.value = 0;
      film.uniforms.glowing.value = film.uniforms.sorrow.value = film.uniforms.contrast.value = film.uniforms.sharpness.value = film.uniforms.grain.value = 0;
      film.uniforms.picture.value = small.texture;
      film.draw(null);
      renderer.setViewport(0, 0, size.x, size.y);
    },
  };
}
