class LectureCapture extends AudioWorkletProcessor {
  buffer = new Float32Array(sampleRate * 24);
  length = 0;
  active = true;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.active = false;
      if (this.length) this.send();
      this.port.postMessage(null);
    };
  }

  send() {
    const samples = this.length === this.buffer.length ? this.buffer : this.buffer.slice(0, this.length);
    this.port.postMessage(samples, [samples.buffer]);
    this.buffer = new Float32Array(sampleRate * 24);
    this.length = 0;
  }

  process(inputs) {
    if (!this.active) return false;
    const samples = inputs[0]?.[0];
    if (!samples) return true;
    const count = Math.min(samples.length, this.buffer.length - this.length);
    this.buffer.set(samples.subarray(0, count), this.length);
    this.length += count;
    if (this.length === this.buffer.length) this.send();
    if (count < samples.length) {
      this.buffer.set(samples.subarray(count));
      this.length = samples.length - count;
    }
    return true;
  }
}

registerProcessor('curve-lecture-capture', LectureCapture);
