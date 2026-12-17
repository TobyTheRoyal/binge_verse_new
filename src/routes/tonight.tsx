import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Page, Providers, LoadState } from "@/components/Discovery";
import { useLibrary } from "@/lib/extras";
import { useAuth } from "@/lib/auth-context";
import { graphqlClient } from "@/lib/graphql";
import { MEDIA_FIELDS } from "@/lib/tmdb.functions";
import { Link } from "@/lib/navigation";
import { posterUrl } from "@/lib/media-assets";
import { moods, audiences } from "../../shared/discovery";
import type { TonightFilter, MediaItem } from "../../shared/api.generated";
import { Sparkles } from "lucide-react";

export default function TonightPage() {
  const { data, isError } = useLibrary();
  const { user } = useAuth();
  return (
    <Page personal title="Was schaue ich heute?">
      {data ? <Picker key={user?.id} providers={data.providers} /> : <LoadState error={isError} />}
    </Page>
  );
}
function Picker({ providers }: { providers: string[] }) {
  const { user } = useAuth();
  const [filter, set] = useState<TonightFilter>({
    media: "movie",
    mood: "any",
    minutes: 120,
    minimum: 0,
    providers,
    audience: "solo",
    hideSeen: true,
  });
  const [submitted, submit] = useState<TonightFilter>();
  const result = useQuery({
    enabled: !!submitted,
    queryKey: ["tonight", user?.id, submitted],
    queryFn: async () =>
      (
        await graphqlClient.request<{ tonight: MediaItem[] }>(
          `query Tonight($filter:TonightFilter!){tonight(filter:$filter){${MEDIA_FIELDS}}}`,
          { filter: submitted },
        )
      ).tonight,
  });
  function update(patch: Partial<TonightFilter>) {
    set({ ...filter, ...patch });
    submit(undefined);
  }
  return (
    <>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (submitted) void result.refetch();
          else submit(filter);
        }}
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="choice"
            aria-pressed={filter.media === "movie"}
            onClick={() => update({ media: "movie" })}
          >
            Film
          </button>
          <button
            type="button"
            className="choice"
            aria-pressed={filter.media === "tv"}
            onClick={() => update({ media: "tv" })}
          >
            Serie starten
          </button>
        </div>
        <h2>Worauf hast du Lust?</h2>
        <div className="flex flex-wrap gap-2">
          {Object.entries(moods).map(([mood, name]) => (
            <button
              type="button"
              className="choice"
              key={mood}
              aria-pressed={filter.mood === mood}
              onClick={() => update({ mood })}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm">
            {filter.media === "movie"
              ? "Maximale Filmlänge in Minuten"
              : "Pilotfolge in Minuten, maximal"}
            <input
              className="field mt-2 w-full"
              type="number"
              min={1}
              max={600}
              required
              value={filter.minutes || ""}
              onChange={(e) => update({ minutes: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            Mindestens {filter.minimum} % Match
            <input
              type="range"
              className="mt-2 h-11 w-full accent-primary"
              step="5"
              min="0"
              max="100"
              value={filter.minimum}
              onChange={(e) => update({ minimum: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            Wer schaut mit?
            <select
              className="field mt-2 w-full"
              value={filter.audience}
              onChange={(e) => update({ audience: e.target.value })}
            >
              {Object.entries(audiences).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {filter.audience !== "solo" && (
          <p className="hint">
            {filter.audience === "family"
              ? "Nur Titel aus dem Genre Familie. Bitte beachte zusätzlich die Altersfreigabe."
              : "Komödien und Romanzen bekommen einen kleinen Vorrang. Die Matches basieren auf deinem Profil."}
          </p>
        )}
        <Providers value={filter.providers} onChange={(providers) => update({ providers })} />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={filter.hideSeen}
            onChange={(e) => update({ hideSeen: e.target.checked })}
          />
          Gesehenes ausblenden
        </label>
        <button className="primary-action px-5" disabled={result.isFetching}>
          <Sparkles size={16} />
          {filter.media === "movie" ? "Drei Filme finden" : "Drei Serien finden"}
        </button>
      </form>
      {submitted &&
        (result.isFetching || result.isError ? (
          <LoadState error={result.isError} />
        ) : !result.data?.length ? (
          <div className="panel">
            Keine passenden {filter.media === "movie" ? "Filme" : "Serien"} gefunden. Erhöhe die
            Laufzeit, senke den Mindest-Match oder wähle mehr Anbieter.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {result.data.map((m) => (
              <Link
                className="panel hover:border-primary"
                key={m.id}
                href={"/title/" + m.mediaType + "/" + m.id}
              >
                <div className="flex items-center gap-4">
                  {m.posterPath && (
                    <img
                      className="w-20 rounded-lg"
                      src={posterUrl(m.posterPath, "w185")!}
                      alt=""
                    />
                  )}
                  <div>
                    {m.matchScore?.score != null && (
                      <strong className="text-primary">{m.matchScore.score}% Match</strong>
                    )}
                    <h2>{m.title}</h2>
                    <p className="hint">{m.matchScore?.reasons[0]}</p>
                  </div>
                </div>
                <p className="line-clamp-3 text-sm">{m.overview}</p>
                <p className="hint">
                  {m.matchScore?.reasons.slice(1, 3).join(" ") ||
                    "Passt zu deiner Auswahl für heute."}
                </p>
                <span className="inline-block text-sm text-primary">Details ansehen →</span>
              </Link>
            ))}
          </div>
        ))}
    </>
  );
}
