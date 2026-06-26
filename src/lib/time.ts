export function nowIso() {
  return new Date().toISOString();
}

export function daysFromNow(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

export function daysAgo(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString();
}

export function hoursAgo(hours: number) {
  const date = new Date();
  date.setUTCHours(date.getUTCHours() - hours);
  return date.toISOString();
}

export function toUnixSeconds(dateIso: string) {
  return Math.floor(new Date(dateIso).getTime() / 1000);
}
