const CHUNK_SAMPLES = 512;

class PitchCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(CHUNK_SAMPLES);
    this.chunkLength = 0;
    this.chunkStartTime = 0;
    this.generation = 0;
    this.audioPort = null;
    this.port.onmessage = (event) => {
      if (event.data?.type === "connect") {
        this.audioPort = event.data.port;
        this.audioPort.start();
      } else if (event.data?.type === "reset") {
        this.generation = event.data.generation;
        this.chunkLength = 0;
      }
    };
  }

  process(inputs, outputs) {
    for (const output of outputs) {
      for (const channel of output) channel.fill(0);
    }
    const input = inputs[0]?.[0];
    if (!input) {
      this.chunkLength = 0;
      return true;
    }

    let offset = 0;
    while (offset < input.length) {
      if (this.chunkLength === 0) {
        this.chunkStartTime = currentTime + offset / sampleRate;
      }
      const count = Math.min(CHUNK_SAMPLES - this.chunkLength, input.length - offset);
      this.chunk.set(input.subarray(offset, offset + count), this.chunkLength);
      this.chunkLength += count;
      offset += count;
      if (this.chunkLength !== CHUNK_SAMPLES) continue;

      const samples = this.chunk;
      this.audioPort?.postMessage(
        {
          type: "audio",
          generation: this.generation,
          sampleRate,
          startTime: this.chunkStartTime,
          samples,
        },
        [samples.buffer],
      );
      this.chunk = new Float32Array(CHUNK_SAMPLES);
      this.chunkLength = 0;
    }
    return true;
  }
}

registerProcessor("pitch-capture", PitchCaptureProcessor);
