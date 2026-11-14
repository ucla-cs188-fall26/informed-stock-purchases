import type { ControversiesResult, ExtensionMessage, LookupResult } from '@isp/shared';

export function lookupCompany(ticker: string): Promise<LookupResult> {
  const message: ExtensionMessage = { type: 'LOOKUP_COMPANY', ticker };
  return browser.runtime.sendMessage(message);
}

export function lookupControversies(ticker: string): Promise<ControversiesResult> {
  const message: ExtensionMessage = { type: 'LOOKUP_CONTROVERSIES', ticker };
  return browser.runtime.sendMessage(message);
}
