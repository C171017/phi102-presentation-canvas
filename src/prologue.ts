import { inkOceanStory } from './ink-ocean-story';
import { renderPaperLink, slidePaperLinks } from './paper-slide-links';
import { legendById } from './slide-content';
import './prologue.css';

const descriptions = {
  L0: 'In the Ink Ocean, beliefs are made of ink. A belief that withstands questioning dries and can support other beliefs. At the Great Inkwell, one guardian asks a single question until five questioners rise in its place.',
  L2: 'A woman says she has a hand because she can see it. Each answer raises another question about the reason she just gave. Her ink stays wet and her hand begins to melt. Soon the questions spread beyond the Inkwell.',
};

export function createPrologue(viewport: HTMLElement) {
  const panel = document.createElement('section');
  panel.className = 'prologue-film';
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'prologue-film-title');
  panel.innerHTML = `
    <header class="prologue-film-heading">
      <p>Prologue</p>
      <div class="prologue-film-title-row">
        <h2 id="prologue-film-title" aria-live="polite"></h2>
      </div>
    </header>
    <div class="prologue-film-frame-area">
      <div class="prologue-film-frame">
        <div class="prologue-film-art"><img alt="" draggable="false" width="1672" height="941"></div>
      </div>
    </div>
    <p class="prologue-film-description"></p>
  `;
  const titleRow = panel.querySelector<HTMLElement>('.prologue-film-title-row')!;
  const title = panel.querySelector('h2')!;
  const image = panel.querySelector('img')!;
  const description = panel.querySelector<HTMLElement>('.prologue-film-description')!;
  const reference = renderPaperLink(slidePaperLinks.L2.title, true);
  reference.hidden = true;
  titleRow.append(reference);
  viewport.append(panel);

  return {
    show(id?: string) {
      if (id !== 'L0' && id !== 'L2') {
        panel.hidden = true;
        return false;
      }
      const scene = inkOceanStory[id];
      title.textContent = legendById.get(id)?.title ?? scene.title;
      image.src = scene.illustration.src;
      image.alt = scene.illustration.alt;
      description.textContent = descriptions[id];
      reference.hidden = id !== 'L2';
      panel.hidden = false;
      return true;
    },
  };
}
