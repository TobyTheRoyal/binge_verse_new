import type { Activity, YearReview, RatingEntry } from "../../shared/api.generated.js";
import type { MediaType } from "../../shared/catalog.js";
import { mediaKey, sagasFor } from "../../shared/discovery.js";
import { EpisodeProgress, WatchProgress } from "../db/models.js";
import { boundedMap, loadFacts } from "./facts.js";
import type { TmdbSeason } from "./tmdb-types.js";
import { tmdb } from "./metadata.js";
import { franchisesFor } from "./match-explanation.js";
const dayFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Vienna",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const date = (time: Date | number) => dayFormat.format(time);
const yearOf = (time: Date | number) => Number(date(time).slice(0, 4));
type Counter = Map<string, { name: string; ratings: number[]; count: number }>;
function add(map: Counter, id: string, name: string, rating?: number) {
  const value = map.get(id) ?? { name, ratings: [], count: 0 };
  value.count++;
  if (rating != null) value.ratings.push(rating);
  map.set(id, value);
}
function sorted(map: Counter) {
  return [...map]
    .map(([id, { name, count, ratings }]) => ({
      id,
      name,
      count,
      average: ratings.length
        ? Number((ratings.reduce((sum, n) => sum + n, 0) / ratings.length).toFixed(1))
        : 0,
    }))
    .sort((a, b) => b.count - a.count || b.average - a.average);
}
export function universes(id: number, media: MediaType, raw: Parameters<typeof franchisesFor>[0]) {
  const names = new Map<string, string>();
  const memberships = sagasFor(media, id);
  for (const saga of memberships) names.set(saga.id, saga.name);
  for (const name of franchisesFor(raw))
    if (!memberships.some((s) => s.brand === name)) names.set("brand-" + name, name);
  if (raw.belongs_to_collection && !names.size)
    names.set(String(raw.belongs_to_collection.id), raw.belongs_to_collection.name);
  return names;
}
// Older progress records may lack runtime. Fetch each missing season once,
// and only use an exact episode number, never a series-wide average.
export async function watchedEpisodes(userId: string) {
  const episodes = await EpisodeProgress.find({ userId })
    .select("tmdbId runtime watchedAt seasonNumber episodeNumber")
    .lean();
  const missing = episodes.filter((e) => !e.runtime);
  const seasons = new Map(missing.map((e) => [e.tmdbId + "/" + e.seasonNumber, e]));
  const minutes = new Map<string, number>();
  await boundedMap([...seasons], async ([key, e]) => {
    const season = await tmdb<TmdbSeason>("/tv/" + e.tmdbId + "/season/" + e.seasonNumber).catch(
      () => null,
    );
    for (const ep of season?.episodes ?? [])
      if (ep.runtime && ep.runtime > 0) minutes.set(key + "/" + ep.episode_number, ep.runtime);
  });
  for (const ep of missing)
    ep.runtime = minutes.get(ep.tmdbId + "/" + ep.seasonNumber + "/" + ep.episodeNumber) ?? null;
  return episodes;
}
export async function buildReview(
  userId: string,
  ratings: RatingEntry[],
  year?: number | null,
): Promise<YearReview> {
  const [completed, episodes] = await Promise.all([
    WatchProgress.find({ userId, status: "COMPLETED" }).lean(),
    watchedEpisodes(userId),
  ]);
  const facts = await loadFacts([
    ...ratings,
    ...completed,
    ...episodes.map((item) => ({ tmdbId: item.tmdbId, mediaType: "tv" as const })),
  ]);
  const years = new Set([yearOf(Date.now())]);
  const days = new Map<string, Activity>();
  const actors: Counter = new Map(),
    franchises: Counter = new Map();
  const trends = new Map<number, { genres: Counter; values: number[] }>();
  const seen = new Set<string>();
  const active = (time: Date | number) => {
    const y = yearOf(time);
    years.add(y);
    return !year || year === y;
  };
  function day(time: Date | number) {
    const key = date(time);
    const entry = days.get(key) ?? { date: key, movies: 0, episodes: 0, ratings: 0, minutes: 0 };
    days.set(key, entry);
    return entry;
  }
  let missingRuntimes = 0;
  for (const movie of completed) {
    const time = movie.watchedAt ?? movie.lastActivityAt;
    if (!active(time)) continue;
    const key = mediaKey(movie.mediaType, movie.tmdbId);
    seen.add(key);
    if (movie.mediaType !== "movie") continue;
    const log = day(time);
    log.movies++;
    const minutes = facts.get(key)?.runtime;
    if (minutes && minutes > 0) log.minutes += minutes;
    else missingRuntimes++;
  }
  for (const episode of episodes) {
    if (!active(episode.watchedAt)) continue;
    seen.add(mediaKey("tv", episode.tmdbId));
    const log = day(episode.watchedAt);
    log.episodes++;
    if (episode.runtime && episode.runtime > 0) log.minutes += episode.runtime;
    else missingRuntimes++;
  }
  const seasonShows = new Set(ratings.filter((r) => r.seasonNumber != null).map((r) => r.tmdbId));
  const events = ratings.filter(
    (r) => r.mediaType === "movie" || r.seasonNumber != null || !seasonShows.has(r.tmdbId),
  );
  const selected: RatingEntry[] = [];
  const buckets = new Map<number, number>();
  const periodsSeen = new Set<string>();
  for (const r of events) {
    const y = yearOf(r.ratedAt);
    const key = mediaKey(r.mediaType, r.tmdbId);
    const trend = trends.get(y) ?? { genres: new Map(), values: [] as number[] };
    trend.values.push(r.rating);
    if (!periodsSeen.has(y + key)) {
      for (const g of facts.get(key)?.genres ?? [])
        add(trend.genres, String(g.id), g.name, r.rating);
      periodsSeen.add(y + key);
    }
    trends.set(y, trend);
    if (!active(r.ratedAt)) continue;
    selected.push(r);
    day(r.ratedAt).ratings++;
    buckets.set(r.rating, (buckets.get(r.rating) ?? 0) + 1);
  }
  const unique = new Map<string, RatingEntry[]>();
  for (const r of selected) {
    const k = mediaKey(r.mediaType, r.tmdbId);
    const group = unique.get(k) ?? [];
    group.push(r);
    unique.set(k, group);
  }
  const titles = [...unique.values()]
    .map((group) => ({
      ...group[0],
      seasonNumber: null,
      seasonAirDate: null,
      rating: Number((group.reduce((sum, r) => sum + r.rating, 0) / group.length).toFixed(1)),
    }))
    .sort((a, b) => b.rating - a.rating);
  const values = new Map(titles.map((r) => [mediaKey(r.mediaType, r.tmdbId), r.rating]));
  for (const r of titles) {
    const key = mediaKey(r.mediaType, r.tmdbId);
    seen.add(key);
    const raw = facts.get(key);
    if (raw)
      for (const [id, name] of universes(r.tmdbId, r.mediaType, raw))
        add(franchises, id, name, r.rating);
  }
  for (const key of seen) {
    const cast = facts.get(key)?.credits?.cast ?? [];
    for (const [id, name] of new Map(cast.map((p) => [String(p.id), p.name])))
      add(actors, id, name, values.get(key));
  }
  const activity = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    years: [...years].sort((a, b) => b - a),
    days: activity,
    minutes: activity.reduce((s, d) => s + d.minutes, 0),
    missingRuntimes,
    topMovies: titles.filter((r) => r.mediaType === "movie").slice(0, 10),
    topSeries: titles.filter((r) => r.mediaType === "tv").slice(0, 10),
    seasons: selected.filter((r) => r.seasonNumber != null).sort((a, b) => b.rating - a.rating),
    distribution: [...buckets]
      .sort(([a], [b]) => a - b)
      .map(([rating, count]) => ({ rating, count })),
    actors: sorted(actors).slice(0, 10),
    universes: sorted(franchises).sort((a, b) => b.average - a.average || b.count - a.count),
    periods: [...trends]
      .sort(([a], [b]) => b - a)
      .map(([year, { genres, values }]) => ({
        year,
        count: values.length,
        average: Number((values.reduce((s, v) => s + v, 0) / values.length).toFixed(1)),
        genres: sorted(genres)
          .slice(0, 3)
          .map((g) => g.name),
      })),
  };
}
