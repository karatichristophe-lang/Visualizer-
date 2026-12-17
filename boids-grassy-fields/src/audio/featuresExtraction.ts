// extract features
// Meyda guide https://meyda.js.org/guides/online-web-audio

import Meyda from "meyda";

// to figure out a good buffer size
export const BUFFER_SIZE = 1024;

export const HIGH_BAND_START = 17;

/** The latest values. Read it from anywhere, e.g. inside a render loop. */
export const features = {
  running: false,
  // Meyda "loudness": perceptual loudness (Bark bands). 
  loudness: 0,
  // Meyda "spectralCentroid" (Hz): the brightness of the sound.
  spectralCentroid: 0,
  highFreqEnergy: 0,
};

export type Features = typeof features;

let audioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let analyzer: ReturnType<typeof Meyda.createMeydaAnalyzer> | null = null;
const listeners = new Set<(f: Readonly<Features>) => void>();


export function onFeatures(listener: (f: Readonly<Features>) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}


 // Ask the browser to share a screen / window / tab and start measuring its audio.
export async function startFeatureExtraction(): Promise<void> {
  if (features.running) return;

  const options = {
    video: true,
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
    systemAudio: "include",
  };
  const display = await navigator.mediaDevices.getDisplayMedia(options);

  // stops video sharing right away.
  display.getVideoTracks().forEach((track) => track.stop());

  const audioTracks = display.getAudioTracks();
  if (audioTracks.length === 0) {
    display.getTracks().forEach((t) => t.stop());
    throw new Error(
      'The share has no audio. Pick a Chrome tab and tick "Also share tab audio" ' +
        '(on Mac, sharing a whole screen only gives audio on a recent Chrome + macOS).'
    );
  }

  stream = display;
  audioContext = new AudioContext();
  await audioContext.resume();

  // Only the audio goes into the Web Audio graph.
  const source = audioContext.createMediaStreamSource(new MediaStream(audioTracks));

  const sampleRate = audioContext.sampleRate;

  analyzer = Meyda.createMeydaAnalyzer({
    audioContext: audioContext,
    source: source,
    bufferSize: BUFFER_SIZE,
    featureExtractors: ["loudness", "spectralCentroid"],
    callback: (f: { loudness?: { total: number; specific?: ArrayLike<number>}; spectralCentroid?: number }) => {
      features.loudness = f.loudness ? f.loudness.total : 0;

      // the centroid is given in FFT bins; one bin is sampleRate / bufferSize Hz.
      // On silence Meyda returns NaN, here it retuns 0 in that case.
      const bins = f.spectralCentroid;
      features.spectralCentroid =
        bins !== undefined && Number.isFinite(bins) ? (bins * sampleRate) / BUFFER_SIZE : 0;

      let highSum = 0;
      const bands = f.loudness?.specific;
      if (bands) {
        for (let i = HIGH_BAND_START; i < bands.length; i++) {
          highSum += bands[i];
        }
      }
      features.highFreqEnergy = highSum;

      listeners.forEach((listener) => listener(features));
    },
  });
  analyzer.start();
  features.running = true;

  // "Stop sharing"
  audioTracks[0].addEventListener("ended", () => stopFeatureExtraction());
}

// Stop measuring 
export function stopFeatureExtraction(): void {
  analyzer?.stop();
  analyzer = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  void audioContext?.close();
  audioContext = null;
  features.running = false;
  features.loudness = 0;
  features.spectralCentroid = 0;
  features.highFreqEnergy = 0;
  listeners.forEach((listener) => listener(features));
}
