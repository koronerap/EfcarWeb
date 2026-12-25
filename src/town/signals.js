// The order of the traffic lights. Lights at one junction take turns: while one
// direction drives, the other one waits.
const RED = 1;
const YELLOW = 2;
const GREEN = 4;
export const LAMPS = { RED, YELLOW, GREEN };

const REACH = 14; // Metres between a light and the stop line it belongs to.
const AHEAD = 13; // Metres from a stop line to the middle of its junction.
const TOGETHER = 17; // Metres between those middles at the same junction.

const cycleOf = ({ greenSeconds, yellowSeconds, clearSeconds }) => 2 * (greenSeconds + yellowSeconds + clearSeconds);

// Which lamps are on, added up. `turn` is 0 or 1 and `offset` a share of the cycle.
export function lampsOn(time, { turn, offset }, timing) {
  const { greenSeconds, yellowSeconds, readySeconds } = timing;
  const cycle = cycleOf(timing);
  const t = (((time + (offset - turn / 2) * cycle) % cycle) + cycle) % cycle;
  if (t < greenSeconds) return GREEN;
  if (t < greenSeconds + yellowSeconds) return YELLOW;
  return t > cycle - readySeconds ? RED + YELLOW : RED;
}

// Finds the turn of every stop line.
export function planStops(stops) {
  const junctions = [];
  return stops.map((stop) => {
    const [x, z] = [stop.x + Math.sin(stop.heading) * AHEAD, stop.z + Math.cos(stop.heading) * AHEAD];
    let junction = junctions.find((other) => Math.hypot(other.x - x, other.z - z) < TOGETHER);
    if (!junction) {
      // Junctions change at different moments, but always at the same ones.
      const shift = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      junctions.push((junction = { x, z, heading: stop.heading, offset: shift - Math.floor(shift) }));
    }
    return { ...stop, junction: junctions.indexOf(junction), offset: junction.offset, turn: Math.abs(Math.cos(stop.heading - junction.heading)) > Math.SQRT1_2 ? 0 : 1 };
  });
}

// The stop line a light stands at. `heading` is where the light looks: at the driver.
export function stopOf({ x, z, heading }, planned) {
  let best;
  let nearest = REACH;
  for (const stop of planned) {
    const away = Math.hypot(stop.x + Math.cos(stop.heading) * -stop.width / 2 - x, stop.z + (Math.sin(stop.heading) * stop.width) / 2 - z);
    if (away < nearest && Math.cos(stop.heading - heading) < -0.5) [best, nearest] = [stop, away];
  }
  return best;
}
