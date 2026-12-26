import type { Heard } from './hear';

// From what was sung, which is never quite in time or in tune, to notes on a grid: the key, the beat, and where each belongs.
export interface Placed { at: number; long: number; midi: number; loud: number }
export interface Beat { tempo: number; start: number }
export interface Key { home: number; minor: boolean }
export const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
export const inKey = (midi: number, { home, minor }: Key) => (minor ? MINOR : MAJOR).includes((((midi - home) % 12) + 12) % 12);

// How far the whole of it is from concert pitch. Few people hum in tune with a piano, but most are in tune with themselves.
export function tuningOf(notes: Heard[]): number { let x = 0, y = 0; for (const { midi, from, to } of notes) { const long = Math.min(1, to - from), turn = 2 * Math.PI * midi; x += Math.cos(turn) * long; y += Math.sin(turn) * long; } return x || y ? Math.atan2(y, x) / (2 * Math.PI) : 0; }

// How much each note of the scale matters in a key, as listeners judged it (Krumhansl and Kessler, 1982).
const FEEL_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], FEEL_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export function keyOf(notes: Array<{ midi: number; long: number }>): Key {
  const heard = new Array(12).fill(0); notes.forEach(({ midi, long }, n) => { heard[((midi % 12) + 12) % 12] += Math.min(8, long) + (n === notes.length - 1 ? 4 : 0) + (n === 0 ? 1 : 0); });
  const like = (feel: number[], home: number) => { const a = heard.reduce((s, v) => s + v, 0) / 12, b = feel.reduce((s, v) => s + v, 0) / 12; let ab = 0, aa = 0, bb = 0; for (let n = 0; n < 12; n++) { const x = heard[(n + home) % 12] - a, y = feel[n] - b; ab += x * y; aa += x * x; bb += y * y; } return aa ? ab / Math.sqrt(aa * bb) : 0; };
  let best: Key = { home: 0, minor: false }, most = -Infinity; for (let home = 0; home < 12; home++) for (const minor of [false, true]) { const value = like(minor ? FEEL_MINOR : FEEL_MAJOR, home); if (value > most) { most = value; best = { home, minor }; } } return best;
}

// How fast it goes, and which step each beginning falls on. Whole rhythms are weighed against each other, since one note by
// itself cannot tell: a good one has every beginning near its step, is on beats and eighths more often than between them, and
// goes at a speed that people tap their feet at. A voice hurries and drags, so the beat follows it a little as it goes.
interface Way { at: number; time: number; cost: number; steps: number[]; begin: number }
const LOOSE = 0.042, KEPT = 48, place = (at: number) => { const n = ((at % 16) + 16) % 16; return n === 0 ? 0 : n % 4 === 0 ? 0.12 : n % 2 === 0 ? 0.5 : 1.5; };
function weigh(times: number[], step: number, grid: number): Way {
  let ways: Way[] = []; for (let at = 0; at < 16; at += grid) ways.push({ at, time: times[0], cost: place(at) * 1.2, steps: [at], begin: times[0] - at * step });
  for (let n = 1; n < times.length; n++) {
    const next: Way[] = [], best = new Map<number, number>();
    for (const way of ways) { const far = (times[n] - way.time) / step, near = Math.round((way.at + far) / grid) * grid; for (const at of [near - grid, near, near + grid]) {
      if (at <= way.at) continue; const off = times[n] - way.time - (at - way.at) * step, cost = way.cost + 0.5 * (off / LOOSE) ** 2 + place(at) + 0.16 * Math.log2((at - way.at) / 3) ** 2, key = at; if (cost >= (best.get(key) ?? Infinity)) continue;
      best.set(key, cost); next.push({ at, time: times[n] - off * 0.6, cost, steps: [...way.steps, at], begin: way.begin });
    } }
    if (!next.length) { // Two beginnings on one step: the second is let go by.
      for (const way of ways) { way.steps.push(way.at); way.cost += 3; } continue; }
    next.sort((a, b) => a.cost - b.cost); ways = next.slice(0, KEPT);
  }
  return ways[0];
}
export interface Rhythm extends Beat { steps: number[] }
export function beatOf(times: number[], grid = 1, given?: number): Rhythm {
  if (times.length < 2) return { tempo: given ?? 100, start: times[0] ?? 0, steps: times.map(() => 0) };
  const cost = (tempo: number, way: Way) => way.cost + 1.1 * times.length ** 0.5 * (Math.log2(tempo / 104) / 0.75) ** 2, all: Array<{ tempo: number; way: Way; cost: number }> = [];
  if (given) all.push({ tempo: given, way: weigh(times, 15 / given, grid), cost: 0 }); else for (let tempo = 58; tempo <= 184; tempo *= 1.012) { const way = weigh(times, 15 / tempo, grid); all.push({ tempo, way, cost: cost(tempo, way) }); }
  const { way, tempo } = all.reduce((a, b) => (b.cost < a.cost ? b : a)); let exact = tempo;
  // The exact figure is the straight line that lies nearest to all of them.
  const steps = way.steps, ms = steps.reduce((s, v) => s + v, 0) / steps.length, mt = times.reduce((s, v) => s + v, 0) / times.length; let st = 0, ss = 0; steps.forEach((at, n) => { st += (at - ms) * (times[n] - mt); ss += (at - ms) ** 2; });
  if (!given && ss > 0 && st > 0) { const fitted = 15 / (st / ss); if (Math.abs(fitted / tempo - 1) < 0.06) exact = fitted; }
  return { tempo: Math.round(exact * 10) / 10, start: mt - ms * 15 / exact, steps };
}

export interface Wish { grid: 1 | 2 | 4; tidy: boolean; key?: Key; tempo?: number }
export interface Tune { notes: Placed[]; beat: Beat; key: Key; bars: number }
export function tuneOf(heard: Heard[], wish: Wish, along?: number[]): Tune {
  const off = tuningOf(heard), beat: Rhythm = along ? { tempo: wish.tempo!, start: 0, steps: along } : beatOf(heard.map(note => note.from), wish.grid, wish.tempo), step = 15 / beat.tempo;
  const whole = heard.map(note => Math.round(note.midi - off)), key = wish.key ?? keyOf(heard.map((note, n) => ({ midi: whole[n], long: (note.to - note.from) / step })));
  const notes: Placed[] = []; const first = heard.length && !along ? Math.floor(beat.steps[0] / 16) * 16 : 0;
  heard.forEach((note, n) => {
    let midi = whole[n]; if (wish.tidy && !inKey(midi, key)) { const near = note.midi - off > midi ? 1 : -1; midi = inKey(midi + near, key) ? midi + near : midi - near; }
    const at = beat.steps[n] - first, last = notes[notes.length - 1]; if (last && at <= last.at) { if (note.to - note.from > last.long * step) { last.midi = midi; } return; }
    if (last) last.long = Math.min(last.long, at - last.at); notes.push({ at, long: Math.max(wish.grid === 4 ? 2 : 1, Math.round((note.to - note.from) / step)), midi, loud: 0.45 + 0.5 * note.loud });
  });
  const end = notes.length ? notes[notes.length - 1].at + Math.min(4, notes[notes.length - 1].long) : 0; return { notes, beat: { tempo: beat.tempo, start: beat.start + first * step }, key, bars: Math.max(1, Math.ceil(end / 16)) };
}

// Where beginnings fall when the beat was already going, in a loop or a click that began at 0. Everyone is heard a little late,
// by however long the sound took to come and go; how late is whatever makes the most of them right.
export function stepsOn(times: number[], tempo: number, grid: number): number[] {
  const step = 15 / tempo; let best: number[] = [], least = Infinity;
  for (let late = -0.03; late <= 0.24; late += 0.005) { const steps = times.map(time => Math.max(0, Math.round((time - late) / step / grid) * grid)); let cost = times.length * 0.12 * ((late - 0.07) / 0.05) ** 2; times.forEach((time, n) => { cost += 0.5 * ((time - late - steps[n] * step) / LOOSE) ** 2 + place(steps[n]) * 0.6; }); if (cost < least) { least = cost; best = steps; } }
  return best;
}
