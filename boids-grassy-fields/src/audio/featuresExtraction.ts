// extract features
// Meyda guide https://meyda.js.org/guides/online-web-audio

import Meyda from "meyda";
import { createOnsetsDetector } from "./onsetsDetector";

// to figure out a good buffer size
// at 44.1 kHz, 1024 samples is about 23 ms, so we get roughly 43 analysis frames per second.
export const BUFFER_SIZE = 1024; 

// The latest values
export const features = {
  running: false,
  loudness: 0, 
  spectralCentroid: 0, 
  //onsets
  onset: false,
  onsetStrength: 0,
  onsetCount: 0,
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

  //onsets
  const detector = createOnsetsDetector(sampleRate, BUFFER_SIZE);
  detector.reset();
  features.onsetCount = 0;

  // meyda analyser computing the features
  analyzer = Meyda.createMeydaAnalyzer({
    audioContext: audioContext,
    source: source,
    bufferSize: BUFFER_SIZE,
    featureExtractors: ["loudness", "spectralCentroid", "amplitudeSpectrum"],
    callback: (f: {
      loudness?: { total: number };
      spectralCentroid?: number;
      amplitudeSpectrum?: Float32Array;
    }) => {
      features.loudness = f.loudness ? f.loudness.total : 0;

      const bins = f.spectralCentroid;
      features.spectralCentroid =
        bins !== undefined && Number.isFinite(bins)
          ? (bins * sampleRate) / BUFFER_SIZE
          : 0;


      if (f.amplitudeSpectrum) {
        features.onset = detector.update(f.amplitudeSpectrum);
        features.onsetStrength = Number.isFinite(detector.strength)
          ? detector.strength
          : 0;

        if (features.onset) {
          features.onsetCount++;
        }
      }
      else {
        features.onset = false;
        features.onsetStrength = 0;
      }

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
  features.onset = false;
  features.onsetStrength = 0;
  features.onsetCount = 0;
  listeners.forEach((listener) => listener(features));
}
