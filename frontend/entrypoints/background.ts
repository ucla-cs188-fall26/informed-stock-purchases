import type { ApiError, CompanyInfo, ExtensionMessage, LookupResult, NewsDigest, NewsResult } from '@isp/shared';
import { BACKEND_URL } from '@/lib/config';
import { getDemoCompany, getDemoNews } from '@/lib/demo';
import { isDemoMode } from '@/lib/settings';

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

// Demo mode answers from recorded data. The pauses mimic live loading, so the skeletons and
// "Analyzing…" state are visible in demos.
const DEMO_COMPANY_DELAY_MS = 300;
const DEMO_NEWS_DELAY_MS = 1200;
const DEMO_MISSING = 'No recorded demo data for this company. Turn off demo mode in the extension options to use live data.';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function lookupCompany(ticker: string): Promise<LookupResult> {
  if (!(await isDemoMode())) return fetchCompany(ticker);
  await sleep(DEMO_COMPANY_DELAY_MS);
  const data = getDemoCompany(ticker);
  return data ? { ok: true, data } : { ok: false, error: DEMO_MISSING };
}

async function lookupNews(ticker: string): Promise<NewsResult> {
  if (!(await isDemoMode())) return fetchNews(ticker);
  await sleep(DEMO_NEWS_DELAY_MS);
  const data = getDemoNews(ticker);
  return data ? { ok: true, data } : { ok: false, error: DEMO_MISSING };
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === 'LOOKUP_COMPANY') {
      lookupCompany(message.ticker).then(sendResponse);
      return true; // keep the channel open for the async response
    }
    if (message.type === 'LOOKUP_NEWS') {
      lookupNews(message.ticker).then(sendResponse);
      return true;
    }
  });
});
