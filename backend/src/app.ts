import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { COMPANIES, type ApiError, type CompanyInfo, type NewsArticle, type NewsDigest } from '@isp/shared';
import { HOUR, MINUTE, TtlCache } from './cache.js';
import { COMPANY_SUMMARIES } from './data/companySummaries.js';
import {
  FinnhubError,
  getCompanyNews,
  getMetrics,
  getProfile,
  getQuote,
  isFinnhubConfigured,
  type FinnhubMetrics,
  type FinnhubProfile,
  type FinnhubQuote,
} from './finnhub.js';
import { getLinkPreview } from './linkPreview.js';
import {
  MAX_ARTICLES,
  NEWS_LOOKBACK_DAYS,
  analyzeNews,
  fallbackInsight,
  truncate,
  type PriceFacts,
} from './newsDigest.js';

export const app = new Hono();

// Only the extension calls this API. Tighten the origin to the extension ID before release.
app.use('*', cors({ origin: (origin) => (origin?.startsWith('chrome-extension://') ? origin : null) }));

app.get('/health', (c) => c.json({ ok: true }));

// The backend is called only for companies the user hovers, and results are cached per ticker.
const profileCache = new TtlCache<FinnhubProfile>('profiles');
const quoteCache = new TtlCache<FinnhubQuote>('quotes');
const metricsCache = new TtlCache<FinnhubMetrics>('metrics');
// Bump the table name whenever NewsDigest changes shape, so old cached rows are ignored.
const newsCache = new TtlCache<NewsDigest>('news-v4');
const PROFILE_TTL = 12 * HOUR;
const METRICS_TTL = 12 * HOUR;
const QUOTE_TTL = 5 * MINUTE;
const NEWS_TTL = 12 * HOUR;
// When the AI analysis fails, cache the fact-only fallback briefly so it is retried soon.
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
    optional('profile', () => loadProfile(ticker)),
    optional('quote', () => loadQuote(ticker)),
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

const loadProfile = (ticker: string) => profileCache.get(ticker, () => getProfile(ticker), () => PROFILE_TTL);
const loadQuote = (ticker: string) => quoteCache.get(ticker, () => getQuote(ticker), () => QUOTE_TTL);
const loadMetrics = (ticker: string) => metricsCache.get(ticker, () => getMetrics(ticker), () => METRICS_TTL);

async function loadPriceFacts(ticker: string): Promise<PriceFacts> {
  const [quote, metrics, profile] = await Promise.all([
    optional('quote', () => loadQuote(ticker)),
    optional('metrics', () => loadMetrics(ticker)),
    optional('profile', () => loadProfile(ticker)),
  ]);
  const facts: PriceFacts = {
    change5Day: metrics?.['5DayPriceReturnDaily'],
    changeMonth: metrics?.monthToDatePriceReturnDaily,
    change13Week: metrics?.['13WeekPriceReturnDaily'],
    change52Week: metrics?.['52WeekPriceReturnDaily'],
    high52Week: metrics?.['52WeekHigh'],
    low52Week: metrics?.['52WeekLow'],
    beta: metrics?.beta,
    industry: profile?.finnhubIndustry || undefined,
  };
  // Finnhub returns 0 for symbols it does not know.
  if (quote && quote.c > 0) {
    facts.price = quote.c;
    facts.priceTime = quote.t ? new Date(quote.t * 1000).toISOString() : undefined;
    facts.changeToday = quote.dp ?? undefined;
  }
  return facts;
}

/** Fills in header images and site logos from the article pages. Themes share these objects. */
async function addLinkPreviews(articles: NewsArticle[]) {
  const CONCURRENCY = 6;
  let next = 0;
  const worker = async () => {
    while (next < articles.length) {
      const article = articles[next++];
      const preview = await getLinkPreview(article.url);
      article.imageUrl ??= preview.imageUrl;
      article.siteName = preview.siteName;
      article.siteIconUrl = preview.siteIconUrl;
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // A page image shared by several articles is a site logo or placeholder, not a header photo.
  const uses = new Map<string, number>();
  for (const a of articles) if (a.imageUrl) uses.set(a.imageUrl, (uses.get(a.imageUrl) ?? 0) + 1);
  for (const a of articles) if (a.imageUrl && (uses.get(a.imageUrl) ?? 0) > 1) a.imageUrl = undefined;
}

async function buildNewsDigest(ticker: string, name: string): Promise<NewsDigest> {
  const [raw, facts] = await Promise.all([getCompanyNews(ticker, NEWS_LOOKBACK_DAYS), loadPriceFacts(ticker)]);

  // Some sources attach the same generic image (such as a site logo) to every article. Drop those.
  const imageUses = new Map<string, number>();
  for (const item of raw) if (item.image) imageUses.set(item.image, (imageUses.get(item.image) ?? 0) + 1);
  const isRealImage = (url: string) => url !== '' && imageUses.get(url) === 1;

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
      imageUrl: isRealImage(item.image) ? item.image : undefined,
    }));

  const base = {
    ticker,
    name,
    articles,
    price: {
      price: facts.price,
      changePercentToday: facts.changeToday,
      changePercent5Day: facts.change5Day,
      changePercentMonth: facts.changeMonth,
    },
    generatedAt: new Date().toISOString(),
  };
  // Without news the AI cannot explain a move, so it is not called.
  if (articles.length === 0) return { ...base, insight: null, themes: [] };

  // Link previews load while the AI works, so they add little waiting time.
  const [analysis] = await Promise.all([
    optional('news-ai', () => analyzeNews(name, ticker, articles, facts)),
    addLinkPreviews(articles),
  ]);
  if (!analysis) return { ...base, insight: fallbackInsight(name, facts), themes: [] };
  return { ...base, insight: analysis.insight, themes: analysis.themes };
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
      (d) => (d.insight === null || d.insight.aiGenerated ? NEWS_TTL : NEWS_FALLBACK_TTL),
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
