// Hearing what was hummed: how high the voice is at each moment, where notes begin and end, and what they were.

export interface Moment { hz: number; sure: number; loud: number }
// A note as it was sung, in seconds and in semitones that need not be whole.
export interface Heard { from: number; to: number; midi: number; loud: number }
export const HOP = 0.01, midiOf = (hz: number) => 69 + 12 * Math.log2(hz / 440), hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const LOWEST = 65, HIGHEST = 1100, WORK = 11025;

// A quarter of the samples or so is plenty for a voice's pitch, once what is too high for that has been taken away.
export function thinned(sound: Float32Array, rate: number): Float32Array {
  const by = rate / WORK, soft = 1 - Math.exp(-2 * Math.PI * 1900 / rate), out = new Float32Array(Math.floor(sound.length / by)); let one = 0, two = 0, three = 0, next = 0, slow = 0;
  for (let at = 0; at < sound.length && next < out.length; at++) { slow += (sound[at] - slow) * (2 * Math.PI * 45 / rate); one += (sound[at] - slow - one) * soft; two += (one - two) * soft; three += (two - three) * soft; while (at >= next * by && next < out.length) out[next++] = three; }
  return out;
}

// How high it is at each moment: the shortest wait after which the sound is itself again (de Cheveigné and Kawahara's YIN),
// then the steadiest way through the moments, since a voice does not leap an octave and back in a hundredth of a second.
export function pitches(sound: Float32Array, rate: number): Moment[] {
  const low = thinned(sound, rate), hop = HOP * WORK, longest = Math.ceil(WORK / LOWEST), shortest = Math.floor(WORK / HIGHEST), wide = Math.round(WORK * 0.026), count = Math.floor(sound.length / rate / HOP);
  interface Guess { hz: number; cost: number }
  const all: Guess[][] = [], louds = new Float32Array(count), off = new Float32Array(longest + 2);
  for (let frame = 0; frame < count; frame++) {
    const start = Math.round(frame * hop - (wide + longest) / 2); let sum = 0; for (let n = 0; n < wide + longest; n++) sum += (low[start + n] ?? 0) ** 2; louds[frame] = Math.sqrt(sum / (wide + longest));
    const guesses: Guess[] = []; if (louds[frame] > 2e-4 && start >= 0 && start + wide + longest + 1 < low.length) {
      let run = 0; off[0] = 1; for (let lag = 1; lag <= longest + 1; lag++) { let miss = 0; for (let n = 0; n < wide; n++) { const d = low[start + n] - low[start + n + lag]; miss += d * d; } run += miss; off[lag] = run > 0 ? miss * lag / run : 1; }
      for (let lag = Math.max(2, shortest); lag <= longest; lag++) if (off[lag] < 0.5 && off[lag] <= off[lag - 1] && off[lag] < off[lag + 1]) {
        const a = off[lag - 1], b = off[lag], c = off[lag + 1], shift = 0.5 * (a - c) / (a - 2 * b + c || 1); guesses.push({ hz: WORK / (lag + shift), cost: b + 0.0009 * lag * 0.5 });
      }
      guesses.sort((a, b) => a.cost - b.cost); guesses.length = Math.min(guesses.length, 6);
    }
    all.push(guesses);
  }
  // The cheapest way through: a guess costs how unsure it is, a leap costs by how far, and there may be no voice at all.
  const SILENT = 0.32, TURN = 0.1; let costs: number[] = [0]; const from: number[][] = [];
  for (let frame = 0; frame < count; frame++) {
    const now = all[frame], before = frame ? all[frame - 1] : [], next: number[] = [], back: number[] = [];
    for (let to = 0; to <= now.length; to++) {
      let best = Infinity, by = 0; for (let was = 0; was < costs.length; was++) { const leap = was < before.length && to < now.length ? Math.min(0.9, 0.5 * Math.abs(Math.log2(before[was].hz / now[to].hz)) * 2) : was < before.length !== to < now.length ? TURN : 0, cost = costs[was] + leap; if (cost < best) { best = cost; by = was; } }
      next.push(best + (to < now.length ? now[to].cost : SILENT)); back.push(by);
    }
    costs = next; from.push(back);
  }
  const out: Moment[] = Array.from({ length: count }, (_, n) => ({ hz: 0, sure: 0, loud: louds[n] })); let at = costs.indexOf(Math.min(...costs)); for (let frame = count - 1; frame >= 0; frame--) { const guess = all[frame][at]; if (guess) { out[frame].hz = guess.hz; out[frame].sure = Math.max(0, 1 - guess.cost); } at = from[frame][at]; }
  return out;
}

const middle = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[sorted.length >> 1] : 0; };
// The notes in it. A note ends where the voice stops, where it dips (a "da" after a "da"), or where it has moved to another pitch and stayed.
export function notesIn(moments: Moment[]): Heard[] {
  const loudest = Math.max(...moments.map(one => one.loud), 1e-9), sung = moments.map(one => one.hz > 0 && one.loud > loudest * 0.06), height = moments.map(one => (one.hz ? midiOf(one.hz) : 0)), out: Heard[] = [];
  const ends: Array<[number, number]> = []; for (let at = 0; at < moments.length;) { if (!sung[at]) { at++; continue; } let to = at; while (to < moments.length && (sung[to] || (sung[to + 1] && to + 1 < moments.length))) to++; ends.push([at, to]); at = to; }
  for (const [start, stop] of ends) {
    if (stop - start < 6) continue;
    // Smoothed a little, so that a wobble is not a note.
    const calm = Array.from({ length: stop - start }, (_, n) => middle(height.slice(Math.max(start, start + n - 4), Math.min(stop, start + n + 5)).filter(value => value > 0))), cuts = new Set<number>([0, calm.length]);
    // Where it moves: the pitch before and the pitch after, each over a tenth of a second, differ by most.
    const jump = calm.map((_, n) => (n < 5 || n > calm.length - 5 ? 0 : Math.abs(middle(calm.slice(Math.max(0, n - 11), Math.max(1, n - 1))) - middle(calm.slice(n + 2, n + 12)))));
    for (let n = 5; n < jump.length - 5; n++) if (jump[n] > 0.62 && jump[n] === Math.max(...jump.slice(Math.max(0, n - 6), n + 7)) && jump[n] > Math.max(0, ...jump.slice(Math.max(0, n - 6), n))) { let last = n; while (jump[last + 1] === jump[n]) last++; cuts.add((n + last) >> 1); }
    // Where it dips: quieter than on both sides by a good deal, however briefly.
    const loud = moments.slice(start, stop).map(one => one.loud);
    for (let n = 4; n < loud.length - 4; n++) { const here = loud[n], left = Math.max(...loud.slice(Math.max(0, n - 12), n)), right = Math.max(...loud.slice(n + 1, n + 13)); if (here < 0.5 * Math.min(left, right) && here === Math.min(...loud.slice(Math.max(0, n - 6), n + 7))) { let low = n; while (low < loud.length - 1 && loud[low + 1] < 0.7 * right) low++; if (![...cuts].some(cut => Math.abs(cut - low) < 7)) cuts.add(low); } }
    const places = [...cuts].sort((a, b) => a - b);
    for (let n = 0; n + 1 < places.length; n++) { const [a, b] = [places[n], places[n + 1]]; if (b - a < 6) continue; const trim = Math.min(4, (b - a) >> 2), held = calm.slice(a + trim, b - (trim >> 1)); out.push({ from: (start + a) * HOP, to: (start + b) * HOP, midi: middle(held), loud: Math.max(...loud.slice(a, b)) / loudest }); }
  }
  // A hum around a "b" or an "m" or the slide up to a note, comes out as a scrap: it belongs to the one after it.
  for (let n = out.length - 2; n >= 0; n--) { const one = out[n], next = out[n + 1]; const long = one.to - one.from; if (next.from - one.to < 0.03 && (long < 0.09 || (long < 0.12 && Math.abs(one.midi - next.midi) < 0.8))) { next.from = one.from; out.splice(n, 1); } }
  // The beat is felt where the mouth opens, not where an "m" before it began to hum.
  for (const note of out) { const first = Math.round(note.from / HOP), last = Math.min(Math.round(note.to / HOP), first + 24); let most = 0; for (let at = first; at < last; at++) most = Math.max(most, moments[at].loud); let at = first; while (at < last && moments[at].loud < most * OPEN) at++; note.from = Math.min(at * HOP, note.to - 0.05); }
  return out;
}
const OPEN = 0.6;
