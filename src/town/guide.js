// The shortest way along the roads of the town, without any graphics.
const LINK = 4; // Metres between two roads that meet here.

export function createGuide({ roads }) {
  const nodes = roads.flatMap(({ name, samples }) => samples.map(({ x, z }) => ({ x, z, name, next: [] })));
  const link = (a, b) => {
    const distance = Math.hypot(a.x - b.x, a.z - b.z);
    a.next.push({ node: b, distance });
    b.next.push({ node: a, distance });
  };
  let first = 0;
  for (const { samples, closed } of roads) {
    for (let i = 1; i < samples.length; i++) link(nodes[first + i - 1], nodes[first + i]);
    if (closed) link(nodes[first], nodes[first + samples.length - 1]);
    first += samples.length;
  }
  nodes.forEach((a, i) => {
    for (let k = i + 1; k < nodes.length; k++) {
      const b = nodes[k];
      if (a.name !== b.name && Math.abs(a.x - b.x) < LINK && Math.hypot(a.x - b.x, a.z - b.z) < LINK) link(a, b);
    }
  });
  const nearest = ({ x, z }) => nodes.reduce((best, node) => (Math.hypot(node.x - x, node.z - z) < Math.hypot(best.x - x, best.z - z) ? node : best));

  // From one place to another as [x, z] points, with both places at the ends.
  return function find(from, to) {
    const start = nearest(from);
    const goal = nearest(to);
    // Searched backwards, so that the way can be read off from the start.
    const far = new Map([[goal, 0]]);
    const after = new Map();
    const open = new Set([goal]);
    while (open.size) {
      let node;
      for (const candidate of open) if (!node || far.get(candidate) < far.get(node)) node = candidate;
      if (node === start) break;
      open.delete(node);
      for (const { node: other, distance } of node.next) {
        const total = far.get(node) + distance;
        if (total >= (far.get(other) ?? Infinity)) continue;
        far.set(other, total);
        after.set(other, node);
        open.add(other);
      }
    }
    const way = [[from.x, from.z]];
    for (let node = start; node; node = after.get(node)) way.push([node.x, node.z]);
    way.push([to.x, to.z]);
    return way;
  };
}
