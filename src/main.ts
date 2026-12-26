import '@fontsource-variable/fredoka';
import './style.css';
import { download, h } from './dom';
import { Engine } from './engine';
import { Mic, MOST, type Taken } from './mic';
import type { Answer, Ask } from './ear';
import { KINDS, type Kind } from './drums';
import { EMPTY, PARTS, SOUNDS, barsOf, checked, findKey, keep, lay, newSong, nextInKey, recount, type BeatTake, type HumTake, type Laid, type Note, type Part, type Song, type Struck } from './song';
import { inKey } from './notes';
import { example } from './example';
import { wavOf } from './wav';

const KEY = 'discobot_earworm_v1', KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], TITLES = { tune: 'Tune', bass: 'Bass', beat: 'Beat' }, DO = { tune: 'Hum the Tune', bass: 'Hum the Bass', beat: 'Beatbox' };
const HINTS = { tune: 'La la la is best: a new syllable for each new note.', bass: 'Hum it as low or as high as you like. It is put where a bass belongs.', beat: 'b for the kick, k for the snare, ts for the hat.' };
const engine = new Engine(), mic = new Mic(); let song: Song = newSong(), recording: Part | null = null, level: number[] = [], click = false, listening: Part | null = null; const past: string[] = [];
const say = (words: string) => { note.textContent = words; };
const remember = () => { const now = JSON.stringify(song); if (past.at(-1) !== now) past.push(now); if (past.length > 60) past.shift(); };
let storing = 0; const store = () => { clearTimeout(storing); storing = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(song)); } catch { /* not kept */ } }, 250); };

// ---- what it sounds like. Discobot's part of the page is only fetched when there is something to play.
let version = 0, loop: { left: Float32Array; right: Float32Array } | null = null, wanted = false, waiting = 0, making = false, running = false;
const without = (part: Part): Song => { const one = structuredClone(song); delete one.takes[part]; delete one.laid[part]; return one; };
async function render(which = song) { const { renderLoop } = await import('./sound'); return renderLoop(which); }
function changed(soon = 160) {
  store(); draw(); loop = null; const mine = ++version; clearTimeout(waiting); if (EMPTY(song)) { engine.stop(); shown(); return; }
  making = true; waiting = window.setTimeout(async () => { try { const made = await render(); if (mine !== version) return; loop = made; making = false; document.documentElement.dataset.made = String(mine); if (recording) return; if (engine.playing) engine.play(loop); else if (wanted) start(); wanted = false; } catch { if (mine === version) { making = false; wanted = false; } if (mine === version) say('The sounds could not be fetched. Check the connection and press Play again.'); } shown(); }, soon); shown();
}
const act = (change: () => void) => { remember(); change(); changed(); };
function start() { if (!loop) { wanted = true; if (!making) changed(0); say('Getting the instruments ready.'); return; } if (note.textContent === 'Getting the instruments ready.') say(''); engine.play(loop, 0); shown(); follow(); }
const toggle = () => { engine.wake(); if (engine.playing) engine.stop(); else start(); shown(); };
engine.onEnd = () => shown();
function shown() {
  play.textContent = engine.playing && !recording ? 'Stop' : 'Play'; play.disabled = EMPTY(song) || recording !== null; play.setAttribute('aria-pressed', String(engine.playing && !recording)); undo.disabled = !past.length || recording !== null; for (const button of out.querySelectorAll('button')) button.disabled = EMPTY(song);
  for (const part of PARTS) { const row = rows[part]; row.record.textContent = recording === part ? 'Done' : DO[part]; row.record.setAttribute('aria-pressed', String(recording === part)); row.record.disabled = (recording !== null && recording !== part) || listening !== null; row.clear.disabled = !song.takes[part] || recording !== null; row.try.disabled = recording !== null || listening !== null; }
}

// ---- hearing
const ear = new Worker(new URL('./ear.ts', import.meta.url), { type: 'module' }); let asked = 0; const waits = new Map<number, (answer: Answer) => void>(); ear.onmessage = ({ data }: MessageEvent<Answer>) => { waits.get(data.id)?.(data); waits.delete(data.id); };
const listen = (sound: Float32Array, rate: number, beat: boolean) => new Promise<Answer>(resolve => { const id = ++asked; waits.set(id, resolve); ear.postMessage({ id, sound, rate, beat } satisfies Ask, [sound.buffer]); });
async function heard(part: Part, { sound, rate }: { sound: Float32Array; rate: number }, along?: { from: number; tempo: number; bars: number }) {
  listening = part; say('Listening back.'); shown(); const answer = await listen(sound, rate, part === 'beat'); listening = null; const found = part === 'beat' ? answer.hits : answer.heard;
  if (!found.length) { say(part === 'beat' ? 'No hits could be made out. Try again, a little closer and sharper.' : 'No notes could be made out. Try again a little louder, with la la la.'); shown(); return; }
  // Made along to a loop, it is timed from the beginning of the time round in which it started.
  const move = along ? along.from - Math.floor((along.from + found[0].from - 0.02) / (along.bars * 240 / along.tempo)) * along.bars * 240 / along.tempo : 0;
  act(() => { const tempo = along?.tempo; if (part === 'beat') keep(song, part, { kind: 'hits', along: !!along, tempo, hits: answer.hits.map(hit => ({ ...hit, from: Math.max(0, hit.from + move) })) } satisfies BeatTake); else keep(song, part, { kind: 'hum', along: !!along, tempo, heard: answer.heard.map(one => ({ ...one, from: Math.max(0, one.from + move), to: Math.max(0.05, one.to + move) })), line: answer.line.map((value, n) => (n % 2 ? value : Math.max(0, value + move))) } satisfies HumTake); });
  const laid = song.laid[part]!; say(part === 'beat' ? `${laid.notes.length} hits. Press one that was taken for the wrong drum, and those that sound like it change too.` : `${laid.notes.length} notes at ${song.tempo}, in ${KEYS[song.key.home]} ${song.key.minor ? 'minor' : 'major'}. ${along ? '' : 'If it feels too fast or too slow, try Half or Double.'}`);
  // It is played back at once: that is what anyone wants to hear.
  wanted = true;
}
let beganAt = 0, beating: { tempo: number; bars: number } | null = null;
async function record(part: Part) {
  if (recording) { finish(); return; } const context = engine.wake(); engine.stop(); say('');
  if (!navigator.mediaDevices?.getUserMedia) { say('This browser gives pages no microphone. Open a recording in its place.'); return; }
  listening = part; shown(); const others = PARTS.some(one => one !== part && song.takes[one]);
  try {
    const backing = others ? await render(without(part)) : click ? ticks(song.tempo) : null; level = []; await mic.start(context, (loud, seconds) => { level.push(loud); if (seconds > MOST) finish(); }); listening = null; recording = part;
    beating = backing ? { tempo: song.tempo, bars: others ? barsOf(without(part)) : 1 } : null; if (backing) { engine.play(backing, 0); beganAt = engine.began; } say(backing ? 'Wear headphones, or it will hear itself. Press Done when you have finished.' : `${HINTS[part]} Press Done when you have finished.`); shown(); follow();
  } catch (error) { listening = null; recording = null; engine.stop(); say(error instanceof DOMException && error.name === 'NotAllowedError' ? 'The microphone was not allowed. Allow it for this page, or open a recording.' : error instanceof DOMException && error.name === 'NotFoundError' ? 'There is no microphone here. Open a recording, or try the example.' : 'That did not work. Try again.'); shown(); }
}
function finish() { const part = recording!; recording = null; const taken: Taken = mic.stop(engine.context!.sampleRate), along = beating; engine.stop(); beating = null; draw(); void heard(part, taken, along ? { from: taken.began - beganAt, ...along } : undefined); }
// A click for each beat of one bar.
function ticks(tempo: number) { const length = Math.round(240 / tempo * 44100), left = new Float32Array(length); for (let beat = 0; beat < 4; beat++) { const from = Math.round(beat * length / 4); for (let at = 0; at < 1600 && from + at < length; at++) left[from + at] = 0.4 * Math.exp(-at / 260) * Math.sin(at * (beat ? 0.13 : 0.2)); } return { left, right: left.slice() }; }
async function openFile(part: Part, file: File) { try { const context = engine.wake(), sound = await context.decodeAudioData(await file.arrayBuffer()), one = sound.getChannelData(0).slice(0, sound.sampleRate * MOST); await heard(part, { sound: one, rate: sound.sampleRate }); } catch { say(`${file.name} could not be read as a recording.`); listening = null; shown(); } }

// ---- the apple: a strip for each part, the voice a worm in it and the notes its tunnels
const rows = Object.fromEntries(PARTS.map(part => {
  const canvas = h('canvas', { 'aria-hidden': 'true' }), notes = h('div', { class: 'notes', role: 'group', 'aria-label': `${TITLES[part]}, as notes` }), head = h('div', { class: 'head' }), hint = h('p', {}, HINTS[part]), file = h('input', { type: 'file', accept: 'audio/*', hidden: true, onChange: () => { const one = file.files?.[0]; file.value = ''; if (one) void openFile(part, one); } }) as HTMLInputElement;
  const record_ = h('button', { class: 'record', onClick: () => void record(part) }, DO[part]), clear = h('button', { class: 'small', 'aria-label': `Clear the ${TITLES[part]}`, onClick: () => act(() => { delete song.takes[part]; lay(song, part); findKey(song); }) }, 'Clear'), open = h('button', { class: 'small', 'aria-label': `Open a recording for the ${TITLES[part]}`, onClick: () => file.click() }, 'Open a Recording'), try_ = h('button', { class: 'small', 'aria-label': `Example for the ${TITLES[part]}`, onClick: () => { engine.wake(); const others = PARTS.some(one => one !== part && song.takes[one]); void heard(part, { sound: example(part, others ? song.tempo : 96), rate: 44100 }); } }, 'Example');
  return [part, { canvas, notes, head, hint, record: record_, clear, try: try_, root: h('section', { class: `part ${part}`, 'aria-label': TITLES[part] }, h('div', { class: 'who' }, h('h2', {}, TITLES[part]), record_, h('div', { class: 'more' }, try_, open, clear), file), h('div', { class: 'flesh' }, canvas, notes, h('div', { class: 'lane' }, head), hint)) }];
})) as unknown as Record<Part, { canvas: HTMLCanvasElement; notes: HTMLElement; head: HTMLElement; hint: HTMLElement; record: HTMLButtonElement; clear: HTMLButtonElement; try: HTMLButtonElement; root: HTMLElement }>;
const span = (part: 'tune' | 'bass') => { const heights = song.laid[part]?.notes.map(one => one.midi) ?? []; let low = Math.min(60, ...heights), high = heights.length ? Math.max(...heights) : 72; if (heights.length) low = Math.min(...heights); while (high - low < 11) { high++; if (high - low < 11) low--; } return { low: low - 1, high: high + 1 }; };
function draw() {
  const bars = barsOf(song);
  for (const part of PARTS) {
    const { notes, hint } = rows[part], laid = song.laid[part]; hint.hidden = !!laid; notes.style.setProperty('--beats', String((laid?.bars ?? bars) * 4));
    const list: Array<Note | Struck> = laid?.notes ?? [], whole = (laid?.bars ?? 1) * 16; while (notes.children.length > list.length) notes.lastElementChild!.remove(); while (notes.children.length < list.length) notes.append(h('button', { 'data-note': notes.children.length }));
    const range = part === 'beat' ? null : span(part);
    list.forEach((one, n) => {
      const button = notes.children[n] as HTMLElement; button.style.left = `${one.at / whole * 100}%`;
      if ('kind' in one) { button.className = one.kind; button.style.width = `${100 / whole}%`; button.style.top = `${(KINDS.indexOf(one.kind) + 0.5) / 3 * 100}%`; button.style.setProperty('--loud', String(0.6 + 0.4 * one.loud)); button.setAttribute('aria-label', `Step ${one.at + 1}, ${one.kind}`); }
      else { button.className = ''; button.style.width = `${one.long / whole * 100}%`; button.style.top = `${(range!.high - one.midi + 0.5) / (range!.high - range!.low + 1) * 100}%`; button.setAttribute('aria-label', `Step ${one.at + 1}, ${KEYS[((one.midi % 12) + 12) % 12]} ${Math.floor(one.midi / 12) - 1}`); }
    });
    worm(part);
  }
  controls();
}
function worm(part: Part) {
  const { canvas } = rows[part], by = Math.min(2, devicePixelRatio || 1), width = canvas.clientWidth, height = canvas.clientHeight; if (!width) return; if (canvas.width !== Math.round(width * by) || canvas.height !== Math.round(height * by)) { canvas.width = Math.round(width * by); canvas.height = Math.round(height * by); }
  const pen = canvas.getContext('2d')!; pen.setTransform(by, 0, 0, by, 0, 0); pen.clearRect(0, 0, width, height); pen.lineCap = pen.lineJoin = 'round'; let points: Array<[number, number] | null> = []; const take = song.takes[part], laid = song.laid[part];
  if (recording === part) { const count = Math.floor(width / 7); points = level.slice(-count).map((loud, n, all) => [16 + n * 7, height / 2 + Math.sin((n + level.length - all.length) * 0.9) * Math.min(height * 0.4, 6 + loud * 420)]); }
  else if (take?.kind === 'hum' && laid) { const { low, high } = span(part as 'tune'), { line } = take, step = 15 / laid.tempo, whole = laid.bars * 16; let last = -1; const notes = laid.notes as Note[], raw = take.heard, shift = raw.length && notes.length ? notes.reduce((sum, one, n) => sum + (raw[n] ? one.midi - raw[n].midi : 0), 0) / notes.length : 0; for (let n = 0; n < line.length; n += 2) { const x = (line[n] - laid.start) / step / whole * width, y = (high - line[n + 1] - (Math.abs(shift) < 3 ? shift : 0) + 0.5) / (high - low + 1) * height; if (last >= 0 && line[n] - last > 0.09) points.push(null); last = line[n]; if (x >= 0 && x <= width) points.push([x, Math.max(8, Math.min(height - 8, y))]); } }
  if (points.length < 2) return; const thick = part === 'tune' ? 11 : 15, path = () => { pen.beginPath(); let up = true; for (const point of points) { if (!point) { up = true; continue; } if (up) pen.moveTo(...point); else pen.lineTo(...point); up = false; } };
  path(); pen.strokeStyle = '#e8708a'; pen.lineWidth = thick; pen.stroke(); path(); pen.strokeStyle = '#ff9fb0'; pen.lineWidth = thick - 4; pen.stroke();
  // A head on the front of it, looking pleased.
  const front = points.filter(point => point).at(-1)!; pen.fillStyle = '#ff9fb0'; pen.strokeStyle = '#e8708a'; pen.lineWidth = 2; pen.beginPath(); pen.arc(front[0], front[1], thick * 0.85, 0, 7); pen.fill(); pen.stroke(); pen.fillStyle = '#3b1c14'; for (const side of [-1, 1]) { pen.beginPath(); pen.arc(front[0] + 2 + side * 3, front[1] - 2, 1.7, 0, 7); pen.fill(); } pen.strokeStyle = '#3b1c14'; pen.lineWidth = 1.5; pen.beginPath(); pen.arc(front[0] + 2, front[1] + 1, 3.4, 0.3, 2.8); pen.stroke();
}
function follow() { if (!running) { running = true; requestAnimationFrame(run); } }
function run() {
  if (recording) worm(recording); const length = barsOf(song) * 240 / song.tempo, now = engine.playing && !recording ? engine.place % length : -1;
  for (const part of PARTS) { const { head, notes } = rows[part], laid = song.laid[part]; head.hidden = now < 0 || !laid; if (now >= 0 && laid) { const step = now / (15 / song.tempo) % (laid.bars * 16); head.style.left = `${step / laid.bars / 16 * 100}%`; laid.notes.forEach((one, n) => notes.children[n]?.classList.toggle('now', step >= one.at && step < one.at + ('long' in one ? one.long : 1.5))); } else for (const one of notes.querySelectorAll('.now')) one.classList.remove('now'); }
  running = engine.playing || recording !== null; if (running) requestAnimationFrame(run);
}

// ---- changing notes by hand
const highest = 108, lowest = 24;
function nudge(part: Part, n: number, up: number, along: number, free: boolean): void {
  if (part === 'beat') return; const laid = song.laid[part] as Laid<Note>, one = laid.notes[n], to = up ? (free ? one.midi + up : nextInKey(one.midi, up > 0 ? 1 : -1, song.key)) : one.midi, at = one.at + along * song.grid; if (to < lowest || to > highest || at < 0 || at >= laid.bars * 16 || laid.notes.some(other => other !== one && other.at === at)) return; act(() => { one.midi = to; one.at = at; });
}
const next = (kind: Kind) => KINDS[(KINDS.indexOf(kind) + 1) % 3];
for (const part of PARTS) {
  const { notes } = rows[part], indexOf = (event: Event) => { const button = (event.target as HTMLElement).closest<HTMLElement>('[data-note]'); return button ? Number(button.dataset.note) : -1; };
  notes.addEventListener('keydown', event => {
    const n = indexOf(event); if (n < 0) return; const { key } = event;
    if (key === 'Delete' || key === 'Backspace') { event.preventDefault(); act(() => song.laid[part]!.notes.splice(n, 1)); (notes.children[Math.min(n, notes.children.length - 1)] as HTMLElement | undefined)?.focus(); return; }
    const up = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0, along = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0; if ((up || along) && part !== 'beat') { event.preventDefault(); nudge(part, n, up, along, event.shiftKey); }
  });
  if (part === 'beat') notes.addEventListener('click', event => { const n = indexOf(event); if (n < 0) return; const one = song.laid.beat!.notes[n], { hit } = one, kind = next(one.kind); act(() => { song.takes.beat!.hits[hit].told = kind; lay(song, 'beat'); }); const same = song.laid.beat!.notes.findIndex(other => other.hit === hit); (notes.children[same] as HTMLElement | undefined)?.focus(); });
  else notes.addEventListener('pointerdown', event => {
    const n = indexOf(event); if (n < 0 || event.button) return; event.preventDefault(); (notes.children[n] as HTMLElement).focus({ preventScroll: true }); const laid = song.laid[part] as Laid<Note>, one = laid.notes[n], was = { ...one }, area = notes.getBoundingClientRect(), { low, high } = span(part), tall = area.height / (high - low + 1), wide = area.width / laid.bars / 16, x = event.clientX, y = event.clientY; let moved = false;
    const move = (now: PointerEvent) => { let midi = Math.max(low, Math.min(high, was.midi - Math.round((now.clientY - y) / tall))); if (!now.shiftKey && midi !== was.midi && !inKey(midi, song.key)) midi += midi > was.midi ? -1 : 1; const at = Math.max(0, Math.min(laid.bars * 16 - 1, was.at + Math.round((now.clientX - x) / wide / song.grid) * song.grid)); if (midi === one.midi && at === one.at) return; if (at !== one.at && laid.notes.some(other => other !== one && other.at === at)) return; if (!moved) { remember(); moved = true; } one.midi = midi; one.at = at; changed(); };
    const done = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', done); removeEventListener('pointercancel', done); }; addEventListener('pointermove', move); addEventListener('pointerup', done); addEventListener('pointercancel', done);
  });
}

// ---- the settings
const play = h('button', { class: 'play', onClick: toggle }, 'Play'), undo = h('button', { onClick: () => { const was = past.pop(); if (!was) return; song = JSON.parse(was); changed(); } }, 'Undo');
const again = () => { for (const part of PARTS) lay(song, part); };
const tempo = h('input', { type: 'number', min: 40, max: 240, step: 0.1, 'aria-label': 'Tempo', onChange: () => { const value = Number(tempo.value); if (value >= 40 && value <= 240) act(() => { song.tempo = Math.round(value * 10) / 10; }); else controls(); } }), half = h('button', { onClick: () => act(() => { recount(song, 0.5); }) }, 'Half'), twice = h('button', { onClick: () => act(() => { recount(song, 2); }) }, 'Double');
const select = (label: string, options: ReadonlyArray<readonly [string, string]>, set: (value: string) => void) => { const box = h('select', { 'aria-label': label, onChange: () => act(() => set(box.value)) }, ...options.map(([value, name]) => h('option', { value }, name))); return box; };
const home = select('Key', KEYS.map((name, n) => [String(n), name] as const), value => { song.key = { ...song.key, home: Number(value) }; song.ownKey = true; if (song.tidy) again(); }), scale = select('Major or minor', [['major', 'major'], ['minor', 'minor']], value => { song.key = { ...song.key, minor: value === 'minor' }; song.ownKey = true; if (song.tidy) again(); }), grid = select('Finest step', [['1', 'Sixteenths'], ['2', 'Eighths'], ['4', 'Quarters']], value => { song.grid = Number(value) as 1; again(); });
const push = (name: string, on: () => boolean, set: () => void) => { const button = h('button', { onClick: () => { set(); } }, name); return { button, show: () => button.setAttribute('aria-pressed', String(on())) }; };
const tidy = push('Stay in Key', () => song.tidy, () => act(() => { song.tidy = !song.tidy; again(); })), chords = push('Add Chords', () => song.chords, () => act(() => { song.chords = !song.chords; })), clicks = push('Click', () => click, () => { click = !click; controls(); say(click ? 'The first thing you record will have a click at this tempo to follow.' : ''); });
const sounds = Object.fromEntries((['tune', 'bass', 'chords'] as const).map(which => [which, select(`Sound of the ${which}`, SOUNDS[which], value => { song.sounds[which] = value; })])) as Record<'tune' | 'bass' | 'chords', HTMLSelectElement>;
function controls() { if (document.activeElement !== tempo) tempo.value = String(song.tempo); home.value = String(song.key.home); scale.value = song.key.minor ? 'minor' : 'major'; grid.value = String(song.grid); for (const one of [tidy, chords, clicks]) one.show(); for (const which of ['tune', 'bass', 'chords'] as const) sounds[which].value = song.sounds[which]; half.disabled = song.tempo < 80; twice.disabled = song.tempo > 120; }

const saveProject = async () => { const { readProject } = await import('./sound'), { file } = readProject(song); download(new Blob([JSON.stringify(file)], { type: 'application/json' }), 'Earworm.json'); say('In Discobot, choose Import Project in the Project menu and open this file.'); };
const saveWav = () => { if (!loop) { say('Still being made. Try again in a moment.'); return; } download(new Blob([wavOf([loop.left, loop.right], 44100, false, true)], { type: 'audio/wav' }), 'Earworm.wav'); };
const note = h('p', { class: 'note', role: 'status' }), out = h('div', { class: 'out' }, h('button', { onClick: () => void saveProject() }, 'Save as a Discobot Project'), h('button', { onClick: saveWav }, 'Save the Loop'));
document.getElementById('app')!.append(
  h('header', {}, h('h1', {}, 'Earworm'), h('p', {}, 'Something stuck in your head? Hum it in here, and it comes out as music you can play with.')),
  h('main', {}, ...PARTS.map(part => rows[part].root)), note,
  h('div', { class: 'bar' }, play, undo, h('div', { class: 'group' }, h('label', {}, 'Tempo', tempo), half, twice, clicks.button), h('div', { class: 'group' }, h('span', {}, 'Key'), home, scale, tidy.button), h('div', { class: 'group' }, h('span', {}, 'Steps'), grid)),
  h('div', { class: 'bar' }, h('div', { class: 'group' }, h('span', {}, 'Tune'), sounds.tune), h('div', { class: 'group' }, h('span', {}, 'Bass'), sounds.bass), h('div', { class: 'group' }, h('span', {}, 'Chords'), sounds.chords, chords.button), out),
  h('footer', {}, 'Drag a note to move it, or use the arrow keys, and Delete to take it out. What you record never leaves this device, and is forgotten once it has been listened to. One of the things around ', h('a', { href: 'https://iw978599.github.io/discobot/' }, 'Discobot'), '. ', h('a', { href: 'https://github.com/iw978599/discobot-earworm' }, 'Source')));
addEventListener('keydown', event => { const inside = event.target as HTMLElement; if (/^(INPUT|SELECT)$/.test(inside.tagName)) return; if (event.key === ' ' && inside.tagName !== 'BUTTON' && inside.tagName !== 'A') { event.preventDefault(); if (recording) finish(); else if (!play.disabled) toggle(); } if (event.key === 'z' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); undo.click(); } });
addEventListener('resize', () => { for (const part of PARTS) worm(part); });
try { song = checked(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? song; } catch { /* begin afresh */ }
changed(0); document.documentElement.dataset.ready = 'true';
