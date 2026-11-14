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
import { useHover } from './hoverStore';
import { placeCard } from './placement';

const CARD_WIDTH = 440;
/** Used only to choose above or below; the real height is measured. */
const CARD_HEIGHT_ESTIMATE = 520;
const GAP = 8;

interface Props {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}

export function HoverCard({ onPointerEnter, onPointerLeave }: Props) {
  const hover = useHover();
  const cardRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));

  // Re-place the card whenever its content resizes (loading, tabs) or the window resizes.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) {
      setHeight(0);
      return;
    }
    setHeight(card.offsetHeight);
    const observer = new ResizeObserver(() => setHeight(card.offsetHeight));
    observer.observe(card);
    return () => observer.disconnect();
  }, [hover?.id, hover?.rect]);

  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!hover) return null;
  const entry = ENTRIES.get(hover.id);
  if (!entry) return null;

  const place = placeCard({
    anchor: hover.rect,
    height,
    viewport,
    preferredWidth: CARD_WIDTH,
    expectedHeight: CARD_HEIGHT_ESTIMATE,
    gap: GAP,
  });
  const style: React.CSSProperties = {
    left: place.left,
    top: place.top,
    width: place.width,
    maxHeight: place.maxHeight,
    // Hidden until measured, so the first frame never shows the card in the wrong place.
    visibility: height ? 'visible' : 'hidden',
  };

  return (
    <div ref={cardRef} className="card" style={style} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <header className="brand">
        <span className="star">★</span> Informed Stock Purchases
        <span className="kind">{entry.kind === 'term' ? 'Term' : 'Company'}</span>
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

type Tab = 'overview' | 'why';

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
      <div className="company-tabs" role="tablist">
        <TabButton tab="overview" active={tab} onSelect={setTab}>Overview</TabButton>
        <TabButton tab="why" active={tab} onSelect={setTab}>Why it moved</TabButton>
      </div>
      {tab === 'overview' && <OverviewTab result={result} news={news} onOpenNews={() => setTab('why')} />}
      {tab === 'why' && <WhyTab ticker={ticker} result={news} />}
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
    <button role="tab" aria-selected={tab === active} className={tab === active ? 'active' : ''} onClick={() => onSelect(tab)}>
      {children}
    </button>
  );
}

function CompanyHeader({ ticker, name, info }: { ticker: string; name: string; info: CompanyInfo | null }) {
  const quote = info?.quote;
  const direction = !quote || quote.change === 0 ? 'flat' : quote.change > 0 ? 'up' : 'down';
  return (
    <div className="company-header">
      <Logo url={info?.logoUrl} name={name} />
      <div className="company-heading">
        <div className="title">{name}</div>
        <div className="muted small">
          {ticker}
          {info?.exchange && ` · ${info.exchange}`}
          {info?.industry && ` · ${info.industry}`}
        </div>
        {quote && (
          <div className="quote">
            <span className="price">{formatUsd(quote.price)}</span>
            <span className={`change ${direction}`}>
              {direction === 'up' ? '▲' : direction === 'down' ? '▼' : '■'} {formatSigned(quote.change)} (
              {formatSigned(quote.changePercent)}%)
            </span>
            <span className="muted small">today</span>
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
    <div className="overview">
      <p>{info.summary}</p>
      <NewsTeaser news={news} onOpen={onOpenNews} />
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
      <div className="muted small">
        Description: {info.source}
        {info.quote || info.logoUrl ? ' · Market data: Finnhub' : ''}
      </div>
    </div>
  );
}

// ---------- Why it moved ----------

const ESTIMATE_NOTE = 'AI estimate, not fact. Prices move for many reasons, and this may be wrong.';

function moveDirection(change?: number): 'up' | 'down' | 'flat' {
  if (change === undefined || Math.abs(change) < 0.05) return 'flat';
  return change > 0 ? 'up' : 'down';
}

function MoveIcon({ change, size = 16 }: { change?: number; size?: number }) {
  const dir = moveDirection(change);
  return <Icon name={dir === 'up' ? 'trend' : dir === 'down' ? 'trend-down' : 'flat'} size={size} />;
}

/** "Why it's moving" on the Overview tab. Hidden when there is no news (the AI is not called then). */
function NewsTeaser({ news, onOpen }: { news: NewsResult | null; onOpen: () => void }) {
  if (!news) {
    return (
      <div className="teaser" aria-busy="true">
        <div className="teaser-label muted small">Why it’s moving · analyzing…</div>
        <div className="skeleton line" style={{ width: '90%' }} />
        <div className="skeleton line" style={{ width: '60%', marginBottom: 0 }} />
      </div>
    );
  }
  if (!news.ok || !news.data.insight) return null;
  const { insight, price } = news.data;
  return (
    <button className={`teaser move-${moveDirection(price.changePercentToday)}`} onClick={onOpen}>
      <span className="teaser-label small">
        <MoveIcon change={price.changePercentToday} />
        Why it’s moving
        <span className="estimate-tag">{insight.aiGenerated ? 'AI estimate' : 'Facts only'}</span>
      </span>
      <span className="teaser-text">{insight.headline}</span>
      <span className="teaser-more small">See the news behind it →</span>
    </button>
  );
}

function WhyTab({ ticker, result }: { ticker: string; result: NewsResult | null }) {
  if (!result) {
    return (
      <div className="why" aria-busy="true">
        <div className="muted small">Analyzing recent news and price moves…</div>
        <div className="insight">
          <div className="skeleton line" style={{ width: '40%' }} />
          <LinesSkeleton lines={3} />
        </div>
        <ThemeSkeleton />
        <ThemeSkeleton />
      </div>
    );
  }
  if (!result.ok) return <p className="error">{result.error}</p>;
  return <WhyView ticker={ticker} digest={result.data} />;
}

function WhyView({ ticker, digest }: { ticker: string; digest: NewsDigest }) {
  const { insight, themes, articles, price } = digest;

  if (!insight) {
    return (
      <div className="why">
        <PriceMoves price={price} />
        <p className="muted">No news about this company in the last 14 days.</p>
      </div>
    );
  }

  const shownInThemes = new Set(themes.flatMap((t) => t.sources.map((a) => a.url)));
  return (
    <div className="why">
      <div className="estimate-banner small">
        <Icon name="alert" size={14} />
        <span>{insight.aiGenerated ? ESTIMATE_NOTE : 'AI analysis is unavailable right now. Showing facts only.'}</span>
      </div>

      <InsightBlock insight={insight} price={price} />

      {themes.length > 0 && <div className="section-label small">News ranked by likely link to the move</div>}
      {themes.map((theme, i) => (
        <ThemeCard key={i} theme={theme} />
      ))}

      {themes.length === 0 && articles.length > 0 && (
        <>
          <div className="section-label small">Latest headlines</div>
          {articles.slice(0, 3).map((a, i) => (
            <ArticleTile key={i} article={a} />
          ))}
        </>
      )}

      {articles.length > 0 && (
        <details className="all-headlines">
          <summary>All {articles.length} headlines</summary>
          {articles.map((a, i) => (
            <ArticleRow key={i} article={a} dim={!shownInThemes.has(a.url)} />
          ))}
        </details>
      )}

      <div className="muted small ai-note">
        Analyzed {formatDateTime(digest.generatedAt)}
        {price.changePercentToday !== undefined && `, when ${ticker} was ${formatSigned(price.changePercentToday)}% today`}.
        News via Finnhub.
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
    <div className="price-moves">
      {items.map(([label, value]) =>
        value === undefined ? null : (
          <span key={label} className={`move-pill move-${moveDirection(value)}`}>
            <MoveIcon change={value} size={13} />
            <span className="muted">{label}</span> {formatSigned(value)}%
          </span>
        ),
      )}
    </div>
  );
}

function InsightBlock({ insight, price }: { insight: MoveInsight; price: PriceContext }) {
  return (
    <div className={`insight move-${moveDirection(price.changePercentToday)}`}>
      <PriceMoves price={price} />
      <div className="insight-headline">{insight.headline}</div>
      <div className="insight-perspective">
        <span className="insight-label small">A way to look at it</span>
        {insight.perspective}
      </div>
    </div>
  );
}

const LINK_LABEL: Record<PriceLink, string> = {
  likely: 'Likely linked to the move',
  possible: 'Possibly linked',
  unlikely: 'Probably not linked',
};
const IMPACT_LEVEL: Record<Impact, number> = { low: 1, medium: 2, high: 3 };
const SENTIMENT: Record<Sentiment, { label: string; position: number }> = {
  very_negative: { label: 'Very negative', position: 0 },
  negative: { label: 'Negative', position: 1 },
  neutral: { label: 'Neutral', position: 2 },
  positive: { label: 'Positive', position: 3 },
  very_positive: { label: 'Very positive', position: 4 },
};

function ThemeCard({ theme }: { theme: NewsTheme }) {
  const [lead, ...rest] = theme.sources;
  const sentiment = SENTIMENT[theme.sentiment];
  return (
    <div className={`theme-card link-${theme.priceLink}`}>
      <div className="theme-meta">
        <span className="link-chip small">{LINK_LABEL[theme.priceLink]}</span>
        {theme.controversy && <span className="controversy-chip small">Controversy</span>}
      </div>
      <div className="theme-title">{theme.title}</div>
      <div className="gauges" aria-label={`Estimated: ${sentiment.label}, ${theme.impact} impact`}>
        <div className="gauge">
          <span className="gauge-label small">Tone</span>
          <span className="sentiment-scale" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={`dot dot-${i}${i === sentiment.position ? ' on' : ''}`} />
            ))}
          </span>
          <span className={`gauge-value small tone-${sentiment.position}`}>{sentiment.label}</span>
        </div>
        <div className="gauge">
          <span className="gauge-label small">Impact</span>
          <span className="impact-meter" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span key={n} className={n <= IMPACT_LEVEL[theme.impact] ? 'on' : ''} />
            ))}
          </span>
          <span className="gauge-value small">{capitalize(theme.impact)}</span>
        </div>
      </div>
      <p className="theme-summary">{theme.summary}</p>
      {theme.whyItMatters && (
        <p className="why-matters small">
          <b>Why it may matter:</b> {theme.whyItMatters}
        </p>
      )}
      {lead && <ArticleTile article={lead} />}
      {rest.length > 0 && (
        <details className="more-articles">
          <summary className="small">
            +{rest.length} more {rest.length === 1 ? 'article' : 'articles'}
          </summary>
          {rest.map((a, i) => (
            <ArticleRow key={i} article={a} />
          ))}
        </details>
      )}
    </div>
  );
}

/** A news article as a tile: header image, title, source and date, and the first lines of its summary. */
function ArticleTile({ article }: { article: NewsArticle }) {
  return (
    <a className="article-tile" href={article.url} target="_blank" rel="noopener noreferrer">
      <ArticleImage article={article} className="tile-image" />
      <span className="tile-text">
        <span className="tile-title">{article.title}</span>
        <span className="tile-source small">
          {publisherName(article)} · {formatDate(article.publishedAt)}
        </span>
        {article.summary && <span className="tile-summary small">{article.summary}</span>}
      </span>
    </a>
  );
}

/** A compact article row with a small thumbnail. */
function ArticleRow({ article, dim = false }: { article: NewsArticle; dim?: boolean }) {
  return (
    <a className={`article-row${dim ? ' dim' : ''}`} href={article.url} target="_blank" rel="noopener noreferrer">
      <ArticleImage article={article} className="row-image" />
      <span className="row-text">
        <span className="row-title">{article.title}</span>
        <span className="small muted">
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
    <div className="company-header" aria-busy="true">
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
    <div className="theme-card">
      <div className="skeleton line" style={{ width: '35%' }} />
      <div className="skeleton line" style={{ width: '60%', height: 14 }} />
      <LinesSkeleton lines={2} />
      <div className="tile-skeleton">
        <div className="skeleton tile-image" />
        <div style={{ flex: 1 }}>
          <LinesSkeleton lines={3} />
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
