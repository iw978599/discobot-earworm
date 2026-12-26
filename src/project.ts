import { DEFAULT_DRUM_FX, DEFAULT_EFFECTS_LOOP, DEFAULT_PARAMS, createDefaultDrumState } from '@app/studio/studioState';
import { buildSampleSong, type Placed, type SampleSong } from '@app/services/sampleSong';
import { createBuiltInPresets } from '@app/services/builtInPresets';
import { barsOf, chordsFor, type Laid, type Note, type Song } from './song';

// What was hummed as a Discobot project: one scene, with the tune, the bass, chords under them, and the beat.
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], nameOf = (midi: number) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const spread = (laid: Laid<Note> | undefined, bars: number, by: number, held: boolean): Placed[][] => { const out: Placed[][] = Array.from({ length: bars }, () => []); if (laid) for (let from = 0; from < bars; from += laid.bars) for (const note of laid.notes) { const bar = from + Math.floor(note.at / 16); if (bar < bars) out[bar].push([note.at % 16, nameOf(Math.max(12, Math.min(107, note.midi + by))), Math.min(note.long, laid.bars * 16 - note.at), held ? Math.max(0.55, note.loud) : 0.85]); } return out; };
// The octave that suits a part, however high or low the voice that hummed it.
export function octaveFor(laid: Laid<Note> | undefined, middle: number): number { if (!laid?.notes.length) return 0; const mean = laid.notes.reduce((sum, note) => sum + note.midi, 0) / laid.notes.length; return Math.round((middle - mean) / 12) * 12; }
export function toSampleSong(song: Song): SampleSong {
  const bars = barsOf(song), { tune, bass, beat } = song.laid, chords = song.chords && (tune || bass) ? chordsFor(song) : [], drums: any[] = Array.from({ length: bars }, () => ({}));
  if (beat) for (let from = 0; from < bars; from += beat.bars) for (const one of beat.notes) { const bar = drums[from + Math.floor(one.at / 16)], row = one.kind === 'hat' ? 'closedHH' : one.kind; if (bar) (bar[row] ??= []).push([one.at % 16, Math.max(0.35, Math.min(1, one.loud))]); }
  return {
    id: 'earworm', name: 'Earworm', genre: '', hint: '', tempo: song.tempo, kit: 'recorded', level: 0.85,
    lanes: [{ preset: `builtin-${song.sounds.tune}`, name: 'Tune', sound: { fxSends: { reverb: 0.22, delay: 0.1, drive: 0, phaser: 0, chorus: 0 } } }, { preset: `builtin-${song.sounds.bass}`, name: 'Bass', sound: {} }, { preset: `builtin-${song.sounds.chords}`, name: 'Chords', sound: { volume: 0.4, fxSends: { reverb: 0.3, delay: 0, drive: 0, phaser: 0, chorus: 0 } } }],
    effects: { reverb: { enabled: true, decay: 1.8, mix: 0.35 }, delay: { enabled: true, mix: 0.3 } },
    scenes: [{ id: 'hum', name: 'Hummed', color: 'pink', bars, mutes: { lanes: [], drums: [] }, lanes: { 1: spread(tune, bars, octaveFor(tune, 69) + 12 * song.octave.tune, true), 2: spread(bass, bars, octaveFor(bass, 41) + 12 * song.octave.bass, false), 3: Array.from({ length: bars }, (_, bar): Placed[] => (chords[bar] ? [[0, chords[bar].map(tone => nameOf(48 + (tone % 12) + (tone % 12 < 5 ? 12 : 0))), 15, 0.5]] : [])) }, drums }],
    order: [['hum', 1]],
  } as unknown as SampleSong;
}
const blank = () => { const pattern = { id: 'blank', name: 'Blank', steps: Array.from({ length: 16 }, () => ({ active: false, velocity: 0.7 })), bars: 1 }; return { format: 'discobot-project', formatVersion: 1, project: { version: 1, revision: 0, savedPatterns: [], name: 'Blank', tempo: 120, drumState: createDefaultDrumState(), effectsLoop: DEFAULT_EFFECTS_LOOP, drumFx: DEFAULT_DRUM_FX, synths: [{ synthId: 1, pattern, patterns: [pattern], synthParams: DEFAULT_PARAMS, synthModelId: 'generic', synthModelParams: {} }], scenes: [], song: { entries: [], loop: false } } }; };
export function projectOf(song: Song): any { const file = buildSampleSong(blank(), createBuiltInPresets(), toSampleSong(song)); if (!file) throw new Error('This could not be made into a project.'); return JSON.parse(JSON.stringify(file)); }
