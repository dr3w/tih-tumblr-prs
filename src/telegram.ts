/**
 * Posts feed items to a Telegram channel via the Bot API.
 *
 * The bot token is a full credential: it comes from the TELEGRAM_TOKEN env
 * var (a GitHub Actions secret) and must never be committed or logged.
 */

const TELEGRAM_API_BASE = 'https://api.telegram.org';

// Telegram applies flood limits per chat; a short gap between sends avoids
// tripping them when posting several messages in a row.
export const SEND_DELAY_MS = 1500;

/** sendMediaGroup accepts 2–10 items per call. */
const MEDIA_GROUP_MAX = 10;

export interface TelegramTarget {
  token: string;
  /** Numeric chat id (e.g. -1001234567890) or @channelusername. */
  chatId: string;
}

export interface Post {
  title: string;
  link: string;
  images: string[];
}

interface TelegramErrorBody {
  ok: false;
  description?: string;
  parameters?: { retry_after?: number };
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildCaption(post: Pick<Post, 'title' | 'link'>): string {
  return `<a href="${escapeHtml(post.link)}">${escapeHtml(post.title)}</a>`;
}

async function callTelegramApi(token: string, method: string, body: Record<string, unknown>, retried = false): Promise<void> {
  // Never log the URL: it embeds the bot token.
  console.log(`Telegram ${method} → chat ${String(body.chat_id)}${retried ? ' (retry)' : ''}`);
  console.log(`${TELEGRAM_API_BASE}/bot<BOT_TOKEN>/${method}`);

  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`Telegram ${method} network error after ${Date.now() - startedAt}ms:`, err instanceof Error ? err.message : err);
    throw err;
  }

  console.log(`Telegram ${method} ← ${response.status} in ${Date.now() - startedAt}ms`);

  if (response.ok) return;

  const detail = await response.text();
  if (response.status === 429 && !retried) {
    let retryAfter = 5;
    try {
      retryAfter = (JSON.parse(detail) as TelegramErrorBody).parameters?.retry_after ?? retryAfter;
    } catch {
      // keep default
    }
    console.warn(`Telegram ${method} rate-limited, retrying in ${retryAfter}s`);
    await delay(retryAfter * 1000);
    return callTelegramApi(token, method, body, true);
  }
  throw new Error(`Telegram ${method} failed: ${response.status} ${detail}`);
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

/** A single Bot API call, described without sending it (used for dry runs too). */
export interface PlannedCall {
  method: 'sendMessage' | 'sendPhoto' | 'sendMediaGroup';
  body: Record<string, unknown>;
}

/**
 * Turns a post into Bot API calls: the images as a gallery (album) with the
 * title-link as caption on the first image. 0 images → plain text message;
 * 1 image → sendPhoto; 2+ → sendMediaGroup, split into albums of 10. A
 * leftover chunk of a single image is sent with sendPhoto, since albums need
 * at least 2 items.
 */
export function planPost(chatId: string, post: Post): PlannedCall[] {
  const caption = buildCaption(post);

  if (post.images.length === 0) {
    return [{ method: 'sendMessage', body: { chat_id: chatId, text: caption, parse_mode: 'HTML' } }];
  }

  return chunk(post.images, MEDIA_GROUP_MAX).map((group, groupIndex): PlannedCall => {
    const withCaption = groupIndex === 0 ? { caption, parse_mode: 'HTML' } : {};
    if (group.length === 1) {
      return { method: 'sendPhoto', body: { chat_id: chatId, photo: group[0], ...withCaption } };
    }
    return {
      method: 'sendMediaGroup',
      body: {
        chat_id: chatId,
        media: group.map((url, i) => ({ type: 'photo', media: url, ...(i === 0 ? withCaption : {}) })),
      },
    };
  });
}

export async function sendPost(target: TelegramTarget, post: Post): Promise<void> {
  const calls = planPost(target.chatId, post);
  for (const [index, call] of calls.entries()) {
    if (index > 0) await delay(SEND_DELAY_MS);
    await callTelegramApi(target.token, call.method, call.body);
  }
}
