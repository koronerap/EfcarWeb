// The clock of a drive that has to be done in time, without any graphics.

// The length of a way of [x, z] points in metres.
export const wayLength = (way) => way.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - way[i][0], z - way[i][1]), 0);

// The phone may ring anywhere in the town, so the time follows from the way: the
// average speed it asks for and some seconds on top.
export const secondsFor = (metres, { averageKmh, extraSeconds }) => extraSeconds + (metres * 3.6) / averageKmh;

export function createCountdown(seconds, { hurryFrom, overSeconds }) {
  let left = seconds;
  let over = 0; // Seconds since the time ran out.
  let driven = 0;
  return {
    get left() {
      return left;
    },
    get hurry() {
      return left <= hurryFrom;
    },
    get isOver() {
      return left <= 0;
    },
    // Metres since the start.
    get driven() {
      return driven;
    },
    // One step. `dt` is slower while the game is, `realDt` is not. Tells when another
    // of the last seconds begins, and when the drive has to start again.
    update({ speed }, dt, realDt) {
      if (left <= 0) {
        over += realDt;
        return { again: over >= overSeconds };
      }
      driven += Math.abs(speed) * dt;
      const before = Math.ceil(left);
      left = Math.max(0, left - dt);
      return { tick: left > 0 && left <= hurryFrom && Math.ceil(left) < before };
    },
  };
}
