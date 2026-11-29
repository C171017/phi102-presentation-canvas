const musicVolume = 0.18;
const fadeInMs = 400;
const fadeOutMs = 1800;

export function createDoorClosingMusic(stage: HTMLElement) {
  const music = new Audio('/music/suzume-original.mp3');
  music.className = 'door-closing-music';
  music.preload = 'none';
  music.loop = false;
  music.hidden = true;
  music.volume = 0;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'door-closing-music-toggle';
  toggle.textContent = '♪';
  toggle.hidden = true;
  stage.append(music, toggle);

  let inRange = false;
  let armed = false;
  let played = false;
  let starting = false;
  let frame = 0;
  let fadeDeadline = 0;

  function isPlaying() {
    return !music.paused && !music.ended;
  }

  function updateToggle() {
    const playing = isPlaying();
    const label = playing ? 'Pause background music' : 'Play background music';
    toggle.hidden = !inRange || music.ended;
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggle.classList.toggle('is-playing', playing);
  }

  function clearFade() {
    cancelAnimationFrame(frame);
    window.clearTimeout(fadeDeadline);
  }

  function fadeTo(volume: number, duration: number, done?: () => void) {
    clearFade();
    const from = music.volume;
    const start = performance.now();
    function step(now: number) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      music.volume = from + (volume - from) * eased;
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    // Finish even if the browser suspends animation frames in a background tab.
    fadeDeadline = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      music.volume = volume;
      done?.();
    }, duration);
  }

  function start() {
    if (!inRange || starting || music.ended) return;
    starting = true;
    const playback = music.play();
    updateToggle();
    void playback.then(() => {
      starting = false;
      played = true;
      if (!inRange) music.pause();
      else if (isPlaying()) fadeTo(musicVolume, fadeInMs);
    }, () => {
      starting = false;
      updateToggle();
    });
  }

  function tryAutoplay(event?: Event) {
    if (event?.target === toggle || !armed || played || document.hidden) return;
    start();
  }

  toggle.addEventListener('click', () => {
    if (isPlaying()) {
      played = true;
      clearFade();
      music.pause();
      updateToggle();
    } else start();
  });
  music.addEventListener('pause', updateToggle);
  music.addEventListener('ended', () => {
    clearFade();
    updateToggle();
  });
  updateToggle();

  // A viewer following remotely may need a gesture before the browser permits audio.
  document.addEventListener('click', tryAutoplay);
  document.addEventListener('keydown', tryAutoplay);
  document.addEventListener('visibilitychange', tryAutoplay);

  return function showScene(scene?: string) {
    const wasInRange = inRange;
    inRange = scene === 'P2-6' || scene === 'P2-7';
    updateToggle();
    if (scene === 'P2-6') armed = true;
    if (inRange) tryAutoplay();
    else if (wasInRange) {
      armed = false;
      if (starting) music.pause();
      else if (isPlaying()) fadeTo(0, fadeOutMs, () => music.pause());
    }
  };
}
