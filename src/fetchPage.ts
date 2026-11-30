export interface FetchedPage {
  /** The URL after following all redirects. */
  finalUrl: string;
  html: string;
}

/**
 * Prefix the target URL is appended to (URL-encoded) before fetching.
 * - `npm run dev`: the Vite dev server's built-in `/__fetch` proxy.
 * - Production: set `VITE_FETCH_PROXY` at build time to a CORS proxy that
 *   follows redirects and returns the final URL in an `X-Final-Url` header
 *   (exposed via `Access-Control-Expose-Headers`). Unset = fetch directly,
 *   which only works for targets that send permissive CORS headers.
 */
const FETCH_PROXY: string =
  import.meta.env.VITE_FETCH_PROXY ?? (import.meta.env.DEV ? '/__fetch?url=' : '');

/**
 * Fetches `url`, following redirects, and returns the final resolved URL
 * alongside the response body.
 */
export async function fetchFinalPage(url: string): Promise<FetchedPage> {
  const requestUrl = FETCH_PROXY ? `${FETCH_PROXY}${encodeURIComponent(url)}` : url;
  const response = await fetch(requestUrl, { redirect: 'follow' });

  if (!response.ok) {
    throw new Error(`Failed to fetch page: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const finalUrl = FETCH_PROXY ? (response.headers.get('X-Final-Url') ?? url) : response.url;
  return { finalUrl, html };
}
