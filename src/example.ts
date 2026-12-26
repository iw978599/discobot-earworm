import { SINGER, sing } from '../vendor/croon/src/voice/voice';
import type { Part } from './song';
// Somebody to hum when nobody will: Croon's throat, a little off the beat and a little flat, as people are.
const TUNE = [[0, 4, 'D UW'], [4, 2, 'D UW'], [6, 2, 'D AH'], [8, 6, 'D IY'], [16, 4, 'D UW'], [20, 2, 'D AH'], [22, 2, 'D UW'], [24, 6, 'D AA']] as const, HIGH = [57, 60, 62, 64, 67, 64, 62, 60];
const BASS = [[0, 6, 'D UW'], [8, 4, 'D UW'], [12, 3, 'D AH'], [16, 6, 'D UW'], [24, 6, 'D UW']] as const, LOW = [45, 45, 43, 41, 43];
// How far ahead of its beat Croon says a "ts" and a "k".
const EARLY = { b: 0, k: 0.055, t: 0.14 }, MOUTH = { b: ['B', 'UH'], k: ['K', 'AX'], t: ['T', 'S'] }, BEAT = 'b-t-k-t-b-b-k-t-b-t-k-t-bb--k-t-';
export function example(part: Part, tempo = 96): Float32Array {
  const step = 15 / tempo, off = [0.012, -0.014, 0.008, -0.01, 0.015, -0.006, 0.011, -0.012];
  if (part === 'beat') return sing([...BEAT].flatMap((one, n) => (one === '-' ? [] : [{ at: 0.3 + n * step + EARLY[one as 'b'] + off[n % 8] * 0.6, seconds: one === 'b' ? 0.09 : 0.05, midi: one === 'b' ? 38 : 45, phones: MOUTH[one as 'b'] }])), { ...SINGER, length: 46, vibrato: 0, effort: 0.3 }, 0.3);
  const plan = part === 'tune' ? TUNE : BASS, pitches = part === 'tune' ? HIGH : LOW; return sing(plan.map(([at, long, phones], n) => ({ at: 0.3 + at * step + off[n % 8], seconds: long * step * 0.88, midi: pitches[n] - 0.3 + off[(n + 3) % 8] * 8, phones: phones.split(' ') })), { ...SINGER, length: part === 'tune' ? 38 : 46, vibrato: 0.2 }, 0.3);
}
