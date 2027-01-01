// Batch microphone samples to keep meter updates off the audio thread.
class Mic extends AudioWorkletProcessor {
  block = new Float32Array(2048);
  offset = 0;
  process(inputs) {
    const samples = inputs[0]?.[0];
    if (samples)
      for (const sample of samples) {
        this.block[this.offset++] = sample;
        if (this.offset === this.block.length) {
          this.port.postMessage(this.block);
          this.offset = 0;
        }
      }
    return true;
  }
}
registerProcessor("mic", Mic);
