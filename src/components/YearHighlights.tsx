import type { Favorite, Period } from "../../shared/api.generated";
import { Link } from "@/lib/navigation";
export function Favorites({ data, actors = false }: { data: Favorite[]; actors?: boolean }) {
  return (
    <section className="panel">
      <h2>{actors ? "Häufig gesehene Schauspieler" : "Lieblingsuniversen"}</h2>
      <p className="hint">
        {actors
          ? "Nach Anzahl unterschiedlicher Titel mit Hauptbesetzung."
          : "Nach deiner Durchschnittsnote für Filme und Serien."}
      </p>
      <div>
        {data.slice(0, 10).map((p) => (
          <div className="entry" key={p.id}>
            <div>
              {p.id.startsWith("brand-") ? (
                p.name
              ) : (
                <Link href={(actors ? "/person/" : "/collection/") + p.id}>{p.name} ↗</Link>
              )}
              <div className="hint">{p.count} Titel</div>
            </div>
            <strong>{p.average ? "Ø " + p.average.toFixed(1) + "/10" : "–"}</strong>
          </div>
        ))}
        {!data.length && <p className="hint">Noch keine passenden Titel.</p>}
      </div>
    </section>
  );
}
export function Trends({ periods }: { periods: Period[] }) {
  return (
    <section className="panel">
      <h2>Dein Geschmack im Zeitverlauf</h2>
      <p className="hint">Häufigste Genres und Durchschnitt aller Bewertungen pro Jahr.</p>
      {periods.map((p) => (
        <div key={p.year} className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <strong>
              {p.year} · {p.count} Wertungen
            </strong>
            <span>Ø {p.average.toFixed(1)}/10</span>
          </div>
          <div className="h-1.5 rounded-full bg-background">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: p.average * 10 + "%" }}
            />
          </div>
          <p className="hint">{p.genres.join(" · ")}</p>
        </div>
      ))}
      {!periods.length && (
        <p className="hint">Bewerte einen Titel, um deinen Verlauf zu starten.</p>
      )}
    </section>
  );
}
