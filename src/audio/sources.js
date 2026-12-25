// Each source returns { node, stop } plus its own details.
export const canCaptureTab = () => Boolean(navigator.mediaDevices?.getDisplayMedia);

export class NoAudioError extends Error {}

export async function captureTab(context, onEnded) {
  const controller = 'CaptureController' in window ? new CaptureController() : undefined;
  try {
    // Set up front: after sharing starts the browser only accepts this for a moment.
    controller?.setFocusBehavior('no-focus-change');
  } catch (error) {
    console.warn('Could not keep focus on the game tab', error);
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    ...(controller && { controller }),
    // Chrome requires video for tab sharing. It is never shown, so keep it cheap.
    video: { displaySurface: 'browser', frameRate: 1 },
    audio: {
      suppressLocalAudioPlayback: true,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
    selfBrowserSurface: 'exclude',
    monitorTypeSurfaces: 'exclude',
    systemAudio: 'exclude',
  });
  const [track] = stream.getAudioTracks();
  const stopTracks = () => stream.getTracks().forEach((item) => item.stop());
  if (!track) {
    stopTracks();
    throw new NoAudioError();
  }
  const settings = track.getSettings();
  console.info('Captured audio settings', settings);

  // Fires when the user ends sharing, not when we call stop().
  track.addEventListener('ended', onEnded);
  const node = new MediaStreamAudioSourceNode(context, { mediaStream: stream });
  return {
    node,
    suppressed: settings.suppressLocalAudioPlayback === true,
    stop() {
      node.disconnect();
      stopTracks();
    },
  };
}

export async function playFile(context, file) {
  const url = URL.createObjectURL(file);
  const element = new Audio(url);
  element.loop = true;
  // Created before playback so the unprocessed sound never reaches the speakers.
  const node = new MediaElementAudioSourceNode(context, { mediaElement: element });
  try {
    await element.play();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return {
    node,
    stop() {
      element.pause();
      node.disconnect();
      URL.revokeObjectURL(url);
    },
  };
}
