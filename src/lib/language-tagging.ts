/**
 * how_it_works.md §4: Spotify has no language field, so we infer one from
 * genre strings (e.g. "bangla pop" -> Bangla, "modern bollywood" -> Hindi).
 * This was previously undocumented-but-unimplemented — sync never called
 * anything like this, so every artist stayed untagged forever and the
 * language breakdown / language-based rules had nothing to match against.
 *
 * Keyword match is intentionally simple and cheap: genre strings from
 * Spotify are short, lowercase, hyphenless tags ("bangla pop", "desi hip
 * hop", "modern bollywood", "uk drill"), so substring matching against a
 * curated keyword list covers the common cases well. Manual override in
 * the UI always wins over this (language_source stays 'auto' vs 'manual').
 */

const LANGUAGE_KEYWORDS: Array<{ language: string; keywords: string[] }> = [
  { language: "bangla", keywords: ["bangla", "bengali"] },
  {
    language: "hindi",
    keywords: ["hindi", "bollywood", "desi", "indian pop", "filmi"],
  },
  { language: "punjabi", keywords: ["punjabi", "bhangra"] },
  { language: "tamil", keywords: ["tamil", "kollywood"] },
  { language: "telugu", keywords: ["telugu", "tollywood"] },
  { language: "urdu", keywords: ["urdu", "pakistani"] },
  { language: "korean", keywords: ["k-pop", "korean", "kpop"] },
  { language: "japanese", keywords: ["j-pop", "japanese", "jpop", "j-rock"] },
  { language: "spanish", keywords: ["latin", "reggaeton", "spanish", "musica mexicana"] },
  { language: "french", keywords: ["french", "chanson"] },
  { language: "arabic", keywords: ["arabic", "khaleeji"] },
  { language: "english", keywords: ["english"] },
];

export function suggestLanguageFromGenres(genres: string[]): string | null {
  if (!genres?.length) return null;
  const normalized = genres.map((g) => g.toLowerCase());

  for (const { language, keywords } of LANGUAGE_KEYWORDS) {
    if (normalized.some((genre) => keywords.some((kw) => genre.includes(kw)))) {
      return language;
    }
  }

  return null;
}

/**
 * how_it_works.md §4 step 5: if Spotify's genres are empty/too generic,
 * fall back to Last.fm's artist tags before asking the user to tag
 * manually. Free API, no key required for artist.getTopTags via the
 * public REST endpoint when a key is configured.
 */
export async function getLastfmTags(artistName: string): Promise<string[]> {
  const apiKey = process.env.LASTFM_API_KEY;
  if (!apiKey) return [];

  try {
    const params = new URLSearchParams({
      method: "artist.gettoptags",
      artist: artistName,
      api_key: apiKey,
      format: "json",
      autocorrect: "1",
    });
    const res = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`);
    if (!res.ok) return [];
    const data = await res.json();
    const tags = data?.toptags?.tag;
    if (!Array.isArray(tags)) return [];
    return tags.slice(0, 10).map((t: { name: string }) => t.name.toLowerCase());
  } catch {
    return [];
  }
}
