// the instruments of the tools page: harmony, tempo, levels, hits, stereo and energy

import type { Features } from "../../featuresExtraction";
import { createBeatRing } from "./beatRing";
import { createCard } from "./canvas";
import { createEnergyGraph } from "./energyGraph";
import { createHarmonyWheel } from "./harmonyWheel";
import { createHitPads } from "./hitPads";
import { createLevelMeters } from "./levelMeters";
import { createStereoPosition } from "./stereoPosition";

export function createInstrumentPanel(parent: HTMLElement) {
  const harmony = createHarmonyWheel(createCard(parent, "Harmony", "harmony"));
  const tempo = createBeatRing(createCard(parent, "Tempo", "tempo"));
  const levels = createLevelMeters(createCard(parent, "Levels", "levels"));
  const hits = createHitPads(createCard(parent, "Hits", "hits"));
  const stereo = createStereoPosition(createCard(parent, "Stereo", "stereo"));
  const energy = createEnergyGraph(createCard(parent, "Energy over time", "energy"));

  // one call per analysis frame
  return (f: Readonly<Features>) => {
    harmony(f.harmony);
    tempo(f.rhythm);
    levels(f.loudness, f.bands.bass, f.bands.mid, f.bands.treble, f.spectralCentroid);
    hits([f.onset, f.bands.bassOnset, f.bands.midOnset, f.bands.trebleOnset]);
    stereo(f.stereo);
    energy(f.dynamics, f.running);
  };
}