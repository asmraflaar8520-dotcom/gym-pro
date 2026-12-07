import { useState } from 'react';
import { Archive, Plus, Settings } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Plan, PlanType } from '@/domain/models/types';
import { formatMoney } from '@/domain/services/dateUtils';
import { ResponsiveModal } from '@/shared/components/ResponsiveModal';
import { useToast } from '@/shared/components/Toast';

export function PlansAndSettingsView() {
  const { gym, plans, repo } = useApp();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<PlanType>('duration');
  const [days, setDays] = useState('30');
  const [sessionsCount, setSessionsCount] = useState('12');
  const [price, setPrice] = useState('450');
  const [maxFreezeDays, setMaxFreezeDays] = useState('7');

  const [cancelHours, setCancelHours] = useState(String(gym?.settings.cancelHours ?? 2));
  const [expiringDays, setExpiringDays] = useState(String(gym?.settings.expiringDays ?? 7));
  const [countryCode, setCountryCode] = useState(gym?.settings.countryCode ?? '20');
  const [currency, setCurrency] = useState(gym?.settings.currency ?? 'ج.م');

  if (!gym) return null;
  const activePlans = plans.filter((p) => !p.archived);

  const handleSavePlan = async () => {
    const d = Number(days);
    const p = Number(price);
    const s = type === 'sessions' ? Number(sessionsCount) : 0;
    const f = Number(maxFreezeDays);
    if (!name.trim() || d <= 0 || p <= 0 || (type === 'sessions' && s <= 0)) {
      showToast('أكمل بيانات الباقة بشكل صحيح', 'error');
      return;
    }
    await repo.savePlan(gym.id, {
      name: name.trim(),
      type,
      days: d,
      sessionsCount: s,
      price: p,
      maxFreezeDays: Math.max(0, f),
      archived: false,
    });
    setModalOpen(false);
    setName('');
    showToast('تمت إضافة الباقة', 'success');
  };

  const handleArchivePlan = async (plan: Plan) => {
    await repo.savePlan(
      gym.id,
      {
        name: plan.name,
        type: plan.type,
        days: plan.days,
        sessionsCount: plan.sessionsCount,
        price: plan.price,
        maxFreezeDays: plan.maxFreezeDays,
        archived: true,
      },
      plan.id,
    );
    showToast('تمت أرشفة الباقة');
  };

  const handleSaveSettings = async () => {
    await repo.updateGymSettings(gym.id, {
      cancelHours: Math.max(0, Number(cancelHours) || 0),
      expiringDays: Math.max(1, Number(expiringDays) || 7),
      countryCode: countryCode.trim() || '20',
      currency: currency.trim() || 'ج.م',
      defaultMaxFreezeDays: gym.settings.defaultMaxFreezeDays,
    });
    showToast('تم حفظ الإعدادات', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-100">الباقات والأسعار</h2>
          <p className="text-xs text-slate-400">يدعم الباقات الزمنية وباقات الحصص (PT)</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          <span>باقة جديدة</span>
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {activePlans.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-100">{p.name}</h3>
              <p className="text-xs text-slate-400">
                {p.days} يوم
                {p.type === 'sessions' ? ` · ${p.sessionsCount} حصة` : ''} · أقصى تجميد{' '}
                {p.maxFreezeDays} يوم
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-base font-extrabold text-amber-400">
                {formatMoney(p.price, gym.settings.currency)}
              </span>
              <button
                type="button"
                onClick={() => handleArchivePlan(p)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
              >
                <Archive className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex items-center gap-2">
          <Settings className="h-5 w-5 text-amber-400" />
          <h3 className="text-base font-bold text-slate-100">إعدادات الجيم</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              الإلغاء قبل الحصة بـ (ساعات)
            </label>
            <input
              type="number"
              value={cancelHours}
              onChange={(e) => setCancelHours(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              التنبيه قبل الانتهاء بـ (أيام)
            </label>
            <input
              type="number"
              value={expiringDays}
              onChange={(e) => setExpiringDays(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              كود الدولة للواتساب (مثلاً 20 لمصر)
            </label>
            <input
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">العملة</label>
            <input
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={handleSaveSettings}
          className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          حفظ الإعدادات
        </button>
      </div>

      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="إضافة باقة جديدة"
      >
        <div className="space-y-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="اسم الباقة"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as PlanType)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="duration">باقة زمنية (أيام)</option>
            <option value="sessions">باقة حصص / PT</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">المدة بالأيام</label>
              <input
                type="number"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">السعر</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
          {type === 'sessions' && (
            <div>
              <label className="mb-1 block text-xs text-slate-400">عدد الحصص</label>
              <input
                type="number"
                value={sessionsCount}
                onChange={(e) => setSessionsCount(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-slate-400">الحد الأقصى لأيام التجميد</label>
            <input
              type="number"
              value={maxFreezeDays}
              onChange={(e) => setMaxFreezeDays(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={handleSavePlan}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950"
          >
            حفظ الباقة
          </button>
        </div>
      </ResponsiveModal>
    </div>
  );
}
