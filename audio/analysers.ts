// web audio analysers next to meyda: a sharp one for the harmony and a left / right pair for the stereo

export const harmonySize = 8192; // about 5 hz per bin, enough to separate the notes
export const stereoSize = 1024;

export function createAnalysers(context: AudioContext, source: AudioNode) {
  const make = (size: number) => {
    const analyser = context.createAnalyser();
    analyser.fftSize = size;
    analyser.smoothingTimeConstant = 0;
    return analyser;
  };
  const mono = make(harmonySize);
  const left = make(stereoSize);
  const right = make(stereoSize);

  // a mono source is copied to both channels, so it reads as centred
  const stereoInput = context.createGain();
  stereoInput.channelCount = 2;
  stereoInput.channelCountMode = "explicit";
  stereoInput.channelInterpretation = "speakers";
  const splitter = context.createChannelSplitter(2);

  source.connect(mono);
  source.connect(stereoInput);
  stereoInput.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);

  const data = {
    monoDb: new Float32Array(mono.frequencyBinCount),
    leftDb: new Float32Array(left.frequencyBinCount),
    rightDb: new Float32Array(right.frequencyBinCount),
    left: new Float32Array(stereoSize),
    right: new Float32Array(stereoSize),
  };
  // fills and returns the data, call once per frame
  return () => {
    mono.getFloatFrequencyData(data.monoDb);
    left.getFloatFrequencyData(data.leftDb);
    right.getFloatFrequencyData(data.rightDb);
    left.getFloatTimeDomainData(data.left);
    right.getFloatTimeDomainData(data.right);
    return data;
  };
}
export type Channels = ReturnType<ReturnType<typeof createAnalysers>>;