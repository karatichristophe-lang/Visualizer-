// lorenz visualiser settings: one place to tune the look and the audio links
// (the equations, sizes and start points of each attractor are in systems.ts)

export const attractorSettings = {
  // simulation
  pointsPerSecond: 720, // 12 points per frame at 60 fps
  trailLength: 1800, // points kept before the oldest one disappears
  segmentsPerStroke: 20, // trail segments drawn with the same width, colour and fade (speed)

  // look (sizes are for a 600 px window and scale with the window)
  hueSpeed: 0.15, // degrees of hue per point
  rotationSpeed: 0.36, // radians per second
  verticalOffset: 20, // pixels
  headSize: 6, // pixels

  // audio links
  speedRange: [0.6, 2.2], // simulation speed, quiet to loud
  hueSpeedRange: [0.05, 0.45], // colour cycling speed, dark to bright sound
  brightnessHz: [200, 5000], // spectral centroid range used for "bright sound"
  onsetHueJump: 40, // degrees of hue added on every onset
} as const;