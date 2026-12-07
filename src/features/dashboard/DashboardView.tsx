import { AlertCircle, MessageCircle, TrendingUp, UserCheck, Users, Wallet } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import {
  currentMonthKey,
  formatMoney,
  formatNumber,
  getLastNMonthsKeys,
  todayIso,
} from '@/domain/services/dateUtils';
import { getMemberStatus } from '@/domain/services/subscriptionService';
import { buildWhatsAppUrl } from '@/domain/validators/inputValidators';

export function DashboardView() {
  const { gym, user, members, todayAttendance, monthlyStats, bookings, classes } = useApp();
  if (!gym || !user) return null;

  const isOwner = user.role === 'owner';
  const today = todayIso();
  const activeMembers = members.filter((m) => !m.archived);

  const statuses = activeMembers.map((m) => ({
    member: m,
    status: getMemberStatus(m, gym.settings, today),
  }));

  const activeCount = statuses.filter(
    (s) => s.status.key === 'active' || s.status.key === 'soon',
  ).length;
  const expiringOrExpired = statuses
    .filter(
      (s) => s.status.key === 'soon' || s.status.key === 'expired' || s.status.key === 'depleted',
    )
    .sort((a, b) => a.status.daysLeft - b.status.daysLeft)
    .slice(0, 8);

  const debtors = activeMembers.filter((m) => m.debtAmount > 0);
  const totalDebt = debtors.reduce((sum, m) => sum + m.debtAmount, 0);

  const curMonth = currentMonthKey();
  const curStats = monthlyStats.find((s) => s.monthKey === curMonth);
  const curRevenue = curStats?.totalRevenue ?? 0;
  const curNetProfit = (curStats?.totalRevenue ?? 0) - (curStats?.totalExpenses ?? 0);

  const last6Months = getLastNMonthsKeys(6).map(({ key, label }) => {
    const found = monthlyStats.find((s) => s.monthKey === key);
    return { key, label, value: found?.totalRevenue ?? 0 };
  });
  const maxChart = Math.max(1, ...last6Months.map((m) => m.value));

  const bookingCounts: Record<string, number> = {};
  bookings.forEach((b) => {
    if (b.status !== 'cancelled') {
      bookingCounts[b.classId] = (bookingCounts[b.classId] ?? 0) + 1;
    }
  });
  const topClasses = classes
    .filter((c) => !c.archived)
    .map((c) => ({ cls: c, count: bookingCounts[c.id] ?? 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">مشترك نشط</span>
            <Users className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-100">{formatNumber(activeCount)}</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">حضور اليوم</span>
            <UserCheck className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-100">
            {formatNumber(todayAttendance.length)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">متأخرات (آجل)</span>
            <AlertCircle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-400">
            {formatMoney(totalDebt, gym.settings.currency)}
          </p>
        </div>

        {isOwner && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-semibold">صافي ربح الشهر</span>
              <Wallet className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-emerald-400">
              {formatMoney(curNetProfit, gym.settings.currency)}
            </p>
          </div>
        )}
      </div>

      {isOwner && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-200">إيرادات آخر 6 شهور</h2>
              <p className="text-xs text-slate-400">
                إجمالي الشهر الحالي: {formatMoney(curRevenue, gym.settings.currency)}
              </p>
            </div>
            <TrendingUp className="h-5 w-5 text-amber-400" />
          </div>
          <div className="flex h-32 items-end gap-3">
            {last6Months.map((m) => (
              <div key={m.key} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-24 w-full items-end justify-center rounded-lg bg-slate-950/60 p-1">
                  <div
                    className="w-full max-w-8 rounded-t-md bg-amber-500 transition-all"
                    style={{ height: `${Math.max(6, (m.value / maxChart) * 100)}%` }}
                    title={formatMoney(m.value, gym.settings.currency)}
                  />
                </div>
                <span className="text-[11px] text-slate-400">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-200">اشتراكات تحتاج متابعة</h2>
          <div className="space-y-2.5">
            {expiringOrExpired.length === 0 ? (
              <p className="text-sm text-slate-400">لا توجد اشتراكات قريبة من الانتهاء حالياً.</p>
            ) : (
              expiringOrExpired.map(({ member, status }) => {
                const msg = `أهلاً ${member.name}، اشتراكك في ${gym.name} ${
                  status.daysLeft < 0 ? 'انتهى' : `سينتهي خلال ${status.daysLeft} يوم`
                }. يسعدنا تجديده في الاستقبال.`;
                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-100">{member.name}</p>
                      <p className="text-xs text-slate-400">
                        {status.key === 'depleted'
                          ? 'نفدت حصص الباقة'
                          : status.daysLeft < 0
                            ? `انتهى منذ ${formatNumber(-status.daysLeft)} يوم`
                            : `متبقي ${formatNumber(status.daysLeft)} يوم`}
                      </p>
                    </div>
                    <a
                      target="_blank"
                      rel="noopener noreferrer"
                      href={buildWhatsAppUrl(member.phone, gym.settings.countryCode, msg)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/20"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>واتساب</span>
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-200">أكثر الحصص طلباً</h2>
          <div className="space-y-2.5">
            {topClasses.length === 0 ? (
              <p className="text-sm text-slate-400">لا توجد حصص مسجلة بعد.</p>
            ) : (
              topClasses.map(({ cls, count }) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                >
                  <span className="text-sm font-semibold text-slate-100">{cls.name}</span>
                  <span className="text-xs font-bold text-amber-400">
                    {formatNumber(count)} حجز
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
