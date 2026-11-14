import { findMatches } from '@/lib/dictionary';

export const HIGHLIGHT_NAME = 'isp-investment-terms';
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'CODE', 'PRE', 'SVG']);

// TypeScript's DOM declarations do not yet include Chrome 140's hit-testing API.
export type PointHighlightRegistry = HighlightRegistry & {
  highlightsFromPoint(x: number, y: number): { highlight: Highlight; ranges: AbstractRange[] }[];
};

export interface TermHit {
  id: string;
  range: Range;
}

function shouldSkip(node: Node): boolean {
  for (let el = node.parentElement; el; el = el.parentElement) {
    if (SKIP_TAGS.has(el.tagName) || el.isContentEditable || el.tagName === 'ISP-HOVER-CARD') return true;
  }
  return false;
}

function forEachText(root: Node, visit: (node: Text) => void) {
  if (root.nodeType === Node.TEXT_NODE) {
    visit(root as Text);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) visit(walker.currentNode as Text);
}

export function createScanner(onRemoved: (range: Range) => void) {
  const highlight = new Highlight();
  const byNode = new Map<Text, Range[]>();
  const byRange = new Map<AbstractRange, TermHit>();
  CSS.highlights.set(HIGHLIGHT_NAME, highlight);

  function remove(root: Node) {
    forEachText(root, (node) => {
      for (const range of byNode.get(node) ?? []) {
        highlight.delete(range);
        byRange.delete(range);
        onRemoved(range);
      }
      byNode.delete(node);
    });
  }

  function scan(root: Node) {
    remove(root);
    forEachText(root, (node) => {
      if (!node.isConnected || !node.data.trim() || shouldSkip(node)) return;
      const ranges: Range[] = [];
      for (const { start, end, entryId } of findMatches(node.data)) {
        const range = new Range();
        range.setStart(node, start);
        range.setEnd(node, end);
        highlight.add(range);
        byRange.set(range, { id: entryId, range });
        ranges.push(range);
      }
      if (ranges.length) byNode.set(node, ranges);
    });
  }

  function hitTest(x: number, y: number): TermHit | undefined {
    const results = (CSS.highlights as PointHighlightRegistry).highlightsFromPoint(x, y);
    for (const result of results) {
      if (result.highlight !== highlight) continue;
      for (const range of result.ranges) {
        const hit = byRange.get(range);
        if (hit && hit.range.startContainer.isConnected && !hit.range.collapsed) return hit;
      }
    }
  }

  const pending = new Set<Node>();
  let idle: number | undefined;
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        // Invalidate immediately, before an existing hover timer can show stale text.
        remove(mutation.target);
        pending.add(mutation.target);
      } else {
        mutation.removedNodes.forEach(remove);
        mutation.addedNodes.forEach((node) => pending.add(node));
      }
    }
    if (!pending.size || idle !== undefined) return;
    idle = requestIdleCallback(() => {
      idle = undefined;
      const batch = [...pending];
      pending.clear();
      try {
        // Scan only the outermost queued roots, avoiding duplicate registration.
        const roots = new Set(batch.filter((node) => node.isConnected));
        for (const node of roots) {
          let parent = node.parentNode;
          while (parent && !roots.has(parent)) parent = parent.parentNode;
          if (!parent) scan(node);
        }
      } catch (error) {
        console.warn('[ISP] scan failed', error);
      }
    }, { timeout: 500 });
  });

  return {
    scan,
    hitTest,
    observe() {
      observer.observe(document.documentElement, { childList: true, characterData: true, subtree: true });
    },
    dispose() {
      observer.disconnect();
      if (idle !== undefined) cancelIdleCallback(idle);
      pending.clear();
      highlight.clear();
      byNode.clear();
      byRange.clear();
      if (CSS.highlights.get(HIGHLIGHT_NAME) === highlight) CSS.highlights.delete(HIGHLIGHT_NAME);
    },
  };
}

export type Scanner = ReturnType<typeof createScanner>;
