// When it flashes during a storm. Far apart and never more than twice in a row, since
// quick flashes are bad for some eyes.

// How bright a strike is, from 0 to 1, by the share of its time that has passed.
export function flashAt(share) {
  if (share < 0 || share >= 1) return 0;
  const pulse = (from) => (share < from ? 0 : Math.exp(-(share - from) * 7));
  return Math.min(1, Math.max(pulse(0), pulse(0.38) * 0.7)) * (1 - share);
}

export function createLightning(random = Math.random) {
  let wait; // Seconds until the next one. Nothing before the first look at the storm.
  let age = Infinity;
  const strike = { flash: 0, aside: 0, seed: 0, thunder: false };
  return {
    // `aside` is where it strikes, from -1 to 1 across the view, and `thunder` is true
    // for the one moment its sound arrives.
    update(storm, tuning, dt) {
      const pause = () => tuning.leastSeconds + random() * (tuning.mostSeconds - tuning.leastSeconds);
      if (storm < tuning.startsAt) wait = undefined;
      else if ((wait = (wait ?? pause() / 2) - dt) <= 0) {
        wait = pause();
        this.strike();
      }
      const before = age;
      age += dt;
      strike.flash = flashAt(age / tuning.seconds);
      strike.thunder = before < tuning.thunderAfter && age >= tuning.thunderAfter;
      return strike;
    },
    strike() {
      age = 0;
      strike.aside = random() * 2 - 1;
      strike.seed = random() * 100;
    },
  };
}
