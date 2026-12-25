// Renders the scene mirrored at ground level for the wet asphalt to sample.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { settings } from '../settings.js';

export function createReflection(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const mirror = new THREE.PerspectiveCamera();
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector2();
  const forward = new THREE.Vector3();

  return {
    texture: target.texture,
    matrix,
    // `hidden` lists objects that must not show up in their own reflection.
    render(scene, camera, hidden) {
      renderer.getDrawingBufferSize(size).multiplyScalar(data.atmosphere.reflectionScale * settings.graphics.reflections).floor();
      target.setSize(Math.max(1, size.x), Math.max(1, size.y));

      camera.updateMatrixWorld();
      camera.getWorldDirection(forward);
      mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y *= -1;
      mirror.lookAt(mirror.position.x + forward.x, mirror.position.y - forward.y, mirror.position.z + forward.z);
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      matrix.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

      const visible = hidden.map((object) => object.visible);
      hidden.forEach((object) => (object.visible = false));
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
      hidden.forEach((object, i) => (object.visible = visible[i]));
    },
  };
}
