/**
 * Link previews for news articles: the header image (og:image), site name, and site icon,
 * read from the article page's <head>, the same metadata chat apps use for link previews.
 *
 * DEMO SCOPE (see CLAUDE.md, "Link previews"): we read only <head> metadata, never article text,
 * and never send page content to the AI. We respect robots.txt, identify ourselves honestly, read
 * at most MAX_BYTES per page, and do not copy or store images (the extension shows the publisher's URL).
 * Re-check the legal side before any public release.
 */
import { HOUR, TtlCache } from './cache.js';

const USER_AGENT_TOKEN = 'InformedStockPurchasesPreview';
const USER_AGENT = `${USER_AGENT_TOKEN}/0.1 (link previews for a personal demo)`;
const TIMEOUT_MS = 4_000;
const MAX_BYTES = 256 * 1024;
const MAX_REDIRECTS = 4;

/** Hosts whose terms forbid automated access. Add any we learn about. */
const DENYLIST = new Set<string>([]);

export interface LinkPreview {
  /** The publisher URL after redirects. */
  finalUrl?: string;
  imageUrl?: string;
  siteName?: string;
  siteIconUrl?: string;
}

const previewCache = new TtlCache<LinkPreview>('link-previews');
const robotsCache = new TtlCache<RobotsRules | null>('robots');
const PREVIEW_TTL = 7 * 24 * HOUR;
const ROBOTS_TTL = 24 * HOUR;

export function getLinkPreview(articleUrl: string): Promise<LinkPreview> {
  return previewCache.get(articleUrl, () => loadPreview(articleUrl).catch(() => ({})), (p) => (p.finalUrl ? PREVIEW_TTL : HOUR));
}

async function loadPreview(articleUrl: string): Promise<LinkPreview> {
  let url = new URL(articleUrl);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return {};
    // Finnhub's own redirect links are part of its API, so they are not a publisher page.
    const isFinnhubLink = url.hostname === 'finnhub.io';
    if (!isFinnhubLink) {
      if (DENYLIST.has(url.hostname)) return { finalUrl: url.href, siteIconUrl: defaultIcon(url) };
      if (!(await isAllowed(url))) return { finalUrl: url.href, siteIconUrl: defaultIcon(url) };
    }

    const res = await fetch(url, {
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) {
      await res.body?.cancel();
      return { finalUrl: url.href, siteIconUrl: defaultIcon(url) };
    }
    const head = await readHead(res);
    return { finalUrl: url.href, ...parseHead(head, url) };
  }
  return {};
}

/** Reads the response only until </head> or MAX_BYTES, whichever comes first. */
async function readHead(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let html = '';
  let bytes = 0;
  while (bytes < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    html += decoder.decode(value, { stream: true });
    const end = html.search(/<\/head>/i);
    if (end !== -1) {
      html = html.slice(0, end);
      break;
    }
  }
  await reader.cancel().catch(() => {});
  return html;
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? '');
  }
  return attrs;
}

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x2F;/gi, '/');
}

function toHttpUrl(value: string | undefined, base: URL): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim(), base);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function parseHead(html: string, pageUrl: URL): Omit<LinkPreview, 'finalUrl'> {
  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    const key = (a.property ?? a.name ?? '').toLowerCase();
    if (key && a.content && !(key in meta)) meta[key] = a.content;
  }

  // Prefer a large touch icon, then any icon, then /favicon.ico.
  let touchIcon: string | undefined;
  let icon: string | undefined;
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = parseAttributes(m[0]);
    const rel = (a.rel ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('apple-touch-icon')) touchIcon ??= a.href;
    else if (rel.includes('icon')) icon ??= a.href;
  }

  return {
    imageUrl: toHttpUrl(meta['og:image'] ?? meta['og:image:url'] ?? meta['twitter:image'], pageUrl),
    siteName: meta['og:site_name']?.trim() || undefined,
    siteIconUrl: toHttpUrl(touchIcon ?? icon, pageUrl) ?? defaultIcon(pageUrl),
  };
}

const defaultIcon = (url: URL) => `${url.origin}/favicon.ico`;

// ---------- robots.txt ----------

interface RobotsRules {
  allow: string[];
  disallow: string[];
}

async function isAllowed(url: URL): Promise<boolean> {
  const rules = await robotsCache.get(url.origin, () => loadRobots(url.origin), () => ROBOTS_TTL);
  if (rules === null) return false;
  return matchRobots(rules, url.pathname + url.search);
}

/** Returns null when robots.txt can't be read for a server reason, so we stay out to be safe. */
async function loadRobots(origin: string): Promise<RobotsRules | null> {
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 400 && res.status < 500) return { allow: [], disallow: [] }; // no robots.txt: allowed
    if (!res.ok) return null;
    return parseRobots(await res.text());
  } catch {
    return null;
  }
}

/** Rules from the group for our user agent, or the `*` group when there is none. */
export function parseRobots(text: string): RobotsRules {
  const groups: { agents: string[]; rules: RobotsRules }[] = [];
  let current: { agents: string[]; rules: RobotsRules } | undefined;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === 'user-agent') {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: { allow: [], disallow: [] } };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === 'allow' && value) current.rules.allow.push(value);
    if (field === 'disallow' && value) current.rules.disallow.push(value);
  }
  const token = USER_AGENT_TOKEN.toLowerCase();
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  return {
    allow: chosen.flatMap((g) => g.rules.allow),
    disallow: chosen.flatMap((g) => g.rules.disallow),
  };
}

/** Longest matching rule wins; Allow wins ties. Supports `*` and a trailing `$`. */
export function matchRobots(rules: RobotsRules, path: string): boolean {
  const longest = (patterns: string[]) =>
    patterns.reduce((best, p) => (robotsPatternMatches(p, path) ? Math.max(best, p.length) : best), -1);
  const allow = longest(rules.allow);
  const disallow = longest(rules.disallow);
  return disallow === -1 || allow >= disallow;
}

function robotsPatternMatches(pattern: string, path: string) {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = new RegExp(`^${body.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}${anchored ? '$' : ''}`);
  return regex.test(path);
}
