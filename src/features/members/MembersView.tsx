import { useMemo, useState } from 'react';
import {
  Archive,
  CreditCard,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Member, PaymentMethod } from '@/domain/models/types';
import { formatArabicDate, formatMoney, todayIso } from '@/domain/services/dateUtils';
import {
  calculateFreezeToggle,
  canMemberAccessGym,
  getMemberStatus,
} from '@/domain/services/subscriptionService';
import {
  isValidPhone,
  matchesMemberSearch,
  validateNonNegativeNumber,
} from '@/domain/validators/inputValidators';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ResponsiveModal } from '@/shared/components/ResponsiveModal';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useToast } from '@/shared/components/Toast';

export function MembersView() {
  const { gym, user, members, plans, activeShift, repo } = useApp();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'debt'>('all');

  const [addOpen, setAddOpen] = useState(false);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [debtMember, setDebtMember] = useState<Member | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Member | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');

  const activePlans = plans.filter((p) => !p.archived);
  const today = todayIso();

  const filtered = useMemo(() => {
    if (!gym) return [];
    return members
      .filter((m) => !m.archived)
      .filter((m) => matchesMemberSearch(m, query))
      .filter((m) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'debt') return m.debtAmount > 0;
        const st = getMemberStatus(m, gym.settings, today);
        if (statusFilter === 'active') return st.key === 'active' || st.key === 'soon';
        return st.key === 'expired' || st.key === 'depleted';
      });
  }, [members, query, statusFilter, gym, today]);

  if (!gym || !user) return null;

  const openAddModal = () => {
    if (!activePlans.length) {
      showToast('أضف باقة أولاً من شاشة الباقات', 'error');
      return;
    }
    const first = activePlans[0]!;
    setName('');
    setPhone('');
    setPlanId(first.id);
    setPaidAmount(String(first.price));
    setMethod('cash');
    setAddOpen(true);
  };

  const handleSaveNewMember = async () => {
    const selectedPlan = activePlans.find((p) => p.id === planId);
    if (!name.trim() || !isValidPhone(phone, gym.settings.countryCode) || !selectedPlan) {
      showToast('أدخل الاسم ورقم موبايل صحيح واختر الباقة', 'error');
      return;
    }
    const paid = Number(paidAmount);
    if (!validateNonNegativeNumber(paid, selectedPlan.price)) {
      showToast('المبلغ المدفوع غير صحيح', 'error');
      return;
    }
    await repo.createMemberWithPayment(gym.id, {
      name: name.trim(),
      phone: phone.trim(),
      plan: selectedPlan,
      paidAmount: paid,
      method,
      shiftId: activeShift?.id ?? null,
      recordedByUid: user.uid,
      recordedByName: user.displayName,
    });
    setAddOpen(false);
    showToast('تمت إضافة المشترك وتسجيل الدفع', 'success');
  };

  const handleRenew = async () => {
    if (!renewMember) return;
    const selectedPlan = activePlans.find((p) => p.id === planId);
    if (!selectedPlan) return;
    const paid = Number(paidAmount);
    if (!validateNonNegativeNumber(paid, selectedPlan.price)) {
      showToast('المبلغ المدفوع غير صحيح', 'error');
      return;
    }
    await repo.renewMemberWithPayment(gym.id, {
      member: renewMember,
      plan: selectedPlan,
      paidAmount: paid,
      method,
      shiftId: activeShift?.id ?? null,
      recordedByUid: user.uid,
      recordedByName: user.displayName,
    });
    setRenewMember(null);
    showToast('تم تجديد الاشتراك بنجاح', 'success');
  };

  const handleFreezeToggle = async (member: Member) => {
    const plan = plans.find((p) => p.id === member.planId);
    const maxFreeze = plan?.maxFreezeDays ?? gym.settings.defaultMaxFreezeDays;
    const res = calculateFreezeToggle(member, maxFreeze, today);
    if (!res.ok) {
      showToast(res.error ?? 'تعذر التجميد', 'error');
      return;
    }
    await repo.updateMember(gym.id, member.id, {
      frozenAt: res.frozenAt,
      endDate: res.endDate,
      frozenDaysUsed: res.frozenDaysUsed,
    });
    showToast(res.frozenAt ? 'تم تجميد الاشتراك' : 'تم إلغاء التجميد وترحيل الأيام', 'success');
  };

  const handleCheckin = async (member: Member) => {
    if (!canMemberAccessGym(member, gym.settings, today)) {
      showToast(`اشتراك ${member.name} غير ساري للدخول`, 'error');
      return;
    }
    await repo.recordAttendance(gym.id, member, 'manual', user.uid);
    showToast(`تم تسجيل حضور ${member.name}`, 'success');
  };

  const handlePayDebt = async () => {
    if (!debtMember) return;
    const amount = Number(paidAmount);
    if (amount <= 0 || amount > debtMember.debtAmount) {
      showToast('المبلغ يجب أن يكون بين 1 وقيمة المديونية', 'error');
      return;
    }
    await repo.payMemberDebt(
      gym.id,
      debtMember,
      amount,
      method,
      activeShift?.id ?? null,
      user.uid,
      user.displayName,
    );
    setDebtMember(null);
    showToast('تم سداد المبلغ بنجاح', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالاسم أو رقم الموبايل..."
            className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pr-9 pl-3 text-sm text-slate-100 placeholder:text-slate-500"
          />
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          <span>مشترك جديد</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'الكل'],
            ['active', 'ساري'],
            ['expired', 'منتهي'],
            ['debt', 'عليه متأخرات'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setStatusFilter(k)}
            className={`rounded-full px-3.5 py-1 text-xs font-bold ${
              statusFilter === k
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((m) => {
          const st = getMemberStatus(m, gym.settings, today);
          return (
            <div
              key={m.id}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-4 transition hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-100">{m.name}</h3>
                  <p className="text-xs text-slate-400">
                    {m.phone} · {m.planName}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    ينتهي: {formatArabicDate(m.endDate)}
                    {m.planType === 'sessions' && ` · متبقي ${m.remainingSessions ?? 0} حصة`}
                  </p>
                  {m.debtAmount > 0 && (
                    <p className="mt-1 text-xs font-bold text-rose-400">
                      متبقي عليه: {formatMoney(m.debtAmount, gym.settings.currency)}
                    </p>
                  )}
                </div>
                <StatusBadge status={st} />
              </div>

              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const p = activePlans.find((x) => x.id === m.planId) ?? activePlans[0];
                    setRenewMember(m);
                    setPlanId(p?.id ?? '');
                    setPaidAmount(String(p?.price ?? 0));
                    setMethod('cash');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-400 hover:bg-amber-500/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>تجديد</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleFreezeToggle(m)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  {m.frozenAt ? (
                    <PlayCircle className="h-3.5 w-3.5" />
                  ) : (
                    <PauseCircle className="h-3.5 w-3.5" />
                  )}
                  <span>{m.frozenAt ? 'فك التجميد' : 'تجميد'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCheckin(m)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/20"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>حضور</span>
                </button>

                {m.debtAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDebtMember(m);
                      setPaidAmount(String(m.debtAmount));
                      setMethod('cash');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/20"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>سداد</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setArchiveTarget(m)}
                  className="ms-auto inline-flex items-center gap-1 rounded-lg p-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                  title="أرشفة المشترك"
                >
                  <Archive className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Member Modal */}
      <ResponsiveModal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة مشترك جديد">
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">الاسم</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">رقم الموبايل</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              inputMode="tel"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">الباقة</label>
            <select
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                const p = activePlans.find((x) => x.id === e.target.value);
                if (p) setPaidAmount(String(p.price));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatMoney(p.price, gym.settings.currency)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                المدفوع الآن (يدعم الجزئي)
              </label>
              <input
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">وسيلة الدفع</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="cash">كاش</option>
                <option value="vodafone_cash">فودافون كاش</option>
                <option value="instapay">إنستاباي</option>
                <option value="card">فيزا</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSaveNewMember}
            className="mt-2 w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
          >
            حفظ وتسجيل الدفع
          </button>
        </div>
      </ResponsiveModal>

      {/* Renew Modal */}
      <ResponsiveModal
        open={Boolean(renewMember)}
        onClose={() => setRenewMember(null)}
        title={`تجديد اشتراك: ${renewMember?.name ?? ''}`}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">الباقة</label>
            <select
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                const p = activePlans.find((x) => x.id === e.target.value);
                if (p) setPaidAmount(String(p.price));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatMoney(p.price, gym.settings.currency)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">المدفوع الآن</label>
              <input
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">الطريقة</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="cash">كاش</option>
                <option value="vodafone_cash">فودافون كاش</option>
                <option value="instapay">إنستاباي</option>
                <option value="card">فيزا</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRenew}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
          >
            تأكيد التجديد
          </button>
        </div>
      </ResponsiveModal>

      {/* Pay Debt Modal */}
      <ResponsiveModal
        open={Boolean(debtMember)}
        onClose={() => setDebtMember(null)}
        title={`سداد متبقي: ${debtMember?.name ?? ''}`}
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-400">
            إجمالي المديونية الحالية:{' '}
            <strong className="text-rose-400">
              {formatMoney(debtMember?.debtAmount ?? 0, gym.settings.currency)}
            </strong>
          </p>
          <input
            type="number"
            value={paidAmount}
            onChange={(e) => setPaidAmount(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="cash">كاش</option>
            <option value="vodafone_cash">فودافون كاش</option>
            <option value="instapay">إنستاباي</option>
            <option value="card">فيزا</option>
          </select>
          <button
            type="button"
            onClick={handlePayDebt}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            تسجيل السداد
          </button>
        </div>
      </ResponsiveModal>

      {/* Safe Archive Confirm */}
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="أرشفة المشترك"
        description={`هل تريد أرشفة "${archiveTarget?.name}"؟ لن يظهر في القائمة النشطة مع الاحتفاظ بسجلاته المالية.`}
        confirmLabel="أرشفة"
        onConfirm={() => {
          if (archiveTarget) {
            repo.updateMember(gym.id, archiveTarget.id, { archived: true });
            showToast('تمت أرشفة المشترك', 'info');
          }
        }}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
