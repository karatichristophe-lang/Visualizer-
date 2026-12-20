// start / stop audio button, shared by the visualisers

import { features, onFeatures, startFeatureExtraction, stopFeatureExtraction } from "../../audio/featuresExtraction";

export function createAudioButton(): () => void {
  // button
  const button = document.createElement("button");
  button.textContent = "Start audio";
  button.style.cssText =
    "position:fixed;top:12px;left:12px;z-index:10;padding:8px 14px;font:14px system-ui,sans-serif;" +
    "border:0;border-radius:6px;background:#222;color:#fff;cursor:pointer;opacity:0.85";
  document.body.appendChild(button);

  // click: start or stop sharing audio
  button.addEventListener("click", async () => {
    button.blur();
    if (features.running) return stopFeatureExtraction();
    try {
      await startFeatureExtraction();
    } catch (error) {
      alert(error instanceof Error ? error.message : String(error));
    }
  });

  // label follows the audio state
  const stopListening = onFeatures((f) => {
    button.textContent = f.running ? "Stop audio" : "Start audio";
  });

  // remove
  return () => {
    stopListening();
    button.remove();
  };
}