// Small pictures of parts and cars for the menu, taken from the real models, so
// new parts get theirs by themselves.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { radians } from '../game/math.js';
import { orbit, viewOf } from './camera.js';

const SHARED = ['wheels', 'brakes', 'exhaust']; // The same on every vehicle.

export function createPhotos({ renderer, model, world }) {
  const scene = new THREE.Scene();
  const sky = new THREE.HemisphereLight();
  const lamp = new THREE.DirectionalLight();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  scene.add(sky, lamp, lamp.target);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const box = new THREE.Box3();
  const ball = new THREE.Sphere();
  const screen = new THREE.Vector2();
  const taken = new Map();
  let waiting = [];

  // Parts that stand far apart show only the one at the front left.
  function cornerOf(object) {
    const point = new THREE.Vector3();
    box.makeEmpty();
    object.traverse((part) => {
      const points = part.geometry?.attributes.position;
      for (let i = 0; i < (points?.count ?? 0); i++) {
        part.localToWorld(point.fromBufferAttribute(points, i));
        if (point.x > 0 && point.z > 0) box.expandByPoint(point);
      }
    });
    return box;
  }

  // Uses a corner of the game's own picture, which is drawn over right after.
  function shoot(object, view) {
    const { width, height, background, skyLight, lampLight, fill } = data.garage.photo;
    scene.background = new THREE.Color(background);
    scene.environment = world.environment;
    sky.intensity = skyLight;
    lamp.intensity = lampLight;
    scene.add(object);
    scene.updateMatrixWorld(true);
    if (view.photoRadius) ball.set(new THREE.Vector3(...view.photoTarget), view.photoRadius);
    else (view.photoCorner ? cornerOf(object) : box.setFromObject(object)).getBoundingSphere(ball);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    orbit(camera, ball.center, radians(view.photoAngle ?? view.angle), radians(Math.max(view.pitch, 8)), ball.radius / Math.sin(radians(camera.fov) / 2) / fill);
    lamp.position.copy(camera.position).add(new THREE.Vector3(0, ball.radius * 4, 0));
    lamp.target.position.copy(ball.center);

    const ratio = renderer.getPixelRatio();
    renderer.setViewport(0, 0, width / ratio, height / ratio);
    renderer.render(scene, camera);
    canvas.width = width;
    canvas.height = height;
    context.drawImage(renderer.domElement, 0, renderer.domElement.height - height, width, height, 0, 0, width, height);
    renderer.getSize(screen);
    renderer.setViewport(0, 0, screen.x, screen.y);
    scene.remove(object);
    return canvas.toDataURL('image/jpeg', 0.9);
  }

  function once(key, take) {
    if (!taken.has(key)) taken.set(key, take());
    return taken.get(key);
  }

  const keyOf = (vehicle, slot, variant) => `${SHARED.includes(slot) ? '' : vehicle} ${slot} ${variant}`;
  const part = (vehicle, slot, variant) => once(keyOf(vehicle, slot, variant), () => shoot(model.samplePart(vehicle, slot, variant), viewOf(slot)));

  return {
    // Lines up the parts of a vehicle, so opening a list never stalls.
    prepare(vehicle) {
      const all = Object.entries(model.choices(vehicle)).flatMap(([slot, variants]) => variants.map((variant) => [vehicle, slot, variant]));
      waiting = all.filter(([, slot, variant]) => variant !== 'none' && !taken.has(keyOf(vehicle, slot, variant)));
    },
    // Takes one of them. Called before the picture of the game is drawn.
    work() {
      if (waiting.length) part(...waiting.shift());
    },
    part,
    car: ({ name, number, bought, ...look }) =>
      once(JSON.stringify(look), () => {
        const { root } = model;
        const { parent } = root;
        const before = model.design;
        const place = [root.position.clone(), root.rotation.y];
        model.dress(look);
        root.position.set(0, 0, 0);
        root.rotation.y = 0;
        const picture = shoot(root, viewOf('overview'));
        parent.add(root);
        root.position.copy(place[0]);
        root.rotation.y = place[1];
        model.dress(before);
        return picture;
      }),
  };
}
