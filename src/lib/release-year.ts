// TMDB dates are calendar dates. Reading the year directly avoids time zone shifts.
export function releaseYear(date: string | null | undefined) {
  return date?.match(/^(\d{4})(?:-\d{2}-\d{2})?$/)?.[1] ?? null;
}
