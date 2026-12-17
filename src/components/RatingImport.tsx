import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { graphqlClient } from "@/lib/graphql";
import { parseRatings } from "@/lib/import-ratings";
import { invalidateViewingData } from "@/lib/query-invalidation";
import type { ImportRow, ImportResult } from "../../shared/api.generated";
type Row = { input: ImportRow; result: ImportResult };
export function RatingImport() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const client = useQueryClient();
  const ready = rows.filter((r) => r.result.status === "Bereit");
  async function run(source: File | Row[]) {
    const preview = !Array.isArray(source);
    setError("");
    setBusy("Datei wird geprüft …");
    if (preview) setRows([]);
    try {
      const inputs = Array.isArray(source)
        ? source.map((r) => r.input)
        : parseRatings(await source.text());
      const results: Row[] = [];
      for (let i = 0; i < inputs.length; i += 25) {
        setBusy(
          (preview ? "Prüfe " : "Importiere ") +
            Math.min(i + 25, inputs.length) +
            " von " +
            inputs.length,
        );
        const batch = inputs.slice(i, i + 25);
        const response = await graphqlClient.request<{ importRatings: ImportResult[] }>(
          "mutation Import($rows:[ImportRow!]!,$preview:Boolean!){ importRatings(rows:$rows,preview:$preview){title matched status} }",
          { rows: batch, preview },
        );
        response.importRatings.forEach((result, j) => results.push({ input: batch[j], result }));
        if (!preview)
          setRows([
            ...results,
            ...ready.slice(results.length),
            ...rows.filter((r) => r.result.status !== "Bereit"),
          ]);
      }
      if (preview) setRows(results);
    } catch (e) {
      setError(
        e instanceof Error && e.message.length < 110
          ? e.message
          : "Import unterbrochen. Bereits gespeicherte Bewertungen bleiben erhalten. Bitte erneut versuchen.",
      );
    } finally {
      if (!preview) void invalidateViewingData(client);
      setBusy("");
    }
  }
  return (
    <section className="panel">
      <h2>Bewertungen importieren</h2>
      <p className="hint">
        Wähle die CSV aus deinem IMDb-Export oder die entpackte ratings.csv von Letterboxd. Fünf
        Sterne entsprechen zehn Punkten. Vorhandene Bewertungen bleiben erhalten. Importierte Filme
        zählen am Bewertungsdatum als gesehen. Für Serien wird nur die Bewertung übernommen.
      </p>
      <input
        aria-label="Bewertungsdatei"
        className="max-w-full text-sm file:mr-3 file:rounded-full file:bg-primary file:text-primary-foreground file:px-4 file:py-2 file:font-bold"
        type="file"
        accept=".csv,text/csv"
        disabled={!!busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void run(file);
          e.target.value = "";
        }}
      />
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {!!rows.length && (
        <>
          <p role="status">
            {ready.length} bereit · {rows.filter((r) => r.result.status === "Importiert").length}{" "}
            importiert ·{" "}
            {rows.filter((r) => !["Bereit", "Importiert"].includes(r.result.status)).length}{" "}
            übersprungen
          </p>
          <div className="max-h-60 overflow-auto">
            {rows.map(({ result, input }, i) => (
              <div className="entry" key={i}>
                <span>
                  {result.title}
                  {result.matched && result.title !== result.matched
                    ? " → " + result.matched
                    : ""}{" "}
                  · {input.rating}/10
                </span>
                <span>{result.status}</span>
              </div>
            ))}
          </div>
          {ready.length > 0 && (
            <button
              className="primary-action px-4"
              disabled={!!busy}
              onClick={() => void run(ready)}
            >
              Jetzt importieren ({ready.length})
            </button>
          )}
        </>
      )}
    </section>
  );
}
