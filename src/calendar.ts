export function addDays(day: string, amount: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date + amount));
  const monthText = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dateText = String(utc.getUTCDate()).padStart(2, "0");
  return `${utc.getUTCFullYear()}-${monthText}-${dateText}`;
}

export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

function zoneOffsetMs(instant: Date, timeZone: string): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const parts = Object.fromEntries(formatted.map((part) => [part.type, part.value]));
  let hour = Number(parts.hour);
  let day = Number(parts.day);
  let month = Number(parts.month);
  let year = Number(parts.year);
  if (hour === 24) {
    hour = 0;
    const rolled = new Date(Date.UTC(year, month - 1, day + 1));
    year = rolled.getUTCFullYear();
    month = rolled.getUTCMonth() + 1;
    day = rolled.getUTCDate();
  }
  const asUtc = Date.UTC(year, month - 1, day, hour, Number(parts.minute), Number(parts.second));
  return asUtc - instant.getTime();
}

export function startOfZonedDay(day: string, timeZone: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  const utcMidnight = new Date(Date.UTC(year, month - 1, date, 0, 0, 0));
  const offset = zoneOffsetMs(utcMidnight, timeZone);
  let instant = new Date(utcMidnight.getTime() - offset);
  const offsetAtInstant = zoneOffsetMs(instant, timeZone);
  if (offsetAtInstant !== offset) instant = new Date(utcMidnight.getTime() - offsetAtInstant);
  return instant;
}

export function zonedDay(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function weekday(day: string, timeZone: string): string {
  const noon = new Date(startOfZonedDay(day, timeZone).getTime() + 12 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(noon);
}
