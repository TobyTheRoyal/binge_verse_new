import { Library, LibraryEntry, Rating, WatchProgress, WatchlistItem } from "../db/models.js";
import type { LibraryEdit, ImportRow, ImportResult } from "../../shared/api.generated.js";
import { accents } from "../../shared/discovery.js";
import { STREAMING_PROVIDERS } from "../../shared/catalog.js";
import { demoRecordFields } from "../demo/identity.js";
import { PublicError } from "../errors.js";
import { validateSavedMedia } from "../validation.js";
import { tmdb } from "./metadata.js";
import { boundedMap } from "./facts.js";
import type { TmdbMedia, TmdbPage } from "./tmdb-types.js";
import { invalidateSocialMatches } from "./social-match.js";

export function validProviders(ids: string[]) {
  if (ids.some((id) => !STREAMING_PROVIDERS.some((p) => p.id === id)))
    throw new PublicError("Unbekannter Anbieter.");
  return [...new Set(ids)];
}
export async function getLibrary(userId: string) {
  const [library, entries] = await Promise.all([
    Library.findOne({ userId }).lean(),
    LibraryEntry.find({ userId }).sort({ title: 1 }).lean(),
  ]);
  return {
    accent: library?.accent ?? "green",
    providers: library?.providers ?? [],
    lists: library?.lists ?? [],
    entries: entries.map((e) => ({ ...e, posterPath: e.posterPath ?? null })),
  };
}
export async function editLibrary(userId: string, input: LibraryEdit) {
  const base = { userId, ...demoRecordFields(userId) };
  if (input.item) {
    const { mediaType, tmdbId, title, posterPath } = validateSavedMedia({ ...input.item, userId });
    const match = { userId, mediaType, tmdbId };
    if ((input.note?.length ?? 0) > 4000 || (input.review?.length ?? 0) > 2000)
      throw new PublicError("Text zu lang.");
    const patch: Record<string, unknown> = { ...base, title, posterPath };
    if (input.lists) {
      const lib = await Library.findOne({ userId }).lean();
      if (input.lists.some((name) => !lib?.lists.includes(name)))
        throw new PublicError("Liste nicht gefunden.");
      patch.lists = [...new Set(input.lists)];
    }
    for (const key of ["hidden", "review", "note"] as const)
      if (input[key] != null) patch[key] = input[key];
    await LibraryEntry.updateOne(match, { $set: patch }, { upsert: true });
    await LibraryEntry.deleteOne({
      ...match,
      lists: { $size: 0 },
      note: "",
      review: "",
      hidden: false,
    });
  } else if (input.deleteList != null) {
    await Library.updateOne({ userId }, { $pull: { lists: input.deleteList } });
    await LibraryEntry.updateMany(
      { userId, lists: input.deleteList },
      { $pull: { lists: input.deleteList } },
    );
  } else {
    const patch: Record<string, unknown> = { ...base };
    if (input.providers) patch.providers = validProviders(input.providers);
    if (input.accent != null) {
      if (!Object.hasOwn(accents, input.accent)) throw new PublicError("Ungültige Farbe.");
      patch.accent = input.accent;
    }
    const name = input.addList?.trim();
    if (input.addList != null && (!name || name.length > 60))
      throw new PublicError("Ungültiger Listenname.");
    await Library.updateOne(
      { userId },
      { $set: patch, ...(name ? { $addToSet: { lists: name } } : {}) },
      { upsert: true },
    );
  }
  return getLibrary(userId);
}

async function resolveRow(row: ImportRow) {
  if (row.imdbId) {
    if (!/^tt\d{5,12}$/.test(row.imdbId)) return;
    const found = await tmdb<{ movie_results: TmdbMedia[]; tv_results: TmdbMedia[] }>(
      "/find/" + row.imdbId,
      { external_source: "imdb_id" },
    );
    if (found.movie_results?.length === 1)
      return { raw: found.movie_results[0], mediaType: "movie" as const };
    if (found.tv_results?.length === 1)
      return { raw: found.tv_results[0], mediaType: "tv" as const };
    return;
  }
  if (!row.year || !row.title.trim()) return;
  const response = await tmdb<TmdbPage>("/search/movie", {
    query: row.title,
    year: row.year,
    include_adult: false,
  });
  const matches = (response.results ?? []).filter(
    (m) =>
      [m.original_title, m.title].some(
        (t) => t?.trim().toLowerCase() === row.title.trim().toLowerCase(),
      ) && m.release_date?.slice(0, 4) === String(row.year),
  );
  if (matches.length === 1) return { raw: matches[0], mediaType: "movie" as const };
}

export async function importRatings(
  userId: string,
  rows: ImportRow[],
  preview: boolean,
): Promise<ImportResult[]> {
  if (rows.length > 25) throw new PublicError("Maximal 25 Titel pro Paket.");
  const resolved = await boundedMap(rows, async (row) => {
    try {
      return await resolveRow(row);
    } catch {
      return null;
    }
  });
  const results: ImportResult[] = [];
  const seen = new Set<string>();
  for (const [index, row] of rows.entries()) {
    const result = {
      title: row.title,
      matched: null as string | null,
      status: "Kein eindeutiger Treffer",
    };
    results.push(result);
    const match = resolved[index];
    if (match === null) result.status = "Metadaten nicht verfügbar";
    if (!match || match.raw.adult) continue;
    const { raw, mediaType } = match;
    const title = raw.title ?? raw.name ?? row.title;
    result.matched = title;
    if (row.rating < 0.5 || row.rating > 10 || !Number.isInteger(row.rating * 2)) {
      result.status = "Ungültige Bewertung";
      continue;
    }
    const filter = { userId, tmdbId: raw.id, mediaType };
    const key = mediaType + ":" + raw.id;
    if (seen.has(key) || (await Rating.exists(filter))) {
      result.status = "Bereits bewertet";
      continue;
    }
    const timestamp = row.date ? new Date(row.date + "T12:00:00Z") : new Date();
    if (
      !Number.isFinite(timestamp.getTime()) ||
      timestamp.getTime() > Date.now() + 86400000 ||
      (row.date && timestamp.toISOString().slice(0, 10) !== row.date)
    ) {
      result.status = "Ungültiges Datum";
      continue;
    }
    seen.add(key);
    if (preview) {
      result.status = "Bereit";
      continue;
    }
    const saved = {
      ...filter,
      ...demoRecordFields(userId),
      title,
      posterPath: raw.poster_path ?? null,
      releaseDate: raw.release_date ?? raw.first_air_date ?? null,
      voteAverage: raw.vote_average ?? 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const write = await Rating.updateOne(
      { ...filter, seasonNumber: null },
      { $setOnInsert: { ...saved, rating: row.rating, seasonNumber: null } },
      { upsert: true, timestamps: false },
    );
    if (!write.upsertedCount) {
      result.status = "Bereits bewertet";
      continue;
    }
    if (mediaType === "movie") {
      const prior = await WatchProgress.findOne(filter).select("watchedAt status").lean();
      if (prior?.status !== "COMPLETED")
        await WatchProgress.updateOne(
          filter,
          {
            $set: {
              ...saved,
              status: "COMPLETED",
              totalEpisodes: 1,
              lastActivityAt: timestamp,
              watchedAt: timestamp,
            },
          },
          { upsert: true, timestamps: false },
        );
      await WatchlistItem.deleteOne(filter);
    }
    result.status = "Importiert";
  }
  if (!preview) invalidateSocialMatches(userId);
  return results;
}
