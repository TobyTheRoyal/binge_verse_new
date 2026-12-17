import assert from "node:assert/strict";
import test from "node:test";
import { franchisesFor, matchEvidence } from "../services/match-explanation.js";
import type { MatchExample } from "../../shared/api.generated.js";

test("Marvel and DC need explicit metadata, including TV keywords", () => {
  const credits = (name: string) =>
    franchisesFor({ id: 1, production_companies: [{ id: 3, name }] });
  assert.deepEqual(credits("Marvel Studios"), ["Marvel"]);
  assert.deepEqual(credits("DC Entertainment"), ["DC"]);
  assert.deepEqual(credits("Warner Bros. Pictures"), []);
  assert.deepEqual(
    franchisesFor({ id: 1, keywords: { results: [{ name: "marvel cinematic universe (mcu)" }] } }),
    ["Marvel"],
  );
  assert.deepEqual(
    franchisesFor({ id: 1, keywords: { keywords: [{ name: "dc extended universe (dceu)" }] } }),
    ["DC"],
  );
  assert.deepEqual(
    franchisesFor({ id: 1, title: "Marvel", keywords: { results: [{ name: "superhero" }] } }),
    [],
  );
});

test("curated DC Studios movies and shows are matched by media type and ID, without guessing from a studio name", () => {
  for (const id of [1061474, 1081003, 1400940, 1523140]) {
    assert.deepEqual(franchisesFor({ id }, "movie"), ["DC Universe (DCU)", "DC"]);
    assert.deepEqual(franchisesFor({ id }, "tv"), []);
  }
  for (const id of [95350, 110492, 219543]) {
    assert.deepEqual(franchisesFor({ id }, "tv"), ["DC Universe (DCU)", "DC"]);
    assert.deepEqual(franchisesFor({ id }, "movie"), []);
  }
  assert.deepEqual(franchisesFor({ id: 49521 }, "movie"), ["DC"]);
  assert.deepEqual(
    franchisesFor({ id: 100, production_companies: [{ id: 1, name: "DC Studios" }] }, "movie"),
    ["DC"],
  );
});

test("comparisons exclude the title itself, distinguish media and count each real rating once", () => {
  const feature = {
    franchises: ["Marvel"],
    collectionId: 11,
    actorIds: ["9", "9"],
    directorIds: ["3"],
    genreIds: [28],
    storyIds: ["mystery"],
  };
  const cast = [
    { id: 9, name: "Alex" },
    { id: 9, name: "Alex" },
  ];
  const ratings: MatchExample[] = [
    { tmdbId: 1, mediaType: "movie", title: "Current", rating: 10 },
    { tmdbId: 1, mediaType: "tv", title: "Show", rating: 9 },
    { tmdbId: 2, mediaType: "movie", title: "Prequel", rating: 8 },
    { tmdbId: 3, mediaType: "movie", title: "Other", rating: 4 },
  ];
  const profile = {
    titleRatings: new Map(ratings.map((item) => [`${item.mediaType}:${item.tmdbId}`, item])),
    ratedTitleFeatures: {
      "movie:1": feature,
      "tv:1": { ...feature, collectionId: null },
      "movie:2": feature,
      "movie:3": { ...feature, franchises: ["DC"], collectionId: 12 },
      "movie:4": feature,
    },
    actorPreferences: [{ id: "9", score: 73 }],
    directorPreferences: [],
    genrePreferences: [{ id: "28", score: 32 }],
    storyPreferences: [],
  };
  const result = matchEvidence(
    "movie:1",
    {
      franchises: ["Marvel"],
      collection: { id: 11, name: "Reihe" },
      cast,
      genres: [{ id: 28, name: "Action" }],
      directors: [{ id: "3", name: "Robin" }],
      storyThemes: [{ id: "mystery", name: "Mystery" }],
    },
    profile,
  );
  assert.equal(result.comparisonCount, 3);
  const [universe, collection, actor, director, story, genre] = result.factors;
  assert.equal(universe.name, "Marvel");
  assert.equal(universe.averageRating, 8.5);
  assert.equal(universe.preferenceScore, null);
  assert.equal(collection.count, 1);
  assert.equal(collection.examples[0].title, "Prequel");
  assert.equal(actor.count, 3);
  assert.equal(actor.highCount, 2);
  assert.equal(actor.averageRating, 7);
  assert.equal(actor.preferenceScore, 73);
  assert.equal(director.kind, "DIRECTOR");
  assert.equal(story.kind, "STORY");
  assert.equal(genre.preferenceScore, 32);
  assert.equal(genre.examples[0].title, "Other");
  assert.ok(
    result.factors.every(
      (factor) =>
        factor.examples.length <= 2 && factor.examples.every((item) => item.title !== "Current"),
    ),
  );
  assert.deepEqual(matchEvidence("tv:1", {}, profile).factors, []);
});
