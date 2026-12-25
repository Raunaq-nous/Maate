// ============================================
// Supply — how many days of a medicine are left
// Counts from the day somebody counted the tablets, as if every dose was taken since
// ============================================

export const REFILL_DAYS = 5;

interface Stocked {
  stockUnits?: number | null;
  stockCountedOn?: Date | null;
  unitsPerDose?: number | null;
  timesOfDay?: string[] | null;
  daysOfWeek?: number[] | null;
  expiresOn?: Date | null;
}

const DAY = 86_400_000;

/** `today` is the person's own date, as yyyy-MM-dd */
export function supply(med: Stocked, today: string): { daysLeft: number | null; expired: boolean } {
  const now = Date.parse(today);
  const expired = !!med.expiresOn && med.expiresOn.getTime() < now;
  const perDay =
    (med.timesOfDay?.length ?? 0) * (med.unitsPerDose || 1) * ((med.daysOfWeek?.length || 7) / 7);
  if (med.stockUnits == null || !med.stockCountedOn || !perDay) return { daysLeft: null, expired };
  const counted = Date.parse(med.stockCountedOn.toISOString().slice(0, 10));
  const daysLeft = Math.floor(med.stockUnits / perDay) - Math.round((now - counted) / DAY);
  return { daysLeft: Math.max(0, daysLeft), expired };
}
