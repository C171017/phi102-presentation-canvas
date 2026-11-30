import './opening-guide.css';

const visitKey = 'phi102-opening-guide-v1';

function claimFirstVisit() {
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      if (window[storage].getItem(visitKey)) return false;
      window[storage].setItem(visitKey, '1');
      return true;
    } catch { /* Try session storage when persistent storage is unavailable. */ }
  }
  return true;
}

export function createOpeningGuide(tiles: HTMLElement, enter: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'presentation-entry';
  button.setAttribute('aria-label', 'Open presentation');
  const cue = document.createElement('span');
  cue.className = 'presentation-entry-cue';
  cue.setAttribute('aria-hidden', 'true');
  cue.hidden = true;
  tiles.removeAttribute('tabindex');
  button.append(cue);
  tiles.append(button);

  let timer: number | undefined;
  function dismiss() {
    window.clearTimeout(timer);
    cue.hidden = true;
  }
  button.addEventListener('click', enter);
  return {
    beginVisit: claimFirstVisit,
    show() {
      cue.hidden = false;
      timer = window.setTimeout(dismiss, 4000);
    },
    dismiss,
  };
}
