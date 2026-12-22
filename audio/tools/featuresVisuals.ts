// live plots: waveform, onset envelope and log-frequency spectrogram (dB)
// every analysis frame is stored as one column of a history, the plots redraw the part of the history in view
// at the chosen zoom, so zooming and looking back always give the same picture

import type { Features } from "../featuresExtraction";
import { bandRanges } from "../helpers";
import { colours, ramp } from "./palette";

const rangeDb = 80; // spectrogram dynamic range below the recent peak
const silenceFloor = 1; // spectrum peak never goes below this, so silence stays dark
const zoomLevels = [1, 2, 4, 8]; // pixel columns per analysis frame, more = zoomed in on a shorter time
const historyFrames = 8192; // frames kept for looking back, about 190 s
const pieces = Math.max(...zoomLevels); // the waveform of a frame is stored as this many min/max pieces

// canvas helper
function getPlot(id: string) {
  const view = document.getElementById(id);
  if (!(view instanceof HTMLCanvasElement)) throw new Error(`Missing canvas #${id}`);
  const context = view.getContext("2d");
  if (!context) throw new Error(`Could not draw on canvas #${id}`);
  return { view, context };
}

// spectrum rows: the fft spectrum resampled to log-spaced rows, row 0 is the lowest frequency (bin 1)
function logRows(spectrum: Float32Array, out: Float32Array): void {
  const rows = out.length;
  const lastBin = spectrum.length - 1;
  const halfStep = Math.pow(lastBin, 0.5 / (rows - 1)); // half a row, as a frequency ratio

  for (let i = 0; i < rows; i++) {
    const centre = Math.pow(lastBin, i / (rows - 1));
    const low = centre / halfStep;
    const high = centre * halfStep;

    // many bins in one row: loudest one, few bins: interpolate between neighbours
    let magnitude = 0;
    if (high - low >= 1) {
      for (let bin = Math.ceil(low); bin <= Math.min(Math.floor(high), lastBin); bin++) {
        magnitude = Math.max(magnitude, spectrum[bin]);
      }
    } else {
      const bin = Math.min(Math.floor(centre), lastBin - 1);
      magnitude = spectrum[bin] + (spectrum[bin + 1] - spectrum[bin]) * (centre - bin);
    }
    out[i] = magnitude;
  }
}

export function createFeatureVisuals() {
  const waveform = getPlot("waveform");
  const spectrogram = getPlot("spectrogram");
  const envelope = getPlot("onset-envelope");
  const width = waveform.view.width;

  // history, one slot per analysis frame, already scaled to 0..1 so a later zoom does not depend on the peaks of that moment
  const rows = spectrogram.view.height;
  const waveMin = new Float32Array(historyFrames * pieces);
  const waveMax = new Float32Array(historyFrames * pieces);
  const strengths = new Float32Array(historyFrames);
  const thresholds = new Float32Array(historyFrames);
  const heat = new Uint8Array(historyFrames * rows);
  const magnitudes = new Float32Array(rows);
  let count = 0; // frames stored since the start

  // slow peak followers keep the plots readable for quiet and loud audio
  let waveformPeak = 0.05;
  let spectrumPeak = silenceFloor;
  let envelopePeak = 0.2;

  // spectrogram colours as ready-made pixels
  const background = 0xff000000 | (parseInt(colours.card.slice(5, 7), 16) << 16) | (parseInt(colours.card.slice(3, 5), 16) << 8) | parseInt(colours.card.slice(1, 3), 16);
  const palette = new Uint32Array(256).map((_, i) => {
    const [r, g, b] = ramp(i / 255);
    return 0xff000000 | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
  });
  const image = spectrogram.context.createImageData(width, rows);
  const pixels = new Uint32Array(image.data.buffer);

  // view: zoom, freeze and how far back the view is
  let zoom = 1;
  let frozen = false;
  let offset = 0; // frames between the newest frame and the right edge of the view
  const maxOffset = () => Math.max(0, Math.min(count, historyFrames) - width / zoom);

  const bar = document.createElement("div");
  bar.className = "zoom";
  bar.innerHTML = `Zoom ${zoomLevels.map((level) => `<button data-zoom="${level}">${level}×</button>`).join("")}
    <button data-freeze="1" class="freeze">Freeze</button><button data-freeze="0">Unfreeze</button>`;
  document.getElementById("signals")?.prepend(bar);

  function showButtons() {
    bar.querySelectorAll<HTMLElement>("[data-zoom]").forEach((b) => b.classList.toggle("on", Number(b.dataset.zoom) === zoom));
    bar.querySelectorAll<HTMLElement>("[data-freeze]").forEach((b) => b.classList.toggle("on", (b.dataset.freeze === "1") === frozen));
    [waveform, envelope, spectrogram].forEach(({ view }) => view.classList.toggle("scrubbable", frozen));
  }

  // frozen: the picture stays where it is while the music goes on, unfrozen: back to the newest frame
  function setFrozen(value: boolean) {
    frozen = value;
    if (!frozen) offset = 0;
    showButtons();
    draw();
  }

  bar.onclick = (event) => {
    const { zoom: level, freeze } = (event.target as HTMLElement).dataset;
    if (level) {
      zoom = Number(level);
      offset = Math.min(offset, maxOffset());
      showButtons();
      draw();
    }
    if (freeze) setFrozen(freeze === "1");
  };

  // look back by dragging a plot, or with a sideways scroll, only while frozen
  function look(pixels: number) {
    if (!frozen) return;
    offset = Math.min(maxOffset(), Math.max(0, offset + pixels / zoom));
    draw();
  }
  for (const { view } of [waveform, envelope, spectrogram]) {
    const pixelsPerCss = () => view.width / view.clientWidth;
    let dragFrom: number | null = null;
    view.onpointerdown = (event) => {
      if (!frozen) return;
      dragFrom = event.clientX;
      view.setPointerCapture(event.pointerId);
    };
    view.onpointermove = (event) => {
      if (dragFrom === null) return;
      look((event.clientX - dragFrom) * pixelsPerCss());
      dragFrom = event.clientX;
    };
    view.onpointerup = view.onpointercancel = () => (dragFrom = null);
    view.addEventListener(
      "wheel",
      (event) => {
        const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (!frozen || !delta) return; // plain vertical scrolling still scrolls the page
        event.preventDefault();
        look(-delta * pixelsPerCss());
      },
      { passive: false },
    );
  }

  // band marks on the spectrogram: dashed lines where the bands meet and the name of each band
  const marked = document.createElement("div");
  marked.className = "plot";
  spectrogram.view.replaceWith(marked);
  marked.appendChild(spectrogram.view);
  let markedRate = 0;

  function markBands(sampleRate: number, lastBin: number) {
    markedRate = sampleRate;
    marked.querySelectorAll(".mark").forEach((mark) => mark.remove());
    if (!sampleRate) return;

    // the rows are log-spaced from bin 1 to the last bin, the same as in logRows
    const binHz = sampleRate / (2 * (lastBin + 1));
    const top = (hz: number) => `${(1 - Math.log(Math.max(hz, binHz) / binHz) / Math.log(lastBin)) * 100}%`;
    const add = (className: string, hz: number, text = "") => {
      marked.insertAdjacentHTML("beforeend", `<div class="mark ${className}" style="top:${top(hz)}">${text}</div>`);
    };
    for (const name of ["bass", "mid", "treble"] as const) {
      const [low, high] = bandRanges[name];
      add("name", Math.sqrt(Math.max(low, binHz) * high), name);
      if (name !== "treble") add("edge", high);
    }
  }

  // store one analysis frame in the history
  function store(features: Readonly<Features>) {
    const slot = count % historyFrames;

    // waveform: min and max of each piece of the frame
    const samples = features.waveform;
    let framePeak = 0;
    for (const sample of samples) framePeak = Math.max(framePeak, Math.abs(sample));
    waveformPeak = Math.max(waveformPeak * 0.9995, framePeak, 0.05);
    const size = samples.length / pieces;
    for (let i = 0; i < pieces; i++) {
      let min = 0;
      let max = 0;
      for (const sample of samples.subarray(Math.round(i * size), Math.round((i + 1) * size))) {
        min = Math.min(min, sample);
        max = Math.max(max, sample);
      }
      waveMin[slot * pieces + i] = min / waveformPeak;
      waveMax[slot * pieces + i] = max / waveformPeak;
    }

    // spectrogram: log frequency, colour = dB below the recent peak
    logRows(features.spectrum, magnitudes);
    for (let row = 0; row < rows; row++) spectrumPeak = Math.max(spectrumPeak, magnitudes[row]);
    spectrumPeak = Math.max(spectrumPeak * 0.999, silenceFloor);
    for (let row = 0; row < rows; row++) {
      const db = 20 * Math.log10(Math.max(magnitudes[row], 1e-9) / spectrumPeak);
      heat[slot * rows + row] = Math.round(Math.min(1, Math.max(0, (db + rangeDb) / rangeDb)) * 255);
    }

    // onset envelope and its threshold
    envelopePeak = Math.max(features.onsetStrength, envelopePeak * 0.998, 0.2);
    strengths[slot] = features.onsetStrength / envelopePeak;
    thresholds[slot] = Math.min(1, features.onsetThreshold / envelopePeak);
    count++;
  }

  // draw the part of the history in view: frame f sits at x = width - (edge - f) * zoom
  function draw() {
    const edge = count - offset;
    const first = Math.max(0, count - historyFrames, Math.floor(edge - width / zoom) - 1);
    const last = Math.min(count - 1, Math.ceil(edge) - 1);
    const xOf = (frame: number) => width - (edge - frame) * zoom;

    // waveform: filled min/max columns, a frame is `zoom` columns wide and each column takes its share of the pieces
    {
      const { view, context } = waveform;
      const middle = view.height / 2;
      const share = pieces / zoom;
      context.fillStyle = colours.card;
      context.fillRect(0, 0, view.width, view.height);
      context.fillStyle = colours.text;
      for (let f = first; f <= last; f++) {
        const slot = f % historyFrames;
        for (let j = 0; j < zoom; j++) {
          let min = 0;
          let max = 0;
          for (let p = j * share; p < (j + 1) * share; p++) {
            min = Math.min(min, waveMin[slot * pieces + p]);
            max = Math.max(max, waveMax[slot * pieces + p]);
          }
          const top = middle - max * middle;
          context.fillRect(Math.round(xOf(f)) + j, top, 1, Math.max(1, (max - min) * middle));
        }
      }
    }

    // onset envelope: the detector's strength as a bright line, an onset is where it goes above the dim threshold line
    {
      const { view, context } = envelope;
      context.fillStyle = colours.card;
      context.fillRect(0, 0, view.width, view.height);
      const line = (values: Float32Array, colour: string, lineWidth: number) => {
        context.strokeStyle = colour;
        context.lineWidth = lineWidth;
        context.beginPath();
        for (let f = first; f <= last; f++) {
          const y = 1 + (1 - values[f % historyFrames]) * (view.height - 3);
          if (f === first) context.moveTo(xOf(f) + zoom / 2, y);
          else context.lineTo(xOf(f) + zoom / 2, y);
        }
        context.stroke();
      };
      line(thresholds, colours.dim, 1);
      line(strengths, colours.text, 1.5);
    }

    // spectrogram: one column of pixels at a time
    for (let x = 0; x < width; x++) {
      const f = Math.floor(edge - (width - x) / zoom);
      const live = f >= Math.max(0, count - historyFrames) && f < count;
      const base = (f % historyFrames) * rows;
      for (let row = 0; row < rows; row++) pixels[(rows - 1 - row) * width + x] = live ? palette[heat[base + row]] : background;
    }
    spectrogram.context.putImageData(image, 0, 0);
  }

  // forget everything
  function reset() {
    count = 0;
    waveformPeak = 0.05;
    spectrumPeak = silenceFloor;
    envelopePeak = 0.2;
    setFrozen(false);
  }

  reset();

  // one call per analysis frame
  return (features: Readonly<Features>) => {
    if (!features.running) {
      if (markedRate) markBands(0, 0);
      if (count > 0 || frozen) reset();
      return;
    }
    if (features.sampleRate !== markedRate) markBands(features.sampleRate, features.spectrum.length - 1);
    store(features);

    // frozen: keep the picture still, it only moves when the oldest frame drops out of the history
    if (!frozen) return draw();
    const next = Math.min(maxOffset(), offset + 1);
    const moved = next !== offset + 1;
    offset = next;
    if (moved) draw();
  };
}