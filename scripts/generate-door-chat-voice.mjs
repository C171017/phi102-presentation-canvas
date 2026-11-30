import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { doorWorldPerformance } from './door-world-performance.mjs';
import { generateVoiceClips } from './generate-voice-clips.mjs';

const voice = '9wuWjGIR6FYAWDzxx9um'; // Amuro - Cute & Mature
const model = 'eleven_multilingual_v2';
const { outputFiles } = buildSync({
  bundle: true, write: false, format: 'esm',
  stdin: {
    contents: `
      export { buildClassroomScript } from './src/classroom-cues';
      export { isDoorWorldScene } from './src/simone-voice-lines';
      export { spokenText, spokenWords } from './src/timed-voice-words';
    `,
    resolveDir: fileURLToPath(new URL('..', import.meta.url)),
  },
});
const { buildClassroomScript, isDoorWorldScene, spokenText, spokenWords } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const { document: saved } = JSON.parse(readFileSync(new URL('../shared-slides.json', import.meta.url), 'utf8'));
const lines = new Map();
for (const cue of buildClassroomScript(saved.dialogueStructure)) {
  if (cue.kind || cue.silent || cue.speaker !== 'Chat' || !isDoorWorldScene(cue.scene)) continue;
  const text = spokenText(saved.dialogue?.[cue.key] ?? cue.text);
  if (!text) continue;
  const { input, voiceSettings, timingKey, alignWords, context } = doorWorldPerformance(cue, text, spokenWords);
  const file = createHash('sha256').update([voice, model, input, timingKey, JSON.stringify(voiceSettings)].join('\0'))
    .digest('hex').slice(0, 20) + '.mp3';
  lines.set(cue.key, { text, input, file, voiceSettings, alignWords, context, scene: cue.scene, languageCode: null });
}

await generateVoiceClips({
  lines, voice, model, spokenWords,
  manifestPath: new URL('../src/door-chat-voice-clips.json', import.meta.url),
  audioDirectory: new URL('../public/voices/door-chat/', import.meta.url),
  describe: `${lines.size} Chat clips in Door World`,
});
