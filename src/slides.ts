import type { CameraView } from './layout';

import { earlierLegendStart, isEarlierLegendSlide, slides, storyStepDestination, whypocalypseSlide } from './slide-content';
import { createSlideProgress } from './slide-progress';
import { inkPassages } from './ink-ocean-scenes';
import { trialArt } from './trial-art';

type FramingMode = 'classroom' | 'dialogue';

const mapSlideDestinations = new Map([
  ['regress-problem', 'L2'],
  ['pairing-social-simone', 'P1'],
  ['pairing-social-cole', 'P2-2a'],
  ['pairing-hinges-cole', 'P2-6'],
]);
const mapControls = '.presentation-entry, .resize-handle, .slide-paper-link, input, textarea, select, a, button[data-choice], [contenteditable="true"]';

export function createSlideNavigation(world: HTMLElement, navigate: (view: CameraView, animate: boolean) => void,
  onChange: (index: number) => void, onBrowse: () => void) {
  const viewport = world.parentElement!;
  const progress = document.querySelector<HTMLElement>('#slide-progress')!;
  const pagingButtons = document.querySelectorAll<HTMLButtonElement>('.legend-paging button');
  const transcript = document.querySelector<HTMLElement>('.transcript-panel')!;
  const groups = slides.map(({ members }) => members.map(id => document.getElementById(id)!));
  const framingGroups = slides.map((slide, index) => 'frameMembers' in slide && slide.frameMembers
    ? slide.frameMembers.map(id => document.getElementById(id)!)
    : groups[index]);
  const foregroundGroups = slides.map(({ members }, index) => (members[0] === 'pairings-heading' || inkPassages.has(members[0]))
    ? framingGroups[index]
    : groups[index]);
  let frame: CameraView | undefined;
  let lastVisited = -1;
  let visible = -1;
  let previewingExit = false;
  let entering: number | undefined;
  let requested: { index: number } | undefined;
  let sceneTransition: HTMLElement | undefined;
  let stopVerdictPlayback: (() => void) | undefined;
  let verdictFilm: HTMLVideoElement | undefined;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const earlierLegendButton = document.createElement('button');
  earlierLegendButton.type = 'button';
  earlierLegendButton.className = 'earlier-legend-button';
  earlierLegendButton.hidden = true;
  earlierLegendButton.addEventListener('click', () => {
    browseTo(isEarlierLegendSlide(visible) ? whypocalypseSlide : earlierLegendStart);
  });
  progress.closest('#presentation-navigation')!.prepend(earlierLegendButton);
  const slideProgress = createSlideProgress(progress, index => browseTo(index), earlierLegendButton);

  const indexById = new Map<string, number>(slides.map(({ members }, index) => [members[0], index]));
  groups.forEach((group, index) => {
    for (const item of group) {
      if (item.matches('#unitrans-arrival, #before-lecture, .legend-anchor')) continue;
      const destination = mapSlideDestinations.get(item.id);
      item.dataset.slideEntry = String(destination ? indexById.get(destination) ?? index : index);
      item.tabIndex = 0;
    }
  });

  function entryFor(element: Element) {
    if (visible >= 0 || element.closest(mapControls)) return;
    const entry = element.closest<HTMLElement>('[data-slide-entry]')?.dataset.slideEntry;
    if (entry !== undefined) return Number(entry);
  }

  world.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
    const index = entryFor(event.target as Element);
    if (index === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    browseTo(index, true);
  }, { capture: true });

  world.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey ||
        (event.key !== 'Enter' && event.key !== ' ')) return;
    const index = entryFor(event.target as Element);
    if (index === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) browseTo(index, true);
  }, { capture: true });

  function framingArea(mode?: FramingMode) {
    const bounds = viewport.getBoundingClientRect();
    const left = progress.getBoundingClientRect().right + 12;
    // The paper overlays the slide. Frame against the viewport at every pane width.
    const right = mode === 'classroom' ? left + (bounds.right - left) * .53 : bounds.right;
    let top = 0;
    let bottom = viewport.clientHeight;
    if (mode === 'classroom' || mode === 'dialogue') {
      const style = getComputedStyle(transcript);
      top = Math.min(48, bottom * .08);
      bottom -= parseFloat(style.height) + parseFloat(style.bottom);
    }
    return {
      height: bottom - top,
      width: right - left,
      offsetX: (left + right) / 2 - bounds.left - viewport.clientWidth / 2,
      offsetY: (top + bottom - viewport.clientHeight) / 2,
    };
  }

  function frameFor(group: HTMLElement[], origin: DOMRect, cameraZoom: number, area: ReturnType<typeof framingArea>) {
    const rects = group.flatMap(item => [
      item.getBoundingClientRect(),
      ...Array.from(item.querySelectorAll(':scope > .regress-animation, :scope.regress-position > div, :scope > .cast-view, :scope > .cast-name, :scope > .cast-role'))
        .map(part => part.getBoundingClientRect()),
    ]);
    const left = Math.min(...rects.map(rect => rect.left));
    const right = Math.max(...rects.map(rect => rect.right));
    const top = Math.min(...rects.map(rect => rect.top));
    const bottom = Math.max(...rects.map(rect => rect.bottom));
    const width = (right - left) / cameraZoom;
    const height = (bottom - top) / cameraZoom;
    const zoom = Math.max(0.1, Math.min(Math.max(1, area.width) * 0.84 / width, Math.max(1, area.height) * 0.84 / height, 2.35));
    return {
      x: ((left + right) / 2 - origin.left) / cameraZoom - area.offsetX / zoom,
      y: ((top + bottom) / 2 - origin.top) / cameraZoom - area.offsetY / zoom,
      zoom,
    };
  }

  function framingMode(index: number): FramingMode | undefined {
    const heading = slides[index].members[0];
    if (heading === 'contemporary-heading') return 'classroom';
    if (heading === 'flexible-heading') return 'dialogue';
  }

  function measure(cameraZoom: number) {
    const index = entering ?? visible;
    if (index < 0) return;
    frame = frameFor(framingGroups[index], world.getBoundingClientRect(), cameraZoom, framingArea(framingMode(index)));
  }

  function isAligned(view: CameraView, frame: CameraView) {
    return Math.abs(view.zoom / frame.zoom - 1) < .002 &&
      Math.hypot(view.x - frame.x, view.y - frame.y) * frame.zoom < 1;
  }

  function refit(view: CameraView) {
    if (!previewingExit && (entering !== undefined || visible >= 0) && frame && !isAligned(view, frame)) return frame;
  }

  function setVisible(next: number) {
    if (next === visible) return;
    foregroundGroups[visible]?.forEach(item => item.classList.remove('page-foreground'));
    foregroundGroups[next]?.forEach(item => item.classList.add('page-foreground'));
    visible = next;
    if (slides[next]?.members[0] === 'P1' && !reducedMotion.matches && !verdictFilm) {
      verdictFilm = document.createElement('video');
      verdictFilm.className = 'verdict-film';
      verdictFilm.muted = true;
      verdictFilm.playsInline = true;
      verdictFilm.preload = 'auto';
      verdictFilm.poster = trialArt.doorTransitionStart;
      verdictFilm.src = '/generated/backgrounds/ink-ocean/court-to-coast-kling4.mp4';
      verdictFilm.setAttribute('aria-hidden', 'true');
    }
    const earlierLegend = isEarlierLegendSlide(next);
    viewport.classList.toggle('is-page-focused', next >= 0);
    pagingButtons.forEach((button, index) => {
      const label = `${index === 0 ? 'Previous' : 'Next'} ${earlierLegend ? 'slide' : 'cue'}`;
      button.setAttribute('aria-label', label);
      button.title = label;
    });
    earlierLegendButton.hidden = !earlierLegend && next !== whypocalypseSlide;
    earlierLegendButton.textContent = earlierLegend ? 'Back to The Whypocalypse' : 'Prologue';
    if (next >= 0) lastVisited = next;
    slideProgress.showCurrent(lastVisited, earlierLegend);
    onChange(next);
  }

  function update(settled: boolean) {
    if (!settled || entering === undefined) return;
    const next = entering;
    entering = undefined;
    setVisible(next);
  }

  function clearSceneTransition() {
    const overlay = sceneTransition;
    sceneTransition = undefined;
    stopVerdictPlayback?.();
    stopVerdictPlayback = undefined;
    overlay?.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    overlay?.remove();
  }

  async function fadeIntoTrial(showPage: () => void) {
    const overlay = document.createElement('div');
    overlay.className = 'trial-entrance-fade';
    viewport.parentElement!.append(overlay);
    sceneTransition = overlay;
    const duration = 480;
    try {
      await overlay.animate({ opacity: [0, 1] }, { duration, easing: 'ease-in', fill: 'forwards' }).finished;
      if (sceneTransition !== overlay) return;
      showPage();
      await overlay.animate({ opacity: [1, 0] }, { duration, delay: 160, easing: 'ease-out', fill: 'both' }).finished;
    } catch (error) {
      if (sceneTransition === overlay) throw error;
    } finally {
      if (sceneTransition === overlay) clearSceneTransition();
    }
  }

  function playVerdictFilm(video: HTMLVideoElement, showPage: () => void) {
    const overlay = document.createElement('div');
    overlay.className = 'verdict-exit';
    overlay.style.backgroundImage = `url("${trialArt.doorTransitionStart}")`;
    overlay.setAttribute('aria-hidden', 'true');
    video.hidden = true;
    if (video.readyState > 0) video.currentTime = 0;
    overlay.append(video);
    viewport.parentElement!.append(overlay);
    sceneTransition = overlay;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const finish = () => { if (sceneTransition === overlay) clearSceneTransition(); };
    video.addEventListener('playing', () => { video.hidden = false; }, options);
    video.addEventListener('ended', finish, options);
    video.addEventListener('error', finish, options);
    // Give the clean courtroom its own beat after the last dialogue click.
    const start = window.setTimeout(() => { void video.play().catch(finish); }, 280);
    const timeout = window.setTimeout(finish, 9000);
    stopVerdictPlayback = () => {
      clearTimeout(start);
      clearTimeout(timeout);
      controller.abort();
      video.pause();
    };
    // Cue followers now so their copies play while the coastal still loads below.
    showPage();
  }

  function open(index: number, fromCanvas = false, immediate = false) {
    if (!framingGroups[index]) return;
    if (sceneTransition && index === (requested?.index ?? visible)) return;
    clearSceneTransition();
    const request = { index };
    requested = request;
    const showPage = () => {
      if (requested !== request) return;
      requested = undefined;
      entering = index;
      viewport.classList.toggle('from-canvas', fromCanvas);
      // Use the rendered scale, including when a new click interrupts a camera move.
      const transform = getComputedStyle(world).transform;
      measure(transform === 'none' ? 1 : new DOMMatrixReadOnly(transform).a);
      navigate(frame!, fromCanvas);
    };
    const from = slides[visible]?.members[0];
    const to = slides[index].members[0];
    const leavingVerdict = from === 'P1' && to === 'P2-arrival' &&
      viewport.parentElement!.querySelector('.trial-screen[data-door-exit]:not([hidden])') !== null;
    if (immediate || fromCanvas || reducedMotion.matches) {
      showPage();
    } else if (leavingVerdict && verdictFilm) {
      playVerdictFilm(verdictFilm, showPage);
    } else if (from === 'L7' && to === 'P1') {
      void fadeIntoTrial(showPage);
    } else if (visible >= 0 && visible !== index && document.startViewTransition) {
      document.startViewTransition(showPage);
    } else {
      showPage();
    }
  }

  function step(direction: number) {
    const from = requested?.index ?? entering ?? lastVisited;
    const index = from === -1 ? 0 : Math.max(0, Math.min(slides.length - 1, from + direction));
    openStoryStep(index);
  }

  function openStoryStep(index: number) {
    if (!framingGroups[index]) return;
    const from = requested?.index ?? entering ?? lastVisited;
    const destination = storyStepDestination(from, index);
    if (destination !== from || visible < 0) browseTo(destination);
  }

  function browseTo(index: number, fromCanvas = false, immediate = false) {
    if (framingGroups[index] && index !== visible) onBrowse();
    open(index, fromCanvas, immediate);
  }

  function cancelOpening() {
    requested = undefined;
    entering = undefined;
    clearSceneTransition();
  }

  return {
    measure, refit, update, open: browseTo, openStoryStep, step, entryFor, cancelOpening,
    openFromRoom(index: number) {
      // A new room target can arrive before a local camera transition settles.
      if (entering !== index) entering = undefined;
      open(index);
    },
    showPresence: slideProgress.showPresence,
    cutTo: (index: number) => browseTo(index, false, true), isFocused: () => visible >= 0,
    isOnCanvas: () => visible < 0 && entering === undefined,
    previewExit(active: boolean) { previewingExit = active; },
    leavePage() {
      if (visible >= 0 || requested || entering !== undefined) onBrowse();
      cancelOpening();
      viewport.classList.remove('from-canvas');
      setVisible(-1);
    },
  };
}
