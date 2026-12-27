// Keeps the game fluid on slow computers. Before the menu opens one level of quality is
// chosen from how long a frame takes. While playing, the picture gets fewer pixels when
// the frames come too late, and more again once there is time.

// The best level that leaves enough time. `level` is the one that took `seconds` a frame.
export function chooseLevel(level, seconds, { framesPerSecond, startShare, cost }) {
  const levels = Object.keys(cost);
  const allowed = startShare / framesPerSecond;
  const better = levels.slice(0, levels.indexOf(level));
  const fits = (name) => (seconds * cost[name]) / cost[level] <= allowed * (better.includes(name) ? 0.85 : 1); // Not up and down with every start.
  return levels.find(fits) ?? levels.at(-1);
}

const PATIENCE = 2; // Slow looks in a row before something changes.
const LONGEST_RETRY = 8; // Times the usual wait.

// `getTuning` gives the values of autoQuality.json.
export function createTuner(getTuning) {
  let scale = 1;
  let time, busy, frames, longest; // Of this look.
  let slow, good, before, helpless, start, retry, stuckFor, raised;

  function look() {
    time = busy = frames = longest = 0;
  }
  function reset() {
    scale = 1;
    slow = good = helpless = stuckFor = 0;
    retry = 1;
    before = start = undefined;
    raised = false;
    look();
  }
  reset();

  function change(next) {
    const { smallest, step } = getTuning();
    scale = Math.min(1, Math.max(smallest, 1 - Math.round((1 - next) / step) * step));
    slow = good = 0;
  }

  // Returns whether a lower level is needed.
  function judge(average, work) {
    const { framesPerSecond, slowBy, smallest, step, gain, retrySeconds, watchSeconds } = getTuning();
    const wanted = 1 / framesPerSecond;
    if (average <= wanted * slowBy) {
      slow = helpless = 0;
      before = start = undefined;
      good += watchSeconds;
      if (good > watchSeconds * 4) raised = false; // The last step up went well.
      if (good < retrySeconds * retry) return false;
      if (scale < 1) {
        change(scale + step);
        raised = true;
      } else retry = 1;
      return false;
    }
    good = 0;
    if ((stuckFor -= watchSeconds) > 0 || ++slow < PATIENCE) return false;
    if (raised) {
      // That was too much, so the next try waits longer.
      raised = false;
      retry = Math.min(LONGEST_RETRY, retry * 2);
      change(scale - step);
      return false;
    }
    if (before && average > before * (1 - gain)) helpless++;
    else helpless = 0;
    if (helpless >= PATIENCE) {
      // Fewer pixels do not help: the processor is too slow, or the screen shows no more.
      change(start);
      before = start = undefined;
      helpless = 0;
      stuckFor = retrySeconds * LONGEST_RETRY;
      return work > average * 0.6;
    }
    if (scale <= smallest + 0.001) return true;
    start ??= scale;
    before = average;
    change(Math.max(scale - step * 3, Math.min(scale - step, scale * Math.sqrt(wanted / average))));
    return false;
  }

  return {
    // The share of the pixels across that are drawn.
    get scale() {
      return scale;
    },
    reset,
    // After every frame: its length and how long the game itself worked on it.
    frame(seconds, work) {
      if (seconds > 0.5) return false; // The page was hidden or something was loaded.
      time += seconds;
      busy += work;
      frames++;
      longest = Math.max(longest, seconds);
      if (time < getTuning().watchSeconds) return false;
      // One hiccup does not count.
      const average = frames > 10 ? (time - longest) / (frames - 1) : time / frames;
      const worked = busy / frames;
      look();
      return judge(average, worked);
    },
  };
}
