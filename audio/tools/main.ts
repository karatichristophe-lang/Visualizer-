// audio analysis test page: share a tab, then watch the instruments and the plots

import "./style.css";
import { onFeatures, startFeatureExtraction, stopFeatureExtraction } from "../featuresExtraction";
import { createFeatureVisuals } from "./featuresVisuals";
import { createInstrumentPanel } from "./instruments/instrumentPanel";

const idle = 'Click "Start sharing", pick a Chrome tab and tick "Also share tab audio".';
const status = document.getElementById("status") as HTMLElement;

function show(text: string, ok = false): void {
  status.textContent = text;
  status.className = ok ? "ok" : "";
}

// error handling, just for debugging
window.addEventListener("error", (e) => show("Error: " + e.message));
window.addEventListener("unhandledrejection", (e) => show("Error: " + (e.reason?.message || e.reason)));

// instruments and plots, updated with every analysis frame
const drawVisuals = createFeatureVisuals();
const drawInstruments = createInstrumentPanel(document.getElementById("instruments") as HTMLElement);
let wasRunning = false;
onFeatures((f) => {
  drawVisuals(f);
  drawInstruments(f);
  if (wasRunning && !f.running) show("Stopped.");
  wasRunning = f.running;
});

// buttons
document.getElementById("share")!.onclick = async () => {
  show("Waiting for the audio ...");
  try {
    await startFeatureExtraction();
    show("Listening to the shared audio.", true);
  } catch (error) {
    show("Error: " + (error instanceof Error ? error.message : String(error)));
  }
};
document.getElementById("stop")!.onclick = () => stopFeatureExtraction();

show(idle, true);