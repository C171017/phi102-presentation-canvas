import { legendSlides } from './slide-content';
import { inkPassages, type InkOceanCue } from './ink-ocean-scenes';
import { doorAssemblyCueFrames, doorAssemblyFrames, openDoorFrame } from './door-assembly';
import type { DialogueStructure } from './shared-slide-data';

const classroomScript: (InkOceanCue & { scene: string; phase?: 'question' | 'result' | 'reveal' })[] = [
  { scene: 'contemporary-heading', speaker: 'Professor Lin', text: 'Contextualism is the idea that what we mean when we say “I know” can change depending on the conversation.' },
  { scene: 'contemporary-heading', speaker: 'Professor Lin', phase: 'question', text: 'What do you see there?' },
  { scene: 'contemporary-heading', speaker: 'Professor Lin', phase: 'result', text: 'Ten seconds, a room full of philosophers, and somehow you’re all wrong. Well, Contemporary Contextualism it is. Read the texts.' },
  { scene: 'contemporary-heading', speaker: 'Professor Lin', text: 'Anyway, long, long ago, when the chalk in this very room was still young, it has a very different name:' },
  { scene: 'contemporary-heading', speaker: 'Professor Lin', phase: 'reveal', text: 'Flexible foundationalism.' },
  ...legendSlides.flatMap(({ id, cues }) => cues.map(line => ({ ...line, scene: id }))),
];

// Scene-local ordinals and the authored cue identify edits without shifting to a
// different line after a source-script revision.
const counts = new Map<string, number>();
const classroomCueKeys = classroomScript.map(cue => {
  if (cue.trialCallToOrder) return 'P1:call-to-order';
  const source = cue.sourceScene ?? cue.scene;
  const index = counts.get(source) ?? 0;
  counts.set(source, index + 1);
  let hash = 2166136261;
  for (const character of cue.speaker + '\0' + cue.text) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  }
  const key = `${source}:${index}:${(hash >>> 0).toString(36)}`;
  // Keep existing edit keys when Simone's two opening pages trade places.
  if (key === 'P1:1:1zx6q5') return 'P1:2:1zx6q5';
  if (key === 'P1:2:12rk9zz') return 'P1:1:1kcwvkx';
  // The undoubted-foundations cue keeps its saved edit key when reassigned from the Stranger to the narrator.
  return key === 'L7:2:18zswrl' ? 'L7:2:e0bdc8' : key;
});

export const openingClassroomScene = 'contemporary-heading';
const relocatedQuestionTextNumber = 999;
export const customCueOffset = 3000;
export const customCueKeyPattern = /^line-[0-9a-f]{32}$/;
export const customCueNumber = (key: string) => customCueOffset + Number.parseInt(key.slice(5, 17), 16);
export const maxAddedCues = 200;

type ClassroomCue = typeof classroomScript[number] & { key: string; number: number; sourceNumber: number; original: boolean; silent?: true; artworkDescription?: string };
const authoredByScene = new Map<string, ClassroomCue[]>();
for (const [index, cue] of classroomScript.entries()) {
  const scene = authoredByScene.get(cue.scene) ?? [];
  const key = classroomCueKeys[index];
  const background = doorAssemblyCueFrames.get(key) ?? cue.background;
  scene.push({ ...cue, background, key, number: scene.length, sourceNumber: scene.length, original: true });
  authoredByScene.set(cue.scene, scene);
}
const doorClosingCues = authoredByScene.get('P2-6')!;
const doorClaim = doorClosingCues.findIndex(cue => cue.key === 'P2-6:21:13yut0q');
if (doorClaim >= 0) {
  // Let "The door is here!" finish before advancing to the lower hinge.
  doorClosingCues.splice(doorClaim + 1, 0, { scene: 'P2-6', key: 'P2-6:lower-hinge', speaker: '', text: '',
    background: doorAssemblyFrames[11], number: 899, sourceNumber: doorClaim + 1, original: true, silent: true });
}
doorClosingCues.push({ scene: 'P2-6', key: 'P2-6:storm-settles', speaker: '', text: '',
  background: doorAssemblyFrames[15], number: 900, sourceNumber: doorClosingCues.length, original: true, silent: true });
doorClosingCues.push(
  { scene: 'P2-6', key: 'P2-6:door-closed', speaker: '', text: '', silent: true, original: true,
    number: 901, sourceNumber: doorClosingCues.length, background: doorAssemblyFrames[16],
    artworkDescription: 'The door stands alone in the flooded courtyard. Seven dark planks are shut, each on a brass hinge at the right.' },
  { scene: 'P2-6', key: 'P2-6:door-open', speaker: '', text: '', silent: true, original: true,
    number: 902, sourceNumber: doorClosingCues.length + 1, background: openDoorFrame,
    artworkDescription: 'All seven planks have swung open to the right. Pure white light fills the doorway and reflects on the water.' },
);
const trialCues = authoredByScene.get('P1');
const callToOrder = trialCues?.find(cue => cue.trialCallToOrder);
if (trialCues && callToOrder) {
  // Give the inserted page a fresh wire number and preserve the later pages' numbers.
  for (const cue of trialCues.slice(callToOrder.number + 1)) cue.number--;
  callToOrder.number = trialCues.length - 1;
}
// The transition stays in Story view. Retire the game page after assigning the wire cue numbers.
if (trialCues?.[0]?.key === 'P1:0:13y293n') trialCues.shift();

export function authoredCues(scene: string) {
  return authoredByScene.get(scene) ?? [];
}

export function unlabeledYTurn(cue: ClassroomCue) {
  return cue.speaker === 'Y' && !cue.speakerId
    ? authoredCues(cue.scene).slice(0, cue.sourceNumber).filter(line => line.speaker === 'Y').length
    : 0;
}

export function editableCueSequence(scene: string) {
  return scene !== 'P1' && authoredCues(scene).some(cue => cue.text);
}

function placeQuiz(cues: ClassroomCue[], after: string | null) {
  const questionIndex = cues.findIndex(cue => cue.phase === 'question');
  const anchorIndex = after === null ? -1 : cues.findIndex(cue => cue.key === after && !cue.silent);
  if (questionIndex < 0 || (after !== null && anchorIndex < 0)) return;
  let position = anchorIndex + 1;
  if (position === questionIndex) return;
  const question = cues[questionIndex];
  if (question.silent) {
    cues.splice(questionIndex, 1);
    if (questionIndex < position) position--;
  } else {
    cues[questionIndex] = { ...question, phase: undefined, number: relocatedQuestionTextNumber };
  }
  cues.splice(position, 0, { ...question, key: 'classroom-quiz', text: '', silent: true });
}

export const inkPassageStarts = new Map<string, ClassroomCue>(
  [...inkPassages].flatMap(([scene, passages]) => passages.map(id =>
    [id, authoredCues(scene).find(cue => cue.sourceScene === id)!] as const)),
);

export function joinInkPassageEdits(structures?: Record<string, DialogueStructure>) {
  if (!structures || !Object.keys(structures).some(id => inkPassageStarts.has(id))) return structures;
  const joined = { ...structures };
  for (const [id, { scene }] of inkPassageStarts) {
    const previous = joined[id];
    if (!previous) continue;
    delete joined[id];
    const current = joined[scene];
    const order = current?.order ?? previous.order;
    joined[scene] = {
      added: [...(current?.added ?? []), ...previous.added.map(cue =>
        cue.after === null ? { ...cue, after: `${id}:start` } : cue)],
      removed: [...new Set([...(current?.removed ?? []), ...previous.removed])],
      ...(order ? { order } : {}),
    };
  }
  return joined;
}

export function buildClassroomScript(structure?: Record<string, DialogueStructure>): ClassroomCue[] {
  const structures = joinInkPassageEdits(structure);
  if (!structures) return [...authoredByScene.values()].flat();
  return [...authoredByScene].flatMap(([scene, base]) => {
    const edits = structures[scene];
    if (!edits) return base;
    const removed = new Set(edits.removed);
    const after = new Map<string | null, typeof edits.added>();
    for (const cue of edits.added) {
      const siblings = after.get(cue.after) ?? [];
      siblings.push(cue);
      after.set(cue.after, siblings);
    }
    let result: ClassroomCue[] = [];
    function appendAdded(anchor: string | null, from: ClassroomCue) {
      const children = after.get(anchor);
      if (!children) return;
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        const cue: ClassroomCue = { scene, key: child.key, text: child.text, speaker: from.speaker,
          speakerId: from.speakerId, kind: from.kind, background: from.background, number: customCueNumber(child.key),
          sourceNumber: from.sourceNumber, original: false };
        if (!removed.has(cue.key)) result.push(cue);
        appendAdded(cue.key, cue);
      }
    }
    appendAdded(null, base[0]);
    for (const cue of base) {
      const passageStart = cue.sourceScene && cue === inkPassageStarts.get(cue.sourceScene);
      if (passageStart) appendAdded(`${cue.sourceScene}:start`, cue);
      if (!removed.has(cue.key)) result.push(cue);
      // These cues also drive something other than transcript text.
      else if (cue.phase || (cue.background && (!cue.sourceScene || passageStart))) result.push({ ...cue, silent: true });
      appendAdded(cue.key, cue);
    }
    // Keep the opening illustration available even when its dialogue is removed.
    if (inkPassages.has(scene) && result[0]?.background) result.unshift({ ...base[0], silent: true });
    if (edits.order?.length) {
      const visible = new Map(result.filter(cue => !cue.silent).map(cue => [cue.key, cue]));
      const ordered = edits.order.flatMap(key => {
        const cue = visible.get(key);
        return cue ? [cue] : [];
      });
      const orderedKeys = new Set(ordered.map(cue => cue.key));
      // Keep silent events and rows omitted from a saved order in their existing slots.
      let next = 0;
      result = result.map(cue => !cue.silent && orderedKeys.has(cue.key) ? ordered[next++] : cue);
    }
    if (scene === openingClassroomScene && edits.quizAfter !== undefined) placeQuiz(result, edits.quizAfter);
    return result.length ? result : [{ ...base[0], silent: true }];
  });
}
