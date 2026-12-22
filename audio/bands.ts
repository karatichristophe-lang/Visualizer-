// bass, mid and treble levels (0 to 1) and the onsets inside each of the three bands

import { createOnsetsDetector } from "./onsetsDetector";
import { bandRanges, binRange, clamp01, createSmoother } from "./helpers";

const rangeDb = 40; // a band reads 0 when it is this far below its recent peak
const peakFallDb = 2; // the recent peak falls by this much per second
const floorDb = -60; // anything quieter counts as silence
const onsetOf = { bass: "bassOnset", mid: "midOnset", treble: "trebleOnset" } as const;

export const emptyBands = () => ({ bass: 0, mid: 0, treble: 0, bassOnset: false, midOnset: false, trebleOnset: false });
export type Bands = ReturnType<typeof emptyBands>;

// call the returned function with every meyda amplitudeSpectrum
export function createBands(out: Bands, sampleRate: number, bufferSize: number) {
  const frameSec = bufferSize / sampleRate;
  const scale = 4 / bufferSize; // a full-scale sine peaks at bufferSize / 4

  const bands = (Object.keys(bandRanges) as (keyof typeof bandRanges)[]).map((name) => {
    const [low, high] = bandRanges[name];
    const [first, last] = binRange(low, high, sampleRate, bufferSize);
    const onsets = createOnsetsDetector(sampleRate, bufferSize, low, high);
    return { name, first, last, onsets, peak: floorDb, smooth: createSmoother(0.02, 0.15, frameSec) };
  });

  return (spectrum: Float32Array): void => {
    for (const band of bands) {
      // level: band power in db, relative to the recent peak of the same band
      let power = 0;
      for (let k = band.first; k < band.last; k++) power += spectrum[k] * spectrum[k];
      const db = 10 * Math.log10(power * scale * scale + 1e-12);
      band.peak = Math.max(db, band.peak - peakFallDb * frameSec, floorDb);
      out[band.name] = band.smooth(clamp01(1 - (band.peak - db) / rangeDb));

      // onset
      out[onsetOf[band.name]] = band.onsets.update(spectrum);
    }
  };
}