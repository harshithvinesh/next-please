// Rough wait in minutes: everyone ahead takes an average visit, less the time the current one has already had.
export function waitMinutes({ ahead, avgSecs, since }) {
  const current = since === null || since === undefined ? 0 : Math.max(0, avgSecs - since)
  return Math.round((ahead * avgSecs + current) / 60)
}
export function waitText(min) {
  if (min < 2) return 'any moment now'
  if (min < 60) return `about ${min < 10 ? min : Math.round(min / 5) * 5} min`
  const h = Math.floor(min / 60), m = Math.round((min % 60) / 10) * 10
  return m === 60 ? `about ${h + 1} hr` : `about ${h} hr${m ? ` ${m} min` : ''}`
}
