import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * The pubDate of the newest item already posted. Committed back to the repo
 * by the workflow so it survives between runs.
 */
export const STATE_FILE = 'state/last-pubdate.txt';

/** Returns the stored pubDate string, or null if nothing has been posted yet. */
export async function readLastPubDate(file = STATE_FILE): Promise<string | null> {
  try {
    const value = (await readFile(file, 'utf8')).trim();
    return value || null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function writeLastPubDate(pubDate: string, file = STATE_FILE): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${pubDate}\n`, 'utf8');
}
