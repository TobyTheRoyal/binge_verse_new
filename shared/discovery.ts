import type { MediaType } from "./catalog.js";
export const accents = {
  green: ["Mint", "#00ed82"],
  blue: ["Eisblau", "#6bd5ff"],
  violet: ["Flieder", "#c0a3ff"],
  amber: ["Gold", "#ffcd65"],
  pink: ["Rosé", "#ff95bc"],
} as const;
export const moods = {
  any: "Überrasch mich",
  suspense: "Spannend",
  funny: "Lustig",
  emotional: "Emotional",
  dark: "Düster",
};
export const audiences = { solo: "Alleine", pair: "Zu zweit", family: "Familie" };
type SagaPart = { mediaType: MediaType; tmdbId: number };
type Saga = {
  id: string;
  name: string;
  brand?: string;
  description?: string;
  parts: SagaPart[];
};
export const DCU_NAME = "DC Universe (DCU)";
const films = (ids: number[]): SagaPart[] => ids.map((tmdbId) => ({ mediaType: "movie", tmdbId }));
// The order is a viewing suggestion. TMDB uses separate ID spaces for movies and TV.
export const sagas: readonly Saga[] = [
  {
    id: "marvel",
    brand: "Marvel",
    name: "Marvel Cinematic Universe",
    parts: films([
      1771, 299537, 1726, 10138, 1724, 10195, 24428, 68721, 76338, 100402, 118340, 283995, 99861,
      102899, 271110, 497698, 284054, 315635, 284052, 284053, 363088, 299536, 299534, 566525,
      524434, 429617, 634649, 453395, 616037, 505642, 640146, 447365, 609681, 533535, 822119,
      986056, 617126,
    ]),
  },
  {
    id: "dcu",
    name: DCU_NAME,
    brand: "DC",
    description:
      "Filme und Serien von DC Studios in empfohlener Reihenfolge. Peacemaker gehört ab Staffel 2 zum DCU. Im Tracker zählt die Serie einmal.",
    parts: [
      { mediaType: "tv", tmdbId: 219543 }, // Creature Commandos
      { mediaType: "movie", tmdbId: 1061474 }, // Superman
      { mediaType: "tv", tmdbId: 110492 }, // Peacemaker
      { mediaType: "movie", tmdbId: 1081003 }, // Supergirl
      { mediaType: "tv", tmdbId: 95350 }, // Lanterns
      { mediaType: "movie", tmdbId: 1400940 }, // Clayface
      { mediaType: "movie", tmdbId: 1523140 }, // Man of Tomorrow
    ],
  },
  {
    id: "dc",
    brand: "DC",
    name: "DC Extended Universe",
    parts: films([
      297762, 464052, 49521, 209112, 297761, 141052, 297802, 287947, 495764, 436969, 436270, 594767,
      298618, 565770, 572802,
    ]),
  },
  {
    id: "star-wars",
    name: "Star Wars",
    parts: films([1893, 1894, 12180, 1895, 348350, 330459, 11, 1891, 1892, 140607, 181808, 181812]),
  },
  {
    id: "hogwarts",
    name: "Harry Potter & Phantastische Tierwesen",
    parts: films([259316, 338952, 338953, 671, 672, 673, 674, 675, 767, 12444, 12445]),
  },
  {
    id: "fast",
    name: "Fast & Furious",
    parts: films([9799, 584, 13804, 51497, 82992, 9615, 168259, 337339, 384018, 385128, 385687]),
  },
  {
    id: "bond",
    name: "James Bond",
    parts: films([
      646, 657, 658, 660, 667, 668, 681, 253, 682, 691, 699, 698, 700, 707, 708, 709, 710, 714,
      36643, 36669, 36557, 10764, 37724, 206647, 370172,
    ]),
  },
];
export function sagasFor(mediaType: MediaType, tmdbId: number) {
  return sagas.filter((s) => s.parts.some((p) => p.mediaType === mediaType && p.tmdbId === tmdbId));
}
export const mediaKey = (type: string, id: number) => type + ":" + id;
