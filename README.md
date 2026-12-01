# tih-tumblr-prs

RSS → Telegram

A serverless worker that runs on GitHub Actions every hour. It reads the
RSS feed at `RSS_FEED_URL` and posts each new item to a Telegram channel:

- the item's `media:content` images as a gallery (album), and
- a caption on it with the item's `title` linked to its `link`.

## How it works

1. `.github/workflows/rss.yml` runs hourly (at minute 17) and on manual
   *Run workflow*.
2. `src/index.ts` fetches the feed and reads the last posted `pubDate` from
   `state/last-pubdate.txt`.
3. Every item with a newer `pubDate` is posted, oldest first. On the first
   run (no state file), every item in the feed is posted.
4. After each item is sent, its `pubDate` is written to the state file; the
   workflow then commits that file back to the branch (`[skip ci]`). The
   commit step runs even if posting fails part-way, so items already sent
   aren't posted again.

Telegram calls per item: no images → `sendMessage`; 1 image → `sendPhoto`;
2+ images → `sendMediaGroup` (albums of up to 10; caption on the first
image).

## Setup

In the repo's **Settings → Secrets and variables → Actions**:

| Kind     | Name             | Value                                  |
| -------- | ---------------- | -------------------------------------- |
| Secret   | `TELEGRAM_TOKEN` | bot token from [@BotFather](https://t.me/BotFather) |
| Variable | `RSS_FEED_URL`   | URL of the RSS feed to read (required) |
| Variable | `TELEGRAM_CHAT`  | optional, defaults to the chat ID in `src/index.ts` |

The bot must be an admin of the channel. Never commit the token.

## Local run

Requires Node 22.18+ (runs TypeScript directly, no build step).

```
npm install
RSS_FEED_URL=... DRY_RUN=1 npm start           # print what would be posted
RSS_FEED_URL=... TELEGRAM_TOKEN=... npm start  # actually post, updates state/
npm run typecheck
npm run lint
```

Env vars: `RSS_FEED_URL` (required), `TELEGRAM_TOKEN` (required unless
`DRY_RUN=1`), `TELEGRAM_CHAT`, `DRY_RUN`.

## Gotchas

- GitHub only runs `schedule` triggers, and only shows the *Run workflow*
  button, for workflows on the **default branch** — this must be merged
  into `main` before it runs at all.
- Scheduled runs can start several minutes late, and GitHub disables them
  after 60 days without repo activity (the state commits count as activity).
- To re-post from a given point, edit or delete `state/last-pubdate.txt`.
