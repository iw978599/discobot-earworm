import type { Scene, SynthParameters, SynthSample } from '@discobot/engine';
import { DEFAULT_DRUM_FX, DEFAULT_EFFECTS_LOOP, DEFAULT_PARAMS, createDefaultDrumState } from '@app/studio/studioState';
import { localService } from '@app/services/localService';
import { renderArrangement, type ExportArrangement } from '@app/services/wavExport';
import { loadBuiltInWave, loadCymbals } from '@app/services/builtInWaves';
import { heardDrums } from '@app/services/kitMix';
import { soundIn } from '@app/services/sceneSounds';
import { songBars } from '@app/services/songPlayback';
import { projectOf } from './project';
import type { Song } from './song';
import type { Stereo } from './engine';

// The loop as Discobot itself plays it, by its own renderer. That pauses the browser's offline render to say how far it is,
// which not every browser can; there it is given a pause that never comes.
if (typeof OfflineAudioContext !== 'undefined' && !OfflineAudioContext.prototype.suspend) OfflineAudioContext.prototype.suspend = () => new Promise<void>(() => undefined);
let ready = false;
export function readProject(song: Song) {
  if (!ready) { localService.setDefaults({ synthParams: DEFAULT_PARAMS, drumState: createDefaultDrumState(), effectsLoop: DEFAULT_EFFECTS_LOOP, drumFx: DEFAULT_DRUM_FX }); ready = true; }
  const file = projectOf(song), read = localService.readProjectFile(file); if (!read.ok) throw new Error(read.error); return { file, project: read.project };
}
export async function renderLoop(song: Song): Promise<Stereo & { rate: number }> {
  const { project } = readProject(song), sounds = project.synths.map(synth => ({ id: synth.synthId, synthParams: soundIn(null, synth.synthId, synth) as SynthParameters })), synthSamples: Record<number, SynthSample> = {};
  for (const { id, synthParams } of sounds) if (synthParams.engine === 'sample' && synthParams.sample?.wave) { const wave = await loadBuiltInWave(synthParams.sample.wave); if (wave) synthSamples[id] = wave; }
  const arrangement: ExportArrangement = {
    tempo: project.tempo, drumState: heardDrums(project.drumState, project.drumKitMix), drumKitId: project.selectedDrumKitId, drumMasterVolume: project.drumMasterVolume, drumSwing: project.drumSwing, drumSwingGrid: project.drumSwingGrid, drumFx: project.drumFx, effectsLoop: project.effectsLoop,
    synths: project.synths.map((synth, n) => ({ id: synth.synthId, pattern: synth.pattern, synthParams: sounds[n].synthParams, muted: false, solo: false, swing: synth.swing })),
    drumCymbals: await loadCymbals(project.selectedDrumKitId), synthSamples, bars: songBars(project.song, project.scenes) as Scene[],
  };
  const { channels, sampleRate } = await renderArrangement(arrangement, { loop: true }); return { left: channels[0], right: channels[1], rate: sampleRate };
}
