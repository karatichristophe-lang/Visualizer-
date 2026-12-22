// energy: intensity and build over the last minute, both relative to the piece itself

import { clamp01 } from "../../helpers";
import type { Dynamics } from "../../dynamics";
import { colours } from "../palette";
import { createCanvas, createReadouts } from "./canvas";

const width = 640;
const height = 240;
const historySec = 60;
const sampleSec = 0.25;
const samples = historySec / sampleSec;
const split = 134; // intensity above, build below

const word = (value: number, low: number, high: number, words: [string, string, string]) =>
  value <= low ? words[0] : value >= high ? words[2] : words[1];

export function createEnergyGraph(parent: HTMLElement) {
  const { context: c } = createCanvas(parent, width, height);
  const readout = createReadouts(parent, ["intensity", "build"]);
  const intensity: number[] = [];
  const build: number[] = [];
  let since = 0;
  let last = performance.now();

  const x = (i: number, count: number) => width - (count - 1 - i) * (width / (samples - 1));

  // one trace across the graph, filled down to the base line
  function trace(values: number[], base: number, scale: number, colour: string) {
    if (values.length < 2) return;
    c.beginPath();
    values.forEach((v, i) => c[i ? "lineTo" : "moveTo"](x(i, values.length), base - v * scale));
    c.strokeStyle = colour;
    c.lineWidth = 1.8;
    c.stroke();
    c.lineTo(x(values.length - 1, values.length), base);
    c.lineTo(x(0, values.length), base);
    c.fillStyle = colour + "22";
    c.fill();
  }

  function draw() {
    c.clearRect(0, 0, width, height);
    c.strokeStyle = colours.line;
    c.lineWidth = 1;
    c.setLineDash([3, 4]);
    for (const y of [12, split - 8, (split + height) / 2 + 4]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(width, y);
      c.stroke();
    }
    c.setLineDash([]);
    trace(intensity, split - 8, split - 20, colours.text);
    // build is centred, so it is drawn around the middle of the lower part
    const middle = (split + height) / 2 + 4;
    trace(build, middle, (height - split) / 2 - 10, colours.grey);
  }

  return (d: Readonly<Dynamics>, running: boolean) => {
    if (!running) {
      intensity.length = build.length = 0;
      draw();
      readout(["–", "–"]);
      return;
    }
    const now = performance.now();
    since += (now - last) / 1000;
    last = now;
    if (since >= sampleSec) {
      since = 0;
      intensity.push(clamp01(d.intensity));
      build.push(Math.max(-1, Math.min(1, d.build)));
      if (intensity.length > samples) {
        intensity.shift();
        build.shift();
      }
      draw();
    }
    readout([
      `${d.intensity.toFixed(2)} · ${word(d.intensity, 0.35, 0.65, ["low", "typical", "high"])}`,
      `${d.build.toFixed(2)} · ${word(d.build, -0.15, 0.15, ["falling", "steady", "rising"])}`,
    ]);
  };
}