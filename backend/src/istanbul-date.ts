/** İstanbul takvimine göre bugünün tarihi (YYYY-MM-DD). UTC günü gece 03.00'e kadar dünü gösterir. */
export function istanbulToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
