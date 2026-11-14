import { createScanner, HIGHLIGHT_NAME } from '../entrypoints/content/scanner';
import { createHoverController } from '../entrypoints/content/hover';
import { hoverStore } from '../entrypoints/content/hoverStore';
import { ENTRIES, TERM_DETAILS } from '../lib/dictionary';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function assert(value: unknown, message: string) {
  if (!value) throw new Error(message);
}

async function run() {
  const passed: string[] = [];
  for (const [id, detail] of Object.entries(TERM_DETAILS)) {
    assert(ENTRIES.get(id)?.kind === 'term', `TERM_DETAILS has an unknown term id: ${id}`);
    for (const related of detail.related ?? []) {
      assert(related !== id && ENTRIES.get(related)?.kind === 'term', `Term ${id} has an unknown related id: ${related}`);
    }
  }
  for (const [id, entry] of ENTRIES) {
    if (entry.kind !== 'term') continue;
    const d = TERM_DETAILS[id];
    assert(d && (d.formula || d.range || d.flow || d.compare), `Term ${id} has no diagram`);
  }
  passed.push('Term details reference existing terms; every term has a diagram');
  document.body.innerHTML = `
    <p id="article" style="width:90px;overflow-wrap:anywhere;font:20px/2 monospace">Apple and Microsoft</p>
    <pre>Apple</pre><code>Apple</code><div contenteditable="true">Apple</div>
    <isp-hover-card>Apple</isp-hover-card><p id="other">Nothing matched</p>`;
  const article = document.querySelector('#article')!;
  const text = article.firstChild as Text;
  const originalHTML = article.innerHTML;
  const siteHighlight = new Highlight();
  CSS.highlights.set('site-highlight', siteHighlight);
  const scanner = createScanner((range) => hover.invalidate(range));
  const hover = createHoverController(scanner);
  const highlight = CSS.highlights.get(HIGHLIGHT_NAME)!;
  scanner.scan(document.body);
  scanner.observe();
  const ranges = () => [...highlight] as Range[];
  const point = (range: Range, last = false) => {
    const rects = range.getClientRects();
    const rect = rects[last ? rects.length - 1 : 0];
    return { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 };
  };
  const move = (p: { x: number; y: number }, target: EventTarget = article) => {
    target.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, composed: true, pointerType: 'mouse', clientX: p.x, clientY: p.y,
    }));
  };
  try {
    assert(article.firstChild === text && article.innerHTML === originalHTML, 'Scanner changed the article DOM');
    assert(highlight.size === 2, 'Excluded text was highlighted or article matches were missed');
    scanner.scan(document.body);
    assert(highlight.size === 2, 'Rescanning duplicated ranges');
    passed.push('Preserves text-node identity and markup; skips editable/code/own UI');

    const apple = ranges().find((range) => range.toString() === 'Apple')!;
    const microsoft = ranges().find((range) => range.toString() === 'Microsoft')!;
    assert(microsoft.getClientRects().length > 1, 'Fixture did not wrap the company name');
    const start = point(apple);
    assert(scanner.hitTest(start.x, start.y)?.range === apple, 'Apple hit testing failed');
    const end = point(microsoft, true);
    assert(scanner.hitTest(end.x, end.y)?.range === microsoft, 'Wrapped term hit testing failed');
    assert(!scanner.hitTest(500, 10), 'Blank space triggered a match');
    passed.push('Native hit testing, wrapped text, and blank space');

    move(point(apple));
    await wait(170);
    move(point(apple));
    await wait(150);
    assert(hoverStore.get()?.id === 'company:AAPL', 'Same-term movement restarted the show timer');
    move({ x: 500, y: 10 });
    await wait(80);
    const host = document.querySelector('isp-hover-card')!;
    const shadow = host.attachShadow({ mode: 'open' });
    const card = document.createElement('div');
    shadow.append(card);
    move({ x: 500, y: 10 }, card);
    await wait(230);
    assert(hoverStore.get(), 'Card closed while the pointer was inside its shadow root');
    window.dispatchEvent(new Event('scroll'));
    await wait(230);
    assert(hoverStore.get(), 'Scrolling closed the card while the pointer was on it');
    hover.scheduleHide();
    await wait(230);
    assert(!hoverStore.get(), 'Card failed to hide after leaving');
    passed.push('Show delay survives same-term movement; shadow card stays interactive and survives scrolling; hide delay');

    move(point(apple));
    await wait(50);
    document.querySelector('#other')!.dispatchEvent(new Event('scroll'));
    await wait(300);
    assert(!hoverStore.get(), 'Nested scrolling left a pending card');
    passed.push('Nested scrolling cancels a pending hover');

    move(point(apple));
    await wait(300);
    text.data = 'Tesla';
    await wait(0);
    assert(!hoverStore.get(), 'Editing text did not invalidate the visible card');
    await wait(650);
    assert(highlight.size === 1 && ranges()[0].toString() === 'Tesla', 'Edited text was not rematched');
    assert(!highlight.has(apple), 'Stale range retained');
    passed.push('Text edits dismiss the card and replace old ranges');

    const subtree = document.createElement('section');
    subtree.innerHTML = '<p>Apple</p><p>Microsoft</p>';
    document.body.append(subtree);
    subtree.firstElementChild!.append(' and Apple');
    await wait(650);
    assert(highlight.size === 4, 'Overlapping mutation roots produced duplicate or missing ranges');
    subtree.remove();
    await wait(0);
    assert(highlight.size === 1, 'Removed subtree retained ranges');
    passed.push('Dynamic insertion deduplicates overlapping roots; subtree removal releases ranges');

    const moved = document.createElement('section');
    document.body.append(moved);
    moved.append(article);
    await wait(650);
    assert(highlight.size === 1 && ranges()[0].toString() === 'Tesla', 'Moving a node lost its highlight');
    move(point(ranges()[0]));
    await wait(300);
    assert(hoverStore.get()?.id === 'company:TSLA', 'Moved text did not show a card');
    moved.remove();
    await wait(0);
    assert(!hoverStore.get() && highlight.size === 0, 'Removing hovered text retained its card or range');
    const body = document.createElement('body');
    body.textContent = 'Apple';
    document.body.replaceWith(body);
    await wait(650);
    assert(highlight.size === 1 && ranges()[0].toString() === 'Apple', 'Replacing the body lost observation');
    passed.push('Moved nodes, hovered subtree deletion, and SPA body replacement');

    move(point(ranges()[0]));
    await wait(50);
    hover.dispose();
    scanner.dispose();
    await wait(300);
    assert(!hoverStore.get() && !CSS.highlights.has(HIGHLIGHT_NAME), 'Dispose retained state or timers');
    assert(CSS.highlights.get('site-highlight') === siteHighlight, 'Dispose removed a site highlight');
    passed.push('Cleanup cancels timers and preserves site highlights');
    return passed;
  } finally {
    hover.dispose();
    scanner.dispose();
    CSS.highlights.delete('site-highlight');
  }
}

(globalThis as typeof globalThis & { highlightTestResult: Promise<string[]> }).highlightTestResult = run();
