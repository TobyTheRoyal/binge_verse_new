import mongoose, { type ClientSession, type Model } from "mongoose";
import { z } from "zod";
import {
  EpisodeProgress,
  Library,
  LibraryEntry,
  Rating,
  WatchlistItem,
  WatchProgress,
} from "../db/models.js";

// Only portable, user-owned data. TasteProfile is derived again from the restored history.
const title = "tmdbId title posterPath releaseDate voteAverage createdAt updatedAt";
const media = title + " mediaType";
function section<T extends { userId: string }>(name: string, model: Model<T>, fields: string) {
  return {
    name,
    fields,
    read: (userId: string, session: ClientSession | null) =>
      model
        .find({ userId })
        .select(fields + " -_id")
        .session(session)
        .lean(),
    exists: (userId: string, session: ClientSession) => model.exists({ userId }).session(session),
    insert: (userId: string, rows: Record<string, unknown>[], session: ClientSession) =>
      model.insertMany(
        rows.map((row) => ({ ...row, userId })),
        { session, ordered: true },
      ),
  };
}
const sections = [
  section("ratings", Rating, media + " rating seasonNumber seasonAirDate"),
  section("watchlist", WatchlistItem, media),
  section("progress", WatchProgress, media + " status totalEpisodes watchedAt lastActivityAt"),
  section(
    "episodes",
    EpisodeProgress,
    title + " seasonNumber episodeNumber episodeTitle airDate runtime stillPath watchedAt",
  ),
  section("library", Library, "providers lists accent"),
  section("entries", LibraryEntry, "tmdbId mediaType title posterPath lists note review hidden"),
];
const format = "bingeverse-library-v1";
const archiveSchema = z.strictObject({
  format: z.literal(format),
  exportedAt: z.iso.datetime(),
  data: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

async function snapshot(userId: string, session: ClientSession | null) {
  const data: Record<string, unknown[]> = {};
  for (const { name, read } of sections) {
    data[name] = await read(userId, session);
  }
  return { format, exportedAt: new Date().toISOString(), data };
}

export function exportLibrary(userId: string, consistent: boolean) {
  if (userId.startsWith("demo:")) throw new Error("Personal account required");
  // Atlas supports snapshot transactions. Local development may use a standalone mongod.
  return consistent
    ? mongoose.connection.transaction((session) => snapshot(userId, session), {
        readConcern: { level: "snapshot" },
      })
    : snapshot(userId, null);
}

export async function restoreLibrary(userId: string, input: unknown) {
  const { data } = archiveSchema.parse(input);
  if (userId.startsWith("demo:") || Object.keys(data).length !== sections.length)
    throw new Error("Invalid archive or account");
  for (const { name, fields } of sections) {
    const allowed = new Set(fields.split(" "));
    if (
      !Object.hasOwn(data, name) ||
      data[name].some((row) => Object.keys(row).some((key) => !allowed.has(key)))
    )
      throw new Error("Invalid section");
  }
  // No merging or overwriting. A late validation or uniqueness error rolls back every section.
  await mongoose.connection.transaction(async (session) => {
    for (const { exists } of sections) {
      if (await exists(userId, session)) throw new Error("Target is not empty");
    }
    for (const { name, insert } of sections) {
      if (data[name].length) await insert(userId, data[name], session);
    }
  });
  return Object.fromEntries(sections.map(({ name }) => [name, data[name].length]));
}
