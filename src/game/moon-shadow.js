// The shadows of the moon come in two pictures: a sharp one near the camera and one for
// the rest of the street. Nothing far away moves much, so the second one is kept for a few
// frames and only drawn again in between when the camera has moved on.
import * as THREE from 'three';
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';

const MOVE = 3; // Metres and
const TURN = Math.cos(0.09); // the turn of the camera that a kept picture allows.
const FAR = 1;

export class MoonShadow extends SunLightShadow {
  #waited = 0;
  #keeps = false;
  #drawn; // The map that holds a complete picture.
  #matrix = new THREE.Matrix4();
  #at = new THREE.Vector3();
  #toward = new THREE.Vector3();
  #now = new THREE.Vector3();

  // Before a frame: whether the far picture may stay as it is. `every` is the number of
  // frames it lasts, and `subject` moves, so it has to be in the near picture.
  plan(camera, subject, every) {
    camera.updateWorldMatrix(true, false);
    const near = this._cascadeData[0].z;
    const moved = this.#now.setFromMatrixPosition(camera.matrixWorld).distanceTo(this.#at);
    const isNear = this.#now.distanceTo(subject) < near * 0.8;
    const turned = camera.getWorldDirection(this.#now).dot(this.#toward);
    this.#waited++;
    this.#keeps = this.map !== null && this.#drawn === this.map && this.map.width === this.mapSize.x * 2 && this.#waited < every && isNear && moved < MOVE && turned > TURN;
    if (this.#keeps) return;
    this.#waited = 0;
    this.#at.setFromMatrixPosition(camera.matrixWorld);
    this.#toward.copy(this.#now);
  }

  // The renderer asks for this first and draws as many pictures as it is told.
  getViewportCount() {
    return this.#keeps ? 1 : 2;
  }

  updateMatrices(light, camera) {
    if (camera === undefined) return;
    if (this.#keeps) this.#matrix.copy(this._matrices[FAR]);
    super.updateMatrices(light, camera);
    if (this.#keeps) this._matrices[FAR].copy(this.#matrix);
    // Clears no more than what is drawn.
    const { x, y } = this.mapSize;
    this.map.scissorTest = this.#keeps;
    this.map.scissor.set(0, 0, this.#keeps ? x : x * 2, y);
    if (!this.#keeps) this.#drawn = this.map;
    this.#keeps = false; // What reads the count next wants both.
  }
}
