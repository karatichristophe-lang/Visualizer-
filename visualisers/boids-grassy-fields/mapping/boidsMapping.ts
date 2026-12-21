// mapping of boids to audio features

import type { Application } from "pixi.js";
import { features, startFeatureExtraction, stopFeatureExtraction } from "../../../audio/featuresExtraction";

// for the moment ugly loudness to background colour mapping test

// How dark the background gets (we have to put a new limit)
const DARKEST = 0.25;

// how fast the brightness follows the music (ms)
const RISE_MS = 40; // getting brighter (fast, so beats are visible)
const FALL_MS = 250; // getting darker (slower, so it does not flicker)

// Meyda's loudness has no fixed scale, so we compare it with the quietest and loudest
// values of the last few seconds. RANGE_MS is how slowly that range adapts.
const RANGE_MS = 8000;
const MIN_RANGE = 6;

// rgb string 
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// sharing audio 
export function linkLoudnessToBackground(app: Application, baseColor: string): () => void {
  const [r, g, b] = hexToRgb(baseColor);

  let lo = 0; 
  let hi = 0; 
  let started = false; 
  let level = 1; 

  const setBrightness = (factor: number) => {
    app.renderer.background.color = (Math.round(r * factor) << 16) | (Math.round(g * factor) << 8) | Math.round(b * factor);
  };

  const onTick = (ticker: { deltaMS: number }) => {
    if (!features.running) {
      started = false;
      level = 1;
      setBrightness(1); // no audio: normal colour
      return;
    }

    const x = features.loudness;
    if (!started) {
      lo = hi = x;
      started = true;
    }

    const drift = 1 - Math.exp(-ticker.deltaMS / RANGE_MS);
    hi = x > hi ? x : hi + (x - hi) * drift;
    lo = x < lo ? x : lo + (x - lo) * drift;

    const range = Math.max(hi - lo, MIN_RANGE);
    const normalised = Math.min(1, Math.max(0, (x - lo) / range)); // 0 = quiet, 1 = loud

    const target = DARKEST + (1 - DARKEST) * normalised;
    const tau = target > level ? RISE_MS : FALL_MS;
    level += (target - level) * (1 - Math.exp(-ticker.deltaMS / tau));

    setBrightness(level);
  };
  app.ticker.add(onTick);

  //  button settings
  const button = document.createElement("button");
  button.textContent = "Start audio";
  button.style.cssText =
    "position:fixed;top:12px;left:12px;z-index:10;padding:8px 14px;font:14px system-ui,sans-serif;" +
    "border:0;border-radius:6px;background:#222;color:#fff;cursor:pointer;opacity:0.85";
  document.body.appendChild(button);

  const showMessage = (text: string) => (button.title = text);

  button.addEventListener("click", async () => {
    button.blur(); 
    if (features.running) {
      stopFeatureExtraction();
      return;
    }
    try {
      await startFeatureExtraction();
      showMessage("");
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
    setBrightness(1);
  };
}
