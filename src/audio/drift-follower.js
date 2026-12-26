import { clamp } from '../game/math.js';
import { createSpring } from '../game/spring.js';

// A critically damped spring gets within 5% of its target after this many
// periods, which turns a frequency into the seconds used by the settings.
const SETTLE = 4.74;

// Turns the current score rate into the drift level that slows the music and
// the game. It rises to the strongest moment of a drift and stays there while the car
// swings across or slides less. Only after `holdSeconds` without any drift it eases out.
export function createDriftFollower() {
  const spring = createSpring();
  let sinceDrift = Infinity;
  let level = 0;
  return function follow(scoreRate, { riseSeconds, fallSeconds, holdSeconds }, dt) {
    if (scoreRate > 0) {
      // A new drift takes over from wherever the last one has faded to.
      level = Math.max(sinceDrift > holdSeconds ? spring.value : level, scoreRate);
      sinceDrift = 0;
    } else {
      sinceDrift += dt;
      if (sinceDrift > holdSeconds) level = 0;
    }
    spring.step(level, SETTLE / (level >= spring.value ? riseSeconds : fallSeconds), 1, dt);
    if (level === 0 && spring.value < 0.002) spring.set(0);
    return clamp(spring.value, 0, 1);
  };
}
