// attractor visualiser settings: one place to tune the look and the audio links
// (the equations, sizes and start points of each attractor are in systems.ts)

export const attractorSettings = {
  // simulation
  pointsPerSecond: 720, // 12 points per frame at 60 fps
  trailLength: 1800, // points shown in a steady passage
  trailRange: [900, 3000], // fewest and most points shown (the most is also the size of the buffer)
  segmentsPerStroke: 20, // trail segments drawn with the same width, colour and fade (speed)

  // look (sizes are for a 600 px window and scale with the window)
  hueSpeed: 0.15, // degrees of hue per point, when there is no clear note
  rotationSpeed: 0.36, // radians per second, when there is no tempo
  verticalOffset: 20, // pixels
  headSize: 6, // pixels

  // audio links: colour
  hueFollow: 0.012, // how fast the colour moves to the colour of the note, per point
  hueSpeedRange: [0.05, 0.45], // colour cycling speed (no clear note), dark to bright sound
  brightnessHz: [200, 5000], // spectral centroid range used for "bright sound"
  onsetHueJump: 40, // degrees of hue added on every onset, the colour then slides back to the note

  // audio links: speed and rotation
  intensitySpeed: [0.7, 1.5], // simulation speed, calm to intense
  tempoSpeed: [0.6, 1.5], // smallest and largest speed factor from the tempo
  referenceBpm: 120, // at this tempo the speed factor from the tempo is 1
  tempoConfidence: [0.3, 0.7], // tempo links fade in between these confidences
  beatsPerTurn: 32, // one full rotation per this many beats
  beatSwing: 3, // extra rotation speed on a beat, 0 = none

  // audio links: size and trail
  bassWidth: [0.8, 1.8], // width of the trail and head, no bass to full bass
  bassKick: 0.05, // the drawing grows this much on a bass onset
  kickMS: 150, // and falls back in about this time
  buildGain: 2, // build is multiplied by this, then 1 = longest trail, -1 = shortest
  buildMS: 1500, // the trail length changes slowly, in about this time
} as const;