import simone from './assets/full-body-cast/simone.webp';
import simoneTrial from './assets/version-portraits/simone-trial.webp';
import cole from './assets/full-body-cast/cole.webp';
import rae from './assets/full-body-cast/rae.webp';
import echo from './assets/full-body-cast/echo.webp';
import dryInk from './assets/foundations/undoubted-dry.webp';
import socialCole from './assets/version-pairings/social-cole.webp';
import hingesCole from './assets/version-pairings/hinges-cole.webp';
import simoneTrialPreview from './assets/version-pairings/simone-trial-preview.webp';
import socialColePreview from './assets/version-pairings/social-cole-preview.webp';
import hingesColePreview from './assets/version-pairings/hinges-cole-preview.webp';
import type { CanvasItemBounds } from './canvas-pan';
import type { CameraView } from './layout';
import { gavelArtwork } from './gavel-scene';
import { hingeArtwork } from './hinge-door';
import { knowledgeLetterArtwork } from './knowledge-pipeline';
import './version-pairings.css';

import { cast, pairingView, versionPairings } from './version-pairings';

const figures = { simone, cole, rae, echo };
const previewPixels = 192;
const pairingArtwork: Partial<Record<(typeof versionPairings)[number]['id'], { preview: string; original: string }>> = {
  'pairing-social-simone': { preview: simoneTrialPreview, original: simoneTrial },
  'pairing-social-cole': { preview: socialColePreview, original: socialCole },
  'pairing-hinges-cole': { preview: hingesColePreview, original: hingesCole },
};
const routeArtwork = {
  'Social norms': gavelArtwork,
  Hinges: hingeArtwork,
  'Knowledge at the base': null,
  'Belief at the base': dryInk,
};

function illustration(src: string, className: string) {
  const img = new Image();
  img.className = className;
  img.src = src;
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  return img;
}

export function initializeVersionPairings(world: HTMLElement) {
  const previews = new Map<string, { card: HTMLElement; upgrade: () => void }>();
  const heading = document.createElement('div');
  heading.id = 'pairings-heading';
  heading.className = 'canvas-label pairing-heading';
  heading.dataset.label = 'Routes × versions';
  heading.style.top = '-3390px';
  heading.innerHTML = '<h2>Routes × versions</h2>';
  world.append(heading);

  const start = -120;
  let left = start;
  let previousRoute = '';
  for (const pairing of versionPairings) {
    if (previousRoute && previousRoute !== pairing.route && pairing.id !== 'pairing-belief') left += 42;
    previousRoute = pairing.route;
    // Keep the original center positions for canvases without saved placements.
    const slotWidth = 365 + Math.round(pairing.words * 0.76);
    const card = document.createElement('article');
    card.id = pairing.id;
    card.className = 'canvas-label canvas-media pairing-card';
    card.toggleAttribute('data-slide-only', Boolean(pairing.slideOnly));
    card.dataset.label = `${pairing.route} × ${pairingView(pairing)}`;
    card.style.left = `${left + slotWidth / 2}px`;
    card.style.top = '-3060px';
    left += slotWidth + 22;

    const character = pairing.character ? cast[pairing.character] : undefined;
    card.setAttribute('aria-label', character ? `${card.dataset.label}, ${character.name}` : card.dataset.label);
    card.title = card.dataset.label;
    if (pairing.character) card.dataset.character = pairing.character;
    const artwork = pairingArtwork[pairing.id];
    if (artwork) {
      const thumbnail = illustration(artwork.preview, 'pairing-preview-art');
      const upgrade = () => {
        if (!previews.delete(card.id)) return;
        const original = illustration(artwork.original, 'pairing-preview-art');
        void original.decode().then(() => {
          thumbnail.replaceWith(original);
          card.removeEventListener('pointerdown', upgrade);
          card.removeEventListener('focus', upgrade);
        }, () => previews.set(card.id, { card, upgrade }));
      };
      previews.set(card.id, { card, upgrade });
      card.addEventListener('pointerdown', upgrade);
      card.addEventListener('focus', upgrade);
      card.append(thumbnail);
    } else {
      const route = routeArtwork[pairing.route];
      if (route) card.append(illustration(route, 'pairing-route-art'));
      else card.insertAdjacentHTML('beforeend', `
        <svg class="pairing-route-art" viewBox="328 145 307 184" aria-hidden="true">${knowledgeLetterArtwork}</svg>`);
      if (pairing.character) card.append(illustration(figures[pairing.character], 'pairing-figure'));
    }
    world.append(card);
  }
  heading.style.left = `${(start + left - 22) / 2}px`;

  return (view: CameraView, viewport: DOMRectReadOnly, items: CanvasItemBounds[], onCanvas: boolean) => {
    if (!previews.size) return;
    const halfWidth = viewport.width / (2 * view.zoom);
    const halfHeight = viewport.height / (2 * view.zoom);
    for (const { id, left, right, top, bottom } of items) {
      const entry = previews.get(id);
      if (!entry) continue;
      // The square artwork fills the card height. Cached world bounds include editor resizing.
      const needsDetail = (bottom - top) * view.zoom * window.devicePixelRatio > previewPixels;
      const inView = right > view.x - halfWidth && left < view.x + halfWidth &&
        bottom > view.y - halfHeight && top < view.y + halfHeight;
      if (entry.card.classList.contains('page-foreground') || (onCanvas && inView && needsDetail)) entry.upgrade();
    }
  };
}
