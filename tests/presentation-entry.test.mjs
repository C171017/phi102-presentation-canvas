import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function loadFunctions(file, names, globals) {
  const source = ts.createSourceFile(file, readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
  const text = source.statements
    .filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
    .map(node => node.getText(source).replace(/^export /, '')).join('\n');
  return vm.runInNewContext(`${ts.transpile(text, { target: ts.ScriptTarget.ES2022 })}\n({ ${names.join(', ')} })`, globals);
}

function roomFixture() {
  let pending, followButton, client;
  const opened = [], applied = [];
  const document = {
    querySelector: () => ({ querySelectorAll: () => [] }),
    createElement: () => followButton = { addEventListener() {} },
  };
  const { createPresentationClient } = loadFunctions('live-presentation.ts', ['createPresentationClient'], {
    document, isSlide: index => index >= 0, isCue: Number.isInteger,
    setTimeout(fn) { pending = fn; return 1; }, clearTimeout() { pending = undefined; },
  });
  client = createPresentationClient({ append() {} }, index => {
    opened.push(index);
    client.reportSlide(index);
  }, false, () => {}, undefined, { subscribe() {}, apply: (index, cue) => applied.push([index, cue]) }, { entryOnDemand: true });
  const receive = (slide, cue, presenterOnline) => client.showState({ presenterSlide: slide, presenterCue: cue, presenterOnline });
  return { client, opened, applied, followButton, receive, expire: () => pending?.() };
}

test('an offline room opens slide one even when the last presenter left on a later slide', () => {
  const { client, opened, applied, followButton, receive } = roomFixture();
  client.enter();
  receive(7, 2, false);
  assert.deepEqual(opened, [0]);
  assert.deepEqual(applied, []);
  assert.equal(followButton.hidden, true);
  receive(7, 2, true);
  assert.deepEqual(opened, [0]);
  assert.equal(followButton.hidden, false);
});

test('entry waits for presenter state and then follows both slide and cue changes', () => {
  const { client, opened, applied, receive, expire } = roomFixture();
  receive(7, 2, true);
  assert.deepEqual(opened, []);
  client.enter();
  receive(7, 3, true);
  receive(8, 1, true);
  expire();
  assert.deepEqual(opened, [7, 8]);
  assert.deepEqual(applied, [[7, 2], [7, 3], [8, 1]]);
});

test('an unreachable room falls back to the first slide, but an interrupted entry stays on the map', () => {
  const { client, opened, receive, expire } = roomFixture();
  client.enter();
  client.cancelEntry();
  expire();
  assert.deepEqual(opened, []);
  client.enter();
  expire();
  receive(7, 2, false);
  assert.deepEqual(opened, [0]);
});

test('persistent site storage suppresses the next opening until the marker is cleared', () => {
  const values = new Map();
  const window = { localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } };
  const newPage = () => loadFunctions('opening-guide.ts', ['claimFirstVisit'], { window, visitKey: 'test-visit' }).claimFirstVisit();
  assert.equal(newPage(), true);
  assert.equal(newPage(), false);
  values.clear();
  assert.equal(newPage(), true);
});
