// Records a live signal and plays it back at a speed of 1 or lower.
// A live source cannot be slowed in place, so playback falls behind the
// recording and the difference waits in a ring buffer.
const GUARD_FRAMES = 4; // Interpolation reads up to two frames ahead.

export class SlowdownBuffer {
  constructor({ sampleRate, maxDelaySeconds, crossfadeSeconds, channels = 2 }) {
    this.maxDelay = Math.round(maxDelaySeconds * sampleRate);
    this.fadeFrames = Math.max(1, Math.round(crossfadeSeconds * sampleRate));
    // Extra room keeps the outgoing position valid until its fade finishes.
    this.size = this.maxDelay + this.fadeFrames * 2 + 1024;
    this.data = Array.from({ length: channels }, () => new Float32Array(this.size));
    this.written = 0;
    this.position = -GUARD_FRAMES;
    this.fadePosition = 0;
    this.fadeLeft = 0;
  }

  get delayFrames() {
    return this.written - this.position - GUARD_FRAMES;
  }

  jumpToLive() {
    if (this.fadeLeft > 0) return;
    this.fadePosition = this.position;
    this.fadeLeft = this.fadeFrames;
    this.position = this.written - GUARD_FRAMES;
  }

  // `input` may be empty (nothing connected) or mono.
  process(input, output, rates) {
    const frames = output[0].length;
    if (this.delayFrames > this.maxDelay) this.jumpToLive();

    for (let i = 0; i < frames; i++) {
      const writeIndex = this.written % this.size;
      for (let c = 0; c < this.data.length; c++) {
        this.data[c][writeIndex] = (input[c] ?? input[0])?.[i] ?? 0;
      }
      this.written++;

      const rate = Math.min(1, rates.length > 1 ? rates[i] : rates[0]);
      this.position += rate;
      const oldGain = this.fadeLeft / this.fadeFrames;
      for (let c = 0; c < output.length; c++) {
        let sample = this.read(c, this.position);
        if (oldGain > 0) sample = sample * (1 - oldGain) + this.read(c, this.fadePosition) * oldGain;
        output[c][i] = sample;
      }
      if (this.fadeLeft > 0) {
        this.fadePosition += rate;
        this.fadeLeft--;
      }
    }
  }

  // Four-point Hermite interpolation.
  read(channel, position) {
    const base = Math.floor(position);
    if (base < 1) return 0;
    const data = this.data[Math.min(channel, this.data.length - 1)];
    const f = position - base;
    const a = data[(base - 1) % this.size];
    const b = data[base % this.size];
    const c = data[(base + 1) % this.size];
    const d = data[(base + 2) % this.size];
    const c1 = (c - a) / 2;
    const c2 = a - 2.5 * b + 2 * c - d / 2;
    const c3 = (d - a) / 2 + 1.5 * (b - c);
    return ((c3 * f + c2) * f + c1) * f + b;
  }
}
