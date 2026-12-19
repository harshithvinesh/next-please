// Rough wait in minutes: everyone ahead takes an average visit, less the time the current one has already had.
export function waitMinutes({ ahead, avgSecs, since }) {
  const current = since === null || since === undefined ? 0 : Math.max(0, avgSecs - since)
  return Math.round((ahead * avgSecs + current) / 60)
}
// Round it (5s under an hour, 10s above) and say it in the patient's language.
export function waitText(min, t) {
  if (min < 2) return t.soon
  const m = min < 10 ? min : Math.round(min / 5) * 5
  if (m < 60) return t.mins(m)
  const tens = Math.round(min / 10)
  return t.hours(Math.floor(tens / 6), (tens % 6) * 10)
}
