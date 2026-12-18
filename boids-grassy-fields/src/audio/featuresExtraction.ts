// extract features
// Meyda guide https://meyda.js.org/guides/online-web-audio

import Meyda from "meyda";

export const BUFFER_SIZE = 512; // ~10.6 ms at 48 kHz for tighter kick/hi-hat transients
export const KICK_LOWPASS_HZ = 250;
export const HIHAT_HIGHPASS_HZ = 7000;

export const features = {
  running: false,
  loudness: 0,         // Overall Bark loudness (starling speed multiplier)
  spectralCentroid: 0, // Brightness (Hz)
  spectralFlatness: 0, // High-branch flatness (0..1)
  zcr: 0,              // High-branch zero-crossing rate
  lowFreqEnergy: 0,    // Linear RMS after 110 Hz low-pass (kicks)
  highFreqEnergy: 0,   // Linear RMS after 7000 Hz high-pass (hi-hats)
};

export type Features = typeof features;

let audioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let mainAnalyzer: ReturnType<typeof Meyda.createMeydaAnalyzer> | null = null;
let lowAnalyzer: ReturnType<typeof Meyda.createMeydaAnalyzer> | null = null;
let highAnalyzer: ReturnType<typeof Meyda.createMeydaAnalyzer> | null = null;
const listeners = new Set<(f: Readonly<Features>) => void>();

export function onFeatures(listener: (f: Readonly<Features>) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitFeatures() {
  listeners.forEach((listener) => listener(features));
}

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

  const source = audioContext.createMediaStreamSource(new MediaStream(audioTracks));
  const sampleRate = audioContext.sampleRate;

  // Kick branch: 110 Hz low-pass (unconnected from destination so playback stays untouched)
  const lowpass = audioContext.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = KICK_LOWPASS_HZ;
  lowpass.Q.value = 1.0;
  source.connect(lowpass);

  // Hi-hat branch: 7000 Hz high-pass
  const highpass = audioContext.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = HIHAT_HIGHPASS_HZ;
  highpass.Q.value = 0.7;
  source.connect(highpass);

  mainAnalyzer = Meyda.createMeydaAnalyzer({
    audioContext,
    source,
    bufferSize: BUFFER_SIZE,
    featureExtractors: ["loudness", "spectralCentroid"],
    callback: (f: { loudness?: { total: number }; spectralCentroid?: number }) => {
      features.loudness = f.loudness ? f.loudness.total : 0;
      const bins = f.spectralCentroid;
      features.spectralCentroid =
        bins !== undefined && Number.isFinite(bins) ? (bins * sampleRate) / BUFFER_SIZE : 0;
      emitFeatures();
    },
  });

  lowAnalyzer = Meyda.createMeydaAnalyzer({
    audioContext,
    source: lowpass,
    bufferSize: BUFFER_SIZE,
    featureExtractors: ["rms"],
    callback: (f: { rms?: number }) => {
      features.lowFreqEnergy = typeof f.rms === "number" && Number.isFinite(f.rms) ? f.rms : 0;
      emitFeatures();
    },
  });

  highAnalyzer = Meyda.createMeydaAnalyzer({
    audioContext,
    source: highpass,
    bufferSize: BUFFER_SIZE,
    featureExtractors: ["rms", "spectralFlatness", "zcr"],
    callback: (f: { rms?: number; spectralFlatness?: number; zcr?: number }) => {
      features.highFreqEnergy = typeof f.rms === "number" && Number.isFinite(f.rms) ? f.rms : 0;
      features.spectralFlatness =
        typeof f.spectralFlatness === "number" && Number.isFinite(f.spectralFlatness)
          ? f.spectralFlatness
          : 0;
      features.zcr = typeof f.zcr === "number" && Number.isFinite(f.zcr) ? f.zcr : 0;
      emitFeatures();
    },
  });

  mainAnalyzer.start();
  lowAnalyzer.start();
  highAnalyzer.start();
  features.running = true;

  audioTracks[0].addEventListener("ended", () => stopFeatureExtraction());
}

export function stopFeatureExtraction(): void {
  mainAnalyzer?.stop();
  lowAnalyzer?.stop();
  highAnalyzer?.stop();
  mainAnalyzer = null;
  lowAnalyzer = null;
  highAnalyzer = null;

  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  void audioContext?.close();
  audioContext = null;

  features.running = false;
  features.loudness = 0;
  features.spectralCentroid = 0;
  features.spectralFlatness = 0;
  features.zcr = 0;
  features.lowFreqEnergy = 0;
  features.highFreqEnergy = 0;
  emitFeatures();
}