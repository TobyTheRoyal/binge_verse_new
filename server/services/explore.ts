import { tmdb } from "./metadata.js";
import { loadFacts } from "./facts.js";
import { mediaKey, sagas, moods, audiences } from "../../shared/discovery.js";
import { PublicError } from "../errors.js";
import { WATCH_REGION } from "../../shared/catalog.js";
import type { TonightFilter } from "../../shared/api.generated.js";
import type { TmdbMedia, TmdbPage } from "./tmdb-types.js";
import { validProviders } from "./library.js";

export async function directory(query: string) {
  const term = query.trim();
  if (term.length < 2 || term.length > 100)
    throw new PublicError("Bitte 2 bis 100 Zeichen eingeben.");
  const search = async (kind: string) => {
    const data = await tmdb<{
      results: {
        id: number;
        name: string;
        profile_path?: string;
        poster_path?: string;
        adult?: boolean;
      }[];
    }>("/search/" + kind, { query: term, include_adult: false });
    return data.results
      .filter((p) => !p.adult && p.name)
      .slice(0, 12)
      .map((p) => ({ id: p.id, name: p.name, image: p.profile_path ?? p.poster_path ?? null }));
  };
  const [people, collections] = await Promise.all([search("person"), search("collection")]);
  return { people, collections };
}
export async function showcase(kind: string, id: string) {
  const saga = sagas.find((s) => s.id === id);
  if (kind === "collection" && saga) {
    const facts = await loadFacts(
      saga.parts.map((tmdbId) => ({ mediaType: "movie" as const, tmdbId })),
    );
    const items = saga.parts.flatMap((tmdbId) => {
      const raw = facts.get(mediaKey("movie", tmdbId));
      return raw
        ? [{ ...raw, genre_ids: raw.genres?.map((g) => g.id), media_type: "movie" as const }]
        : [];
    });
    return {
      name: saga.name,
      image: items[0]?.poster_path ?? null,
      description: "Kuratierte Filmauswahl in empfohlener Handlungsreihenfolge.",
      items,
      partial: items.length < saga.parts.length,
    };
  }
  if (!/^\d{1,10}$/.test(id)) throw new PublicError("Ungültige ID.");
  if (kind === "collection") {
    const data = await tmdb<{
      name: string;
      overview: string;
      poster_path?: string;
      parts: TmdbMedia[];
    }>("/collection/" + id);
    return {
      name: data.name,
      image: data.poster_path ?? null,
      description: data.overview ?? "",
      items: data.parts
        .filter((m) => !m.adult)
        .map((m) => ({ ...m, media_type: "movie" as const })),
      partial: false,
    };
  }
  if (kind !== "person") throw new PublicError("Unbekannte Ansicht.");
  type Credit = TmdbMedia & { job?: string };
  const p = await tmdb<{
    name: string;
    biography?: string;
    profile_path?: string;
    combined_credits: { cast: Credit[]; crew: Credit[] };
  }>("/person/" + id, { append_to_response: "combined_credits" });
  const entries = [
    ...p.combined_credits.cast,
    ...p.combined_credits.crew.filter((c) =>
      ["Director", "Creator", "Co-Director"].includes(c.job ?? ""),
    ),
  ];
  const items = [
    ...new Map(
      entries
        .filter((c) => !c.adult && (c.media_type === "movie" || c.media_type === "tv"))
        .map((c) => [mediaKey(c.media_type!, c.id), c]),
    ).values(),
  ];
  return {
    name: p.name,
    description: p.biography ?? "",
    image: p.profile_path ?? null,
    items,
    partial: false,
  };
}
export async function tonightCandidates(filter: TonightFilter) {
  if (
    !Object.hasOwn(moods, filter.mood) ||
    !Object.hasOwn(audiences, filter.audience) ||
    filter.minutes < 1 ||
    filter.minutes > 600 ||
    filter.minimum < 0 ||
    filter.minimum > 100
  )
    throw new PublicError("Ungültige Auswahl.");
  const providers = validProviders(filter.providers);
  const media = filter.media ?? "movie";
  const genre = {
    any: "",
    suspense: media === "tv" ? "9648|10759|80" : "53|9648|28",
    funny: "35",
    emotional: media === "tv" ? "18|10766" : "18|10749",
    dark: media === "tv" ? "80|9648" : "27|80|53",
  }[filter.mood];
  const params = {
    include_adult: false,
    [media === "tv" ? "first_air_date.lte" : "primary_release_date.lte"]: new Date()
      .toISOString()
      .slice(0, 10),
    "with_runtime.gte": media === "tv" ? undefined : 1,
    "with_runtime.lte": media === "tv" ? undefined : filter.minutes,
    with_genres: filter.audience === "family" ? "10751" : genre || undefined,
    watch_region: providers.length ? WATCH_REGION : undefined,
    with_watch_providers: providers.join("|"),
    with_watch_monetization_types: providers.length ? "flatrate" : undefined,
  };
  const batches = await Promise.all(
    [1, 2, 3].map((page) => tmdb<TmdbPage>("/discover/" + media, { ...params, page })),
  );
  return [
    ...new Map(
      batches
        .flatMap((b) => b.results)
        .filter(
          (m) =>
            !m.adult &&
            m.poster_path &&
            (filter.audience !== "family" || m.genre_ids?.includes(10751)) &&
            (!genre || genre.split("|").some((id) => m.genre_ids?.includes(Number(id)))),
        )
        .map((m) => [m.id, m]),
    ).values(),
  ];
}
