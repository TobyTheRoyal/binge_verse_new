import { useEffect, type ReactNode } from "react";
import { useLibrary } from "@/lib/extras";
import { Link } from "@/lib/navigation";
import { useAuth } from "@/lib/auth-context";
import { accents } from "../../shared/discovery";
import { STREAMING_PROVIDERS } from "../../shared/catalog";
import { ChartNoAxesCombined, Library, Clapperboard, Popcorn } from "lucide-react";

export function Accent() {
  const { data } = useLibrary();
  const color = accents[data?.accent as keyof typeof accents]?.[1];
  useEffect(() => {
    if (!color) return;
    const root = document.documentElement.style;
    root.setProperty("--primary", color);
    root.setProperty("--ring", color);
    return () => {
      root.removeProperty("--primary");
      root.removeProperty("--ring");
    };
  }, [color]);
  return null;
}
export function QuickLinks() {
  const { user } = useAuth();
  return (
    <nav
      aria-label="Entdecken und verwalten"
      className={"grid grid-cols-2 gap-2 " + (user ? "lg:grid-cols-4" : "")}
    >
      <Link href="/tonight" className="quicklink bg-primary text-primary-foreground">
        <Popcorn />
        Was schaue ich heute?
      </Link>
      <Link href="/explore" className="quicklink bg-surface">
        <Clapperboard />
        Filmreihen & Personen
      </Link>
      {user && (
        <>
          <Link href="/stats" className="quicklink bg-surface">
            <ChartNoAxesCombined />
            BingeStats & Wrapped
          </Link>
          <Link href="/library" className="quicklink bg-surface">
            <Library />
            Meine Bibliothek
          </Link>
        </>
      )}
    </nav>
  );
}
export function Page({
  title,
  children,
  personal = false,
}: {
  title: string;
  children: ReactNode;
  personal?: boolean;
}) {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
      {personal && !user ? (
        <Link className="primary-action px-5" href="/auth">
          Für dein Profil anmelden
        </Link>
      ) : (
        children
      )}
    </div>
  );
}
export function Providers({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="flex flex-wrap gap-2">
      <legend className="mb-3 text-sm text-muted-foreground">
        Streaming in Österreich · ohne Auswahl alle Anbieter
      </legend>
      {STREAMING_PROVIDERS.map((p) => (
        <button
          type="button"
          className="choice"
          key={p.id}
          aria-pressed={value.includes(p.id)}
          onClick={() =>
            onChange(value.includes(p.id) ? value.filter((id) => id !== p.id) : [...value, p.id])
          }
        >
          {p.name}
        </button>
      ))}
    </fieldset>
  );
}
export function LoadState({ error }: { error: boolean }) {
  return (
    <p role="status" className="py-6 text-muted-foreground">
      {error ? "Daten konnten nicht geladen werden. Bitte versuche es erneut." : "Wird geladen …"}
    </p>
  );
}
