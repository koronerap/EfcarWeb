// The phone in the corner of the screen: a call, or the messages so far.
import personIcon from 'lucide-static/icons/user-round.svg?raw';
import { controlName } from './control-labels.js';
import { data } from './data/index.js';
import { currentDevice } from './game/input.js';
import { language, t } from './i18n.js';
import { onSettingsChange } from './settings.js';

const formatClock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function createPhone(ui) {
  let shown = '';
  let readingLeft = 0;
  ui.phonePicture.innerHTML = personIcon;
  onSettingsChange(() => (shown = 'old')); // The key may be another one now.

  return {
    // A message just arrived and stays on the screen for a while.
    buzz() {
      readingLeft = data.missions.messages.shownSeconds;
    },
    hide() {
      readingLeft = 0;
    },
    // `read` are the messages of the `caller` so far, the newest last, and `talked`
    // the seconds of a call that was answered.
    update({ ringing, talked, caller, read }, dt) {
      readingLeft = Math.max(0, readingLeft - dt);
      const kind = ringing ? 'call' : talked !== undefined ? 'talk' : readingLeft > 0 ? 'messages' : '';
      const state = kind && [kind, caller, read.length, Math.floor(talked ?? 0), currentDevice(), language].join();
      if (state === shown) return;
      shown = state;
      ui.phone.hidden = !kind;
      if (!kind) return;
      ui.phone.dataset.kind = kind;
      ui.phoneName.textContent = t(caller);
      ui.phoneState.textContent = ringing ? t('isCalling') : kind === 'talk' ? formatClock(talked) : '';
      ui.phoneTexts.replaceChildren(...(kind !== 'messages' ? [] : read.slice(-data.missions.messages.onScreen)).map((text) => Object.assign(document.createElement('li'), { textContent: t(text) })));
      ui.phoneAnswer.hidden = !ringing;
      if (ringing) ui.phoneAnswer.replaceChildren(Object.assign(document.createElement('kbd'), { textContent: controlName('interact', currentDevice()).join('') }), t('answer'));
    },
  };
}
