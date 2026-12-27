// Which places of the town a camera can see, told from above: a wedge that opens in front
// of it. Up and down do not count, so the mirror image in a wet road finds everything too.
import * as THREE from 'three';

const TURN = 0.14; // Radians the camera may turn before the wedge is made again.
const MOVE = 4; // Metres it may move.

const eye = new THREE.Vector3();
const ahead = new THREE.Vector3();
const corner = new THREE.Vector3();
const turned = new THREE.Quaternion();

// Half the angle from above between the outermost corners of the picture.
function halfAngle(camera, forward) {
  const { elements } = camera.projectionMatrix;
  let widest = 0;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      corner.set(x / elements[0], y / elements[5], -1).applyQuaternion(turned);
      const [across, along] = [corner.x * forward.z - corner.z * forward.x, corner.x * forward.x + corner.z * forward.z];
      widest = Math.max(widest, Math.abs(Math.atan2(across, along)));
    }
  }
  return widest;
}

export function createWedge() {
  let half = -1;
  let [x, z, sin, cos] = [0, 0, 0, 1];
  let all = true;
  return {
    // Follows a camera. Returns whether what it sees has to be looked up again.
    follow(camera) {
      camera.updateWorldMatrix(true, false);
      eye.setFromMatrixPosition(camera.matrixWorld);
      turned.setFromRotationMatrix(camera.matrixWorld);
      ahead.set(0, 0, -1).applyQuaternion(turned).setY(0).normalize();
      const next = halfAngle(camera, ahead);
      const turnedBy = Math.abs(Math.atan2(ahead.x * cos - ahead.z * sin, ahead.x * sin + ahead.z * cos));
      if (half >= 0 && Math.hypot(eye.x - x, eye.z - z) < MOVE && turnedBy + Math.abs(next - half) < TURN) return false;
      [x, z, sin, cos, half] = [eye.x, eye.z, ahead.x, ahead.z, next];
      // Looking down or up, a camera sees all around itself.
      all = half + TURN > Math.PI / 2 - 0.05;
      return true;
    },
    // Metres from the camera to the nearest part of what stands at `spot`.
    distance: (spot) => Math.hypot(spot.x - x, spot.z - z) - spot.size,
    // Whether something at `spot` { x, z, size } may be in the picture.
    sees(spot) {
      if (all) return true;
      const [dx, dz, reach] = [spot.x - x, spot.z - z, spot.size + MOVE];
      const along = dx * sin + dz * cos;
      const aside = Math.abs(dx * cos - dz * sin);
      return along > -reach && aside * Math.cos(half + TURN) - along * Math.sin(half + TURN) < reach;
    },
  };
}
