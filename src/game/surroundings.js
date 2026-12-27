// What the car reflects. A few times a second the scene around the car is drawn into the
// six sides of a cube, one or two of them in every frame, and paint, glass and metal
// mirror it. Without it they reflect the sky alone.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { settings } from '../settings.js';
import { AROUND_LAYER } from './layers.js';

const SIDES = 6;
export const surroundingsUniforms = { around: { value: null }, aroundShare: { value: 0 }, aroundLevels: { value: 0 } };

// What is seen in the direction `way`, blurred by `roughness` from 0 to 1.
export const surroundingsCode = (way, roughness) => `textureLod(around, ${way}, ${roughness} * aroundLevels).rgb`;

// Lets a standard material mirror the surroundings. Keeps what it changed before.
export function addSurroundings(material) {
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, surroundingsUniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform samplerCube around; uniform float aroundShare, aroundLevels;').replace(
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
      #ifdef RE_IndirectSpecular
      if (aroundShare > 0.0) {
        vec3 mirrored = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
        radiance = mix(radiance, ${surroundingsCode('mirrored', 'material.roughness')}, aroundShare);
      }
      #endif`,
    );
  };
  material.customProgramCacheKey = () => `${key} around`;
  return material;
}

export function createSurroundings(renderer) {
  let target;
  let camera;
  let side = 0;
  let drawn = 0; // Sides since the cube was made. It shows once it is complete.

  function resize(size) {
    target?.dispose();
    target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    camera = new THREE.CubeCamera(0.1, 1000, target);
    camera.layers.enable(AROUND_LAYER); // The six sides share it.
    camera.coordinateSystem = renderer.coordinateSystem;
    camera.updateCoordinateSystem();
    surroundingsUniforms.around.value = target.texture;
    surroundingsUniforms.aroundLevels.value = Math.log2(size);
    side = drawn = 0;
  }

  return {
    // Draws the next sides. `hidden` are the car itself and what flies around it. `all`
    // fills the whole cube at once.
    render(scene, car, hidden, all = false) {
      const { size, strength, height } = data.effects.surroundings;
      const count = all ? SIDES : settings.graphics.surroundings;
      if (!count) return void (surroundingsUniforms.aroundShare.value = drawn = 0);
      if (target?.width !== size) resize(size);
      camera.position.set(car.x, car.y + height, car.z);
      camera.updateMatrixWorld();
      const visible = hidden.map((object) => object.visible);
      hidden.forEach((object) => (object.visible = false));
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      scene.matrixWorldAutoUpdate = all; // Where things were one frame ago is good enough.
      for (let i = 0; i < count; i++) {
        target.texture.mipmapsAutoUpdate = i === count - 1; // Once a frame is enough.
        renderer.setRenderTarget(target, side);
        renderer.render(scene, camera.children[side]);
        side = (side + 1) % SIDES;
      }
      renderer.setRenderTarget(null);
      scene.matrixWorldAutoUpdate = true;
      renderer.shadowMap.autoUpdate = shadows;
      hidden.forEach((object, i) => (object.visible = visible[i]));
      drawn = Math.min(SIDES, drawn + count);
      surroundingsUniforms.aroundShare.value = drawn < SIDES ? 0 : strength;
    },
    // Draws something that stands elsewhere, such as a car in a photo.
    without(draw) {
      const share = surroundingsUniforms.aroundShare.value;
      surroundingsUniforms.aroundShare.value = 0;
      const result = draw();
      surroundingsUniforms.aroundShare.value = share;
      return result;
    },
  };
}
