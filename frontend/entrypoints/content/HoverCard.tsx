import { useEffect, useState } from 'react';
import type { CompanyInfo, LookupResult, NewsArticle, NewsDigest, NewsResult } from '@isp/shared';
import { ENTRIES } from '@/lib/dictionary';
import { lookupCompany, lookupNews } from '@/lib/messaging';
import { useHover } from './hoverStore';

const CARD_WIDTH = 340;
const CARD_HEIGHT_ESTIMATE = 360;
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
          <>
            <div className="title">{entry.label}</div>
            <p>{entry.definition}</p>
          </>
        ) : (
          <CompanyBody ticker={entry.ticker} label={entry.label} />
        )}
        <div className="disclaimer">For informational purposes only. Not investment advice.</div>
      </div>
    </div>
  );
}

// ---------- Company ----------

type Tab = 'overview' | 'controversies';

function CompanyBody({ ticker, label }: { ticker: string; label: string }) {
  const [result, setResult] = useState<LookupResult | null>(null);
  const [tab, setTab] = useState<Tab>('overview');

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setTab('overview');
    lookupCompany(ticker)
      .then((r) => !cancelled && setResult(r))
      .catch(() => !cancelled && setResult({ ok: false, error: 'Could not load company data' }));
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
      {tab === 'overview' && <OverviewTab result={result} />}
      {/* Mounted only when opened, so news and the AI summary are fetched only on demand. */}
      {tab === 'controversies' && <NewsTab ticker={ticker} />}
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

function OverviewTab({ result }: { result: LookupResult | null }) {
  if (!result) return <LinesSkeleton lines={4} />;
  if (!result.ok) return <p className="error">{result.error}</p>;
  const info = result.data;
  return (
    <div className="overview">
      <p>{info.summary}</p>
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

function NewsTab({ ticker }: { ticker: string }) {
  const [result, setResult] = useState<NewsResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    lookupNews(ticker)
      .then((r) => !cancelled && setResult(r))
      .catch(() => !cancelled && setResult({ ok: false, error: 'Could not load news' }));
    return () => {
      cancelled = true;
    };
  }, [ticker]);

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
