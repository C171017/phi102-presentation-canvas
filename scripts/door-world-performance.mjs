const stabilityByScene = {
  'P2-1': 0.43, 'P2-2a': 0.34, 'P2-2c': 0.43,
  'P2-3': 0.43, 'P2-4': 0.37, 'P2-5': 0.33, 'P2-6': 0.33, 'P2-7': 0.4,
};

// Each entry gives the cue’s speed and style.
const deliveries = new Map([
  ["Have you seen a door around here?", [1, 0.15]],
  ["They keep calling my world fake.", [0.94, 0.14]],
  ["Simone’s community takes it for granted that her world is fake. I don’t. You with me, chat?", [1.02, 0.25]],
  ["Agree.", [1.03, 0.17]],
  ["Quick: what color is the sky?", [1.08, 0.26]],
  ["Orange.", [1.02, 0.13]],
  ["See? You didn't check whether I was messing with you.", [1.07, 0.25]],
  ["Were you?", [0.98, 0.21]],
  ["Never.", [0.92, 0.18]],
  ["Don't look too long. The prettiest worlds are the hardest to leave.", [0.93, 0.16]],
  ["…Never mind.", [0.91, 0.11]],
  ["I know him. I don't know how I know him.", [0.92, 0.16]],
  ["…What is that?", [0.91, 0.18]],
  ["So that's the door he meant.", [0.95, 0.16]],
  ["Is this even real—", [0.95, 0.18]],
  ["This world is fake! Any objections?", [1.03, 0.25]],
  ["…No jury.", [0.88, 0.12]],
  ["There's no door. How do I close a door that isn't there?!", [1.05, 0.26]],
  ["You—!", [1.04, 0.25]],
  ["No time to explain. Do it with me.", [1.12, 0.27]],
  ["O Hinges! Fixed Points Theoretical! You who have held still for generations, that we might doubt all else!", [0.98, 0.3]],
  ["O Hinges! Fixed Points Theoretical! Hold still for the duration of this question!", [0.99, 0.31]],
  ["Simone!", [1.06, 0.32]],
  ["…Here!", [1.04, 0.28]],
  ["To ask, our words must mean!", [1.06, 0.29]],
  ["Our words must mean!", [1.04, 0.23]],
  ["What we remember, we remember!", [1.02, 0.3]],
  ["we remember!", [1.04, 0.23]],
  ["To see it shut, my eyes must—", [0.98, 0.24]],
  ["Different door, different hinge!", [1.1, 0.32]],
  ["Different speaker, different hinge!", [1.08, 0.32]],
  ["—WORK!", [1.08, 0.32]],
  ["The ground holds!", [1.08, 0.31]],
  ["The door is here!", [1.03, 0.29]],
  ["And you—you're not lying to me!", [0.99, 0.27]],
  ["For this door, and this door alone—", [0.94, 0.24]],
  ["—we take you as given, without further reasons!", [0.97, 0.25]],
  ["These questions we return to you: CLOS—", [1.03, 0.28]],
  ["…I'm off.", [0.91, 0.12]],
]);

const continuity = new Map([
  ['O Hinges! Fixed Points Theoretical! Hold still for the duration of this question!', {
    previous_text: 'No time to explain. Do it with me.', next_text: 'Simone!',
  }],
  ['we remember!', { previous_text: 'What we remember, we remember!', next_text: 'Different speaker, different hinge!' }],
  ['Different speaker, different hinge!', { previous_text: 'we remember!' }],
]);

const chatDeliveries = new Map([[3, [1.03, 0.17]], [4, [1.09, 0.23]], [5, [0.98, 0.28]]]);

export function doorWorldPerformance(cue, text) {
  const chat = cue.speaker === 'Chat' ? chatDeliveries.get(cue.sourceNumber) : undefined;
  const [speed, style] = chat ?? deliveries.get(text) ?? [1, 0.18];
  return {
    voiceSettings: { similarity_boost: 0.8, stability: stabilityByScene[cue.scene] ?? 0.4, speed, style },
    context: continuity.get(text),
  };
}
