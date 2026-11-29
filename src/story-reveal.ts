import './story-reveal.css';

export interface StoryReveal {
  id: string;
  kind?: 'artifact';
  artwork: string;
  name: string;
  role?: string;
  subtitle: string;
  description: string;
  catchphrase?: string;
}

export function createStoryReveal(stage: HTMLElement, navigation: HTMLElement) {
  const dialog = document.createElement('dialog');
  dialog.className = 'story-reveal';
  dialog.setAttribute('aria-labelledby', 'story-reveal-name story-reveal-role story-reveal-subtitle');
  dialog.setAttribute('aria-describedby', 'story-reveal-description story-reveal-catchphrase');
  dialog.innerHTML = `
    <div class="story-reveal-card">
      <img class="story-reveal-art" alt="" draggable="false">
      <div class="story-reveal-labels">
        <p id="story-reveal-role" hidden></p>
        <h2 id="story-reveal-name"></h2>
        <p id="story-reveal-subtitle"></p>
        <q id="story-reveal-catchphrase" hidden></q>
      </div>
      <p id="story-reveal-description"></p>
      <div class="story-reveal-footer">
        <button type="button" aria-label="Continue" autofocus></button>
      </div>
    </div>`;
  stage.append(dialog);

  const artwork = dialog.querySelector('img')!;
  const catchphrase = dialog.querySelector<HTMLElement>('#story-reveal-catchphrase')!;
  const name = dialog.querySelector('#story-reveal-name')!;
  const role = dialog.querySelector<HTMLElement>('#story-reveal-role')!;
  const subtitle = dialog.querySelector('#story-reveal-subtitle')!;
  const description = dialog.querySelector('#story-reveal-description')!;
  const preloaded = new Map<string, HTMLImageElement>();
  const seen = new Set<string>();
  let resume: (() => void) | undefined;

  function hide() {
    resume = undefined;
    if (!dialog.open) return;
    stage.before(navigation);
    dialog.close();
  }
  function dismiss() {
    const next = resume;
    hide();
    next?.();
  }
  dialog.addEventListener('click', event => {
    if (!navigation.contains(event.target as Node)) dismiss();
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
    hide,
    dismiss,
    preload(...sources: string[]) {
      for (const src of sources) {
        if (preloaded.has(src)) continue;
        const image = new Image();
        image.src = src;
        preloaded.set(src, image);
      }
    },
    show(reveal: StoryReveal, onDismiss?: () => void) {
      if (seen.has(reveal.id)) return false;
      dialog.dataset.reveal = reveal.id;
      dialog.classList.toggle('is-artifact', reveal.kind === 'artifact');
      artwork.src = reveal.artwork;
      catchphrase.textContent = reveal.catchphrase ?? '';
      catchphrase.hidden = !reveal.catchphrase;
      name.textContent = reveal.name;
      role.textContent = reveal.role ?? '';
      role.hidden = !reveal.role;
      subtitle.textContent = reveal.subtitle;
      description.textContent = reveal.description;
      resume = onDismiss;
      dialog.showModal();
      // Keep the same navigation active inside the native modal.
      dialog.append(navigation);
      seen.add(reveal.id);
      return true;
    },
  };
}
