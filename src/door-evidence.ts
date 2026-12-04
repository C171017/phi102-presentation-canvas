import './door-evidence.css';
import slideDescriptions from './door-evidence-slides.json';
import { isEvidenceSlide } from './live-protocol';

const slideBase = '/presentation/greco-evidence';
const slideCount = slideDescriptions.length;

export function createDoorEvidence(shell: HTMLElement, browse: () => void) {
  const layer = document.createElement('div');
  layer.className = 'door-evidence';
  layer.hidden = true;

  const frame = document.createElement('div');
  frame.className = 'door-evidence__frame';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'door-evidence__link';
  trigger.title = 'Open the evidence and access internalism slides';
  trigger.setAttribute('aria-label', trigger.title);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.innerHTML = `<span class="door-evidence__glyph" aria-hidden="true">?</span>
    <span class="door-evidence__sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
  frame.append(trigger);
  layer.append(frame);

  const dialog = document.createElement('dialog');
  dialog.className = 'door-evidence-slides';
  dialog.setAttribute('aria-label', 'Evidence and access internalism');
  dialog.innerHTML = `
    <div class="door-evidence-slides__page">
      <img width="1920" height="1080" decoding="async" alt="" hidden>
      <p hidden>The slide image is unavailable. <a href="${slideBase}/slides.pdf">Open the PDF</a>.</p>
    </div>
    <div class="door-evidence-slides__controls">
      <button type="button" data-action="previous">Previous</button>
      <output aria-live="polite"></output>
      <button type="button" data-action="next">Next</button>
      <button type="button" data-action="close" autofocus>Return to the door</button>
    </div>`;
  shell.append(dialog);
  const image = dialog.querySelector('img')!;
  const error = dialog.querySelector('p')!;
  const count = dialog.querySelector('output')!;
  const previous = dialog.querySelector<HTMLButtonElement>('[data-action="previous"]')!;
  const next = dialog.querySelector<HTMLButtonElement>('[data-action="next"]')!;
  const exit = dialog.querySelector<HTMLButtonElement>('[data-action="close"]')!;
  let slide: number | undefined;
  let mirrored = false;
  let onChange: (() => void) | undefined;

  image.addEventListener('load', () => { image.hidden = false; });
  image.addEventListener('error', () => { error.hidden = false; });

  function show(page: number, remote: boolean) {
    if (slide === page && mirrored === remote) return;
    const changedPage = page !== slide;
    slide = page;
    mirrored = remote;
    if (changedPage) {
      error.hidden = true;
      image.hidden = true;
      image.alt = slideDescriptions[page - 1];
      image.src = `${slideBase}/slide-${page}.webp`;
      if (image.complete && image.naturalWidth) image.hidden = false;
    }
    count.textContent = `Slide ${page} of ${slideCount}`;
    const focused = document.activeElement;
    previous.disabled = page === 1;
    next.disabled = page === slideCount;
    previous.hidden = next.hidden = remote;
    exit.textContent = remote ? 'Browse independently' : 'Return to the door';
    if (!dialog.open) dialog.showModal();
    else if (focused === next && next.disabled) previous.focus();
    else if (focused === previous && previous.disabled) next.focus();
    if (!remote) onChange?.();
  }

  function close() {
    if (slide === undefined) return;
    slide = undefined;
    dialog.close();
    if (!mirrored) onChange?.();
    mirrored = false;
  }

  function dismiss() {
    if (mirrored) browse();
    close();
  }

  function move(amount: number) {
    if (mirrored || slide === undefined || !isEvidenceSlide(slide + amount)) return;
    show(slide + amount, false);
  }

  trigger.addEventListener('click', () => {
    browse();
    show(1, false);
  });
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  exit.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', 'ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) move(['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key) ? 1 : -1);
    }
  });

  return {
    layer, close,
    read: () => mirrored ? undefined : slide,
    apply(page?: number) {
      if (page !== undefined) show(page, true);
      else if (mirrored) close();
    },
    subscribe(listener: () => void) { onChange = listener; },
  };
}
