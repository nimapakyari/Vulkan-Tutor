// Serialized inside the isolated activity document.
export function installFrameAudio(initialMuted: boolean) {
  let muted = initialMuted;
  const destinations = new Map<BaseAudioContext, GainNode>();
  const playing = new Map<HTMLMediaElement, { authoredMuted: boolean; release: () => void }>();

  if (typeof AudioNode !== "undefined") {
    const connect = AudioNode.prototype.connect;
    const disconnect = AudioNode.prototype.disconnect;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const context = this.context;
      if (args[0] !== context.destination || (typeof OfflineAudioContext !== "undefined" && context instanceof OfflineAudioContext)) {
        return Reflect.apply(connect, this, args);
      }
      let gate = destinations.get(context);
      if (!gate) {
        gate = context.createGain();
        gate.gain.value = muted ? 0 : 1;
        Reflect.apply(connect, gate, [context.destination]);
        destinations.set(context, gate);
      }
      Reflect.apply(connect, this, [gate, ...args.slice(1)]);
      return context.destination;
    } as typeof connect;
    AudioNode.prototype.disconnect = function (this: AudioNode, ...args: unknown[]) {
      const gate = destinations.get(this.context);
      return Reflect.apply(disconnect, this, gate && args[0] === this.context.destination ? [gate, ...args.slice(1)] : args);
    } as typeof disconnect;
  }

  function track(media: HTMLMediaElement) {
    let entry = playing.get(media);
    if (!entry) {
      const authoredMuted = media.muted;
      const protect = () => { if (muted && !media.muted) media.muted = true; };
      const release = () => {
        playing.delete(media);
        if (muted) media.muted = authoredMuted;
        media.removeEventListener("volumechange", protect);
        media.removeEventListener("pause", release);
        media.removeEventListener("ended", release);
        media.removeEventListener("error", release);
      };
      media.addEventListener("pause", release);
      media.addEventListener("ended", release);
      media.addEventListener("error", release);
      media.addEventListener("volumechange", protect);
      entry = { authoredMuted, release };
      playing.set(media, entry);
    }
    if (muted) media.muted = true;
    return entry.release;
  }

  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    const release = track(this);
    return play.call(this).catch((error) => {
      if (this.paused) release();
      throw error;
    });
  };
  document.addEventListener("play", (event) => {
    if (event.target instanceof HTMLMediaElement) track(event.target);
  }, true);

  return {
    isMuted: () => muted,
    setMuted: (value: boolean) => {
      if (value === muted) return;
      muted = value;
      for (const [context, gate] of destinations) if (context.state !== "closed") gate.gain.value = muted ? 0 : 1;
      for (const [media, { authoredMuted }] of playing) media.muted = muted || authoredMuted;
      if (muted) document.dispatchEvent(new Event("vulkan-mute"));
    },
  };
}
