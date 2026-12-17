import { useEffect, useMemo, useState } from "react";
import { useViewing } from "@/lib/extras";
import { mediaKey } from "../../shared/discovery";
import { useRatings } from "@/lib/user-data";
import { useAuth } from "@/lib/auth-context";
import { getRecommendationsFor, type MediaItem } from "@/lib/tmdb.functions";
import { MediaRow } from "./MediaRow";

export function RecommendedRow() {
  const { seen, hidden } = useViewing();
  const { user } = useAuth();
  const { titleItems: items } = useRatings();
  const [recs, setRecs] = useState<MediaItem[]>([]);

  const seed = useMemo(() => {
    if (!items.length) return null;
    return [...items].sort((a, b) => b.rating - a.rating)[0] ?? null;
  }, [items]);

  useEffect(() => {
    if (!user || !seed) {
      setRecs([]);
      return;
    }

    let isActive = true;

    getRecommendationsFor({ data: { media: seed.media_type, id: seed.id } })
      .then((result) => {
        if (isActive) setRecs(result as MediaItem[]);
      })
      .catch(() => {
        if (isActive) setRecs([]);
      });

    return () => {
      isActive = false;
    };
  }, [user, seed]);

  const visible = recs.filter(
    (m) => !seen.has(mediaKey(m.media_type, m.id)) && !hidden.has(mediaKey(m.media_type, m.id)),
  );
  if (!user || !seed || seed.rating < 7 || visible.length === 0) return null;
  return (
    <MediaRow
      title="Empfohlen für dich"
      subtitle={`Weil du "${seed.title}" mochtest`}
      items={visible}
    />
  );
}
