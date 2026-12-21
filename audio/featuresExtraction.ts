// extract features from the shared audio (from audioSource.ts) with meyda
// meyda guide https://meyda.js.org/guides/online-web-audio

import Meyda from "meyda";
import type { MeydaFeaturesObject } from "meyda";
import { createOnsetsDetector } from "./onsetsDetector";
import { captureScreenAudio, type ScreenAudio } from "./audioSource";

// at 44.1 kHz, 1024 samples is about 23 ms, so roughly 43 analysis frames per second
export const bufferSize = 1024;

// default values
const initialFeatures = {
  running: false,
  loudness: 0,
  spectralCentroid: 0, // hz
  onset: false,
  onsetStrength: 0,
  onsetCount: 0,
  waveform: new Float32Array(bufferSize),
  spectrum: new Float32Array(bufferSize / 2),
};
export const features = { ...initialFeatures };
export type Features = typeof features;

// state of the current session
let screen: ScreenAudio | null = null; // stores the captured audio 
let analyzer: ReturnType<typeof Meyda.createMeydaAnalyzer> | null = null; // stores Meyda’s running analyzer
let starting = false; // prevents two audio-sharing requests from starting together
const listeners = new Set<(f: Readonly<Features>) => void>(); 

// feature updates
export function onFeatures(listener: (f: Readonly<Features>) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  listeners.forEach((listener) => listener(features));
}

// handling invalid feature values
function finiteOrZero(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? value : 0;
}

// processing each Meyda frame
function makeFrameHandler(sampleRate: number) {
  const detector = createOnsetsDetector(sampleRate, bufferSize);

  return (frame: Partial<MeydaFeaturesObject>) => {
    //loudness:
    features.loudness = finiteOrZero(frame.loudness?.total);
    // spectral centroid:
    features.spectralCentroid = (finiteOrZero(frame.spectralCentroid) * sampleRate) / bufferSize;
    // waveform and spectrogram data:
    if (frame.buffer) {features.waveform.set(frame.buffer);}
    if (frame.amplitudeSpectrum) {features.spectrum.set(frame.amplitudeSpectrum);}
    // onsets:
    features.onset = frame.amplitudeSpectrum ? detector.update(frame.amplitudeSpectrum): false;
    features.onsetStrength = frame.amplitudeSpectrum ? finiteOrZero(detector.strength) : 0;
    if (features.onset) features.onsetCount++;

    // notify listeners of the updated features:
    notify();
  };
}

// starting audio extraction
export async function startFeatureExtraction(): Promise<void> {
  if (features.running || starting) return;
  starting = true;

  try {
    screen = await captureScreenAudio(stopFeatureExtraction);

    analyzer = Meyda.createMeydaAnalyzer({
      audioContext: screen.audioContext,
      source: screen.source,
      bufferSize,
      featureExtractors: [
        "loudness",
        "spectralCentroid",
        "amplitudeSpectrum",
        "buffer"
      ],
      callback: makeFrameHandler(screen.audioContext.sampleRate),
    });
    analyzer.start();

    Object.assign(features, initialFeatures, { running: true });
  } catch (error) {
    screen?.stop();
    screen = null;
    throw error;
  } finally {
    starting = false;
  }
}

// stopping extrcation and resetting features
export function stopFeatureExtraction(): void {
  analyzer?.stop();
  analyzer = null;
  screen?.stop();
  screen = null;
  Object.assign(features, initialFeatures);
  features.waveform.fill(0);
  features.spectrum.fill(0);
  notify();
}