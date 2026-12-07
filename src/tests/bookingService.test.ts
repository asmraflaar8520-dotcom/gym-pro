import { describe, expect, it } from 'vitest';
import type { Booking, ClassSession, GymSettings, Member } from '@/domain/models/types';
import {
  canCancelBooking,
  generateUpcomingSessions,
  validateBookingAttempt,
} from '@/domain/services/bookingService';

const settings: GymSettings = {
  cancelHours: 2,
  expiringDays: 7,
  countryCode: '20',
  currency: 'ج.م',
  defaultMaxFreezeDays: 14,
};

const member: Member = {
  id: 'm1',
  name: 'سارة علي',
  phone: '01098765432',
  planId: 'p1',
  planName: 'شهري',
  planType: 'duration',
  startDate: '2026-11-01',
  endDate: '2026-12-15',
  remainingSessions: null,
  frozenAt: null,
  frozenDaysUsed: 0,
  debtAmount: 0,
  qrToken: 'tok-2',
  archived: false,
  createdAt: '2026-11-01T10:00:00Z',
};

const session: ClassSession = {
  id: 'c1',
  name: 'كارديو',
  dayOfWeek: 0, // Sunday
  time: '18:00',
  capacity: 1,
  archived: false,
  createdAt: '2026-11-01T10:00:00Z',
};

describe('bookingService', () => {
  it('filters out archived or malformed classes when generating upcoming sessions', () => {
    const now = new Date('2026-11-29T10:00:00'); // Sunday
    const list = generateUpcomingSessions(
      [session, { ...session, id: 'c2', archived: true }, { ...session, id: 'c3', time: '' }],
      now,
      7,
    );
    expect(list).toHaveLength(1);
    expect(list[0]?.classSession.id).toBe('c1');
  });

  it('places member on waitlist when capacity is full and blocks duplicates', () => {
    const existing: Booking[] = [
      {
        id: 'b1',
        memberId: 'm2',
        memberName: 'منى',
        classId: 'c1',
        className: 'كارديو',
        date: '2026-11-29',
        time: '18:00',
        status: 'booked',
        createdAt: '2026-11-28T10:00:00Z',
      },
    ];

    const res = validateBookingAttempt(
      member,
      session,
      '2026-11-29',
      existing,
      settings,
      '2026-11-29',
    );
    expect(res.allowed).toBe(true);
    expect(res.targetStatus).toBe('waitlist');

    const dup = validateBookingAttempt(
      member,
      session,
      '2026-11-29',
      [{ ...existing[0]!, memberId: 'm1' }],
      settings,
      '2026-11-29',
    );
    expect(dup.allowed).toBe(false);
  });

  it('enforces cancellation hours window', () => {
    const tooLate = canCancelBooking('2026-11-29', '18:00', 2, new Date('2026-11-29T17:00:00'));
    expect(tooLate.allowed).toBe(false);

    const onTime = canCancelBooking('2026-11-29', '18:00', 2, new Date('2026-11-29T15:00:00'));
    expect(onTime.allowed).toBe(true);
  });
});
