import { XMLParser } from 'fast-xml-parser';

export const DEFAULT_FEED_URL = 'https://feeds.feedburner.com/thisisnthappiness';

export interface FeedItem {
  title: string;
  link: string;
  /** Raw RFC 822 date string as it appears in the feed. */
  pubDate: string;
  /** Parsed pubDate, in ms since epoch. */
  timestamp: number;
  images: string[];
}

interface RawMediaContent {
  '@_url'?: string;
  '@_medium'?: string;
}

interface RawItem {
  title?: string | number;
  link?: string;
  pubDate?: string;
  'media:content'?: RawMediaContent[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  // Keep titles like "1984" as strings, and don't decode numbers in URLs.
  parseTagValue: false,
  isArray: (name) => name === 'item' || name === 'media:content',
});

export function parseFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const rawItems: RawItem[] = doc?.rss?.channel?.item ?? [];

  const items: FeedItem[] = [];
  for (const raw of rawItems) {
    const title = String(raw.title ?? '').trim();
    const link = String(raw.link ?? '').trim();
    const pubDate = String(raw.pubDate ?? '').trim();
    const timestamp = Date.parse(pubDate);

    if (!link || Number.isNaN(timestamp)) {
      console.warn(`Skipping item with missing link or bad pubDate: ${JSON.stringify(raw.title)}`);
      continue;
    }

    const images = [
      ...new Set(
        (raw['media:content'] ?? [])
          .filter((m) => (m['@_medium'] ?? 'image') === 'image' && m['@_url'])
          .map((m) => m['@_url'] as string),
      ),
    ];

    items.push({ title: title || link, link, pubDate, timestamp, images });
  }
  return items;
}

export async function fetchFeed(url: string): Promise<FeedItem[]> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'tih-rss-worker', Accept: 'application/rss+xml, application/xml' },
  });
  if (!response.ok) {
    throw new Error(`Feed fetch failed: ${response.status} ${response.statusText}`);
  }
  return parseFeed(await response.text());
}
