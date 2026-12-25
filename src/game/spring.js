// A damped spring. `frequency` sets how fast it reacts, `damping` below 1 lets
// it overshoot. Stable at any frame rate.
export function createSpring(value = 0) {
  return {
    value,
    velocity: 0,
    set(next) {
      this.value = next;
      this.velocity = 0;
    },
    step(target, frequency, damping, dt) {
      const pull = dt * frequency * frequency;
      this.velocity = (this.velocity + pull * (target - this.value)) / (1 + 2 * damping * frequency * dt + dt * pull);
      this.value += this.velocity * dt;
      return this.value;
    },
  };
}
