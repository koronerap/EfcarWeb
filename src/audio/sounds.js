// Every sound effect is generated here, so there are no recordings to license.
import { data } from '../data/index.js';
import { driftAngle } from '../game/driving.js';
import { wheelspin } from '../game/tyre-effects.js';
import { clamp, mix } from '../game/math.js';
import { vehicle } from '../game/vehicles.js';
import { readNumber, saveValue } from '../storage.js';
import { getAudioContext } from './context.js';
import processorUrl from './engine-processor.js?worker&url';
import { engineRpm } from './engine-speed.js';

const HIT_PAUSE = 0.18; // Seconds between two crash sounds.
const RING = [1047, 1319]; // The two notes of the phone.
const HORNS = [[0, 0.12, 392, 0.8], [0.5, 0.7, 330, 1], [0.95, 0.16, 440, 0.6], [1.3, 1.1, 294, 0.8]]; // Start, seconds, lower note and share of the volume.

function noiseBuffer(context, seconds = 3) {
  const buffer = context.createBuffer(1, Math.round(seconds * context.sampleRate), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

export async function createSoundEngine(context, output) {
  await context.audioWorklet.addModule(processorUrl);
  const noise = noiseBuffer(context);
  const bus = new GainNode(context, { gain: 0 });
  // Catches the rare moment when everything is loud at once.
  const limiter = new DynamicsCompressorNode(context, { threshold: -10, knee: 6, ratio: 12, attack: 0.003, release: 0.15 });
  bus.connect(limiter).connect(output);

  const follow = (parameter, value) => parameter.setTargetAtTime(value, context.currentTime, data.sounds.smoothingSeconds);

  // Looping noise through a filter, silent until its gain is raised.
  function hiss(type, frequency, Q = 0.7) {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(context, { type, frequency, Q });
    const gain = new GainNode(context, { gain: 0 });
    source.connect(filter).connect(gain).connect(bus);
    source.start(0, Math.random() * noise.duration);
    return { source, filter, gain };
  }

  const engine = new AudioWorkletNode(context, 'engine', { numberOfInputs: 0, outputChannelCount: [1] });
  const body = new BiquadFilterNode(context, { type: 'peaking', frequency: data.sounds.engine.bodyHz, Q: 0.9, gain: 6 });
  const muffler = new BiquadFilterNode(context, { type: 'lowpass', frequency: 800, Q: 0.6 });
  const engineGain = new GainNode(context, { gain: 0 });
  engine.connect(body).connect(muffler).connect(engineGain).connect(bus);
  const rpm = engine.parameters.get('rpm');
  const load = engine.parameters.get('load');
  const cylinders = engine.parameters.get('cylinders');

  const rubber = hiss('bandpass', 1500, 0.8);
  // Very narrow bands turn noise into a wavering squeal.
  const squeals = [hiss('bandpass', 900, 28), hiss('bandpass', 1300, 32)];
  const jet = hiss('bandpass', 900, 0.9);
  const roar = hiss('lowpass', 160, 0.8);
  const wind = hiss('lowpass', 500, 0.5);
  const rain = hiss('highpass', 2600, 0.4);
  const scrape = hiss('bandpass', 2300, 5);
  const sea = hiss('lowpass', 420, 0.4);
  const servers = [hiss('lowpass', 210, 1.2), hiss('bandpass', 1150, 1.6)]; // The fans: a low hum and the air.

  function burst({ type, from, to, seconds, volume, Q = 1 }) {
    const now = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(context, { type, frequency: from, Q });
    const gain = new GainNode(context, { gain: 0 });
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter).connect(gain).connect(bus);
    source.start(now, Math.random() * noise.duration);
    source.stop(now + seconds);
  }

  function crash(speed) {
    const { volume, loudestSpeed } = data.sounds.impact;
    const force = clamp(speed / loudestSpeed, 0.1, 1) * volume;
    const now = context.currentTime;
    const thump = new OscillatorNode(context, { type: 'sine', frequency: 110 });
    const gain = new GainNode(context, { gain: 0 });
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.25);
    gain.gain.setValueAtTime(force, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    thump.connect(gain).connect(bus);
    thump.start(now);
    thump.stop(now + 0.36);
    burst({ type: 'lowpass', from: 3200, to: 300, seconds: 0.3, volume: force * 0.8 });
    burst({ type: 'bandpass', from: 1900, to: 1500, seconds: 0.55, volume: force * 0.5, Q: 9 });
  }

  // A wordless syllable: a buzz shaped by two resonances of the mouth.
  const VOWELS = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020]];
  // With `thin` it comes out of a phone.
  function speak(who, strength, thin = 0) {
    const { voice } = data.sounds;
    const { pitch, formants } = voice[who];
    const now = context.currentTime;
    const end = now + voice.seconds * (0.8 + strength * 0.5);
    const tone = new OscillatorNode(context, { type: 'sawtooth', frequency: pitch * (0.92 + Math.random() * 0.22) });
    tone.frequency.linearRampToValueAtTime(pitch * (0.88 + Math.random() * 0.2), end);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(voice.volume * (0.5 + strength * 0.5), now + 0.02);
    gain.gain.linearRampToValueAtTime(0.0001, end);
    const vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    vowel.forEach((frequency, i) => {
      const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: frequency * formants, Q: 5 + i * 3 });
      tone.connect(filter).connect(new GainNode(context, { gain: i ? 0.7 : 1.4 })).connect(gain);
    });
    if (thin) gain.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 1700, Q: 1.6 })).connect(new GainNode(context, { gain: 1.5 })).connect(bus);
    else gain.connect(bus);
    tone.start(now);
    tone.stop(end);
  }

  function bells(notes, gap, volume) {
    const now = context.currentTime;
    notes.forEach((frequency, i) => {
      const at = now + i * gap;
      const tone = new OscillatorNode(context, { type: 'triangle', frequency });
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
      tone.connect(gain).connect(bus);
      tone.start(at);
      tone.stop(at + 0.42);
    });
  }

  // A tone through two resonances that move like a mouth. `path` has the points
  // [seconds, pitch, first resonance, second, loudness].
  function cry(path, { volume, pan, wave, Q, wobble = [0, 0] }) {
    const now = context.currentTime;
    const [[, pitch, low, high]] = path;
    const tone = new OscillatorNode(context, { type: wave, frequency: pitch });
    const shiver = new OscillatorNode(context, { frequency: wobble[0] });
    const mouth = [low, high].map((frequency) => new BiquadFilterNode(context, { type: 'bandpass', frequency, Q }));
    const gain = new GainNode(context, { gain: 0.0001 });
    for (const [seconds, ...values] of path) {
      [tone.frequency, mouth[0].frequency, mouth[1].frequency].forEach((parameter, i) => parameter.linearRampToValueAtTime(values[i], now + seconds));
      gain.gain.linearRampToValueAtTime(Math.max(0.0001, values[3] * volume), now + seconds);
    }
    shiver.connect(new GainNode(context, { gain: wobble[1] })).connect(tone.frequency);
    for (const filter of mouth) tone.connect(filter).connect(gain);
    gain.connect(new StereoPannerNode(context, { pan })).connect(bus);
    for (const source of [tone, shiver]) {
      source.start(now);
      source.stop(now + path.at(-1)[0] + 0.02);
    }
  }

  const cues = {
    meow: (volume, pan) => cry([[0, 460, 420, 2300, 0], [0.09, 560, 520, 2250, 0.7], [0.3, 720, 980, 1700, 1], [0.55, 620, 760, 1250, 0.75], [0.82, 430, 430, 900, 0]], { volume, pan, wave: 'sawtooth', Q: 4, wobble: [6, 9] }),
    // The hinge of a door that nearly says the same.
    creak: (volume, pan) => cry([[0, 92, 700, 1900, 0], [0.12, 118, 820, 2300, 0.8], [0.45, 186, 1250, 2900, 1], [0.8, 142, 900, 2100, 0.7], [1.05, 84, 640, 1500, 0]], { volume, pan, wave: 'square', Q: 11, wobble: [23, 16] }),
    page: (volume) => burst({ type: 'bandpass', from: 1400, to: 4200, seconds: 0.45, volume, Q: 0.8 }),
    belt: (volume) => {
      burst({ type: 'bandpass', from: 3400, to: 2600, seconds: 0.05, volume, Q: 3 });
      setTimeout(() => burst({ type: 'bandpass', from: 1900, to: 1500, seconds: 0.07, volume, Q: 4 }), 90);
    },
    // Something small that should not have happened.
    tick: (volume) => {
      burst({ type: 'bandpass', from: 2300, to: 1500, seconds: 0.03, volume, Q: 2.2 });
      burst({ type: 'lowpass', from: 340, to: 120, seconds: 0.07, volume: volume * 0.9 });
    },
    // Unburnt fuel goes off in the exhaust, once or twice.
    backfire: (volume) => {
      const pop = (share) => {
        burst({ type: 'lowpass', from: 900, to: 90, seconds: 0.09, volume: volume * share });
        burst({ type: 'bandpass', from: 1500, to: 700, seconds: 0.05, volume: volume * share * 0.6, Q: 1.2 });
      };
      pop(1);
      if (Math.random() < 0.5) setTimeout(() => pop(0.6), 80);
    },
    // A full tin meets a stone floor and hops once.
    tin: (volume) => {
      const hit = (share) => {
        burst({ type: 'lowpass', from: 420, to: 90, seconds: 0.16, volume: volume * share });
        burst({ type: 'bandpass', from: 1250, to: 900, seconds: 0.22, volume: volume * share * 0.7, Q: 7 });
      };
      hit(1);
      setTimeout(() => hit(0.45), 210);
      setTimeout(() => hit(0.2), 340);
    },
    // Two small bells.
    money: (volume) => bells([1319, 1976], 0.08, volume),
    message: (volume) => bells([784, 1175, 1568], 0.09, volume),
    // An old ringtone: two notes that take turns, twice.
    ring: (volume) => {
      const now = context.currentTime;
      const tone = new OscillatorNode(context, { type: 'square', frequency: RING[0] });
      const small = new BiquadFilterNode(context, { type: 'bandpass', frequency: 1600, Q: 0.9 }); // The speaker of a phone.
      const gain = new GainNode(context, { gain: 0 });
      for (const start of [0, 1.1]) {
        for (let i = 0; i < 16; i++) tone.frequency.setValueAtTime(RING[i % 2], now + start + i * 0.05);
        gain.gain.setTargetAtTime(volume, now + start, 0.01);
        gain.gain.setTargetAtTime(0, now + start + 0.8, 0.04);
      }
      tone.connect(small).connect(gain).connect(bus);
      tone.start(now);
      tone.stop(now + 2.2);
    },
    // The blade turns round at the edge of the glass.
    wiper: (volume) => {
      burst({ type: 'bandpass', from: 700, to: 420, seconds: 0.42, volume, Q: 1.1 });
      burst({ type: 'lowpass', from: 260, to: 90, seconds: 0.09, volume: volume * 1.4 });
    },
    beep: (volume) => bells([1480], 0, volume),
    // Other cars that hit each other. Here the strength is the speed.
    crash,
    // The cars behind: each has two notes of its own and less patience than the last.
    horn: (volume) => {
      for (const [start, seconds, low, share] of HORNS) {
        const now = context.currentTime + start;
        const gain = new GainNode(context, { gain: 0 });
        const mouth = new BiquadFilterNode(context, { type: 'lowpass', frequency: 1900, Q: 0.8 });
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(volume * share, now + 0.015);
        gain.gain.setValueAtTime(volume * share, now + seconds);
        gain.gain.linearRampToValueAtTime(0, now + seconds + 0.05);
        mouth.connect(gain).connect(bus);
        for (const note of [low, low * 1.25]) {
          const tone = new OscillatorNode(context, { type: 'sawtooth', frequency: note });
          tone.connect(mouth);
          tone.start(now);
          tone.stop(now + seconds + 0.06);
        }
      }
    },
    // Wheels and doors on a hospital floor.
    doors: (volume) => {
      burst({ type: 'lowpass', from: 420, to: 80, seconds: 0.35, volume });
      setTimeout(() => burst({ type: 'lowpass', from: 300, to: 70, seconds: 0.4, volume: volume * 0.6 }), 420);
    },
    radio: (volume) => burst({ type: 'bandpass', from: 2400, to: 1200, seconds: 0.3, volume, Q: 0.6 }),
    thunder: (volume) => {
      burst({ type: 'lowpass', from: 900, to: 60, seconds: 2.8, volume, Q: 0.5 });
      setTimeout(() => burst({ type: 'lowpass', from: 300, to: 50, seconds: 2.4, volume: volume * 0.8, Q: 0.5 }), 350);
    },
  };

  let sinceHit = Infinity;
  let pressure = 0;
  let wasOnThrottle = false;

  return {
    setVolume: (value) => follow(bus.gain, value),
    speak,
    // `pan` is -1 for the left and 1 for the right.
    cue: (name, strength = 1, pan = 0) => cues[name]?.(data.sounds.cues[name] * strength, pan),
    // `pace` is the game speed. Slow motion lowers every pitch with it.
    update({ car, input, weather, scraping, pace, dt, engineOn = 1, seaside = 0, hum = 0 }) {
      const { sounds } = data;
      const { driving, engine } = vehicle;
      const speed = clamp(Math.abs(car.speed) / driving.engine.maxSpeed, 0, 1.3);
      const throttle = car.boosting ? 1 : input.throttle;
      const pulling = car.shiftLeft > 0 ? 0 : throttle;

      follow(rpm, engineRpm(car, throttle, driving.engine, engine) * pace);
      cylinders.value = engine.cylinders;
      follow(body.frequency, engine.bodyHz);
      follow(load, Math.max(engine.coastLoad, pulling));
      follow(muffler.frequency, mix(engine.closedHz, engine.openHz, pulling * (0.5 + speed * 0.4)) * pace);
      follow(engineGain.gain, engine.volume * mix(0.45, 1, pulling) * engineOn);

      // The turbo lets go of its pressure when the throttle closes or a gear changes.
      pressure = clamp(pressure + (pulling > 0.5 ? dt * 1.2 : -dt * 3), 0, 1);
      if (wasOnThrottle && pulling < 0.5 && pressure > 0.3) {
        const { volume, seconds } = sounds.blowOff;
        burst({ type: 'bandpass', from: 3800 * pace, to: 1500 * pace, seconds, volume: volume * pressure, Q: 1.4 });
        pressure = 0;
      }
      wasOnThrottle = pulling >= 0.5;

      const sideways = Math.abs(Math.sin(driftAngle(car))) * car.looseness;
      const slide = clamp(Math.max(Math.max(sideways * 1.6, input.handbrake ? 0.6 : 0) * Math.min(1, speed * 3), wheelspin(car, input)), 0, 1);
      const { tyres } = sounds;
      follow(rubber.gain.gain, slide * tyres.volume);
      follow(rubber.filter.frequency, mix(1100, 1900, weather.wet) * pace);
      const squeal = slide * tyres.volume * tyres.squeal * mix(1, tyres.wetSqueal, weather.wet) * 8;
      squeals.forEach(({ gain, filter }, i) => {
        follow(gain.gain, squeal * (i ? 0.6 : 1));
        follow(filter.frequency, tyres.pitchHz * (i ? 1.42 : 1) * (0.88 + speed * 0.15 + slide * 0.1) * pace);
      });

      const boost = car.boosting ? sounds.nitro.volume : 0;
      follow(jet.gain.gain, boost);
      follow(jet.filter.frequency, (car.boosting ? 1500 + speed * 900 : 600) * pace);
      follow(roar.gain.gain, boost * 2);

      follow(wind.gain.gain, speed * speed * sounds.wind.volume);
      follow(wind.filter.frequency, (250 + speed * 700) * pace);
      const swell = 0.6 + 0.4 * Math.sin((context.currentTime / sounds.sea.waveSeconds) * Math.PI * 2);
      follow(sea.gain.gain, seaside * sounds.sea.volume * swell);
      servers.forEach(({ gain }, i) => follow(gain.gain, hum * sounds.servers.volume * (i ? sounds.servers.air : 1)));
      follow(rain.gain.gain, weather.rain * sounds.rain.volume);
      follow(scrape.gain.gain, scraping ? Math.min(1, speed * 1.5) * sounds.scrape.volume : 0);
      for (const { source } of [rubber, jet, roar, wind, rain, scrape]) follow(source.playbackRate, pace);

      sinceHit += dt;
      if (car.impact > 1.5 && sinceHit > HIT_PAUSE) {
        crash(car.impact);
        sinceHit = 0;
      }
    },
  };
}

// Starts the engine room when the first level starts and handles the volume slider.
export function createSounds(slider) {
  let engine;
  let loading;
  let active = false;
  let level = clamp(readNumber('effects', 1), 0, 1);
  const apply = () => engine?.setVolume(active ? level * data.sounds.volume : 0);

  slider.value = level;
  slider.addEventListener('input', () => {
    level = slider.valueAsNumber;
    saveValue('effects', level);
    apply();
  });

  return {
    start() {
      const context = getAudioContext();
      context.resume();
      loading ??= createSoundEngine(context, context.destination).then(
        (created) => {
          engine = created;
          apply();
        },
        (error) => console.error('Sound effects are off', error),
      );
    },
    setActive(next) {
      if (next === active) return;
      active = next;
      apply();
    },
    update: (state) => active && engine?.update(state),
    speak: (...voice) => active && engine?.speak(...voice),
    cue: (...cue) => active && engine?.cue(...cue),
    refresh: apply,
  };
}
