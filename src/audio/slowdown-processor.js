import { SlowdownBuffer } from './slowdown-buffer.js';

class SlowdownProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'rate', defaultValue: 1, minValue: 0.25, maxValue: 1, automationRate: 'a-rate' }];
  }

  constructor({ processorOptions }) {
    super();
    this.buffer = new SlowdownBuffer({ sampleRate, ...processorOptions.buffer });
    this.reportFrames = processorOptions.reportSeconds * sampleRate;
    this.sinceReport = 0;
    this.peak = 0;
    this.port.onmessage = ({ data }) => {
      if (data === 'jump-to-live') this.buffer.jumpToLive();
    };
  }

  process([input], [output], { rate }) {
    this.buffer.process(input, output, rate);
    if (input[0]) for (const sample of input[0]) this.peak = Math.max(this.peak, Math.abs(sample));

    this.sinceReport += output[0].length;
    if (this.sinceReport >= this.reportFrames) {
      this.port.postMessage({ delaySeconds: this.buffer.delayFrames / sampleRate, inputPeak: this.peak });
      this.sinceReport = 0;
      this.peak = 0;
    }
    return true;
  }
}

registerProcessor('slowdown', SlowdownProcessor);
