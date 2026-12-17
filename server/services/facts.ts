import { WATCH_REGION } from "../../shared/catalog.js";
import type { MediaType } from "../../shared/catalog.js";
import { mediaKey } from "../../shared/discovery.js";
import mongoose from "mongoose";
import { TitleFacts } from "../db/models.js";
import { config } from "../config.js";
import { tmdb } from "./metadata.js";
import type { TmdbDetails } from "./tmdb-types.js";

type Ref = { mediaType: MediaType; tmdbId: number };
export async function boundedMap<T, R>(values: T[], run: (value: T) => Promise<R>, limit = 5) {
  const output: R[] = [];
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, async () => {
      while (index < values.length) {
        const i = index++;
        output[i] = await run(values[i]);
      }
    }),
  );
  return output;
}
const pending = new Map<string, Promise<TmdbDetails>>();
async function refresh(key: string, item: Ref) {
  const raw = await tmdb<TmdbDetails>("/" + item.mediaType + "/" + item.tmdbId, {
    append_to_response: "credits,keywords,watch/providers",
  });
  const facts: TmdbDetails = {
    id: raw.id,
    title: raw.title,
    name: raw.name,
    poster_path: raw.poster_path,
    backdrop_path: raw.backdrop_path,
    release_date: raw.release_date,
    first_air_date: raw.first_air_date,
    genres: raw.genres,
    overview: raw.overview,
    vote_average: raw.vote_average,
    vote_count: raw.vote_count,
    popularity: raw.popularity,
    runtime: raw.runtime,
    belongs_to_collection: raw.belongs_to_collection,
    production_companies: raw.production_companies,
    created_by: raw.created_by,
    keywords: raw.keywords,
    tagline: raw.tagline,
    "watch/providers": {
      results: {
        [WATCH_REGION]: { flatrate: raw["watch/providers"]?.results?.[WATCH_REGION]?.flatrate },
      },
    },
    credits: {
      cast: raw.credits?.cast?.slice(0, 12),
      crew: raw.credits?.crew?.filter((p) => p.job === "Director"),
    },
  };
  if (mongoose.connection.readyState === 1)
    await TitleFacts.updateOne(
      { key },
      { $set: { key, facts, fetchedAt: new Date() } },
      { upsert: true },
    ).catch(() => undefined);
  return facts;
}
export async function loadFacts(items: Ref[]) {
  const prefix = "v2:" + WATCH_REGION + ":" + config.TMDB_LANGUAGE + ":";
  const refs = new Map(items.map((item) => [mediaKey(item.mediaType, item.tmdbId), item]));
  const stored =
    mongoose.connection.readyState !== 1
      ? []
      : await TitleFacts.find({ key: { $in: [...refs.keys()].map((k) => prefix + k) } }).lean();
  const known = new Map(stored.map((doc) => [doc.key, doc]));
  const result = new Map<string, TmdbDetails>();
  await boundedMap([...refs], async ([key, item]) => {
    const full = prefix + key;
    const cached = known.get(full);
    if (cached) result.set(key, cached.facts as TmdbDetails);
    if (cached && Date.now() - cached.fetchedAt.getTime() < 7 * 86400000) return;
    let task = pending.get(full);
    if (!task) {
      task = refresh(full, item).finally(() => pending.delete(full));
      pending.set(full, task);
    }
    try {
      result.set(key, await task);
    } catch {
      /* Prefer stale public data to discarding the user's history. */
    }
  });
  return result;
}
