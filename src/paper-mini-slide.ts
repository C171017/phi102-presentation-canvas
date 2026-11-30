import { sharedSlideByKey } from './shared-slide-data';
import { renderPaperLink, slidePaperLinks } from './paper-slide-links';
import { slideSections, type SlideCopy, type SlideSection } from './slide-sections';
import './paper-mini-slide.css';

function field(tag: string, value: string, name: string, className?: string) {
  const node = document.createElement(tag);
  node.textContent = value;
  node.dataset.slideField = name;
  if (className) node.className = className;
  return node;
}

export function renderSectionBullet(value: string, index: number) {
  return field('li', value, 'bullet-' + index);
}

export function renderMiniSlideSection(section: SlideSection, index: number) {
  let node: HTMLElement;
  switch (section.kind) {
    case 'header':
      node = document.createElement('header');
      node.append(field('span', section.title, 'title', 'mini-slide-section'), field('cite', section.source, 'source'));
      break;
    case 'bullets':
      node = document.createElement('ul');
      node.append(...section.items.map(renderSectionBullet));
      break;
    case 'comparison': {
      node = document.createElement('div');
      node.className = 'mini-slide-comparison';
      const table = document.createElement('table');
      const headings = table.createTHead().insertRow();
      for (const label of ['Context', 'What needs to be true']) {
        const heading = document.createElement('th');
        heading.scope = 'col';
        heading.textContent = label;
        headings.append(heading);
      }
      const body = table.createTBody();
      section.rows.forEach(({ context, condition }, rowIndex) => {
        const row = body.insertRow();
        const label = field('th', context, `context-${rowIndex}`) as HTMLTableCellElement;
        label.scope = 'row';
        const cell = field('td', condition, `condition-${rowIndex}`);
        const emphasis = '(needs to)';
        const position = condition.indexOf(emphasis);
        if (position >= 0) {
          const strong = document.createElement('strong');
          strong.textContent = emphasis;
          cell.replaceChildren(condition.slice(0, position), strong, condition.slice(position + emphasis.length));
        }
        row.append(label, cell);
      });
      node.append(field('blockquote', section.quote, 'quote'), table);
      break;
    }
    case 'heading':
      node = field('h2', section.text, 'text');
      break;
    default:
      node = field('p', section.text, 'text', 'mini-slide-text');
  }
  node.dataset.slideSection = String(index);
  return node;
}

export function createPaperMiniSlide(sharedCopy?: (key: string) => SlideCopy | undefined, panel?: HTMLElement) {
  const element = document.createElement('section');
  element.className = 'paper-mini-slide';
  element.setAttribute('aria-label', 'Presentation notes');
  // Narrow presenter panels can scroll their notes independently of the cue.
  element.tabIndex = 0;
  element.addEventListener('wheel', event => event.stopPropagation(), { passive: true });
  element.addEventListener('keydown', event => {
    if (element.scrollHeight > element.clientHeight && ['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(event.key)) {
      event.stopPropagation();
    }
  });
  let activeKey: string | undefined;
  let activeCopy: SlideCopy | undefined;
  let sections: SlideSection[] = [];
  let fitFrame = 0;

  function fitNotes() {
    fitFrame = 0;
    if (!element.clientHeight || element.hasAttribute('data-section-editor')) return;

    const scrollTop = element.scrollTop;
    const fits = () => element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth;
    const scaleText = (scale: number) => element.style.setProperty('--notes-fit-scale', String(scale));
    element.style.removeProperty('--notes-fit-scale');
    if (fits()) return;

    // Use the largest size that fits. Longer notes can still scroll at the minimum.
    let small = .82;
    let large = 1;
    scaleText(small);
    if (fits()) {
      for (let step = 0; step < 6; step++) {
        const scale = (small + large) / 2;
        scaleText(scale);
        if (fits()) small = scale;
        else large = scale;
      }
      scaleText(small);
    }
    element.scrollTop = scrollTop;
  }

  function scheduleFit() {
    if (panel && !fitFrame) fitFrame = requestAnimationFrame(fitNotes);
  }
  if (panel) new ResizeObserver(scheduleFit).observe(panel);

  function show(key: string, force = false) {
    const copy = sharedCopy?.(key) ?? sharedSlideByKey.get(key)?.initial;
    if (!copy || (!force && activeKey === key && activeCopy === copy)) return;
    activeKey = key;
    activeCopy = copy;
    sections = slideSections(copy);
    element.replaceChildren(...sections.map(renderMiniSlideSection));
    const links = slidePaperLinks[key];
    if (links) {
      const fields = Array.from(element.querySelectorAll<HTMLElement>('[data-slide-field]:not(cite)'));
      const title = fields.find(field => field.matches('.mini-slide-section') && field.textContent?.trim())
        ?? fields.find(field => field.matches('h2'));
      title?.append(renderPaperLink(links.title, true));
      for (const { after, reference } of links.inline ?? []) {
        const field = fields.find(node => node.textContent?.toLowerCase().includes(after));
        if (field) field.append(renderPaperLink(reference));
      }
    }
    element.scrollTop = 0;
    scheduleFit();
  }

  return {
    element, show,
    get key() { return activeKey; },
    get inlineFields() { return activeKey ? { key: activeKey, element, sections } : undefined; },
    refresh(force = false) { if (activeKey) show(activeKey, force); },
  };
}
