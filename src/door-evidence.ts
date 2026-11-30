import './door-evidence.css';

export function createDoorEvidenceLink() {
  const layer = document.createElement('div');
  layer.className = 'door-evidence';
  layer.hidden = true;

  const frame = document.createElement('div');
  frame.className = 'door-evidence__frame';
  const link = document.createElement('a');
  link.className = 'door-evidence__link';
  link.href = 'https://docs.google.com/presentation/d/1_qI8H4RbV4uQp9Yl5uAtKxV3fdk9GMzqIHxEXE-CifM/edit';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = 'Open Greco §2.3 — Evidence and Foundations in Google Slides';
  link.setAttribute('aria-label', `${link.title} (opens in a new tab)`);
  link.innerHTML = `<span class="door-evidence__glyph" aria-hidden="true">?</span>
    <span class="door-evidence__sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
  frame.append(link);
  layer.append(frame);
  return layer;
}
