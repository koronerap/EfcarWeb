import { clamp } from '../game/math.js';
import { createSpring } from '../game/spring.js';

// A critically damped spring gets within 5% of its target after this many
// periods, which turns a frequency into the seconds used by the settings.
const SETTLE = 4.74;

// Turns the current score rate into the drift level that slows the music and
// the game. It eases in and out, with a short hold so it does not dip while the
// car swings across.
export function createDriftFollower() {
  const spring = createSpring();
  let sinceDrift = Infinity;
  return function follow(scoreRate, { riseSeconds, fallSeconds, holdSeconds }, dt) {
    sinceDrift = scoreRate > 0 ? 0 : sinceDrift + dt;
    const target = scoreRate > 0 || sinceDrift > holdSeconds ? scoreRate : spring.value;
    const seconds = target >= spring.value ? riseSeconds : fallSeconds;
    spring.step(target, SETTLE / seconds, 1, dt);
    if (target === 0 && spring.value < 0.002) spring.set(0);
    return clamp(spring.value, 0, 1);
  };
}
