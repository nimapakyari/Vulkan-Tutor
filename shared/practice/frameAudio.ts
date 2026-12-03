// Serialized inside the isolated activity document.
export function installFrameAudio(initialMuted: boolean) {
  const activityLevel = .32;
  let muted = initialMuted;
  let interacted = false;
  const destinations = new Map<BaseAudioContext, GainNode>();
  const playing = new Map<HTMLMediaElement, { sync: () => void; release: () => void }>();

  const gain = () => muted || !interacted ? 0 : activityLevel;
  const syncOutputs = () => {
    for (const [context, gate] of destinations) if (context.state !== "closed") gate.gain.value = gain();
    for (const { sync } of playing.values()) sync();
  };
  const gestures = ["pointerdown", "keydown", "click"];
  const enableAudio = (event: Event) => {
    if (!event.isTrusted) return;
    interacted = true;
    for (const name of gestures) document.removeEventListener(name, enableAudio, true);
    syncOutputs();
  };
  for (const name of gestures) document.addEventListener(name, enableAudio, true);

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
        gate.gain.value = gain();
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
      const authoredVolume = media.volume;
      const startedByLearner = interacted;
      const sync = () => { media.muted = muted || !startedByLearner || authoredMuted; };
      const protect = () => {
        if (media.volume > activityLevel) media.volume = activityLevel;
        if ((muted || !startedByLearner) && !media.muted) media.muted = true;
      };
      const release = () => {
        playing.delete(media);
        media.removeEventListener("volumechange", protect);
        media.removeEventListener("pause", release);
        media.removeEventListener("ended", release);
        media.removeEventListener("error", release);
        media.muted = authoredMuted;
        media.volume = authoredVolume;
      };
      media.addEventListener("pause", release);
      media.addEventListener("ended", release);
      media.addEventListener("error", release);
      media.addEventListener("volumechange", protect);
      entry = { sync, release };
      playing.set(media, entry);
      sync();
      protect();
    }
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
      syncOutputs();
      if (muted) document.dispatchEvent(new Event("vulkan-mute"));
    },
  };
}
