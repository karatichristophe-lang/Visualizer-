// tempo: bpm in the middle of a ring; a dot runs round once per beat and the ring flashes on the beat

import { clamp01 } from "../../helpers";
import type { Rhythm } from "../../rhythm";
import { colours } from "../palette";
import { createCanvas, createReadouts } from "./canvas";

const size = 240;
const middle = size / 2;
const radius = 78;

export function createBeatRing(parent: HTMLElement) {
  const { context: c } = createCanvas(parent, size, size);
  const readout = createReadouts(parent, ["confidence"]);

  c.textAlign = "center";
  c.textBaseline = "middle";

  return (r: Readonly<Rhythm>) => {
    c.clearRect(0, 0, size, size);
    const known = r.bpm > 0;
    const strength = known ? clamp01(r.bpmConfidence) : 0;

    // flash ring that swells with the pulse
    c.beginPath();
    c.arc(middle, middle, radius + 4 + r.pulse * 14, 0, 2 * Math.PI);
    c.lineWidth = 1 + r.pulse * 5;
    c.strokeStyle = `rgba(230, 230, 230, ${0.15 + 0.75 * r.pulse * strength})`;
    c.stroke();

    // main ring, with the confidence as a bright arc
    c.beginPath();
    c.arc(middle, middle, radius, 0, 2 * Math.PI);
    c.lineWidth = 3;
    c.strokeStyle = colours.line;
    c.stroke();
    c.beginPath();
    c.arc(middle, middle, radius, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * strength);
    c.strokeStyle = colours.text;
    c.stroke();

    // dot running round once per beat
    if (known) {
      const angle = -Math.PI / 2 + 2 * Math.PI * r.beatPhase;
      c.beginPath();
      c.arc(middle + radius * Math.cos(angle), middle + radius * Math.sin(angle), 6, 0, 2 * Math.PI);
      c.fillStyle = colours.text;
      c.fill();
    }

    // tempo
    c.font = "600 44px system-ui, sans-serif";
    c.fillStyle = known ? colours.text : colours.dim;
    c.fillText(known ? r.bpm.toFixed(0) : "–", middle, middle - 4);
    c.font = "12px system-ui, sans-serif";
    c.fillStyle = colours.dim;
    c.fillText("BPM", middle, middle + 26);

    readout([r.bpmConfidence.toFixed(2)]);
  };
}