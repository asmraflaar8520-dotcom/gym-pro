const MS_PER_DAY = 86_400_000;

export const ARABIC_DAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

export function toLocalIsoDate(date: Date = new Date()): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return toLocalIsoDate(new Date());
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T12:00:00Z`).getTime();
  return new Date(base + days * MS_PER_DAY).toISOString().slice(0, 10);
}

export function diffDays(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T12:00:00Z`).getTime();
  const b = new Date(`${dateB}T12:00:00Z`).getTime();
  return Math.round((a - b) / MS_PER_DAY);
}

export function currentMonthKey(date: Date = new Date()): string {
  return toLocalIsoDate(date).slice(0, 7);
}

export function getLastNMonthsKeys(
  count: number,
  now: Date = new Date(),
): Array<{ key: string; label: string }> {
  const result: Array<{ key: string; label: string }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('ar-EG', { month: 'short' });
    result.push({ key, label });
  }
  return result;
}

export function formatArabicDate(isoDate: string): string {
  if (!isoDate) return '-';
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatArabicTime(hhmm: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '-';
  const d = new Date(`2000-01-01T${hhmm}:00`);
  if (Number.isNaN(d.getTime())) return hhmm;
  return d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
}

export function formatMoney(amount: number, currency = 'ج.م'): string {
  return `${amount.toLocaleString('ar-EG')} ${currency}`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString('ar-EG');
}
