import { describe, expect, it } from 'vitest';
import type { Expense, Payment } from '@/domain/models/types';
import { calculateShiftSummary } from '@/domain/services/financeService';

describe('financeService', () => {
  it('computes shift cash drawer totals accurately excluding voided payments', () => {
    const payments: Payment[] = [
      {
        id: 'pay1',
        memberId: 'm1',
        memberName: 'أحمد',
        planId: 'p1',
        planName: 'شهري',
        totalAmount: 400,
        paidAmount: 250,
        remainingAmount: 150,
        method: 'cash',
        date: '2026-11-29',
        shiftId: 's1',
        recordedByUid: 'u1',
        recordedByName: 'كريم',
        voided: false,
        kind: 'subscription',
        reversesPaymentId: null,
        createdAt: '2026-11-29T10:00:00Z',
      },
      {
        id: 'pay2',
        memberId: 'm2',
        memberName: 'منى',
        planId: 'p2',
        planName: '3 شهور',
        totalAmount: 1000,
        paidAmount: 1000,
        remainingAmount: 0,
        method: 'instapay',
        date: '2026-11-29',
        shiftId: 's1',
        recordedByUid: 'u1',
        recordedByName: 'كريم',
        voided: false,
        kind: 'subscription',
        reversesPaymentId: null,
        createdAt: '2026-11-29T11:00:00Z',
      },
      {
        id: 'pay3',
        memberId: 'm3',
        memberName: 'خالد',
        planId: 'p1',
        planName: 'شهري',
        totalAmount: 400,
        paidAmount: 400,
        remainingAmount: 0,
        method: 'cash',
        date: '2026-11-29',
        shiftId: 's1',
        recordedByUid: 'u1',
        recordedByName: 'كريم',
        voided: true,
        voidReason: 'خطأ إدخال',
        kind: 'subscription',
        reversesPaymentId: null,
        createdAt: '2026-11-29T11:30:00Z',
      },
    ];

    const expenses: Expense[] = [
      {
        id: 'ex1',
        title: 'مياه ومنظفات',
        category: 'other',
        amount: 50,
        date: '2026-11-29',
        shiftId: 's1',
        recordedByUid: 'u1',
        recordedByName: 'كريم',
        createdAt: '2026-11-29T12:00:00Z',
      },
    ];

    const summary = calculateShiftSummary({ id: 's1', openingCash: 100 }, payments, expenses);
    expect(summary.cashIn).toBe(250);
    expect(summary.instapayIn).toBe(1000);
    expect(summary.totalRevenue).toBe(1250);
    expect(summary.totalExpenses).toBe(50);
    expect(summary.expectedCashInDrawer).toBe(300); // 100 opening + 250 cash - 50 expense
  });

  it('nets a payment plus its reversal back to the pre-payment totals', () => {
    const basePayment: Payment = {
      id: 'pay1',
      memberId: 'm1',
      memberName: 'أحمد',
      planId: 'p1',
      planName: 'شهري',
      totalAmount: 400,
      paidAmount: 400,
      remainingAmount: 0,
      method: 'cash',
      date: '2026-11-29',
      shiftId: 's1',
      recordedByUid: 'u1',
      recordedByName: 'كريم',
      voided: false,
      kind: 'subscription',
      reversesPaymentId: null,
      createdAt: '2026-11-29T10:00:00Z',
    };

    const before = calculateShiftSummary({ id: 's1', openingCash: 100 }, [], []);
    const during = calculateShiftSummary({ id: 's1', openingCash: 100 }, [basePayment], []);
    expect(during.cashIn).toBe(400);
    expect(during.expectedCashInDrawer).toBe(500);

    // After voiding: the original is flagged voided and a negative reversal
    // entry exists in the same shift. The summary must equal the totals from
    // before the payment ever happened — the reversal must not subtract again.
    const voidedOriginal: Payment = { ...basePayment, voided: true, voidReason: 'خطأ إدخال' };
    const reversal: Payment = {
      ...basePayment,
      id: 'pay1-reversal',
      totalAmount: -400,
      paidAmount: -400,
      remainingAmount: 0,
      voided: false,
      voidReason: null,
      kind: 'reversal',
      reversesPaymentId: 'pay1',
      createdAt: '2026-11-29T12:00:00Z',
    };
    const after = calculateShiftSummary(
      { id: 's1', openingCash: 100 },
      [voidedOriginal, reversal],
      [],
    );
    expect(after).toEqual(before);
  });
});
