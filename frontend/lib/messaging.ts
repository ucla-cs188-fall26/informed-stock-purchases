import type { ExtensionMessage, LookupResult } from '@isp/shared';

export interface ControversyArticle {
  title: string;
  description: string | null;
  url: string;
  source: string;
  publishedAt: string;
}

export type ControversiesResult =
  | { ok: true; articles: ControversyArticle[] }
  | { ok: false; error: string };

export function lookupCompany(ticker: string): Promise<LookupResult> {
  const message: ExtensionMessage = { type: 'LOOKUP_COMPANY', ticker };
  return browser.runtime.sendMessage(message);
}

export function lookupControversies(ticker: string): Promise<ControversiesResult> {
  return browser.runtime.sendMessage({ type: 'LOOKUP_CONTROVERSIES', ticker });
}
