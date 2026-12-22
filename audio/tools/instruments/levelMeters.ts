// levels: loudness, bass, mid and treble as segmented meters with a falling peak tick

import { clamp01 } from "../../helpers";
import { colours } from "../palette";
import { createCanvas, createReadouts } from "./canvas";

const width = 520;
const height = 300;
const segments = 26;
const meterWidth = 56;
const top = 26;
const bottom = 30;
const peakFall = 0.6; // per second
const loudnessDecay = 0.9995; // slow peak follower so the loudness meter fits quiet and loud audio

const labels = ["loudness", "bass", "mid", "treble"];

export function createLevelMeters(parent: HTMLElement) {
  const { context: c } = createCanvas(parent, width, height);
  const readout = createReadouts(parent, ["centroid"]);
  const peaks = labels.map(() => 0);
  let loudnessPeak = 1;
  let last = performance.now();

  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "12px system-ui, sans-serif";

  return (loudness: number, bass: number, mid: number, treble: number, centroid: number) => {
    const now = performance.now();
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    loudnessPeak = Math.max(loudness, loudnessPeak * loudnessDecay, 1);
    const values = [loudness / loudnessPeak, bass, mid, treble].map(clamp01);

    c.clearRect(0, 0, width, height);
    const gap = (width - meterWidth * values.length) / (values.length + 1);
    const segmentHeight = (height - top - bottom) / segments;

    values.forEach((value, i) => {
      const x = gap + i * (meterWidth + gap);
      peaks[i] = Math.max(value, peaks[i] - peakFall * seconds);

      // segments from the bottom up, coloured by height
      for (let s = 0; s < segments; s++) {
        const level = (s + 1) / segments;
        const y = height - bottom - (s + 1) * segmentHeight;
        c.fillStyle = value >= level - 0.5 / segments ? "#bdbdbd" : colours.card;
        c.fillRect(x, y + 1.5, meterWidth, segmentHeight - 3);
      }

      // peak tick, number and name
      const tick = Math.min(segments - 1, Math.floor(peaks[i] * segments));
      c.fillStyle = colours.text;
      c.fillRect(x - 3, height - bottom - (tick + 1) * segmentHeight + 1, meterWidth + 6, 2);
      c.fillStyle = colours.text;
      c.fillText(value.toFixed(2), x + meterWidth / 2, top - 12);
      c.fillStyle = colours.dim;
      c.fillText(labels[i], x + meterWidth / 2, height - bottom + 14);
    });

    readout([`${Math.round(centroid)} Hz`]);
  };
}