// The steering wheel, without any graphics. It has weight, so it turns through every
// degree on its way, and the front wheels follow it. It turns further than arms reach,
// so the hands let go one after the other and take the rim again. A hand that is alone
// pushes the rim around with its open palm, or throws the wheel and catches it.
import { clamp, mix, radians, wrapAngle } from './math.js';
import { createSpring } from './spring.js';

const SIDES = { left: 1, right: -1 };
const smooth = (amount) => amount * amount * (3 - 2 * amount);

// How much of the lock the driver asks for at this speed. Nobody turns the wheel far on
// a fast road.
export const shareAt = (speed, { fullBelow, leastShare }) => clamp((fullBelow / Math.max(Math.abs(speed), 0.1)) ** 2, leastShare, 1);

export function createSteering() {
  const wheel = createSpring();
  // `up` is how many radians above its usual place a hand holds the rim, `arrived` goes
  // from 0 on letting go to 1 with the hand on the rim again, and `moves` counts that.
  // `way` is how it holds the rim: 'grip', 'palm', or 'free' just off the turning rim.
  // `pushed` is how far the rim turned since.
  const hands = Object.fromEntries(Object.keys(SIDES).map((side) => [side, { up: 0, from: 0, arrived: 1, moves: 0, way: 'grip', pushed: 0 }]));

  let last = 'right'; // The hand that moved last lets the other one go first.
  function take(side, up, way = 'grip') {
    const hand = hands[side];
    last = side;
    Object.assign(hand, { from: up + wrapAngle(hand.up - up), up, way, pushed: 0, arrived: 0, moves: hand.moves + 1 });
  }

  // The left hand while the right one is on the handbrake or the lever.
  function steerAlone(turned, speed, { up: highest, down: lowest, throwAbove, letGoAfter, catchBelow, settleBelow }) {
    const hand = hands.left;
    const [top, bottom] = [radians(highest), -radians(lowest)];
    if (hand.way !== 'free') hand.up -= turned;
    hand.pushed += Math.abs(turned);
    if (hand.arrived < 1) return;
    const beyond = hand.up > top || hand.up < bottom; // Here the wrist would be twisted.
    if (hand.way === 'free') {
      if (speed < radians(catchBelow)) take('left', hand.up);
    } else if (hand.way === 'grip') {
      if (beyond) take('left', hand.up, 'palm');
    } else if (speed > radians(throwAbove) && hand.pushed > radians(letGoAfter)) take('left', clamp(wrapAngle(hand.up), 0, top / 2), 'free');
    else if (speed < radians(settleBelow)) take('left', clamp(wrapAngle(hand.up), bottom / 2, top / 2));
  }

  return {
    hands,
    rightBusy: false, // On the gear lever or the handbrake.
    // Radians the wheel is turned, to the left.
    get angle() {
      return wheel.value;
    },
    // The same as a share of the way to the stop.
    share: (lockDegrees) => wheel.value / radians(lockDegrees),
    // Where on the rim a hand is seen, also between two holds.
    seenAt: ({ up, from, arrived }) => mix(from, up, smooth(arrived)),
    // `target` is a share of the lock from -1 to 1, positive to the left.
    update(target, { lockDegrees, degreesPerSecond, frequency }, { up: highest, down: lowest, again, moveSeconds, restWithin, alone }, dt) {
      if (!(dt > 0)) return;
      const lock = radians(lockDegrees);
      const fastest = radians(degreesPerSecond);
      const before = wheel.value;
      wheel.step(clamp(target, -1, 1) * lock, frequency, 1, dt);
      // Arms are only so fast.
      wheel.velocity = clamp(wheel.velocity, -fastest, fastest);
      wheel.value = clamp(wheel.value, before - fastest * dt, before + fastest * dt);
      const turned = wheel.value - before;

      for (const hand of Object.values(hands)) hand.arrived = Math.min(1, hand.arrived + dt / moveSeconds);
      if (this.rightBusy) {
        Object.assign(hands.right, { up: 0, from: 0, arrived: 1 });
        steerAlone(turned, Math.abs(wheel.velocity), alone);
        return;
      }
      if (hands.left.way !== 'grip') take('left', 0);
      for (const side of last === 'left' ? ['right', 'left'] : ['left', 'right']) {
        const way = SIDES[side];
        const hand = hands[side];
        const other = hands[side === 'left' ? 'right' : 'left'];
        hand.up -= way * turned; // Turning left takes the left hand down.
        const free = hand.arrived === 1 && other.arrived === 1;
        const [top, bottom] = [radians(highest), -radians(lowest)];
        if (free && hand.up > top) take(side, bottom * again);
        else if (free && hand.up < bottom) take(side, top * again);
        else if (free && Math.abs(wheel.value) < radians(restWithin) && Math.abs(hand.up) > radians(restWithin) && Math.abs(wheel.velocity) < 0.5) take(side, 0);
        // While it has to wait, the rim slips through the hand.
        hand.up = clamp(hand.up, bottom, top);
      }
    },
  };
}
