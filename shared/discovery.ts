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
// Curated story order for the listed feature films. Parallel stories use a suggested order.
export const sagas = [
  {
    id: "marvel",
    name: "Marvel Cinematic Universe",
    parts: [
      1771, 299537, 1726, 10138, 1724, 10195, 24428, 68721, 76338, 100402, 118340, 283995, 99861,
      102899, 271110, 497698, 284054, 315635, 284052, 284053, 363088, 299536, 299534, 566525,
      524434, 429617, 634649, 453395, 616037, 505642, 640146, 447365, 609681, 533535, 822119,
      986056, 617126,
    ],
  },
  {
    id: "dc",
    name: "DC Extended Universe",
    parts: [
      297762, 464052, 49521, 209112, 297761, 141052, 297802, 287947, 495764, 436969, 436270, 594767,
      298618, 565770, 572802,
    ],
  },
  {
    id: "star-wars",
    name: "Star Wars",
    parts: [1893, 1894, 12180, 1895, 348350, 330459, 11, 1891, 1892, 140607, 181808, 181812],
  },
  {
    id: "hogwarts",
    name: "Harry Potter & Phantastische Tierwesen",
    parts: [259316, 338952, 338953, 671, 672, 673, 674, 675, 767, 12444, 12445],
  },
  {
    id: "fast",
    name: "Fast & Furious",
    parts: [9799, 584, 13804, 51497, 82992, 9615, 168259, 337339, 384018, 385128, 385687],
  },
  {
    id: "bond",
    name: "James Bond",
    parts: [
      646, 657, 658, 660, 667, 668, 681, 253, 682, 691, 699, 698, 700, 707, 708, 709, 710, 714,
      36643, 36669, 36557, 10764, 37724, 206647, 370172,
    ],
  },
] as const;
export const mediaKey = (type: string, id: number) => type + ":" + id;
