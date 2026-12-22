// stereo position of each band (-1 left, 0 centre, 1 right) and the stereo width (0 mono, 1 wide)

import { bandRanges, binRange, rateOf } from "./helpers";
import type { Channels } from "./analysers";

const smoothSec = 0.3;

export const emptyStereo = () => ({ bass: 0, mid: 0, treble: 0, width: 0 });
export type Stereo = ReturnType<typeof emptyStereo>;

// call the returned function once per frame with the left / right data from the analysers
export function createStereo(out: Stereo, sampleRate: number, size: number, frameSec: number) {
  const rate = rateOf(smoothSec, frameSec);

  const bands = (Object.keys(bandRanges) as (keyof typeof bandRanges)[]).map((name) => {
    const [low, high] = bandRanges[name];
    const [first, last] = binRange(low, high, sampleRate, size);
    return { name, first, last, difference: 0, total: 0 };
  });
  let side = 0;
  let middle = 0;

  return (channels: Channels): void => {
    // position: right minus left over right plus left, averaged by power so quiet moments count little
    for (const band of bands) {
      let left = 0;
      let right = 0;
      for (let k = band.first; k < band.last; k++) {
        left += Math.pow(10, channels.leftDb[k] / 10);
        right += Math.pow(10, channels.rightDb[k] / 10);
      }
      band.difference += rate * (right - left - band.difference);
      band.total += rate * (right + left - band.total);
      out[band.name] = band.total > 1e-10 ? band.difference / band.total : 0;
    }

    // width: side power over mid plus side power
    let sidePower = 0;
    let middlePower = 0;
    for (let i = 0; i < size; i++) {
      const sum = channels.left[i] + channels.right[i];
      const difference = channels.left[i] - channels.right[i];
      middlePower += sum * sum;
      sidePower += difference * difference;
    }
    side += rate * (sidePower - side);
    middle += rate * (middlePower - middle);
    out.width = side + middle > 1e-10 ? side / (side + middle) : 0;
  };
}