/** Every date on this site is India time, wherever the browser is. */
const ZONE = "Asia/Kolkata";
const DAY_MS = 86_400_000;

const dayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: ZONE, day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("en-IN", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** "16 Jan" */
export const formatDay = (iso: string) => dayFormat.format(new Date(iso));

/** "16 Jan, 8:00 pm" */
export const formatMoment = (iso: string) => `${formatDay(iso)}, ${timeFormat.format(new Date(iso)).toLowerCase()}`;

/** The India calendar day, as a date input wants it: "2027-01-16" */
export const dayOf = (moment: string | Date) => isoDay.format(new Date(moment));

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Every deadline falls at 8 in the evening, India time. */
export const deadlineOn = (day: string) => `${day}T20:00:00+05:30`;
