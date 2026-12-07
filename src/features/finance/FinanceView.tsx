import { useState } from 'react';
import { Ban, Lock, Plus, Unlock } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Expense } from '@/domain/models/types';
import { formatArabicDate, formatMoney, todayIso } from '@/domain/services/dateUtils';
import { calculateShiftSummary } from '@/domain/services/financeService';
import { ResponsiveModal } from '@/shared/components/ResponsiveModal';
import { useToast } from '@/shared/components/Toast';

export function FinanceView() {
  const { gym, user, payments, expenses, activeShift, repo } = useApp();
  const { showToast } = useToast();

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [closeShiftOpen, setCloseShiftOpen] = useState(false);
  const [openShiftOpen, setOpenShiftOpen] = useState(false);

  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCat, setExpCat] = useState<Expense['category']>('other');
  const [cashInput, setCashInput] = useState('0');
  const [shiftNotes, setShiftNotes] = useState('');

  if (!gym || !user) return null;
  const isOwner = user.role === 'owner';

  const summary = activeShift ? calculateShiftSummary(activeShift, payments, expenses) : null;

  const handleOpenShift = async () => {
    const val = Number(cashInput);
    if (val < 0 || Number.isNaN(val)) {
      showToast('أدخل رصيد بداية الدرج بشكل صحيح', 'error');
      return;
    }
    await repo.openShift(gym.id, user.uid, user.displayName, val);
    setOpenShiftOpen(false);
    showToast('تم فتح الوردية بنجاح', 'success');
  };

  const handleCloseShift = async () => {
    if (!activeShift || !summary) return;
    const actual = Number(cashInput);
    if (actual < 0 || Number.isNaN(actual)) {
      showToast('أدخل المبلغ الفعلي في الدرج', 'error');
      return;
    }
    await repo.closeShift(
      gym.id,
      activeShift.id,
      user.uid,
      summary.expectedCashInDrawer,
      actual,
      shiftNotes,
    );
    setCloseShiftOpen(false);
    showToast('تم تقفيل الوردية وتسجيل المطابقة', 'success');
  };

  const handleAddExpense = async () => {
    const amt = Number(expAmount);
    if (!expTitle.trim() || amt <= 0) {
      showToast('أدخل بيان المصروف والمبلغ', 'error');
      return;
    }
    await repo.addExpense(gym.id, {
      title: expTitle.trim(),
      category: expCat,
      amount: amt,
      date: todayIso(),
      shiftId: activeShift?.id ?? null,
      recordedByUid: user.uid,
      recordedByName: user.displayName,
    });
    setExpenseOpen(false);
    setExpTitle('');
    setExpAmount('');
    showToast('تم تسجيل المصروف', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Shift Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              {activeShift ? 'الوردية الحالية مفتوحة' : 'لا توجد وردية مفتوحة'}
            </h2>
            <p className="text-xs text-slate-400">
              {activeShift
                ? `فتحها: ${activeShift.openedByName} · رصيد البداية: ${formatMoney(
                    activeShift.openingCash,
                    gym.settings.currency,
                  )}`
                : 'افتح وردية لتسجيل الكاش والمصروفات ومطابقة الدرج'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setExpenseOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span>مصروف</span>
            </button>
            {activeShift ? (
              <button
                type="button"
                onClick={() => {
                  setCashInput(String(summary?.expectedCashInDrawer ?? 0));
                  setCloseShiftOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <Lock className="h-4 w-4" />
                <span>تقفيل الوردية</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCashInput('0');
                  setOpenShiftOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Unlock className="h-4 w-4" />
                <span>فتح وردية</span>
              </button>
            )}
          </div>
        </div>

        {summary && (
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-4 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-950 p-3">
              <span className="text-[11px] text-slate-400">تحصيل كاش</span>
              <p className="mt-1 text-sm font-extrabold text-emerald-400">
                {formatMoney(summary.cashIn, gym.settings.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <span className="text-[11px] text-slate-400">تحويلات (فودافون/إنستاباي/فيزا)</span>
              <p className="mt-1 text-sm font-extrabold text-amber-400">
                {formatMoney(
                  summary.vodafoneCashIn + summary.instapayIn + summary.cardIn,
                  gym.settings.currency,
                )}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <span className="text-[11px] text-slate-400">مصروفات الوردية</span>
              <p className="mt-1 text-sm font-extrabold text-rose-400">
                {formatMoney(summary.totalExpenses, gym.settings.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <span className="text-[11px] text-slate-400">المتوقع في الدرج</span>
              <p className="mt-1 text-sm font-extrabold text-slate-100">
                {formatMoney(summary.expectedCashInDrawer, gym.settings.currency)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Payments & Expenses */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-200">أحدث المدفوعات</h3>
          <div className="space-y-2">
            {payments.slice(0, 15).map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                  p.voided
                    ? 'border-rose-500/20 bg-rose-950/20 opacity-60'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    {p.memberName} · <span className="text-xs text-slate-400">{p.planName}</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {formatArabicDate(p.date)} · {p.method} · {p.recordedByName}
                    {p.voided && ` (ملغاة: ${p.voidReason ?? ''})`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-emerald-400">
                    {formatMoney(p.paidAmount, gym.settings.currency)}
                  </span>
                  {isOwner && !p.voided && p.kind !== 'reversal' && (
                    <button
                      type="button"
                      onClick={() =>
                        repo.voidPayment(gym.id, p.id, 'إلغاء إداري', user.uid, user.displayName)
                      }
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      title="إلغاء العملية"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-200">المصروفات</h3>
          <div className="space-y-2">
            {expenses.length === 0 ? (
              <p className="text-sm text-slate-400">لا توجد مصروفات مسجلة.</p>
            ) : (
              expenses.slice(0, 15).map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-100">{ex.title}</p>
                    <p className="text-xs text-slate-400">
                      {formatArabicDate(ex.date)} · {ex.recordedByName}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-rose-400">
                    -{formatMoney(ex.amount, gym.settings.currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      <ResponsiveModal
        open={openShiftOpen}
        onClose={() => setOpenShiftOpen(false)}
        title="فتح وردية جديدة"
      >
        <div className="space-y-3">
          <label className="block text-xs text-slate-400">رصيد بداية الدرج</label>
          <input
            type="number"
            value={cashInput}
            onChange={(e) => setCashInput(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleOpenShift}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-extrabold text-slate-950"
          >
            تأكيد الفتح
          </button>
        </div>
      </ResponsiveModal>

      <ResponsiveModal
        open={closeShiftOpen}
        onClose={() => setCloseShiftOpen(false)}
        title="تقفيل الوردية"
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-400">
            الكاش المتوقع بالنظام:{' '}
            <strong className="text-amber-400">
              {formatMoney(summary?.expectedCashInDrawer ?? 0, gym.settings.currency)}
            </strong>
          </p>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              الكاش الفعلي المعدود في الدرج
            </label>
            <input
              type="number"
              value={cashInput}
              onChange={(e) => setCashInput(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">ملاحظات (اختياري)</label>
            <input
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={handleCloseShift}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950"
          >
            إغلاق الوردية
          </button>
        </div>
      </ResponsiveModal>

      <ResponsiveModal open={expenseOpen} onClose={() => setExpenseOpen(false)} title="تسجيل مصروف">
        <div className="space-y-3">
          <input
            value={expTitle}
            onChange={(e) => setExpTitle(e.target.value)}
            placeholder="البيان (مثلاً: مياه / صيانة / كهرباء)"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="المبلغ"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <select
              value={expCat}
              onChange={(e) => setExpCat(e.target.value as Expense['category'])}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="other">نثريات</option>
              <option value="utilities">مرافق وكهرباء</option>
              <option value="maintenance">صيانة</option>
              <option value="salaries">رواتب</option>
              <option value="rent">إيجار</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddExpense}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950"
          >
            حفظ المصروف
          </button>
        </div>
      </ResponsiveModal>
    </div>
  );
}
