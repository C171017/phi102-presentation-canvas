import coleManifest from './cole-voice-clips.json';
import doorChatManifest from './door-chat-voice-clips.json';
import { dialoguePlaybackRate } from './dialogue-playback';
import simoneManifest from './simone-voice-clips.json';
import { isDoorWorldScene, isSimoneCue } from './simone-voice-lines';
import sowattManifest from './sowatt-voice-clips.json';
import { spokenWords } from './timed-voice-words';
import './timed-dialogue.css';

type Clip = { file: string; words: readonly (readonly number[])[]; phrases?: boolean };
const simoneClips: Readonly<Record<string, Clip & { text?: string }>> = simoneManifest;
const coleClips: Readonly<Record<string, Clip & {
  text: string;
  duet?: { file: string; simoneFile: string };
}>> = coleManifest;
const doorChatClips: Readonly<Record<string, Clip & { text: string }>> = doorChatManifest;
const sowattClips: Readonly<Record<string, Clip & { text: string }>> = sowattManifest;

type VoiceCue = { key: string; scene: string; speaker: string; kind?: string; silent?: boolean };

export function generatedDialogueAudio(cue: VoiceCue, text: string) {
  if (cue.silent || cue.scene === 'P1') return;
  const words = spokenWords(text);
  const spoken = words.map(word => word.text).join(' ');
  const { key, scene, speaker } = cue;
  const doorWorld = isDoorWorldScene(scene);
  let folder: string;
  let clip: Clip | undefined;
  let file: string | undefined;
  if (isSimoneCue(cue)) {
    folder = 'simone';
    if (doorWorld) {
      const simone = simoneClips[key];
      if (simone?.text !== spoken) return;
      clip = simone;
      const cole = coleClips[key];
      if (speaker === 'Both' && cole?.text === spoken && cole.duet?.simoneFile === simone.file) {
        folder = 'cole';
        file = cole.duet.file;
      }
    } else {
      clip = Object.hasOwn(simoneClips, spoken) ? simoneClips[spoken] : undefined;
    }
  } else {
    const manifest = doorWorld && speaker === 'Cole' ? coleClips
      : doorWorld && speaker === 'Chat' ? doorChatClips : sowattClips;
    const matched = manifest[key];
    if (matched?.text !== spoken) return;
    clip = matched;
    folder = manifest === coleClips ? 'cole' : manifest === doorChatClips ? 'door-chat' : 'sowatt';
  }
  if (!clip || clip.words.length !== words.length) return;
  return { clip, words, url: `/voices/${folder}/${file ?? clip.file}` };
}

export function createDialogueVoice() {
  const audio = new Audio();
  audio.preload = 'none';
  audio.defaultPlaybackRate = dialoguePlaybackRate;
  audio.preservesPitch = true;
  let close: (() => void) | undefined;
  const completed = new Set<string>();

  function stop() {
    const cancel = close;
    close = undefined;
    cancel?.();
  }

  function play(target: HTMLElement, text: string, cue: VoiceCue) {
    stop();
    if (document.hidden || completed.has(cue.key)) return false;
    const generated = generatedDialogueAudio(cue, text);
    if (!generated) return false;
    const { clip, words, url } = generated;

    const fragments = document.createDocumentFragment();
    let offset = 0;
    const spans = words.map(word => {
      fragments.append(text.slice(offset, word.offset));
      const span = document.createElement('span');
      span.className = 'timed-dialogue-word';
      span.textContent = word.text;
      fragments.append(span);
      offset = word.offset + word.text.length;
      return span;
    });
    fragments.append(text.slice(offset));
    target.replaceChildren(fragments);

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let frame = 0;
    let active = -1;
    let waitingForGesture = false;
    let started = false;
    function clear() {
      // Let the current line finish naturally. The threshold only governs replays.
      if (started && Number.isFinite(audio.duration) && audio.duration > 0 && audio.currentTime / audio.duration >= 0.9) {
        completed.add(cue.key);
      }
      listeners.abort();
      cancelAnimationFrame(frame);
      audio.pause();
      if (target.textContent === text) target.textContent = text;
    }
    close = clear;
    function finish() {
      if (close === clear) stop();
    }
    function highlight(index: number, shown: boolean) {
      if (index < 0) return;
      const [start, end] = clip.words[index];
      spans[index].classList.toggle('is-spoken-word', shown);
      if (!clip.phrases) return;
      // A Japanese phrase and its English translation share one timing interval.
      for (let i = index + 1; i < spans.length; i++) {
        if (clip.words[i][0] !== start || clip.words[i][1] !== end) break;
        spans[i].classList.toggle('is-spoken-word', shown);
      }
    }
    function paint() {
      if (close !== clear) return;
      const position = audio.currentTime;
      const index = clip.words.findIndex(([start, end]) => position >= start && position < end);
      if (index !== active) {
        highlight(active, false);
        highlight(index, true);
        active = index;
      }
      frame = requestAnimationFrame(paint);
    }
    function begin() {
      if (close !== clear) return;
      waitingForGesture = false;
      audio.playbackRate = dialoguePlaybackRate;
      void audio.play().catch(error => {
        if (close !== clear) return;
        if (error instanceof DOMException && error.name === 'NotAllowedError') waitingForGesture = true;
        else finish();
      });
    }
    function retry() {
      if (waitingForGesture) begin();
    }
    document.addEventListener('pointerdown', retry, { ...options, capture: true });
    document.addEventListener('keydown', retry, { ...options, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) finish();
    }, options);
    audio.addEventListener('playing', () => {
      started = true;
      cancelAnimationFrame(frame);
      paint();
    }, options);
    audio.addEventListener('ended', finish, options);
    audio.addEventListener('error', finish, options);
    audio.src = url;
    begin();
    return true;
  }

  function resetVisit() {
    stop();
    completed.clear();
  }

  return { play, stop, resetVisit };
}
