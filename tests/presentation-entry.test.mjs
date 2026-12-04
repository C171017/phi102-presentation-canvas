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

function roomFixture({ presenter = false, entryOnDemand = !presenter, autoReport = true, cards = false } = {}) {
  let pending, presence, client, cueChanged, reviewChanged, currentReview;
  let currentCue = 0;
  const opened = [], applied = [], sent = [], reviews = [];
  const { createPresentationClient } = loadFunctions('live-presentation.ts', ['createPresentationClient'], {
    isSlide: index => index >= 0, isCue: Number.isInteger,
    isPresentationReview: value => value === 'cole' || value === 'locked-cole' ||
      (Number.isInteger(value) && value >= 1 && value <= 7),
    setTimeout(fn) { pending = fn; return 1; }, clearTimeout() { pending = undefined; },
  });
  client = createPresentationClient({ focus() {} }, index => {
    opened.push(index);
    if (autoReport) client.reportSlide(index);
  }, presenter, message => sent.push(JSON.parse(JSON.stringify(message))), undefined, {
    subscribe: listener => { cueChanged = listener; },
    apply: (index, cue) => applied.push([index, cue]),
    read: () => currentCue,
    review: cards ? {
      read: () => currentReview,
      apply: review => reviews.push(review),
      clear: () => reviews.push(null),
      subscribe: listener => { reviewChanged = listener; },
    } : undefined,
  }, { entryOnDemand, onPresence: value => { presence = value; } });
  const receive = (slide, cue, presenterOnline, counts = [], presenterReview) =>
    client.showState({ presenterSlide: slide, presenterCue: cue, presenterOnline, counts, presenterReview });
  return {
    client, opened, applied, sent, receive, reviews, expire: () => pending?.(), presence: () => presence,
    playCue(cue) { currentCue = cue; cueChanged(); },
    reviewCard(review) { currentReview = review; reviewChanged(); },
  };
}

test('an offline room opens slide one and follows when the presenter arrives', () => {
  const { client, opened, applied, presence, receive } = roomFixture();
  client.enter();
  receive(7, 2, false);
  assert.deepEqual(opened, [0]);
  assert.deepEqual(applied, []);
  assert.equal(presence().presenter, undefined);
  receive(7, 2, true);
  assert.deepEqual(opened, [0, 7]);
  assert.deepEqual(applied, [[7, 2]]);
  assert.equal(presence().presenter.slide, 7);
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

test('audience can see the presenter from the map, browse, and rejoin at the latest cue', () => {
  const { client, opened, applied, receive, sent, presence, playCue } = roomFixture();
  receive(7, 2, true, [3]);
  assert.deepEqual(opened, []);
  assert.equal(presence().audienceCounts, undefined);
  assert.equal(sent.at(-1).slide, null);
  assert.equal(presence().presenter.following, false);
  presence().presenter.follow();
  assert.equal(presence().presenter.following, true);
  presence().presenter.follow();
  assert.deepEqual(opened, [7]);
  playCue(3);
  assert.equal(presence().presenter.following, false);
  receive(8, 4, true);
  assert.deepEqual(opened, [7]);
  assert.equal(presence().presenter.slide, 8);
  presence().presenter.follow();
  assert.deepEqual(applied, [[7, 2], [8, 4]]);
  client.reportSlide(-1);
  receive(9, 5, true);
  assert.deepEqual(opened, [7, 8]);
  assert.equal(sent.at(-1).slide, null);
  presence().presenter.follow();
  assert.deepEqual(opened, [7, 8, 9]);
});

test('counts follow the rendered slide and a manual navigation can interrupt a remote transition', () => {
  const { client, opened, applied, receive, sent } = roomFixture({ entryOnDemand: false, autoReport: false });
  receive(7, 2, true);
  receive(7, 3, true);
  assert.equal(sent.at(-1).slide, null);
  client.reportSlide(7);
  assert.equal(sent.at(-1).slide, 7);
  receive(8, 4, true);
  client.browse();
  receive(9, 5, true);
  client.reportSlide(10);
  assert.deepEqual(opened, [7, 8]);
  assert.deepEqual(applied, [[7, 2], [7, 3], [8, 4]]);
  assert.equal(sent.at(-1).slide, 10);
});

test('only the presenter receives audience counts and reconnecting publishes the current cue', () => {
  const { client, receive, opened, sent, presence, playCue } = roomFixture({ presenter: true });
  receive(7, 2, true, [0, 2]);
  assert.deepEqual(opened, [7]);
  assert.deepEqual(presence().audienceCounts, [0, 2]);
  assert.equal(presence().presenter, undefined);
  client.clearState();
  playCue(4);
  receive(7, 2, true, [0, 2]);
  assert.deepEqual(sent, [{ type: 'cue', slide: 7, cue: 4 }]);
});

test('following viewers mirror card reviews on the same cue and see the current card when rejoining', () => {
  const { client, presence, receive, reviews, applied } = roomFixture({ cards: true });
  receive(7, 3, true, [], 'locked-cole');
  assert.deepEqual(reviews, []);
  client.enter();
  receive(7, 3, true);
  receive(7, 3, true, [], 'cole');
  receive(7, 3, true, [2], 'cole');
  assert.deepEqual(reviews, ['locked-cole', undefined, 'cole']);
  client.browse();
  receive(7, 3, true, [], 'locked-cole');
  assert.deepEqual(reviews, ['locked-cole', undefined, 'cole', null]);
  presence().presenter.follow();
  receive(7, 3, false);
  assert.deepEqual(reviews, ['locked-cole', undefined, 'cole', null, 'locked-cole', null]);
  assert.deepEqual(applied, [[7, 3], [7, 3]]);
});

test('the presenter reports rapid card open and close events without waiting for a room update', () => {
  const { client, receive, reviewCard, sent } = roomFixture({ presenter: true, cards: true });
  receive(7, 3, true);
  reviewCard('cole');
  reviewCard(undefined);
  reviewCard('locked-cole');
  client.clearState();
  receive(7, 3, true);
  assert.deepEqual(sent.filter(event => event.type === 'review').map(event => event.review), [
    null, 'cole', null, 'locked-cole', 'locked-cole',
  ]);
});

test('following viewers mirror the evidence deck and late joiners show the active page', () => {
  const audience = roomFixture({ cards: true, entryOnDemand: false });
  audience.receive(7, 3, true, [], 1);
  audience.receive(7, 3, true, [], 2);
  audience.client.browse();
  audience.receive(7, 3, true, [], 3);
  audience.receive(7, 3, true, [], 4);
  assert.deepEqual(audience.reviews, [1, 2, null]);
  assert.equal(audience.presence().presenter.following, false);
  audience.presence().presenter.follow();
  audience.receive(7, 3, true, [], 8);
  assert.deepEqual(audience.reviews, [1, 2, null, 4, undefined]);
  const lateAudience = roomFixture({ cards: true });
  lateAudience.receive(7, 3, true, [], 5);
  lateAudience.client.enter();
  lateAudience.receive(7, 3, true, [], undefined);
  assert.deepEqual(lateAudience.reviews, [5, undefined]);
  assert.deepEqual(lateAudience.applied, [[7, 3]]);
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
