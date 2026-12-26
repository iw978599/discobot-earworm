import { findHits, spectrum } from './listen';

// What a mouth did in place of drums. "b" is low, "k" and "pf" are in the middle and broad, "ts" is all at the top.
export type Kind = 'kick' | 'snare' | 'hat';
export const KINDS: Kind[] = ['hat', 'snare', 'kick'];
// A hit, with how its sound is shared out from low to high, each part from 0 to 1. `told` is what the player said it was.
export interface Hit { from: number; loud: number; colour: number[]; told?: Kind }
const EDGES = [0, 250, 700, 1800, 4500, 8500, 22050];
const USUAL: Array<[Kind, number[]]> = [['kick', [0.8, 0.15, 0.04, 0.01, 0, 0]], ['kick', [0.45, 0.42, 0.1, 0.02, 0.01, 0]], ['snare', [0.05, 0.12, 0.38, 0.32, 0.1, 0.03]], ['snare', [0.02, 0.05, 0.16, 0.45, 0.24, 0.08]], ['snare', [0.2, 0.2, 0.2, 0.2, 0.12, 0.08]], ['hat', [0, 0.01, 0.03, 0.12, 0.42, 0.42]], ['hat', [0.01, 0.01, 0.04, 0.24, 0.5, 0.2]]];
// One sound of the mouth can begin twice: "kuh" is a k and then an uh, and a long "tss" flickers. What follows at once, or
// without the sound having stopped in between, is the same hit.
function oneEach(hits: Array<{ at: number; strength: number }>, sound: Float32Array, rate: number) {
  const span = Math.round(0.008 * rate), level = (at: number) => { let sum = 0; for (let n = 0; n < span; n++) sum += (sound[at + n] ?? 0) ** 2; return Math.sqrt(sum / span); }, out: typeof hits = [];
  for (const hit of hits) {
    const last = out[out.length - 1], gap = last ? (hit.at - last.at) / rate : 1; if (gap < 0.085) continue;
    if (gap < 0.22) { let least = Infinity, most = 0; for (let at = last.at + Math.round(0.02 * rate); at < hit.at - span; at += span) least = Math.min(least, level(at)); for (let at = hit.at; at < hit.at + 0.04 * rate; at += span) most = Math.max(most, level(at)); if (least > most * 0.3) continue; }
    out.push(hit);
  }
  return out;
}
export function hitsIn(sound: Float32Array, rate: number): Hit[] {
  const recording = { left: sound, right: sound, rate, name: '' }, bins = new Float32Array(512), found = oneEach(findHits(recording, 0.35), sound, rate), out: Hit[] = [];
  for (const { at, strength } of found) {
    const parts = EDGES.slice(1).map(() => 0); let all = 1e-12;
    // The first twentieth of a second, in three looks: a "k" is over by then.
    for (const look of [0.002, 0.014, 0.028]) { spectrum(sound, at + Math.round(look * rate), bins); for (let bin = 1; bin < 512; bin++) { const hz = bin * rate / 1024, power = bins[bin] ** 2; let band = 0; while (hz >= EDGES[band + 1] && band < parts.length - 1) band++; parts[band] += power; all += power; } }
    out.push({ from: at / rate, loud: Math.sqrt(strength), colour: parts.map(part => Math.round(part / all * 1000) / 1000) });
  }
  return out;
}
const apart = (a: number[], b: number[]) => { let sum = 0; for (let n = 0; n < a.length; n++) sum += (Math.sqrt(a[n]) - Math.sqrt(b[n] ?? 0)) ** 2; return sum; };
// Each hit is whatever it sounds most like: the usual examples, or better, one the player has put a name to.
export function kindsOf(hits: Hit[]): Kind[] {
  const taught = hits.filter(hit => hit.told); return hits.map(hit => { if (hit.told) return hit.told; let best: Kind = 'snare', least = Infinity; for (const [kind, colour] of USUAL) { const far = apart(hit.colour, colour); if (far < least) { least = far; best = kind; } } for (const one of taught) { const far = apart(hit.colour, one.colour) * 0.5; if (far < least) { least = far; best = one.told!; } } return best; });
}
