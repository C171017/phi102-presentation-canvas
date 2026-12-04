import { mountDanmu } from './danmu';
import { isCue, isSlide, isPresentationReview, presenterKeyPattern, slideCount, type PresentationCues, type RoomSnapshot, type PresentationReview } from './live-protocol';
import type { SchoolRoomDisplay } from './legend-schools';
import type { SchoolVote } from './school-vote';
import type { OpeningQuizSnapshot } from './opening-quiz';
import type { RailPresence } from './slide-progress';

export const liveMode = import.meta.env.VITE_LIVE_PRESENTATION === '1';

type SlideReport = { type: 'present' | 'view' | 'cue'; slide: number | null; cue?: number };
type ReviewReport = { type: 'review'; review: PresentationReview | null };
export type RoomOptions = {
  entryOnDemand?: boolean;
  onOpeningQuiz?: (view?: OpeningQuizSnapshot) => void;
  onPresence?: (presence?: RailPresence) => void;
};

export function connectPresentation(viewport: HTMLElement, openSlide: (index: number) => void,
  schools?: SchoolRoomDisplay, cues?: PresentationCues, options: RoomOptions = {}) {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const key = fragment.get('presenter');
  const presenter = key !== null;
  let socket: WebSocket | undefined;
  const danmu = mountDanmu(viewport.parentElement!, presenter, message => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  });
  const client = createPresentationClient(viewport, openSlide, presenter, message => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, schools, cues, options);
  let active = true;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let receivedAt = 0;
  let retryDelay = 500;
  let rejected = false;

  function connect() {
    if (!active || socket || rejected || (presenter && !presenterKeyPattern.test(key))) return;
    const endpoint = new URL('/api/live', location.href);
    endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const connection = new WebSocket(endpoint, key ? ['phi102', key] : ['phi102']);
    socket = connection;
    receivedAt = Date.now();
    heartbeat = setInterval(() => {
      if (Date.now() - receivedAt > 45000) connection.close();
      else if (connection.readyState === WebSocket.OPEN) connection.send('ping');
    }, 20000);
    connection.addEventListener('message', ({ data }) => {
      receivedAt = Date.now();
      if (data === 'pong') return;
      try {
        const state: RoomSnapshot | { type: 'danmu'; text: string } | { type: 'rejected'; code: number } = JSON.parse(data);
        if (state.type === 'danmu') { danmu.show(state.text); return; }
        if (state.type === 'rejected') {
          connection.close(state.code);
          return;
        }
        if (state.type !== 'state' || !isSlide(state.presenterSlide) ||
            state.counts.length !== slideCount) return;
        retryDelay = 500;
        danmu.update(state.presenterOnline, state.danmuEnabled === true);
        client.showState(state);
      } catch { /* Ignore invalid messages. */ }
    });
    connection.addEventListener('close', event => {
      if (socket !== connection) return;
      clearInterval(heartbeat);
      socket = undefined;
      danmu.update(false, false);
      client.clearState();
      rejected = [4003, 4008, 4009].includes(event.code);
      if (!active || rejected) return;
      retry = setTimeout(connect, retryDelay + Math.random() * 250);
      retryDelay = Math.min(retryDelay * 2, 10000);
    });
  }

  window.addEventListener('pagehide', () => {
    active = false;
    clearTimeout(retry);
    socket?.close();
  });
  window.addEventListener('pageshow', () => {
    active = true;
    connect();
  });
  connect();
  return client;
}

export function createPresentationClient(
  viewport: HTMLElement,
  openSlide: (index: number) => void,
  presenter: boolean,
  send: (message: SlideReport | ReviewReport | SchoolVote) => void,
  schools?: SchoolRoomDisplay,
  cues?: PresentationCues,
  { entryOnDemand = false, onOpeningQuiz, onPresence }: RoomOptions = {},
) {
  let snapshot: RoomSnapshot | undefined;
  let currentSlide: number | null = null;
  let pendingSlide: number | undefined;
  let following = !entryOnDemand;
  let entered = !entryOnDemand;
  let entryTimer: ReturnType<typeof setTimeout> | undefined;
  const isFollowingPresenter = () => Boolean(following && snapshot?.presenterOnline);
  schools?.connectSchoolVotes(send, () => Boolean(snapshot?.presenterOnline && following && currentSlide === snapshot.presenterSlide));

  function updateQuiz() {
    onOpeningQuiz?.(!entryOnDemand || isFollowingPresenter() ? snapshot?.openingQuiz : undefined);
  }

  function showAudiencePresence() {
    onPresence?.(snapshot?.presenterOnline
      ? { presenter: { slide: snapshot.presenterSlide, following, follow: followPresenter } }
      : {});
  }

  function sendView() {
    if (!snapshot) return;
    if (presenter && currentSlide === null) return;
    const cue = presenter && currentSlide !== null ? cues?.read(currentSlide) : undefined;
    send({ type: presenter ? 'present' : 'view', slide: currentSlide, cue });
  }

  function openRoomSlide(slide: number, cue?: number) {
    pendingSlide = slide === currentSlide ? undefined : slide;
    if (isCue(cue)) cues?.apply(slide, cue);
    openSlide(slide);
  }

  function applyReview() {
    const review = snapshot?.presenterReview;
    cues?.review?.apply(isPresentationReview(review) ? review : undefined);
  }

  function sendReview() {
    if (snapshot && cues?.review) send({ type: 'review', review: cues.review.read() ?? null });
  }

  function cancelEntry() {
    clearTimeout(entryTimer);
    entryTimer = undefined;
  }

  function finishEntry() {
    cancelEntry();
    entered = true;
    following = true;
    showAudiencePresence();
    updateQuiz();
    if (snapshot?.presenterOnline) {
      openRoomSlide(snapshot.presenterSlide, snapshot.presenterCue);
      applyReview();
    }
    else openRoomSlide(0);
  }

  function enter() {
    if (!entryOnDemand || entryTimer !== undefined) return;
    if (snapshot) finishEntry();
    else entryTimer = setTimeout(finishEntry, 2000);
  }

  function browse() {
    if (presenter) return;
    cancelEntry();
    pendingSlide = undefined;
    if (!following) return;
    following = false;
    cues?.review?.clear();
    showAudiencePresence();
    updateQuiz();
  }

  function followPresenter() {
    if (!snapshot?.presenterOnline || following) return;
    cancelEntry();
    entered = true;
    following = true;
    showAudiencePresence();
    updateQuiz();
    openRoomSlide(snapshot.presenterSlide, snapshot.presenterCue);
    applyReview();
    viewport.focus({ preventScroll: true });
  }

  cues?.subscribe(() => {
    if (currentSlide === null) return;
    const cue = cues.read(currentSlide);
    if (!isCue(cue)) return;
    if (presenter) {
      if (snapshot) send({ type: 'cue', slide: currentSlide, cue });
    } else if (following && (!snapshot?.presenterOnline || currentSlide !== snapshot.presenterSlide || cue !== snapshot.presenterCue)) {
      browse();
    }
  });
  if (presenter) cues?.review?.subscribe(sendReview);

  function showState(state: RoomSnapshot) {
    const previous = snapshot;
    snapshot = state;
    updateQuiz();
    schools?.updateSchoolCounts(state.schools);
    if (presenter) {
      if (!previous || state.counts.some((count, index) => count !== previous.counts[index])) {
        onPresence?.({ audienceCounts: state.counts });
      }
    } else if (!previous || previous.presenterOnline !== state.presenterOnline || previous.presenterSlide !== state.presenterSlide) {
      showAudiencePresence();
    }
    if (entryTimer !== undefined) { finishEntry(); return; }
    if (presenter) {
      if (!previous) {
        sendReview();
        if (currentSlide === null) openRoomSlide(state.presenterSlide, state.presenterCue);
        else if (currentSlide !== state.presenterSlide) sendView();
        else {
          const cue = cues?.read(currentSlide);
          if (isCue(cue) && cue !== state.presenterCue) send({ type: 'cue', slide: currentSlide, cue });
        }
      }
      return;
    }
    if (!previous) sendView();
    if (!entered || !following) return;
    if (!state.presenterOnline) {
      cues?.review?.clear();
      if (!previous && !entryOnDemand && currentSlide === null) openRoomSlide(0);
    } else if (!previous?.presenterOnline || previous.presenterSlide !== state.presenterSlide) {
      openRoomSlide(state.presenterSlide, state.presenterCue);
    } else if (state.presenterCue !== previous.presenterCue && isCue(state.presenterCue)) {
      cues?.apply(state.presenterSlide, state.presenterCue);
    }
    if (state.presenterOnline && (!previous?.presenterOnline || state.presenterReview !== previous.presenterReview)) applyReview();
  }

  function clearState() {
    snapshot = undefined;
    if (!presenter) cues?.review?.clear();
    updateQuiz();
    schools?.disconnectSchoolVotes();
    onPresence?.();
  }

  function reportSlide(index: number) {
    const slide = isSlide(index) ? index : null;
    if (currentSlide === slide) return;
    currentSlide = slide;
    const remote = slide === pendingSlide;
    pendingSlide = undefined;
    if (!remote) browse();
    if (!presenter || !remote) sendView();
  }
  return { showState, clearState, reportSlide, browse, enter, cancelEntry, isFollowingPresenter };
}
