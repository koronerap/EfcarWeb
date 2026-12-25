import { data, onDataChange } from '../data/index.js';
import { mix } from '../game/math.js';
// Bundles the processor with its imports, which plain worklet URLs do not.
import processorUrl from './slowdown-processor.js?worker&url';

const OPEN = { lowpassHz: 20000, highpassHz: 10 };

export function effectAt(drift) {
  const { clean, drifting } = data.audio;
  return {
    rate: mix(clean.rate, drifting.rate, drift),
    // Pitch is heard logarithmically, so the filter moves that way too.
    lowpassHz: clean.lowpassHz * (drifting.lowpassHz / clean.lowpassHz) ** drift,
    dry: mix(clean.dry, drifting.dry, drift),
    wet: mix(clean.wet, drifting.wet, drift),
  };
}

function createImpulse(context) {
  const { seconds, decay } = data.audio.reverb;
  const length = Math.round(seconds * context.sampleRate);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return impulse;
}

// slowdown -> lowpass -> dry + reverb. Every music source shares this chain.
export async function createDriftEffect(context) {
  await context.audioWorklet.addModule(processorUrl);
  const slowdown = new AudioWorkletNode(context, 'slowdown', {
    outputChannelCount: [2],
    processorOptions: { buffer: data.audio.buffer, reportSeconds: data.audio.meter.reportSeconds },
  });
  const lowpass = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.5 });
  const reverb = new ConvolverNode(context, { buffer: createImpulse(context) });
  const dry = new GainNode(context);
  const wet = new GainNode(context);
  // A car radio heard from outside: only the middle of the sound gets through.
  const radioLow = new BiquadFilterNode(context, { type: 'lowpass', frequency: OPEN.lowpassHz, Q: 0.5 });
  const radioHigh = new BiquadFilterNode(context, { type: 'highpass', frequency: OPEN.highpassHz, Q: 0.5 });
  const output = new GainNode(context);
  radioLow.connect(radioHigh).connect(output);
  let impulseKey = JSON.stringify(data.audio.reverb);
  onDataChange('audio', () => {
    const key = JSON.stringify(data.audio.reverb);
    if (key !== impulseKey) reverb.buffer = createImpulse(context);
    impulseKey = key;
  });
  slowdown.connect(lowpass);
  lowpass.connect(dry).connect(radioLow);
  lowpass.connect(reverb).connect(wet).connect(radioLow);

  const parameters = {
    rate: slowdown.parameters.get('rate'),
    lowpassHz: lowpass.frequency,
    dry: dry.gain,
    wet: wet.gain,
  };
  for (const [name, value] of Object.entries(effectAt(0))) parameters[name].value = value;

  return {
    input: slowdown,
    output,
    setDrift(drift) {
      for (const [name, value] of Object.entries(effectAt(drift))) {
        parameters[name].setTargetAtTime(value, context.currentTime, data.audio.smoothingSeconds);
      }
    },
    setRadio(amount, volume) {
      const { radio } = data.audio;
      const curve = (key) => OPEN[key] * (radio[key] / OPEN[key]) ** amount;
      radioLow.frequency.setTargetAtTime(curve('lowpassHz'), context.currentTime, radio.fadeSeconds);
      radioHigh.frequency.setTargetAtTime(curve('highpassHz'), context.currentTime, radio.fadeSeconds);
      output.gain.setTargetAtTime(volume, context.currentTime, radio.fadeSeconds);
    },
    jumpToLive: () => slowdown.port.postMessage('jump-to-live'),
    onReport(callback) {
      slowdown.port.onmessage = ({ data }) => callback(data);
    },
  };
}
