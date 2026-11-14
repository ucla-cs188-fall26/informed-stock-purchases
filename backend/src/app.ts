import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { COMPANIES, type ApiError, type CompanyInfo, type NewsArticle, type NewsDigest } from '@isp/shared';
import { HOUR, MINUTE, TtlCache } from './cache.js';
import { COMPANY_SUMMARIES } from './data/companySummaries.js';
import {
  FinnhubError,
  getCompanyNews,
  getProfile,
  getQuote,
  isFinnhubConfigured,
  type FinnhubProfile,
  type FinnhubQuote,
} from './finnhub.js';
import { MAX_ARTICLES, NEWS_LOOKBACK_DAYS, summarizeNews, truncate } from './newsDigest.js';

export const app = new Hono();

// Only the extension calls this API. Tighten the origin to the extension ID before release.
app.use('*', cors({ origin: (origin) => (origin?.startsWith('chrome-extension://') ? origin : null) }));

app.get('/health', (c) => c.json({ ok: true }));

// The backend is called only for companies the user hovers, and results are cached per ticker.
const profileCache = new TtlCache<FinnhubProfile>('profiles');
const quoteCache = new TtlCache<FinnhubQuote>('quotes');
const newsCache = new TtlCache<NewsDigest>('news');
const PROFILE_TTL = 12 * HOUR;
const QUOTE_TTL = 5 * MINUTE;
const NEWS_TTL = 12 * HOUR;
// When the AI summary fails, cache the headline-only fallback briefly so it is retried soon.
const NEWS_FALLBACK_TTL = 10 * MINUTE;

const findCompany = (ticker: string) => COMPANIES.find((co) => co.ticker === ticker);

/** Finnhub uses long names such as "NASDAQ NMS - GLOBAL MARKET". */
function shortExchange(exchange: string) {
  if (/nasdaq/i.test(exchange)) return 'NASDAQ';
  if (/new york stock exchange|nyse/i.test(exchange)) return 'NYSE';
  return exchange;
}

/** Logs and swallows provider errors, so the card still shows what is available. */
async function optional<T>(label: string, load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch (error) {
    console.error(`[${label}]`, error instanceof Error ? error.message : error);
    return undefined;
  }
}

app.get('/company/:ticker', async (c) => {
  const ticker = c.req.param('ticker').toUpperCase();
  const company = findCompany(ticker);
  const summary = COMPANY_SUMMARIES[ticker];
  if (!company || !summary) return c.json<ApiError>({ error: `Unknown ticker: ${ticker}` }, 404);

  const info: CompanyInfo = { ticker, name: company.name, summary, source: 'Placeholder (hand-written)' };
  if (!isFinnhubConfigured()) return c.json(info);

  const [profile, quote] = await Promise.all([
    optional('profile', () => profileCache.get(ticker, () => getProfile(ticker), () => PROFILE_TTL)),
    optional('quote', () => quoteCache.get(ticker, () => getQuote(ticker), () => QUOTE_TTL)),
  ]);

  if (profile) {
    info.logoUrl = profile.logo || undefined;
    info.industry = profile.finnhubIndustry || undefined;
    info.exchange = profile.exchange ? shortExchange(profile.exchange) : undefined;
    info.website = profile.weburl || undefined;
    if (profile.marketCapitalization && profile.currency === 'USD') {
      info.marketCapUsd = profile.marketCapitalization * 1_000_000;
    }
  }
  // Finnhub returns 0 for symbols it does not know.
  if (quote && quote.c > 0 && quote.d !== null && quote.dp !== null) {
    info.quote = { price: quote.c, change: quote.d, changePercent: quote.dp };
  }
  return c.json(info);
});

async function buildNewsDigest(ticker: string, name: string): Promise<NewsDigest> {
  const raw = await getCompanyNews(ticker, NEWS_LOOKBACK_DAYS);

  const seen = new Set<string>();
  const articles: NewsArticle[] = raw
    .filter((item) => item.headline && item.url)
    .sort((a, b) => b.datetime - a.datetime)
    .filter((item) => {
      const key = item.headline.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_ARTICLES)
    .map((item) => ({
      title: item.headline.trim(),
      summary: item.summary ? truncate(item.summary) : null,
      url: item.url,
      source: item.source,
      publishedAt: new Date(item.datetime * 1000).toISOString(),
    }));

  const base = { ticker, name, articles, generatedAt: new Date().toISOString() };
  if (articles.length === 0) return { ...base, mode: 'none', themes: [], aiGenerated: false };

  const ai = await optional('news-ai', () => summarizeNews(name, ticker, articles));
  if (!ai) return { ...base, mode: 'recent_news', themes: [], aiGenerated: false };
  return { ...base, mode: ai.mode, themes: ai.themes, aiGenerated: true };
}

app.get('/company/:ticker/news', async (c) => {
  const ticker = c.req.param('ticker').toUpperCase();
  const company = findCompany(ticker);
  if (!company) return c.json<ApiError>({ error: `Unknown ticker: ${ticker}` }, 404);
  if (!isFinnhubConfigured()) return c.json<ApiError>({ error: 'News is not configured on the backend' }, 503);

  try {
    const digest = await newsCache.get(
      ticker,
      () => buildNewsDigest(ticker, company.name),
      (d) => (d.aiGenerated || d.mode === 'none' ? NEWS_TTL : NEWS_FALLBACK_TTL),
    );
    return c.json(digest);
  } catch (error) {
    console.error('[news]', error instanceof Error ? error.message : error);
    if (error instanceof FinnhubError && error.rateLimited) {
      return c.json<ApiError>({ error: 'Too many requests. Try again in a minute.' }, 503);
    }
    return c.json<ApiError>({ error: 'Failed to load news' }, 502);
  }
});
