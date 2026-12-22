// chroma (the 12 notes), the dominant note with its hue, and the key

import { binRange, clamp01, rateOf } from "./helpers";

export const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// note to hue: by fifths, so neighbours on the wheel are closely related notes
export const hueOfNote = (note: number): number => ((note * 7) % 12) * 30;
// chromatic version, neighbours on the wheel are semitones:
// export const hueOfNote = (note: number): number => note * 30;

const lowFreq = 127; // C3 and up, below this the bins are too wide to separate the notes
const highFreq = 4066; // up to B7, five whole octaves so every note gets the same share
const clearRatio = 1.8; // the strongest note must beat the average note by this factor, else no clear note (noise gives about 1.3)
const noteSwitch = 1.1; // another note takes over when it is this much stronger than the dominant one
const hueSec = 0.15; // the hue glides to a new note in about this time

const peakDb = 6; // a spectral peak must stand this far above its surroundings to count as a note
const floorBins = 24; // the surroundings are this many bins on each side of the peak
const harmonics = 4; // a peak also supports the notes it could be the 2nd, 3rd and 4th harmonic of
const harmonicDecay = 0.6; // each of those counts this much less than the one before
const tuningSec = 4; // memory of the tuning estimate

const keySec = 12; // memory of the key estimate
const keyEvery = 10; // frames between two key estimates
const keyWarmupSec = 8; // the key confidence grows during this time
const keySwitch = 0.02; // a new key must fit this much better than the current one...
const keyPersistSec = 3; // ...for this long in a row before it takes over
const keyMargin = 0.05; // confidence is full when the key beats the next best by this much
const keyMinFit = 0.4; // below this fit the confidence is zero

// krumhansl-kessler key profiles (index 0 is the tonic), made zero-mean and unit-length
const unit = (profile: number[]): number[] => {
  const mean = profile.reduce((a, b) => a + b, 0) / profile.length;
  const centred = profile.map((x) => x - mean);
  const length = Math.hypot(...centred);
  return centred.map((x) => x / length);
};
const majorProfile = unit([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]);
const minorProfile = unit([6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]);

export const emptyHarmony = () => ({
  chroma: new Float32Array(12), // 0 to 1, strongest note = 1
  dominantNote: -1, // 0 = C ... 11 = B, -1 = no clear note
  hue: 0, // degrees, glides to the hue of the dominant note
  key: -1, // tonic of the key, same numbering as the notes
  minor: false,
  keyConfidence: 0, // 0 to 1
});
export type Harmony = ReturnType<typeof emptyHarmony>;

// call the returned function with the db spectrum of a long fft (analysers.ts)
export function createHarmony(out: Harmony, sampleRate: number, size: number, frameSec: number) {
  const up = rateOf(0.03, frameSec);
  const down = rateOf(0.25, frameSec);
  const hueRate = rateOf(hueSec, frameSec);
  const keyRate = rateOf(keySec, frameSec);
  const tuningRate = rateOf(tuningSec, frameSec);

  const [first, last] = binRange(lowFreq, highFreq, sampleRate, size);
  const raw = new Float32Array(12); // this frame's notes
  const average = new Float32Array(12); // notes averaged over time, sums to 1
  const floorSum = new Float64Array(size / 2 + 1); // running sums of the db spectrum, for the local floor
  let tuningX = 1; // average tuning offset of the peaks, as a point on a circle (a full turn = one semitone)
  let tuningY = 0;
  let tuning = 0; // in semitones, -0.5 to 0.5
  let frames = 0;
  let voiced = 0; // frames with at least one note
  let challenger = -1; // the key that has been better than the current one (tonic + 12 if minor)
  let challengerFrames = 0;

  // the notes of the spectral peaks only, drums and noise are left out
  function addPeaks(spectrumDb: Float32Array): void {
    let sumX = 0;
    let sumY = 0;
    let sumAmp = 0;
    for (let k = first; k < last; k++) {
      const middle = spectrumDb[k];
      if (middle <= spectrumDb[k - 1] || middle < spectrumDb[k + 1]) continue; // not a local maximum
      const from = k - floorBins;
      const to = k + floorBins;
      if (middle < (floorSum[to] - floorSum[from]) / (to - from) + peakDb) continue; // not clearly above its surroundings

      // exact frequency from the three bins around the peak
      const left = spectrumDb[k - 1];
      const right = spectrumDb[k + 1];
      const shift = (0.5 * (left - right)) / (left - 2 * middle + right);
      const midi = 69 + 12 * Math.log2(((k + shift) * sampleRate) / size / 440);
      const amp = Math.pow(10, middle / 20);

      // how far the peak sits from the nearest note, to find the tuning of the music
      const offset = 2 * Math.PI * (midi - Math.round(midi));
      sumX += amp * Math.cos(offset);
      sumY += amp * Math.sin(offset);
      sumAmp += amp;

      // the peak counts for its own note and for the notes it could be a harmonic of
      let weight = 1;
      for (let h = 1; h <= harmonics; h++) {
        const note = Math.round(midi - tuning - 12 * Math.log2(h));
        raw[((note % 12) + 12) % 12] += amp * weight;
        weight *= harmonicDecay;
      }
    }
    if (sumAmp > 0) {
      tuningX += tuningRate * (sumX / sumAmp - tuningX);
      tuningY += tuningRate * (sumY / sumAmp - tuningY);
      tuning = Math.atan2(tuningY, tuningX) / (2 * Math.PI);
    }
  }

  // how well the average fits a key (correlation with the profile starting at the tonic)
  function fit(tonic: number, profile: number[]): number {
    const mean = 1 / 12;
    let dot = 0;
    let norm = 0;
    for (let i = 0; i < 12; i++) {
      const x = average[(tonic + i) % 12] - mean;
      dot += x * profile[i];
      norm += x * x;
    }
    return norm > 0 ? dot / Math.sqrt(norm) : 0;
  }

  function estimateKey(): void {
    const fits = new Float32Array(24); // 0 to 11 major, 12 to 23 minor
    let best = 0;
    for (let i = 0; i < 24; i++) {
      fits[i] = fit(i % 12, i < 12 ? majorProfile : minorProfile);
      if (fits[i] > fits[best]) best = i;
    }
    let key = out.key < 0 ? best : out.key + (out.minor ? 12 : 0);

    // a new key takes over only after it has been clearly better for a few seconds
    if (best !== key && fits[best] > fits[key] + keySwitch) {
      challengerFrames = challenger === best ? challengerFrames + keyEvery : keyEvery;
      challenger = best;
      if (challengerFrames * frameSec >= keyPersistSec) key = best;
    } else challenger = -1;
    out.key = key % 12;
    out.minor = key >= 12;

    // confidence: a good fit, clearly better than any other key, from enough music
    let second = -1;
    for (let i = 0; i < 24; i++) if (i !== key && fits[i] > second) second = fits[i];
    out.keyConfidence =
      clamp01((fits[key] - keyMinFit) / 0.4) * clamp01((fits[key] - second) / keyMargin) * clamp01((voiced * frameSec) / keyWarmupSec);
  }

  return (spectrumDb: Float32Array): void => {
    // notes of this frame
    for (let k = 0; k < size / 2; k++) floorSum[k + 1] = floorSum[k] + spectrumDb[k];
    raw.fill(0);
    addPeaks(spectrumDb);
    let total = 0;
    let top = 0;
    for (let n = 0; n < 12; n++) {
      total += raw[n];
      top = Math.max(top, raw[n]);
    }
    const clear = total > 1e-7 && top > (clearRatio * total) / 12;

    // chroma, smoothed
    for (let n = 0; n < 12; n++) {
      const target = clear ? raw[n] / top : 0;
      out.chroma[n] += (target > out.chroma[n] ? up : down) * (target - out.chroma[n]);
    }

    // dominant note, it only changes when another note is clearly stronger
    let strongest = 0;
    for (let n = 1; n < 12; n++) if (out.chroma[n] > out.chroma[strongest]) strongest = n;
    const current = out.dominantNote;
    if (!clear) out.dominantNote = -1;
    else if (current < 0 || out.chroma[strongest] > out.chroma[current] * noteSwitch) out.dominantNote = strongest;

    // hue, glides the short way round the wheel
    if (out.dominantNote >= 0) {
      const delta = ((hueOfNote(out.dominantNote) - out.hue + 540) % 360) - 180;
      out.hue = (out.hue + delta * hueRate + 360) % 360;
    }

    // key, from every frame that has notes (not only the clear ones), averaged over the last seconds
    if (total > 1e-7) {
      voiced++;
      const rate = Math.max(keyRate, 1 / voiced); // a plain average until the memory is full
      for (let n = 0; n < 12; n++) average[n] += rate * (raw[n] / total - average[n]);
    }
    if (++frames % keyEvery === 0 && voiced > 0) estimateKey();
  };
}