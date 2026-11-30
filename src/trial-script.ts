import type { InkOceanCue, InkOceanScene } from './ink-ocean-scenes';
import { trialArt } from './trial-art';

const directionShots: readonly [RegExp, string][] = [
  [/the judge looks|only the judge|above the bench|the gallery roars with laughter/i, trialArt.judge],
  [/confetti rains down|confetti flies back up/i, trialArt.witness],
  [/^The laughter stops\.$/i, trialArt.confetti],
  [/slumps over the desk/i, trialArt.asleep],
  [/a small old woman stands/i, trialArt.motherObjects],
  [/jolts awake/i, trialArt.prosecutor],
  [/^Smirking\.$/, trialArt.prosecutorSmirk],
  [/prosecutor sweats/i, trialArt.prosecutorRattled],
  [/^She points at the bench\.$/i, trialArt.witnessPoints],
  [/^She raises the gavel\.$/i, trialArt.witnessGavel],
  [/the dream breaks/i, trialArt.doorTransitionStart],
];

const speakerShots: Readonly<Record<string, string | undefined>> = {
  Simone: trialArt.witness,
  Judge: trialArt.judge,
  Prosecutor: trialArt.prosecutor,
  'Old woman': trialArt.motherObjects,
};

export function trialShout(raw: string) {
  return /^(OBJECTION!|TAKE THAT!)/.exec(raw)?.[0];
}

function speakerShot(cue: InkOceanCue) {
  const shout = trialShout(cue.text);
  if (shout === 'OBJECTION!' && cue.speaker === 'Prosecutor') return trialArt.prosecutorObjection;
  if (shout === 'OBJECTION!' && cue.speaker === 'Old woman') return trialArt.motherPoints;
  if (shout === 'TAKE THAT!' && cue.speaker === 'Simone') return trialArt.witnessRebuttal;
  if (cue.speaker === 'Prosecutor' && /I withdraw the objection\./i.test(cue.text)) return trialArt.prosecutorRattled;
  return speakerShots[cue.speaker];
}

export function trialDialogueText(raw: string, edited?: string) {
  if (edited !== undefined) return edited;
  const shout = trialShout(raw);
  if (shout) return raw.slice(shout.length).trim() || (shout === 'OBJECTION!' ? 'Objection!' : 'Take that!');
  return /^Banner: (.+)/.exec(raw)?.[1] ?? raw;
}

function dialoguePages(text: string): string[] {
  // Break at a sentence when possible. All viewers get the same page boundaries.
  const pages: string[] = [];
  let page = '';
  for (const sentence of text.match(/[^.!?]+[.!?]*|[.!?]+/g) ?? []) {
    const words = sentence.trim().split(/\s+/);
    if (page && page.length + sentence.length > 76) {
      pages.push(page);
      page = '';
    }
    for (const word of words) {
      if (page && page.length + word.length + 1 > 88) {
        pages.push(page);
        page = '';
      }
      page += (page ? ' ' : '') + word;
    }
  }
  if (page) pages.push(page);
  return pages;
}

export function trialPages(beats: InkOceanScene[]): InkOceanCue[] {
  return beats.flatMap(beat => {
    let background = trialArt.witness;
    const pages = beat.cues.flatMap(cue => {
      background = speakerShot(cue) ?? background;
      return (cue.text.match(/\[[^\]]*\]|[^\[]+/g) ?? []).flatMap(part => {
        const direction = part.startsWith('[');
        const text = direction ? part.slice(1, -1).trim() : part.trim();
        if (!text) return [];
        if (direction) background = directionShots.find(([pattern]) => pattern.test(text))?.[1] ?? background;
        // Performance cues color the actor's delivery without interrupting it.
        if (direction && /^(Smirking|Quietly|Calmly|Looking at the gavel)\.$/.test(text)) return [];
        const pages = direction ? [text] : dialoguePages(text);
        return pages.map(text => ({
          ...cue, background, text,
          ...(direction ? { speaker: 'Stage direction', kind: 'direction' as const } : {}),
          ...(beat.id === 'P1' && cue.speaker === 'Judge' && text === 'Order! Order!' ? { trialCallToOrder: true as const } : {}),
        }));
      });
    });
    if (beat.id === 'P1-2' && pages[0]) pages[0].trialBanner = 'COURT IS NOW IN SESSION';
    return pages;
  });
}
