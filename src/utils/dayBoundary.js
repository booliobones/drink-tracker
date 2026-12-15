export const DAY_CUTOFF_HOURS = 2

// A drink logged before 2am belongs to the previous calendar day
// (e.g. 1am Sunday counts as Saturday night). Use this instead of
// `new Date(timestamp)` anywhere a "day" or "week" boundary is computed,
// so the cutoff is consistent across the whole app.
export function effectiveDay(timestamp) {
  const d = new Date(new Date(timestamp).getTime() - DAY_CUTOFF_HOURS * 60 * 60 * 1000)
  d.setHours(0, 0, 0, 0)
  return d
}
