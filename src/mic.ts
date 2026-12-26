// The microphone, as it is: what a browser does to make speech clearer spoils a hum. Nothing is kept but what is handed back.
export interface Taken { sound: Float32Array; rate: number; began: number }
export const MOST = 40;
export class Mic {
  private stream: MediaStream | null = null; private node: AudioWorkletNode | null = null; private source: MediaStreamAudioSourceNode | null = null; private blocks: Float32Array[] = []; private began = 0; private seconds = 0;
  get on() { return this.stream !== null; }
  async start(context: AudioContext, heard: (loud: number, seconds: number) => void): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    try {
      await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}listen.js`); this.stream = stream; this.blocks = []; this.seconds = 0; this.source = context.createMediaStreamSource(stream); this.node = new AudioWorkletNode(context, 'listen', { numberOfOutputs: 1 });
      this.node.port.onmessage = ({ data }: MessageEvent<{ time: number; block: Float32Array }>) => { if (!this.blocks.length) this.began = data.time; this.blocks.push(data.block); this.seconds += data.block.length / context.sampleRate; let sum = 0; for (const value of data.block) sum += value * value; heard(Math.sqrt(sum / data.block.length), this.seconds); };
      const hush = context.createGain(); hush.gain.value = 0; this.source.connect(this.node).connect(hush).connect(context.destination);
    } catch (error) { for (const track of stream.getTracks()) track.stop(); this.stream = null; throw error; }
  }
  stop(rate: number): Taken {
    this.source?.disconnect(); if (this.node) { this.node.port.onmessage = null; this.node.disconnect(); } for (const track of this.stream?.getTracks() ?? []) track.stop(); this.stream = null;
    const sound = new Float32Array(this.blocks.reduce((sum, block) => sum + block.length, 0)); let at = 0; for (const block of this.blocks) { sound.set(block, at); at += block.length; } this.blocks = []; return { sound, rate, began: this.began };
  }
}
