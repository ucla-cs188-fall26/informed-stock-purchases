// Finnhub REST client. Free plan: 60 calls/minute. Data is for personal use only (see Finnhub's terms),
// so this must be replaced or licensed before a public release.
const BASE_URL = 'https://finnhub.io/api/v1';
const TIMEOUT_MS = 10_000;

export class FinnhubError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'FinnhubError';
  }
  get rateLimited() {
    return this.status === 429;
  }
}

export const isFinnhubConfigured = () => Boolean(process.env.FINNHUB_API_KEY);

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const token = process.env.FINNHUB_API_KEY;
  if (!token) throw new FinnhubError('FINNHUB_API_KEY is not set');

  const url = `${BASE_URL}${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, {
    headers: { 'X-Finnhub-Token': token },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new FinnhubError(`Finnhub ${path} returned ${res.status}`, res.status);
  return (await res.json()) as T;
}

/** GET /stock/profile2. Returns an empty object for unknown symbols. */
export interface FinnhubProfile {
  name?: string;
  exchange?: string;
  finnhubIndustry?: string;
  logo?: string;
  /** In millions of the listing currency. */
  marketCapitalization?: number;
  currency?: string;
  weburl?: string;
}

export const getProfile = (symbol: string) => get<FinnhubProfile>('/stock/profile2', { symbol });

/** GET /quote. All fields are 0 or null for unknown symbols. */
export interface FinnhubQuote {
  /** Current price. */
  c: number;
  /** Change from the previous close. */
  d: number | null;
  /** Percent change from the previous close. */
  dp: number | null;
}

export const getQuote = (symbol: string) => get<FinnhubQuote>('/quote', { symbol });

/** GET /company-news. North American companies only, up to one year back. */
export interface FinnhubNewsItem {
  id: number;
  /** Unix time in seconds. */
  datetime: number;
  headline: string;
  summary: string;
  source: string;
  url: string;
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export function getCompanyNews(symbol: string, days: number) {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return get<FinnhubNewsItem[]>('/company-news', { symbol, from: isoDate(from), to: isoDate(to) });
}
