/**
 * Records real company data, news, and AI analysis for every supported company into
 * frontend/lib/demo/demoData.json, so the extension's demo mode works without API keys or a backend.
 *
 * Run: npm run record:demo (needs FINNHUB_API_KEY and ANTHROPIC_API_KEY in backend/.env).
 * Calls are spaced out to stay under Finnhub's free limit of 60 calls per minute.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPANIES, type CompanyInfo, type NewsDigest } from '@isp/shared';
import { app } from '../src/app.js';

const OUT = fileURLToPath(new URL('../../frontend/lib/demo/demoData.json', import.meta.url));
// Each company uses about 4 Finnhub calls (profile, quote, metrics, news): 15 companies per minute at most.
const MS_PER_COMPANY = 4_500;
const RATE_LIMIT_WAIT_MS = 65_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await app.request(path);
  return { status: res.status, body: (await res.json()) as T };
}

const companies: Record<string, { company: CompanyInfo; news: NewsDigest }> = {};
const problems: string[] = [];

for (const [i, { ticker }] of COMPANIES.entries()) {
  const started = Date.now();
  const path = `/company/${encodeURIComponent(ticker)}`;
  let company = await getJson<CompanyInfo>(path);
  let news = await getJson<NewsDigest>(`${path}/news`);
  if (news.status === 503 || !company.body.quote) {
    console.log(`  ${ticker}: rate limited, waiting a minute and retrying`);
    await sleep(RATE_LIMIT_WAIT_MS);
    company = await getJson<CompanyInfo>(path);
    news = await getJson<NewsDigest>(`${path}/news`);
  }

  if (company.status !== 200 || news.status !== 200) {
    problems.push(`${ticker}: company ${company.status}, news ${news.status}`);
  } else {
    companies[ticker] = { company: company.body, news: news.body };
    if (!company.body.quote) problems.push(`${ticker}: no quote`);
    if (news.body.insight && !news.body.insight.aiGenerated) problems.push(`${ticker}: AI analysis fell back to facts only`);
  }
  const n = news.body;
  console.log(
    `[${i + 1}/${COMPANIES.length}] ${ticker}: ${n.articles?.length ?? 0} articles, ${n.themes?.length ?? 0} themes, ` +
      `${n.articles?.filter((a) => a.imageUrl).length ?? 0} images`,
  );
  await sleep(Math.max(0, MS_PER_COMPANY - (Date.now() - started)));
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify({ recordedAt: new Date().toISOString(), companies }, null, 1)}\n`);
console.log(`\nWrote ${Object.keys(companies).length} companies to ${OUT}`);
if (problems.length) console.log(`Check these:\n- ${problems.join('\n- ')}`);
