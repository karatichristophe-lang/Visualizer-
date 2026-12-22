// helpers shared by the analysis modules

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

// the three bands used by the levels, the onsets and the stereo position (hz)
export const bandRanges = { bass: [30, 250], mid: [250, 2000], treble: [2000, 16000] } as const;

// frequency range to fft bins (bin 0 is dc, so it is skipped)
export function binRange(low: number, high: number, sampleRate: number, size: number): [number, number] {
  return [Math.max(1, Math.round((low * size) / sampleRate)), Math.min(size / 2, Math.round((high * size) / sampleRate))];
}

// per-frame smoothing rate for a time constant in seconds
export const rateOf = (seconds: number, frameSec: number): number => 1 - Math.exp(-frameSec / seconds);

// one-pole smoother with separate attack and release times
export function createSmoother(attackSec: number, releaseSec: number, frameSec: number) {
  const up = rateOf(attackSec, frameSec);
  const down = rateOf(releaseSec, frameSec);
  let value = 0;
  return (target: number): number => (value += (target > value ? up : down) * (target - value));
}