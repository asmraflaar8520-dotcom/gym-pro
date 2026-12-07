import type { Expense, Payment, Shift } from '../models/types';

export interface ShiftFinancialSummary {
  cashIn: number;
  vodafoneCashIn: number;
  instapayIn: number;
  cardIn: number;
  totalRevenue: number;
  totalExpenses: number;
  expectedCashInDrawer: number;
}

export function calculateShiftSummary(
  shift: Pick<Shift, 'id' | 'openingCash'>,
  payments: Payment[],
  expenses: Expense[],
): ShiftFinancialSummary {
  // Reversal entries are excluded too: voiding the original already removed its
  // money, so counting the (negative) reversal would subtract it a second time.
  const shiftPayments = payments.filter(
    (p) => p.shiftId === shift.id && !p.voided && p.kind !== 'reversal',
  );
  const shiftExpenses = expenses.filter((e) => e.shiftId === shift.id);

  let cashIn = 0;
  let vodafoneCashIn = 0;
  let instapayIn = 0;
  let cardIn = 0;

  for (const p of shiftPayments) {
    if (p.method === 'cash') cashIn += p.paidAmount;
    else if (p.method === 'vodafone_cash') vodafoneCashIn += p.paidAmount;
    else if (p.method === 'instapay') instapayIn += p.paidAmount;
    else if (p.method === 'card') cardIn += p.paidAmount;
  }

  const totalRevenue = cashIn + vodafoneCashIn + instapayIn + cardIn;
  const totalExpenses = shiftExpenses.reduce((sum, e) => sum + e.amount, 0);
  const expectedCashInDrawer = shift.openingCash + cashIn - totalExpenses;

  return {
    cashIn,
    vodafoneCashIn,
    instapayIn,
    cardIn,
    totalRevenue,
    totalExpenses,
    expectedCashInDrawer,
  };
}
