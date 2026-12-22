// draws the attractor trail with pixijs: rotating 3d view, old points faded and thin, new ones bright and thick

import { Color, Container, Graphics } from "pixi.js";
import type { Attractor } from "./attractor";
import { attractorSettings as s } from "./settings";

// hue (0-359) to colour, computed once
const makeColours = (saturation: number) =>
  Array.from({ length: 360 }, (_, hue) => new Color({ h: hue, s: saturation, v: 100 }).toNumber());
const trailColours = makeColours(90);
const headColours = makeColours(40);

export class TrailView {
  readonly container = new Container();
  private trail = new Graphics();
  private head = new Graphics();
  private angle = 0;

  // controls, changed by the audio mapping
  rotationSpeed: number = s.rotationSpeed; // radians per second
  widthScale = 1; // width of the trail and head
  zoom = 1; // size of the whole drawing

  constructor(private attractor: Attractor) {
    this.container.addChild(this.trail, this.head);
  }

  update(deltaMS: number, width: number, height: number): void {
    const a = this.attractor;
    const count = a.shown;
    if (count < 2) {
      this.trail.clear();
      this.head.clear();
      return;
    }

    // slow rotation around the vertical axis
    this.angle += (this.rotationSpeed * deltaMS) / 1000;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);

    // everything scales with the window
    const { centre, scale: unit } = a.system;
    const size = Math.min(width, height) / 600;
    const scale = unit * size * this.zoom;
    this.container.position.set(width / 2, height / 2 + s.verticalOffset * size);

    // 3d point to screen
    const screenX = (i: number) => ((a.x[i] - centre[0]) * cos - (a.z[i] - centre[2]) * sin) * scale;
    const screenY = (i: number) => ((a.y[i] - centre[1]) * 0.85 - (a.z[i] - centre[2]) * 0.45) * scale;

    // trail, from the oldest point to the newest, one stroke per chunk of segments (much faster than one per segment)
    this.trail.clear();
    let x = screenX(a.index(0));
    let y = screenY(a.index(0));
    this.trail.moveTo(x, y);

    for (let i = 1; i < count; i++) {
      const point = a.index(i);
      x = screenX(point);
      y = screenY(point);
      this.trail.lineTo(x, y);

      if (i % s.segmentsPerStroke === 0 || i === count - 1) {
        const age = i / count; // 0 = oldest, 1 = newest
        this.trail.stroke({
          width: (0.6 + age * 2.2) * size * this.widthScale,
          color: trailColours[Math.floor(a.hue[point]) % 360],
          alpha: Math.pow(age, 1.8),
          cap: "round",
          join: "round",
        });
        this.trail.moveTo(x, y);
      }
    }

    // bright dot at the newest point
    const newest = a.index(count - 1);
    this.head
      .clear()
      .circle(x, y, (s.headSize / 2) * size * this.widthScale)
      .fill({ color: headColours[Math.floor(a.hue[newest]) % 360], alpha: 0.9 });
  }
}