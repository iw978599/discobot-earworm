import { stampOf } from './clock';
const RATE = 44100;

export interface Stereo { left: Float32Array; right: Float32Array }
// Plays the loop, and changes it under itself: a new version takes over at the same place.
export class Engine {
  context: AudioContext | null = null; playing = false; onEnd = () => {};
  private out: GainNode | null = null; private source: { node: AudioBufferSourceNode; gain: GainNode } | null = null; began = 0; private trying: AudioBufferSourceNode | null = null;
  wake(): AudioContext {
    if (!this.context) { this.context = new AudioContext({ latencyHint: 'interactive' }); this.out = this.context.createGain(); this.out.connect(this.context.destination); }
    if (this.context.state !== 'running') void this.context.resume(); return this.context;
  }
  private bufferOf(left: Float32Array, right: Float32Array) { const buffer = this.context!.createBuffer(2, Math.max(1, left.length), RATE); buffer.copyToChannel(left as Float32Array<ArrayBuffer>, 0); buffer.copyToChannel(right as Float32Array<ArrayBuffer>, 1); return buffer; }
  // Seconds into the song of what is heard now.
  get place(): number { if (!this.context) return 0; const stamp = stampOf(this.context); return Math.max(0, (stamp ? stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000 : this.context.currentTime) - this.began); }
  play({ left, right }: Stereo, from?: number): void {
    const context = this.wake(), was = this.source, at = context.currentTime + 0.03, place = from ?? (this.playing ? at - this.began : 0), node = context.createBufferSource(), gain = context.createGain();
    node.buffer = this.bufferOf(left, right); node.loop = true; node.connect(gain).connect(this.out!); gain.gain.setValueAtTime(was || place ? 0 : 1, at); gain.gain.linearRampToValueAtTime(1, at + 0.012);
    if (was) this.fade(was, at); const mine = this.source = { node, gain }; this.playing = true; this.began = at - place; node.start(at, place % node.buffer.duration);
    node.onended = () => { if (this.source === mine) { this.source = null; this.playing = false; this.onEnd(); } };
  }
  private fade({ node, gain }: { node: AudioBufferSourceNode; gain: GainNode }, at: number) { gain.gain.cancelScheduledValues(at); gain.gain.setValueAtTime(1, at); gain.gain.linearRampToValueAtTime(0, at + 0.012); node.stop(at + 0.02); }
  stop(): void { const was = this.source; this.source = null; this.playing = false; if (was) this.fade(was, this.context!.currentTime + 0.005); }
  hear(sound: Float32Array): void { const context = this.wake(), node = context.createBufferSource(); try { this.trying?.stop(); } catch { /* it had ended */ } let peak = 0; for (const value of sound) peak = Math.max(peak, Math.abs(value)); const level = this.context!.createGain(); level.gain.value = 0.7 / (peak || 1); node.buffer = this.bufferOf(sound, sound); node.connect(level).connect(this.out!); node.start(); this.trying = node; }
}
