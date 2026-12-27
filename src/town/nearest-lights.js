// The lights around a place that a car can mirror, nearest first, each with a `share` from
// 0 to 1. The share reaches 0 before a light leaves the list, so none of them pops.
export function nearestLights(lights, { x, z }, count, reach) {
  const near = [];
  for (const light of lights) {
    const distance = Math.hypot(light.x - x, light.z - z);
    if (distance < reach) near.push({ light, distance });
  }
  near.sort((a, b) => a.distance - b.distance);
  const end = Math.min(reach, near[count]?.distance ?? reach);
  return near.slice(0, count).map(({ light, distance }) => {
    const left = Math.min(1, Math.max(0, (1 - distance / end) * 3));
    return { light, share: left * left * (3 - 2 * left) };
  });
}
