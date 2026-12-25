// Connects the player's music to the drift effect and keeps the menu in sync.
import { data } from '../data/index.js';
import { formatSeconds, onLanguageChange, t } from '../i18n.js';
import { readNumber, saveValue } from '../storage.js';
import { getAudioContext } from './context.js';
import { createDriftEffect } from './drift-effect.js';
import { NoAudioError, canCaptureTab, captureTab, playFile } from './sources.js';

// `onSource` is called when music is connected or lost.
export function createMusic(ui, onSource) {
  let audio; // Promise of the audio context, created on the first click.
  let effect;
  let source;
  let drift = 0;
  let radio = { radio: 0, volume: 1 };
  let delaySeconds = 0;
  let volume = Math.min(1, Math.max(0, readNumber('music', 1)));
  let status = [];
  const applyRadio = () => effect?.setRadio(radio.radio, radio.volume * volume);

  function getContext() {
    audio ??= (async () => {
      const context = getAudioContext();
      effect = await createDriftEffect(context);
      effect.output.connect(context.destination);
      effect.setDrift(drift);
      applyRadio();
      effect.onReport(showReport);
      return context;
    })();
    return audio;
  }

  const showStatus = () => (ui.status.textContent = t(...status));
  function setStatus(...next) {
    status = next;
    showStatus();
  }
  onLanguageChange(showStatus);

  // Browsers only open their sharing and file windows after a click or a key.
  // A controller button does not count.
  function mayAsk() {
    const allowed = navigator.userActivation?.isActive ?? true;
    if (!allowed) setStatus('needsClick');
    return allowed;
  }

  function showReport(report) {
    delaySeconds = Math.max(0, report.delaySeconds);
    if (ui.menu.hidden) return;
    ui.signal.value = report.inputPeak < data.audio.meter.silencePeak ? 0 : Math.sqrt(report.inputPeak);
    ui.delay.textContent = formatSeconds(delaySeconds);
  }

  function setSource(next) {
    source?.stop();
    source = next;
    source?.node.connect(effect.input);
    effect?.jumpToLive();
    ui.connected.hidden = !source;
    onSource?.();
  }

  async function connectTab() {
    if (!mayAsk()) return;
    try {
      const context = await getContext();
      const next = await captureTab(context, () => {
        if (source !== next) return;
        setSource(undefined);
        setStatus('ended');
      });
      await context.resume();
      setSource(next);
      setStatus(next.suppressed ? 'connectedTab' : 'notSuppressed');
    } catch (error) {
      console.error(error);
      if (error instanceof NoAudioError) setStatus('noAudio');
      else setStatus(error.name === 'NotAllowedError' ? 'cancelled' : 'failed');
    }
  }

  async function connectFile() {
    const [file] = ui.file.files;
    ui.file.value = '';
    if (!file) return;
    try {
      const context = await getContext();
      await context.resume();
      setSource(await playFile(context, file));
      setStatus('connectedFile', { name: file.name });
    } catch (error) {
      console.error(error);
      setStatus('fileError');
    }
  }

  ui.youtube.href = data.audio.links.youtube;
  ui.spotify.href = data.audio.links.spotify;
  ui.connect.disabled = !canCaptureTab();
  ui.connect.addEventListener('click', connectTab);
  ui.chooseFile.addEventListener('click', () => mayAsk() && ui.file.click());
  ui.file.addEventListener('change', connectFile);
  ui.skipDelay.addEventListener('click', () => effect.jumpToLive());
  ui.disconnect.addEventListener('click', () => {
    setSource(undefined);
    setStatus('idle');
  });
  ui.musicVolume.value = volume;
  ui.musicVolume.addEventListener('input', () => {
    volume = ui.musicVolume.valueAsNumber;
    saveValue('music', volume);
    applyRadio();
  });
  setStatus(canCaptureTab() ? 'idle' : 'unsupported');

  return {
    get connected() {
      return Boolean(source);
    },
    get drift() {
      return drift;
    },
    get delaySeconds() {
      return delaySeconds;
    },
    setDrift(value) {
      if (value === drift) return;
      drift = value;
      effect?.setDrift(value);
    },
    // For story scenes. Without a value the music plays normally.
    setRadio(next = { radio: 0, volume: 1 }) {
      if (next.radio === radio.radio && next.volume === radio.volume) return;
      radio = { radio: next.radio, volume: next.volume };
      applyRadio();
    },
    catchUp: () => effect?.jumpToLive(),
    refresh: () => effect?.setDrift(drift),
  };
}
