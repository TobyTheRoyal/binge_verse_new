import { test, expect, expectNoHorizontalOverflow, graphql, userId } from "./fixtures";

type Progress = {
  watchProgress: {
    status: string;
    watchedEpisodes: number;
    nextEpisode: { seasonNumber: number; episodeNumber: number } | null;
  };
};
const progressQuery =
  "query($id:String!,$title:Int!){watchProgress(userId:$id,tmdbId:$title,mediaType:tv){status watchedEpisodes nextEpisode{seasonNumber episodeNumber}}}";

test("a half-star movie rating persists, completes the title and removes it from the watchlist", async ({
  demoPage: page,
}) => {
  await page.goto("/title/movie/603");
  await page.getByRole("button", { name: "Zur Watchlist", exact: true }).click();
  await expect(page.getByRole("button", { name: /In Watchlist|Auf Watchlist/ })).toBeVisible();
  await page
    .getByRole("button", { name: "Deine Bewertung: 7.5 von 10 Sternen", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Deine Bewertung: 7.5 von 10 Sternen", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("combobox", { name: "Watch Status", exact: true })).toHaveValue(
    "COMPLETED",
  );
  await expect(page.getByRole("button", { name: "Zur Watchlist", exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Deine Bewertung: 7.5 von 10 Sternen", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/history");
  await expect(
    page.getByRole("button", { name: "Bewertung für Matrix löschen", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Bewertung für Matrix löschen", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Bewertung für Matrix löschen", exact: true }),
  ).toHaveCount(0);
});

test("a personal match updates after rating, changing and clearing a movie", async ({
  demoPage: page,
}) => {
  await page.goto("/title/movie/603");
  const badge = page.getByRole("status", { name: "Persönlicher Match" });
  await expect(badge).toHaveText(/^\d+%$/);
  const initial = await badge.textContent();
  await page.getByText("Warum dieser Match?").click();
  const explanation = page.locator("details");
  await page
    .getByRole("button", { name: "Deine Bewertung: 9 von 10 Sternen", exact: true })
    .click();
  await expect(explanation).toContainText("Deine Bewertung von 9/10");
  await expect(badge).toHaveText(/^9[1-9]%$/);
  const batch = await graphql<{ matchScores: { score: number }[] }>(
    page.request,
    "{matchScores(items:[{tmdbId:603,mediaType:movie}]){score}}",
  );
  await expect(badge).toHaveText(`${batch.matchScores[0].score}%`);
  await page
    .getByRole("button", { name: "Deine Bewertung: 3 von 10 Sternen", exact: true })
    .click();
  await expect(explanation).toContainText("Deine Bewertung von 3/10");
  await expect(badge).toHaveText(/^[23]\d%$/);
  await page.getByRole("button", { name: "zurücksetzen", exact: true }).click();
  await expect(badge).toHaveText(initial!);
  await expect(explanation).not.toContainText("Deine Bewertung von");
});

test("match explanation links ratings for the same collection, cast and franchise", async ({
  demoPage: page,
}, testInfo) => {
  await page.goto("/title/movie/693134");
  await page.getByText("Warum dieser Match?").click();
  const panel = page.locator("details");
  const collection = panel.getByRole("listitem").filter({ hasText: "Dune Filmreihe" });
  await expect(collection.getByRole("link", { name: "Dune 8,5/10" })).toHaveAttribute(
    "href",
    "/title/movie/438631",
  );
  const cast = panel.getByRole("listitem").filter({ hasText: "Alex Example" });
  await expect(cast).toContainText("8 weitere Titel");
  await expect(cast).toContainText("6 davon bekamen mindestens 8/10");
  await expect(cast).toContainText("Ø 8,4/10");
  await expectNoHorizontalOverflow(page);
  await panel.screenshot({ path: testInfo.outputPath("match.png") });
  await panel.getByRole("button", { name: /Gemeinsamkeiten anzeigen/ }).click();
  await expect(panel.getByText("Genre", { exact: true }).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await collection.getByRole("link").click();
  await expect(page).toHaveURL(/\/title\/movie\/438631$/);
  await page.getByText("Warum dieser Match?").click();
  await expect(panel.getByRole("link", { name: "Dune 8,5/10" })).toHaveCount(0);
  await expect(panel).toContainText("7 weitere Titel");
  await page.goto("/title/movie/900010");
  await page.getByText("Warum dieser Match?").click();
  const franchise = panel.getByRole("listitem").filter({ hasText: "Franchise" });
  await expect(franchise).toContainText("DC");
  await expect(franchise.getByRole("link", { name: "The Dark Knight 9/10" })).toBeVisible();
});

test("movies can be completed without submitting any rating", async ({ demoPage: page }) => {
  await page.goto("/title/movie/603");
  await page.getByRole("combobox", { name: "Watch Status", exact: true }).selectOption("COMPLETED");
  await expect(page.getByRole("combobox", { name: "Watch Status", exact: true })).toHaveValue(
    "COMPLETED",
  );
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Watch Status", exact: true })).toHaveValue(
    "COMPLETED",
  );
  const data = await graphql<{ ratings: Array<{ tmdbId: number }> }>(
    page.request,
    "query($id:String!){ratings(userId:$id){tmdbId}}",
    { id: await userId(page) },
  );
  expect(data.ratings.some((rating) => rating.tmdbId === 603)).toBe(false);
});

test("watchlist additions are unique and removals persist", async ({ demoPage: page }) => {
  const id = await userId(page);
  const add = "mutation($input:SavedItemInput!){addWatchlist(input:$input){tmdbId}}";
  for (let index = 0; index < 2; index++) {
    await graphql(page.request, add, {
      input: { userId: id, tmdbId: 603, mediaType: "movie", title: "Matrix" },
    });
  }
  await page.goto("/watchlist");
  await expect(page.getByRole("button", { name: "Matrix aus Watchlist entfernen" })).toHaveCount(1);
  await page.getByRole("button", { name: "Matrix aus Watchlist entfernen" }).click();
  await expect(page.getByRole("button", { name: "Matrix aus Watchlist entfernen" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Matrix aus Watchlist entfernen" })).toHaveCount(0);
});

test("two season ratings persist independently and the history shows one series average", async ({
  demoPage: page,
}) => {
  await page.goto("/title/tv/288673");
  const first = page.getByRole("button", { name: "Staffel 1: 7.5 von 10 Sternen", exact: true });
  const second = page.getByRole("button", { name: "Staffel 2: 9.5 von 10 Sternen", exact: true });
  const cards = page.locator("section").filter({ hasText: "Staffel-Bewertungen" });
  await expect(cards.getByText("2020", { exact: true })).toBeVisible();
  await expect(cards.getByText("2021", { exact: true })).toBeVisible();
  await first.click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await second.click();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  // The star is optimistic; wait for persisted progress before testing a hard reload.
  await expect(page.getByRole("combobox", { name: "Watch Status", exact: true })).toHaveValue(
    "COMPLETED",
  );
  await page.reload();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await page.getByText("Warum dieser Match?").click();
  await expect(page.locator("details")).toContainText("Deine Bewertung von 8,5/10");
  await expect(page.getByRole("combobox", { name: "Watch Status", exact: true })).toHaveValue(
    "COMPLETED",
  );
  await page.goto("/history");
  await expect(
    page.getByRole("button", { name: "Bewertung für The Gentlemen löschen" }),
  ).toHaveCount(1);
  const history = page
    .getByRole("button", { name: "Bewertung für The Gentlemen löschen" })
    .locator("..");
  await expect(history).toContainText("8.5/10");
  const year = page.getByRole("combobox", { name: "Erscheinungsjahr" });
  await year.selectOption("2020");
  await expect(page.getByText("2020 · Staffel 1", { exact: true })).toBeVisible();
  await expect(page.getByText("7.5/10", { exact: true })).toHaveCount(1);
  await expect(page.getByText("8.5/10", { exact: true })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Mindestbewertung" }).selectOption("9");
  await expect(page.getByText("Keine Einträge.")).toBeVisible();
  await year.selectOption("2021");
  await expect(page.getByText("2021 · Staffel 2", { exact: true })).toBeVisible();
  await expect(page.getByText("9.5/10", { exact: true })).toHaveCount(1);
  await page.getByRole("combobox", { name: "Mindestbewertung" }).selectOption("0");
  await page.getByRole("button", { name: "Filme", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bewertung für Dune löschen" })).toHaveCount(1);
  await page.getByRole("button", { name: "Serien", exact: true }).click();
  await page
    .getByRole("button", { name: "Bewertung für The Gentlemen · Staffel 2 löschen" })
    .click();
  await expect(page.getByText("Keine Einträge.")).toBeVisible();
  await year.selectOption("");
  await expect(history).toContainText("7.5/10");
  await page.getByRole("button", { name: "Bewertung für The Gentlemen löschen" }).click();
  await expect(
    page.getByRole("button", { name: "Bewertung für The Gentlemen löschen" }),
  ).toHaveCount(0);
  const progress = await graphql<Progress>(page.request, progressQuery, {
    id: await userId(page),
    title: 288673,
  });
  expect(progress.watchProgress.watchedEpisodes).toBe(4);
});

test("individual and bulk episode tracking survive reloads and update Continue Watching", async ({
  demoPage: page,
}) => {
  await page.goto("/title/tv/288673");
  const first = page.getByRole("button", { name: "S1E1 als gesehen markieren", exact: true });
  await first.click();
  await expect(page.getByRole("button", { name: "S1E1 als ungesehen markieren" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "S1E1 als ungesehen markieren" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Staffel gesehen", exact: true }).click();
  await expect(page.getByText("2/2 verfügbare Episoden gesehen")).toBeVisible();
  await page.goto("/");
  const continuing = page
    .getByRole("heading", { name: "Weiter schauen", exact: true })
    .locator("..")
    .locator("..");
  await expect(continuing.getByRole("link", { name: /The Gentlemen.*S2E1/ })).toBeVisible();
  await page.goto("/title/tv/288673");
  await page.getByRole("button", { name: "Staffel 2 · 2021", exact: true }).click();
  await expect(page.getByText("Zukunfts-Spoiler", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "S2E3 als gesehen markieren" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Staffel 0\b/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Staffel gesehen", exact: true }).click();
  await expect(page.getByText("2/2 verfügbare Episoden gesehen")).toBeVisible();
  await page.getByRole("button", { name: "zurücksetzen", exact: true }).click();
  await expect(page.getByText("0/2 verfügbare Episoden gesehen")).toBeVisible();
  const progress = await graphql<Progress>(page.request, progressQuery, {
    id: await userId(page),
    title: 288673,
  });
  expect(progress.watchProgress.watchedEpisodes).toBe(2);
  expect(progress.watchProgress.nextEpisode).toEqual({ seasonNumber: 2, episodeNumber: 1 });
});

test("failed rating requests show an error and roll back the optimistic selection", async ({
  demoPage: page,
}) => {
  await page.goto("/title/movie/603");
  await expect(
    page.getByRole("button", { name: "Deine Bewertung: 7.5 von 10 Sternen", exact: true }),
  ).toBeVisible();
  await page.route("**/graphql", async (route) => {
    if (route.request().postData()?.includes("rateMovie"))
      return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ errors: [{ message: "Bewertung nicht gespeichert." }] }),
      });
    return route.fallback();
  });
  await page
    .getByRole("button", { name: "Deine Bewertung: 7.5 von 10 Sternen", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Die Bewertung konnte nicht gespeichert werden.",
  );
  await expect(
    page.getByRole("button", { name: "Deine Bewertung: 7.5 von 10 Sternen", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});
