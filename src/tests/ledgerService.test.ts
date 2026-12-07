import { describe, expect, it } from 'vitest';
import type { AttendanceRecord, Expense, Member, Payment } from '@/domain/models/types';
import { decideSessionDeduction } from '@/domain/services/checkinService';
import { computeMemberDebt, computeMonthlyStatsFromLedger } from '@/domain/services/ledgerService';

function makePayment(overrides: Partial<Payment>): Payment {
  return {
    id: 'pay-x',
    memberId: 'm1',
    memberName: 'أحمد سامي',
    planId: 'p1',
    planName: 'شهري',
    totalAmount: 450,
    paidAmount: 450,
    remainingAmount: 0,
    method: 'cash',
    date: '2026-12-05',
    shiftId: 's1',
    recordedByUid: 'u1',
    recordedByName: 'كريم',
    voided: false,
    kind: 'subscription',
    reversesPaymentId: null,
    createdAt: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

function makeMember(overrides: Partial<Member>): Member {
  return {
    id: 'm1',
    name: 'أحمد سامي',
    phone: '01012345678',
    planId: 'p4',
    planName: '12 حصة PT',
    planType: 'sessions',
    startDate: '2026-12-01',
    endDate: '2027-01-30',
    remainingSessions: 8,
    frozenAt: null,
    frozenDaysUsed: 0,
    debtAmount: 0,
    qrToken: 'GYMPRO-m1-abcdef',
    archived: false,
    createdAt: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

function makeAttendance(overrides: Partial<AttendanceRecord>): AttendanceRecord {
  return {
    id: 'att-x',
    memberId: 'm1',
    memberName: 'أحمد سامي',
    date: '2026-12-05',
    timestamp: '2026-12-05T10:00:00Z',
    method: 'qr',
    recordedByUid: 'u1',
    sessionDeducted: false,
    ...overrides,
  };
}

describe('computeMemberDebt', () => {
  it('sums the remaining amounts of active subscription payments', () => {
    const payments = [
      makePayment({ id: 'a', paidAmount: 300, remainingAmount: 150 }),
      makePayment({ id: 'b', paidAmount: 250, remainingAmount: 200 }),
      makePayment({ id: 'c', memberId: 'm2', paidAmount: 0, remainingAmount: 999 }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(350);
  });

  it('subtracts debt-settlement payments from the debt', () => {
    const payments = [
      makePayment({ id: 'a', paidAmount: 300, remainingAmount: 150 }),
      makePayment({
        id: 's',
        kind: 'debt_settlement',
        totalAmount: 100,
        paidAmount: 100,
        remainingAmount: 0,
      }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(50);
  });

  it('a voided subscription still charges, but its receipt no longer counts', () => {
    // Charges: a (450) + v (500, voided — the charge stands). Receipts: only
    // a's 300; v's voided receipt and the voided settlement count for nothing.
    const payments = [
      makePayment({ id: 'a', paidAmount: 300, remainingAmount: 150 }),
      makePayment({ id: 'v', totalAmount: 500, paidAmount: 0, remainingAmount: 500, voided: true }),
      makePayment({
        id: 'vs',
        kind: 'debt_settlement',
        totalAmount: 150,
        paidAmount: 150,
        remainingAmount: 0,
        voided: true,
      }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(650);
  });

  it('voiding the only payment of a partially-paid plan restores the full plan price as debt', () => {
    // The live-demo case: plan 450, paid 300, 150 owed. Voiding the receipt
    // annuls the 300 received — the member now owes the whole 450, not 0.
    const payments = [
      makePayment({ id: 'b', paidAmount: 300, remainingAmount: 150, voided: true }),
      makePayment({
        id: 'b-rev',
        kind: 'reversal',
        reversesPaymentId: 'b',
        totalAmount: -450,
        paidAmount: -300,
        remainingAmount: -150,
      }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(450);
  });

  it('does not let a reversal entry subtract (or restore) debt a second time', () => {
    // Two charges of 450; b's 300 receipt is voided away, a's 250 survives.
    // Debt = 900 − 250 = 650; the reversal entry itself must not move it.
    const payments = [
      makePayment({ id: 'a', paidAmount: 250, remainingAmount: 200 }),
      makePayment({ id: 'b', paidAmount: 300, remainingAmount: 150, voided: true }),
      makePayment({
        id: 'b-rev',
        kind: 'reversal',
        reversesPaymentId: 'b',
        totalAmount: -450,
        paidAmount: -300,
        remainingAmount: -150,
      }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(650);
  });

  it('restores debt when a settlement is voided, without the reversal double-counting', () => {
    const payments = [
      makePayment({ id: 'a', paidAmount: 300, remainingAmount: 150 }),
      makePayment({
        id: 's',
        kind: 'debt_settlement',
        totalAmount: 150,
        paidAmount: 150,
        remainingAmount: 0,
        voided: true,
      }),
      makePayment({
        id: 's-rev',
        kind: 'reversal',
        reversesPaymentId: 's',
        totalAmount: -150,
        paidAmount: -150,
        remainingAmount: 0,
      }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(150);
  });

  it('never returns a negative debt', () => {
    const payments = [
      makePayment({ id: 'a', paidAmount: 400, remainingAmount: 50 }),
      makePayment({
        id: 's',
        kind: 'debt_settlement',
        totalAmount: 500,
        paidAmount: 500,
        remainingAmount: 0,
      }),
    ];
    expect(computeMemberDebt(payments, 'm1')).toBe(0);
  });
});

describe('computeMonthlyStatsFromLedger', () => {
  it('derives revenue, counts and attendance from the raw ledger for one month', () => {
    const payments = [
      makePayment({ id: 'a', paidAmount: 450, date: '2026-12-05' }),
      makePayment({
        id: 's',
        kind: 'debt_settlement',
        totalAmount: 100,
        paidAmount: 100,
        remainingAmount: 0,
        date: '2026-12-12',
      }),
      // Voided payment contributes nothing…
      makePayment({ id: 'v', paidAmount: 300, date: '2026-12-10', voided: true }),
      // …and its reversal must not subtract the 300 a second time.
      makePayment({
        id: 'v-rev',
        kind: 'reversal',
        reversesPaymentId: 'v',
        totalAmount: -300,
        paidAmount: -300,
        remainingAmount: 0,
        date: '2026-12-10',
      }),
      // Other months are excluded.
      makePayment({ id: 'old', paidAmount: 999, date: '2026-11-30' }),
    ];
    const expenses: Expense[] = [
      {
        id: 'e1',
        title: 'إيجار',
        category: 'rent',
        amount: 200,
        date: '2026-12-01',
        shiftId: 's1',
        recordedByUid: 'u1',
        recordedByName: 'كريم',
        createdAt: '2026-12-01T09:00:00Z',
      },
      {
        id: 'e2',
        title: 'كهرباء',
        category: 'utilities',
        amount: 50,
        date: '2026-11-15',
        shiftId: 's1',
        recordedByUid: 'u1',
        recordedByName: 'كريم',
        createdAt: '2026-11-15T09:00:00Z',
      },
    ];
    const members = [
      makeMember({ id: 'm1', createdAt: '2026-12-01T09:00:00Z' }),
      makeMember({ id: 'm2', createdAt: '2026-12-20T09:00:00Z' }),
      makeMember({ id: 'm3', createdAt: '2026-11-02T09:00:00Z' }),
    ];
    const attendance = [
      makeAttendance({ id: 't1', date: '2026-12-05' }),
      makeAttendance({ id: 't2', date: '2026-12-05' }),
      makeAttendance({ id: 't3', date: '2026-12-21' }),
      makeAttendance({ id: 't4', date: '2026-11-30' }),
    ];

    const stats = computeMonthlyStatsFromLedger('2026-12', payments, expenses, members, attendance);
    expect(stats).toEqual({
      monthKey: '2026-12',
      totalRevenue: 550,
      totalExpenses: 200,
      paymentsCount: 2,
      newMembersCount: 2,
      attendanceCount: 3,
    });
  });
});

describe('decideSessionDeduction', () => {
  it('deducts on the first entry of the day for a sessions member with sessions left', () => {
    expect(decideSessionDeduction([], makeMember({}))).toBe(true);
  });

  it('does not deduct again when an earlier record today already deducted', () => {
    const records = [makeAttendance({ sessionDeducted: true })];
    expect(decideSessionDeduction(records, makeMember({}))).toBe(false);
  });

  it('still deducts when earlier entries today did not deduct', () => {
    const records = [
      makeAttendance({ id: 'a1', sessionDeducted: false }),
      makeAttendance({ id: 'a2', sessionDeducted: false }),
    ];
    expect(decideSessionDeduction(records, makeMember({}))).toBe(true);
  });

  it('ignores deductions recorded for other members', () => {
    const records = [makeAttendance({ memberId: 'm2', sessionDeducted: true })];
    expect(decideSessionDeduction(records, makeMember({}))).toBe(true);
  });

  it('never deducts for duration plans', () => {
    expect(decideSessionDeduction([], makeMember({ planType: 'duration' }))).toBe(false);
  });

  it('never deducts when the pack is empty', () => {
    expect(decideSessionDeduction([], makeMember({ remainingSessions: 0 }))).toBe(false);
    expect(decideSessionDeduction([], makeMember({ remainingSessions: null }))).toBe(false);
  });
});
