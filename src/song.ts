import type { Heard } from './hear';
import { inKey, keyOf, stepsOn, tuneOf, tuningOf, beatOf, type Key, type Placed } from './notes';
import { kindsOf, type Hit, type Kind } from './drums';

// What has been hummed so far: a tune, a bass and a beat, each a take of its own, and what is to be made of them.
export type Part = 'tune' | 'bass' | 'beat';
export const PARTS: Part[] = ['tune', 'bass', 'beat'];
// `line` is how the voice went, for drawing: pairs of a time and a pitch. A take made along to the loop knows its beat already.
export interface HumTake { kind: 'hum'; heard: Heard[]; line: number[]; tempo?: number; along: boolean }
export interface BeatTake { kind: 'hits'; hits: Hit[]; tempo?: number; along: boolean }
export interface Note extends Placed {}
export interface Struck { at: number; kind: Kind; loud: number; hit: number }
export interface Laid<T> { notes: T[]; bars: number; tempo: number; start: number }
export interface Song {
  takes: { tune?: HumTake; bass?: HumTake; beat?: BeatTake }; laid: { tune?: Laid<Note>; bass?: Laid<Note>; beat?: Laid<Struck> };
  tempo: number; key: Key; ownKey: boolean; tidy: boolean; grid: 1 | 2 | 4; chords: boolean; sounds: { tune: string; bass: string; chords: string }; octave: { tune: number; bass: number };
}
export const SOUNDS = {
  tune: [['lead-soft', 'Soft lead'], ['pluck-marimba', 'Marimba'], ['pluck-kalimba', 'Thumb piano'], ['keys-suitcase', 'Electric piano'], ['keys-brass', 'Brass'], ['pluck-nylon', 'Guitar'], ['lead-supersaw', 'Big lead'], ['lead-tenor-sax', 'Saxophone']],
  bass: [['bass', 'Round bass'], ['bass-pluck', 'Plucked bass'], ['bass-sub', 'Deep bass'], ['bass-fm', 'Hard bass'], ['bass-acid', 'Acid bass']],
  chords: [['pad-strings', 'Strings'], ['keys-suitcase', 'Electric piano'], ['keys-organ', 'Organ'], ['pad-glass', 'Glass'], ['pluck-stab', 'Stabs']],
} as const;
export const newSong = (): Song => ({ takes: {}, laid: {}, tempo: 100, key: { home: 0, minor: false }, ownKey: false, tidy: true, grid: 1, chords: true, sounds: { tune: 'lead-soft', bass: 'bass', chords: 'pad-strings' }, octave: { tune: 0, bass: 0 } });
export const EMPTY = (song: Song) => !song.takes.tune && !song.takes.bass && !song.takes.beat;
const upTo = (bars: number) => [1, 2, 4, 8].find(size => size >= bars) ?? 8;
export const barsOf = (song: Song) => Math.max(1, ...PARTS.map(part => song.laid[part]?.bars ?? 0));

const tonesOf = (heard: Heard[]) => { const off = tuningOf(heard); return heard.map(note => ({ midi: Math.round(note.midi - off), long: (note.to - note.from) * 8 })); };
// Works out where everything goes, from what was heard and what is wished for. Changes made by hand to that part are lost.
export function lay(song: Song, part: Part): void {
  const take = song.takes[part]; if (!take) { delete song.laid[part]; return; }
  if (part === 'beat') {
    const { hits, along, tempo } = take as BeatTake, times = hits.map(hit => hit.from), kinds = kindsOf(hits), rhythm = along ? { tempo: tempo!, start: 0, steps: stepsOn(times, tempo!, song.grid) } : beatOf(times, song.grid, tempo), first = along ? 0 : Math.floor((rhythm.steps[0] ?? 0) / 16) * 16, notes: Struck[] = [];
    rhythm.steps.forEach((at, hit) => { if (at - first < 128 && !notes.some(one => one.at === at - first && one.kind === kinds[hit])) notes.push({ at: at - first, kind: kinds[hit], loud: hits[hit].loud, hit }); });
    song.laid.beat = { notes, bars: upTo(Math.ceil((Math.max(0, ...notes.map(one => one.at)) + 1) / 16)), tempo: rhythm.tempo, start: rhythm.start + first * 15 / rhythm.tempo }; return;
  }
  const { heard, along, tempo } = take as HumTake, wish = { grid: song.grid, tidy: song.tidy, key: song.key, tempo }, laid = tuneOf(heard, wish, along ? stepsOn(heard.map(note => note.from), tempo!, song.grid) : undefined), notes = laid.notes.filter(note => note.at < 128);
  song.laid[part] = { notes, bars: upTo(laid.bars), tempo: laid.beat.tempo, start: along ? 0 : laid.beat.start };
}
// A new take. The first one says how fast the song goes; the key is that of everything that has been hummed.
export function keep(song: Song, part: Part, take: HumTake | BeatTake): void {
  const first = PARTS.every(one => one === part || !song.takes[one]); (song.takes as Record<Part, unknown>)[part] = take; if (first) song.ownKey = false; findKey(song);
  lay(song, part); const laid = song.laid[part]!; if (first && !take.along) { song.tempo = Math.round(laid.tempo * 10) / 10; take.tempo = song.tempo; lay(song, part); } else take.tempo ??= laid.tempo;
  if (part !== 'beat') for (const other of ['tune', 'bass'] as const) if (other !== part && song.takes[other]) lay(song, other);
}
export function findKey(song: Song): void { if (song.ownKey) return; const tones = [...(song.takes.bass ? tonesOf(song.takes.bass.heard) : []), ...(song.takes.tune ? tonesOf(song.takes.tune.heard) : [])]; if (tones.length) song.key = keyOf(tones); }
// Counted twice as fast, or half: the same hum over twice the bars, or half as many.
export function recount(song: Song, by: 2 | 0.5): boolean {
  const next = Math.round(song.tempo * by * 10) / 10; if (next < 40 || next > 240) return false;
  song.tempo = next; for (const part of PARTS) { const take = song.takes[part]; if (take) { take.tempo = Math.round(take.tempo! * by * 10) / 10; lay(song, part); } } return true;
}
// A chord for each bar that sits well under what was hummed in it.
export function chordsFor(song: Song): number[][] {
  const { home, minor } = song.key, scale = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11], bars = barsOf(song), out: number[][] = [];
  for (let bar = 0; bar < bars; bar++) {
    let best = 0, most = -1; for (const degree of [0, 3, 4, 5]) {
      const tones = [0, 2, 4].map(step => (scale[(degree + step) % 7] + home) % 12); let fits = (degree === 0 ? (bar === 0 ? 3 : 1) : 0) + (degree && out.length && (out[bar - 1][0] % 12) === tones[0] ? -1.5 : 0);
      for (const part of ['tune', 'bass'] as const) { const laid = song.laid[part]; if (laid) for (const note of laid.notes) { const from = note.at % (laid.bars * 16), on = bar % laid.bars; if (Math.floor(from / 16) === on && tones.includes(((note.midi % 12) + 12) % 12)) fits += Math.min(8, note.long) * (part === 'bass' && tones[0] === ((note.midi % 12) + 12) % 12 ? 2 : 1) * (from % 16 === 0 ? 1.5 : 1); } }
      if (fits > most) { most = fits; best = degree; }
    }
    out.push([0, 2, 4].map(step => scale[(best + step) % 7] + 12 * Math.floor((best + step) / 7) + home));
  }
  return out;
}
export const nextInKey = (midi: number, by: 1 | -1, key: Key) => { let to = midi + by; while (!inKey(to, key)) to += by; return to; };

// ---- keeping it
const number = (value: unknown, low: number, high: number) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
export function checked(value: any): Song | null {
  if (!value || typeof value !== 'object' || !number(value.tempo, 30, 300) || !number(value.key?.home, 0, 11) || ![1, 2, 4].includes(value.grid)) return null; const fresh = newSong(), song: Song = { ...fresh, tempo: value.tempo, key: { home: Math.round(value.key.home), minor: value.key.minor === true }, ownKey: value.ownKey === true, tidy: value.tidy !== false, grid: value.grid, chords: value.chords !== false };
  for (const which of ['tune', 'bass', 'chords'] as const) if (SOUNDS[which].some(([id]) => id === value.sounds?.[which])) song.sounds[which] = value.sounds[which]; for (const which of ['tune', 'bass'] as const) if (number(value.octave?.[which], -3, 3)) song.octave[which] = Math.round(value.octave[which]);
  const good = (list: unknown, test: (one: any) => boolean) => Array.isArray(list) && list.length <= 400 && list.every(one => one && test(one)), time = (one: any) => number(one.from, 0, 600) && number(one.loud, 0, 2);
  for (const part of ['tune', 'bass'] as const) { const take = value.takes?.[part], laid = value.laid?.[part]; if (take && good(take.heard, one => time(one) && number(one.to, 0, 600) && number(one.midi, 0, 127)) && Array.isArray(take.line) && take.line.every((one: unknown) => number(one, 0, 600)) && number(take.tempo, 30, 300) && laid && [1, 2, 4, 8].includes(laid.bars) && number(laid.tempo, 30, 300) && number(laid.start, -600, 600) && good(laid.notes, one => number(one.at, 0, 127) && number(one.long, 1, 128) && number(one.midi, 0, 127) && number(one.loud, 0, 1))) { song.takes[part] = { kind: 'hum', heard: take.heard, line: take.line, tempo: take.tempo, along: take.along === true }; song.laid[part] = laid; } }
  const take = value.takes?.beat, laid = value.laid?.beat; if (take && good(take.hits, one => time(one) && Array.isArray(one.colour) && one.colour.length === 6 && one.colour.every((part: unknown) => number(part, 0, 1))) && number(take.tempo, 30, 300) && laid && [1, 2, 4, 8].includes(laid.bars) && number(laid.start, -600, 600) && good(laid.notes, one => number(one.at, 0, 127) && ['kick', 'snare', 'hat'].includes(one.kind) && number(one.loud, 0, 1) && number(one.hit, 0, 400))) { song.takes.beat = { kind: 'hits', hits: take.hits, tempo: take.tempo, along: take.along === true }; song.laid.beat = laid; }
  return song;
}
