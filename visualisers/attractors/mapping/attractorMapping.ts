// audio features -> attractor controls
//   note -> colour, intensity and tempo -> speed, tempo and beat -> rotation, bass -> size, build -> trail length

import { features, onFeatures } from "../../../audio/featuresExtraction";
import type { Attractor } from "../attractor";
import type { TrailView } from "../trailView";
import { attractorSettings as s } from "../settings";

// helpers
const lerp = (range: readonly [number, number], t: number) => range[0] + (range[1] - range[0]) * t;
const clamp = (t: number, low: number, high: number) => Math.min(high, Math.max(low, t));
const clamp01 = (t: number) => clamp(t, 0, 1);
const approach = (current: number, target: number, deltaMS: number, ms: number) =>
  current + (target - current) * (1 - Math.exp(-deltaMS / ms));

export function linkAudioToAttractor(attractor: Attractor, view: TrailView) {
  let kick = 0; // 1 on a bass onset, falls back to 0
  let rotation: number = s.rotationSpeed; // smoothed rotation speed, before the swing on the beat

  // onset: the colour jumps, then slides back to the note. bass onset: the drawing grows for a moment
  const stopListening = onFeatures((f) => {
    if (f.onset) attractor.currentHue = (attractor.currentHue + s.onsetHueJump) % 360;
    if (f.bands.bassOnset) kick = 1;
  });

  // every frame: smooth controls, back to normal when there is no audio
  const update = (deltaMS: number) => {
    let speed = 1;
    let turn: number = s.rotationSpeed;
    let swing = 0;
    let hueSpeed: number = s.hueSpeed;
    let hueTarget: number | null = null;
    let width = 1;
    let length: number = s.trailLength;

    if (features.running) {
      const { rhythm, harmony, dynamics, bands } = features;

      // tempo links fade in with the confidence of the tempo
      const [fromConfidence, toConfidence] = s.tempoConfidence;
      const tempo = rhythm.bpm > 0 ? clamp01((rhythm.bpmConfidence - fromConfidence) / (toConfidence - fromConfidence)) : 0;

      // speed: intensity of the song, and tempo (the same number of points per beat)
      const tempoSpeed = clamp(rhythm.bpm / s.referenceBpm, s.tempoSpeed[0], s.tempoSpeed[1]);
      speed = lerp(s.intensitySpeed, dynamics.intensity) * (1 + (tempoSpeed - 1) * tempo);

      // rotation: one turn every beatsPerTurn beats, with a swing on each beat
      const locked = (2 * Math.PI * rhythm.bpm) / 60 / s.beatsPerTurn;
      turn = s.rotationSpeed + (locked - s.rotationSpeed) * tempo;
      swing = s.beatSwing * rhythm.pulse * tempo;

      // colour: the note (when there is a clear one), otherwise cycling faster for brighter sound
      if (harmony.dominantNote >= 0) hueTarget = harmony.hue;
      const [low, high] = s.brightnessHz;
      const brightness = clamp01(Math.log(Math.max(features.spectralCentroid, low) / low) / Math.log(high / low));
      hueSpeed = lerp(s.hueSpeedRange, brightness);

      // size: the bass level
      width = lerp(s.bassWidth, bands.bass);

      // trail length: longer while the music builds up, shorter while it calms down
      const build = clamp(dynamics.build * s.buildGain, -1, 1);
      length = s.trailLength + build * (build > 0 ? s.trailRange[1] - s.trailLength : s.trailLength - s.trailRange[0]);
    }

    kick *= Math.exp(-deltaMS / s.kickMS);
    rotation = approach(rotation, turn, deltaMS, 300);

    attractor.speed = approach(attractor.speed, speed, deltaMS, 150);
    attractor.hueSpeed = approach(attractor.hueSpeed, hueSpeed, deltaMS, 300);
    attractor.hueTarget = hueTarget;
    attractor.trailLength = approach(attractor.trailLength, length, deltaMS, s.buildMS);
    view.rotationSpeed = rotation * (1 + swing);
    view.widthScale = approach(view.widthScale, width, deltaMS, 40);
    view.zoom = 1 + s.bassKick * kick;
  };

  return { update, dispose: stopListening };
}