import './story-reveal.css';

const collectionGroups = [
  { label: 'Characters', slots: ['cole', 'simone'] },
  { label: 'Legendary Artifacts', slots: ['gavel', 'hinge'] },
] as const;

type CollectionKey = typeof collectionGroups[number]['slots'][number];

export interface StoryReveal {
  id: string;
  collectionKey: CollectionKey;
  kind?: 'artifact';
  artwork: string;
  iconArtwork: string;
  name: string;
  role?: string;
  subtitle?: string;
  description: string;
  catchphrase?: string;
}

type CollectionSlot = {
  button: HTMLButtonElement;
  icon: HTMLElement;
  image: HTMLImageElement;
  reveal?: StoryReveal;
};

export function createStoryReveal(shell: HTMLElement, navigation: HTMLElement) {
  const collection = navigation.querySelector<HTMLElement>('.story-collection')!;
  collection.addEventListener('wheel', event => event.stopPropagation(), { passive: true });

  const dialog = document.createElement('dialog');
  dialog.className = 'story-reveal';
  dialog.setAttribute('aria-labelledby', 'story-reveal-name story-reveal-role story-reveal-subtitle');
  dialog.setAttribute('aria-describedby', 'story-reveal-description story-reveal-catchphrase');
  dialog.innerHTML = `
    <div class="story-reveal-card">
      <div class="story-reveal-illustration"><img class="story-reveal-art" alt="" draggable="false"></div>
      <div class="story-reveal-copy">
        <div class="story-reveal-labels">
          <p id="story-reveal-role" hidden></p>
          <h2 id="story-reveal-name"></h2>
          <p id="story-reveal-subtitle"></p>
          <q id="story-reveal-catchphrase" hidden></q>
        </div>
        <p class="story-reveal-description" id="story-reveal-description"></p>
      </div>
      <div class="story-reveal-footer">
        <button type="button" aria-label="Continue" autofocus></button>
      </div>
    </div>`;
  navigation.after(dialog);

  const card = dialog.querySelector<HTMLElement>('.story-reveal-card')!;
  const artwork = dialog.querySelector('img')!;
  const catchphrase = dialog.querySelector<HTMLElement>('#story-reveal-catchphrase')!;
  const name = dialog.querySelector('#story-reveal-name')!;
  const role = dialog.querySelector<HTMLElement>('#story-reveal-role')!;
  const subtitle = dialog.querySelector<HTMLElement>('#story-reveal-subtitle')!;
  const description = dialog.querySelector('#story-reveal-description')!;
  const button = dialog.querySelector('button')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const preloaded = new Map<string, HTMLImageElement>();
  const collected = new Set<string>();
  const entries = new Map<CollectionKey, CollectionSlot>();
  let current: StoryReveal | undefined;
  let reviewTrigger: HTMLButtonElement | undefined;
  let resume: (() => void) | undefined;

  for (const { label, slots } of collectionGroups) {
    const group = document.createElement('div');
    group.className = 'story-collection-slots';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    for (const key of slots) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'story-collection-slot';
      slot.setAttribute('aria-haspopup', 'dialog');
      slot.dataset.locked = '';
      const icon = document.createElement('span');
      icon.className = 'story-collection-icon';
      const image = new Image();
      image.alt = '';
      image.draggable = false;
      icon.append(image);
      slot.append(icon);
      const entry: CollectionSlot = { button: slot, icon, image };
      slot.addEventListener('click', () => { if (entry.reveal && !dialog.open) display(entry.reveal, slot); });
      entries.set(key, entry);
      group.append(slot);
    }
    collection.append(group);
  }

  function hide() {
    current = undefined;
    resume = undefined;
    if (!dialog.open) return;
    dialog.before(navigation);
    dialog.close();
    collection.inert = false;
    reviewTrigger?.focus({ preventScroll: true });
    reviewTrigger = undefined;
  }
  function display(reveal: StoryReveal, trigger?: HTMLButtonElement) {
    current = reveal;
    reviewTrigger = trigger;
    dialog.dataset.reveal = reveal.id;
    dialog.classList.toggle('is-artifact', reveal.kind === 'artifact');
    dialog.classList.toggle('is-review', Boolean(trigger));
    artwork.src = reveal.artwork;
    catchphrase.textContent = reveal.catchphrase ?? '';
    catchphrase.hidden = !reveal.catchphrase;
    name.textContent = reveal.name;
    role.textContent = reveal.role ?? '';
    role.hidden = !reveal.role;
    subtitle.textContent = reveal.subtitle ?? '';
    subtitle.hidden = !reveal.subtitle;
    description.textContent = reveal.description;
    button.setAttribute('aria-label', trigger ? 'Close card' : 'Continue');
    collection.inert = true;
    dialog.showModal();
    // The chapter and cue controls stay available inside the native modal.
    dialog.append(navigation);
    button.focus({ preventScroll: true });
  }
  function collect(reveal: StoryReveal) {
    collected.add(reveal.id);
    const key = reveal.collectionKey;
    const entry = entries.get(key)!;
    // If a viewer goes back to the teaser, keep the already revealed Cole.
    if (entry.reveal?.id === key && reveal.id !== key) return;
    entry.reveal = reveal;
    entry.icon.dataset.reveal = reveal.id;
    entry.image.src = reveal.iconArtwork;
    const label = reveal.name === '?' ? 'Mystery speaker' : reveal.name;
    entry.button.setAttribute('aria-label', `Review ${label}`);
    entry.button.disabled = false;
    delete entry.button.dataset.locked;
    return entry;
  }

  function flyToCollection(cardCopy: HTMLElement, source: DOMRect, entry: CollectionSlot, reveal: StoryReveal) {
    const { icon, button: slot } = entry;
    const destination = icon.getBoundingClientRect();
    if (!source.width || !destination.width || destination.bottom > window.innerHeight) return;
    slot.disabled = true;
    const flight = document.createElement('div');
    flight.className = 'story-reveal-flight';
    flight.dataset.reveal = reveal.id;
    flight.classList.toggle('is-artifact', reveal.kind === 'artifact');
    flight.setAttribute('aria-hidden', 'true');
    flight.inert = true;
    const sourceCenterX = source.x + source.width / 2;
    const sourceCenterY = source.y + source.height / 2;
    flight.style.left = sourceCenterX + 'px';
    flight.style.top = sourceCenterY + 'px';
    cardCopy.style.width = source.width + 'px';
    cardCopy.style.height = source.height + 'px';
    const token = icon.cloneNode(true) as HTMLElement;
    token.style.width = destination.width + 'px';
    token.style.height = destination.height + 'px';
    flight.append(cardCopy, token);
    shell.append(flight);
    const dx = destination.x + destination.width / 2 - sourceCenterX;
    const dy = destination.y + destination.height / 2 - sourceCenterY;
    const timing = { duration: 600, fill: 'both' } as const;
    cardCopy.animate([
      { scale: '1', opacity: 1, easing: 'cubic-bezier(.35,.05,.22,1)' },
      { scale: '.26', opacity: 1, offset: .49 },
      { scale: '.14', opacity: 0, offset: .73 },
      { scale: '.14', opacity: 0 },
    ], timing);
    token.animate([
      { opacity: 0, scale: '2.3' },
      { opacity: 0, scale: '2.3', offset: .42 },
      { opacity: 1, scale: '1.4', offset: .73 },
      { opacity: 1, scale: '1' },
    ], timing);
    icon.animate([{ opacity: 0 }, { opacity: 0, offset: .99 }, { opacity: 1 }], timing.duration);
    const travel = flight.animate([
      { transform: 'translate(0, 0)', easing: 'cubic-bezier(.38,0,.55,1)' },
      { transform: `translate(${dx * .48}px, ${dy * .35 - 40}px) rotate(-8deg)`, offset: .54, easing: 'cubic-bezier(.2,.55,.3,1)' },
      { transform: `translate(${dx}px, ${dy}px) rotate(0deg)` },
    ], timing);
    void travel.finished.then(() => {
      if (entry.reveal === reveal) icon.animate([{ scale: '1' }, { scale: '1.13', offset: .38 }, { scale: '1' }], 260);
    }, () => {}).finally(() => {
      flight.remove();
      if (entry.reveal === reveal) slot.disabled = false;
    });
  }

  function dismiss() {
    if (!current) return;
    const reveal = current;
    const next = resume;
    const reviewing = Boolean(reviewTrigger);
    const source = !reviewing && !reduced.matches ? card.getBoundingClientRect() : undefined;
    const copy = source ? card.cloneNode(true) as HTMLElement : undefined;
    copy?.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    copy?.querySelector('[autofocus]')?.removeAttribute('autofocus');
    hide();
    if (!reviewing) {
      const entry = collect(reveal);
      if (entry && copy && source) flyToCollection(copy, source, entry, reveal);
    }
    next?.();
  }
  button.addEventListener('click', dismiss);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dismiss();
    else if (reviewTrigger && event.target instanceof Element && event.target.closest('.slide-progress-page')) hide();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('keydown', event => {
    if (navigation.contains(event.target as Node)) return;
    event.stopPropagation();
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  dialog.addEventListener('wheel', event => event.stopPropagation(), { passive: true });

  return {
    get open() { return dialog.open; },
    get premiere() { return dialog.open && !reviewTrigger; },
    get remotePremiere() { return dialog.open && !reviewTrigger && !resume; },
    get reviewing() { return Boolean(reviewTrigger); },
    hide,
    dismiss,
    preload(...reveals: StoryReveal[]) {
      for (const src of reveals.flatMap(reveal => [reveal.artwork, reveal.iconArtwork])) {
        if (preloaded.has(src)) continue;
        const image = new Image();
        image.src = src;
        preloaded.set(src, image);
      }
    },
    show(reveal: StoryReveal, onDismiss?: () => void) {
      if (collected.has(reveal.id) || current?.id === reveal.id && !reviewTrigger) return false;
      hide();
      display(reveal);
      resume = onDismiss;
      return true;
    },
  };
}
