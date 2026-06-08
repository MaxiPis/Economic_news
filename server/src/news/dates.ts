// Dates in Chilean time. A "day" is always YYYY-MM-DD text.

/** Date and time in Chile, for example "2026-12-30 08:15". */
export const chileTime = (date: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }).format(date);

export const chileDay = (date: Date) => chileTime(date).slice(0, 10);

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** Last second of a day in Chile. Tries the country's two time offsets (winter and summer). */
export function endOfDay(day: string): Date {
  const options = ['-04:00', '-03:00'].map((offset) => new Date(`${day}T23:59:59${offset}`));
  const end = options.find((f) => !Number.isNaN(f.getTime()) && chileTime(f) === `${day} 23:59`);
  if (!end) throw new Error(`"${day}" is not a valid date. Use the format YYYY-MM-DD.`);
  return end;
}
