// audio features -> attractor controls
//   loudness -> simulation speed, brightness of the sound -> colour cycling speed, onset -> colour jump

import { features, onFeatures } from "../../../audio/featuresExtraction";
import type { Attractor } from "../attractor";
import { attractorSettings as s } from "../settings";

// helpers
const lerp = (range: readonly [number, number], t: number) => range[0] + (range[1] - range[0]) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const approach = (current: number, target: number, deltaMS: number, ms: number) =>
  current + (target - current) * (1 - Math.exp(-deltaMS / ms));

// loudness has no fixed scale, so it is compared with the quietest and loudest values of the last seconds
class RangeFollower {
  private low = 0;
  private high = 0;
  private started = false;

  reset(): void {
    this.started = false;
  }

  // 0 = quiet, 1 = loud
  next(value: number, deltaMS: number): number {
    if (!this.started) {
      this.low = this.high = value;
      this.started = true;
    }
    const drift = 1 - Math.exp(-deltaMS / 8000);
    this.high = value > this.high ? value : this.high + (value - this.high) * drift;
    this.low = value < this.low ? value : this.low + (value - this.low) * drift;
    return clamp01((value - this.low) / Math.max(this.high - this.low, 6));
  }
}

export function linkAudioToAttractor(attractor: Attractor) {
  const loudness = new RangeFollower();

  // onset: the colour jumps, and the jump travels along the trail
  const stopListening = onFeatures((f) => {
    if (f.onset) attractor.currentHue = (attractor.currentHue + s.onsetHueJump) % 360;
  });

  // every frame: smooth controls, back to normal when there is no audio
  const update = (deltaMS: number) => {
    let speed: number = 1;
    let hueSpeed: number = s.hueSpeed;

    if (features.running) {
      speed = lerp(s.speedRange, loudness.next(features.loudness, deltaMS));

      const [low, high] = s.brightnessHz;
      const brightness = clamp01(Math.log(Math.max(features.spectralCentroid, low) / low) / Math.log(high / low));
      hueSpeed = lerp(s.hueSpeedRange, brightness);
    } else {
      loudness.reset();
    }

    attractor.speed = approach(attractor.speed, speed, deltaMS, 150);
    attractor.hueSpeed = approach(attractor.hueSpeed, hueSpeed, deltaMS, 300);
  };

  return { update, dispose: stopListening };
}