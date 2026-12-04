import { PitchSampler } from "@/core/pitch-sampler";

interface ResetMessage {
  type: "reset";
  generation: number;
}

interface AudioMessage {
  type: "audio";
  generation: number;
  sampleRate: number;
  startTime: number;
  samples: Float32Array;
}

type InputMessage = ResetMessage | AudioMessage;

interface ConnectMessage {
  type: "connect";
  port: MessagePort;
}

let generation = 0;
let sampler: PitchSampler | null = null;
let samplerRate = 0;

function handleInput(message: InputMessage): void {
  if (message.type === "reset") {
    generation = message.generation;
    sampler?.reset();
    return;
  }
  if (message.generation !== generation) return;
  if (!sampler || samplerRate !== message.sampleRate) {
    samplerRate = message.sampleRate;
    sampler = new PitchSampler(samplerRate);
  }
  const readings = sampler.push(message.samples, message.startTime);
  if (readings.length) {
    self.postMessage({ type: "readings", generation, readings });
  }
}

self.onmessage = (event: MessageEvent<InputMessage | ConnectMessage>) => {
  const message = event.data;
  if (message.type === "connect") {
    message.port.onmessage = (portEvent: MessageEvent<InputMessage>) => {
      handleInput(portEvent.data);
    };
    message.port.start();
    return;
  }
  handleInput(message);
};

self.postMessage({ type: "ready" });
