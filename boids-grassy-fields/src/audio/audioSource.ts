// setting up the audio source for the visualiser
// in this case the screen sharing audio

export type ScreenAudio = {
  audioContext: AudioContext;
  source: MediaStreamAudioSourceNode;
  stop: () => void;
};

export async function captureScreenAudio(onEnded: () => void): Promise<ScreenAudio> {
  // raw audio, no browser processing (systemAudio is missing from the dom types, so it lives in a variable)
  const options = {
    video: true,
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    systemAudio: "include",
  };
  const display = await navigator.mediaDevices.getDisplayMedia(options);
  const stopTracks = () => display.getTracks().forEach((track) => track.stop());

  // only the audio is used
  display.getVideoTracks().forEach((track) => track.stop());

  const audioTracks = display.getAudioTracks();
  if (audioTracks.length === 0) {
    stopTracks();
    throw new Error(
      'The share has no audio. Pick a Chrome tab and tick "Also share tab audio" ' +
        "(on Mac, sharing a whole screen only gives audio on a recent Chrome + macOS)."
    );
  }

  // only the audio goes into the web audio graph, and the source is never sent to the speakers
  try {
    const audioContext = new AudioContext();
    await audioContext.resume();
    const source = audioContext.createMediaStreamSource(new MediaStream(audioTracks));

    // "stop sharing" button of the browser
    audioTracks[0].addEventListener("ended", onEnded);

    return {
      audioContext,
      source,
      stop: () => {
        stopTracks();
        void audioContext.close();
      },
    };
  } catch (error) {
    stopTracks();
    throw error;
  }
}