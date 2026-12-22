// colours shared by every plot and instrument of the tools page

export const colours = {
  ink: "#0e0e0e", // page
  card: "#161616", // panels and plot backgrounds
  line: "#2d2d2d", // outlines and empty tracks
  text: "#e6e6e6",
  dim: "#8a8a8a",
  grey: "#9a9a9a", // second trace
};

// grey ramp for the spectrograms: 0 is near black, 1 is white
const stops: [number, number, number][] = [
  [14, 14, 14],
  [60, 60, 60],
  [120, 120, 120],
  [190, 190, 190],
  [255, 255, 255],
];

export function ramp(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

// colour of a note hue (0..360)
export const hueColour = (hue: number, lightness = 58) => `hsl(${hue} 85% ${lightness}%)`;