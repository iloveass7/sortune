/**
 * Minimal bounded-concurrency runner — no new dependency needed for what
 * amounts to a for-loop with a cap. Used to fetch/update several artists in
 * parallel during sync without opening more DB/Spotify connections at once
 * than a free-tier connection pool (Neon/Upstash) comfortably handles.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
