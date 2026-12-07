import { useState } from 'react';
import { Archive, Plus, Settings, Sparkles } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { GymFeatures, Plan, PlanType } from '@/domain/models/types';
import { formatMoney } from '@/domain/services/dateUtils';
import { effectiveFeatures, gymTier, TIER_FEATURES } from '@/domain/services/platformService';
import { ResponsiveModal } from '@/shared/components/ResponsiveModal';
import { useToast } from '@/shared/components/Toast';

function FeatureToggleRow({
  title,
  description,
  enabled,
  allowed,
  onToggle,
}: {
  title: string;
  description: string;
  enabled: boolean;
  allowed: boolean;
  onToggle: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-100">{title}</p>
        <p className="text-xs text-slate-400">{description}</p>
        {!allowed && (
          <p className="mt-1 text-xs font-semibold text-amber-400">غير متاحة في الباقة الأساسية</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={title}
        disabled={!allowed}
        onClick={() => onToggle(!enabled)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          enabled ? 'bg-amber-500' : 'bg-slate-700'
        } ${allowed ? '' : 'cursor-not-allowed opacity-40'}`}
      >
        <span
          className="absolute top-0.5 start-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
          style={{ transform: enabled ? 'translateX(-20px)' : 'translateX(0)' }}
        />
      </button>
    </div>
  );
}

export function PlansAndSettingsView() {
  const { gym, plans, repo, refreshGym } = useApp();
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

  const tier = gymTier(gym);
  const tierCeiling = TIER_FEATURES[tier];
  const storedFeatures: GymFeatures = {
    coach: gym.features?.coach ?? tierCeiling.coach,
    branches: gym.features?.branches ?? tierCeiling.branches,
  };
  const features = effectiveFeatures(gym);

  const handleToggleFeature = async (key: keyof GymFeatures, value: boolean) => {
    const next: GymFeatures = { ...storedFeatures };
    next[key] = value;
    try {
      await repo.updateGymFeatures(gym.id, next);
      await refreshGym();
      showToast('تم تحديث مزايا الجيم', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تحديث المزايا', 'error');
    }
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

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-1 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-amber-400" />
          <h3 className="text-base font-bold text-slate-100">مزايا الجيم</h3>
        </div>
        <p className="mb-4 text-xs text-slate-400">
          باقتك الحالية: {tier === 'advanced' ? 'المتقدمة' : 'الأساسية'} — فعّل أو عطّل الوحدات
          الاختيارية المتاحة لجيمك.
        </p>
        <div className="space-y-2.5">
          <FeatureToggleRow
            title="وحدة المدرب (Coach)"
            description="حسابات المدربين وإسناد الحصص إليهم"
            enabled={features.coach}
            allowed={tierCeiling.coach}
            onToggle={(value) => handleToggleFeature('coach', value)}
          />
          <FeatureToggleRow
            title="الفروع المتعددة"
            description="إدارة أكثر من فرع للجيم من نفس الحساب"
            enabled={features.branches}
            allowed={tierCeiling.branches}
            onToggle={(value) => handleToggleFeature('branches', value)}
          />
        </div>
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
