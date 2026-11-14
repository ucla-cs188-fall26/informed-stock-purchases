export * from './companies';

export interface Quote {
  price: number;
  change: number;
  changePercent: number;
}

/** Response from GET /company/:ticker */
export interface CompanyInfo {
  ticker: string;
  name: string;
  summary: string;
  /** Where the summary came from, shown in the hover card. */
  source: string;
  /** The fields below come from the market data provider and are missing when it is unavailable. */
  logoUrl?: string;
  industry?: string;
  exchange?: string;
  marketCapUsd?: number;
  website?: string;
  quote?: Quote;
}

export interface ApiError {
  error: string;
}

/** A recent news article about a company. */
export interface NewsArticle {
  title: string;
  summary: string | null;
  url: string;
  source: string;
  /** ISO 8601 timestamp. */
  publishedAt: string;
}

/** A group of related articles, summarized in a sentence or two. */
export interface NewsTheme {
  title: string;
  summary: string;
  /** The articles the summary is based on. Links always come from the provider, never from the AI. */
  sources: NewsArticle[];
}

/**
 * - `controversies`: the themes are about controversies (lawsuits, regulation, recalls, and so on).
 * - `recent_news`: no controversies were found, so the themes summarize recent news.
 * - `none`: there is no recent news.
 */
export type NewsDigestMode = 'controversies' | 'recent_news' | 'none';

/** Response from GET /company/:ticker/news */
export interface NewsDigest {
  ticker: string;
  name: string;
  mode: NewsDigestMode;
  /** Empty when the AI summary is unavailable; show `articles` instead. */
  themes: NewsTheme[];
  /** The articles given to the AI, newest first. */
  articles: NewsArticle[];
  aiGenerated: boolean;
  /** ISO 8601 timestamp. */
  generatedAt: string;
}

/** Messages sent from the content script to the background service worker. */
export type ExtensionMessage =
  | { type: 'LOOKUP_COMPANY'; ticker: string }
  | { type: 'LOOKUP_NEWS'; ticker: string };

export type LookupResult =
  | { ok: true; data: CompanyInfo }
  | { ok: false; error: string };

export type NewsResult =
  | { ok: true; data: NewsDigest }
  | { ok: false; error: string };
