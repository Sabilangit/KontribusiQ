import { createTeamCardAudio } from "./team-card-audio.js";

// Each Foley cue occupies a half-second slot in the compressed audio sprite.
const cues = {
  footstep: [{ slot: 0, duration: .19, gain: .17 }],
  task: [{ slot: 1, duration: .20, gain: .43, delay: .17 }],
  evidence: [
    { slot: 5, duration: .21, gain: .22, rate: 1.13 },
    { slot: 2, duration: .23, gain: .42, delay: .31 },
  ],
  score: [0, 1, 2].map((index) => ({
    slot: 3,
    duration: .20,
    delay: .11 + index * .14,
    rate: 1 + index * .12,
    gain: .27,
  })),
  report: [{ slot: 4, duration: .48, gain: .53, delay: .07 }],
  turn: [{ slot: 5, duration: .21, gain: .32 }],
};

export function createTeamWorkflowAudio() {
  let context;
  let card;
  let buffer;
  let loading;
  let closed = false;
  const sources = new Set();

  async function enable() {
    if (!context) {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if (!Audio) throw new Error("Web Audio unavailable");
      context = new Audio();
      card = createTeamCardAudio(context);
    }
    await context.resume();
    loading ??= buffer ? Promise.resolve(buffer) : fetch("/audio/team-workflow.mp3")
      .then((response) => {
        if (!response.ok) throw new Error("Cannot load sound effects");
        return response.arrayBuffer();
      })
      .then((file) => context.decodeAudioData(file))
      .finally(() => { loading = undefined; });
    [buffer] = await Promise.all([loading, card.prepare()]);
    loading = undefined;
  }

  function play(cue) {
    if (!buffer || closed || context.state !== "running") return;
    const now = context.currentTime;
    for (const { slot, duration, gain, delay = 0, rate = 1 } of cues[cue]) {
      const source = context.createBufferSource();
      const volume = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      volume.gain.value = gain;
      source.connect(volume);
      volume.connect(context.destination);
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        source.disconnect();
        volume.disconnect();
      };
      source.start(now + delay, slot * .5, duration);
    }
  }

  function stop() {
    for (const source of sources) source.stop();
    sources.clear();
  }

  return {
    enable, play, stop,
    painting(memberId) { card?.setMember(memberId); },
    paintingCue(cue) { card?.play(cue); },
    stopPainting() { card?.stop(); },
    destroy() {
      closed = true;
      stop();
      card?.stop();
      context?.close().catch(() => {});
    },
  };
}
