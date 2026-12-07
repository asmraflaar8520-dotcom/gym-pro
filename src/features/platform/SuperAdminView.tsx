import { useState } from 'react';
import { Building2, CalendarPlus, Dumbbell, LogOut, Pause, Play, Repeat, Zap } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Gym, GymStatus } from '@/domain/models/types';
import { formatArabicDate } from '@/domain/services/dateUtils';
import {
  activationPatch,
  gymAccess,
  gymStatus as resolveGymStatus,
  gymTier,
  subscriptionExtensionPatch,
  type GymAccess,
} from '@/domain/services/platformService';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { useToast } from '@/shared/components/Toast';

const STATUS_META: Record<GymStatus, { label: string; classes: string }> = {
  pending: {
    label: 'بانتظار التفعيل',
    classes: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  },
  trial: { label: 'فترة تجريبية', classes: 'border-sky-500/30 bg-sky-500/15 text-sky-300' },
  active: { label: 'نشط', classes: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300' },
  suspended: { label: 'موقوف', classes: 'border-rose-500/30 bg-rose-500/15 text-rose-300' },
};

const ACCESS_LABELS: Record<GymAccess, string> = {
  full: 'وصول كامل',
  readonly: 'قراءة فقط — يحتاج تجديد',
  pending: 'محجوب حتى التفعيل',
  suspended: 'محجوب — موقوف',
};

interface PendingAction {
  gymName: string;
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
  run: () => Promise<void>;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  return formatArabicDate(iso.slice(0, 10));
}

const actionButtonClasses =
  'inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:bg-slate-800';

export function SuperAdminView() {
  const { gyms, platformRepo, user, logout } = useApp();
  const { showToast } = useToast();
  const [action, setAction] = useState<PendingAction | null>(null);
  // Access states are evaluated against the moment the console loads.
  const [now] = useState(() => new Date());

  const confirm = (
    gym: Gym,
    actionBase: Omit<PendingAction, 'gymName' | 'run'>,
    patch: Partial<Gym>,
  ) => {
    setAction({
      ...actionBase,
      gymName: gym.name,
      run: async () => {
        try {
          await platformRepo.updateGymPlatform(gym.id, patch);
          showToast('تم تنفيذ الإجراء بنجاح', 'success');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء', 'error');
        }
      },
    });
  };

  const handleActivate = (gym: Gym) =>
    confirm(
      gym,
      {
        title: 'تفعيل الجيم',
        description: `سيتم تفعيل «${gym.name}» وبدء فترة تجريبية مدتها 14 يومًا من الآن.`,
        confirmLabel: 'تفعيل',
        danger: false,
      },
      activationPatch(new Date()),
    );

  const handleSuspend = (gym: Gym) =>
    confirm(
      gym,
      {
        title: 'إيقاف الجيم',
        description: `سيتم إيقاف «${gym.name}» مؤقتًا ولن يتمكن فريقه من الدخول حتى يتم استئنافه.`,
        confirmLabel: 'إيقاف',
        danger: true,
      },
      { status: 'suspended' },
    );

  const handleResume = (gym: Gym) => {
    // Back to trial when its trial window is still open, otherwise active.
    const backToTrial = gym.trialEndsAt != null && new Date(gym.trialEndsAt).getTime() > Date.now();
    confirm(
      gym,
      {
        title: 'استئناف الجيم',
        description: `سيتم استئناف «${gym.name}» وإعادته إلى حالة ${
          backToTrial ? 'الفترة التجريبية' : 'النشط'
        }.`,
        confirmLabel: 'استئناف',
        danger: false,
      },
      { status: backToTrial ? 'trial' : 'active' },
    );
  };

  const handleToggleTier = (gym: Gym) => {
    const nextTier = gymTier(gym) === 'basic' ? 'advanced' : 'basic';
    confirm(
      gym,
      {
        title: 'تغيير باقة الجيم',
        description: `سيتم تغيير باقة «${gym.name}» إلى الباقة ${
          nextTier === 'advanced' ? 'المتقدمة' : 'الأساسية'
        }.`,
        confirmLabel: 'تغيير الباقة',
        danger: false,
      },
      { tier: nextTier },
    );
  };

  const handleExtend = (gym: Gym) =>
    confirm(
      gym,
      {
        title: 'تمديد الاشتراك',
        description: `سيتم تمديد اشتراك «${gym.name}» لمدة 30 يومًا وتفعيله كاشتراك مدفوع.`,
        confirmLabel: 'تمديد 30 يوم',
        danger: false,
      },
      subscriptionExtensionPatch(gym, new Date()),
    );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20">
              <Dumbbell className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold text-slate-100">لوحة مشرف المنصة</h1>
              <p className="truncate text-xs text-slate-400">
                إدارة الجيمات المشتركة وتفعيلها · {user?.displayName ?? ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-sm font-bold text-slate-200 transition hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>تسجيل الخروج</span>
          </button>
        </header>

        {gyms.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center">
            <Building2 className="mx-auto mb-3 h-8 w-8 text-slate-600" />
            <p className="text-sm font-semibold text-slate-300">لا توجد جيمات مسجلة بعد</p>
            <p className="mt-1 text-xs text-slate-500">ستظهر هنا الجيمات فور تسجيلها على المنصة.</p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {gyms.map((gym) => {
              const status = resolveGymStatus(gym);
              const tier = gymTier(gym);
              const access = gymAccess(gym, now);
              const statusMeta = STATUS_META[status];
              return (
                <article
                  key={gym.id}
                  className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-5"
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <h2 className="min-w-0 truncate text-base font-extrabold text-slate-100">
                      {gym.name}
                    </h2>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusMeta.classes}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                        {tier === 'advanced' ? 'الباقة المتقدمة' : 'الباقة الأساسية'}
                      </span>
                    </div>
                  </div>

                  <dl className="mb-4 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div>
                      <dt className="text-slate-500">تاريخ التسجيل</dt>
                      <dd className="mt-0.5 font-semibold text-slate-300">
                        {formatDate(gym.createdAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">حالة الوصول الحالية</dt>
                      <dd className="mt-0.5 font-semibold text-slate-300">
                        {ACCESS_LABELS[access]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">نهاية الفترة التجريبية</dt>
                      <dd className="mt-0.5 font-semibold text-slate-300">
                        {formatDate(gym.trialEndsAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">نهاية الاشتراك المدفوع</dt>
                      <dd className="mt-0.5 font-semibold text-slate-300">
                        {formatDate(gym.subscriptionEndsAt)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">معرّف المالك</dt>
                      <dd
                        className="mt-0.5 truncate font-mono text-[11px] text-slate-400"
                        dir="ltr"
                      >
                        {gym.ownerUid.slice(0, 12)}…
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
                    {status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleActivate(gym)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>تفعيل</span>
                      </button>
                    )}
                    {(status === 'trial' || status === 'active') && (
                      <button
                        type="button"
                        onClick={() => handleSuspend(gym)}
                        className={`${actionButtonClasses} hover:border-rose-500/40 hover:text-rose-300`}
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>إيقاف</span>
                      </button>
                    )}
                    {status === 'suspended' && (
                      <button
                        type="button"
                        onClick={() => handleResume(gym)}
                        className={`${actionButtonClasses} hover:border-emerald-500/40 hover:text-emerald-300`}
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>استئناف</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleTier(gym)}
                      className={actionButtonClasses}
                    >
                      <Repeat className="h-3.5 w-3.5" />
                      <span>تغيير الباقة</span>
                    </button>
                    {status !== 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleExtend(gym)}
                        className={actionButtonClasses}
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        <span>تمديد 30 يوم</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(action)}
        title={action?.title ?? ''}
        description={action?.description ?? ''}
        confirmLabel={action?.confirmLabel ?? 'تأكيد'}
        danger={action?.danger ?? false}
        onConfirm={() => {
          if (action) void action.run();
        }}
        onCancel={() => setAction(null)}
      />
    </div>
  );
}
