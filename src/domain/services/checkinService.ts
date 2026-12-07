import type { AttendanceRecord, Member } from '../models/types';

/**
 * Decides whether this check-in consumes a session from the member's pack.
 * Members may enter several times a day, but a sessions plan is charged at
 * most once per calendar day: only the first entry of the day that finds the
 * pack non-empty deducts, and only if no earlier record today already did.
 */
export function decideSessionDeduction(todayRecords: AttendanceRecord[], member: Member): boolean {
  if (member.planType !== 'sessions') return false;
  if ((member.remainingSessions ?? 0) <= 0) return false;
  const alreadyDeducted = todayRecords.some(
    (record) => record.memberId === member.id && record.sessionDeducted,
  );
  return !alreadyDeducted;
}
