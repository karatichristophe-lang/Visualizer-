// the four attractors: equations, restart point and how to draw them

type Vec3 = readonly [number, number, number];

export interface System {
  name: string;
  derivative: (x: number, y: number, z: number, out: number[]) => void; // writes dx, dy, dz into out
  stepSize: number; // euler step, small enough to stay accurate
  stepsPerPoint: number; // euler steps between two stored points
  start: Vec3; // restart point
  spread: Vec3; // random offset (plus or minus) added to the restart point
  centre: Vec3; // point drawn at the middle of the screen
  scale: number; // pixels per unit, for a 600 px window
  limit: number; // distance from the centre after which the point counts as lost and restarts
}

// lorenz
const lorenz: System = {
  name: "lorenz",
  derivative: (x, y, z, out) => {
    const sigma = 10;
    const rho = 28;
    const beta = 8 / 3;
    out[0] = sigma * (y - x);
    out[1] = x * (rho - z) - y;
    out[2] = x * y - beta * z;
  },
  stepSize: 0.008,
  stepsPerPoint: 1,
  start: [0, 0, 3],
  spread: [1, 1, 2],
  centre: [0, 0, 25],
  scale: 11.5,
  limit: 200,
};

// aizawa
const aizawa: System = {
  name: "aizawa",
  derivative: (x, y, z, out) => {
    const a = 0.95;
    const b = 0.7;
    const c = 0.6;
    const d = 3.5;
    const e = 0.25;
    const f = 0.1;
    out[0] = (z - b) * x - d * y;
    out[1] = d * x + (z - b) * y;
    out[2] = c + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x;
  },
  stepSize: 0.005,
  stepsPerPoint: 4,
  start: [0.1, 0, 0],
  spread: [0.2, 0.2, 0.2],
  centre: [0, 0, 0.65],
  scale: 170,
  limit: 20,
};

// halvorsen
const halvorsen: System = {
  name: "halvorsen",
  derivative: (x, y, z, out) => {
    const a = 1.4;
    out[0] = -a * x - 4 * y - 4 * z - y * y;
    out[1] = -a * y - 4 * z - 4 * x - z * z;
    out[2] = -a * z - 4 * x - 4 * y - x * x;
  },
  stepSize: 0.0025,
  stepsPerPoint: 4,
  start: [-1.48, -1.51, 2.04],
  spread: [0.05, 0.05, 0.05],
  centre: [-3, -3, -3],
  scale: 22,
  limit: 100,
};

// thomas
const thomas: System = {
  name: "thomas",
  derivative: (x, y, z, out) => {
    const b = 0.208186;
    out[0] = Math.sin(y) - b * x;
    out[1] = Math.sin(z) - b * y;
    out[2] = Math.sin(x) - b * z;
  },
  stepSize: 0.025,
  stepsPerPoint: 6,
  start: [1, 0.5, -0.7],
  spread: [0.15, 0.15, 0.15],
  centre: [1.9, 1.9, 1.9],
  scale: 70,
  limit: 40,
};

export const systems: readonly System[] = [lorenz, aizawa, halvorsen, thomas];