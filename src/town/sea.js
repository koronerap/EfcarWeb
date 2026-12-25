// Low-poly water that follows the car in whole cells, so its waves stand still.
import * as THREE from 'three';
import { causticUniforms, caustics, moveCaustics } from './caustics.js';
import { SHORE_RANGE, lightUniforms, readLight } from './light-map.js';
import { hash } from './materials.js';

const SIZE = 720; // Reaches into the haze on a clear night.
const CELL = 4;

// `shore` is the edge of the land. Far inland no water is drawn.
export function createSea({ sea }, shore) {
  const inland = Math.max(...shore.map(([, z]) => z)) + SIZE / 2;
  const material = new THREE.MeshStandardMaterial({ color: sea.color, flatShading: true, roughness: 0.3, metalness: 0.2 });
  const beat = { value: 0 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lightUniforms, causticUniforms, { beat });
    shader.uniforms.shape = { value: new THREE.Vector2(sea.wave, sea.length) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float beat;\nuniform vec2 shape;\nvarying vec3 vSea;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vSea = (modelMatrix * vec4(position, 1.0)).xyz;
      vec2 at = vSea.xz / shape.y;
      transformed.y += shape.x * (sin(at.x * 1.7 + beat) * 0.5 + sin(at.y * 2.9 - beat * 0.8 + at.x * 2.2) * 0.5);`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea;\n${hash}\n${readLight}\n${caustics}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Near the land the ground shows through.
        vec4 spot = townSpot(vSea.xz);
        vec2 area = (vSea.xz - townArea.xy) / townArea.zw;
        float shallow = 1.0 - clamp(spot.a * ${SHORE_RANGE.toFixed(1)} / causticReach, 0.0, 1.0);
        shallow *= shallow * step(0.0, min(min(area.x, area.y), min(1.0 - area.x, 1.0 - area.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, shallowColor, shallow * 0.75);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 lamps = lampsAt(spot);
        outgoingLight += diffuseColor.rgb * lamps * 0.6;
        if (shallow > 0.0) outgoingLight += (diffuseColor.rgb + 0.06) * (moonOnWater + lamps) * causticsAt(vSea.xz) * shallow * causticSea * 4.0;
        #include <opaque_fragment>`,
      );
  };
  causticUniforms.seaHeight.value = sea.height;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, SIZE / CELL, SIZE / CELL).rotateX(-Math.PI / 2), material);
  mesh.position.y = sea.height;
  mesh.frustumCulled = false;
  return {
    mesh,
    update({ x, z }, dt) {
      moveCaustics(dt);
      mesh.visible = z < inland;
      beat.value = (beat.value + (dt / sea.seconds) * Math.PI * 2) % (Math.PI * 200);
      mesh.position.x = Math.round(x / CELL) * CELL;
      mesh.position.z = Math.round(z / CELL) * CELL;
    },
  };
}
