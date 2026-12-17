import type { MatchExample, MatchFactor, MatchFactorKind } from "../../shared/api.generated.js";
import type { MediaType } from "../../shared/catalog.js";
import { DCU_NAME, sagasFor } from "../../shared/discovery.js";
import type { TmdbDetails } from "./tmdb-types.js";

// Only use explicit credits and tags. A superhero genre, title or a shared
// parent studio alone cannot distinguish Marvel, DC or unrelated productions.
export function franchisesFor(raw: TmdbDetails, mediaType?: MediaType) {
  const names = [
    ...(raw.production_companies ?? []),
    ...(raw.keywords?.keywords ?? []),
    ...(raw.keywords?.results ?? []),
  ].map(
    ({ name }) =>
      name
        ?.trim()
        .toLowerCase()
        .replace(/ \((?:mcu|dcu|dceu|dcau)\)$/, "") ?? "",
  );
  const franchises: string[] = [];
  const marvel =
    /^marvel (studios( animation)?|entertainment|television|animation|comics|enterprises|productions|knights|cinematic universe)$/;
  const dc =
    /^dc (studios|films|entertainment|comics|universe|extended universe|animated universe)$/;
  if (names.some((name) => marvel.test(name) || /^based on marvel comics?$/.test(name)))
    franchises.push("Marvel");
  if (names.some((name) => dc.test(name) || /^based on dc comics?$/.test(name)))
    franchises.push("DC");
  if (mediaType) {
    for (const saga of sagasFor(mediaType, raw.id)) {
      // Preserve the broader brand overlaps if no same-universe examples exist.
      if (saga.id === "dcu") franchises.unshift(saga.name);
      franchises.push(saga.brand ?? saga.name);
    }
  }
  return [...new Set(franchises)];
}

type Features = {
  franchises: string[];
  collectionId: number | null;
  actorIds: string[];
  directorIds: string[];
  genreIds: number[];
  storyIds: string[];
};

type Named = { id: string | number; name: string };
type Preference = { id: string; score: number };

export function matchEvidence(
  key: string,
  target: {
    franchises?: string[];
    collection?: Named | null;
    cast?: Named[];
    directors?: Named[];
    genres?: Named[];
    storyThemes?: Named[];
  },
  profile: {
    titleRatings: ReadonlyMap<string, MatchExample>;
    ratedTitleFeatures: Record<string, Features>;
    actorPreferences: Preference[];
    directorPreferences: Preference[];
    genrePreferences: Preference[];
    storyPreferences: Preference[];
  },
) {
  const comparisons = Object.entries(profile.ratedTitleFeatures).flatMap(([otherKey, features]) => {
    const example = profile.titleRatings.get(otherKey);
    return otherKey !== key && example ? [{ features, example }] : [];
  });
  const factors: MatchFactor[] = [];
  function add(
    kind: MatchFactorKind,
    name: string,
    matches: (features: Features) => boolean,
    preferenceScore: number | null = null,
  ) {
    const titles = comparisons
      .filter(({ features }) => matches(features))
      .map(({ example }) => example);
    if (!titles.length || !name) return;
    const average = titles.reduce((sum, item) => sum + item.rating, 0) / titles.length;
    const direction = (preferenceScore != null ? preferenceScore < 50 : average < 6) ? 1 : -1;
    titles.sort((a, b) => direction * (a.rating - b.rating) || a.title.localeCompare(b.title));
    factors.push({
      kind,
      name,
      preferenceScore,
      count: titles.length,
      highCount: titles.filter((item) => item.rating >= 8).length,
      averageRating: Number(average.toFixed(1)),
      examples: titles,
    });
  }
  for (const name of target.franchises ?? []) {
    if (name === "DC" && factors.some((f) => f.kind === "FRANCHISE" && f.name === DCU_NAME))
      continue;
    add("FRANCHISE", name, (entry) => entry.franchises.includes(name));
  }
  const collection = target.collection;
  if (collection)
    add("COLLECTION", collection.name, (entry) => entry.collectionId === collection.id);

  function addGroup(
    kind: MatchFactorKind,
    names: Named[] = [],
    preferences: Preference[],
    matches: (features: Features, id: string) => boolean,
    limit = 1,
  ) {
    const start = factors.length;
    for (const [id, name] of new Map(names.map((item) => [String(item.id), item.name]))) {
      const score = preferences.find((pref) => pref.id === id)?.score ?? null;
      add(kind, name, (entry) => matches(entry, id), score);
    }
    // Prefer actual scoring signals, then repeated, distinctive overlaps.
    const group = factors
      .splice(start)
      .sort(
        (a, b) =>
          Number(b.preferenceScore != null) - Number(a.preferenceScore != null) ||
          Math.abs((b.preferenceScore ?? 50) - 50) - Math.abs((a.preferenceScore ?? 50) - 50) ||
          b.count - a.count ||
          b.averageRating - a.averageRating,
      );
    factors.push(...group.slice(0, limit));
  }
  addGroup(
    "ACTOR",
    target.cast,
    profile.actorPreferences,
    (entry, id) => entry.actorIds.includes(id),
    2,
  );
  addGroup(
    key.startsWith("tv:") ? "CREATOR" : "DIRECTOR",
    target.directors,
    profile.directorPreferences,
    (entry, id) => entry.directorIds.includes(id),
  );
  addGroup("STORY", target.storyThemes, profile.storyPreferences, (entry, id) =>
    entry.storyIds.includes(id),
  );
  addGroup(
    "GENRE",
    target.genres,
    profile.genrePreferences,
    (entry, id) => entry.genreIds.includes(Number(id)),
    2,
  );
  // Prefer a new example over repeating one when the ratings are close.
  const shown = new Set<MatchExample>();
  for (const factor of factors) {
    const best = factor.examples[0].rating;
    const fresh = factor.examples.filter(
      (example) => !shown.has(example) && Math.abs(example.rating - best) <= 1,
    );
    factor.examples = [...new Set([...fresh, ...factor.examples])].slice(0, 2);
    for (const example of factor.examples) shown.add(example);
  }
  return { comparisonCount: comparisons.length, factors };
}
