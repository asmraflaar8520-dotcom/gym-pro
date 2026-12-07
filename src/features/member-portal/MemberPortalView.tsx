import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '@/app/AppContext';
import {
  canCancelBooking,
  generateUpcomingSessions,
  validateBookingAttempt,
} from '@/domain/services/bookingService';
import {
  ARABIC_DAYS,
  formatArabicDate,
  formatArabicTime,
  formatMoney,
  formatNumber,
  todayIso,
} from '@/domain/services/dateUtils';
import { canMemberAccessGym, getMemberStatus } from '@/domain/services/subscriptionService';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useToast } from '@/shared/components/Toast';

export function MemberPortalView({ tab }: { tab: 'sub' | 'book' | 'mine' }) {
  const { gym, currentMember, plans, classes, bookings, repo } = useApp();
  const { showToast } = useToast();

  if (!gym || !currentMember) {
    return <p className="text-sm text-slate-400">جاري تحميل بيانات الاشتراك...</p>;
  }

  const today = todayIso();
  const st = getMemberStatus(currentMember, gym.settings, today);
  const plan = plans.find((p) => p.id === currentMember.planId);
  const totalDays = plan?.days ?? 30;
  const pct = Math.max(0, Math.min(100, (st.daysLeft / totalDays) * 100));
  const canBook = canMemberAccessGym(currentMember, gym.settings, today);

  if (tab === 'sub') {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">{gym.name}</span>
            <StatusBadge status={st} />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-5xl font-extrabold text-amber-400">
              {st.daysLeft < 0 ? '0' : formatNumber(st.daysLeft)}
            </span>
            <span className="text-sm text-slate-400">
              {st.daysLeft < 0 ? `انتهى منذ ${formatNumber(-st.daysLeft)} يوم` : 'يوم متبقي'}
            </span>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-3 flex justify-between text-xs text-slate-400">
            <span>البداية: {formatArabicDate(currentMember.startDate)}</span>
            <span>
              {currentMember.frozenAt
                ? 'الاشتراك مجمّد'
                : `ينتهي: ${formatArabicDate(currentMember.endDate)}`}
            </span>
          </div>
          {currentMember.debtAmount > 0 && (
            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-bold text-rose-300">
              متبقي عليك رصيد آجل: {formatMoney(currentMember.debtAmount, gym.settings.currency)}
            </div>
          )}
        </div>

        {/* Digital QR Membership Card */}
        <div className="flex flex-col items-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h2 className="mb-1 text-base font-bold text-slate-100">كارت الدخول الرقمي (QR)</h2>
          <p className="mb-4 text-xs text-slate-400">اعرض هذا الكود عند بوابة الاستقبال للدخول</p>
          <div className="rounded-2xl bg-white p-4 shadow-lg">
            <QRCodeSVG value={currentMember.qrToken} size={180} />
          </div>
          <p className="mt-3 text-xs font-semibold text-slate-400">{currentMember.name}</p>
        </div>
      </div>
    );
  }

  if (tab === 'book') {
    const upcoming = generateUpcomingSessions(classes, new Date(), 7);
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        {!canBook && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-300">
            اشتراكك غير ساري حالياً للحجز. تواصل مع إدارة الجيم للتجديد.
          </div>
        )}
        {upcoming.map(({ classSession, date, startsAt }) => {
          const sessionBookings = bookings.filter(
            (b) => b.classId === classSession.id && b.date === date && b.status !== 'cancelled',
          );
          const myBooking = sessionBookings.find((b) => b.memberId === currentMember.id);
          const confirmedCount = sessionBookings.filter((b) => b.status === 'booked').length;
          const isFull = confirmedCount >= classSession.capacity;

          return (
            <div
              key={`${classSession.id}-${date}`}
              className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-4"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-100">{classSession.name}</h3>
                <p className="text-xs text-slate-400">
                  {ARABIC_DAYS[startsAt.getDay()]} {formatArabicDate(date)} ·{' '}
                  {formatArabicTime(classSession.time)}
                </p>
                <p className="mt-0.5 text-xs text-amber-400">
                  {formatNumber(confirmedCount)} / {formatNumber(classSession.capacity)} محجوز
                </p>
              </div>
              {myBooking ? (
                <button
                  type="button"
                  onClick={async () => {
                    const check = canCancelBooking(
                      myBooking.date,
                      myBooking.time,
                      gym.settings.cancelHours,
                    );
                    if (!check.allowed) {
                      showToast(check.reason ?? 'تعذر الإلغاء', 'error');
                      return;
                    }
                    await repo.updateBookingStatus(gym.id, myBooking.id, 'cancelled');
                    showToast('تم إلغاء الحجز');
                  }}
                  className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  {myBooking.status === 'waitlist' ? 'إلغاء الانتظار' : 'إلغاء الحجز'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canBook}
                  onClick={async () => {
                    const check = validateBookingAttempt(
                      currentMember,
                      classSession,
                      date,
                      sessionBookings,
                      gym.settings,
                      today,
                    );
                    if (!check.allowed || !check.targetStatus) {
                      showToast(check.reason ?? 'لا يمكن الحجز', 'error');
                      return;
                    }
                    await repo.createBooking(gym.id, {
                      memberId: currentMember.id,
                      memberName: currentMember.name,
                      classId: classSession.id,
                      className: classSession.name,
                      date,
                      time: classSession.time,
                      status: check.targetStatus,
                    });
                    showToast(
                      check.targetStatus === 'waitlist'
                        ? 'الحصة مكتملة — تم تسجيلك في قائمة الانتظار'
                        : 'تم حجز الحصة بنجاح',
                      'success',
                    );
                  }}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                >
                  {isFull ? 'قائمة انتظار' : 'احجز'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // tab === 'mine'
  const myBookings = bookings
    .filter(
      (b) =>
        b.memberId === currentMember.id &&
        b.date >= today &&
        (b.status === 'booked' || b.status === 'waitlist'),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {myBookings.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center text-sm text-slate-400">
          ليس لديك حجوزات قادمة. افتح تبويب «احجز» لاختيار حصتك.
        </div>
      ) : (
        myBookings.map((b) => (
          <div
            key={b.id}
            className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-4"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-100">{b.className}</h3>
              <p className="text-xs text-slate-400">
                {formatArabicDate(b.date)} · {formatArabicTime(b.time)}
                {b.status === 'waitlist' && ' · قائمة انتظار'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const check = canCancelBooking(b.date, b.time, gym.settings.cancelHours);
                if (!check.allowed) {
                  showToast(check.reason ?? 'تعذر الإلغاء', 'error');
                  return;
                }
                await repo.updateBookingStatus(gym.id, b.id, 'cancelled');
                showToast('تم إلغاء الحجز');
              }}
              className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              إلغاء
            </button>
          </div>
        ))
      )}
    </div>
  );
}
