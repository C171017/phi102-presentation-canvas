import { isEarlierLegendSlide, legendById, slides } from './slide-content';
import { slideProgressIcon } from './slide-progress-icons';
import { createPresenterFollowControl } from './presenter-follow';
import unitransPreview from './assets/section-previews/unitrans.webp';
import lawOfInkPreview from './assets/section-previews/law-of-ink.webp';
import trialPreview from './assets/section-previews/trial.webp';
import './slide-progress.css';

const sectionStarts = [
  ['unitrans-arrival', 'Before OP', unitransPreview],
  ['L0', 'Introduction', lawOfInkPreview],
  ['P1', 'Routes & Versions', trialPreview],
  ['access-heading', 'Application', null],
] as const;

const hoverCloseDelayMs = 1000;

export type RailPresence = {
  presenter?: { slide: number; following: boolean; follow: () => void };
  audienceCounts?: readonly number[];
};

function createPresenceSlot() {
  const slot = document.createElement('div');
  slot.className = 'slide-progress-presence';
  const audience = document.createElement('span');
  audience.className = 'slide-progress-audience';
  audience.setAttribute('role', 'img');
  audience.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5a3 3 0 0 1 0 6m2 2.5c2 .7 3.5 2.5 3.5 5v1.5H16"/><circle cx="9" cy="8" r="3"/><path d="M3 19.5v-2a6 6 0 0 1 12 0v2z"/></svg><span aria-hidden="true"></span>';
  const number = audience.querySelector('span')!;
  audience.hidden = true;
  slot.append(audience);
  return {
    slot,
    showAudience(count: number, location: string) {
      audience.hidden = count === 0;
      if (!count) return;
      number.textContent = String(count);
      const label = `${count} ${count === 1 ? 'viewer' : 'viewers'} · ${location}`;
      audience.setAttribute('aria-label', label);
      audience.title = label;
    },
  };
}

export function createSlideProgress(rail: HTMLElement, open: (index: number) => void, earlierLegendButton: HTMLButtonElement) {
  const railBounds = rail.closest('.presentation-rail')!;
  const sections = sectionStarts.map(([, title, preview], index) => {
    if (!preview) return;
    const group = document.createElement('div');
    group.className = 'slide-progress-section';
    const top = document.createElement('div');
    top.className = 'slide-progress-section-top';
    const heading = document.createElement('button');
    heading.className = 'slide-progress-heading';
    heading.type = 'button';
    heading.id = `slide-progress-heading-${index}`;
    const image = document.createElement('img');
    image.className = 'slide-progress-preview';
    image.src = preview;
    image.alt = '';
    image.decoding = 'async';
    const label = document.createElement('span');
    label.className = 'slide-progress-label';
    label.textContent = title;
    heading.append(image, label);

    const flyout = document.createElement('div');
    flyout.className = 'slide-progress-flyout';
    flyout.hidden = true;
    const list = document.createElement('div');
    list.className = 'slide-progress-children';
    list.id = `slide-progress-children-${index}`;
    list.setAttribute('role', 'group');
    list.setAttribute('aria-labelledby', heading.id);
    heading.setAttribute('aria-controls', list.id);
    heading.setAttribute('aria-expanded', 'false');
    const presence = createPresenceSlot();
    top.append(heading, presence.slot);
    flyout.append(list);
    group.append(top, flyout);
    rail.append(group);
    return { group, heading, flyout, list, title, presence };
  });

  const visibleSections = sections.filter(section => section !== undefined);
  type ProgressSection = typeof visibleSections[number];
  let expanded: ProgressSection | undefined;
  let hovered: ProgressSection | undefined;
  let closeTimer: number | undefined;
  let presenter: RailPresence['presenter'];
  const offRail = createPresenceSlot();
  offRail.slot.classList.add('slide-progress-off-rail');
  const marker = document.createElement('span');
  marker.className = 'slide-progress-presenter';
  marker.setAttribute('role', 'img');
  marker.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="2.7"/><path d="M4 19v-3a5 5 0 0 1 5-5h2.5l5-3.5 2 2-4.5 4V19zM18.5 7.5l2-3.5m-6 2 1-2.5m4 9 2.5-1.5M2.5 19.5h14"/></svg>';
  const follow = createPresenterFollowControl(document.querySelector<HTMLElement>('#viewport')!, () => presenter?.follow());
  rail.closest('#presentation-navigation')!.append(follow.button);

  function fitFlyout() {
    if (!expanded) return;
    const available = railBounds.getBoundingClientRect();
    const heading = expanded.heading.getBoundingClientRect();
    const minimumTop = earlierLegendButton.hidden ? available.top :
      Math.max(available.top, earlierLegendButton.getBoundingClientRect().bottom + 8);
    expanded.flyout.style.setProperty('--slide-flyout-space', `${Math.max(0, available.bottom - minimumTop)}px`);
    const height = expanded.flyout.getBoundingClientRect().height;
    const center = heading.top + heading.height / 2;
    const top = Math.max(minimumTop, Math.min(center - height / 2, available.bottom - height));
    expanded.flyout.style.setProperty('--slide-flyout-top', `${top - heading.top}px`);
    placePresenter();
  }

  const resizeObserver = new ResizeObserver(fitFlyout);
  resizeObserver.observe(railBounds);
  resizeObserver.observe(rail);

  function expand(next?: ProgressSection) {
    window.clearTimeout(closeTimer);
    closeTimer = undefined;
    if (next === expanded) return;
    if (expanded) {
      if (expanded.list.contains(document.activeElement)) expanded.heading.focus({ preventScroll: true });
      expanded.heading.setAttribute('aria-expanded', 'false');
      expanded.flyout.hidden = true;
    }
    expanded = next;
    if (next) {
      next.heading.setAttribute('aria-expanded', 'true');
      next.flyout.hidden = false;
      fitFlyout();
      const presenting = presenter === undefined ? undefined : buttons[presenter.slide];
      const current = presenting?.section === next && !presenting.row.hidden ? presenting.row
        : next.list.querySelector<HTMLElement>('[aria-current]')?.closest<HTMLElement>('.slide-progress-row:not([hidden])');
      if (current) next.list.scrollTop = current.offsetTop - (next.list.clientHeight - current.offsetHeight) / 2;
      else next.list.scrollTop = 0;
    }
    placePresenter();
  }

  let sectionIndex = 0;
  const buttons = slides.map(({ title, members }, index) => {
    const slideId = members[0];
    if (slideId === sectionStarts[sectionIndex + 1]?.[0]) sectionIndex++;
    const section = sections[sectionIndex];
    const row = document.createElement('div');
    row.className = 'slide-progress-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'slide-progress-page';
    button.dataset.slide = slideId;
    // Keep every button indexed for the paper pane and live presenter state.
    button.hidden = !section || (sectionStarts[sectionIndex][0] === 'P1' && !legendById.has(slideId));
    row.hidden = button.hidden || isEarlierLegendSlide(index);
    button.setAttribute('aria-label', `Slide ${index + 1} of ${slides.length}: ${title}`);
    const label = document.createElement('span');
    label.className = 'slide-progress-label';
    label.textContent = title;
    button.append(slideProgressIcon(slideId), label);
    button.addEventListener('click', () => open(index));
    const presence = createPresenceSlot();
    row.append(button, presence.slot);
    (section?.list ?? rail).append(row);
    return { button, row, title, section, presence };
  });
  rail.append(offRail.slot);

  function placePresenter() {
    if (!presenter) return;
    const entry = buttons[presenter.slide];
    if (!entry) return;
    let destination = entry.section?.presence.slot ?? offRail.slot;
    if (expanded && entry.section === expanded && !entry.row.hidden) {
      const list = expanded.list.getBoundingClientRect();
      const row = entry.row.getBoundingClientRect();
      if (row.top >= list.top && row.bottom <= list.bottom) destination = entry.presence.slot;
    }
    if (marker.parentElement !== destination) destination.append(marker);
  }

  function showPresence({ presenter: nextPresenter, audienceCounts }: RailPresence = {}) {
    presenter = nextPresenter;
    const entry = presenter && buttons[presenter.slide];
    marker.hidden = !entry;
    follow.show(entry ? presenter?.following : undefined);
    if (entry) {
      const label = `Presenter · ${entry.title}`;
      marker.title = label;
      marker.setAttribute('aria-label', label);
      placePresenter();
    }

    const totals = new Map<ProgressSection | undefined, number>();
    buttons.forEach(({ button, title, section, presence }, index) => {
      const count = audienceCounts?.[index] ?? 0;
      presence.showAudience(button.hidden ? 0 : count, title);
      totals.set(section, (totals.get(section) ?? 0) + count);
    });
    for (const section of visibleSections) section.presence.showAudience(totals.get(section) ?? 0, section.title);
    offRail.showAudience(totals.get(undefined) ?? 0, 'Application');
  }

  for (const section of visibleSections) {
    const { group, heading } = section;
    section.list.addEventListener('scroll', placePresenter, { passive: true });
    group.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      hovered = section;
      window.clearTimeout(closeTimer);
    });
    heading.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') expand(section);
    });
    group.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse' || hovered !== section) return;
      hovered = undefined;
      if (expanded !== section || group.querySelector(':focus-visible')) return;
      closeTimer = window.setTimeout(() => {
        closeTimer = undefined;
        if (expanded === section && !hovered && !group.querySelector(':focus-visible')) expand();
      }, hoverCloseDelayMs);
    });
    group.addEventListener('focusout', event => {
      if (expanded === section && hovered !== section && !group.contains(event.relatedTarget as Node | null)) expand();
    });
    heading.addEventListener('click', event => {
      if (event.detail > 0 && hovered === section && expanded === section) return;
      expand(expanded === section ? undefined : section);
    });
  }

  rail.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !expanded) return;
    event.preventDefault();
    expanded.heading.focus({ preventScroll: true });
    expand();
  });
  rail.addEventListener('wheel', event => event.stopPropagation(), { passive: true });
  document.addEventListener('pointerdown', event => {
    if (event.button === 0 && expanded && !rail.contains(event.target as Node)) expand();
  });

  function showCurrent(index: number, browsingEarlierLegend: boolean) {
    const current = buttons[index];
    for (const [position, { button, row }] of buttons.entries()) {
      if (isEarlierLegendSlide(position)) row.hidden = !browsingEarlierLegend;
      if (position === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    for (const section of visibleSections) {
      const active = section === current?.section;
      section.heading.classList.toggle('is-current-section', active);
      if (active && current) section.heading.setAttribute('aria-description', current.button.getAttribute('aria-label') ?? '');
      else section.heading.removeAttribute('aria-description');
    }
    fitFlyout();
  }

  return { showCurrent, showPresence };
}
