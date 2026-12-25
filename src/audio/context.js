// One audio context for music and effects. Browsers only start sound after a
// click or key press, so it is created and resumed by those.
let context;

export function getAudioContext() {
  context ??= new AudioContext({ latencyHint: 'interactive' });
  return context;
}

export function resumeOnInteraction() {
  for (const type of ['pointerdown', 'keydown']) {
    addEventListener(type, () => context?.state === 'suspended' && context.resume());
  }
}
