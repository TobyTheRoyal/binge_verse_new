import { useState } from "react";
import { useLibrary } from "@/lib/extras";
import type { SavedItemInput, LibraryEntry } from "../../shared/api.generated";
import { Link } from "@/lib/navigation";
import { ListPlus, EyeOff } from "lucide-react";

export function NewList({ save }: { save: ReturnType<typeof useLibrary>["save"] }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) save.mutate({ addList: name }, { onSuccess: () => setName("") });
      }}
    >
      <input
        aria-label="Listenname"
        maxLength={60}
        className="field flex-1"
        placeholder="Neue Liste"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button disabled={save.isPending || !name.trim()} className="choice">
        Liste anlegen
      </button>
    </form>
  );
}
export function TitleTools({ item }: { item: SavedItemInput }) {
  const [open, setOpen] = useState(false);
  const { data, save, isError } = useLibrary();
  const entry = data?.entries.find(
    (e) => e.tmdbId === item.tmdbId && e.mediaType === item.mediaType,
  );
  if (!data) return isError ? <p role="alert">Bibliothek nicht verfügbar.</p> : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className="choice" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ListPlus size={16} />
          Listen & Notizen{entry?.lists.length ? " · " + entry.lists.length : ""}
        </button>
        <button
          className="choice"
          aria-pressed={!!entry?.hidden}
          disabled={save.isPending}
          onClick={() => save.mutate({ item, hidden: !entry?.hidden })}
        >
          <EyeOff size={16} />
          {entry?.hidden ? "Wieder empfehlen" : "Kein Interesse"}
        </button>
      </div>
      {open && (
        <div className="panel">
          <div className="flex flex-wrap gap-2">
            {data.lists.map((list) => (
              <button
                key={list}
                className="choice"
                disabled={save.isPending}
                aria-pressed={!!entry?.lists.includes(list)}
                onClick={() =>
                  save.mutate({
                    item,
                    lists: entry?.lists.includes(list)
                      ? entry.lists.filter((l) => l !== list)
                      : [...(entry?.lists ?? []), list],
                  })
                }
              >
                {list}
              </button>
            ))}
          </div>
          <NewList save={save} />
          <Notes item={item} entry={entry} save={save} />
          <Link className="text-sm text-primary" href="/library">
            Meine Bibliothek →
          </Link>
        </div>
      )}
      {save.isError && <p role="alert">Speichern fehlgeschlagen. Bitte erneut versuchen.</p>}
    </div>
  );
}
function Notes({
  item,
  entry,
  save,
}: {
  item: SavedItemInput;
  entry?: LibraryEntry;
  save: ReturnType<typeof useLibrary>["save"];
}) {
  const [note, setNote] = useState(entry?.note ?? "");
  const [review, setReview] = useState(entry?.review ?? "");
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ item, note, review }, { onSuccess: () => setSaved(true) });
      }}
    >
      <label className="block text-sm">
        Private Notiz
        <textarea
          className="field mt-1 w-full"
          maxLength={4000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <label className="block text-sm">
        Spoilerfreies Kurzreview
        <textarea
          className="field mt-1 w-full"
          maxLength={2000}
          value={review}
          onChange={(e) => {
            setReview(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <p className="hint">Nur für dich sichtbar.</p>
      <button className="primary-action px-4" disabled={save.isPending}>
        Texte speichern
      </button>
      {saved && (
        <span className="ml-2 text-sm text-primary" role="status">
          Gespeichert
        </span>
      )}
    </form>
  );
}
