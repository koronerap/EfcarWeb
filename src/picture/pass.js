// One step of the picture: a shader that fills a whole target.
import * as THREE from 'three';

const camera = new THREE.Camera();
const triangle = new THREE.BufferGeometry();
triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

// What the steps share: noise that changes from pixel to pixel but blurs away well,
// and the way from the depth of a pixel back to its place in front of the camera.
export const common = `
float steadyNoise(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))); }`;
export const depthTools = `
uniform sampler2D depth;
uniform vec4 lens; // Two numbers that turn depth into metres, then the width and height of the view at one metre.
// The middle of a pixel at half size is a corner of four depths, and rounding would take
// another one of them every few columns. The quarter always takes the same one.
float metresAt(vec2 uv) {
  ivec2 size = textureSize(depth, 0);
  return lens.x / (lens.y - texelFetch(depth, clamp(ivec2(floor(uv * vec2(size) + 0.25)), ivec2(0), size - 1), 0).r);
}
vec3 placeAt(vec2 uv, float metres) { return vec3((uv * 2.0 - 1.0) * lens.zw, -1.0) * metres; }`;

export function setLens(lens, camera) {
  const { near, far, aspect, fov } = camera;
  const tall = Math.tan((fov * Math.PI) / 360);
  return lens.set((near * far) / (far - near), far / (far - near), tall * aspect, tall);
}

export function createPass(renderer, uniforms, fragmentShader, options = {}) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
    ...options,
  });
  const mesh = new THREE.Mesh(triangle, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene().add(mesh);
  return {
    material,
    uniforms,
    draw(target) {
      const { autoClear } = renderer;
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
    },
  };
}
