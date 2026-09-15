/**
 * Shared rule-matching logic.
 *
 * Previously this logic only lived inline inside sync.ts's
 * `runAutoSortRules`, and it only ever ran against *newly*-liked tracks
 * from that sync batch. Creating a rule never touched songs you'd already
 * liked, so "rules don't work on old songs" was a real bug, not a
 * misunderstanding — the code to apply a rule retroactively simply didn't
 * exist. Pulling the matching logic out here means both the live-sync path
 * (new likes) and the rule-creation backfill path (existing likes) use the
 * exact same rule -> boolean function, so they can't silently disagree.
 *
 * This also adds a third rule type, "year", on top of the original
 * "language" / "genre" ones — e.g. "everything before 2000" or "the 90s".
 */

export type YearRuleOp = "before" | "after" | "between" | "decade";

export type YearRuleValue = {
  op: YearRuleOp;
  year: number;
  yearTo?: number; // only used for "between"
};

const YEAR_OPS: YearRuleOp[] = ["before", "after", "between", "decade"];

/**
 * Year rules store their value as a small JSON blob in the same
 * `tagValue` string column language/genre rules use, e.g.
 * `{"op":"before","year":2000}`. Keeping it JSON (vs. inventing a custom
 * mini-syntax) means there's one obvious parse/format pair and no
 * hand-rolled string-splitting to get subtly wrong.
 */
export function parseYearTagValue(raw: string): YearRuleValue | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const { op, year, yearTo } = parsed as Record<string, unknown>;
    if (typeof op !== "string" || !YEAR_OPS.includes(op as YearRuleOp)) return null;
    if (typeof year !== "number" || !Number.isFinite(year)) return null;
    if (op === "between") {
      if (typeof yearTo !== "number" || !Number.isFinite(yearTo)) return null;
      return { op, year: Math.min(year, yearTo), yearTo: Math.max(year, yearTo) };
    }
    return { op: op as YearRuleOp, year };
  } catch {
    return null;
  }
}

export function formatYearTagValue(value: YearRuleValue): string {
  return JSON.stringify(value);
}

/** Human-readable label for the rules list, e.g. "before 2000", "the 1990s". */
export function describeYearRule(raw: string): string {
  const parsed = parseYearTagValue(raw);
  if (!parsed) return raw;
  switch (parsed.op) {
    case "before":
      return `before ${parsed.year}`;
    case "after":
      return `after ${parsed.year}`;
    case "decade":
      return `the ${parsed.year}s`;
    case "between":
      return `${parsed.year}–${parsed.yearTo}`;
  }
}

export function yearMatchesRule(year: number | null, rule: YearRuleValue): boolean {
  if (year === null) return false;
  switch (rule.op) {
    case "before":
      return year < rule.year;
    case "after":
      return year > rule.year;
    case "decade":
      return year >= rule.year && year < rule.year + 10;
    case "between":
      return year >= rule.year && year <= (rule.yearTo ?? rule.year);
  }
}

export function releaseYearFromDate(date: Date | string | null | undefined): number | null {
  if (!date) return null;
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return null;
  return d.getUTCFullYear();
}

export type RuleLike = { tagType: string; tagValue: string };
export type ArtistTagInfo = { languageTag: string | null; genres: unknown; lastfmTags?: unknown };

/**
 * The single source of truth for "does this track match this rule".
 * `artist` should be the track's primary artist (or null/undefined if
 * unknown); `releaseYear` should already be resolved from the track's
 * release date.
 */
export function ruleMatchesTrack(
  rule: RuleLike,
  artist: ArtistTagInfo | null | undefined,
  releaseYear: number | null,
): boolean {
  if (rule.tagType === "year") {
    const parsed = parseYearTagValue(rule.tagValue);
    if (!parsed) return false;
    return yearMatchesRule(releaseYear, parsed);
  }

  if (!artist) return false;

  if (rule.tagType === "language") {
    return (artist.languageTag ?? "").toLowerCase() === rule.tagValue.toLowerCase();
  }

  if (rule.tagType === "genre") {
    // Spotify's artist object stopped reliably including `genres` after
    // its February 2026 API changes, so `genres` is realistically empty
    // for most artists now — Last.fm tags (stored alongside genres when an
    // artist gets tagged) are checked too, or genre rules would silently
    // never match anything.
    const genres = Array.isArray(artist.genres) ? (artist.genres as string[]) : [];
    const lastfmTags = Array.isArray(artist.lastfmTags) ? (artist.lastfmTags as string[]) : [];
    const needle = rule.tagValue.toLowerCase();
    return [...genres, ...lastfmTags].some((g) => g.toLowerCase().includes(needle));
  }

  return false;
}