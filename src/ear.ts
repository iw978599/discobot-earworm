import { HOP, midiOf, notesIn, pitches, type Heard } from './hear';
import { hitsIn, type Hit } from './drums';
// Away from the page's own thread, since half a minute of humming takes a second or two to go through.
export interface Ask { id: number; sound: Float32Array; rate: number; beat: boolean }
export interface Answer { id: number; heard: Heard[]; hits: Hit[]; line: number[] }
const tidy = (value: number) => Math.round(value * 1000) / 1000;
if (typeof document === 'undefined') onmessage = ({ data }: MessageEvent<Ask>) => {
  if (data.beat) { postMessage({ id: data.id, heard: [], line: [], hits: hitsIn(data.sound, data.rate).map(hit => ({ ...hit, from: tidy(hit.from), loud: tidy(hit.loud) })) } satisfies Answer); return; }
  const moments = pitches(data.sound, data.rate), heard = notesIn(moments), line: number[] = []; moments.forEach((one, n) => { if (one.hz && n % 2 === 0) line.push(tidy(n * HOP), Math.round(midiOf(one.hz) * 100) / 100); });
  postMessage({ id: data.id, hits: [], line, heard: heard.map(note => ({ from: tidy(note.from), to: tidy(note.to), midi: tidy(note.midi), loud: tidy(note.loud) })) } satisfies Answer);
};
