// mapping for onsets, for now at shockwaves
import type { Application } from "pixi.js";
import { Grid } from "../main classes/grid";
import { Vector } from "../auxilliary files/vector";
import { onFeatures } from "../../../audio/featuresExtraction";

const HISTORY_SIZE = 20;
const MIN_HISTORY_SIZE = 5;
const STRENGTH_MULTIPLIER = 1.25;

export function linkOnsetsToShockwaves(app: Application, grid: Grid): () => void {
  const recentStrengths: number[] = [];

  return onFeatures((features) => {
    if (!features.running) {
      recentStrengths.length = 0;
      return;
    }

    if (!features.onset) return;

    const strength = features.onsetStrength;

    if (recentStrengths.length >= MIN_HISTORY_SIZE) {
      const average =
        recentStrengths.reduce((sum, value) => sum + value, 0) /
        recentStrengths.length;

      const relativeStrength = strength / average;

      if (relativeStrength >= STRENGTH_MULTIPLIER) {
        const scale = Math.min(0.5, 0.7 + relativeStrength * 0.25);
        const position = new Vector(
          Math.random() * app.screen.width,
          Math.random() * app.screen.height
        );

        grid.createShockwave(position, scale);
      }
    }

    recentStrengths.push(strength);
    if (recentStrengths.length > HISTORY_SIZE) {
      recentStrengths.shift();
    }
  });
}