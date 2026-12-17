import type { ImportRow } from "../../shared/api.generated";

function csv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === ",") {
      row.push(value);
      value = "";
    } else if (!quoted && (c === "\n" || c === "\r")) {
      row.push(value);
      if (row.some((s) => s.trim())) rows.push(row);
      row = [];
      value = "";
    } else value += c;
  }
  if (quoted) throw new Error("Unvollständige CSV-Datei.");
  row.push(value);
  if (row.some((s) => s.trim())) rows.push(row);
  return rows;
}
export function parseRatings(text: string): ImportRow[] {
  const [head, ...rows] = csv(text.replace(/^\uFEFF/, ""));
  const headers = head?.map((h) => h.trim().toLowerCase()) ?? [];
  const imdb = headers.includes("your rating") && headers.includes("const");
  if (!imdb && !["name", "rating", "year"].every((key) => headers.includes(key)))
    throw new Error("Bitte eine Bewertungs-CSV von IMDb oder Letterboxd auswählen.");
  if (!rows.length) throw new Error("Keine Bewertungen gefunden.");
  return rows.map((row) => {
    const read = (name: string) => row[headers.indexOf(name)]?.trim() ?? "";
    const rating = Number(read(imdb ? "your rating" : "rating")) * (imdb ? 1 : 2);
    const year = read("year");
    return {
      title: read(imdb ? "title" : "name"),
      year: /^\d{4}$/.test(year) ? Number(year) : null,
      imdbId: imdb ? read("const") || "invalid" : null,
      rating: Number.isFinite(rating) ? rating : 0,
      date: read(imdb ? "date rated" : "date") || null,
    };
  });
}
