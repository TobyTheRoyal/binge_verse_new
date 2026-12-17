import { test, expect, expectNoHorizontalOverflow, graphql } from "./fixtures";
test("library, lists and hidden titles persist", async ({ demoPage: page }, testInfo) => {
  await page.getByRole("link", { name: "Meine Bibliothek", exact: true }).click();
  const netflix = page.getByRole("button", { name: "Netflix" });
  await netflix.click();
  await expect(netflix).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Eisblau" }).click();
  await expect(page.getByRole("button", { name: "Eisblau" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByLabel("Listenname").fill("Filmabend");
  await page.getByRole("button", { name: "Liste anlegen" }).click();
  await expect(page.getByText("Filmabend · 0")).toBeVisible();
  await page.goto("/title/movie/603");
  await page.getByRole("button", { name: "Listen & Notizen" }).click();
  const list = page.getByRole("button", { name: "Filmabend" });
  await list.click();
  await expect(list).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Private Notiz").fill("Mit Freunden ansehen");
  await page.getByLabel("Spoilerfreies Kurzreview").fill("Große Bilder");
  await page.getByRole("button", { name: "Texte speichern" }).click();
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kein Interesse" }).click();
  await expect(page.getByRole("button", { name: "Wieder empfehlen" })).toBeVisible();
  await page.goto("/library");
  await expect(page.getByText("Filmabend · 1")).toBeVisible();
  await expect(page.getByText("Mit Freunden ansehen")).toBeVisible();
  await expect(page.getByText("Große Bilder")).toBeVisible();
  await expect(netflix).toHaveAttribute("aria-pressed", "true");
  await expectNoHorizontalOverflow(page);
  await page.goto("/tonight");
  await expect(netflix).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Drei Filme finden" }).click();
  await expect(page.getByText("Details ansehen →")).toHaveCount(3);
  await expect(page.getByText(/Mit Alex Example.*vergeben/)).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath("tonight.png"), fullPage: true });
  await expect(page.getByRole("heading", { name: "Matrix" })).toHaveCount(0);
  await page.getByLabel("Maximale Filmlänge").fill("60");
  await page.getByRole("button", { name: "Drei Filme finden" }).click();
  await expect(page.getByText(/Keine passenden Filme/)).toBeVisible();
  await page.getByRole("button", { name: "Serie starten" }).click();
  await netflix.click();
  await page.getByRole("button", { name: "Drei Serien finden" }).click();
  await expect(page.getByText(/Pilotfolge · 45 Min/).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
test("import preview, duplicate protection, activity year and wrapped", async ({
  demoPage: page,
}) => {
  await page.goto("/library");
  const input = page.getByLabel("Bewertungsdatei");
  await input.setInputFiles({
    name: "ratings.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Const,Your Rating,Title,Year,Date Rated\ntt0133093,9,Matrix,1999,2023-02-25",
    ),
  });
  await page.getByRole("button", { name: "Jetzt importieren (1)" }).click();
  await expect(page.getByText(/1 importiert/)).toBeVisible();
  await input.setInputFiles({
    name: "ratings.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Date,Name,Year,Rating\n2024-01-02,Matrix,2020,2"),
  });
  await expect(page.getByText("Bereits bewertet")).toBeVisible();
  await page.goto("/stats");
  await page.getByLabel("Aktivitätsjahr").selectOption("2023");
  await expect(page.getByRole("heading", { name: "Binge Wrapped 2023" })).toBeVisible();
  await expect(page.getByText("2 h 0 min", { exact: true })).toBeVisible();
  await expect(page.getByText("9/10", { exact: true })).toBeVisible();
  await expect(page.getByText(/25.02.2023/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Als Bild speichern" }).click();
  expect((await download).suggestedFilename()).toBe("Binge-Wrapped-2023.png");
});
test("directory, personal filmography and series status", async ({ demoPage: page }) => {
  await page.goto("/explore");
  await page.getByLabel("Person oder Filmreihe").fill("Alex");
  await page.getByRole("button", { name: "Suchen", exact: true }).click();
  await page.getByRole("link", { name: "Alex Example" }).click();
  await expect(page.getByText(/im Schnitt über die Filmografie/)).toBeVisible();
  await page.getByRole("button", { name: /Demnächst/ }).click();
  await expect(page.getByText("Zukunft", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.goto("/title/tv/1396");
  await expect(page.getByText("Beendet", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Alex Example/ })).toHaveAttribute(
    "href",
    "/person/1",
  );
  await page.goto("/collection/star-wars");
  await expect(page.getByLabel("Reihenfolge")).toHaveValue("story");
  await expect(page.getByText("Film 1893")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const q = await graphql<{ showcase: { name: string } }>(
    page.request,
    '{showcase(kind:"collection",id:"21"){name}}',
  );
  expect(q.showcase.name).toBe("Dune Filmreihe");
});
test("seen filter hides watched movies and watchlist can be ranked", async ({ demoPage: page }) => {
  await page.goto("/browse?type=movie");
  const watched = page.locator('main a[href="/title/movie/157336"]');
  await expect(watched.first()).toBeVisible();
  await page.getByRole("button", { name: "Gesehenes ausblenden" }).click();
  await expect(watched).toHaveCount(0);
  await page.goto("/watchlist");
  await page.getByLabel("Watchlist sortieren").selectOption("match");
  await expect(page.getByText(/\d+% Match/).first()).toBeVisible();
  const scores = (await page.getByText(/\d+% Match/).allTextContents()).map((s) => parseInt(s));
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
});
