// A high average for a genre, theme or person remains positive even for
// viewers who tend to give high ratings across their whole library.
export function preferenceScore(totalAffinity: number, averageRating: number, confidence: number) {
  const affinity = averageRating >= 7 ? Math.max(totalAffinity, averageRating - 7) : totalAffinity;
  return Math.round(Math.max(0, Math.min(100, 50 + affinity * 12 * confidence)));
}

export function personalMatch(prediction: number, rating: number | undefined) {
  if (rating == null) return { score: prediction, reason: null };

  // A neutral prediction leaves the rating unchanged. The full prediction
  // range can shift the result by at most ten percentage points either way.
  const base = Math.round(rating * 10);
  const score = Math.max(0, Math.min(100, Math.round(base + (prediction - 50) / 5)));
  const change = score - base;
  const points = Math.abs(change) === 1 ? "Prozentpunkt" : "Prozentpunkte";
  const reason = `Deine Bewertung von ${String(rating).replace(".", ",")}/10 ist die Basis.`;
  return {
    score,
    reason:
      change === 0
        ? reason
        : `${reason} Die weiteren Faktoren ${change > 0 ? "erhöhen" : "senken"} den Match um ${Math.abs(change)} ${points}.`,
  };
}
