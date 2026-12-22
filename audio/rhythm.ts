// tempo (bpm) and beat, from the onset strength of the last seconds

import { clamp01 } from "./helpers";

const minBpm = 60;
const maxBpm = 180;
const stepBpm = 0.25;
const historySec = 8; // the tempo is estimated from this much past
const updateSec = 0.5; // time between two estimates
const startSec = 2; // no estimate before this much audio
const priorBpm = 120; // tempos near this are preferred, which avoids double and half tempo
const priorOctaves = 1;
const combTerms = 4; // the onsets repeat after 1, 2, 3 and 4 beats
const halveAbove = 140; // only tempos above this can be halved
const alternation = 0.35; // if every second hit is this much weaker, the beat is half the tempo
const alternationKept = 0.25; // once halved, the tempo stays halved down to this
const fasterShare = 0.85; // a tempo 3:2 faster wins if it scores at least this share of the best one
const stickyMargin = 0.1; // a new tempo must score this much more than the current one to replace it
const stickyRelated = 0.3; // the same, for tempos that are 3:2, 2:3, 4:3 or 3:4 of the current one (easy to confuse)
const estimatesKept = 5; // the bpm is the median of the last estimates
const minConfidence = 0.2; // below this there are no beats
const correction = 0.5; // how much of the phase error is corrected at every estimate
const pulseDecay = 5; // the pulse falls like exp(-pulseDecay * phase)

export const emptyRhythm = () => ({
  bpm: 0, // 0 until there is something to measure
  bpmConfidence: 0, // 0 to 1, near 1 for a steady tempo
  beat: false, // true on the frame of a beat
  beatPhase: 0, // 0 at a beat, rising to 1 at the next one
  pulse: 0, // 1 at a beat, falling until the next one
});
export type Rhythm = ReturnType<typeof emptyRhythm>;

// call the returned function once per frame with the onset strength
export function createRhythm(out: Rhythm, frameRate: number) {
  const size = Math.round(historySec * frameRate);
  const history = new Float32Array(size);
  const centred = new Float32Array(size);
  const estimates: number[] = [];
  const updateEvery = Math.round(updateSec * frameRate);
  let frame = 0;
  let phase = 0;
  let period = 0; // frames per beat
  let locked = false; // the phase has been measured once
  let sinceBeat = 0; // frames since the last beat
  let chosen = 0; // the last tempo picked, before any halving

  // a series at a fractional position, between two frames
  function at(series: Float32Array, x: number): number {
    const i = Math.min(Math.floor(x), size - 2);
    return series[i] + (series[i + 1] - series[i]) * (x - i);
  }

  // how much the history repeats itself after lag frames (autocorrelation, 1 = identical)
  function repeats(lag: number): number {
    let sum = 0;
    let energy = 0;
    for (let t = Math.ceil(lag); t < size; t++) {
      sum += centred[t] * at(centred, t - lag);
      energy += centred[t] * centred[t];
    }
    return energy > 0 ? sum / energy : 0;
  }

  // offset in frames before now where the onsets of the last beats add up the most
  function bestOffset(spacing: number): number {
    let best = { offset: 0, sum: -Infinity };
    for (let offset = 0; offset < spacing; offset += 0.25) {
      let sum = 0;
      for (let x = size - 1 - offset; x >= 0; x -= spacing) sum += at(centred, x);
      if (sum > best.sum) best = { offset, sum };
    }
    return best.offset;
  }

  // true if every second hit is clearly weaker, which means the real beat is twice as slow
  function alternates(bpm: number, limit: number): boolean {
    const spacing = (60 * frameRate) / bpm;
    const sums = [0, 0];
    let count = 0;
    for (let x = size - 1 - bestOffset(spacing); x >= 0; x -= spacing) sums[count++ % 2] += at(history, x);
    const strong = Math.max(...sums);
    return strong > 0 && (strong - Math.min(...sums)) / strong > limit;
  }

  // tempo: the lag where the onsets repeat, the multiples of the lag sharpen the peak
  function estimateTempo(): void {
    const mean = history.reduce((a, b) => a + b, 0) / size;
    for (let i = 0; i < size; i++) centred[i] = history[i] - mean;

    const scores: { bpm: number; score: number }[] = [];
    let best = { bpm: 0, score: 0 };
    let current = { bpm: 0, score: 0 }; // the best score close to the tempo picked last time
    for (let bpm = minBpm; bpm <= maxBpm; bpm += stepBpm) {
      const lag = (60 * frameRate) / bpm;
      const prior = Math.exp(-0.5 * (Math.log2(bpm / priorBpm) / priorOctaves) ** 2);
      let comb = 0;
      for (let k = 1; k <= combTerms; k++) comb += Math.max(0, repeats(k * lag)) / k;
      const score = comb * prior;
      scores.push({ bpm, score });
      if (score > best.score) best = { bpm, score };
      if (chosen > 0 && Math.abs(bpm / chosen - 1) < 0.02 && score > current.score) current = { bpm, score };
    }

    // accents every 1.5 beats (syncopated bass) can score as well as the beat itself: take the faster tempo
    if (best.bpm > 0 && best.bpm * 1.5 <= maxBpm) {
      const faster = scores.filter((x) => Math.abs(x.bpm / (best.bpm * 1.5) - 1) < 0.015).reduce((a, b) => (b.score > a.score ? b : a));
      if (faster.score >= fasterShare * best.score) best = faster;
    }

    // once the history is full, keep the current tempo unless another one is clearly better
    if (current.bpm > 0 && frame >= size && Math.abs(best.bpm / chosen - 1) >= 0.02) {
      const ratio = best.bpm / chosen;
      const related = [3 / 2, 2 / 3, 4 / 3, 3 / 4].some((r) => Math.abs(ratio / r - 1) < 0.03);
      if (best.score < current.score * (1 + (related ? stickyRelated : stickyMargin))) best = current;
    }

    // nothing to measure (silence)
    if (best.bpm === 0) {
      estimates.length = 0;
      Object.assign(out, { bpm: 0, bpmConfidence: 0 });
      period = 0;
      chosen = 0;
      return;
    }
    chosen = best.bpm;

    const halved = Math.abs(out.bpm - best.bpm / 2) < 0.03 * out.bpm;
    if (best.bpm > halveAbove && best.bpm / 2 >= minBpm && alternates(best.bpm, halved ? alternationKept : alternation)) best.bpm /= 2;
    estimates.push(best.bpm);
    if (estimates.length > estimatesKept) estimates.shift();
    const sorted = [...estimates].sort((a, b) => a - b);
    out.bpm = sorted[Math.floor(sorted.length / 2)];
    const agreeing = estimates.filter((bpm) => Math.abs(bpm - out.bpm) < 0.03 * out.bpm).length;
    out.bpmConfidence = clamp01((repeats((60 * frameRate) / out.bpm) - 0.1) / 0.4) * (agreeing / estimatesKept);
    period = (60 * frameRate) / out.bpm;
  }

  return (strength: number): void => {
    history.copyWithin(0, 1);
    history[size - 1] = strength;
    out.beat = false;
    frame++;
    sinceBeat++;

    // tempo and phase estimate
    if (frame >= startSec * frameRate && frame % updateEvery === 0) {
      estimateTempo();
      if (out.bpmConfidence >= minConfidence) {
        const measured = bestOffset(period) / period;
        const error = ((measured - phase + 1.5) % 1) - 0.5;
        phase = locked ? phase + correction * error : measured;
        locked = true;
        if (phase >= 1) {
          phase -= 1;
          out.beat = true;
        } else if (phase < 0) phase += 1;
      }
    }

    // the beat clock runs on between the estimates
    if (period > 0) {
      phase += 1 / period;
      if (phase >= 1) {
        phase -= 1;
        out.beat = out.bpmConfidence >= minConfidence;
      }
    }

    // never two beats closer than half a beat
    if (out.beat && sinceBeat < period / 2) out.beat = false;
    if (out.beat) sinceBeat = 0;
    out.beatPhase = phase;
    out.pulse = Math.exp(-pulseDecay * phase);
  };
}