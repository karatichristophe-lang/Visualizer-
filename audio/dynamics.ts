// intensity and build: the loudness of the last seconds compared with the song so far

import { clamp01, rateOf } from "./helpers";

const fastSec = 1.5; // the current level
const slowSec = 6; // the level a few seconds ago, to see if it rises or falls
const memorySec = 60; // "the song so far"
const warmupSec = 3; // the statistics start after this, so the first seconds do not count
const silence = 0.02; // below this fraction of the recent peak the music has stopped

export const emptyDynamics = () => ({
  intensity: 0, // 0 to 1, 0.5 = typical for this song
  build: 0, // -1 to 1, positive while the music builds up, negative while it calms down
});
export type Dynamics = ReturnType<typeof emptyDynamics>;

// call the returned function once per frame with the loudness
export function createDynamics(out: Dynamics, frameSec: number) {
  const fastRate = rateOf(fastSec, frameSec);
  const slowRate = rateOf(slowSec, frameSec);
  const memoryRate = rateOf(memorySec, frameSec);
  const peakFall = Math.exp(-frameSec / memorySec);
  let fast = 0;
  let slow = 0;
  let mean = 0;
  let variance = 0;
  let peak = 0;
  let frames = 0;
  let learned = 0;

  return (loudness: number): void => {
    const warm = frames++ * frameSec < warmupSec;
    fast += fastRate * (loudness - fast);
    slow = warm ? fast : slow + slowRate * (loudness - slow);
    peak = Math.max(fast, peak * peakFall);

    // mean and spread of the current level over the song so far
    const rate = warm ? 1 : Math.max(memoryRate, 1 / ++learned); // a plain average until the memory is full
    const delta = fast - mean;
    mean += rate * delta;
    variance = (1 - rate) * (variance + rate * delta * delta);
    const spread = Math.max(Math.sqrt(variance), 0.1 * mean, 1e-3);

    out.intensity = fast > silence * peak ? clamp01(0.5 + (fast - mean) / (4 * spread)) : 0;
    out.build = Math.max(-1, Math.min(1, (fast - slow) / (2 * spread)));
  };
}