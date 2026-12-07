import type { Booking, ClassSession, GymSettings, Member } from '../models/types';
import { addDaysIso, diffDays, toLocalIsoDate } from './dateUtils';
import { canMemberAccessGym } from './subscriptionService';

export interface UpcomingSession {
  classSession: ClassSession;
  date: string; // YYYY-MM-DD
  startsAt: Date;
}

export function generateUpcomingSessions(
  classes: ClassSession[],
  now: Date = new Date(),
  daysAhead = 7,
): UpcomingSession[] {
  const activeClasses = classes.filter((c) => !c.archived && /^\d{2}:\d{2}$/.test(c.time));
  const baseDate = toLocalIsoDate(now);
  const out: UpcomingSession[] = [];

  for (let i = 0; i < daysAhead; i++) {
    const date = addDaysIso(baseDate, i);
    const weekday = new Date(`${date}T12:00:00`).getDay();
    for (const c of activeClasses) {
      if (c.dayOfWeek !== weekday) continue;
      const startsAt = new Date(`${date}T${c.time}:00`);
      if (!Number.isNaN(startsAt.getTime()) && startsAt.getTime() > now.getTime()) {
        out.push({ classSession: c, date, startsAt });
      }
    }
  }

  return out.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export interface BookingValidationResult {
  allowed: boolean;
  targetStatus?: 'booked' | 'waitlist';
  reason?: string;
}

export function validateBookingAttempt(
  member: Member,
  classSession: ClassSession,
  sessionDate: string,
  existingBookingsForSession: Booking[],
  settings: GymSettings,
  referenceDate: string,
): BookingValidationResult {
  if (!canMemberAccessGym(member, settings, referenceDate)) {
    return { allowed: false, reason: 'اشتراكك لا يسمح بالحجز حالياً. جدّد اشتراكك أولاً' };
  }

  if (diffDays(member.endDate, sessionDate) < 0) {
    return { allowed: false, reason: 'اشتراكك ينتهي قبل موعد هذه الحصة' };
  }

  const alreadyExists = existingBookingsForSession.some(
    (b) => b.memberId === member.id && (b.status === 'booked' || b.status === 'waitlist'),
  );
  if (alreadyExists) {
    return { allowed: false, reason: 'أنت مسجل بالفعل في هذه الحصة' };
  }

  const confirmedCount = existingBookingsForSession.filter((b) => b.status === 'booked').length;
  if (confirmedCount >= classSession.capacity) {
    return { allowed: true, targetStatus: 'waitlist' };
  }

  return { allowed: true, targetStatus: 'booked' };
}

export function canCancelBooking(
  bookingDate: string,
  classTime: string,
  cancelHours: number,
  now: Date = new Date(),
): { allowed: boolean; reason?: string } {
  const classStart = new Date(`${bookingDate}T${classTime}:00`);
  if (Number.isNaN(classStart.getTime())) {
    return { allowed: true };
  }
  const hoursRemaining = (classStart.getTime() - now.getTime()) / 3_600_000;
  if (hoursRemaining < cancelHours) {
    return {
      allowed: false,
      reason: `الإلغاء متاح قبل الحصة بـ ${cancelHours} ساعة على الأقل`,
    };
  }
  return { allowed: true };
}
