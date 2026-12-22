// stereo: where bass, mid and treble sit between left and right; the spread follows the stereo width

import type { Stereo } from "../../stereo";
import { colours } from "../palette";
import { createCanvas, createReadouts } from "./canvas";

const width = 340;
const height = 240;
const margin = 28;
const rows = [
  { name: "treble", y: 58 },
  { name: "mid", y: 120 },
  { name: "bass", y: 182 },
] as const;

const side = (value: number) => (Math.abs(value) < 0.05 ? "centre" : `${value < 0 ? "L" : "R"} ${Math.abs(value).toFixed(2)}`);

export function createStereoPosition(parent: HTMLElement) {
  const { context: c } = createCanvas(parent, width, height);
  const readout = createReadouts(parent, ["treble", "mid", "bass", "width"]);
  const centre = width / 2;
  const half = centre - margin;

  c.textBaseline = "middle";
  c.font = "12px system-ui, sans-serif";

  return (s: Readonly<Stereo>) => {
    c.clearRect(0, 0, width, height);

    // centre line and the left / right ends
    c.strokeStyle = colours.line;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(centre, 18);
    c.lineTo(centre, height - 18);
    c.stroke();
    c.fillStyle = colours.dim;
    c.textAlign = "left";
    c.fillText("L", 4, height - 10);
    c.textAlign = "right";
    c.fillText("R", width - 4, height - 10);
    c.textAlign = "left";
    for (const row of rows) c.fillText(row.name, 4, row.y - 24);

    // each band is a dot with a bar behind it, wider when the stereo width is larger
    for (const row of rows) {
      const x = centre + s[row.name] * half;
      const spread = 6 + s.width * 70;
      c.fillStyle = "rgba(230, 230, 230, 0.2)";
      c.fillRect(x - spread, row.y - 5, spread * 2, 10);
      c.beginPath();
      c.arc(x, row.y, 5, 0, 2 * Math.PI);
      c.fillStyle = colours.text;
      c.fill();
    }

    readout([side(s.treble), side(s.mid), side(s.bass), s.width.toFixed(2)]);
  };
}