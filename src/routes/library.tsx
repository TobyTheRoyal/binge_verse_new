import { useAuth } from "@/lib/auth-context";
import { useLibrary } from "@/lib/extras";
import { Link } from "@/lib/navigation";
import { Page, Providers, LoadState } from "@/components/Discovery";
import { NewList } from "@/components/TitleTools";
import { RatingImport } from "@/components/RatingImport";
import { accents, mediaKey } from "../../shared/discovery";
import type { LibraryEntry } from "../../shared/api.generated";

export default function LibraryPage() {
  const { user } = useAuth();
  const { data, save, isError } = useLibrary();
  const href = (e: LibraryEntry) => "/title/" + e.mediaType + "/" + e.tmdbId;
  const notes = data?.entries.filter((e) => e.review || e.note) ?? [];
  const hidden = data?.entries.filter((e) => e.hidden) ?? [];
  return (
    <Page personal title="Meine Bibliothek">
      {data ? (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <section className="panel">
              <h2>Meine Abos</h2>
              <Providers
                value={data.providers}
                onChange={(providers) => save.mutate({ providers })}
                disabled={save.isPending}
              />
              <Link className="inline-block text-sm text-primary" href="/tonight">
                Was schaue ich heute? →
              </Link>
            </section>
            <section className="panel">
              <h2>Akzentfarbe</h2>
              <p className="hint">Dein Dark Mode</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(accents).map(([id, [label, color]]) => (
                  <button
                    className="choice"
                    disabled={save.isPending}
                    key={id}
                    aria-pressed={data.accent === id}
                    onClick={() => save.mutate({ accent: id })}
                  >
                    <span className="size-3 rounded-full" style={{ backgroundColor: color }} />
                    {label}
                  </button>
                ))}
              </div>
            </section>
          </div>
          {save.isError && <p role="alert">Änderung konnte nicht gespeichert werden.</p>}
          <section className="panel">
            <h2>Meine Listen</h2>
            <NewList save={save} />
            <p className="hint">Füge Titel über „Listen & Notizen“ auf der Detailseite hinzu.</p>
            {data.lists.map((list) => {
              const titles = data.entries.filter((e) => e.lists.includes(list));
              return (
                <div className="border-t border-border pt-4" key={list}>
                  <div className="flex justify-between items-center gap-2">
                    <h3 className="font-bold">
                      {list} · {titles.length}
                    </h3>
                    <button
                      className="hint hover:text-primary"
                      disabled={save.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Liste „" +
                              list +
                              "“ löschen? Deine Notizen und Bewertungen bleiben erhalten.",
                          )
                        )
                          save.mutate({ deleteList: list });
                      }}
                    >
                      Liste löschen
                    </button>
                  </div>
                  {titles.map((e) => (
                    <div key={mediaKey(e.mediaType, e.tmdbId)} className="entry">
                      <Link href={href(e)}>{e.title}</Link>
                      <button
                        disabled={save.isPending}
                        className="hint hover:text-primary"
                        onClick={() =>
                          save.mutate({
                            item: {
                              tmdbId: e.tmdbId,
                              mediaType: e.mediaType,
                              title: e.title,
                              posterPath: e.posterPath,
                            },
                            lists: e.lists.filter((l) => l !== list),
                          })
                        }
                      >
                        Entfernen
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </section>
          <div className="grid md:grid-cols-2 gap-5">
            <section className="panel">
              <h2>Private Notizen & Reviews</h2>
              {!notes.length && (
                <p className="hint">Hier findest du deine Texte zu Filmen und Serien.</p>
              )}
              {notes.map((e) => (
                <article key={mediaKey(e.mediaType, e.tmdbId)}>
                  <Link className="font-bold text-primary" href={href(e)}>
                    {e.title} →
                  </Link>
                  {e.note && <p className="hint whitespace-pre-wrap">{e.note}</p>}
                  {e.review && <p className="mt-2 text-sm whitespace-pre-wrap">{e.review}</p>}
                </article>
              ))}
            </section>
            <section className="panel">
              <h2>Kein Interesse</h2>
              <p className="hint">Diese Titel fehlen in deinen persönlichen Empfehlungen.</p>
              {hidden.map((e) => (
                <div key={mediaKey(e.mediaType, e.tmdbId)} className="entry">
                  <Link href={href(e)}>{e.title}</Link>
                  <button
                    className="choice"
                    disabled={save.isPending}
                    onClick={() =>
                      save.mutate({
                        item: {
                          tmdbId: e.tmdbId,
                          mediaType: e.mediaType,
                          title: e.title,
                          posterPath: e.posterPath,
                        },
                        hidden: false,
                      })
                    }
                  >
                    Wieder empfehlen
                  </button>
                </div>
              ))}
            </section>
          </div>
          <RatingImport />
          {user && !user.isDemo && (
            <section className="panel">
              <h2>Bibliothek sichern</h2>
              <p className="hint">
                Enthält deine Bewertungen, Staffeln, Watchlist, Fortschritte, Listen, Notizen und
                Einstellungen. Bewahre die unverschlüsselte Datei privat auf.
              </p>
              <a className="choice" href="/api/export" download>
                JSON herunterladen
              </a>
            </section>
          )}
        </>
      ) : (
        <LoadState error={isError} />
      )}
    </Page>
  );
}
