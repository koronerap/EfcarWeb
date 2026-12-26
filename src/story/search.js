// Looking for something in the town, without any graphics. Somewhere inside a circle
// on the map is the place. Whoever drifts in there hears it and learns the direction,
// and whoever stops beside it talks with the person there. The rules are in missions.json.
import { createTalk } from './mission.js';

const numbers = (text) => text.split(' ').map(Number);

// `spots` are the open places by name, each with where it is as { x, z }.
export function createSearch(spots, { search: rules, call }, secondsOf) {
  const circles = Object.fromEntries(Object.keys(spots).map((name) => {
    const [x, z, radius] = numbers(rules.places[name].circle);
    return [name, { x, z, radius }];
  }));
  const heard = new Set(); // Places that gave away their direction before.
  let slid = 0;
  let again = 0;
  let sign; // Where the last sound came from.
  let talk;

  const away = (car, name) => Math.hypot(spots[name].x - car.x, spots[name].z - car.z);
  // The circle the car is in, or the one whose place is closer where two overlap.
  const around = (car) => Object.keys(spots)
    .filter((name) => Math.hypot(circles[name].x - car.x, circles[name].z - car.z) < circles[name].radius)
    .sort((a, b) => away(car, a) - away(car, b))[0];

  return {
    circles,
    // Who is being talked to, as { name, line }.
    get talk() {
      return talk && { name: talk.name, line: talk.line };
    },
    get sign() {
      return sign && { ...spots[sign.name], color: rules.places[sign.name].color, share: sign.left / rules.signSeconds };
    },
    // What the player still has to be told: how to listen, or to stop here.
    hint(car) {
      const name = !talk && around(car);
      if (!name) return undefined;
      if (away(car, name) < rules.stopWithin) return 'stopHere';
      return heard.has(name) ? undefined : 'listen';
    },
    // One step of driving in real seconds. `busy` is a call on the phone. Tells which
    // place was `heard`, which `line` begins, and which place is `found` once the talk is over.
    update({ x, z, speed, drifting, busy }, dt) {
      if (sign && (sign.left -= dt) <= 0) sign = undefined;
      if (talk) {
        const { line, ended } = talk.running.update(dt);
        if (line) talk.line = line;
        return ended ? { found: talk.name } : { line };
      }
      const name = around({ x, z });
      if (!name || busy) return {};
      if (away({ x, z }, name) < rules.near && speed < rules.stopSpeed) {
        talk = { name, running: createTalk(rules.places[name].talk, call, secondsOf) };
        sign = undefined;
        return {};
      }
      again -= dt;
      slid = drifting ? slid + dt : 0;
      if (slid < rules.slideSeconds || again > 0) return {};
      again = rules.every;
      sign = { name, left: rules.signSeconds };
      heard.add(name);
      return { heard: name };
    },
  };
}
