// live plots like the librosa onset tutorial: waveform, log-frequency spectrogram (dB) and onset envelope
// each plot scrolls left by one pixel column per analysis frame, black on white

import type { Features } from "../featuresExtraction";

const rangeDb = 80; // spectrogram dynamic range below the recent peak
const silenceFloor = 1; // spectrum peak never goes below this, so silence stays white

// canvas helpers
function getPlot(id: string) {
  const canvas = document.getElementById(id);
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error(`Missing canvas #${id}`);
  const context = canvas.getContext("2d");
  if (!context) throw new Error(`Could not draw on canvas #${id}`);
  return { canvas, context };
}

export function createFeatureVisuals() {
  const waveform = getPlot("waveform");
  const spectrogram = getPlot("spectrogram");
  const envelope = getPlot("onset-envelope");

  // slow peak followers keep the plots readable for quiet and loud audio
  let waveformPeak = 0.05;
  let spectrumPeak = silenceFloor;
  let envelopePeak = 0.2;
  let previousY = envelope.canvas.height - 1;

  const column = spectrogram.context.createImageData(1, spectrogram.canvas.height);

  // white background, also used to reset
  function clear({ canvas, context }: typeof waveform, x = 0, width = canvas.width) {
    context.fillStyle = "#fff";
    context.fillRect(x, 0, width, canvas.height);
  }

  // move the picture one pixel left and blank the new column
  function scroll(plot: typeof waveform) {
    plot.context.drawImage(plot.canvas, -1, 0);
    clear(plot, plot.canvas.width - 1, 1);
  }

  // waveform: filled min/max column, like librosa.display.waveshow
  function drawWaveform(samples: Float32Array) {
    const { canvas, context } = waveform;
    let min = 0;
    let max = 0;
    for (const sample of samples) {
      min = Math.min(min, sample);
      max = Math.max(max, sample);
    }
    waveformPeak = Math.max(waveformPeak * 0.9995, -min, max, 0.05);

    const middle = canvas.height / 2;
    const top = middle - (max / waveformPeak) * middle;
    const bottom = middle - (min / waveformPeak) * middle;

    scroll(waveform);
    context.fillStyle = "#000";
    context.fillRect(canvas.width - 1, top, 1, Math.max(1, bottom - top));
  }

  // spectrogram: log frequency (high at the top), grey level = dB below the recent peak (darker is louder)
  function drawSpectrogram(spectrum: Float32Array) {
    const { canvas, context } = spectrogram;
    const rows = canvas.height;
    const lastBin = spectrum.length - 1;
    const halfStep = Math.pow(lastBin, 0.5 / (rows - 1)); // half a row, as a frequency ratio

    for (let bin = 1; bin <= lastBin; bin++) spectrumPeak = Math.max(spectrumPeak, spectrum[bin]);
    spectrumPeak = Math.max(spectrumPeak * 0.999, silenceFloor);

    for (let y = 0; y < rows; y++) {
      const centre = Math.pow(lastBin, 1 - y / (rows - 1));
      const low = centre / halfStep;
      const high = centre * halfStep;

      // many bins in one row: loudest one, few bins: interpolate between neighbours
      let magnitude = 0;
      if (high - low >= 1) {
        for (let bin = Math.ceil(low); bin <= Math.floor(high); bin++) {
          magnitude = Math.max(magnitude, spectrum[bin]);
        }
      } else {
        const bin = Math.min(Math.floor(centre), lastBin - 1);
        magnitude = spectrum[bin] + (spectrum[bin + 1] - spectrum[bin]) * (centre - bin);
      }

      const db = 20 * Math.log10(Math.max(magnitude, 1e-9) / spectrumPeak);
      const grey = 255 - 255 * Math.max(0, Math.min(1, (db + rangeDb) / rangeDb));
      column.data.set([grey, grey, grey, 255], y * 4);
    }

    scroll(spectrogram);
    context.putImageData(column, canvas.width - 1, 0);
  }

  // onset envelope: the detector's strength as a line
  function drawEnvelope(strength: number) {
    const { canvas, context } = envelope;
    envelopePeak = Math.max(strength, envelopePeak * 0.998, 0.2);
    const y = 1 + (1 - strength / envelopePeak) * (canvas.height - 3);

    scroll(envelope);
    context.strokeStyle = "#000";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(canvas.width - 1.5, previousY);
    context.lineTo(canvas.width - 0.5, y);
    context.stroke();
    previousY = y;
  }

  // reset
  function reset() {
    [waveform, spectrogram, envelope].forEach((plot) => clear(plot));
    waveformPeak = 0.05;
    spectrumPeak = silenceFloor;
    envelopePeak = 0.2;
    previousY = envelope.canvas.height - 1;
  }

  reset();

  // one call per analysis frame
  return (features: Readonly<Features>) => {
    if (!features.running) return reset();
    drawWaveform(features.waveform);
    drawSpectrogram(features.spectrum);
    drawEnvelope(features.onsetStrength);
  };
}