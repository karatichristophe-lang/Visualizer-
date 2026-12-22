// detection of onsets using meyda's amplitudeSPectrum function

// settings
const logGamma = 1000; // log compression, higher = quiet sounds count more
const thresholdK = 4; // threshold = mean + thresholdK * deviation, lower = more onsets
const minRatio = 2; // an onset must also be this many times the recent mean
const minStrength = 0.01; // floor, so near-silence never triggers
const minGapSec = 0.1; // no second onset within this time
const memorySec = 0.4; // how fast the recent mean and deviation adapt
const warmupSec = 0.75; // ignore the first moments while the statistics settle
const bandsPerOctave = 6;
const minFreq = 40;
const maxFreq = 16000;

// first bin of each log-spaced band: band i covers bins edges[i] to edges[i + 1] - 1
function makeBandEdges(sampleRate: number, bufferSize: number, lowFreq: number, highFreq: number): number[] {
  const binHz = sampleRate / bufferSize;
  const lastBin = bufferSize / 2;
  const topFreq = Math.min(highFreq, sampleRate / 2);
  const edges = [Math.max(1, Math.round(lowFreq / binHz))]; // bin 0 is dc, skipped
  for (let f = lowFreq; ; ) {
    f *= Math.pow(2, 1 / bandsPerOctave);
    const bin = Math.max(edges[edges.length - 1] + 1, Math.round(f / binHz));
    if (f > topFreq || bin >= lastBin) break;
    edges.push(bin);
  }
  edges.push(Math.min(lastBin, Math.max(edges[edges.length - 1] + 1, Math.round(topFreq / binHz))));
  return edges;
}

// one detector per audio source: call update() with every meyda amplitudeSpectrum
// lowFreq and highFreq limit it to a frequency range, for example the bass only
export function createOnsetsDetector(sampleRate: number, bufferSize: number, lowFreq = minFreq, highFreq = maxFreq) {
  const edges = makeBandEdges(sampleRate, bufferSize, lowFreq, highFreq);
  const bandCount = edges.length - 1;
  const frameSec = bufferSize / sampleRate;
  const memory = 1 - Math.exp(-frameSec / memorySec);
  const scale = 4 / bufferSize; // hann window: a full-scale sine peaks at bufferSize / 4

  let previous: Float32Array | null = null;
  let mean = 0;
  let deviation = 0;
  let time = 0;
  let lastOnset = -Infinity;
  let strength = 0;
  let threshold = 0;

  // returns true if this frame is an onset
  function update(spectrum: Float32Array): boolean {
    // band magnitudes, so a kick counts as much as a hi-hat
    const bands = new Float32Array(bandCount);
    for (let b = 0; b < bandCount; b++) {
      let sum = 0;
      for (let k = edges[b]; k < edges[b + 1]; k++) sum += spectrum[k] * spectrum[k];
      bands[b] = Math.sqrt(sum) * scale;
    }

    // onset strength: average increase of the log-compressed bands since the last frame
    strength = 0;
    if (previous) {
      for (let b = 0; b < bandCount; b++) {
        const diff = Math.log1p(logGamma * bands[b]) - Math.log1p(logGamma * previous[b]);
        if (diff > 0) strength += diff;
      }
      strength /= bandCount;
    }
    previous = bands;

    // adaptive threshold, follows the song so it works for loud and quiet music
    time += frameSec;
    threshold = Math.max(mean + thresholdK * deviation, mean * minRatio, minStrength);
    const isOnset = time > warmupSec && strength > threshold && time - lastOnset > minGapSec;
    if (isOnset) lastOnset = time;

    // statistics, updated after the decision so a hit does not hide itself
    mean += memory * (strength - mean);
    deviation += memory * (Math.abs(strength - mean) - deviation);
    return isOnset;
  }

  // forget the past, call when a new source starts
  function reset(): void {
    previous = null;
    mean = deviation = time = strength = threshold = 0;
    lastOnset = -Infinity;
  }

  return {
    update,
    reset,
    get strength() {
      return strength;
    },
    get threshold() {
      return threshold;
    },
  };
}