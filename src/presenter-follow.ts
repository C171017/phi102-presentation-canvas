import './presenter-follow.css';

export function createPresenterFollowControl(scene: HTMLElement, rejoin: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'presenter-follow-control';
  button.hidden = true;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="follow-flag" d="M5 21V4m1 1c4-3 7 3 13 0v9c-6 3-9-3-13 0"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg><span aria-live="polite"></span>';
  const label = button.querySelector('span')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let arrival: Animation | undefined;
  button.addEventListener('click', () => {
    if (button.disabled) return;
    rejoin();
    if (button.disabled && !reduced.matches) {
      arrival = scene.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      label.animate([{ opacity: 0.25, translate: '0 3px' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: 'ease-out' });
    }
  });
  function show(following?: boolean) {
    button.hidden = following === undefined;
    button.disabled = following === true;
    const text = following ? 'Following' : 'Follow presenter';
    if (label.textContent !== text) label.textContent = text;
    button.setAttribute('aria-label', following ? 'Following presenter' : text);
    if (!following) arrival?.cancel();
  }
  return { button, show };
}
