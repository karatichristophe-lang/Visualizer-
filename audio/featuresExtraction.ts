// extract features from the shared audio (from audioSource.ts) with meyda
// meyda guide https://meyda.js.org/guides/online-web-audio

import Meyda from "meyda";
import type { MeydaFeaturesObject } from "meyda";
import { createOnsetsDetector } from "./onsetsDetector";
import { captureScreenAudio, type ScreenAudio } from "./audioSource";
import { createAnalysers, harmonySize, stereoSize } from "./analysers";
import { createBands, emptyBands } from "./bands";
import { createHarmony, emptyHarmony } from "./harmony";
import { createRhythm, emptyRhythm } from "./rhythm";
import { createDynamics, emptyDynamics } from "./dynamics";
import { createStereo, emptyStereo } from "./stereo";

// at 44.1 kHz, 1024 samples is about 23 ms, so roughly 43 analysis frames per second
export const bufferSize = 1024;

// default values
const initialFeatures = {
  running: false,
  loudness: 0,
  spectralCentroid: 0, // hz
  onset: false,
  onsetStrength: 0,
  onsetThreshold: 0, // the strength an onset has to beat, it follows the music
  onsetCount: 0,
  sampleRate: 0, // hz, set when the audio starts
  waveform: new Float32Array(bufferSize),
  spectrum: new Float32Array(bufferSize / 2),
  bands: emptyBands(), // bass, mid, treble levels and their onsets
  harmony: emptyHarmony(), // chroma, dominant note and hue, key
  rhythm: emptyRhythm(), // bpm and beat
  dynamics: emptyDynamics(), // intensity and build
  stereo: emptyStereo(), // position of each band, width
};
export const features = structuredClone(initialFeatures);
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

// back to the default values, as new objects so nothing is shared with the defaults
function resetFeatures(): void {
  Object.assign(features, structuredClone(initialFeatures));
}

// handling invalid feature values
function finiteOrZero(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? value : 0;
}

// processing each Meyda frame
function makeFrameHandler(sampleRate: number, readAnalysers: ReturnType<typeof createAnalysers>) {
  const frameSec = bufferSize / sampleRate;
  const detector = createOnsetsDetector(sampleRate, bufferSize);
  const bands = createBands(features.bands, sampleRate, bufferSize);
  const harmony = createHarmony(features.harmony, sampleRate, harmonySize, frameSec);
  const rhythm = createRhythm(features.rhythm, 1 / frameSec);
  const dynamics = createDynamics(features.dynamics, frameSec);
  const stereo = createStereo(features.stereo, sampleRate, stereoSize, frameSec);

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
    features.onsetThreshold = frame.amplitudeSpectrum ? finiteOrZero(detector.threshold) : 0;
    if (features.onset) features.onsetCount++;

    // bass, mid, treble and their onsets:
    if (frame.amplitudeSpectrum) bands(frame.amplitudeSpectrum);
    // tempo and beat:
    rhythm(features.onsetStrength);
    // intensity and build:
    dynamics(features.loudness);
    // notes, key and stereo, from the extra analysers:
    const channels = readAnalysers();
    harmony(channels.monoDb);
    stereo(channels);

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
    resetFeatures();
    features.sampleRate = screen.audioContext.sampleRate;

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
      callback: makeFrameHandler(screen.audioContext.sampleRate, createAnalysers(screen.audioContext, screen.source)),
    });
    analyzer.start();

    features.running = true;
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
  resetFeatures();
  notify();
}