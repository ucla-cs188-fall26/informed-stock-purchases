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
  /** Set in demo mode: when this recorded data was captured (ISO 8601). */
  demoRecordedAt?: string;
}

export interface ApiError {
  error: string;
}

/** A recent news article about a company. */
export interface NewsArticle {
  title: string;
  /** The provider's short summary (not scraped article text), possibly truncated. */
  summary: string | null;
  url: string;
  source: string;
  /** ISO 8601 timestamp. */
  publishedAt: string;
  /** Header image from the publisher (og:image), if any. */
  imageUrl?: string;
  /** Publisher name from the article page (og:site_name), when it differs from or refines `source`. */
  siteName?: string;
  /** Publisher logo or favicon, shown when there is no header image. */
  siteIconUrl?: string;
}

/** How positive or negative a news theme is for the company. AI estimate. */
export type Sentiment = 'very_negative' | 'negative' | 'neutral' | 'positive' | 'very_positive';
/** How big a news theme could be for the business or for how investors see it. AI estimate. */
export type Impact = 'low' | 'medium' | 'high';
/** How likely a news theme is connected to the recent price move. AI estimate. */
export type PriceLink = 'likely' | 'possible' | 'unlikely';

/** A group of related articles, with AI estimates. Themes are sorted by priceLink, then impact. */
export interface NewsTheme {
  title: string;
  summary: string;
  /** One neutral sentence on why investors may care. May be empty. */
  whyItMatters: string;
  sentiment: Sentiment;
  impact: Impact;
  priceLink: PriceLink;
  /** Lawsuits, regulation, recalls, and similar. */
  controversy: boolean;
  /** The articles the theme is based on, newest first. Links always come from the provider, never from the AI. */
  sources: NewsArticle[];
}

/** Price facts the analysis was based on. Missing fields were unavailable. */
export interface PriceContext {
  price?: number;
  changePercentToday?: number;
  changePercent5Day?: number;
  changePercentMonth?: number;
}

/**
 * A short read on what is behind the price move. Always present when there is news.
 * Never contains advice or price predictions.
 */
export interface MoveInsight {
  /** One sentence for "Why it's moving". */
  headline: string;
  /** One or two sentences: a neutral way for a beginner to look at the situation. */
  perspective: string;
  /** False when the AI was unavailable and the text was built from the price facts. */
  aiGenerated: boolean;
}

/** Response from GET /company/:ticker/news */
export interface NewsDigest {
  ticker: string;
  name: string;
  /** Null only when there is no recent news (the AI is not called then). */
  insight: MoveInsight | null;
  /** Empty when there is no news or the AI was unavailable; show `articles` instead. */
  themes: NewsTheme[];
  /** The articles given to the AI, newest first. */
  articles: NewsArticle[];
  price: PriceContext;
  /** ISO 8601 timestamp of the analysis. */
  generatedAt: string;
  /** Set in demo mode: when this recorded data was captured (ISO 8601). */
  demoRecordedAt?: string;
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
