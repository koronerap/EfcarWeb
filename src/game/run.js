// Score and drift chain, for one try at an event or a drive around the town. `things`
// are tied on the roof, in the order they fall.
export function createRun(things) {
  return { left: things && [...things], sinceDrop: Infinity, finished: false, score: 0, chainTime: 0, chainLeft: 0, multiplier: 1, breaks: 0, longestChain: 0, chained: false, late: false, nearness: 0, wallTime: 0, chainScore: 0, lastChain: undefined, sinceTouch: Infinity, praise: 0 };
}

function breakChain(run, crashed) {
  if (!run.chained) return;
  run.lastChain = { score: run.chainScore, crashed };
  run.chainScore = 0;
  run.chained = false;
  run.chainTime = run.chainLeft = 0;
  run.multiplier = 1;
  run.praise = 0;
  run.breaks++;
}

// Steps from 0 to 5: how close the car slides to a rail. Touching it earns
// nothing for a moment, so scraping along the wall does not pay.
function updateNearness(run, scoreRate, gap, { gaps, touchPenaltySeconds, timedFrom }, dt) {
  run.sinceTouch = gap > 0 ? run.sinceTouch + dt : 0;
  const counts = scoreRate > 0 && run.sinceTouch >= touchPenaltySeconds;
  run.nearness = counts ? gaps.filter((limit) => gap < limit).length : 0;
  if (run.nearness >= timedFrom) run.wallTime += dt;
}

// A hit against a wall shakes one thing off. One crash counts once, however often the
// car bounces.
function shakeLoad(run, impact, { speed, apartSeconds }, dt) {
  run.sinceDrop += dt;
  if (impact < speed || run.sinceDrop < apartSeconds || !run.left.length) return;
  run.left.shift();
  run.sinceDrop = 0;
}

// How often the points count with a load. The plant never falls, so it is at least once.
export const loadFactor = ({ left }) => (left ? left.length + 1 : 1);

// `hit` tells what shakes a thing off the roof. `chainStartsBy` and `finish` are places along the route. Without them the run
// has no end.
export function updateRun(run, { scoreRate, along = 0, impact, gap }, { chainStartsBy, finish = Infinity, hit }, tuning, dt) {
  if (run.finished) return;
  updateNearness(run, scoreRate, gap, tuning.nearWall, dt);
  if (run.left && hit) shakeLoad(run, impact, hit, dt);
  if (impact > tuning.hardHitSpeed) breakChain(run, true);
  else if (scoreRate > 0) {
    run.chained = true;
    run.chainLeft = 1;
  } else if (run.chained) {
    run.chainLeft -= dt / tuning.chainSeconds;
    if (run.chainLeft <= 0) breakChain(run, false);
  }

  if (run.chained) {
    run.chainTime += dt;
    run.longestChain = Math.max(run.longestChain, run.chainTime);
    run.multiplier = Math.min(tuning.maxMultiplier, 1 + Math.floor(run.chainTime / tuning.multiplierSeconds));
    run.praise = tuning.praiseSeconds.filter((seconds) => run.chainTime >= seconds).length;
    const nearWall = tuning.nearWall.multipliers[run.nearness - 1] ?? 1;
    const points = scoreRate * tuning.pointsPerSecond * run.multiplier * nearWall * loadFactor(run) * dt;
    run.score += points;
    run.chainScore += points;
  } else if (along > chainStartsBy && run.breaks === 0) {
    run.late = true; // Skipping the first bends does not count as an unbroken chain.
  }
  if (along >= finish) run.finished = true;
}

export const isPerfect = (run) => run.finished && run.chained && run.breaks === 0 && !run.late;
