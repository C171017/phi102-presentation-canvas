/// <reference types="vite/client" />
import { createCanvasGrid } from './canvas-grid';
import { constrainCanvasView, measureCanvasContent, openingCanvasFrames } from './canvas-pan';
import { createSectionWashes } from './canvas-section-washes';
import { createHostedLayout, createLayoutController } from './layout';
import initialLayout from './initial-layout';
import { initializeIllustrations } from './illustrations';
import { initializePaperSlides } from './paper-slides';
import { initializeVersionPairings } from './version-pairing-cards';
import { createConnections } from './connections';
import { createSlideNavigation } from './slides';
import { createPageExit } from './page-exit';
import { isEarlierLegendSlide, legendById, slides, whypocalypseScene, whypocalypseSlide } from './slide-content';
import { addLegendAnchors } from './ink-ocean-entries';
import { createClassroomDialogue } from './classroom-dialogue';
import { createOpeningGuide } from './opening-guide';
import { createOpeningVideo } from './opening-video';
import { createPrologue } from './prologue';
import openingMedia from './opening-media.json';
import type { PresentationCues } from './live-protocol';
import { createLocalQuizVotes } from './local-quiz-votes';
import { initializeRegressAnimations } from './regress-animations';
import { connectPresentation, liveMode } from './live-presentation';
import { createPaperMiniSlide } from './paper-mini-slide';
import type { createPaperPane } from './paper-pane';
import { OpenPaperReference, renderPaperLink, slidePaperLinks } from './paper-slide-links';
import { sharedSlideByKey } from './shared-slide-data';
import { openSharedSlides } from './shared-slides';
import type { ThreeLayer } from './three-layer';
import './style.css';
import './layout.css';
import './shared-slide-editor.css';

type View = { x: number; y: number; zoom: number };
type Stop = View & { duration?: number };
const viewport = document.querySelector<HTMLElement>('#viewport')!;
const backdrop = document.querySelector<HTMLElement>('#presentation-shell')!;
const navigation = document.querySelector<HTMLElement>('#presentation-navigation')!;
const renderGrid = createCanvasGrid(backdrop);
let canvasBounds = viewport.getBoundingClientRect();
let canvasContent: ReturnType<typeof measureCanvasContent>;
const world = document.querySelector<HTMLElement>('#world')!;
initializeIllustrations();
initializePaperSlides(world);
addLegendAnchors(world);
const updatePairingPreviews = initializeVersionPairings(world);
const updateConnections = createConnections(world);
const updateSectionWashes = createSectionWashes(world);
const disposeRegressAnimations = initializeRegressAnimations();
const view: View = { x: 0, y: 0, zoom: 1 };
const target: View = { ...view };
type RoomConnection = Pick<ReturnType<typeof connectPresentation>, 'reportSlide' | 'browse' | 'enter' | 'cancelEntry' | 'isFollowingPresenter'>;
let room: RoomConnection | undefined;
let localEntryRoom: Promise<RoomConnection> | undefined;
let paperPane: ReturnType<typeof createPaperPane> | undefined;
let pendingReference: OpenPaperReference | undefined;
backdrop.addEventListener(OpenPaperReference.type, event => {
  if (!(event instanceof OpenPaperReference)) return;
  if (paperPane) void paperPane.openReference(event.reference, event.source);
  else pendingReference = event;
});
const localDev = import.meta.env.DEV && Boolean(import.meta.hot) && !liveMode;
const onHostMac = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const requestedRole = localDev ? new URLSearchParams(location.search).get('role') : null;
const previewRole = localDev && !onHostMac ? 'audience'
  : requestedRole === 'audience' || requestedRole === 'presenter' ? requestedRole : null;
const hostedPresenter = liveMode && new URLSearchParams(location.hash.slice(1)).has('presenter');
const shared = liveMode ? await openSharedSlides() : undefined;
const localShared = localDev ? await openSharedSlides(true) : undefined;
const slideDocument = () => (shared ?? localShared)?.snapshot.document;
const sharedEditing = Boolean(shared?.snapshot.editable && !hostedPresenter);
const hostedRoom = liveMode && !sharedEditing && (hostedPresenter || import.meta.env.VITE_PRESENTATION_DAY === '1');
const localLivePreview = localDev && onHostMac && requestedRole === 'live-preview';
const publicPreview = localLivePreview || (liveMode && !hostedRoom);
const readOnly = (liveMode && !sharedEditing) || localLivePreview || previewRole !== null;
const playsOpeningCamera = publicPreview && readOnly;
let openingLayoutReady = !playsOpeningCamera;
let openingFrame: 'overview' | 'contextualism' | undefined = playsOpeningCamera ? 'overview' : undefined;
let openingFrames: ReturnType<typeof openingCanvasFrames> | undefined;
let openingTimer: number | undefined;
let showOpeningCue = false;
const role = hostedPresenter ? 'presenter' : hostedRoom ? 'audience'
  : localLivePreview ? 'live-preview' : previewRole ?? 'editor';
declare const __LOCAL_OPENING_VIDEO__: string;
const localOpening = localDev && (role === 'editor' || role === 'presenter');
const quizEnabled = role !== 'presenter';
const openScene = (id: string) => {
  const index = slides.findIndex(slide => slide.members[0] === id);
  slideNavigation.openStoryStep(index);
};
const openingVideo = liveMode || localLivePreview || localOpening
  ? createOpeningVideo(backdrop, (localOpening && __LOCAL_OPENING_VIDEO__) || openingMedia.path, () => slideNavigation.cutTo(whypocalypseSlide), {
    viewerControls: publicPreview || role === 'audience',
    showSkip: role === 'editor' || publicPreview || role === 'audience',
    reportPlayback: localDev && role === 'presenter'
      ? playing => import.meta.hot!.send('phi102:preview:opening', playing) : undefined,
  })
  : undefined;
const sharedCopy = (key: string) => slideDocument()?.copy[key];
const openingDialogue = createClassroomDialogue(backdrop, navigation, quizEnabled, openScene,
  (playsOpeningCamera || (!publicPreview && (localDev || hostedRoom)))
    ? createLocalQuizVotes(role === 'audience' || playsOpeningCamera, liveMode) : undefined,
  role === 'presenter', openingVideo?.play, sharedCopy, key => slideDocument()?.dialogue?.[key],
  () => slideDocument()?.dialogueStructure, () => !playsOpeningCamera || Boolean(room?.isFollowingPresenter()),
  () => room?.browse());
const prologue = createPrologue(viewport);
let currentIndex = -1;
const sharedPageCopy = createPaperMiniSlide(sharedCopy);
sharedPageCopy.element.classList.add('shared-page-copy');
sharedPageCopy.element.hidden = true;
backdrop.append(sharedPageCopy.element);
let canvasTitleLink: HTMLElement | undefined;

function showSharedPageCopy() {
  const slide = slides[currentIndex];
  const id = slide?.members[0];
  const entry = id && id !== whypocalypseScene && !isEarlierLegendSlide(currentIndex) && sharedSlideByKey.get(id);
  const links = id && slidePaperLinks[id];
  const savedPage = entry && !entry.panel && sharedCopy(entry.key);
  const titleInFrame = slide && (!('frameMembers' in slide) || slide.frameMembers?.some(member => member === id));
  const canvasTitle = entry && !entry.panel && links && !savedPage && titleInFrame
    ? document.getElementById(entry.key)?.querySelector(':scope > :is([role="heading"], h2)')
    : undefined;
  // Some artwork-led slides have no heading in the camera frame.
  const caption = entry && links && !entry.panel && !savedPage && !canvasTitle;
  sharedPageCopy.element.hidden = !(caption || savedPage);
  sharedPageCopy.element.classList.toggle('is-artwork-caption', Boolean(caption));
  if ((caption || savedPage) && entry) sharedPageCopy.show(entry.key);

  canvasTitleLink?.remove();
  canvasTitleLink = undefined;
  if (canvasTitle && links) {
    canvasTitleLink = document.createElement('span');
    canvasTitleLink.className = 'slide-paper-title-anchor';
    canvasTitleLink.append(renderPaperLink(links.title, true));
    canvasTitle.append(canvasTitleLink);
  }
}
let pendingCue: {slide: number; cue: number} | undefined;
const { cardReview, doorEvidence } = openingDialogue;
const cues: PresentationCues = {
  read: index => index === currentIndex ? openingDialogue.getCue() : 0,
  apply(index, cue) {
    if (index === currentIndex) {
      pendingCue = undefined;
      openingDialogue.setCue(cue);
    } else pendingCue = {slide: index, cue};
  },
  subscribe: listener => openingDialogue.onCue(listener),
  review: {
    read: () => doorEvidence.read() ?? cardReview.read(),
    apply(review) {
      if (typeof review === 'number') {
        cardReview.clear();
        doorEvidence.apply(review);
      } else {
        doorEvidence.apply();
        cardReview.apply(review);
      }
    },
    clear() {
      doorEvidence.apply();
      cardReview.clear();
    },
    subscribe(listener) {
      doorEvidence.subscribe(listener);
      cardReview.subscribe(listener);
    },
  },
};
const slideNavigation = createSlideNavigation(world, showSlideFrame, index => {
  currentIndex = index;
  const slide = slides[index];
  const id = slide?.members[0];
  const legend = id && legendById.get(id);
  viewport.toggleAttribute('data-regress-flashback', Boolean(legend));
  viewport.toggleAttribute('data-door-memory', id === 'P2-2a');
  if (!legend || !legend.background) viewport.style.removeProperty('--regress-background');
  const showingPrologue = prologue.show(id);
  openingDialogue.showScene(showingPrologue ? undefined : id, viewport.classList.contains('from-canvas'));
  showSharedPageCopy();
  if (id === 'before-lecture' || id === 'contemporary-heading') openingVideo?.preload();
  openingVideo?.close();
  if (pendingCue?.slide === index && (role === 'presenter' || room?.isFollowingPresenter())) {
    cues.apply(index, pendingCue.cue);
  }
  pendingCue = undefined;
  paperPane?.update(index);
  room?.reportSlide(index);
}, () => {
  pendingCue = undefined;
  room?.browse();
});
const openingGuide = playsOpeningCamera ? createOpeningGuide(document.getElementById('state-red')!, () => {
  stopOpeningCamera();
  viewport.focus({ preventScroll: true });
  if (room) room.enter();
  else if (localEntryRoom) void localEntryRoom.then(connection => connection.enter(), () => slideNavigation.open(0));
  else slideNavigation.open(0);
}) : undefined;
viewport.classList.toggle('canvas-editable', !readOnly);
viewport.querySelector<HTMLButtonElement>('.before-lecture-scene')!.addEventListener('click', () => {
  viewport.focus({ preventScroll: true });
  openingDialogue.advance();
});
let connectionsDirty = true;
const getLayoutView = () => ({ ...target });
function restoreLayoutView(restored: View) {
  Object.assign(view, restored);
  Object.assign(target, restored);
  connectionsDirty = true;
  queueMicrotask(wake);
}
const hostedLayout = shared && createHostedLayout(world, getLayoutView, restoreLayoutView, initialLayout, shared.snapshot.document.layout);
const layout = hostedLayout || createLayoutController(world, getLayoutView, restoreLayoutView, initialLayout, readOnly,
  () => openingDialogue.inlineEditing);
function invalidateConnections() { connectionsDirty = true; wake(); }
let threeLayer: ThreeLayer | undefined;
let loadingThree: Promise<ThreeLayer> | undefined;
function enableThree() {
  loadingThree ??= import('./three-layer').then(({ createThreeLayer }) => {
    threeLayer = createThreeLayer(viewport);
    threeLayer.resize(viewport.clientWidth, viewport.clientHeight);
    wake();
    return threeLayer;
  }).catch(error => {
    loadingThree = undefined;
    throw error;
  });
  return loadingThree;
}

let stops: Stop[] = [];
let stopIndex = -1;
let tween: { from: View; to: View; start: number; duration: number; opening: boolean } | undefined;
const clickTolerance = 5;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clampZoom = (zoom: number) => Math.min(8, Math.max(Math.min(.1, openingFrames?.overview.zoom ?? .1), zoom));
const pageExit = createPageExit(backdrop, viewport, view, slideNavigation.previewExit, render, () => {
  slideNavigation.leavePage();
  Object.assign(target, view);
  render();
  layout.schedule();
});
function animateTo(next: Partial<View>, duration: number, onCanvas = false, opening = false) {
  const to = { ...target, ...next };
  if (![to.x, to.y, to.zoom, duration].every(Number.isFinite)) return false;
  to.zoom = clampZoom(to.zoom);
  if (onCanvas) constrainCanvasView(to, canvasBounds, canvasContent);
  Object.assign(target, to);
  tween = { from: { ...view }, to, start: performance.now(), duration: reducedMotion.matches ? 0 : Math.max(0, duration), opening };
  wake();
  return true;
}
function stopOpeningCamera() {
  openingFrame = undefined;
  window.clearTimeout(openingTimer);
  showOpeningCue = false;
  openingGuide?.dismiss();
  if (tween?.opening) {
    tween = undefined;
    Object.assign(target, view);
  }
}
function goTo(next: Partial<View>, duration = 550) {
  room?.cancelEntry();
  stopOpeningCamera();
  pageExit.reset();
  if (!animateTo(next, duration, true)) return;
  slideNavigation.leavePage();
  layout.schedule();
}
function showSlideFrame(next: View, animate: boolean) {
  room?.cancelEntry();
  stopOpeningCamera();
  pageExit.reset();
  if (animate && !reducedMotion.matches && animateTo(next, 420)) {
    layout.schedule();
    return;
  }
  tween = undefined;
  Object.assign(view, next);
  Object.assign(target, next);
  render();
  layout.schedule();
}
function interruptCamera() {
  room?.cancelEntry();
  stopOpeningCamera();
  tween = undefined;
  slideNavigation.cancelOpening();
  Object.assign(target, view);
}
function resetCamera() {
  stopIndex = -1;
  goTo(openingFrames?.overview ?? { x: 0, y: 0, zoom: 1 });
}
function panBy(x: number, y: number) {
  if (slideNavigation.isFocused()) {
    tween = undefined;
    pageExit.move(x, y, 0, 450);
    return;
  }
  goTo({ x: target.x + x / target.zoom, y: target.y + y / target.zoom });
}
function step(direction: number) {
  if (openingDialogue.inlineEditing) return;
  if (openingVideo?.isOpen()) return;
  if (!stops.length && openingDialogue.stepDialogue(direction)) return;
  if (!stops.length) { slideNavigation.step(direction); return; }
  stopIndex = Math.max(0, Math.min(stops.length - 1, stopIndex + direction));
  goTo(stops[stopIndex], stops[stopIndex].duration);
}
navigation.querySelector<HTMLButtonElement>('.legend-paging button:first-child')!.addEventListener('click', () => step(-1));
navigation.querySelector<HTMLButtonElement>('.legend-paging button:last-child')!.addEventListener('click', () => step(1));

function positionWorld() {
  world.style.transform = `scale(${view.zoom}) translate(${-view.x}px, ${-view.y}px)`;
}
function render() {
  if (!openingLayoutReady) return;
  const settled = !tween && !drag;
  // Connections live inside the same transformed world: pan/zoom cannot
  // change their world-space geometry. Only content/layout edits invalidate it.
  if (connectionsDirty) {
    positionWorld();
    canvasContent = measureCanvasContent(world, view.zoom);
    slideNavigation.measure(view.zoom);
    if (playsOpeningCamera && canvasContent) {
      const railRight = document.querySelector('#slide-progress')!.getBoundingClientRect().right - canvasBounds.left;
      openingFrames = openingCanvasFrames(canvasContent, canvasBounds, railRight);
    }
  }
  if (settled && openingFrame && openingFrames) {
    if (openingFrame === 'overview' && openingTimer === undefined && !document.hidden) {
      if (openingGuide?.beginVisit()) {
        showOpeningCue = true;
        openingTimer = window.setTimeout(() => {
          openingFrame = 'contextualism';
          animateTo(openingFrames!.contextualism, 3600, true, true);
        }, 1700);
      } else {
        openingFrame = 'contextualism';
      }
    }
    Object.assign(view, openingFrames[openingFrame]);
    Object.assign(target, view);
    if (openingFrame === 'contextualism' && showOpeningCue && !document.hidden) {
      showOpeningCue = false;
      openingGuide?.show();
    }
  }
  const onCanvas = slideNavigation.isOnCanvas();
  if (onCanvas || pageExit.active()) constrainCanvasView(view, canvasBounds, canvasContent);
  if (onCanvas) constrainCanvasView(target, canvasBounds, canvasContent);
  const fitted = settled && slideNavigation.refit(view);
  if (fitted) {
    Object.assign(view, fitted);
    Object.assign(target, fitted);
  }
  positionWorld();
  world.classList.add('is-positioned');
  if (connectionsDirty) {
    connectionsDirty = false;
    updateConnections(view.zoom);
    updateSectionWashes(canvasContent?.items ?? []);
  }
  renderGrid(view, canvasBounds);
  slideNavigation.update(settled);
  if (canvasContent) updatePairingPreviews(view, canvasBounds, canvasContent.items, onCanvas);
  threeLayer?.render(view);
}
let frame: number | undefined;
function wake() { if (frame === undefined) frame = requestAnimationFrame(tick); }
function tick(now: number) {
  frame = undefined;
  if (tween) {
    const t = tween.duration ? Math.min(1, (now - tween.start) / tween.duration) : 1;
    const ease = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    const { from, to, opening } = tween;
    view.zoom = opening ? from.zoom * (to.zoom / from.zoom) ** ease : from.zoom + (to.zoom - from.zoom) * ease;
    // During the opening, the destination moves steadily across the screen as it grows.
    const remainingPan = opening ? (1 - ease) * from.zoom / view.zoom : 1 - ease;
    view.x = to.x + (from.x - to.x) * remainingPan;
    view.y = to.y + (from.y - to.y) * remainingPan;
    if (t === 1) tween = undefined;
  }
  // Public animation callbacks may edit arbitrary HTML content.
  if (animationCallbacks.size) connectionsDirty = true;
  render();
  if (tween || animationCallbacks.size) {
    for (const callback of animationCallbacks) {
      callback(now);
      // Also refresh after a callback edits content and unsubscribes itself.
      connectionsDirty = true;
    }
    wake();
  }
}
const animationCallbacks = new Set<(time: number) => void>();
function resize() {
  canvasBounds = viewport.getBoundingClientRect();
  threeLayer?.resize(viewport.clientWidth, viewport.clientHeight);
  invalidateConnections();
}
window.addEventListener('resize', resize);
const canvasResizeObserver = new ResizeObserver(resize);
canvasResizeObserver.observe(viewport);
function toggleFullscreen() {
  const action = document.fullscreenElement === backdrop
    ? document.exitFullscreen()
    : backdrop.requestFullscreen();
  void action.catch(error => console.warn('Could not toggle presentation full screen.', error));
}
window.addEventListener('keydown', (event) => {
  if (openingVideo?.isOpen() || event.defaultPrevented || event.isComposing ||
      event.ctrlKey || event.altKey || event.key.toLowerCase() !== 'f' || (event.metaKey && !event.shiftKey)) return;
  const target = event.target;
  if (!event.metaKey && target instanceof HTMLElement &&
      (target.isContentEditable || target.closest('input, textarea, select'))) return;
  event.preventDefault();
  if (!event.repeat) toggleFullscreen();
}, { capture: true });

window.addEventListener('keydown', (event) => {
  if (openingVideo?.isOpen() || openingDialogue.inlineEditing) return;
  const element = event.target;
  if (!(element instanceof HTMLElement) || event.defaultPrevented || event.isComposing || element.isContentEditable ||
      element.closest('input, textarea, select') || event.metaKey || event.ctrlKey || event.altKey) return;
  const arrowKey = event.key.startsWith('Arrow');
  if (arrowKey && (!event.shiftKey || element.closest('#paper-pane, .paper-mini-slide'))) {
    event.preventDefault();
    if (!openingDialogue.handleArrow(event.key, event.repeat)) {
      step(event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1);
    }
    return;
  }
  if (element.closest('a')) return;
  const navigationTarget = element.closest('#presentation-navigation button, .classroom-stage button, .before-lecture-scene');
  if (element.closest('button') && (!navigationTarget || event.key === ' ' || event.key === 'Enter')) return;
  if (!event.shiftKey && openingDialogue.handleArrow(event.key, event.repeat)) {
    event.preventDefault();
    return;
  }
  const panDistance = 600;
  switch (event.key) {
    case 'ArrowLeft': panBy(-panDistance, 0); break;
    case 'ArrowRight': panBy(panDistance, 0); break;
    case 'ArrowUp': panBy(0, -panDistance); break;
    case 'ArrowDown': panBy(0, panDistance); break;
    case ' ': case 'PageDown': step(event.shiftKey ? -1 : 1); break;
    case 'PageUp': step(-1); break;
    case '+': case '=':
      if (!slideNavigation.isFocused()) goTo({ zoom: target.zoom * 1.2 });
      break;
    case '-': case '_':
      if (slideNavigation.isFocused()) {
        tween = undefined;
        pageExit.move(0, 0, Math.log(1.2), 450);
      } else goTo({ zoom: target.zoom / 1.2 });
      break;
    case 'Home': case '0': resetCamera(); break;
    default: return;
  }
  event.preventDefault();
});
const selectedItems = new Set<HTMLElement>();
const selectionBox = document.querySelector<HTMLElement>('#selection-box')!;
function selectItems(items: Iterable<HTMLElement>) {
  selectedItems.clear();
  for (const item of items) selectedItems.add(item);
  world.querySelectorAll<HTMLElement>('.canvas-label').forEach(item => item.classList.toggle('is-selected', selectedItems.has(item)));
}
function moveSelection(label: HTMLElement, dx: number, dy: number) {
  // Snapshot all positions first; reading offsets after each write forces layout.
  const moves = [...(selectedItems.has(label) ? selectedItems : [label])].map(item => ({
    item, x: item.offsetLeft + dx, y: item.offsetTop + dy,
  }));
  for (const { item, x, y } of moves) {
    item.style.left = `${x}px`;
    item.style.top = `${y}px`;
  }
  layout.schedule();
  invalidateConnections();
}
world.querySelectorAll<HTMLElement>('.canvas-label').forEach((label) => {
  if (readOnly) {
    // These illustrations replay when they receive keyboard focus.
    if (label.matches('.scene, .regress-position')) label.tabIndex = 0;
    return;
  }
  label.tabIndex = 0;
  label.setAttribute('aria-describedby', 'label-instructions');
  const name = label.dataset.label ?? (label.classList.contains('canvas-media') ? 'image' : label.querySelector('div')?.textContent ?? 'item');
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'resize-handle';
  handle.setAttribute('aria-label', `Resize ${name}`);
  label.append(handle);
  const getScale = () => Number(label.style.getPropertyValue('--item-scale')) || 1;
  function setScale(value: number) {
    label.style.setProperty('--item-scale', String(Math.max(0.25, Math.min(4, value))));
    layout.schedule();
    invalidateConnections();
  }
  let resizing: { id: number; startX: number; startY: number; scale: number; width: number; height: number; zoom: number } | undefined;
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || resizing) return;
    event.stopPropagation(); event.preventDefault();
    interruptCamera();
    const rect = label.getBoundingClientRect();
    resizing = { id: event.pointerId, startX: event.clientX, startY: event.clientY, scale: getScale(), width: rect.width, height: rect.height, zoom: view.zoom };
    handle.setPointerCapture(event.pointerId); handle.focus({ preventScroll: true });
  });
  handle.addEventListener('pointermove', (event) => {
    if (!resizing || resizing.id !== event.pointerId) return;
    event.stopPropagation();
    const { startX, startY, scale, width, height, zoom } = resizing;
    // Project pointer movement onto the corner diagonal; center stays fixed.
    const growth = 2 * ((event.clientX - startX) * width + (event.clientY - startY) * height) / (width * width + height * height);
    setScale(scale * (1 + growth) * zoom / view.zoom);
  });
  const finishResize = (event: PointerEvent) => {
    if (resizing?.id === event.pointerId) { resizing = undefined; layout.save(); }
  };
  handle.addEventListener('pointerup', finishResize);
  handle.addEventListener('pointercancel', finishResize);
  handle.addEventListener('lostpointercapture', finishResize);
  handle.addEventListener('keydown', (event) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const delta = event.shiftKey ? 0.2 : 0.05;
    setScale(getScale() + (['ArrowRight', 'ArrowDown'].includes(event.key) ? delta : -delta));
  });
  label.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
    const step = 10 / view.zoom;
    switch (event.key) {
      case 'ArrowLeft': moveSelection(label, -step, 0); break;
      case 'ArrowRight': moveSelection(label, step, 0); break;
      case 'ArrowUp': moveSelection(label, 0, -step); break;
      case 'ArrowDown': moveSelection(label, 0, step); break;
      default: return;
    }
    event.preventDefault();
  });
});

let drag: {
  id: number; x: number; y: number; startX: number; startY: number;
  label: HTMLElement | null; retained: HTMLElement[]; slideEntry?: number;
} | undefined;
viewport.addEventListener('pointerdown', (event) => {
  if (readOnly || openingDialogue.inlineEditing) return;
  if (pageExit.active()) { pageExit.reset(); render(); }
  const element = event.target as HTMLElement;
  if (drag || event.button !== 0 || element.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
  interruptCamera();
  const label = element.closest<HTMLElement>('.canvas-label');
  const additive = event.shiftKey || event.metaKey || event.ctrlKey;
  const slideEntry = additive || event.altKey ? undefined : slideNavigation.entryFor(element);
  const retained = additive ? [...selectedItems] : [];
  if (label) {
    if (additive && selectedItems.has(label)) {
      selectItems([...selectedItems].filter(item => item !== label));
      return;
    }
    if (!selectedItems.has(label)) selectItems(additive ? [...selectedItems, label] : [label]);
    label.focus({ preventScroll: true });
  } else {
    selectItems(retained);
    viewport.focus({ preventScroll: true });
  }
  event.preventDefault();
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, label, retained, slideEntry };
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.toggle('dragging', Boolean(label) && slideEntry === undefined);
});
viewport.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  if (drag.slideEntry !== undefined) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < clickTolerance) return;
    drag.slideEntry = undefined;
    viewport.classList.add('dragging');
  }
  const dx = (event.clientX - drag.x) / view.zoom;
  const dy = (event.clientY - drag.y) / view.zoom;
  if (drag.label) moveSelection(drag.label, dx, dy);
  else {
    const left = Math.min(drag.startX, event.clientX), top = Math.min(drag.startY, event.clientY);
    const right = Math.max(drag.startX, event.clientX), bottom = Math.max(drag.startY, event.clientY);
    const bounds = viewport.getBoundingClientRect();
    const hits = [...drag.retained];
    world.querySelectorAll<HTMLElement>('.canvas-label').forEach(item => {
      if (getComputedStyle(item).visibility === 'hidden') return;
      const rect = item.getBoundingClientRect();
      if (rect.right >= left && rect.left <= right && rect.bottom >= top && rect.top <= bottom) hits.push(item);
    });
    selectionBox.hidden = false;
    Object.assign(selectionBox.style, { left: `${left - bounds.left}px`, top: `${top - bounds.top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    selectItems(hits);
  }
  drag.x = event.clientX; drag.y = event.clientY;
});
function endDrag(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return;
  const { label, slideEntry, startX, startY } = drag;
  drag = undefined; viewport.classList.remove('dragging'); selectionBox.hidden = true;
  if (slideEntry !== undefined && event.type === 'pointerup' &&
      Math.hypot(event.clientX - startX, event.clientY - startY) < clickTolerance) {
    slideNavigation.open(slideEntry, true);
  } else {
    if (label && slideEntry === undefined) layout.save();
    wake();
  }
}
viewport.addEventListener('pointerup', endDrag);
viewport.addEventListener('pointercancel', endDrag);
viewport.addEventListener('lostpointercapture', endDrag);
backdrop.addEventListener('wheel', (event) => {
  if (openingDialogue.inlineEditing) return;
  if (event.defaultPrevented || drag) return;
  const zooming = event.ctrlKey || event.metaKey;
  const focused = slideNavigation.isFocused();
  const element = event.target as Element;
  if (!viewport.contains(element) && !(focused && element.closest('.classroom-stage') && (zooming || !element.closest('.transcript-panel')))) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
  if (focused) {
    if (!zooming || event.deltaY > 0 || pageExit.active()) {
      pageExit.move(zooming ? 0 : event.deltaX * unit, zooming ? 0 : event.deltaY * unit,
        zooming ? event.deltaY * unit * .01 : 0);
    }
    return;
  }
  interruptCamera();
  if (zooming) {
    const zoom = clampZoom(view.zoom * Math.exp(-event.deltaY * 0.01));
    const dx = event.clientX - canvasBounds.left - viewport.clientWidth / 2;
    const dy = event.clientY - canvasBounds.top - viewport.clientHeight / 2;
    view.x += dx / view.zoom - dx / zoom;
    view.y += dy / view.zoom - dy / zoom;
    view.zoom = zoom;
  } else {
    view.x += event.deltaX * unit / view.zoom; view.y += event.deltaY * unit / view.zoom;
  }
  constrainCanvasView(view, canvasBounds, canvasContent);
  Object.assign(target, view); wake();
  layout.schedule();
}, { passive: false });

// Public controls for later presentation content and automation. Coordinates
// use CSS pixels from the center, with positive y pointing down.
const presentation = {
  world, goTo, enableThree,
  get scene() { return threeLayer?.scene; },
  get camera() { return threeLayer?.camera; },
  get THREE() { return threeLayer?.THREE; },
  next: () => step(1), previous: () => step(-1),
  reset: resetCamera,
  getView: (): View => ({ ...view }),
  saveLayout: () => layout.save(true),
  setStops: (next: Stop[]) => { stops = next.map(stop => ({ ...stop })); stopIndex = -1; },
  invalidate: invalidateConnections,
  animate: (callback: (time: number) => void) => { animationCallbacks.add(callback); wake(); return () => animationCallbacks.delete(callback); },
};
declare global { interface Window { presentation: typeof presentation } }
window.presentation = presentation;
const roomOptions = { onPresence: slideNavigation.showPresence, onOpeningQuiz: openingDialogue.updateOpeningQuiz };
if (playsOpeningCamera) {
  if (liveMode) room = connectPresentation(viewport, slideNavigation.openFromRoom, undefined, cues, { ...roomOptions, entryOnDemand: true });
  document.addEventListener('visibilitychange', wake);
  void layout.ready.then(() => {
    openingLayoutReady = true;
    invalidateConnections();
  });
}
const connectionObserver = new ResizeObserver(invalidateConnections);
world.querySelectorAll('.canvas-label').forEach(label => connectionObserver.observe(label));
void document.fonts.ready.then(invalidateConnections);
resize();
if (hostedRoom) {
  void layout.ready.then(() => {
    requestAnimationFrame(() => {
      room = connectPresentation(viewport, slideNavigation.openFromRoom, undefined, cues, roomOptions);
      invalidateConnections();
    });
  });
}
function setPaperPane(pane: NonNullable<typeof paperPane>) {
  paperPane = pane;
  const pending = pendingReference;
  pendingReference = undefined;
  if (pending?.source.isConnected) void pane.openReference(pending.reference, pending.source);
}
function mountPaperPane(rolePicker?: HTMLElement) {
  void import('./paper-pane').then(({ createPaperPane }) => {
    setPaperPane(createPaperPane(backdrop, { initiallyOpen: !readOnly, rolePicker }));
  });
}
if (localDev) {
  const devPresentation = import('./dev-presentation');
  if (localLivePreview) localEntryRoom = devPresentation.then(({ connectDevPresentation }) => {
    room = connectDevPresentation(viewport, slideNavigation.openFromRoom, 'audience', openingVideo, undefined, cues,
      { onPresence: slideNavigation.showPresence, entryOnDemand: true });
    return room;
  });
  void devPresentation.then(({ addDevRolePicker, connectDevPresentation }) => {
    const rolePicker = addDevRolePicker(backdrop, role, onHostMac);
    if (role === 'editor') {
      void import('./dev-paper').then(({ createPaperPane }) => {
        setPaperPane(createPaperPane(backdrop, rolePicker));
      });
      return;
    }
    mountPaperPane(rolePicker);
    if (!previewRole) return;
    void layout.ready.then(() => {
      requestAnimationFrame(() => {
        room = connectDevPresentation(viewport, slideNavigation.openFromRoom, previewRole, openingVideo, undefined, cues,
          { onPresence: slideNavigation.showPresence });
      });
    });
  });
} else {
  mountPaperPane();
}
const slideEditor = sharedEditing ? shared : !readOnly && localShared?.snapshot.editable ? localShared : undefined;
if (slideEditor) {
  void Promise.all([layout.ready, import('./shared-slide-editor')]).then(([, { addSharedSlideEditor }]) => {
    addSharedSlideEditor(backdrop, slideEditor, {
      activeKey: () => openingDialogue.slideCopyKey ?? slides[currentIndex]?.members[0],
      inlineTarget: openingDialogue.inlineTarget,
      hostedLayout: hostedLayout && { capture: hostedLayout.capture, canSave: slideNavigation.isOnCanvas },
      apply(snapshot, resetLayout) {
        if (resetLayout && hostedLayout) {
          slideNavigation.leavePage();
          tween = undefined;
          hostedLayout.restore(snapshot.document.layout);
        }
        openingDialogue.refreshSlideCopy();
        showSharedPageCopy();
      },
    });
  });
} else if (shared?.denied) {
  const notice = document.createElement('p');
  notice.className = 'shared-slide-notice';
  notice.setAttribute('role', 'status');
  notice.textContent = shared.unavailable ? 'The shared editor is unavailable. Refresh to try again.' : 'This private edit link is invalid or expired.';
  backdrop.append(notice);
}
if (import.meta.hot) {
  import.meta.hot.dispose(disposeRegressAnimations);
  import.meta.hot.on('vite:beforeFullReload', () => { void layout.save(false, true); });
  import.meta.hot.dispose(() => { void layout.save(false, true); });
}
