/**
 * Demo mode serves data recorded from the real APIs (lib/demo) instead of calling the backend,
 * so the extension works without API keys or a server. It is on by default in demo builds
 * (`npm run build:demo`) and can be switched in the extension's options page.
 */
const DEMO_KEY = 'demoMode';
export const DEMO_BY_DEFAULT = import.meta.env.MODE === 'demo';

export async function isDemoMode(): Promise<boolean> {
  try {
    const value = (await browser.storage.local.get(DEMO_KEY))[DEMO_KEY];
    return typeof value === 'boolean' ? value : DEMO_BY_DEFAULT;
  } catch {
    return DEMO_BY_DEFAULT;
  }
}

export function setDemoMode(on: boolean) {
  return browser.storage.local.set({ [DEMO_KEY]: on });
}
