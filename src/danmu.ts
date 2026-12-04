import { commentInterval, commentLimit, commentText, type DanmuReport } from './danmu-protocol';
import './danmu.css';

export function mountDanmu(shell: HTMLElement, presenter: boolean, send: (message: DanmuReport) => void) {
  const overlay = document.createElement('div');
  overlay.className = 'danmu-overlay';
  const stream = document.createElement('div');
  stream.className = 'danmu-stream';
  stream.setAttribute('role', 'log');
  stream.setAttribute('aria-label', 'Audience comments');
  const form = document.createElement('form');
  form.className = 'danmu-control';
  form.hidden = true;
  const button = document.createElement('button');
  const input = document.createElement('input');
  input.placeholder = 'Comment here';
  input.setAttribute('aria-label', 'Audience comment');
  input.maxLength = commentLimit;
  input.autocomplete = 'off';
  button.type = presenter ? 'button' : 'submit';
  button.textContent = presenter ? 'Comments off' : 'Send';
  if (!presenter) form.append(input);
  form.append(button);
  overlay.append(stream, form);
  shell.append(overlay);

  // Native modal dialogs and fullscreen media sit above ordinary canvas overlays.
  const openDialogs: HTMLDialogElement[] = [];
  function placeOverlay() {
    const fullscreen = document.fullscreenElement;
    const modal = openDialogs.filter(dialog => dialog.matches(':modal')).at(-1);
    const host = fullscreen && modal?.contains(fullscreen) ? fullscreen : modal ?? fullscreen ?? shell;
    if (host !== overlay.parentElement) host.append(overlay);
  }
  new MutationObserver(records => {
    for (const record of records) {
      if (!(record.target instanceof HTMLDialogElement)) continue;
      const dialog = record.target;
      const index = openDialogs.indexOf(dialog);
      if (index >= 0) openDialogs.splice(index, 1);
      if (dialog.open) openDialogs.push(dialog);
    }
    placeOverlay();
  }).observe(shell, { subtree: true, attributes: true, attributeFilter: ['open'] });
  openDialogs.push(...Array.from(shell.querySelectorAll<HTMLDialogElement>('dialog:modal')));
  placeOverlay();
  document.addEventListener('fullscreenchange', placeOverlay);
  let enabled = false;
  let nextSend = 0;
  for (const event of ['keydown', 'keyup', 'pointerdown', 'click']) {
    form.addEventListener(event, e => e.stopPropagation());
  }
  if (presenter) button.onclick = () => send({ type: 'danmu-toggle', enabled: !enabled });
  form.onsubmit = event => {
    event.preventDefault();
    const text = commentText(input.value);
    if (!enabled || !text || Date.now() < nextSend) return;
    send({ type: 'danmu', text });
    input.value = '';
    nextSend = Date.now() + commentInterval;
    button.disabled = true;
    setTimeout(() => { button.disabled = false; }, commentInterval);
  };
  let lane = 0;
  function update(online: boolean, allowed: boolean) {
    enabled = online && allowed;
    form.hidden = presenter ? !online : !enabled;
    if (presenter) {
      button.textContent = enabled ? 'Comments on' : 'Comments off';
      button.setAttribute('aria-pressed', String(enabled));
    }
    if (!enabled) stream.replaceChildren();
  }
  function show(value: unknown) {
    const text = commentText(value);
    if (!enabled || !text) return;
    const chip = document.createElement('span');
    chip.className = 'danmu-comment';
    chip.textContent = text;
    const rows = Math.max(2, Math.min(8, Math.floor((innerHeight * .55) / 36)));
    chip.style.top = (lane++ % rows) * 36 + 'px';
    stream.append(chip);
    if (stream.childElementCount > 50) stream.firstElementChild?.remove();
    chip.addEventListener('animationend', () => chip.remove(), { once: true });
  }
  return { update, show };
}
