import type { CompanyInfo, NewsDigest } from '@isp/shared';
// Recorded by `npm run record:demo` (backend/scripts/record-demo.ts). Images stay as publisher URLs.
import recording from './demoData.json';

interface DemoRecording {
  recordedAt: string;
  companies: Record<string, { company: CompanyInfo; news: NewsDigest }>;
}

const data = recording as unknown as DemoRecording;

export const DEMO_RECORDED_AT = data.recordedAt;
export const DEMO_TICKERS = Object.keys(data.companies);

export function getDemoCompany(ticker: string): CompanyInfo | undefined {
  const entry = data.companies[ticker];
  return entry && { ...entry.company, demoRecordedAt: data.recordedAt };
}

export function getDemoNews(ticker: string): NewsDigest | undefined {
  const entry = data.companies[ticker];
  return entry && { ...entry.news, demoRecordedAt: data.recordedAt };
}
