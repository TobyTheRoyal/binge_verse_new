import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Page, LoadState } from "@/components/Discovery";
import { useViewing } from "@/lib/extras";
import { useAuth } from "@/lib/auth-context";
import { graphqlClient } from "@/lib/graphql";
import { MEDIA_FIELDS } from "@/lib/tmdb.functions";
import { Link } from "@/lib/navigation";
import { posterUrl } from "@/lib/media-assets";
import { mediaKey, sagas } from "../../shared/discovery";
import type { Directory, Showcase, MediaItem } from "../../shared/api.generated";
import { ArrowUpRight, Check } from "lucide-react";

export default function ExplorePage({ kind, id }: { kind?: string; id?: string }) {
  if (kind && id) return <Profile kind={kind} id={id} />;
  return <DirectoryPage />;
}
function DirectoryPage() {
  const [query, search] = useState("");
  const { seen } = useViewing();
  const localMatches = sagas.filter((s) =>
    [s.name, s.id, s.id === "dcu" ? "DC Studios" : ""].some((s) =>
      s.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  const result = useQuery({
    queryKey: ["directory", query],
    enabled: query.length >= 2,
    queryFn: async () =>
      (
        await graphqlClient.request<{ directory: Directory }>(
          "query SearchDirectory($query:String!){directory(query:$query){people{id name image} collections{id name image}}}",
          { query },
        )
      ).directory,
  });
  return (
    <Page title="Filmreihen & Personen">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(String(new FormData(e.currentTarget).get("term")).trim());
        }}
      >
        <input
          name="term"
          className="field flex-1"
          aria-label="Person oder Filmreihe"
          placeholder="Person oder Filmreihe suchen"
          minLength={2}
          maxLength={100}
          required
        />
        <button className="primary-action px-5">Suchen</button>
      </form>
      {query &&
        (result.data ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {(["people", "collections"] as const).map((key) => (
              <section key={key} className="panel">
                <h2>{key === "people" ? "Personen" : "Filmreihen"}</h2>
                {key === "collections" &&
                  localMatches.map((s) => (
                    <Link
                      className="entry hover:text-primary"
                      key={s.id}
                      href={"/collection/" + s.id}
                    >
                      {s.name}
                      <ArrowUpRight size={16} />
                    </Link>
                  ))}
                {!result.data[key].length && (key !== "collections" || !localMatches.length) && (
                  <p className="hint">Keine Treffer</p>
                )}
                {result.data[key].map((p) => (
                  <Link
                    key={p.id}
                    href={(key === "people" ? "/person/" : "/collection/") + p.id}
                    className="entry hover:text-primary"
                  >
                    <div className="flex items-center gap-2">
                      {p.image && (
                        <img
                          src={posterUrl(p.image, "w92")!}
                          alt=""
                          className="size-10 rounded-full object-cover"
                        />
                      )}
                      {p.name}
                    </div>
                    <ArrowUpRight size={16} />
                  </Link>
                ))}
              </section>
            ))}
          </div>
        ) : (
          <LoadState error={result.isError} />
        ))}
      <h2 className="text-xl font-bold">Universen entdecken</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sagas.map((s, i) => {
          const done = s.parts.filter(({ mediaType, tmdbId }) =>
            seen.has(mediaKey(mediaType, tmdbId)),
          ).length;
          const mixed = s.parts.some((p) => p.mediaType === "tv");
          return (
            <Link
              key={s.id}
              className="panel flex flex-col hover:border-primary"
              href={"/collection/" + s.id}
            >
              <div className="flex items-center justify-between text-primary text-xs font-bold">
                {mixed ? "FILME & SERIEN" : "FILMREIHE"} / 0{i + 1}
                <ArrowUpRight size={18} />
              </div>
              <h2 className="flex-1">{s.name}</h2>
              <p className="hint">
                {done} von {s.parts.length} {mixed ? "Titeln" : "Filmen"} gesehen
              </p>
              <progress className="w-full h-1.5 accent-primary" max={s.parts.length} value={done} />
            </Link>
          );
        })}
      </div>
      <p className="hint">
        Kuratierte Auswahl mit empfohlener Handlungsreihenfolge. Weitere Filmreihen findest du über
        die Suche.
      </p>
    </Page>
  );
}
function Profile({ kind, id }: { kind: string; id: string }) {
  const { user } = useAuth();
  const { ratings, seen } = useViewing();
  const person = kind === "person";
  const curated = sagas.find((s) => s.id === id);
  const [sort, setSort] = useState(person ? "match" : curated ? "story" : "release");
  const [show, setShow] = useState("all");
  const q = useQuery({
    queryKey: ["showcase", user?.id, kind, id],
    queryFn: async () =>
      (
        await graphqlClient.request<{ showcase: Showcase }>(
          `query Showcase($kind:String!,$id:String!){showcase(kind:$kind,id:$id){name image description partial items{${MEDIA_FIELDS}}}}`,
          { kind, id },
        )
      ).showcase,
  });
  const profile = q.data;
  if (!profile)
    return (
      <Page title={person ? "Person" : "Filmreihe"}>
        <LoadState error={q.isError} />
      </Page>
    );
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Vienna" });
  const key = (m: MediaItem) => mediaKey(m.mediaType, m.id);
  const upcoming = (m: MediaItem) => !!m.releaseDate && m.releaseDate > today;
  const watched = profile.items.filter((m) => seen.has(key(m)));
  const reviewed = watched
    .filter((m) => ratings.has(key(m)))
    .sort((a, b) => ratings.get(key(b))! - ratings.get(key(a))!);
  const average = reviewed.length
    ? reviewed.reduce((n, m) => n + ratings.get(key(m))!, 0) / reviewed.length
    : null;
  const matches = profile.items.flatMap((m) =>
    m.matchScore?.score == null ? [] : [m.matchScore.score],
  );
  const favorite = reviewed[0];
  const lists = {
    all: profile.items,
    seen: watched,
    open: profile.items.filter((m) => !seen.has(key(m)) && !upcoming(m)),
    future: profile.items.filter(upcoming),
  };
  const visible = [...lists[show as keyof typeof lists]];
  if (sort === "release")
    visible.sort((a, b) => (a.releaseDate || "9999").localeCompare(b.releaseDate || "9999"));
  if (sort === "match")
    visible.sort((a, b) => (b.matchScore?.score ?? -1) - (a.matchScore?.score ?? -1));
  return (
    <Page title={profile.name}>
      <Link className="text-sm text-primary" href="/explore">
        ← Filmreihen & Personen
      </Link>
      <section className="panel mt-4 flex gap-5">
        {profile.image && (
          <img
            src={posterUrl(profile.image, "w185")!}
            alt=""
            className="w-20 sm:w-32 self-start rounded-xl"
          />
        )}
        <div className="min-w-0 space-y-3 flex-1">
          <h2>
            {watched.length} von {profile.items.length} gesehen
          </h2>
          <progress
            className="block h-2 w-full accent-primary"
            value={watched.length}
            max={profile.items.length || 1}
          />
          {average != null && (
            <p className="text-sm">
              Dein Schnitt <strong className="text-primary">{average.toFixed(1)}/10</strong> ·
              Favorit{" "}
              <Link
                href={"/title/" + favorite.mediaType + "/" + favorite.id}
                className="hover:underline"
              >
                {favorite.title}
              </Link>
            </p>
          )}
          {person && !!matches.length && (
            <p className="text-sm">
              <strong className="text-primary">
                {Math.round(matches.reduce((a, b) => a + b, 0) / matches.length)}% Match
              </strong>{" "}
              im Schnitt über die Filmografie
            </p>
          )}
          {profile.description && <p className="hint line-clamp-4">{profile.description}</p>}
          {profile.partial && (
            <p className="hint">
              Einige Titeldaten fehlen. Die Übersicht zeigt nur verfügbare Titel.
            </p>
          )}
        </div>
      </section>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "Alle"],
            ["open", "Ungesehen"],
            ["seen", "Gesehen"],
            ["future", "Demnächst"],
          ] as const
        ).map(([id, label]) => (
          <button
            className="choice"
            key={id}
            aria-pressed={id === show}
            onClick={() => setShow(id)}
          >
            {label} · {lists[id].length}
          </button>
        ))}
        <select
          className="field sm:ml-auto"
          aria-label="Reihenfolge"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {curated && (
            <option value="story">
              {curated.id === "dcu" ? "Empfohlene Reihenfolge" : "Handlungsreihenfolge"}
            </option>
          )}
          <option value="release">Erscheinungsdatum</option>
          <option value="match">Mein Match</option>
        </select>
      </div>
      {!visible.length && <p className="hint">Keine Titel in dieser Auswahl.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {visible.map((m, i) => (
          <Link
            className="flex min-w-0 items-center gap-3 rounded-xl bg-surface p-3 hover:bg-surface-2"
            key={key(m)}
            href={"/title/" + m.mediaType + "/" + m.id}
          >
            <span className="text-sm text-muted-foreground tabular-nums">{i + 1}</span>
            {m.posterPath && (
              <img
                loading="lazy"
                src={posterUrl(m.posterPath, "w92")!}
                className="w-12 rounded"
                alt=""
              />
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-bold truncate">{m.title}</h3>
              <span className="hint">
                {m.releaseDate?.slice(0, 4) ?? "Termin offen"} ·{" "}
                {m.mediaType === "movie" ? "Film" : "Serie"}
                {ratings.has(key(m)) ? " · " + ratings.get(key(m)) + "/10" : ""}
              </span>
            </div>
            <div className="text-primary font-bold text-sm text-right">
              {seen.has(key(m)) && <Check size={18} aria-label="Gesehen" className="ml-auto" />}
              {m.matchScore?.score != null && m.matchScore.score + "%"}
            </div>
          </Link>
        ))}
      </div>
    </Page>
  );
}
