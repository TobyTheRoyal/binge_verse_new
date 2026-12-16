import { useState } from "react";
import { ChevronDown, Clapperboard, Film, Layers, Lightbulb, Orbit, UserRound } from "lucide-react";
import type { MatchFactor } from "../../shared/api.generated";
import type { MatchScore } from "@/lib/tmdb.functions";
import { Link } from "@/lib/navigation";

const categories = {
  FRANCHISE: ["Franchise", Orbit],
  COLLECTION: ["Filmreihe", Layers],
  ACTOR: ["Besetzung", UserRound],
  DIRECTOR: ["Regie", Clapperboard],
  CREATOR: ["Serienidee", Clapperboard],
  STORY: ["Thema", Lightbulb],
  GENRE: ["Genre", Film],
} as const;

const number = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 });

function description({ kind, name, count, highCount }: MatchFactor) {
  const titles = count === 1 ? "einen weiteren Titel" : `${count} weitere Titel`;
  const summary = {
    FRANCHISE: `Du hast ${titles} von ${name} bewertet.`,
    COLLECTION: `Du hast ${titles} aus dieser Reihe bewertet.`,
    ACTOR: `Du hast ${titles} mit ${name} bewertet.`,
    DIRECTOR: `Von ${name} hast du ${titles} bewertet.`,
    CREATOR: `Von ${name} hast du ${titles} bewertet.`,
    STORY: `Du hast ${titles} zu diesem Thema bewertet.`,
    GENRE: `Du hast ${titles} in diesem Genre bewertet.`,
  }[kind];
  if (count === 1) return summary;
  if (!highCount) return `${summary} Alle lagen unter 8/10.`;
  if (highCount === count) return `${summary} Alle bekamen mindestens 8/10.`;
  return `${summary} ${highCount} davon ${highCount === 1 ? "bekam" : "bekamen"} mindestens 8/10.`;
}

function FactorRow({ factor }: { factor: MatchFactor }) {
  const [category, Icon] = categories[factor.kind];
  const preference = factor.preferenceScore;
  return (
    <li className="flex items-start gap-3 py-4">
      <Icon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{category}</span>
          <span aria-hidden="true">·</span>
          {preference == null ? (
            <span>Gemeinsamkeit ohne eigenen Bonus</span>
          ) : preference > 50 ? (
            <span className="text-primary">Stärkt den Match</span>
          ) : preference < 50 ? (
            <span className="text-gold">Dämpft den Match</span>
          ) : (
            <span>Neutral</span>
          )}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-bold">
          <span className="text-foreground [overflow-wrap:anywhere]">{factor.name}</span>
          {factor.count > 1 && (
            <span className="text-xs tabular-nums text-gold">
              Ø {number.format(factor.averageRating)}/10
            </span>
          )}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{description(factor)}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
          {factor.examples.map((item) => (
            <Link
              key={`${item.mediaType}-${item.tmdbId}`}
              href={`/title/${item.mediaType}/${item.tmdbId}`}
              className="max-w-full text-xs font-semibold leading-5 text-foreground hover:text-primary [overflow-wrap:anywhere]"
            >
              <span className="underline decoration-muted-foreground/50 underline-offset-4">
                {item.title}
              </span>{" "}
              <span className="whitespace-nowrap text-gold">{number.format(item.rating)}/10</span>
            </Link>
          ))}
        </div>
      </div>
    </li>
  );
}

export function MatchExplanation({ score }: { score: MatchScore }) {
  const [showAll, setShowAll] = useState(false);
  const info = score.explanation;
  const factors = info?.factors ?? [];
  const visible = showAll ? factors : factors.slice(0, 3);
  return (
    <details className="group/match max-w-xl rounded-2xl border border-border bg-surface/95 px-4">
      <summary className="flex cursor-pointer items-center justify-between gap-2 py-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
        Warum dieser Match?
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open/match:rotate-180"
        />
      </summary>
      {!info ? (
        <p className="pb-4 text-sm text-muted-foreground">{score.reasons.join(" ")}</p>
      ) : (
        <div className="pb-4">
          {info.ratingReason && <p className="pb-3 text-sm leading-relaxed">{info.ratingReason}</p>}
          {factors.length ? (
            <>
              <ul className="divide-y divide-border border-y border-border">
                {visible.map((factor) => (
                  <FactorRow key={`${factor.kind}-${factor.name}`} factor={factor} />
                ))}
              </ul>
              {factors.length > 3 && (
                <button
                  type="button"
                  aria-expanded={showAll}
                  onClick={() => setShowAll(!showAll)}
                  className="min-h-10 text-xs font-bold text-primary hover:underline"
                >
                  {showAll ? "Weniger anzeigen" : `Alle ${factors.length} Gemeinsamkeiten anzeigen`}
                </button>
              )}
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {info.comparisonCount === 1
                  ? "Ein anderer Titel wurde verglichen."
                  : `${info.comparisonCount} andere Titel wurden verglichen.`}{" "}
                Wir berücksichtigen bis zu 80 zuletzt bewertete Titel. Jede Serie zählt einmal.
              </p>
            </>
          ) : (
            <p className="pb-2 text-sm text-muted-foreground">
              Für diesen Titel haben wir in den verfügbaren Daten noch keine gemeinsamen Merkmale
              mit deinen anderen bewerteten Titeln gefunden.
            </p>
          )}
          <div className="mt-3 space-y-1 rounded-xl bg-background/70 p-3 text-xs leading-relaxed">
            <div className="flex justify-between gap-3 font-bold">
              <span>
                {score.similarUserScore == null && score.communityScore == null
                  ? "TasteDNA-Prognose"
                  : "Prognose"}
              </span>
              <span>{info.prediction} %</span>
            </div>
            {(score.similarUserScore != null || score.communityScore != null) && (
              <div className="flex justify-between gap-3 text-muted-foreground">
                <span>TasteDNA</span>
                <span>{score.tasteScore} %</span>
              </div>
            )}
            {score.similarUserScore != null && (
              <div className="flex justify-between gap-3 text-muted-foreground">
                <span>Ähnlicher Geschmack ({score.similarUserCount})</span>
                <span>{score.similarUserScore} %</span>
              </div>
            )}
            {score.communityScore != null && (
              <div className="flex justify-between gap-3 text-muted-foreground">
                <span>Community ({score.communityRatingCount})</span>
                <span>{score.communityScore} %</span>
              </div>
            )}
            <p className="pt-1 text-muted-foreground">
              In die TasteDNA fließen auch Beliebtheit und die TMDB-Bewertung ein.
              {info.ratingReason &&
                " Für je fünf Prozentpunkte über oder unter 50 % steigt oder sinkt der Match um einen Prozentpunkt."}
            </p>
          </div>
        </div>
      )}
    </details>
  );
}
