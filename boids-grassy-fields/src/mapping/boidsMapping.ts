// Mapping of audio features:
// - Centroid -> 5-stop blue mood palette (deep indigo -> royal blue -> cerulean -> sky -> ice cyan)
// - Loudness -> background shade/richness, starling speed multiplier, & gate
// - Low-pass (<110 Hz) linear RMS -> critically damped flock breathing pulse
// - High-pass (>7 kHz) linear RMS (+ flatness/ZCR check) -> insect glow & blink waves

import type { Application } from "pixi.js";
import { features, startFeatureExtraction, stopFeatureExtraction } from "../audio/featuresExtraction";

// --- 1. Smoothing speeds (ms) ---
const LOUDNESS_RISE_MS = 600;
const LOUDNESS_FALL_MS = 1600;
const CENTROID_TAU_MS = 2500;

// --- 2. Loudness adaptive range ---
const RANGE_MS = 8000;
const MIN_RANGE = 6;
const SILENCE_THRESHOLD = 0.08;

// --- 3. Centroid frequency bounds (Hz) & starling speed ---
const CENTROID_MIN_HZ = 550;
const CENTROID_MAX_HZ = 2200;
const SPEED_MIN = 0.90;
const SPEED_MAX = 1.25;

// --- 4. Shade & saturation limits ---
const MIN_LIGHTNESS = 0.16;
const MAX_LIGHTNESS = 0.48;
const MIN_SAT_SCALE = 0.80;
const MAX_SAT_SCALE = 1.20;

// --- 5. Hi-hat (>7 kHz RMS) insect glow & blink settings ---
const HIGH_RISE_MS = 10;
const HIGH_FALL_MS = 110;
const HIGH_BASELINE_MS = 350;
const HIGH_MIN_RANGE = 0.015;
const HIGH_ABS_MIN = 0.004;
const HIGH_SPIKE_THRESHOLD = 0.22;
const HIGH_BLINK_COOLDOWN_MS = 90;
const HIGH_FLATNESS_MIN = 0.02;
const HIGH_ZCR_MIN = 40;

// --- 6. Kick (<110 Hz RMS) flock breathing settings ---
const LOW_FAST_MS = 15;
const LOW_BASELINE_MS = 400;
const LOW_MIN_RANGE = 0.04;
const LOW_ABS_MIN = 0.03;
const LOW_SPIKE_THRESHOLD = 0.25;
const LOW_PULSE_COOLDOWN_MS = 220;
const BASS_SPRING_STIFFNESS = 95;
const BASS_SPRING_DAMPING = 19.5;
const BASS_KICK_IMPULSE = 22;

const DEFAULT_MOOD = 0.0; // Base/default = deep blue (low centroid)

export const audioVisuals = {
  loudness: 0,
  speedMultiplier: 1,
  bassPulse: 0,
  triggerBassShockwave: false,
  insectGlow: 0,
  triggerInsectBlink: false,
};

const MOOD_PALETTE_STOPS = [
  { pos: 0.0,  h: 235, s: 0.82 }, // Low centroid (base): Deep Indigo-Blue
  { pos: 0.25, h: 224, s: 0.84 }, // Royal Blue
  { pos: 0.50, h: 210, s: 0.80 }, // Cerulean Blue
  { pos: 0.75, h: 196, s: 0.76 }, // Bright Sky Blue
  { pos: 1.0,  h: 184, s: 0.72 }, // High centroid: Electric Ice / Cyan-Blue
];

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalizeCentroid(hz: number): number {
  const safeHz = Math.max(hz, 1);
  const logMin = Math.log2(CENTROID_MIN_HZ);
  const logMax = Math.log2(CENTROID_MAX_HZ);
  return clamp01((Math.log2(safeHz) - logMin) / (logMax - logMin));
}

function sampleMoodPalette(mood: number): { h: number; s: number } {
  const t = clamp01(mood);
  for (let i = 0; i < MOOD_PALETTE_STOPS.length - 1; i++) {
    const a = MOOD_PALETTE_STOPS[i];
    const b = MOOD_PALETTE_STOPS[i + 1];
    if (t <= b.pos) {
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

function resetAudioVisuals() {
  audioVisuals.loudness = 0;
  audioVisuals.speedMultiplier = 1;
  audioVisuals.bassPulse = 0;
  audioVisuals.triggerBassShockwave = false;
  audioVisuals.insectGlow = 0;
  audioVisuals.triggerInsectBlink = false;
}

export function linkLoudnessToBackground(app: Application, baseColor: string): () => void {
  const baseBlueHex = hslToHexNumber(
    MOOD_PALETTE_STOPS[0].h,
    MOOD_PALETTE_STOPS[0].s,
    MIN_LIGHTNESS
  );

  let lo = 0;
  let hi = 0;
  let started = false;

  let smoothLoudness = 0.35;
  let targetMood = DEFAULT_MOOD;
  let smoothMood = DEFAULT_MOOD;

  let highLo = 0;
  let highHi = 0;
  let smoothHighGlow = 0;
  let highBaseline = 0;
  let highBlinkCooldownMs = 0;

  let lowLo = 0;
  let lowHi = 0;
  let lowFast = 0;
  let lowBaseline = 0;
  let lowPulseCooldownMs = 0;
  let bassPulsePos = 0;
  let bassPulseVel = 0;

  const onTick = (ticker: { deltaMS: number }) => {
    if (!features.running) {
      started = false;
      smoothLoudness = 0.35;
      targetMood = DEFAULT_MOOD;
      smoothMood = DEFAULT_MOOD;
      highLo = 0;
      highHi = 0;
      smoothHighGlow = 0;
      highBaseline = 0;
      highBlinkCooldownMs = 0;
      lowLo = 0;
      lowHi = 0;
      lowFast = 0;
      lowBaseline = 0;
      lowPulseCooldownMs = 0;
      bassPulsePos = 0;
      bassPulseVel = 0;
      resetAudioVisuals();
      app.renderer.background.color = baseBlueHex || baseColor;
      return;
    }

    // 1. Rolling loudness normalization
    const rawLoudness = features.loudness;
    if (!started) {
      lo = hi = rawLoudness;
      lowLo = lowHi = features.lowFreqEnergy;
      highLo = highHi = features.highFreqEnergy;
      lowFast = 0;
      lowBaseline = 0;
      started = true;
    }

    const drift = 1 - Math.exp(-ticker.deltaMS / RANGE_MS);
    hi = rawLoudness > hi ? rawLoudness : hi + (rawLoudness - hi) * drift;
    lo = rawLoudness < lo ? rawLoudness : lo + (rawLoudness - lo) * drift;
    const normLoudness = clamp01((rawLoudness - lo) / Math.max(hi - lo, MIN_RANGE));

    // 2. Smooth loudness -> speed multiplier & background shade/saturation
    const loudTau = normLoudness > smoothLoudness ? LOUDNESS_RISE_MS : LOUDNESS_FALL_MS;
    smoothLoudness += (normLoudness - smoothLoudness) * (1 - Math.exp(-ticker.deltaMS / loudTau));
    audioVisuals.loudness = smoothLoudness;
    audioVisuals.speedMultiplier = lerp(SPEED_MIN, SPEED_MAX, smoothLoudness);

    if (normLoudness > SILENCE_THRESHOLD && features.spectralCentroid > 0) {
      targetMood = normalizeCentroid(features.spectralCentroid);
    }
    smoothMood += (targetMood - smoothMood) * (1 - Math.exp(-ticker.deltaMS / CENTROID_TAU_MS));

    const { h, s } = sampleMoodPalette(smoothMood);
    const lightness = MIN_LIGHTNESS + (MAX_LIGHTNESS - MIN_LIGHTNESS) * smoothLoudness;
    const saturation = clamp01(s * (MIN_SAT_SCALE + (MAX_SAT_SCALE - MIN_SAT_SCALE) * smoothLoudness));
    app.renderer.background.color = hslToHexNumber(h, saturation, lightness);

    // 3. Hi-hat (>7 kHz RMS) -> insect glow & blinks
    const rawHigh = features.highFreqEnergy;
    highHi = rawHigh > highHi ? rawHigh : highHi + (rawHigh - highHi) * drift;
    highLo = rawHigh < highLo ? rawHigh : highLo + (rawHigh - highLo) * drift;
    const normHigh = clamp01((rawHigh - highLo) / Math.max(highHi - highLo, HIGH_MIN_RANGE));

    const highTau = normHigh > smoothHighGlow ? HIGH_RISE_MS : HIGH_FALL_MS;
    smoothHighGlow += (normHigh - smoothHighGlow) * (1 - Math.exp(-ticker.deltaMS / highTau));
    highBaseline += (normHigh - highBaseline) * (1 - Math.exp(-ticker.deltaMS / HIGH_BASELINE_MS));

    highBlinkCooldownMs = Math.max(0, highBlinkCooldownMs - ticker.deltaMS);
    const isHatTexture =
      features.spectralFlatness >= HIGH_FLATNESS_MIN && features.zcr >= HIGH_ZCR_MIN;
    const isHighSpike =
      normLoudness > SILENCE_THRESHOLD &&
      rawHigh > HIGH_ABS_MIN &&
      isHatTexture &&
      normHigh - highBaseline > HIGH_SPIKE_THRESHOLD &&
      highBlinkCooldownMs <= 0;

    if (isHighSpike) {
      highBlinkCooldownMs = HIGH_BLINK_COOLDOWN_MS;
    }

    audioVisuals.insectGlow = smoothHighGlow;
    audioVisuals.triggerInsectBlink = isHighSpike;

    // 4. Kick (<110 Hz RMS) -> critically damped flock breathing
    const rawLow = features.lowFreqEnergy;
    lowHi = rawLow > lowHi ? rawLow : lowHi + (rawLow - lowHi) * drift;
    lowLo = rawLow < lowLo ? rawLow : lowLo + (rawLow - lowLo) * drift;
    const normLow = clamp01((rawLow - lowLo) / Math.max(lowHi - lowLo, LOW_MIN_RANGE));

    const prevLowFast = lowFast;
    lowFast += (normLow - lowFast) * (1 - Math.exp(-ticker.deltaMS / LOW_FAST_MS));
    lowBaseline += (normLow - lowBaseline) * (1 - Math.exp(-ticker.deltaMS / LOW_BASELINE_MS));

    lowPulseCooldownMs = Math.max(0, lowPulseCooldownMs - ticker.deltaMS);
    const lowDelta = lowFast - lowBaseline;
    const isRising = lowFast > prevLowFast;
    const isBassHit =
      normLoudness > SILENCE_THRESHOLD &&
      rawLow > LOW_ABS_MIN &&
      isRising &&
      lowDelta > LOW_SPIKE_THRESHOLD &&
      lowPulseCooldownMs <= 0;

    audioVisuals.triggerBassShockwave = isBassHit;

    if (isBassHit) {
      lowPulseCooldownMs = LOW_PULSE_COOLDOWN_MS;
      const hitStrength = lerp(0.55, 1.0, clamp01((lowDelta - LOW_SPIKE_THRESHOLD) / 0.35));
      bassPulseVel = Math.min(
        Math.max(bassPulseVel, 0) + BASS_KICK_IMPULSE * hitStrength,
        BASS_KICK_IMPULSE * 1.25
      );
    }

    const dt = Math.min(ticker.deltaMS, 33) / 1000;
    const springAccel = -BASS_SPRING_STIFFNESS * bassPulsePos - BASS_SPRING_DAMPING * bassPulseVel;
    bassPulseVel += springAccel * dt;
    bassPulsePos += bassPulseVel * dt;
    if (Math.abs(bassPulsePos) < 0.001 && Math.abs(bassPulseVel) < 0.001) {
      bassPulsePos = 0;
      bassPulseVel = 0;
    }
    audioVisuals.bassPulse = Math.max(-1, Math.min(1, bassPulsePos));
  };

  app.ticker.add(onTick);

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
    resetAudioVisuals();
    app.renderer.background.color = baseBlueHex || baseColor;
  };
}