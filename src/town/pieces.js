// Cuts large ground into square pieces, so that only those in the picture are drawn. The
// pieces share their corners, which keeps every edge between them closed.
import * as THREE from 'three';

const ENOUGH = 6000; // Triangles below which a surface stays whole.

export function cutIntoPieces(geometry, size) {
  const { index, attributes } = geometry;
  const { position } = attributes;
  if (!index || index.count / 3 < ENOUGH) return [geometry];
  const cells = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const key = [position.getX(a) + position.getX(b) + position.getX(c), position.getZ(a) + position.getZ(b) + position.getZ(c)].map((sum) => Math.floor(sum / 3 / size)).join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(a, b, c);
  }
  const at = new THREE.Vector3();
  return [...cells.values()].map((corners) => {
    const piece = new THREE.BufferGeometry();
    piece.setIndex(new THREE.BufferAttribute(new Uint32Array(corners), 1));
    for (const [name, attribute] of Object.entries(attributes)) piece.setAttribute(name, attribute);
    const box = new THREE.Box3();
    for (const i of corners) box.expandByPoint(at.fromBufferAttribute(position, i));
    piece.boundingBox = box;
    piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return piece;
  });
}
