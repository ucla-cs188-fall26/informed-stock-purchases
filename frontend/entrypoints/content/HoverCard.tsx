import { useEffect, useState } from 'react';
import type { CompanyInfo, LookupResult, NewsArticle, NewsDigest, NewsResult } from '@isp/shared';
import { ENTRIES, TERM_CATEGORIES, TERM_DETAILS, type TermDetail } from '@/lib/dictionary';
import { lookupCompany, lookupNews } from '@/lib/messaging';
import { Icon } from './Icon';
import { useHover } from './hoverStore';

const CARD_WIDTH = 440;
const CARD_HEIGHT_ESTIMATE = 440;
const GAP = 8;
const MAX_SOURCE_LINKS = 3;

interface Props {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}

export function HoverCard({ onPointerEnter, onPointerLeave }: Props) {
  const hover = useHover();
  if (!hover) return null;
  const entry = ENTRIES.get(hover.id);
  if (!entry) return null;

  const { rect } = hover;
  const left = Math.min(Math.max(GAP, rect.left), window.innerWidth - CARD_WIDTH - GAP);
  const showAbove = rect.bottom + CARD_HEIGHT_ESTIMATE > window.innerHeight && rect.top > CARD_HEIGHT_ESTIMATE;
  const style: React.CSSProperties = showAbove
    ? { left, bottom: window.innerHeight - rect.top + GAP }
    : { left, top: rect.bottom + GAP };

  return (
    <div className="card" style={style} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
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

type Tab = 'overview' | 'controversies';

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
        <TabButton tab="controversies" active={tab} onSelect={setTab}>Controversies</TabButton>
      </div>
      {tab === 'overview' && <OverviewTab result={result} news={news} onOpenNews={() => setTab('controversies')} />}
      {tab === 'controversies' && <NewsTab result={news} />}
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

// ---------- News ----------

/** One line on the Overview tab that points to the news tab. Hidden when there is nothing to show. */
function NewsTeaser({ news, onOpen }: { news: NewsResult | null; onOpen: () => void }) {
  if (!news) {
    return (
      <div className="teaser" aria-busy="true">
        <div className="skeleton line" style={{ width: '70%', margin: 0 }} />
      </div>
    );
  }
  if (!news.ok || news.data.mode === 'none') return null;
  const { mode, themes } = news.data;
  const text =
    mode === 'controversies'
      ? `${themes.length} ${themes.length === 1 ? 'controversy' : 'controversies'} in recent news`
      : themes[0]
        ? `Latest: ${themes[0].title}`
        : 'See recent headlines';
  return (
    <button className={`teaser ${mode === 'controversies' ? 'warn' : ''}`} onClick={onOpen}>
      <Icon name={mode === 'controversies' ? 'alert' : 'news'} size={16} />
      <span className="teaser-text">{text}</span>
      <span aria-hidden="true">→</span>
    </button>
  );
}

function NewsTab({ result }: { result: NewsResult | null }) {
  if (!result) {
    return (
      <div className="news" aria-busy="true">
        <div className="muted small">Summarizing recent news…</div>
        <ThemeSkeleton />
        <ThemeSkeleton />
      </div>
    );
  }
  if (!result.ok) return <p className="error">{result.error}</p>;
  return <NewsDigestView digest={result.data} />;
}

function NewsDigestView({ digest }: { digest: NewsDigest }) {
  if (digest.mode === 'none') {
    return <p className="muted">No news about this company in the last 14 days.</p>;
  }

  const heading = digest.mode === 'controversies' ? 'Controversies in recent news' : 'No controversies found · Recent news';

  return (
    <div className="news">
      <div className="news-heading">
        <span>{heading}</span>
        {digest.aiGenerated && <span className="badge">AI summary</span>}
      </div>

      {digest.themes.length > 0 ? (
        digest.themes.map((theme, i) => (
          <div className="theme" key={i}>
            <div className="theme-title">{theme.title}</div>
            <p>{theme.summary}</p>
            <SourceLinks sources={theme.sources} />
          </div>
        ))
      ) : (
        <>
          <div className="muted small">AI summary unavailable. Latest headlines:</div>
          <ArticleList articles={digest.articles.slice(0, 5)} />
        </>
      )}

      {digest.themes.length > 0 && digest.articles.length > 0 && (
        <details className="all-headlines">
          <summary>All {digest.articles.length} headlines</summary>
          <ArticleList articles={digest.articles} />
        </details>
      )}

      {digest.aiGenerated && (
        <div className="muted small ai-note">
          Summarized by AI from the linked articles. It may contain errors. News via Finnhub.
        </div>
      )}
    </div>
  );
}

function SourceLinks({ sources }: { sources: NewsArticle[] }) {
  const shown = sources.slice(0, MAX_SOURCE_LINKS);
  const more = sources.length - shown.length;
  return (
    <div className="sources small">
      {shown.map((s, i) => (
        <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}>
          {s.source} · {formatDate(s.publishedAt)} ↗
        </a>
      ))}
      {more > 0 && <span className="muted">+{more} more</span>}
    </div>
  );
}

function ArticleList({ articles }: { articles: NewsArticle[] }) {
  return (
    <ul className="article-list">
      {articles.map((a, i) => (
        <li key={i}>
          <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a>
          <span className="muted small"> {a.source} · {formatDate(a.publishedAt)}</span>
        </li>
      ))}
    </ul>
  );
}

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
    <div className="theme">
      <div className="skeleton line" style={{ width: '50%', height: 13 }} />
      <LinesSkeleton lines={2} />
      <div className="skeleton line" style={{ width: '30%' }} />
    </div>
  );
}

// ---------- Formatting ----------

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

const formatUsd = (n: number) => usd.format(n);
const formatCompactUsd = (n: number) => compactUsd.format(n);
const formatSigned = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(2)}`;
const formatDate = (iso: string) => shortDate.format(new Date(iso));

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
