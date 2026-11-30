export const doorAssemblyDirectory = '/generated/backgrounds/ink-ocean/door-assembly/';

export const doorAssemblyFrames = [
  '01-simone-finds-the-source',
  '02-cole-and-simone-brace-the-frame',
  '03-first-plank',
  '04-upper-hinge-appears',
  '05-upper-plank-cole-braces',
  '06-lower-middle-hinge-appears',
  '07-lower-middle-plank',
  '08-upper-middle-hinge-appears',
  '09-upper-middle-plank',
  '10-top-hinge-appears',
  '11-top-plank',
  '12-lower-hinge-appears',
  '13-lower-plank',
  '14-bottom-hinge-appears',
  '15-bottom-plank',
  '16-storm-settles',
  '17-door-closed',
  '18-door-open',
].map(name => `${doorAssemblyDirectory}${name}.webp`);

export const openDoorFrame = doorAssemblyFrames[17];

// These keys stay attached to their authored lines through transcript edits.
export const doorAssemblyCueFrames = new Map<string, string>([
  ['P2-6:6:16gg74n', doorAssemblyFrames[2]], // Simone answers to her name.
  ['P2-6:8:14cmav8', doorAssemblyFrames[3]], // Words have meaning.
  ['P2-6:9:1g49b4', doorAssemblyFrames[4]], // Simone echoes Cole's words.
  ['P2-6:11:1lcvsf7', doorAssemblyFrames[5]], // Memory.
  ['P2-6:14:19q0aiu', doorAssemblyFrames[6]], // Simone echoes Cole's memory line.
  ['P2-6:16:1wor9dq', doorAssemblyFrames[7]], // "Different speaker, different hinge!"
  ['P2-6:18:1k2msm2', doorAssemblyFrames[8]],
  ['P2-6:19:1jji6sj', doorAssemblyFrames[9]], // The ground holds.
  ['P2-6:20:1k2msm2', doorAssemblyFrames[10]],
  ['P2-6:22:1k2msm2', doorAssemblyFrames[12]],
  ['P2-6:23:16crp9t', doorAssemblyFrames[13]], // This line can be hidden and its artwork still plays.
  ['P2-6:24:1wewgjr', doorAssemblyFrames[14]],
]);
