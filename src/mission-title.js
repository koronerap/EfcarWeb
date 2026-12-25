// The name of a mission in the corner of the screen when it begins.
import '@fontsource/yesteryear/latin-400.css';
import '@fontsource/yesteryear/latin-ext-400.css';
import { data } from './data/index.js';

export function createMissionTitle({ missionTitle }) {
  const hide = () => (missionTitle.hidden = true);
  missionTitle.addEventListener('animationend', hide);
  document.fonts.load('1em Yesteryear', 'Kış').catch(console.error); // Before the first title is shown.
  return {
    show(name) {
      const { after, seconds } = data.missions.title;
      hide();
      missionTitle.textContent = name;
      missionTitle.style.animationDelay = `${after}s`;
      missionTitle.style.animationDuration = `${seconds}s`;
      void missionTitle.offsetWidth; // Starts the animation over.
      missionTitle.hidden = false;
    },
    hide,
  };
}
