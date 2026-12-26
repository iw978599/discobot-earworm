// Recordings for the browser tests: a tune to open, and the same after a second of quiet for a pretend microphone.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { example } from '../src/example';
import { wavOf } from '../src/wav';
const to = resolve(import.meta.dirname, 'browser/made'), tune = example('tune', 96), late = new Float32Array(tune.length + 44100 * 2); late.set(tune, 44100);
mkdirSync(to, { recursive: true }); writeFileSync(resolve(to, 'tune.wav'), Buffer.from(wavOf([tune, tune]))); writeFileSync(resolve(to, 'humming.wav'), Buffer.from(wavOf([late, late], 44100, true, true)));
