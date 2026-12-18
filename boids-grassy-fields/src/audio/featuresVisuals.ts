// spectrogram and waveform visualization for the featuresTest.html page

import type { Features } from "./featuresExtraction";

function getCanvas(id: string): HTMLCanvasElement {
  const canvas = document.getElementById(id);
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error(`Missing canvas #${id}`);
  }
  return canvas;
}

export function createFeatureVisuals() {
  const waveform = getCanvas("waveform");
  const spectrogram = getCanvas("spectrogram");
  const envelope = getCanvas("onset-envelope");

  const waveformContext = waveform.getContext("2d");
  const spectrogramContext = spectrogram.getContext("2d");
  const envelopeContext = envelope.getContext("2d");

  if (!waveformContext || !spectrogramContext || !envelopeContext) {
    throw new Error("Could not create canvas drawing contexts");
  }

  let envelopePeak = 0.1;
  let previousY = envelope.height;

  return (features: Readonly<Features>) => {
    if (!features.running) {
      waveformContext.clearRect(0, 0, waveform.width, waveform.height);
      spectrogramContext.clearRect(0, 0, spectrogram.width, spectrogram.height);
      envelopeContext.clearRect(0, 0, envelope.width, envelope.height);
      envelopePeak = 0.1;
      previousY = envelope.height;
      return;
    }

    // Draw the current waveform frame
    waveformContext.clearRect(0, 0, waveform.width, waveform.height);
    waveformContext.strokeStyle = "#000000";
    waveformContext.beginPath();

    for (let x = 0; x < waveform.width; x++) {
      const index = Math.floor((x * features.waveform.length) / waveform.width);
      const sample = Number.isFinite(features.waveform[index])
        ? features.waveform[index]
        : 0;
      const y = (0.5 - sample * 0.45) * waveform.height;

      if (x === 0) waveformContext.moveTo(x, y);
      else waveformContext.lineTo(x, y);
    }

    waveformContext.stroke();

    // Scroll the spectrogram and draw this frame's spectrum
    spectrogramContext.drawImage(spectrogram, -1, 0);
    spectrogramContext.clearRect(spectrogram.width - 1, 0, 1, spectrogram.height);

    for (let y = 0; y < spectrogram.height; y++) {
      const bin = Math.floor(
        ((spectrogram.height - y - 1) * features.spectrum.length) /
          spectrogram.height
      );
      const magnitude = Number.isFinite(features.spectrum[bin])
        ? Math.max(0, features.spectrum[bin])
        : 0;
      const brightness = Math.round(
        Math.min(1, Math.log1p(magnitude * 1000) / Math.log(1001)) * 255
      );

    const shade = 255 - brightness;
    spectrogramContext.fillStyle = `rgb(${shade} ${shade} ${shade})`;
      spectrogramContext.fillRect(
        spectrogram.width - 1,
        y,
        1,
        1
      );
    }

    // Scroll and plot the detector's onset strength
    envelopeContext.drawImage(envelope, -1, 0);
    envelopeContext.clearRect(envelope.width - 1, 0, 1, envelope.height);

    envelopePeak = Math.max(features.onsetStrength, envelopePeak * 0.995, 0.1);
    const y =
      envelope.height -
      Math.min(1, features.onsetStrength / envelopePeak) * (envelope.height - 1);

    envelopeContext.strokeStyle = features.onset ? "#585858" : "#000000";
    envelopeContext.beginPath();
    envelopeContext.moveTo(envelope.width - 2, previousY);
    envelopeContext.lineTo(envelope.width - 1, y);
    envelopeContext.stroke();
    previousY = y;
  };
}