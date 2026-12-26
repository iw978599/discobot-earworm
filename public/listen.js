// Hands the page what the microphone hears, in blocks, each with the time it was heard.
class Listen extends AudioWorkletProcessor {
  constructor() { super(); this.block = new Float32Array(2048); this.count = 0; this.start = 0; }
  process([input]) {
    if (!this.count) this.start = currentTime;
    if (input[0]) this.block.set(input[0], this.count); else this.block.fill(0, this.count, this.count + 128);
    this.count += 128;
    if (this.count >= 2048) { this.port.postMessage({ time: this.start, block: this.block }, [this.block.buffer]); this.block = new Float32Array(2048); this.count = 0; }
    return true;
  }
}
registerProcessor('listen', Listen);
