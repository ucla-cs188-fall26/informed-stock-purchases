import type { ExtensionMessage, LookupResult, NewsResult } from '@isp/shared';

export function lookupCompany(ticker: string): Promise<LookupResult> {
  const message: ExtensionMessage = { type: 'LOOKUP_COMPANY', ticker };
  return browser.runtime.sendMessage(message);
}

export function lookupNews(ticker: string): Promise<NewsResult> {
  const message: ExtensionMessage = { type: 'LOOKUP_NEWS', ticker };
  return browser.runtime.sendMessage(message);
}
