// harmony: the 12 notes as petals around a wheel, placed by their hue; the dominant note and the key stand out

import { clamp01 } from "../../helpers";
import { hueOfNote, noteNames, type Harmony } from "../../harmony";
import { colours, hueColour } from "../palette";
import { createCanvas, createReadouts } from "./canvas";

const size = 300;
const middle = size / 2;
const innerRadius = 54;
const petalLength = 56;
const petalWidth = 24; // degrees
const labelRadius = innerRadius + petalLength + 16;

// angle in radians of a hue, 0 at the top and clockwise
const angleOf = (hue: number) => ((hue - 90) * Math.PI) / 180;
const pointAt = (hue: number, radius: number): [number, number] => [middle + radius * Math.cos(angleOf(hue)), middle + radius * Math.sin(angleOf(hue))];

export function createHarmonyWheel(parent: HTMLElement) {
  const { context: c } = createCanvas(parent, size, size);
  const readout = createReadouts(parent, ["dominant", "key", "confidence"]);

  c.textAlign = "center";
  c.textBaseline = "middle";

  return (h: Readonly<Harmony>) => {
    c.clearRect(0, 0, size, size);

    // empty petal tracks and note names
    for (let note = 0; note < 12; note++) {
      const hue = hueOfNote(note);
      const lit = note === h.dominantNote;
      c.beginPath();
      c.arc(middle, middle, innerRadius + petalLength / 2, angleOf(hue - petalWidth / 2), angleOf(hue + petalWidth / 2));
      c.lineWidth = petalLength;
      c.strokeStyle = colours.card;
      c.stroke();

      // petal: length follows the chroma
      const length = 3 + clamp01(h.chroma[note]) * (petalLength - 3);
      c.beginPath();
      c.arc(middle, middle, innerRadius + length / 2, angleOf(hue - petalWidth / 2 + 1.5), angleOf(hue + petalWidth / 2 - 1.5));
      c.lineWidth = length;
      c.strokeStyle = hueColour(hue, lit ? 66 : 42);
      c.stroke();

      c.font = `${lit ? "600" : "400"} 12px system-ui, sans-serif`;
      c.fillStyle = lit ? "#fff" : colours.dim;
      c.fillText(noteNames[note], ...pointAt(hue, labelRadius));
    }

    // key marker: filled for major, hollow for minor
    if (h.key >= 0) {
      const [x, y] = pointAt(hueOfNote(h.key), labelRadius + 17);
      c.beginPath();
      c.arc(x, y, 3.5, 0, 2 * Math.PI);
      if (h.minor) {
        c.lineWidth = 1.5;
        c.strokeStyle = colours.text;
        c.stroke();
      } else {
        c.fillStyle = colours.text;
        c.fill();
      }
    }

    // inner disc: colour of the current hue, key confidence as an arc around it
    c.beginPath();
    c.arc(middle, middle, innerRadius - 8, 0, 2 * Math.PI);
    c.fillStyle = h.dominantNote >= 0 ? hueColour(h.hue, 30) : colours.card;
    c.fill();
    c.beginPath();
    c.arc(middle, middle, innerRadius - 3, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp01(h.keyConfidence));
    c.lineWidth = 2;
    c.strokeStyle = colours.text;
    c.stroke();

    c.font = "600 30px system-ui, sans-serif";
    c.fillStyle = h.dominantNote >= 0 ? "#fff" : colours.dim;
    c.fillText(h.dominantNote >= 0 ? noteNames[h.dominantNote] : "–", middle, middle - 2);

    // moving dot on the inner ring at the smoothed hue
    if (h.dominantNote >= 0) {
      const [x, y] = pointAt(h.hue, innerRadius - 8);
      c.beginPath();
      c.arc(x, y, 5, 0, 2 * Math.PI);
      c.fillStyle = "#fff";
      c.fill();
    }

    readout([
      h.dominantNote < 0 ? "–" : `${noteNames[h.dominantNote]} · ${Math.round(h.hue)}°`,
      h.key < 0 ? "–" : `${noteNames[h.key]} ${h.minor ? "minor" : "major"}`,
      h.keyConfidence.toFixed(2),
    ]);
  };
}