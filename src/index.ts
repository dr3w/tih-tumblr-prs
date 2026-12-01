import { fetchFeed } from './feed.ts';
import { readLastPubDate, writeLastPubDate } from './state.ts';
import { SEND_DELAY_MS, delay, planPost, sendPost } from './telegram.ts';

const DEFAULT_CHAT = '-1001961349073';

async function main(): Promise<void> {
  const dryRun = process.env.DRY_RUN === '1' || process.env.DRY_RUN === 'true';
  const feedUrl = process.env.RSS_FEED_URL ?? '';
  const chatId = process.env.TELEGRAM_CHAT || DEFAULT_CHAT;
  const token = process.env.TELEGRAM_TOKEN ?? '';

  if (!feedUrl) {
    throw new Error('RSS_FEED_URL is not set');
  }
  if (!token && !dryRun) {
    throw new Error('TELEGRAM_TOKEN is not set');
  }

  const lastPubDate = await readLastPubDate();
  const lastTimestamp = lastPubDate ? Date.parse(lastPubDate) : Number.NEGATIVE_INFINITY;
  if (Number.isNaN(lastTimestamp)) {
    throw new Error(`Stored pubDate is not a valid date: ${lastPubDate}`);
  }

  const items = await fetchFeed(feedUrl);
  const fresh = items.filter((item) => item.timestamp > lastTimestamp).sort((a, b) => a.timestamp - b.timestamp);

  console.log(
    `Feed has ${items.length} items; last posted: ${lastPubDate ?? '(none — first run, posting everything)'}; new: ${fresh.length}`,
  );

  for (const [index, item] of fresh.entries()) {
    if (index > 0) await delay(dryRun ? 0 : SEND_DELAY_MS);

    if (dryRun) {
      const calls = planPost(chatId, item);
      console.log(`[dry run] ${item.pubDate} | ${item.title} | ${item.images.length} image(s) -> ${calls.map((c) => c.method).join(', ')}`);
      continue;
    }

    await sendPost({ token, chatId }, item);
    // Save after every item so a failure later in the run doesn't re-post it.
    await writeLastPubDate(item.pubDate);
    console.log(`Posted: ${item.pubDate} | ${item.title} (${item.images.length} image(s))`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
