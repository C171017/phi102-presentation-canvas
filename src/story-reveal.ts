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

export function createStoryReveal(stage: HTMLElement) {
  const dialog = document.createElement('dialog');
  dialog.className = 'story-reveal';
  dialog.setAttribute('aria-labelledby', 'story-reveal-name story-reveal-role story-reveal-subtitle');
  dialog.setAttribute('aria-describedby', 'story-reveal-description story-reveal-catchphrase');
  dialog.innerHTML = `
    <div class="story-reveal-art">
      <figure class="story-reveal-portrait">
        <img alt="" draggable="false">
        <figcaption id="story-reveal-catchphrase" hidden><q></q></figcaption>
      </figure>
    </div>
    <div class="story-reveal-copy">
      <p id="story-reveal-role" hidden></p>
      <h2 id="story-reveal-name"></h2>
      <p id="story-reveal-subtitle"></p>
      <p id="story-reveal-description"></p>
      <button type="button" autofocus>Continue <span aria-hidden="true">›</span></button>
    </div>`;
  stage.append(dialog);

  const artwork = dialog.querySelector('img')!;
  const catchphrase = dialog.querySelector('figcaption')!;
  const quote = catchphrase.querySelector('q')!;
  const name = dialog.querySelector('#story-reveal-name')!;
  const role = dialog.querySelector<HTMLElement>('#story-reveal-role')!;
  const subtitle = dialog.querySelector('#story-reveal-subtitle')!;
  const description = dialog.querySelector('#story-reveal-description')!;
  const preloaded = new Map<string, HTMLImageElement>();
  const seen = new Set<string>();
  let resume: (() => void) | undefined;

  function hide() {
    resume = undefined;
    if (dialog.open) dialog.close();
  }
  function dismiss() {
    const next = resume;
    hide();
    next?.();
  }
  dialog.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  dialog.addEventListener('wheel', event => event.stopPropagation(), { passive: true });

  return {
    get open() { return dialog.open; },
    hide,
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
      quote.textContent = reveal.catchphrase ?? '';
      catchphrase.hidden = !reveal.catchphrase;
      name.textContent = reveal.name;
      role.textContent = reveal.role ?? '';
      role.hidden = !reveal.role;
      subtitle.textContent = reveal.subtitle;
      description.textContent = reveal.description;
      resume = onDismiss;
      dialog.showModal();
      seen.add(reveal.id);
      return true;
    },
  };
}
