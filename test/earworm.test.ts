import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SINGER, sing } from '../vendor/croon/src/voice/voice';
import { midiOf, notesIn, pitches } from '../src/hear';
import { inKey, keyOf, stepsOn, tuneOf } from '../src/notes';
import { hitsIn, kindsOf } from '../src/drums';
import { SOUNDS, barsOf, checked, chordsFor, keep, newSong, recount, type Song } from '../src/song';
import { example } from '../src/example';
import { projectOf } from '../src/project';

// Croon's throat sings what is wanted, so there is an answer to check against.
const SYLLABLES = [['D', 'AA'], ['D', 'UW'], ['L', 'AA'], ['M', 'AA'], ['B', 'AA'], ['N', 'AH']];
const hum = (steps: number[], longs: number[], tempo: number, low: number) => { let at = 0.3; const step = 15 / tempo; return sing(steps.map((up, n) => { const from = at; at += longs[n] * step; return { at: from, seconds: longs[n] * step * 0.88, midi: low + up - 0.35, phones: SYLLABLES[n % 6] }; }), { ...SINGER, length: low < 52 ? 44 : 37 }, 0.3); };
const heardIn = (sound: Float32Array) => notesIn(pitches(sound, 44100));
const TUNES: Array<[string, number[], number[], number]> = [['up and down', [0, 2, 4, 5, 7, 5, 4, 2, 0], [4, 4, 4, 4, 8, 4, 4, 4, 8], 110], ['minor', [0, 3, 7, 8, 7, 3, 2, 0], [4, 2, 2, 4, 4, 4, 4, 8], 96]];
for (const [name, steps, longs, tempo] of TUNES) test(`a hummed tune comes out as its notes, rhythm and tempo: ${name}`, () => {
  for (const low of [45, 58]) { const tune = tuneOf(heardIn(hum(steps, longs, tempo, low)), { grid: 1, tidy: true }); let at = 0; const wanted = steps.map((up, n) => { const from = at; at += longs[n]; return `${from}:${up}`; }), first = tune.notes[0]?.midi ?? 0, got = new Set(tune.notes.map(note => `${note.at}:${note.midi - first}`)); assert.ok(wanted.filter(one => got.has(one)).length >= steps.length - 1, `${low}: ${[...got]} for ${wanted}`); assert.ok(Math.abs(tune.beat.tempo - tempo) < 2, `${tune.beat.tempo}`); }
});
test('a steady pitch is measured closely, and silence has none', () => {
  for (const midi of [40, 52, 64, 76]) { const hz = 440 * 2 ** ((midi - 69) / 12), sound = Float32Array.from({ length: 44100 }, (_, n) => { const turn = 2 * Math.PI * hz * n / 44100; return 0.3 * (Math.sin(turn) + 0.5 * Math.sin(2 * turn)); }), found = pitches(sound, 44100).filter(one => one.hz).map(one => midiOf(one.hz)).sort((a, b) => a - b); assert.ok(Math.abs(found[found.length >> 1] - midi) < 0.05, `${midi} ${found[found.length >> 1]}`); }
  assert.deepEqual(heardIn(new Float32Array(44100)), []); assert.deepEqual(hitsIn(new Float32Array(44100), 44100), []);
});
test('the key is the one the notes belong to', () => { assert.deepEqual(keyOf([60, 62, 64, 65, 67, 69, 71, 72, 60, 64, 67].map(midi => ({ midi, long: 4 }))), { home: 0, minor: false }); });
test('a beat that was already going is kept to, however late the sound came through', () => { for (const late of [0, 0.05, 0.12]) assert.deepEqual(stepsOn([0, 4, 6, 8, 12, 14, 16].map(step => step * 0.15 + late), 100, 1), [0, 4, 6, 8, 12, 14, 16]); });
test('b, k and ts are a kick, a snare and a hat, and one put right puts right its like', () => {
  const hits = hitsIn(example('beat', 96), 44100), kinds = kindsOf(hits); assert.equal(kinds.map(kind => kind[0]).join(''), 'khshkkshkhshkksh');
  hits[1].told = 'snare'; const now = kindsOf(hits); assert.ok(now.filter(kind => kind === 'snare').length > 4); assert.equal(now.filter(kind => kind === 'kick').length, 6);
});
const whole = (): Song => { const song = newSong(); for (const part of ['tune', 'bass'] as const) keep(song, part, { kind: 'hum', heard: heardIn(example(part, 96)), line: [], along: false }); keep(song, 'beat', { kind: 'hits', hits: hitsIn(example('beat', 96), 44100), along: false }); return song; };
test('the examples come out as they were meant, and can be counted twice as fast and back', () => {
  const song = whole(); assert.ok(Math.abs(song.tempo - 96) < 1.5); assert.equal(barsOf(song), 2); assert.deepEqual(song.laid.tune!.notes.map(note => note.at), [0, 4, 6, 8, 16, 20, 22, 24]); assert.deepEqual(song.laid.bass!.notes.map(note => note.at), [0, 8, 12, 16, 24]);
  for (const chord of chordsFor(song)) for (const tone of chord) assert.ok(inKey(tone, song.key)); const was = JSON.stringify(song.laid.tune!.notes); assert.ok(recount(song, 2)); assert.equal(barsOf(song), 4); assert.ok(recount(song, 0.5)); assert.equal(JSON.stringify(song.laid.tune!.notes), was);
});
test('what was kept is read back the same, and nonsense is not', () => { const text = JSON.stringify(whole()); assert.deepEqual(checked(JSON.parse(text)), JSON.parse(text)); for (const bad of [null, 5, {}, { ...JSON.parse(text), grid: 3 }]) assert.equal(checked(bad), null); const odd = JSON.parse(text); odd.laid.tune.notes[0].at = 5000; assert.equal(checked(odd)!.laid.tune, undefined); });
test('it becomes a Discobot project, whichever sounds are chosen', () => { const song = whole(), { format, project } = projectOf(song); assert.equal(format, 'discobot-project'); assert.equal(project.synths.length, 3); assert.equal(project.scenes.length, 1); assert.ok(project.synths.every((synth: any) => synth.pattern.steps.some((step: any) => step.active))); for (const which of ['tune', 'bass', 'chords'] as const) for (const [sound] of SOUNDS[which]) { song.sounds[which] = sound; assert.equal(projectOf(song).format, 'discobot-project'); } });
