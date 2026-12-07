import type {
  AttendanceRecord,
  Expense,
  Member,
  MonthlyStats,
  Payment,
  PaymentKind,
} from '../models/types';

/**
 * Strict-ledger derivations — the single source of truth for money numbers.
 *
 * Rules of the ledger:
 * - Voided payments never contribute to any aggregate.
 * - A reversal entry (kind === 'reversal') never contributes either: its whole
 *   effect is already realized by voiding the original payment. Counting the
 *   reversal on top of the void would subtract the same money twice.
 * - Payments written before the `kind` field existed are treated as
 *   'subscription' payments (that is the only kind the app created back then).
 */
function paymentKind(payment: Payment): PaymentKind {
  return payment.kind ?? 'subscription';
}

function isLedgerActive(payment: Payment): boolean {
  return !payment.voided && paymentKind(payment) !== 'reversal';
}

/**
 * A member's outstanding debt, derived purely from their payments:
 * every active subscription payment adds what is still unpaid on it, and every
 * active debt-settlement payment pays debt down. Never negative.
 */
export function computeMemberDebt(payments: Payment[], memberId: string): number {
  let debt = 0;
  for (const payment of payments) {
    if (payment.memberId !== memberId || !isLedgerActive(payment)) continue;
    if (paymentKind(payment) === 'subscription') {
      debt += payment.remainingAmount;
    } else if (paymentKind(payment) === 'debt_settlement') {
      debt -= payment.paidAmount;
    }
  }
  return Math.max(0, debt);
}

/**
 * Recomputes one month's stats from the raw ledger instead of trusting
 * incrementally maintained counters. monthKey is 'YYYY-MM'.
 */
export function computeMonthlyStatsFromLedger(
  monthKey: string,
  payments: Payment[],
  expenses: Expense[],
  members: Member[],
  attendance: AttendanceRecord[],
): MonthlyStats {
  const monthPayments = payments.filter(
    (p) => p.date.slice(0, 7) === monthKey && isLedgerActive(p),
  );

  return {
    monthKey,
    totalRevenue: monthPayments.reduce((sum, p) => sum + p.paidAmount, 0),
    totalExpenses: expenses
      .filter((e) => e.date.slice(0, 7) === monthKey)
      .reduce((sum, e) => sum + e.amount, 0),
    paymentsCount: monthPayments.length,
    newMembersCount: members.filter((m) => m.createdAt.slice(0, 7) === monthKey).length,
    attendanceCount: attendance.filter((a) => a.date.slice(0, 7) === monthKey).length,
  };
}
