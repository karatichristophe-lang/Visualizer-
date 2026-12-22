// attractor: the trail of the latest points of the chosen system

import { attractorSettings as s } from "./settings";
import { systems, type System } from "./systems";

export class Attractor {
  // trail as a ring buffer, the oldest point is at `start`
  private readonly capacity = s.trailRange[1];
  readonly x = new Float32Array(this.capacity);
  readonly y = new Float32Array(this.capacity);
  readonly z = new Float32Array(this.capacity);
  readonly hue = new Float32Array(this.capacity);
  private length = 0;
  private start = 0;

  // chosen system and current position
  private current: System;
  private px = 0;
  private py = 0;
  private pz = 0;
  private readonly slope = [0, 0, 0];

  // controls, changed by the audio mapping
  speed = 1; // multiplies pointsPerSecond
  hueSpeed: number = s.hueSpeed;
  hueTarget: number | null = null; // colour to move to (the note), null = cycle freely
  trailLength: number = s.trailLength; // points shown
  currentHue = 0;
  private pendingPoints = 0;

  constructor(system: System = systems[0]) {
    this.current = system;
    this.reset();
  }

  get system(): System {
    return this.current;
  }

  // switch to another attractor, starting a new trail
  setSystem(system: System): void {
    this.current = system;
    this.reset();
  }

  // number of points shown, the newest ones
  get shown(): number {
    return Math.min(this.length, Math.round(this.trailLength));
  }

  // index in the buffer of the i-th oldest shown point
  index(i: number): number {
    return (this.start + this.length - this.shown + i) % this.capacity;
  }

  // advance by the elapsed time, so the speed is the same on any screen refresh rate
  update(deltaMS: number): void {
    this.pendingPoints += (s.pointsPerSecond * this.speed * Math.min(deltaMS, 100)) / 1000;
    for (; this.pendingPoints >= 1; this.pendingPoints--) this.step();
  }

  // euler steps of the chosen equations up to the next point
  private step(): void {
    const { derivative, stepSize, stepsPerPoint, centre, limit } = this.current;
    for (let i = 0; i < stepsPerPoint; i++) {
      derivative(this.px, this.py, this.pz, this.slope);
      this.px += this.slope[0] * stepSize;
      this.py += this.slope[1] * stepSize;
      this.pz += this.slope[2] * stepSize;
    }

    // a point that escaped (or is not a number) restarts the trail
    if (!(Math.hypot(this.px - centre[0], this.py - centre[1], this.pz - centre[2]) < limit)) return this.reset();

    this.moveHue();
    this.push();
  }

  // colour of the next point: towards the target along the shortest way, or cycling freely
  private moveHue(): void {
    if (this.hueTarget === null) this.currentHue = (this.currentHue + this.hueSpeed) % 360;
    else {
      const way = ((this.hueTarget - this.currentHue + 540) % 360) - 180;
      this.currentHue = (this.currentHue + way * s.hueFollow + 360) % 360;
    }
  }

  // store the point, overwriting the oldest one when the buffer is full
  private push(): void {
    const full = this.length === this.capacity;
    const slot = full ? this.start : (this.start + this.length) % this.capacity;

    this.x[slot] = this.px;
    this.y[slot] = this.py;
    this.z[slot] = this.pz;
    this.hue[slot] = this.currentHue;

    if (full) this.start = (this.start + 1) % this.capacity;
    else this.length++;
  }

  // restart from a slightly different random point
  reset(): void {
    const { start, spread } = this.current;
    this.px = start[0] + (Math.random() * 2 - 1) * spread[0];
    this.py = start[1] + (Math.random() * 2 - 1) * spread[1];
    this.pz = start[2] + (Math.random() * 2 - 1) * spread[2];
    this.length = 0;
    this.start = 0;
  }
}