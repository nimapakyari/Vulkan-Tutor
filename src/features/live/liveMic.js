// The render thread only batches mono input. Never route the microphone to
// the speakers. The node's silent output keeps it active in WebKit.
class LiveMic extends AudioWorkletProcessor {
  frame = new Float32Array(Math.round(sampleRate / 50));
  offset = 0;

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i++) {
      this.frame[this.offset++] = channel[i];
      if (this.offset === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(Math.round(sampleRate / 50));
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("vulkan-live-mic", LiveMic);
