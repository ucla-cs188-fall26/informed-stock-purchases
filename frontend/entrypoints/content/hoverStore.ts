import { useSyncExternalStore } from 'react';

export interface HoverState {
  id: string;
  rect: DOMRect;
}

let state: HoverState | null = null;
const listeners = new Set<() => void>();

export const hoverStore = {
  get: () => state,
  set(next: HoverState | null) {
    state = next;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export const useHover = () => useSyncExternalStore(hoverStore.subscribe, hoverStore.get);

/** A card the user pinned (with the pin button or by dragging). It stays until unpinned. */
export interface PinnedCard {
  /** Same key the card had while it was the hover card, so React keeps its state (tab, loaded data). */
  key: number;
  id: string;
  rect: DOMRect;
  left: number;
  top: number;
}

export const MAX_PINNED = 3;
let pinned: PinnedCard[] = [];
const pinnedListeners = new Set<() => void>();
const emitPinned = () => pinnedListeners.forEach((l) => l());

export const pinnedStore = {
  get: () => pinned,
  /** Adds a card; the oldest is dropped when there are more than MAX_PINNED. */
  pin(card: PinnedCard) {
    pinned = [...pinned.filter((c) => c.key !== card.key), card].slice(-MAX_PINNED);
    emitPinned();
  },
  move(key: number, left: number, top: number) {
    pinned = pinned.map((c) => (c.key === key ? { ...c, left, top } : c));
    emitPinned();
  },
  unpin(key: number) {
    pinned = pinned.filter((c) => c.key !== key);
    emitPinned();
  },
  clear() {
    pinned = [];
    emitPinned();
  },
  subscribe(l: () => void) {
    pinnedListeners.add(l);
    return () => pinnedListeners.delete(l);
  },
};

export const usePinned = () => useSyncExternalStore(pinnedStore.subscribe, pinnedStore.get);
