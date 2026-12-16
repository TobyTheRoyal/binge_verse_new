import { useMemo, useState } from "react";
import { History as HistoryIcon, Star, Trash2, Loader2 } from "lucide-react";
import { posterUrl } from "@/lib/media-assets";
import { releaseYear } from "@/lib/release-year";
import { useAuth } from "@/lib/auth-context";
import {
  useRatings,
  useWatchProgressActions,
  useWatchProgressList,
  type RatingEntry,
  type WatchStatus,
} from "@/lib/user-data";
import { Link } from "@/lib/navigation";

const STATUS_LABELS: Record<WatchStatus, string> = {
  PLAN_TO_WATCH: "Geplant",
  WATCHING: "Angefangen",
  COMPLETED: "Abgeschlossen",
  ON_HOLD: "Pausiert",
  DROPPED: "Abgebrochen",
};

function ratingYear(item: RatingEntry) {
  return releaseYear(item.seasonNumber == null ? item.release_date : item.seasonAirDate);
}

export function HistoryPage() {
  const { user } = useAuth();
  const { items, titleItems, removeRating, loading, error: ratingError } = useRatings();
  const { items: progressItems } = useWatchProgressList();
  const { removeProgress } = useWatchProgressActions();
  const [filter, setFilter] = useState<"all" | "movie" | "tv">("all");
  const [minRating, setMinRating] = useState(0);
  const [year, setYear] = useState("");
  const [sort, setSort] = useState<"recent" | "highest" | "lowest" | "title">("recent");

  // Count each season in its own year, without also counting the series average.
  // A standalone series rating still belongs to the series premiere year.
  const yearlyRatings = useMemo(() => {
    const seriesWithSeasons = new Set(
      items.filter((item) => item.seasonNumber != null).map((item) => item.id),
    );
    return items.filter(
      (item) =>
        item.media_type !== "tv" || item.seasonNumber != null || !seriesWithSeasons.has(item.id),
    );
  }, [items]);
  const years = useMemo(() => {
    const available = new Set(yearlyRatings.map(ratingYear).filter((value) => value != null));
    if (year) available.add(year);
    return [...available].sort().reverse();
  }, [yearlyRatings, year]);

  const filtered = useMemo(() => {
    const arr = (year ? yearlyRatings : titleItems).filter(
      (item) =>
        (filter === "all" || item.media_type === filter) &&
        item.rating >= minRating &&
        (!year || ratingYear(item) === year),
    );
    if (sort === "highest") arr.sort((a, b) => b.rating - a.rating);
    else if (sort === "lowest") arr.sort((a, b) => a.rating - b.rating);
    else if (sort === "title") arr.sort((a, b) => a.title.localeCompare(b.title));
    else arr.sort((a, b) => b.ratedAt - a.ratedAt);
    return arr;
  }, [titleItems, yearlyRatings, year, filter, minRating, sort]);

  const viewing = useMemo(() => {
    const arr =
      filter === "all" ? progressItems : progressItems.filter((x) => x.media_type === filter);
    return [...arr]
      .filter((item) => item.status !== "COMPLETED" && item.status !== "PLAN_TO_WATCH")
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [progressItems, filter]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <HistoryIcon className="size-12 mx-auto text-muted-foreground mb-4" />
        <h1 className="text-2xl font-extrabold mb-2">Login erforderlich</h1>
        <p className="text-muted-foreground mb-6">
          Deine Watch-Historie erscheint hier nach dem Login.
        </p>
        <Link
          href="/auth"
          className="inline-flex h-11 px-6 items-center rounded-full bg-primary text-primary-foreground font-semibold"
        >
          Zum Login
        </Link>
      </div>
    );
  }

  const avg = filtered.length ? filtered.reduce((s, x) => s + x.rating, 0) / filtered.length : null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
            Bewertungs-Historie
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {viewing.length} offene Fortschritte · {filtered.length}{" "}
            {filtered.length === 1 ? "Bewertung" : "Bewertungen"}
            {avg != null && ` · Ø ${avg.toFixed(1)}/10`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="inline-flex p-1 rounded-full bg-surface border border-border">
          {(["all", "movie", "tv"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              aria-pressed={filter === t}
              className={`px-4 h-9 rounded-full text-sm font-semibold transition ${filter === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {t === "all" ? "Alle" : t === "movie" ? "Filme" : "Serien"}
            </button>
          ))}
        </div>
        <select
          aria-label="Erscheinungsjahr"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className="h-10 px-4 rounded-full bg-surface border border-border text-sm"
        >
          <option value="">Alle Jahre</option>
          {years.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          aria-label="Mindestbewertung"
          value={minRating}
          onChange={(e) => setMinRating(Number(e.target.value))}
          className="h-10 px-4 rounded-full bg-surface border border-border text-sm"
        >
          <option value={0}>Alle Bewertungen</option>
          <option value={5}>≥ 5 ⭐</option>
          <option value={7}>≥ 7 ⭐</option>
          <option value={8}>≥ 8 ⭐</option>
          <option value={9}>≥ 9 ⭐</option>
        </select>
        <select
          aria-label="Bewertungen sortieren"
          value={sort}
          onChange={(e) => setSort(e.target.value as "recent" | "highest" | "lowest" | "title")}
          className="h-10 px-4 rounded-full bg-surface border border-border text-sm"
        >
          <option value="recent">Zuletzt bewertet</option>
          <option value="highest">Beste zuerst</option>
          <option value="lowest">Schlechteste zuerst</option>
          <option value="title">Titel A-Z</option>
        </select>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Offene Fortschritte</h2>
          <p className="text-sm text-muted-foreground">
            Angefangene, pausierte oder abgebrochene Titel. Abgeschlossene Titel stehen bei deinen
            Bewertungen.
          </p>
        </div>

        {viewing.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">Keine offenen Fortschritte.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {viewing.map((it) => {
              const poster = posterUrl(it.poster_path, "w185");
              const pct = it.totalEpisodes
                ? Math.round((it.watchedEpisodes / it.totalEpisodes) * 100)
                : it.status === "COMPLETED"
                  ? 100
                  : 0;
              return (
                <div
                  key={`${it.media_type}-${it.id}`}
                  className="group flex gap-4 p-3 rounded-2xl bg-surface border border-border hover:border-primary/40 transition"
                >
                  <Link href={`/title/${it.media_type}/${it.id}`} className="shrink-0">
                    <div className="w-20 h-28 rounded-lg overflow-hidden bg-background">
                      {poster && (
                        <img src={poster} alt={it.title} className="size-full object-cover" />
                      )}
                    </div>
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/title/${it.media_type}/${it.id}`}
                      className="font-semibold line-clamp-2 hover:text-primary"
                    >
                      {it.title}
                    </Link>
                    <div className="text-xs text-muted-foreground mt-1">
                      {releaseYear(it.release_date) ?? "—"} ·{" "}
                      {it.media_type === "tv" ? "Serie" : "Film"}
                    </div>
                    <div className="mt-2 inline-flex rounded-full bg-background border border-border px-2.5 py-1 text-xs font-semibold">
                      {STATUS_LABELS[it.status]}
                    </div>
                    {it.media_type === "tv" && (
                      <div className="mt-3">
                        <div className="mb-1 text-[10px] text-muted-foreground">
                          {it.watchedEpisodes}/{it.totalEpisodes || "?"} Episoden
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-background">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-2">
                      {new Date(it.lastActivityAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    onClick={() => removeProgress({ id: it.id, media_type: it.media_type })}
                    aria-label={`Fortschritt für ${it.title} entfernen`}
                    title="Fortschritt entfernen"
                    className="self-start size-9 grid place-items-center rounded-full hover:bg-destructive/10 hover:text-destructive transition opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Bewertungen</h2>
          <p className="text-sm text-muted-foreground">
            {year
              ? `Filme und einzelne Staffeln, die ${year} erschienen sind.`
              : "Bei Serien siehst du den Durchschnitt. Wähle ein Erscheinungsjahr für einzelne Staffeln."}
          </p>
        </div>

        {ratingError && (
          <p role="alert" className="text-sm text-destructive">
            {ratingError}
          </p>
        )}
        {loading ? (
          <div
            role="status"
            aria-label="Bewertungen werden geladen"
            className="grid place-items-center py-12"
          >
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center text-muted-foreground">Keine Einträge.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((it) => {
              const poster = posterUrl(it.poster_path, "w185");
              const label =
                it.seasonNumber == null ? it.title : `${it.title} · Staffel ${it.seasonNumber}`;
              return (
                <div
                  key={`${it.media_type}-${it.id}-${it.seasonNumber ?? "title"}`}
                  className="group flex gap-4 p-3 rounded-2xl bg-surface border border-border hover:border-primary/40 transition"
                >
                  <Link href={`/title/${it.media_type}/${it.id}`} className="shrink-0">
                    <div className="w-20 h-28 rounded-lg overflow-hidden bg-background">
                      {poster && (
                        <img src={poster} alt={it.title} className="size-full object-cover" />
                      )}
                    </div>
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/title/${it.media_type}/${it.id}`}
                      className="font-semibold line-clamp-2 hover:text-primary"
                    >
                      {it.title}
                    </Link>
                    <div className="text-xs text-muted-foreground mt-1">
                      {ratingYear(it) ?? "—"} ·{" "}
                      {it.seasonNumber != null
                        ? `Staffel ${it.seasonNumber}`
                        : it.media_type === "tv"
                          ? "Serie"
                          : "Film"}
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-gold)]/15 border border-[var(--color-gold)]/30">
                      <Star className="size-3.5 text-[var(--color-gold)] fill-[var(--color-gold)]" />
                      <span className="text-sm font-bold text-[var(--color-gold)]">
                        {it.rating}/10
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {new Date(it.ratedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    onClick={() => removeRating(it.id, it.media_type, it.seasonNumber)}
                    aria-label={`Bewertung für ${label} löschen`}
                    title="Bewertung löschen"
                    className="self-start size-9 grid place-items-center rounded-full hover:bg-destructive/10 hover:text-destructive transition opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
