// Trimmed card foley followed by the twelve-second printing press recording.
// Each entry contains a start time, duration and relative volume.
const cues = {
  flip: [0, .48, .5],
  drag: [.5, .48, .28],
  release: [1, .46, .27],
  clack: [11.44, .18, .34],
  paper: [1.77, 1.48, .82],
  pins: [3.82, .68, .61],
  ink: [7.05, 1.33, .83],
  pull: [9.25, .72, .33],
  lock: [11.42, .27, .72],
};

export function createTeamCardAudio(context) {
  let buffer;
  let loading;
  const effects = new Set();
  const lastCue = new Map();

  function prepare() {
    if (buffer) return Promise.resolve();
    loading ??= fetch("/audio/team-press.mp3")
      .then((response) => {
        if (!response.ok) throw new Error("Cannot load card audio");
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes))
      .then((decoded) => { buffer = decoded; })
      .finally(() => { loading = undefined; });
    return loading;
  }

  function release(channel, fade) {
    const now = context.currentTime;
    const volume = channel.gain.gain;
    if (volume.cancelAndHoldAtTime) volume.cancelAndHoldAtTime(now);
    else {
      const gain = volume.value;
      volume.cancelScheduledValues(now);
      volume.setValueAtTime(gain, now);
    }
    volume.linearRampToValueAtTime(0, now + fade);
    channel.source.stop(now + fade + .016);
  }

  function useBuffer() {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    return { source, gain };
  }

  function play(cue, rate = 1) {
    if (!buffer || context.state !== "running") return;
    const entry = cues[cue];
    if (!entry) return;
    const now = context.currentTime;
    const minGap = cue === "clack" ? .055 : .18;
    if (now - (lastCue.get(cue) ?? -1) < minGap) return;
    lastCue.set(cue, now);
    const channel = useBuffer();
    effects.add(channel);
    const [offset, duration, gain] = entry;
    channel.source.playbackRate.value = Math.max(.75, Math.min(1.5, rate));
    channel.gain.gain.setValueAtTime(gain, now);
    channel.gain.gain.setValueAtTime(gain, now + duration - .04);
    channel.gain.gain.linearRampToValueAtTime(0, now + duration);
    channel.source.onended = () => {
      effects.delete(channel);
      channel.source.disconnect();
      channel.gain.disconnect();
    };
    channel.source.start(now, offset, duration);
  }

  function stop() {
    for (const channel of effects) release(channel, .04);
    effects.clear();
  }

  return { prepare, play, stop };
}
