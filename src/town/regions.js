// Every region has its own light: the colour of its lamps, of the haze and of the picture.
// Where one ends and the next begins follows from the roads, which know their region.
const EVERY = 4; // Of the samples along a road one in so many is enough.

// Returns how much of each region a place belongs to, together 1. Within `blend` metres
// around a border the regions mix.
export function createRegions(roads) {
  const points = {};
  for (const { region, samples } of roads) {
    const list = (points[region] ??= []);
    samples.forEach(({ x, z }, i) => {
      if (i % EVERY === 0 || i === samples.length - 1) list.push(x, z);
    });
  }
  const names = Object.keys(points);
  return (x, z, blend) => {
    const away = names.map((name) => {
      const list = points[name];
      let nearest = Infinity;
      for (let i = 0; i < list.length; i += 2) nearest = Math.min(nearest, (list[i] - x) ** 2 + (list[i + 1] - z) ** 2);
      return Math.sqrt(nearest);
    });
    const closest = Math.min(...away);
    const weights = away.map((metres) => Math.max(0, 1 - (metres - closest) / Math.max(blend, 0.01)));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return Object.fromEntries(names.map((name, i) => [name, weights[i] / total]));
  };
}

export const mainRegion = (shares) => Object.entries(shares).reduce((most, next) => (next[1] > most[1] ? next : most))[0];
