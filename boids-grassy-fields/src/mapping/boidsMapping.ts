// Mapping of audio features (centroid -> vivid mood palette, loudness -> shade)

import type { Application } from "pixi.js";
import { features, startFeatureExtraction, stopFeatureExtraction } from "../audio/featuresExtraction";

// --- 1. Smoothing speeds (ms) ---
const LOUDNESS_RISE_MS = 200; // Shade brightens smoothly on swells (~0.2s)
const LOUDNESS_FALL_MS = 700; // Shade darkens gently when music drops (~0.7s)
const CENTROID_TAU_MS = 900;  // Faster color drift (~0.9s) so section changes clearly shift hue

// --- 2. Loudness adaptive range ---
const RANGE_MS = 8000;          // Rolling 8-second window for min/max loudness
const MIN_RANGE = 6;            // Prevents division blow-up during quiet parts
const SILENCE_THRESHOLD = 0.08; // Freezes current color during pauses/silence

// --- 3. Tighter centroid frequency bounds (Hz) ---
// Most songs live between ~600 Hz (warm bass) and ~2200 Hz (bright vocals/synths).
// Tightening these bounds lets normal tracks reach the full color spectrum.
const CENTROID_MIN_HZ = 550;
const CENTROID_MAX_HZ = 2200;

// --- 4. Shade & saturation limits ---
const MIN_LIGHTNESS = 0.16; // 16% lightness in quiet moments (deep rich tones)
const MAX_LIGHTNESS = 0.48; // 48% lightness in loud moments (bright without washing out birds)
const MIN_SAT_SCALE = 0.80; // Keeps colors distinct even in quiet passages
const MAX_SAT_SCALE = 1.20; // Boosts richness during loud sections

// --- 5. High-note insect glow & blink settings ---
const HIGH_RISE_MS = 60;           // Fast sparkle when a high note enters
const HIGH_FALL_MS = 280;          // Smooth firefly fade-out
const HIGH_BASELINE_MS = 450;      // Slow baseline used to detect sudden high-note spikes
const HIGH_MIN_RANGE = 1.5;        // Minimum adaptive range for upper Bark bands
const HIGH_SPIKE_THRESHOLD = 0.26; // How much above baseline triggers a blink wave
const HIGH_BLINK_COOLDOWN_MS = 240; // Minimum gap (ms) between audio-triggered blink waves

// Shared live state read by main.ts each frame
export const audioVisuals = {
  insectGlow: 0,             // 0..1 continuous high-note brightness & scale
  triggerInsectBlink: false, // true on frames where a crisp high note hits
};

// 5-stop mood spectrum: moves smoothly from Blue -> Teal -> Green -> Gold -> Sunset Coral
// (Hue values decrease steadily from 225 down to 16 so transitions never pass through muddy colors)
const MOOD_PALETTE_STOPS = [
  { pos: 0.0,  h: 225, s: 0.62 }, // Deep / bass-heavy / melancholic: Twilight Indigo Blue
  { pos: 0.28, h: 182, s: 0.54 }, // Cool / atmospheric: Deep Ocean Teal
  { pos: 0.52, h: 120, s: 0.54 }, // Balanced / natural: Lush Meadow Green
  { pos: 0.76, h: 42,  s: 0.68 }, // Warm / uplifting: Golden Hour Amber
  { pos: 1.0,  h: 16,  s: 0.66 }, // Bright / energetic / happy: Warm Sunset Coral
];

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/** Converts spectral centroid (Hz) onto a 0..1 logarithmic octave scale between MIN_HZ and MAX_HZ. */
function normalizeCentroid(hz: number): number {
  const safeHz = Math.max(hz, 1);
  const logMin = Math.log2(CENTROID_MIN_HZ);
  const logMax = Math.log2(CENTROID_MAX_HZ);
  return clamp01((Math.log2(safeHz) - logMin) / (logMax - logMin));
}

/** Linearly blends Hue and Saturation between the two nearest stops in MOOD_PALETTE_STOPS. */
function sampleMoodPalette(mood: number): { h: number; s: number } {
  const t = clamp01(mood);
  for (let i = 0; i < MOOD_PALETTE_STOPS.length - 1; i++) {
    const a = MOOD_PALETTE_STOPS[i];
    const b = MOOD_PALETTE_STOPS[i + 1];
    if (t <= b.pos) {
      // 'u' is how far we are (0..1) between stop 'a' and stop 'b'
      const u = (t - a.pos) / (b.pos - a.pos);
      return {
        h: a.h + (b.h - a.h) * u,
        s: a.s + (b.s - a.s) * u,
      };
    }
  }
  const last = MOOD_PALETTE_STOPS[MOOD_PALETTE_STOPS.length - 1];
  return { h: last.h, s: last.s };
}

/** Converts HSL (h: 0..360, s: 0..1, l: 0..1) into a PixiJS 0xRRGGBB integer. */
function hslToHexNumber(h: number, s: number, l: number): number {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 60)       { r1 = c; g1 = x; b1 = 0; }
  else if (h < 120) { r1 = x; g1 = c; b1 = 0; }
  else if (h < 180) { r1 = 0; g1 = c; b1 = x; }
  else if (h < 240) { r1 = 0; g1 = x; b1 = c; }
  else if (h < 300) { r1 = x; g1 = 0; b1 = c; }
  else              { r1 = c; g1 = 0; b1 = x; }

  const r = Math.round((r1 + m) * 255);
  const g = Math.round((g1 + m) * 255);
  const b = Math.round((b1 + m) * 255);
  return (r << 16) | (g << 8) | b;
}

export function linkLoudnessToBackground(app: Application, baseColor: string): () => void {
  let lo = 0;
  let hi = 0;
  let started = false;

  let smoothLoudness = 0.35; // 0 = dark shadow, 1 = bright sunlit shade
  let targetMood = 0.52;     // Starts on Meadow Green
  let smoothMood = 0.52;
  let highLo = 0;
  let highHi = 0;
  let smoothHighGlow = 0;
  let highBaseline = 0;
  let highBlinkCooldownMs = 0;

  const onTick = (ticker: { deltaMS: number }) => {
    if (!features.running) {
      started = false;
      smoothLoudness = 0.35;
      targetMood = 0.52;
      smoothMood = 0.52;
      
      highLo = 0;
      highHi = 0;
      smoothHighGlow = 0;
      highBaseline = 0;
      highBlinkCooldownMs = 0;
      audioVisuals.insectGlow = 0;
      audioVisuals.triggerInsectBlink = false;
      app.renderer.background.color = baseColor; // Restore default grass when stopped
      return;
    }

    // 1. Track rolling min/max loudness so quiet and loud songs both use the full shade range
    const rawLoudness = features.loudness;
    if (!started) {
      lo = hi = rawLoudness;
      started = true;
    }

    const drift = 1 - Math.exp(-ticker.deltaMS / RANGE_MS);
    hi = rawLoudness > hi ? rawLoudness : hi + (rawLoudness - hi) * drift;
    lo = rawLoudness < lo ? rawLoudness : lo + (rawLoudness - lo) * drift;

    const range = Math.max(hi - lo, MIN_RANGE);
    const normLoudness = clamp01((rawLoudness - lo) / range);

    // 2. Smooth loudness (controls lightness & saturation)
    const loudTau = normLoudness > smoothLoudness ? LOUDNESS_RISE_MS : LOUDNESS_FALL_MS;
    smoothLoudness += (normLoudness - smoothLoudness) * (1 - Math.exp(-ticker.deltaMS / loudTau));

    // 3. Map centroid -> mood target when audio is playing, then glide smoothly toward it
    if (normLoudness > SILENCE_THRESHOLD && features.spectralCentroid > 0) {
      targetMood = normalizeCentroid(features.spectralCentroid);
    }
    smoothMood += (targetMood - smoothMood) * (1 - Math.exp(-ticker.deltaMS / CENTROID_TAU_MS));

    // 4. Pick the mood hue/saturation from centroid, and scale shade/richness with loudness
    const { h, s } = sampleMoodPalette(smoothMood);
    const lightness = MIN_LIGHTNESS + (MAX_LIGHTNESS - MIN_LIGHTNESS) * smoothLoudness;
    const saturation = clamp01(s * (MIN_SAT_SCALE + (MAX_SAT_SCALE - MIN_SAT_SCALE) * smoothLoudness));

    app.renderer.background.color = hslToHexNumber(h, saturation, lightness);

    // 5. Track adaptive high-note energy (Bark bands 17..23) for insect glow & blinks
    const rawHigh = features.highFreqEnergy;
    highHi = rawHigh > highHi ? rawHigh : highHi + (rawHigh - highHi) * drift;
    highLo = rawHigh < highLo ? rawHigh : highLo + (rawHigh - highLo) * drift;

    const highRange = Math.max(highHi - highLo, HIGH_MIN_RANGE);
    const normHigh = clamp01((rawHigh - highLo) / highRange);

    const highTau = normHigh > smoothHighGlow ? HIGH_RISE_MS : HIGH_FALL_MS;
    smoothHighGlow += (normHigh - smoothHighGlow) * (1 - Math.exp(-ticker.deltaMS / highTau));
    highBaseline += (normHigh - highBaseline) * (1 - Math.exp(-ticker.deltaMS / HIGH_BASELINE_MS));

    highBlinkCooldownMs = Math.max(0, highBlinkCooldownMs - ticker.deltaMS);
    const isHighSpike =
      normLoudness > SILENCE_THRESHOLD &&
      normHigh - highBaseline > HIGH_SPIKE_THRESHOLD &&
      highBlinkCooldownMs <= 0;

    if (isHighSpike) {
      highBlinkCooldownMs = HIGH_BLINK_COOLDOWN_MS;
    }

    audioVisuals.insectGlow = smoothHighGlow;
    audioVisuals.triggerInsectBlink = isHighSpike;
  };

  app.ticker.add(onTick);

  // Start / Stop audio button
  const button = document.createElement("button");
  button.textContent = "Start audio";
  button.style.cssText =
    "position:fixed;top:12px;left:12px;z-index:10;padding:8px 14px;font:14px system-ui,sans-serif;" +
    "border:0;border-radius:6px;background:#222;color:#fff;cursor:pointer;opacity:0.85";
  document.body.appendChild(button);

  button.addEventListener("click", async () => {
    button.blur();
    if (features.running) {
      stopFeatureExtraction();
      return;
    }
    try {
      await startFeatureExtraction();
      button.title = "";
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.error(message);
      alert(message);
    }
  });

  const label = setInterval(() => {
    button.textContent = features.running ? "Stop audio" : "Start audio";
  }, 200);

  return () => {
    clearInterval(label);
    app.ticker.remove(onTick);
    button.remove();
    stopFeatureExtraction();
    app.renderer.background.color = baseColor;
  };
}