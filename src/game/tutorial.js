// Teaches the moves one after another while the player drives. A move that was
// already made counts, so good drivers see few hints.
import { pointAt } from './track.js';

const BEND = 0.004; // Curvature from which the road counts as a bend.

// `ready` says when a hint may appear and `made` when the move was made.
const steps = {
  throttle: {
    ready: () => true,
    made: ({ car }, { speed }) => car.speed > speed,
  },
  drift: {
    ready: ({ track, place }, { bendAhead }) => Math.abs(pointAt(track, place.along + bendAhead).curvature) > BEND,
    made: ({ car }, { seconds }, held) => held(car.scoreRate > 0) > seconds,
  },
  chain: {
    ready: () => true,
    made: ({ run }, { seconds }) => run.chainTime > seconds,
  },
  nearWall: {
    ready: () => true,
    made: ({ run }, { level, seconds }, held) => held(run.nearness >= level) > seconds,
  },
  nitro: {
    ready: ({ car }, { amount }) => car.nitro > amount,
    made: ({ car }, { seconds }, held) => held(car.boosting) > seconds,
  },
};
export const lessons = Object.keys(steps);

// `learned` lists the moves the player knows and `onLearn` hears about new ones.
export function createTutorial(learned, onLearn) {
  const known = new Set(learned);
  const heldFor = {};
  let wait = 0;
  const tutorial = {
    hint: undefined, // The move to show.
    done: false, // The shown move was just made.
    update(scene, tuning, dt) {
      for (const name of lessons) {
        if (known.has(name)) continue;
        const held = (now) => (heldFor[name] = now ? (heldFor[name] ?? 0) + dt : 0);
        if (!steps[name].made(scene, tuning[name], held)) continue;
        known.add(name);
        onLearn(name);
        if (name !== tutorial.hint) continue;
        tutorial.done = true;
        wait = tuning.praiseSeconds;
      }
      wait -= dt;
      if (tutorial.done && wait <= 0) {
        tutorial.done = false;
        tutorial.hint = undefined;
        wait = tuning.pauseSeconds;
      }
      if (tutorial.hint || wait > 0) return;
      const next = lessons.find((name) => !known.has(name));
      if (next && steps[next].ready(scene, tuning[next])) tutorial.hint = next;
    },
  };
  return tutorial;
}
