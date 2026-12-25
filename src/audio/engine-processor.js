// A pressure pulse per firing, sent through an exhaust pipe. Uneven firing gives
// the growl. `strength` is the pulse of every cylinder in firing order and `gap`
// how long it lasts. The pairs of a V8 that share a pipe make its burble.
const ENGINES = {
  4: { strength: [1, 0.86, 0.95, 0.8], gap: [1, 1, 1, 1] },
  6: { strength: [1, 0.8, 0.95, 0.74, 0.9, 0.84], gap: [1, 1, 1, 1, 1, 1] },
  8: { strength: [1, 0.45, 0.8, 0.95, 0.5, 1, 0.42, 0.75], gap: [1.12, 0.84, 1, 1.14, 0.86, 1.1, 0.88, 1.06] },
};
const PIPE_SECONDS = 0.0062;
const PIPE_ECHO = 0.25; // More than this makes one engine speed boom.

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 1000, minValue: 100, maxValue: 12000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'cylinders', defaultValue: 6, minValue: 4, maxValue: 8, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.phase = 0;
    this.cylinder = 0;
    this.strength = 1;
    this.pipe = new Float32Array(Math.round(PIPE_SECONDS * sampleRate));
    this.at = 0;
    this.damped = 0;
    this.lastIn = 0;
    this.lastOut = 0;
  }

  process(_, [[output]], { rpm, load, cylinders }) {
    const { strength, gap } = ENGINES[Math.round(cylinders[0])] ?? ENGINES[6];
    const turn = ((rpm[0] / 60) * strength.length) / 2 / sampleRate; // Every cylinder fires once in two turns.
    const push = load[0];
    for (let i = 0; i < output.length; i++) {
      this.phase += turn / gap[this.cylinder % gap.length];
      if (this.phase >= 1) {
        this.phase -= 1;
        this.cylinder = (this.cylinder + 1) % strength.length;
        this.strength = strength[this.cylinder] * (0.9 + Math.random() * 0.2);
      }
      const pulse = Math.exp(-this.phase * 4.5) * Math.sin(this.phase * Math.PI * 2);
      const burn = (Math.random() * 2 - 1) * Math.exp(-this.phase * 7) * push * 0.3;
      const source = this.strength * (pulse * (0.45 + push * 0.55) + burn);

      this.damped += 0.4 * (this.pipe[this.at] - this.damped);
      const pressure = source - this.damped * PIPE_ECHO;
      this.pipe[this.at] = pressure;
      this.at = (this.at + 1) % this.pipe.length;

      const driven = Math.tanh(pressure * (1.2 + push * 2));
      // Removes the constant offset the uneven pulses leave behind.
      this.lastOut = driven - this.lastIn + 0.995 * this.lastOut;
      this.lastIn = driven;
      output[i] = this.lastOut * 0.6;
    }
    return true;
  }
}

registerProcessor('engine', EngineProcessor);
