import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  CompanyInfo,
  Impact,
  LookupResult,
  MoveInsight,
  NewsArticle,
  NewsDigest,
  NewsResult,
  NewsTheme,
  PriceContext,
  PriceLink,
  Sentiment,
} from '@isp/shared';
import { ENTRIES, TERM_CATEGORIES, TERM_DETAILS, type TermDetail } from '@/lib/dictionary';
import { lookupCompany, lookupNews } from '@/lib/messaging';
import { Icon } from './Icon';
import { pinnedStore, useHover, usePinned, type HoverState } from './hoverStore';
import { clampPosition, placeCard } from './placement';

const CARD_WIDTH = 440;
/** Used only to choose above or below; the real height is measured. */
const CARD_HEIGHT_ESTIMATE = 520;
const GAP = 8;
/** Pointer travel before a press on the header counts as a drag. */
const DRAG_THRESHOLD = 4;

interface Props {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  /** Called when the hover card becomes a pinned card, so hover tracking can forget it. */
  onDetach: () => void;
}

let nextKey = 0;
const hoverKeys = new WeakMap<HoverState, number>();
function keyFor(hover: HoverState) {
  let key = hoverKeys.get(hover);
  if (key === undefined) {
    key = ++nextKey;
    hoverKeys.set(hover, key);
  }
  return key;
}

function useViewport() {
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return viewport;
}

/** Renders the pinned cards and the hover card. Pinning keeps the same key, so a card keeps its state. */
export function HoverCard({ onPointerEnter, onPointerLeave, onDetach }: Props) {
  const hover = useHover();
  const pinned = usePinned();
  const viewport = useViewport();

  const cards = pinned.map((p) => (
    <Card key={p.key} cardKey={p.key} id={p.id} rect={p.rect} position={{ left: p.left, top: p.top }} viewport={viewport} />
  ));
  if (hover) {
    const key = keyFor(hover);
    if (!pinned.some((p) => p.key === key)) {
      cards.push(
        <Card
          key={key}
          cardKey={key}
          id={hover.id}
          rect={hover.rect}
          viewport={viewport}
          onPointerEnter={onPointerEnter}
          onPointerLeave={onPointerLeave}
          onDetach={onDetach}
        />,
      );
    }
  }
  return <>{cards}</>;
}

interface CardProps {
  cardKey: number;
  id: string;
  rect: DOMRect;
  viewport: { width: number; height: number };
  /** Set when pinned. */
  position?: { left: number; top: number };
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  onDetach?: () => void;
}

function Card({ cardKey, id, rect, viewport, position, onPointerEnter, onPointerLeave, onDetach }: CardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean; pinned: boolean } | null>(null);

  // Re-place the card whenever its content resizes (loading, tabs).
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    setHeight(card.offsetHeight);
    const observer = new ResizeObserver(() => setHeight(card.offsetHeight));
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  const entry = ENTRIES.get(id);
  if (!entry) return null;

  const place = placeCard({
    anchor: rect,
    height,
    viewport,
    preferredWidth: CARD_WIDTH,
    expectedHeight: CARD_HEIGHT_ESTIMATE,
    gap: GAP,
  });
  const size = { width: place.width, height };
  const { left, top } = position ? clampPosition(position, size, viewport, GAP) : place;
  const isPinned = position !== undefined;

  const pin = (pos: { left: number; top: number }) => {
    pinnedStore.pin({ key: cardKey, id, rect, left: pos.left, top: pos.top });
    onDetach?.();
  };
  const togglePin = () => (isPinned ? pinnedStore.unpin(cardKey) : pin({ left, top }));

  const onHandleDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    e.preventDefault(); // no text selection while dragging
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // keep receiving moves outside the header
    } catch {
      // Inactive pointer (e.g. a synthetic event); dragging still works while over the header.
    }
    drag.current = { x: e.clientX, y: e.clientY, left, top, moved: false, pinned: isPinned };
  };
  const onHandleMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    d.moved = true;
    const pos = clampPosition({ left: d.left + dx, top: d.top + dy }, size, viewport, GAP);
    // Dragging a hover card pins it, so it stays where it is dropped.
    if (!d.pinned) {
      d.pinned = true;
      pin(pos);
    } else {
      pinnedStore.move(cardKey, pos.left, pos.top);
    }
  };
  const onHandleUp = (e: React.PointerEvent<HTMLElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const style: React.CSSProperties = {
    left,
    top,
    width: place.width,
    maxHeight: place.maxHeight,
    // Hidden until measured, so the first frame never shows the card in the wrong place.
    visibility: height ? 'visible' : 'hidden',
  };

  return (
    <div
      ref={cardRef}
      className={`card${isPinned ? ' pinned' : ''}`}
      data-isp-card={isPinned ? 'pinned' : 'hover'}
      style={style}
      onPointerEnter={isPinned ? undefined : onPointerEnter}
      onPointerLeave={isPinned ? undefined : onPointerLeave}
    >
      <header
        className="brand"
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        onPointerCancel={onHandleUp}
        title="Drag to move. Moving the card pins it."
      >
        <span className="grip" aria-hidden="true">
          <Icon name="grip" size={16} />
        </span>
        <span className="star">★</span> Informed Stock Purchases
        <span className="kind">{entry.kind === 'term' ? 'Term' : 'Company'}</span>
        <button
          className={`pin-button${isPinned ? ' on' : ''}`}
          aria-pressed={isPinned}
          aria-label={isPinned ? 'Unpin and close' : 'Pin this card'}
          title={isPinned ? 'Unpin and close' : 'Pin this card'}
          onClick={togglePin}
        >
          <Icon name="pin" size={15} />
        </button>
      </header>
      <div className="body">
        {entry.kind === 'term' ? (
          <TermBody id={entry.id} />
        ) : (
          <CompanyBody ticker={entry.ticker} label={entry.label} />
        )}
        <div className="disclaimer">For informational purposes only. Not investment advice.</div>
      </div>
    </div>
  );
}

// ---------- Term ----------

/** Shows a term. Related-term links switch the card to that term, with a Back link to return. */
function TermBody({ id }: { id: string }) {
  const [history, setHistory] = useState<string[]>([id]);
  useEffect(() => setHistory([id]), [id]);

  const currentId = history[history.length - 1];
  const entry = ENTRIES.get(currentId);
  if (entry?.kind !== 'term') return null;
  const category = TERM_CATEGORIES[entry.category];
  const detail = TERM_DETAILS[currentId] ?? {};

  return (
    <div className="term" style={{ '--accent': category.color } as React.CSSProperties}>
      <div className="term-top">
        <span className="category">
          <Icon name={category.icon} /> {category.label}
        </span>
        {history.length > 1 && (
          <button className="link-button small" onClick={() => setHistory((h) => h.slice(0, -1))}>
            ← Back
          </button>
        )}
      </div>
      <div className="title">{entry.label}</div>
      <p>{entry.definition}</p>
      {detail.formula && (
        <div className="formula">
          <span className="formula-name">{detail.formula.name}</span>
          <span className="formula-eq">=</span>
          <span>{detail.formula.expression}</span>
        </div>
      )}
      {detail.flow && <FlowDiagram steps={detail.flow} />}
      {detail.compare && <CompareDiagram pair={detail.compare} />}
      {detail.range && <RangeGuide range={detail.range} />}
      {detail.related && detail.related.length > 0 && (
        <div className="related">
          <span className="muted small">Related</span>
          {detail.related.map((relatedId) => {
            const related = ENTRIES.get(relatedId);
            if (!related) return null;
            return (
              <button key={relatedId} className="chip" onClick={() => setHistory((h) => [...h, relatedId])}>
                {shortLabel(related.label)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FlowDiagram({ steps }: { steps: string[] }) {
  return (
    <ol className="flow">
      {steps.map((step, i) => (
        <li key={i}>
          <span className="flow-num">{i + 1}</span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function CompareDiagram({ pair }: { pair: NonNullable<TermDetail['compare']> }) {
  return (
    <div className="compare">
      {pair.map((side, i) => (
        <div key={i} className={`compare-side side-${i}`}>
          <div className="compare-title">{side.title}</div>
          <div className="compare-text">{side.text}</div>
        </div>
      ))}
      <span className="compare-vs" aria-hidden="true">vs</span>
    </div>
  );
}

function RangeGuide({ range }: { range: NonNullable<TermDetail['range']> }) {
  return (
    <div className="range">
      <div className="muted small">Rough guide · normal levels vary by industry</div>
      <div className="range-bar" aria-hidden="true">
        <span className="segment low" />
        <span className="segment typical">{range.typical}</span>
        <span className="segment high" />
      </div>
      <div className="range-ends small">
        <span>
          <b>Low:</b> {range.low}
        </span>
        <span>
          <b>High:</b> {range.high}
        </span>
      </div>
    </div>
  );
}

/** "P/E ratio (price-to-earnings)" becomes "P/E ratio". */
const shortLabel = (label: string) => label.replace(/\s*\(.*\)$/, '');

// ---------- Company ----------

type Tab = 'overview' | 'controversies';
type Prototype = 'original' | 'circular' | 'text';

function CompanyBody({ ticker, label }: { ticker: string; label: string }) {
  const [result, setResult] = useState<LookupResult | null>(null);
  const [news, setNews] = useState<NewsResult | null>(null);
  const [tab, setTab] = useState<Tab>('overview');

  // Both requests start when the card opens for this company, so news is ready sooner.
  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setNews(null);
    setTab('overview');
    lookupCompany(ticker)
      .then((r) => !cancelled && setResult(r))
      .catch(() => !cancelled && setResult({ ok: false, error: 'Could not load company data' }));
    lookupNews(ticker)
      .then((r) => !cancelled && setNews(r))
      .catch(() => !cancelled && setNews({ ok: false, error: 'Could not load news' }));
    return () => {
      cancelled = true;
    };
  }, [ticker]);

  const info = result?.ok ? result.data : null;

  return (
    <>
      {result ? <CompanyHeader ticker={ticker} name={info?.name ?? label} info={info} /> : <HeaderSkeleton />}
      <div className="tabs" role="tablist">
        <TabButton tab="overview" active={tab} onSelect={setTab}>Overview</TabButton>
        <TabButton tab="controversies" active={tab} onSelect={setTab}>Controversies</TabButton>
      </div>
      {tab === 'overview' && <OverviewTab result={result} news={news} onOpenNews={() => setTab('controversies')} />}
      {tab === 'controversies' && <ControversiesTab ticker={ticker} result={news} />}
    </>
  );
}

function TabButton({ tab, active, onSelect, children }: {
  tab: Tab;
  active: Tab;
  onSelect: (tab: Tab) => void;
  children: React.ReactNode;
}) {
  return (
    <button role="tab" aria-selected={tab === active} className={`tab${tab === active ? ' on' : ''}`} onClick={() => onSelect(tab)}>
      {children}
    </button>
  );
}

function CompanyHeader({ ticker, name, info }: { ticker: string; name: string; info: CompanyInfo | null }) {
  const quote = info?.quote;
  const dir = moveDirection(quote?.changePercent);
  return (
    <div className="company">
      <Logo url={info?.logoUrl} name={name} />
      <div className="company-heading">
        <div className="name">{name}</div>
        <div className="sub">
          {ticker}
          {info?.exchange && ` · ${info.exchange}`}
          {info?.industry && ` · ${info.industry}`}
        </div>
        {quote && (
          <div className="quote">
            <span className="price">{formatUsd(quote.price)}</span>
            <span className={`chg ${dir}`}>
              {dir === 'up' ? '▲' : dir === 'down' ? '▼' : '■'} {formatSigned(quote.change)} ({formatSigned(quote.changePercent)}%)
            </span>
            <span className="note">today</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Falls back to a letter badge when there is no logo or the page's CSP blocks the image. */
function Logo({ url, name }: { url?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  if (!url || failed) {
    return <div className="logo monogram" aria-hidden="true">{name.replace(/^The\s+/i, '').charAt(0)}</div>;
  }
  // no-referrer keeps the page URL from reaching the image host.
  return <img className="logo" src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function OverviewTab({ result, news, onOpenNews }: {
  result: LookupResult | null;
  news: NewsResult | null;
  onOpenNews: () => void;
}) {
  if (!result) return <LinesSkeleton lines={4} />;
  if (!result.ok) return <p className="error">{result.error}</p>;
  const info = result.data;
  return (
    <>
      <p>{info.summary}</p>
      <MovingTeaser news={news} onOpen={onOpenNews} />
      {(info.marketCapUsd || info.website) && (
        <dl className="facts">
          {info.marketCapUsd && (
            <>
              <dt>Market cap</dt>
              <dd>{formatCompactUsd(info.marketCapUsd)}</dd>
            </>
          )}
          {info.website && (
            <>
              <dt>Website</dt>
              <dd>
                <a href={info.website} target="_blank" rel="noopener noreferrer">{hostname(info.website)}</a>
              </dd>
            </>
          )}
        </dl>
      )}
      <div className="note">
        Description: {info.source}
        {info.quote || info.logoUrl ? ' · Market data: Finnhub' : ''}
        {info.demoRecordedAt && ` · Demo data recorded ${formatDate(info.demoRecordedAt)}`}
      </div>
    </>
  );
}

// ---------- Controversies (why the price moved) ----------

function moveDirection(change?: number): 'up' | 'down' | 'flat' {
  if (change === undefined || Math.abs(change) < 0.05) return 'flat';
  return change > 0 ? 'up' : 'down';
}

function MoveIcon({ change, size = 15 }: { change?: number; size?: number }) {
  const dir = moveDirection(change);
  return <Icon name={dir === 'up' ? 'trend' : dir === 'down' ? 'trend-down' : 'flat'} size={size} />;
}

/** "Why it's moving" on the Overview tab. Hidden when there is no news (the AI is not called then). */
function MovingTeaser({ news, onOpen }: { news: NewsResult | null; onOpen: () => void }) {
  if (!news) {
    return (
      <div className="moving move-flat" aria-busy="true">
        <div className="moving-head">
          <span className="label">Why it’s moving</span>
          <span className="note">Analyzing…</span>
        </div>
        <div className="skeleton line" style={{ width: '90%' }} />
        <div className="skeleton line" style={{ width: '60%', marginBottom: 0 }} />
      </div>
    );
  }
  if (!news.ok || !news.data.insight) return null;
  const { insight, price } = news.data;
  return (
    <button className={`moving move-${moveDirection(price.changePercentToday)}`} onClick={onOpen}>
      <span className="moving-head">
        <MoveIcon change={price.changePercentToday} />
        <span className="label">Why it’s moving</span>
        <span className="note">{insight.aiGenerated ? 'AI estimate' : 'Facts only'}</span>
      </span>
      <span className="moving-text">{insight.headline}</span>
      <span className="more">See the news behind it →</span>
    </button>
  );
}

function ControversiesTab({ ticker, result }: { ticker: string; result: NewsResult | null }) {
  if (!result) {
    return (
      <div className="why" aria-busy="true">
        <div className="insight move-flat">
          <div className="skeleton line" style={{ width: '45%' }} />
          <div className="skeleton line" style={{ width: '95%', height: 16 }} />
          <div className="skeleton line" style={{ width: '70%', height: 16 }} />
        </div>
        <div className="note">Analyzing recent news and price moves…</div>
        <ThemeSkeleton />
        <ThemeSkeleton />
      </div>
    );
  }
  if (!result.ok) return <p className="error">{result.error}</p>;
  return <ControversiesView ticker={ticker} digest={result.data} />;
}

function ControversiesView({ ticker, digest }: { ticker: string; digest: NewsDigest }) {
  const { insight, themes, articles, price } = digest;
  const [prototype, setPrototype] = useState<Prototype>('original');

  if (!insight) {
    return (
      <div className="why">
        <PriceMoves price={price} />
        <p className="note">No news about this company in the last 14 days.</p>
      </div>
    );
  }

  return (
    <div className="why">
      <InsightBlock insight={insight} price={price} />

      {themes.length > 0 && (
        <>
          <div className="prototype-selector">
            <span className="label">Prototype</span>
            {(['original', 'circular', 'text'] as const).map((version, i) => (
              <button
                key={version}
                className={`prototype-button${prototype === version ? ' on' : ''}`}
                aria-pressed={prototype === version}
                onClick={() => setPrototype(version)}
              >
                {['A', 'B', 'C'][i]}
              </button>
            ))}
          </div>
          <div className="themes">
            {themes.map((theme, i) => (
              <ThemeItem key={i} theme={theme} rank={i + 1} prototype={prototype} />
            ))}
          </div>
        </>
      )}

      {themes.length === 0 && articles.length > 0 && (
        <div className="themes">
          <div className="theme-plain">
            <span className="label">Latest headlines</span>
            {articles.slice(0, 3).map((a, i) => (
              <ArticleTile key={i} article={a} />
            ))}
          </div>
        </div>
      )}

      <div className="foot">
        {articles.length > 0 && (
          <details className="all-headlines">
            <summary>All {articles.length} headlines</summary>
            {articles.map((a, i) => (
              <ArticleRow key={i} article={a} />
            ))}
          </details>
        )}
        <span className="note">
          Analyzed {formatDateTime(digest.generatedAt)}
          {price.changePercentToday !== undefined && `, when ${ticker} was ${formatSigned(price.changePercentToday)}% today`}
          {' · '}News via Finnhub
          {digest.demoRecordedAt && ' · Demo recording'}
        </span>
      </div>
    </div>
  );
}

function PriceMoves({ price }: { price: PriceContext }) {
  const items: [string, number | undefined][] = [
    ['Today', price.changePercentToday],
    ['5 days', price.changePercent5Day],
    ['Month', price.changePercentMonth],
  ];
  if (items.every(([, v]) => v === undefined)) return null;
  return (
    <div className="moves">
      {items.map(([label, value]) =>
        value === undefined ? null : (
          <span key={label}>
            {label} <b className={moveDirection(value)}>{formatSigned(value)}%</b>
          </span>
        ),
      )}
    </div>
  );
}

function InsightBlock({ insight, price }: { insight: MoveInsight; price: PriceContext }) {
  return (
    <>
      <div className={`insight move-${moveDirection(price.changePercentToday)}`}>
        <PriceMoves price={price} />
        <div className="headline">{insight.headline}</div>
      </div>
      <div className="lens">
        <span className="label">A way to look at it</span>
        <p>{insight.perspective}</p>
        <span className="note">
          {insight.aiGenerated ? 'AI estimate · may be wrong' : 'AI analysis unavailable right now · facts only'}
        </span>
      </div>
    </>
  );
}

const LINK_LABEL: Record<PriceLink, string> = {
  likely: 'Likely linked to the move',
  possible: 'Possibly linked',
  unlikely: 'Probably not linked',
};
const IMPACT_LEVEL: Record<Impact, number> = { low: 1, medium: 2, high: 3 };
const SENTIMENT: Record<Sentiment, { label: string; position: number; tone: 'neg' | 'neu' | 'pos' }> = {
  very_negative: { label: 'Very negative', position: 0, tone: 'neg' },
  negative: { label: 'Negative', position: 1, tone: 'neg' },
  neutral: { label: 'Neutral', position: 2, tone: 'neu' },
  positive: { label: 'Positive', position: 3, tone: 'pos' },
  very_positive: { label: 'Very positive', position: 4, tone: 'pos' },
};

// Prototype A: original segmented indicators.
function OriginalGauges({ theme }: { theme: NewsTheme }) {
  const sentiment = SENTIMENT[theme.sentiment];

  return (
    <div className="gauges" aria-label={`Estimated tone: ${sentiment.label}. Estimated impact: ${theme.impact}.`}>
      <span className="gauge">
        <span className="g-label">Tone</span>
        <span className="scale" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} className={`s${i}${i === sentiment.position ? ' on' : ''}`} />
          ))}
        </span>
        <span className={`g-val tone-${sentiment.tone}`}>{sentiment.label}</span>
      </span>
      <span className="gauge">
        <span className="g-label">Impact</span>
        <span className="bars" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= IMPACT_LEVEL[theme.impact] ? 'on' : ''} />
          ))}
        </span>
        <span className="g-val">{capitalize(theme.impact)}</span>
      </span>
    </div>
  );
}

// Prototype B: circular gauges.
function CircularGauge({ label, value, position, colors }: {
  label: string;
  value: string;
  position: number;
  colors: string[];
}) {
  const angle = Math.PI + (position + 0.5) * Math.PI / colors.length;

  return (
    <div className="circular-gauge">
      <span className="g-label">{label}</span>
      <svg viewBox="0 0 120 70" aria-hidden="true">
        {colors.map((color, i) => {
          const start = Math.PI + i * Math.PI / colors.length;
          const end = Math.PI + (i + 1) * Math.PI / colors.length;

          const x1 = 60 + 48 * Math.cos(start);
          const y1 = 60 + 48 * Math.sin(start);
          const x2 = 60 + 48 * Math.cos(end);
          const y2 = 60 + 48 * Math.sin(end);

          return (
            <path
              key={i}
              d={`M ${x1} ${y1} A 48 48 0 0 1 ${x2} ${y2}`}
              stroke={color}
              strokeWidth={9}
              fill="none"
            />
          );
        })}
        <line
          x1={60}
          y1={60}
          x2={60 + 40 * Math.cos(angle)}
          y2={60 + 40 * Math.sin(angle)}
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <circle cx={60} cy={60} r={4} fill="currentColor" />
      </svg>
      <span className="g-val">{value}</span>
    </div>
  );
}

function CircularGauges({ theme }: { theme: NewsTheme }) {
  const sentiment = SENTIMENT[theme.sentiment];

  return (
    <div className="circular-gauges" aria-label={`Estimated tone: ${sentiment.label}. Estimated impact: ${theme.impact}.`}>
      <CircularGauge
        label="Tone"
        value={sentiment.label}
        position={sentiment.position}
        colors={['var(--t0)', 'var(--t1)', 'var(--t2)', 'var(--t3)', 'var(--t4)']}
      />
      <CircularGauge
        label="Impact"
        value={capitalize(theme.impact)}
        position={IMPACT_LEVEL[theme.impact] - 1}
        colors={['var(--impact-off)', '#e6b38c', 'var(--impact)']}
      />
    </div>
  );
}

// Prototype C: plain-language explanations.
const TONE_DESCRIPTION: Record<Sentiment, string> = {
  very_negative: 'The news describes very unfavorable developments for the company.',
  negative: 'The news describes unfavorable developments for the company.',
  neutral: 'The news is neither clearly favorable nor unfavorable.',
  positive: 'The news describes favorable developments for the company.',
  very_positive: 'The news describes very favorable developments for the company.',
};

const IMPACT_DESCRIPTION: Record<Impact, string> = {
  low: 'The news may have limited significance for the business or investors.',
  medium: 'The news could meaningfully affect the business or investor perception.',
  high: 'The news could have major consequences for the business or investor perception.',
};

function TextGauges({ theme }: { theme: NewsTheme }) {
  const sentiment = SENTIMENT[theme.sentiment];

  return (
    <div className="text-gauges">
      <div className="text-gauge">
        <span className={`g-val tone-${sentiment.tone}`}>
          {sentiment.label} tone
        </span>
        <span>{TONE_DESCRIPTION[theme.sentiment]}</span>
      </div>
      <div className="text-gauge">
        <span className="g-val">
          {capitalize(theme.impact)} potential impact
        </span>
        <span>{IMPACT_DESCRIPTION[theme.impact]}</span>
      </div>
    </div>
  );
}

function ThemeItem({ theme, rank, prototype }: {
  theme: NewsTheme;
  rank: number;
  prototype: Prototype;
}) {
  const [lead, ...rest] = theme.sources;
  return (
    <div className={`theme${theme.priceLink === 'likely' && rank === 1 ? ' top' : ''}`}>
      <span className="num">{rank}</span>
      <div className="theme-main">
        <div className="theme-title">{theme.title}</div>
        <div className="meta">
          <span className={`link ${theme.priceLink}`}>{LINK_LABEL[theme.priceLink]}</span>
          {theme.controversy && <span className="tag">Controversy</span>}
        </div>
        {prototype === 'original' && <OriginalGauges theme={theme} />}
        {prototype === 'circular' && <CircularGauges theme={theme} />}
        {prototype === 'text' && <TextGauges theme={theme} />}
        <p className="summary">{theme.summary}</p>
        {theme.whyItMatters && <p className="why-matters">{theme.whyItMatters}</p>}
        {lead && <ArticleTile article={lead} />}
        {rest.length > 0 && (
          <details className="more-articles">
            <summary>
              +{rest.length} more {rest.length === 1 ? 'article' : 'articles'}
            </summary>
            {rest.map((a, i) => (
              <ArticleRow key={i} article={a} />
            ))}
          </details>
        )}
      </div>
    </div>
  );
}

/** A news article: header image (or the publisher's logo), title, publisher, date, and the first line of its summary. */
function ArticleTile({ article }: { article: NewsArticle }) {
  return (
    <a className="article" href={article.url} target="_blank" rel="noopener noreferrer">
      <ArticleImage article={article} className="thumb" />
      <span className="article-text">
        <span className="article-title">{article.title}</span>
        {article.summary && <span className="article-summary">{article.summary}</span>}
        <span className="note">
          {publisherName(article)} · {formatDate(article.publishedAt)}
        </span>
      </span>
    </a>
  );
}

/** A compact article row with a small thumbnail. */
function ArticleRow({ article }: { article: NewsArticle }) {
  return (
    <a className="article-row" href={article.url} target="_blank" rel="noopener noreferrer">
      <ArticleImage article={article} className="row-thumb" />
      <span className="article-text">
        <span className="row-title">{article.title}</span>
        <span className="note">
          {publisherName(article)} · {formatDate(article.publishedAt)}
        </span>
      </span>
    </a>
  );
}

/**
 * The article's header image, falling back to the publisher's logo, then to a generic news icon.
 * Each step also covers images the page's CSP blocks.
 */
function ArticleImage({ article, className }: { article: NewsArticle; className: string }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    setPhotoFailed(false);
    setLogoFailed(false);
  }, [article.imageUrl, article.siteIconUrl]);

  // no-referrer keeps the page URL from reaching the image host.
  if (article.imageUrl && !photoFailed) {
    return (
      <img
        className={className}
        src={article.imageUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setPhotoFailed(true)}
      />
    );
  }
  return (
    <span className={`${className} image-fallback`} aria-hidden="true">
      {article.siteIconUrl && !logoFailed ? (
        <img
          className="site-logo"
          src={article.siteIconUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
        />
      ) : (
        <Icon name="news" size={22} />
      )}
      <span className="fallback-name">{publisherName(article)}</span>
    </span>
  );
}

const publisherName = (article: NewsArticle) => article.siteName ?? article.source;

// ---------- Skeletons ----------

function HeaderSkeleton() {
  return (
    <div className="company" aria-busy="true">
      <div className="logo skeleton" />
      <div className="company-heading">
        <div className="skeleton line" style={{ width: '60%', height: 14 }} />
        <div className="skeleton line" style={{ width: '45%' }} />
        <div className="skeleton line" style={{ width: '35%' }} />
      </div>
    </div>
  );
}

function LinesSkeleton({ lines }: { lines: number }) {
  return (
    <div aria-busy="true">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton line" style={{ width: i === lines - 1 ? '55%' : '100%' }} />
      ))}
    </div>
  );
}

function ThemeSkeleton() {
  return (
    <div className="theme">
      <span className="num skeleton" style={{ width: 14, height: 16 }} />
      <div className="theme-main">
        <div className="skeleton line" style={{ width: '60%', height: 15 }} />
        <div className="skeleton line" style={{ width: '40%' }} />
        <LinesSkeleton lines={2} />
        <div className="article">
          <div className="thumb skeleton" />
          <div style={{ flex: 1 }}>
            <LinesSkeleton lines={2} />
          </div>
        </div>
      </div>
    </div>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Formatting ----------

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const dateTime = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const formatUsd = (n: number) => usd.format(n);
const formatCompactUsd = (n: number) => compactUsd.format(n);
const formatSigned = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(2)}`;
const formatDate = (iso: string) => shortDate.format(new Date(iso));
const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
