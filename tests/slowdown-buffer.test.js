import test from 'node:test';
import assert from 'node:assert/strict';
import { SlowdownBuffer } from '../src/audio/slowdown-buffer.js';

const sampleRate = 48000;
const block = 128;

function render(buffer, { rate, seconds, hz = 440, start = 0 }) {
  const out = [];
  const total = Math.round((seconds * sampleRate) / block);
  for (let b = 0; b < total; b++) {
    const input = Float32Array.from({ length: block }, (_, i) => Math.sin((2 * Math.PI * hz * (start + b * block + i)) / sampleRate));
    const output = [new Float32Array(block), new Float32Array(block)];
    buffer.process([input], output, [rate]);
    out.push(...output[0]);
  }
  return out;
}

function frequency(samples) {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  return (crossings * sampleRate) / samples.length;
}

const largestStep = (samples) => samples.slice(1).reduce((max, value, i) => Math.max(max, Math.abs(value - samples[i])), 0);
const create = (maxDelaySeconds = 10) => new SlowdownBuffer({ sampleRate, maxDelaySeconds, crossfadeSeconds: 0.25 });

test('full speed keeps pitch and adds no delay', () => {
  const buffer = create();
  assert.ok(Math.abs(frequency(render(buffer, { rate: 1, seconds: 2 })) - 440) < 1);
  assert.equal(buffer.delayFrames, 0);
});

test('slowing lowers pitch and builds the expected delay', () => {
  const buffer = create();
  assert.ok(Math.abs(frequency(render(buffer, { rate: 0.75, seconds: 4 })) - 330) < 1);
  assert.ok(Math.abs(buffer.delayFrames / sampleRate - 1) < 0.01);
});

test('passing the delay limit returns to live without a click', () => {
  const buffer = create(1);
  const samples = render(buffer, { rate: 0.5, seconds: 10 });
  assert.ok(buffer.delayFrames <= buffer.maxDelay + block);
  // A 440 Hz sine never moves more than about 0.058 per sample.
  assert.ok(largestStep(samples) < 0.07, `largest step ${largestStep(samples)}`);
});
