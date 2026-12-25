// The screen between two scenes. It covers the moments in which the game loads files or
// the graphics card prepares what comes next. Its wheel keeps turning meanwhile, because
// the browser moves it without the game.
import { DefaultLoadingManager } from 'three';
import { data } from './data/index.js';

const painted = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export function createLoadingScreen({ loading, loadingWheel, loadingBar }) {
  let covers = true; // The page opens with it.
  let waiting = false; // For the scene behind it to run smoothly.
  let steady = 0;
  let frames = 0;
  let shown = 0;
  const show = (element, from, to, seconds, delay = 0) => element.animate([{ opacity: from }, { opacity: to }], { duration: seconds * 1000, delay: delay * 1000, fill: 'both' }).finished;

  // The files of the first scene. Later scenes bring few.
  const { onProgress } = DefaultLoadingManager;
  DefaultLoadingManager.onProgress = (url, loaded, total) => {
    onProgress?.(url, loaded, total);
    shown = Math.max(shown, loaded / total);
    loadingBar.style.transform = `scaleX(${shown})`;
  };

  function uncover(seconds) {
    covers = waiting = false;
    show(loading, 1, 0, seconds).then(() => {
      if (covers) return;
      loading.hidden = true;
      loading.dataset.when = 'between';
    });
  }

  return {
    get covers() {
      return covers;
    },
    // Resolves when the scene behind it can no longer be seen.
    async cover(seconds) {
      const { wheelAfterSeconds, fadeSeconds } = data.hud.loading;
      covers = true;
      waiting = false;
      loading.hidden = false;
      loading.dataset.when = 'between';
      show(loadingWheel, 0, 1, fadeSeconds, seconds + wheelAfterSeconds);
      await show(loading, 0, 1, seconds);
      await painted();
    },
    // Leaves only the wheel, in a corner over the title of a chapter.
    besideTitle() {
      loading.dataset.when = 'title';
    },
    // Opens as soon as the new scene runs smoothly.
    reveal() {
      if (!covers) return;
      waiting = true;
      steady = frames = 0;
    },
    uncover,
    // Every frame of the game reports how long it took. A slow computer never runs
    // smoothly, so there is a limit in frames.
    tick(milliseconds) {
      if (!waiting) return;
      const { steadyFrames, steadyMilliseconds, atMostFrames, fadeSeconds } = data.hud.loading;
      frames++;
      steady = milliseconds < steadyMilliseconds ? steady + 1 : 0;
      if (steady >= steadyFrames || frames >= atMostFrames) uncover(fadeSeconds);
    },
  };
}
