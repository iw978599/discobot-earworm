// Hearing where the hits are in a recording. From Smithereens (github.com/iw978599/discobot-smithereens).

export interface Recording { left: Float32Array; right: Float32Array; rate: number; name: string }
export type Kind = 'kick' | 'snare' | 'hat';
// A piece runs from one crack to the next, in frames of the recording.
export interface Piece { start: number; end: number; kind: Kind }
export interface Hit { at: number; strength: number }
export interface Pulse { tempo: number; start: number; bars: number }

const SIZE = 1024, HOP = 256;
// Counted by pitch and not by frequency, or the thump of a "b", which is a dozen low ones, is nothing beside a hiss of hundreds.
const WEIGH = Float32Array.from({ length: SIZE / 2 }, (_, bin) => 10 * Math.max(1, bin) ** -0.7);
export const monoOf = (recording: Recording) => { const out = new Float32Array(recording.left.length); for (let at = 0; at < out.length; at++) out[at] = (recording.left[at] + recording.right[at]) / 2; return out; };

// The size of each of SIZE / 2 frequencies in a windowed stretch of sound.
const window_ = Float32Array.from({ length: SIZE }, (_, at) => 0.5 - 0.5 * Math.cos(2 * Math.PI * at / SIZE));
const turnRe = Float32Array.from({ length: SIZE / 2 }, (_, at) => Math.cos(2 * Math.PI * at / SIZE)), turnIm = Float32Array.from({ length: SIZE / 2 }, (_, at) => -Math.sin(2 * Math.PI * at / SIZE));
const flipped = Uint16Array.from({ length: SIZE }, (_, at) => { let out = 0; for (let bit = 1, to = SIZE >> 1; to; bit <<= 1, to >>= 1) if (at & bit) out |= to; return out; });
const re = new Float32Array(SIZE), im = new Float32Array(SIZE);
export function spectrum(sound: Float32Array, from: number, out: Float32Array): void {
  for (let at = 0; at < SIZE; at++) { re[flipped[at]] = (sound[from + at] ?? 0) * window_[at]; }
  im.fill(0);
  for (let half = 1; half < SIZE; half *= 2) {
    const skip = SIZE / (half * 2);
    for (let group = 0; group < SIZE; group += half * 2) for (let at = 0; at < half; at++) {
      const a = group + at, b = a + half, c = turnRe[at * skip], s = turnIm[at * skip], x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
  for (let bin = 0; bin < SIZE / 2; bin++) out[bin] = Math.hypot(re[bin], im[bin]);
}

// How much louder the sound gets at each moment, over all its frequencies: high where something is struck.
function rises(sound: Float32Array): Float32Array {
  const count = Math.max(0, Math.ceil(sound.length / HOP)), out = new Float32Array(count);
  let now = new Float32Array(SIZE / 2), last = new Float32Array(SIZE / 2);
  for (let frame = 0; frame < count; frame++) {
    spectrum(sound, frame * HOP - SIZE / 2, now);
    let sum = 0;
    for (let bin = 1; bin < SIZE / 2; bin++) { now[bin] = Math.log1p(40 * now[bin] / SIZE); const up = now[bin] - last[bin]; if (up > 0) sum += up * WEIGH[bin]; }
    out[frame] = sum; [now, last] = [last, now];
  }
  return out;
}

export function findHits(recording: Recording, eager = 0.5): Hit[] {
  const sound = monoOf(recording), { rate } = recording, rise = rises(sound), found: Hit[] = [];
  let most = 0; for (const value of rise) most = Math.max(most, value);
  if (most < 0.5) return [];
  const near = Math.round(0.03 * rate / HOP), around = Math.round(0.12 * rate / HOP), apart = 0.05 * rate, floor = most * (0.3 - 0.26 * eager);
  for (let frame = 0; frame < rise.length; frame++) {
    const value = rise[frame]; if (value < floor) continue;
    let top = true, sum = 0, count = 0;
    for (let at = Math.max(0, frame - near); at <= Math.min(rise.length - 1, frame + near); at++) if (rise[at] > value || (rise[at] === value && at < frame)) { top = false; break; }
    if (!top) continue;
    for (let at = Math.max(0, frame - around); at <= Math.min(rise.length - 1, frame + around); at++) { sum += rise[at]; count++; }
    if (value < 1.6 * sum / count) continue;
    const at = startOf(sound, frame * HOP, rate);
    if (found.length && at - found[found.length - 1].at < apart) continue;
    found.push({ at, strength: value / most });
  }
  return found;
}

// The frame a hit begins on: where the sound first climbs clear of what was going on just before.
function startOf(sound: Float32Array, near: number, rate: number): number {
  const from = Math.max(0, near - Math.round(0.02 * rate)), to = Math.min(sound.length - 1, near + Math.round(0.02 * rate)), span = Math.round(0.001 * rate);
  // Only what changes quickly counts, so a kick still booming does not hide a hat.
  const size = (at: number) => { let most = 0; for (let step = 0; step < span; step++) most = Math.max(most, Math.abs((sound[at + step] ?? 0) - (sound[at + step - 1] ?? 0))); return most; };
  let before = 0, peak = 0;
  for (let at = from; at < from + 4 * span; at += span) before = Math.max(before, size(at));
  for (let at = from; at < to; at += span) peak = Math.max(peak, size(at));
  if (from === 0 && before > peak * 0.3) before = 0;
  const bar = before + (peak - before) * 0.12, quiet = before * 1.15 + peak * 0.012;
  for (let at = from; at < to; at++) if (Math.abs(sound[at] - (at ? sound[at - 1] : 0)) > bar) {
    // Then back to where that climb set out from, which for a soft hit is well before it is loud.
    let first = at; while (first - span > from && size(first - span) > quiet) first -= span;
    while (first < at && Math.abs(sound[first] - (first ? sound[first - 1] : 0)) <= quiet) first++;
    return Math.max(0, first - 8);
  }
  return near;
}

