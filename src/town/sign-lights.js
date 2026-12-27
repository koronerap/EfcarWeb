// Signs and awnings give the street in front of them their own colour. Where they hang and
// how large they are comes from the models, so a new sign shines by itself.
import * as THREE from 'three';

const TOGETHER = 1.2; // Metres between parts that still count as one sign.
const FULL = 3; // Square metres of a sign that shines with all its strength.
const SPLIT = 9; // Metres. A longer one, such as a row of awnings, becomes several lights.

// The signs of a model as lights { at, radius, color, strength }.
export function signLights(parts, { colors, signs }) {
  const lights = [];
  for (const { geometry, name, matrix } of parts) {
    const share = signs.parts[name];
    if (!share) continue;
    const { index, attributes } = geometry;
    const count = index ? index.count : attributes.position.count;
    const corner = (i) => {
      const at = new THREE.Vector3().fromBufferAttribute(attributes.position, index ? index.getX(i) : i);
      return matrix ? at.applyMatrix4(matrix) : at;
    };
    const groups = [];
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
      const box = new THREE.Box3().setFromPoints([a, b, c]);
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(0.5);
      const area = normal.length();
      const one = { box, area, middle: a.add(b).add(c).multiplyScalar(area / 3), normal };
      const reach = box.clone().expandByScalar(TOGETHER);
      for (let n = groups.length - 1; n >= 0; n--) {
        if (!groups[n].box.intersectsBox(reach)) continue;
        const [other] = groups.splice(n, 1);
        one.box.union(other.box);
        one.area += other.area;
        one.middle.add(other.middle);
        one.normal.add(other.normal);
      }
      groups.push(one);
    }
    for (const { box, area, middle, normal } of groups) {
      if (!area || box.min.y > signs.highest) continue;
      const size = box.getSize(new THREE.Vector3());
      middle.divideScalar(area);
      // Boards with a back shine to the side that looks away from the model.
      const out = new THREE.Vector3(normal.x, 0, normal.z);
      if (out.length() < area * 0.1) out.set(size.x < size.z ? Math.sign(middle.x) : 0, 0, size.x < size.z ? 0 : Math.sign(middle.z));
      out.normalize();
      const pieces = Math.max(1, Math.round(Math.max(size.x, size.z) / SPLIT));
      for (let n = 0; n < pieces; n++) {
        const along = (n + 0.5) / pieces - 0.5;
        const at = middle.clone().addScaledVector(out, 1);
        if (size.x > size.z) at.x += along * size.x;
        else at.z += along * size.z;
        lights.push({ at: at.toArray(), radius: signs.radius, color: colors[name], strength: signs.strength * share * Math.min(1, Math.sqrt(area / pieces / FULL)), isSign: true });
      }
    }
  }
  return lights;
}
