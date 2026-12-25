// The night sky: a glow over the horizon, the moon, stars, clouds on their way and the
// lightning of a storm. All of it is drawn on one ball around the camera.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { mix, radians } from './math.js';

const vertexShader = `varying vec3 vDirection;
  void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const fragmentShader = `
  varying vec3 vDirection;
  uniform vec3 zenith, horizon, toMoon, moonColor, toStrike, strikeColor;
  uniform float hazeFalloff, detail, time, moonSize, moonHalo, starLight, starShare, starSize, twinkle;
  uniform float cover, softness, scale, moonlight, shade, flash, bolt, strikeSeed;
  uniform vec2 drift;
  float hash(vec2 at) { vec3 p = fract(vec3(at.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float noise(vec2 at) {
    vec2 cell = floor(at), f = fract(at);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y);
  }
  float lumps(vec2 at) {
    float sum = 0.0, part = 0.5;
    for (int i = 0; i < 4; i++) { sum += noise(at) * part; at = mat2(1.6, 1.2, -1.2, 1.6) * at + 7.0; part *= 0.5; }
    return sum / 0.9375;
  }
  float cloudAt(vec2 at) { return smoothstep(1.0 - cover, 1.0 - cover + softness, lumps(at) * 0.75 + 0.25 * lumps(at * 0.35 + 3.0)); }
  // A jagged line from the clouds to the horizon, with one branch.
  float boltAt(vec3 way) {
    float along = dot(way.xz, normalize(toStrike.xz));
    if (along < 0.0 || way.y > 0.32) return 0.0;
    float across = dot(way.xz, normalize(vec2(-toStrike.z, toStrike.x))) / along;
    float y = way.y * 34.0 + strikeSeed;
    float bend = (noise(vec2(y, 1.0)) - 0.5) * 0.1 + (noise(vec2(y * 4.0, 5.0)) - 0.5) * 0.025;
    float thin = 0.0016;
    float line = smoothstep(thin * 2.2, thin * 0.5, abs(across - bend));
    float branch = way.y < 0.17 ? smoothstep(thin * 1.6, thin * 0.3, abs(across - bend - (0.17 - way.y) * 0.6 - (noise(vec2(y * 3.0, 9.0)) - 0.5) * 0.03)) * smoothstep(0.05, 0.1, way.y) : 0.0;
    return max(line, branch * 0.6) * smoothstep(0.32, 0.25, way.y);
  }
  void main() {
    vec3 way = normalize(vDirection);
    float height = max(way.y, 0.0);
    vec3 color = mix(horizon, zenith, 1.0 - exp(-height * hazeFalloff));
    if (detail > 0.0 && way.y > 0.0) {
      // Everything fades into the haze over the horizon.
      float above = smoothstep(0.015, 0.22, height);
      vec2 at = way.xz / (height + 0.18) * scale;
      float cloud = cloudAt(at + drift) * above;
      float clear = 1.0 - cloud;
      float toward = dot(way, toMoon);
      float across = acos(clamp(toward, -1.0, 1.0)) / moonSize;

      vec3 cell = floor(way * 85.0);
      vec3 pick = hash3(cell);
      float star = smoothstep(starSize, starSize * 0.3, length(fract(way * 85.0) - 0.25 - pick * 0.5)) * step(hash(cell.xy + cell.z * 31.7), starShare);
      star *= 0.25 + 0.75 * pick.z * pick.z;
      star *= 1.0 - twinkle * (0.5 + 0.5 * sin(time * (1.5 + pick.x * 3.0) + pick.y * 6.28));
      color += mix(vec3(0.75, 0.85, 1.2), vec3(1.2, 1.0, 0.8), pick.x) * star * starLight * above * clear * clear * smoothstep(1.0, 1.4, across);

      if (across < 1.05) {
        // A few dark seas.
        vec3 side = normalize(cross(vec3(0, 1, 0), toMoon));
        vec2 face = vec2(dot(way, side), dot(way, cross(toMoon, side))) / moonSize;
        float seas = smoothstep(0.35, 0.75, lumps(face * 2.2 + 11.0)) * 0.42;
        color = mix(color, moonColor * (1.0 - seas), smoothstep(1.0, 0.95, across) * clear);
      }
      float shine = exp(-max(across - 1.0, 0.0) * 0.55);
      color += moonColor * moonHalo * shine * shine * smoothstep(0.93, 1.0, across) * (1.0 - 0.6 * cloud);

      if (cloud > 0.0) {
        // Brighter where there is less cloud on the way to the moon.
        float thicker = cloudAt(at + drift + normalize(toMoon.xz) * 0.16);
        vec3 lit = mix(horizon, zenith, 0.35) * mix(1.0, shade, cloud);
        lit += moonColor * moonlight * (0.12 + 0.88 * pow(max(toward, 0.0), 5.0)) * (1.0 - 0.75 * thicker);
        color = mix(color, lit, cloud * 0.92);
      }
      if (flash > 0.0) {
        float near = pow(max(dot(way, toStrike), 0.0), 6.0);
        color += strikeColor * flash * (0.08 + near) * (0.35 + 0.65 * cloud);
        color += strikeColor * bolt * flash * boltAt(way) * smoothstep(0.0, 0.03, height);
      }
    }
    gl_FragColor = vec4(color, 1.0);
  }`;

export function createSky() {
  const value = (initial) => ({ value: initial });
  const colors = Object.fromEntries(['zenith', 'horizon', 'moonColor', 'strikeColor'].map((name) => [name, value(new THREE.Color())]));
  const numbers = ['detail', 'time', 'moonSize', 'moonHalo', 'starLight', 'starShare', 'starSize', 'twinkle', 'cover', 'scale', 'moonlight', 'shade', 'flash', 'bolt', 'strikeSeed'];
  const uniforms = {
    ...colors,
    ...Object.fromEntries(numbers.map((name) => [name, value(0)])),
    hazeFalloff: value(1),
    softness: value(1),
    toMoon: value(new THREE.Vector3(0, 0, 1)),
    toStrike: value(new THREE.Vector3(0, 0, 1)),
    drift: value(new THREE.Vector2()),
  };
  const material = new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, vertexShader, fragmentShader });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), material);
  mesh.renderOrder = 1; // After all solid things, so only what is left open gets drawn.
  mesh.frustumCulled = false;
  const ahead = new THREE.Vector3();

  return {
    mesh,
    uniforms,
    // Draws only the colours, for the light the sky gives to things.
    plain(draw) {
      uniforms.detail.value = 0;
      const result = draw();
      uniforms.detail.value = 1;
      return result;
    },
    // `light` is the moonlight of the world. The moon hangs lower than where it shines
    // from, or nobody would see it over the road.
    update(light, storm, dt) {
      const { moon, stars, clouds } = data.sky;
      const height = radians(moon.height);
      const { toMoon, drift } = uniforms;
      toMoon.value.set(light.position.x, 0, light.position.z).normalize().multiplyScalar(Math.cos(height));
      toMoon.value.y = Math.sin(height);
      uniforms.moonSize.value = Math.max(0.001, radians(moon.size));
      uniforms.moonColor.value.set(moon.color).multiplyScalar(moon.brightness);
      uniforms.moonHalo.value = moon.halo * (1 - storm * 0.7);
      uniforms.starLight.value = stars.brightness;
      uniforms.starShare.value = stars.share;
      uniforms.starSize.value = stars.size;
      uniforms.twinkle.value = stars.twinkle;
      uniforms.cover.value = mix(clouds.cover, clouds.stormCover, storm);
      uniforms.softness.value = Math.max(0.01, clouds.softness);
      uniforms.scale.value = clouds.scale;
      uniforms.moonlight.value = clouds.moonlight * (1 - storm * 0.8);
      uniforms.shade.value = clouds.shade;
      uniforms.time.value = (uniforms.time.value + dt) % 3600;
      drift.value.x = (drift.value.x + mix(clouds.wind, clouds.stormWind, storm) * dt) % 1000;
      drift.value.y = drift.value.x * 0.6;
    },
    // Shows a strike of lightning beside the middle of the view.
    strike({ flash, aside, seed }, camera) {
      const { lightning } = data.sky;
      uniforms.flash.value = flash * lightning.sky;
      if (!flash) return;
      uniforms.bolt.value = lightning.bolt;
      uniforms.strikeColor.value.set(lightning.color);
      if (uniforms.strikeSeed.value === seed) return; // It stays where it is while the car turns.
      uniforms.strikeSeed.value = seed;
      camera.getWorldDirection(ahead);
      const angle = Math.atan2(ahead.x, ahead.z) + radians(aside * lightning.aside);
      uniforms.toStrike.value.set(Math.sin(angle), 0.12, Math.cos(angle)).normalize();
    },
  };
}
