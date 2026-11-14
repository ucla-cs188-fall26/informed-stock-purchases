export interface Placement {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

interface Input {
  /** The hovered text, in viewport coordinates. */
  anchor: { left: number; top: number; bottom: number };
  /** The card's current rendered height, or 0 before the first measurement. */
  height: number;
  viewport: { width: number; height: number };
  preferredWidth: number;
  /** Used to pick a side, so the card does not jump between above and below while content loads. */
  expectedHeight: number;
  gap: number;
}

/**
 * Places the card next to the hovered text and always inside the viewport.
 * - Width shrinks on narrow windows; height is capped and the card scrolls inside.
 * - Below the text if the expected height fits, else above if it fits there, else the roomier side.
 * - Finally clamped so no edge leaves the viewport, even if that means covering the text.
 */
export function placeCard({ anchor, height, viewport, preferredWidth, expectedHeight, gap }: Input): Placement {
  const width = Math.max(0, Math.min(preferredWidth, viewport.width - gap * 2));
  const maxHeight = Math.max(0, viewport.height - gap * 2);
  const h = Math.min(height, maxHeight);
  const expected = Math.min(expectedHeight, maxHeight);

  const spaceBelow = viewport.height - anchor.bottom - gap * 2;
  const spaceAbove = anchor.top - gap * 2;
  const below = expected <= spaceBelow || (expected > spaceAbove && spaceBelow >= spaceAbove);

  const top = below ? anchor.bottom + gap : anchor.top - gap - h;
  const left = anchor.left;
  return {
    width,
    maxHeight,
    left: clamp(left, gap, viewport.width - width - gap),
    top: clamp(top, gap, viewport.height - h - gap),
  };
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max));
