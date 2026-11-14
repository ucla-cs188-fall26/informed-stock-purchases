import ReactDOM from 'react-dom/client';
import { HoverCard } from './HoverCard';
import { createHoverController } from './hover';
import { pinnedStore } from './hoverStore';
import { createScanner, HIGHLIGHT_NAME, type PointHighlightRegistry } from './scanner';
import './style.css';

// Highlight styles belong to the page; card styles remain inside its shadow root.
function injectTermStyles() {
  const style = document.createElement('style');
  style.textContent = `
    ::highlight(${HIGHLIGHT_NAME}) {
      background-color: rgba(245, 179, 1, 0.15);
      text-decoration: underline solid #f5b301 2px;
    }
  `;
  document.head.append(style);
  return style;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    if (typeof Highlight === 'undefined' ||
        typeof (CSS.highlights as PointHighlightRegistry | undefined)?.highlightsFromPoint !== 'function') {
      console.warn('[ISP] Custom highlight hit testing requires Chrome 140 or later.');
      return;
    }

    const style = injectTermStyles();
    const scanner = createScanner((range) => hover.invalidate(range));
    const hover = createHoverController(scanner);
    ctx.onInvalidated(() => {
      hover.dispose();
      pinnedStore.clear();
      scanner.dispose();
      style.remove();
    });
    scanner.scan(document.body);
    scanner.observe();

    const ui = await createShadowRootUi(ctx, {
      name: 'isp-hover-card',
      position: 'overlay',
      // Mount on <html>, not <body>, so sites that replace or re-render the body do not remove the card.
      anchor: () => document.documentElement,
      zIndex: 2147483647,
      onMount(container) {
        const root = ReactDOM.createRoot(container);
        root.render(
          <HoverCard onPointerEnter={hover.cancelHide} onPointerLeave={hover.scheduleHide} onDetach={hover.detach} />,
        );
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });
    if (!ctx.isInvalid) ui.mount();
  },
});
