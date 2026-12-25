// Low-poly water that follows the car in whole cells, so its waves stand still.
import * as THREE from 'three';

const SIZE = 720; // Reaches into the haze on a clear night.
const CELL = 4;

// `shore` is the edge of the land. Far inland no water is drawn.
export function createSea({ sea }, shore) {
  const inland = Math.max(...shore.map(([, z]) => z)) + SIZE / 2;
  const material = new THREE.MeshStandardMaterial({ color: sea.color, flatShading: true, roughness: 0.3, metalness: 0.2 });
  const beat = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.beat = beat;
    shader.uniforms.shape = { value: new THREE.Vector2(sea.wave, sea.length) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float beat;\nuniform vec2 shape;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec2 at = (modelMatrix * vec4(position, 1.0)).xz / shape.y;
      transformed.y += shape.x * (sin(at.x * 1.7 + beat) * 0.5 + sin(at.y * 2.9 - beat * 0.8 + at.x * 2.2) * 0.5);`,
    );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, SIZE / CELL, SIZE / CELL).rotateX(-Math.PI / 2), material);
  mesh.position.y = sea.height;
  mesh.frustumCulled = false;
  return {
    mesh,
    update({ x, z }, dt) {
      mesh.visible = z < inland;
      beat.value = (beat.value + (dt / sea.seconds) * Math.PI * 2) % (Math.PI * 200);
      mesh.position.x = Math.round(x / CELL) * CELL;
      mesh.position.z = Math.round(z / CELL) * CELL;
    },
  };
}
