import { useState } from "react";
import { Page, LoadState } from "@/components/Discovery";
import { Favorites, Trends } from "@/components/YearHighlights";
import { useYearReview } from "@/lib/extras";
import { Link } from "@/lib/navigation";
import type { YearReview, Activity, RatingEntry } from "../../shared/api.generated";
import { Download, Share2, ChevronLeft, ChevronRight } from "lucide-react";

const currentYear = () =>
  Number(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Vienna" }).slice(0, 4));
const duration = (n: number) => Math.floor(n / 60) + " h " + (n % 60) + " min";
function totals(data: YearReview) {
  return data.days.reduce(
    (a, d) => ({
      movies: a.movies + d.movies,
      episodes: a.episodes + d.episodes,
      ratings: a.ratings + d.ratings,
    }),
    { movies: 0, episodes: 0, ratings: 0 },
  );
}
function Ranking({ title, items }: { title: string; items: RatingEntry[] }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div>
        {items.map((r) => (
          <div key={r.id} className="entry">
            <Link href={"/title/" + r.mediaType + "/" + r.tmdbId}>
              {r.title}
              {r.seasonNumber != null && " · Staffel " + r.seasonNumber}
            </Link>
            <strong>{r.rating}/10</strong>
          </div>
        ))}
        {!items.length && <p className="hint">Keine Bewertungen in diesem Zeitraum.</p>}
      </div>
    </section>
  );
}
function Calendar({ days, years, year }: { days: Activity[]; years: number[]; year?: number }) {
  const initial = days.at(-1)?.date ?? (year || currentYear()) + "-01-01";
  const [month, change] = useState(Number(initial.slice(5, 7)) - 1);
  const [y, selectYear] = useState(Number(initial.slice(0, 4)));
  const [selected, select] = useState(initial);
  const start = new Date(y, month, 1);
  const slots = (start.getDay() + 6) % 7;
  const count = new Date(y, month + 1, 0).getDate();
  const map = new Map(days.map((d) => [d.date, d]));
  const chosen = map.get(selected);
  const fmt = (n: number) => String(n).padStart(2, "0");
  const selectMonth = (n: number) => {
    change(n);
    select(y + "-" + fmt(n + 1) + "-01");
  };
  return (
    <section className="panel">
      <h2>Aktivitätskalender</h2>
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <button
          className="choice"
          disabled={!month}
          aria-label="Voriger Monat"
          onClick={() => selectMonth(month - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <select
          aria-label="Monat"
          className="field"
          value={month}
          onChange={(e) => selectMonth(+e.target.value)}
        >
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={i}>
              {new Date(y, i, 1).toLocaleDateString("de-AT", { month: "long" })}
            </option>
          ))}
        </select>
        {year ? (
          <span>{y}</span>
        ) : (
          <select
            className="field"
            aria-label="Kalenderjahr"
            value={y}
            onChange={(e) => {
              selectYear(+e.target.value);
              select(e.target.value + "-" + fmt(month + 1) + "-01");
            }}
          >
            {years.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )}
        <button
          className="choice"
          disabled={month === 11}
          aria-label="Nächster Monat"
          onClick={() => selectMonth(month + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((day) => (
          <span className="py-2 text-muted-foreground" key={day}>
            {day}
          </span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = y + "-" + fmt(month + 1) + "-" + fmt(i + 1);
          const d = map.get(date);
          const events = d ? d.movies + d.episodes + d.ratings : 0;
          return (
            <button
              key={date}
              style={{ gridColumnStart: !i ? slots + 1 : undefined }}
              aria-pressed={selected === date}
              aria-label={
                new Date(y, month, i + 1).toLocaleDateString("de-AT", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }) +
                " · " +
                events +
                " Aktivitäten"
              }
              onClick={() => select(date)}
              className={
                "h-10 rounded-md aria-pressed:ring-2 ring-primary " +
                (events > 4
                  ? "bg-primary text-primary-foreground"
                  : events
                    ? "bg-primary/25"
                    : "bg-background")
              }
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <p className="hint" aria-live="polite">
        {selected.split("-").reverse().join(".")} ·{" "}
        {chosen
          ? chosen.movies +
            " Filme · " +
            chosen.episodes +
            " Folgen · " +
            chosen.ratings +
            " Wertungen · " +
            duration(chosen.minutes)
          : "Keine Aktivität"}
      </p>
    </section>
  );
}
function Wrapped({ data, year }: { data: YearReview; year: number }) {
  const [error, setError] = useState(false);
  const { movies, episodes, ratings } = totals(data);
  const lines = [
    ["Watchtime", duration(data.minutes)],
    ["Filme · Episoden", movies + " · " + episodes],
    ["Bewertungen", String(ratings)],
    ["Lieblingsfilm", data.topMovies[0]?.title],
    ["Lieblingsserie", data.topSeries[0]?.title],
    ["Top-Genre", data.periods.find((p) => p.year === year)?.genres[0]],
  ].filter((row): row is [string, string] => !!row[1]);
  async function share(native: boolean) {
    setError(false);
    try {
      if (native) {
        await navigator.share({
          title: "Binge Wrapped " + year,
          text: ["Binge Wrapped " + year, ...lines.map((row) => row.join(" — "))].join("\n"),
        });
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      const color = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
      ctx.fillStyle = "#0b1115";
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = color;
      ctx.font = "900 48px sans-serif";
      ctx.fillText("BINGE  /  WRAPPED", 76, 110);
      ctx.font = "900 158px sans-serif";
      ctx.fillText(String(year), 70, 284);
      lines.forEach(([label, value], i) => {
        ctx.fillStyle = "#acc1cc";
        ctx.font = "34px sans-serif";
        ctx.fillText(label, 76, 390 + i * 150);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 60px sans-serif";
        ctx.fillText(value, 76, 460 + i * 150, 925);
      });
      ctx.fillStyle = color;
      ctx.fillRect(76, 1290, 928, 7);
      const link = document.createElement("a");
      link.download = "Binge-Wrapped-" + year + ".png";
      link.href = canvas.toDataURL();
      link.click();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(true);
    }
  }
  return (
    <section className="panel bg-linear-to-br from-primary/15 via-surface to-background">
      <h2 className="text-primary">Binge Wrapped {year}</h2>
      <div className="grid gap-5 sm:grid-cols-3">
        {lines.map(([label, value]) => (
          <div key={label}>
            <p className="hint">{label}</p>
            <p className="text-2xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="choice" onClick={() => void share(false)}>
          <Download size={16} />
          Als Bild speichern
        </button>
        {typeof navigator.share === "function" && (
          <button className="choice" onClick={() => void share(true)}>
            <Share2 size={16} />
            Teilen
          </button>
        )}
      </div>
      {error && <p role="alert">Teilen fehlgeschlagen. Bitte versuche es erneut.</p>}
    </section>
  );
}
export default function StatsPage() {
  const [year, setYear] = useState<number | undefined>(currentYear);
  const { data, isError } = useYearReview(year);
  const max = Math.max(1, ...(data?.distribution.map((d) => d.count) ?? []));
  return (
    <Page personal title="BingeStats">
      {data ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-sm">
              Aktivitätsjahr{" "}
              <select
                className="field ml-2"
                value={year ?? ""}
                onChange={(e) => setYear(Number(e.target.value) || undefined)}
              >
                <option value="">Gesamter Zeitraum</option>
                {data.years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
            <Link className="text-primary" href="/taste-dna">
              Zu deiner TasteDNA →
            </Link>
          </div>
          {year ? (
            <Wrapped year={year} data={data} />
          ) : (
            <h2 className="font-bold text-2xl">
              {duration(data.minutes)} · {totals(data).movies} Filme · {totals(data).episodes}{" "}
              Episoden
            </h2>
          )}
          <p className="hint">
            Watchtime zählt bekannte Laufzeiten.{" "}
            {data.missingRuntimes > 0 && data.missingRuntimes + " Laufzeiten fehlen. "}Die
            Ranglisten zählen nach Bewertungsdatum, der Kalender nach Sichtungs- und Bewertungsdatum
            in Wien. Bei Serien mit Staffelnoten zählt jede Staffel einmal.
          </p>
          <div className="grid gap-5 md:grid-cols-2">
            <Calendar key={year ?? "all"} year={year} days={data.days} years={data.years} />
            <section className="panel">
              <h2>Bewertungsverteilung</h2>
              {!data.distribution.length && <p className="hint">Noch keine Bewertungen.</p>}
              {data.distribution.map((b) => (
                <div key={b.rating} className="flex gap-2 items-center text-sm tabular-nums">
                  <span className="w-10">{b.rating}</span>
                  <div className="h-2 flex-1 bg-background rounded-full">
                    <div
                      className="rounded-full h-full bg-primary"
                      style={{ width: (b.count / max) * 100 + "%" }}
                    />
                  </div>
                  <span className="w-10 text-right">{b.count}</span>
                </div>
              ))}
            </section>
            <Ranking title="Beste Filme" items={data.topMovies} />
            <Ranking title="Beste Serien" items={data.topSeries} />
            <Ranking title="Beste Staffeln" items={data.seasons.slice(0, 5)} />
            <Ranking title="Schwächste Staffeln" items={[...data.seasons].reverse().slice(0, 5)} />
            <Favorites data={data.actors} actors />
            <Favorites data={data.universes} />
            <Trends periods={data.periods} />
          </div>
        </>
      ) : (
        <LoadState error={isError} />
      )}
    </Page>
  );
}
