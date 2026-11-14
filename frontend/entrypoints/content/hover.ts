import { hoverStore } from './hoverStore';
import type { Scanner, TermHit } from './scanner';

const SHOW_DELAY_MS = 250;
const HIDE_DELAY_MS = 200;

export function createHoverController(scanner: Scanner) {
  const events = new AbortController();
  const options = { signal: events.signal };
  let current: TermHit | undefined;
  let shown: TermHit | undefined;
  let showTimer: number | undefined;
  let hideTimer: number | undefined;
  let frame: number | undefined;
  let point: { x: number; y: number } | undefined;
  let overCard = false;

  const cancelHide = () => {
    clearTimeout(hideTimer);
    hideTimer = undefined;
  };
  const reset = () => {
    clearTimeout(showTimer);
    cancelHide();
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    point = undefined;
    overCard = false;
    current = undefined;
    shown = undefined;
    hoverStore.set(null);
  };
  // Keep a visible card open while the pointer rests on it; the card is fixed, so it stays under the pointer.
  const onScroll = () => {
    if (!overCard || !hoverStore.get()) {
      reset();
      return;
    }
    clearTimeout(showTimer);
    current = undefined;
    cancelHide();
  };
  const scheduleHide = () => {
    clearTimeout(showTimer);
    current = undefined;
    if (hideTimer !== undefined) return;
    hideTimer = window.setTimeout(() => {
      hideTimer = undefined;
      shown = undefined;
      hoverStore.set(null);
    }, HIDE_DELAY_MS);
  };

  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const path = event.composedPath();
    // A pinned card is independent of hovering: being on it counts as being away from the hover card.
    if (path.some((node) => node instanceof Element && node.getAttribute('data-isp-card') === 'pinned')) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      clearTimeout(showTimer);
      current = undefined;
      overCard = false;
      if (shown || hoverStore.get()) scheduleHide();
      return;
    }
    // Shadow DOM retargets card events to its host. Keep the card interactive.
    if (path.some((node) => node instanceof Element && node.tagName === 'ISP-HOVER-CARD')) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      clearTimeout(showTimer);
      current = undefined;
      overCard = true;
      cancelHide();
      return;
    }
    overCard = false;
    point = { x: event.clientX, y: event.clientY };
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      const hit = point && scanner.hitTest(point.x, point.y);
      if (!hit) {
        if (current || shown || hoverStore.get()) scheduleHide();
        return;
      }
      cancelHide();
      if (current?.range === hit.range) return;
      clearTimeout(showTimer);
      current = hit;
      if (shown?.range === hit.range) return;
      showTimer = window.setTimeout(() => {
        // Recheck the pointer and geometry after the delay, including layout shifts.
        const latest = point && scanner.hitTest(point.x, point.y);
        if (current?.range !== hit.range || latest?.range !== hit.range) {
          scheduleHide();
          return;
        }
        shown = hit;
        hoverStore.set({ id: hit.id, rect: hit.range.getBoundingClientRect() });
      }, SHOW_DELAY_MS);
    });
  }, options);

  document.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget) reset();
  }, options);
  window.addEventListener('scroll', onScroll, { ...options, passive: true, capture: true });
  window.addEventListener('resize', reset, options);
  window.addEventListener('blur', reset, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset();
  }, options);

  return {
    cancelHide() {
      overCard = true;
      cancelHide();
    },
    scheduleHide() {
      overCard = false;
      scheduleHide();
    },
    invalidate(range: Range) {
      if (current?.range === range) {
        clearTimeout(showTimer);
        current = undefined;
      }
      if (shown?.range !== range) return;
      if (overCard) {
        // The page changed under a card the user is reading (re-render, live update). Keep the card;
        // forget the removed text so it is never matched again. Leaving the card hides it as usual.
        shown = undefined;
        return;
      }
      reset();
    },
    /** The hover card became a pinned card: forget it without hiding anything. */
    detach() {
      clearTimeout(showTimer);
      cancelHide();
      current = undefined;
      shown = undefined;
      overCard = false;
      hoverStore.set(null);
    },
    dispose() {
      events.abort();
      reset();
    },
  };
}
