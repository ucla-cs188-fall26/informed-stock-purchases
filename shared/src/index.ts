export * from './companies';

/** Response from GET /company/:ticker */
export interface CompanyInfo {
  ticker: string;
  name: string;
  summary: string;
  /** Where the summary came from, shown in the hover card. */
  source: string;
}

export interface ApiError {
  error: string;
}

/** A news article about a controversy involving a company. */
export interface ControversyArticle {
  title: string;
  description: string | null;
  /** Empty when the article has no public link (e.g. demo content). */
  url: string;
  source: string;
  /** ISO 8601 timestamp. */
  publishedAt: string;
}

/** Response from GET /company/:ticker/controversies */
export interface ControversiesResponse {
  ticker: string;
  name: string;
  articles: ControversyArticle[];
}

/** Messages sent from the content script to the background service worker. */
export type ExtensionMessage =
  | { type: 'LOOKUP_COMPANY'; ticker: string }
  | { type: 'LOOKUP_CONTROVERSIES'; ticker: string };

export type LookupResult =
  | { ok: true; data: CompanyInfo }
  | { ok: false; error: string };

export type ControversiesResult =
  | { ok: true; articles: ControversyArticle[] }
  | { ok: false; error: string };
