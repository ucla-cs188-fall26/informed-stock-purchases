import type { ApiError, CompanyInfo, ExtensionMessage, LookupResult, NewsDigest, NewsResult } from '@isp/shared';
import { BACKEND_URL } from '@/lib/config';

// Short, because the company response includes the stock price. The backend caches news for 12 hours.
const COMPANY_CACHE_TTL_MS = 5 * 60 * 1000;
const UNREACHABLE = 'Could not reach the backend. Is it running?';

async function getJson<T>(path: string): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${BACKEND_URL}${path}`);
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as ApiError | null;
      return { ok: false, error: body?.error ?? `Backend returned ${res.status}` };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
}

// The service worker can stop at any time, so cache in storage instead of memory.
async function fetchCompany(ticker: string): Promise<LookupResult> {
  const key = `company:${ticker}`;
  const cached = (await browser.storage.local.get(key))[key] as
    | { at: number; data: CompanyInfo }
    | undefined;
  if (cached && Date.now() - cached.at < COMPANY_CACHE_TTL_MS) return { ok: true, data: cached.data };

  const result = await getJson<CompanyInfo>(`/company/${encodeURIComponent(ticker)}`);
  if (result.ok) await browser.storage.local.set({ [key]: { at: Date.now(), data: result.data } });
  return result;
}

const fetchNews = (ticker: string): Promise<NewsResult> =>
  getJson<NewsDigest>(`/company/${encodeURIComponent(ticker)}/news`);

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === 'LOOKUP_COMPANY') {
      fetchCompany(message.ticker).then(sendResponse);
      return true; // keep the channel open for the async response
    }
    if (message.type === 'LOOKUP_NEWS') {
      fetchNews(message.ticker).then(sendResponse);
      return true;
    }
  });
});
