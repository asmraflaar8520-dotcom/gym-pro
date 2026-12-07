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
 * - Revenue aggregates count only active (non-voided) payments; a reversal
 *   entry (kind === 'reversal') never contributes either: its whole effect is
 *   already realized by voiding the original payment. Counting the reversal
 *   on top of the void would subtract the same money twice.
 * - Debt is charges minus receipts (see computeMemberDebt): voiding a receipt
 *   annuls the money received, never the charge it was paying toward.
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
 * A member's outstanding debt, derived purely from their payments as
 * charges minus receipts:
 * - Every subscription payment is a charge of its full plan price
 *   (totalAmount) — and the charge stands even if the payment is later
 *   voided, because voiding annuls the receipt, not the subscription the
 *   member received. (Cancelling the subscription itself is a separate
 *   operation: archiving the member.)
 * - Every non-voided payment is a receipt (paidAmount), whether it came
 *   with a subscription or as a later debt settlement.
 * - Reversal entries are neither charges nor receipts; the void that
 *   created them already carries their effect.
 * Never negative.
 */
export function computeMemberDebt(payments: Payment[], memberId: string): number {
  let charges = 0;
  let receipts = 0;
  for (const payment of payments) {
    if (payment.memberId !== memberId) continue;
    const kind = paymentKind(payment);
    if (kind === 'reversal') continue;
    if (kind === 'subscription') {
      charges += payment.totalAmount;
    }
    if (!payment.voided) {
      receipts += payment.paidAmount;
    }
  }
  return Math.max(0, charges - receipts);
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
