import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./auth-context";
import { graphqlClient } from "./graphql";
import { useRatings, useWatchProgressList } from "./user-data";
import { mediaKey } from "../../shared/discovery";
import type { Library, LibraryEdit, YearReview, MediaItem } from "../../shared/api.generated";
const fields =
  "providers accent lists entries { tmdbId mediaType title posterPath lists note review hidden }";
export function useLibrary() {
  const { user } = useAuth();
  const client = useQueryClient();
  const queryKey = ["library", user?.id];
  const query = useQuery({
    queryKey,
    enabled: !!user,
    staleTime: 60000,
    queryFn: async () =>
      (
        await graphqlClient.request<{ library: Library }>(
          "query Library { library { " + fields + " } }",
        )
      ).library,
  });
  const save = useMutation({
    mutationFn: async (input: LibraryEdit) =>
      (
        await graphqlClient.request<{ editLibrary: Library }>(
          "mutation SaveLibrary($input:LibraryEdit!){editLibrary(input:$input){" + fields + "}}",
          { input },
        )
      ).editLibrary,
    onSuccess: (library, input) => {
      client.setQueryData(queryKey, library);
      if (input.hidden != null)
        void client.invalidateQueries({
          predicate: (q) =>
            ["home-taste-dna", "taste-dna", "details", "tonight"].includes(String(q.queryKey[0])),
        });
    },
  });
  return { ...query, save };
}
export function useViewing() {
  const { titleItems } = useRatings();
  const { items } = useWatchProgressList();
  const { data } = useLibrary();
  const ratings = new Map(titleItems.map((r) => [mediaKey(r.media_type, r.id), r.rating]));
  const seen = new Set([
    ...ratings.keys(),
    ...items.filter((p) => p.status === "COMPLETED").map((p) => mediaKey(p.media_type, p.id)),
  ]);
  const hidden = new Set(
    data?.entries.filter((e) => e.hidden).map((e) => mediaKey(e.mediaType, e.tmdbId)),
  );
  return { ratings, seen, hidden, library: data };
}
export function useYearReview(year?: number) {
  const { user } = useAuth();
  const title =
    "id tmdbId mediaType title seasonNumber rating seasonAirDate posterPath releaseDate voteAverage addedAt ratedAt";
  return useQuery({
    queryKey: ["yearReview", user?.id, year],
    enabled: !!user,
    staleTime: 60000,
    queryFn: async () =>
      (
        await graphqlClient.request<{ yearReview: YearReview }>(
          `query Review($year:Int){yearReview(year:$year){
 years minutes missingRuntimes days { date movies episodes ratings minutes }
 topMovies { ${title} } topSeries { ${title} } seasons { ${title} }
 distribution {rating count} actors {id name count average} universes {id name count average} periods {year count average genres}
 }}`,
          { year },
        )
      ).yearReview,
  });
}
export function useWatchlistMatches() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["watchlistMatches", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const data = await graphqlClient.request<{
        watchlistMatches: Pick<MediaItem, "id" | "mediaType" | "matchScore">[];
      }>("query WatchlistScores {watchlistMatches{id mediaType matchScore{score}}}");
      return new Map(
        data.watchlistMatches.map((m) => [mediaKey(m.mediaType, m.id), m.matchScore?.score]),
      );
    },
  });
}
