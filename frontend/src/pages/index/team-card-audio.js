const beds = { naila: 0, ridho: 6, sabil: 12, raihan: 18 };
const cues = { flip: 24, drag: 24.5, release: 25 };

export function createTeamCardAudio(context) {
  let buffer;
  let loading;
  let ambience;
  let activeMember;
  const effects = new Set();
  const lastCue = new Map();

  function prepare() {
    if (buffer) return Promise.resolve();
    loading ??= fetch("/audio/team-paintings.mp3")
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

  function setMember(memberId) {
    if (ambience && activeMember !== memberId) {
      release(ambience, .18);
      ambience = undefined;
      activeMember = undefined;
    }
    if (!memberId || ambience || !buffer || context.state !== "running") return;
    const now = context.currentTime;
    const channel = useBuffer();
    const start = beds[memberId];
    channel.source.loop = true;
    channel.source.loopStart = start;
    channel.source.loopEnd = start + 6;
    channel.gain.gain.setValueAtTime(0, now);
    channel.gain.gain.linearRampToValueAtTime(.29, now + .37);
    channel.source.onended = () => {
      channel.source.disconnect();
      channel.gain.disconnect();
    };
    channel.source.start(now, start);
    ambience = channel;
    activeMember = memberId;
  }

  function play(cue) {
    if (!buffer || context.state !== "running") return;
    const now = context.currentTime;
    if (now - (lastCue.get(cue) ?? -1) < .18) return;
    lastCue.set(cue, now);
    const channel = useBuffer();
    effects.add(channel);
    channel.gain.gain.value = cue === "flip" ? .52 : .34;
    channel.source.onended = () => {
      effects.delete(channel);
      channel.source.disconnect();
      channel.gain.disconnect();
    };
    channel.source.start(now, cues[cue], .49);
  }

  function stop(includeEffects = true) {
    setMember(undefined);
    if (includeEffects) {
      for (const channel of effects) release(channel, .04);
      effects.clear();
    }
  }

  return { prepare, setMember, play, stop };
}
