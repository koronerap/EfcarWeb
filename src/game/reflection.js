// Renders the scene mirrored at the road under the car for the wet asphalt to sample.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { settings } from '../settings.js';
import { ground } from './footing.js';

const SLOPE_REACH = 8; // Metres around the car that give the slope.
const BELOW = 0.4; // Metres below the road that still count, since it bends.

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
  const normal = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();

  const coarser = { value: 0 };

  return {
    texture: target.texture,
    matrix,
    coarser, // How many times the size of the image was halved.
    // `hidden` lists objects that must not show up in their own reflection. The road
    // counts as flat, with the slope it has around the car. A damp road blurs so much that
    // a smaller image, a `share` of the size, will do.
    render(scene, camera, hidden, car, share = 1) {
      coarser.value = -Math.log2(share);
      renderer.getDrawingBufferSize(size).multiplyScalar(data.atmosphere.reflectionScale * settings.graphics.reflections * settings.resolution * share).floor();
      target.setSize(Math.max(1, size.x), Math.max(1, size.y));

      camera.updateMatrixWorld();
      camera.getWorldDirection(forward);
      normal.fromArray(ground.normal(car.x, car.z, SLOPE_REACH));
      plane.setFromNormalAndCoplanarPoint(normal, mirror.position.set(car.x, car.y, car.z));
      mirror.position.copy(camera.position).addScaledVector(normal, -2 * plane.distanceToPoint(camera.position));
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal);
      mirror.lookAt(forward.reflect(normal).add(mirror.position));
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      // Nothing from below the road, such as the houses further down the hill.
      plane.constant += BELOW;
      plane.applyMatrix4(mirror.matrixWorldInverse);
      const { elements } = mirror.projectionMatrix;
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      corner.set((Math.sign(clip.x) + elements[8]) / elements[0], (Math.sign(clip.y) + elements[9]) / elements[5], -1, (1 + elements[10]) / elements[14]);
      clip.multiplyScalar(2 / clip.dot(corner));
      [elements[2], elements[6], elements[10], elements[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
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
