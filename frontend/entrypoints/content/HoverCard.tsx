
import { useEffect, useState } from 'react';
import type { LookupResult } from '@isp/shared';
import { ENTRIES } from '@/lib/dictionary';
import { lookupCompany, lookupControversies } from '@/lib/messaging';
import type { ControversyArticle } from '@/lib/messaging';
import { useHover } from './hoverStore';

const CARD_WIDTH = 320;
const GAP = 8;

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
  const showAbove = rect.bottom + 240 > window.innerHeight && rect.top > 240;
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

function CompanyBody({ ticker, label }: { ticker: string; label: string }) {
  const [result, setResult] = useState<LookupResult | null>(null);
  const [activeTab, setActiveTab] = useState<'background' | 'controversies'>('background');
  const [articles, setArticles] = useState<ControversyArticle[]>([]);
  const [articlesLoading, setArticlesLoading] = useState(false);
  const [articlesError, setArticlesError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setActiveTab('background');
    setArticles([]);
    setArticlesError(null);

    lookupCompany(ticker).then((r) => !cancelled && setResult(r));

    return () => {
      cancelled = true;
    };
  }, [ticker]);

  useEffect(() => {
    if (activeTab !== 'controversies') return;

    let cancelled = false;
    setArticlesLoading(true);
    setArticlesError(null);

    lookupControversies(ticker)
      .then((response) => {
        if (cancelled) return;
        if (!response.ok) {
          setArticlesError(response.error);
          return;
        }
        setArticles(response.articles);
      })
      .catch((error) => {
        if (!cancelled) setArticlesError(error instanceof Error ? error.message : 'Failed to load controversies');
      })
      .finally(() => {
        if (!cancelled) setArticlesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ticker, activeTab]);

  return (
    <>
      <div className="title">
        {result?.ok ? result.data.name : label} <span className="ticker">{ticker}</span>
      </div>
      <div className="company-tabs">
        <button className={activeTab === 'background' ? 'active' : ''} onClick={() => setActiveTab('background')}>
          Background
        </button>
        <button className={activeTab === 'controversies' ? 'active' : ''} onClick={() => setActiveTab('controversies')}>
          Controversies
        </button>
      </div>
      {activeTab === 'background' && (
        <>
          {!result && <p className="muted">Loading…</p>}
          {result && !result.ok && <p className="error">{result.error}</p>}
          {result?.ok && (
            <>
              <p>{result.data.summary}</p>
              <div className="muted small">Source: {result.data.source}</div>
            </>
          )}
        </>
      )}
      {activeTab === 'controversies' && (
        <div className="controversies">
          {articlesLoading && <p className="muted">Loading controversies…</p>}
          {articlesError && <p className="error">{articlesError}</p>}
          {!articlesLoading && !articlesError && articles.length === 0 && (
            <p className="muted">No controversy articles available.</p>
          )}
          {!articlesLoading && !articlesError && articles.map((article, index) => (
            <div className="controversy-item" key={index}>
              <div className="controversy-title">
                {article.url ? (
                  <a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a>
                ) : (
                  article.title
                )}
              </div>
              {article.description && <p>{article.description}</p>}
              <div className="muted small">{article.source}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
