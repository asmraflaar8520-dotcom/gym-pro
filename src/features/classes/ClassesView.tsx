import { useState } from 'react';
import { Archive, Check, Plus, X } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { ClassSession } from '@/domain/models/types';
import { ARABIC_DAYS, formatArabicDate, formatArabicTime } from '@/domain/services/dateUtils';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ResponsiveModal } from '@/shared/components/ResponsiveModal';
import { useToast } from '@/shared/components/Toast';

export function ClassesView() {
  const { gym, classes, bookings, repo } = useApp();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(0);
  const [time, setTime] = useState('18:00');
  const [capacity, setCapacity] = useState('12');
  const [archiveTarget, setArchiveTarget] = useState<ClassSession | null>(null);

  if (!gym) return null;
  const activeClasses = classes.filter((c) => !c.archived);
  const upcomingBookings = bookings.filter((b) => b.status === 'booked' || b.status === 'waitlist');

  const handleSave = async () => {
    const cap = Number(capacity);
    if (!name.trim() || !time || cap <= 0) {
      showToast('أدخل بيانات الحصة بشكل صحيح', 'error');
      return;
    }
    await repo.saveClass(gym.id, {
      name: name.trim(),
      dayOfWeek,
      time,
      capacity: cap,
      archived: false,
    });
    setModalOpen(false);
    setName('');
    showToast('تمت إضافة الحصة', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-100">جدول الحصص الأسبوعي</h2>
          <p className="text-xs text-slate-400">إدارة الحصص ومتابعة حضور المتدربين</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          <span>حصة جديدة</span>
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {activeClasses.map((c) => (
          <div
            key={c.id}
            className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-100">{c.name}</h3>
              <p className="text-xs text-slate-400">
                {ARABIC_DAYS[c.dayOfWeek]} · {formatArabicTime(c.time)} · السعة {c.capacity} مكان
              </p>
            </div>
            <button
              type="button"
              onClick={() => setArchiveTarget(c)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
              title="أرشفة الحصة"
            >
              <Archive className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-200">الحجوزات القادمة وقائمة الانتظار</h3>
        <div className="space-y-2">
          {upcomingBookings.length === 0 ? (
            <p className="text-sm text-slate-400">لا توجد حجوزات حالياً.</p>
          ) : (
            upcomingBookings.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
              >
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    {b.memberName} — <span className="text-amber-400">{b.className}</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {formatArabicDate(b.date)} · {formatArabicTime(b.time)}
                    {b.status === 'waitlist' && (
                      <span className="ms-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">
                        قائمة انتظار
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => repo.updateBookingStatus(gym.id, b.id, 'attended')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>حضر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => repo.updateBookingStatus(gym.id, b.id, 'noshow')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-400 hover:bg-rose-500/25"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>غاب</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="إضافة حصة أسبوعية"
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">اسم الحصة</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">اليوم</label>
            <select
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              {ARABIC_DAYS.map((d, idx) => (
                <option key={d} value={idx}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">الوقت</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">السعة</label>
              <input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
          >
            حفظ الحصة
          </button>
        </div>
      </ResponsiveModal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="أرشفة الحصة"
        description={`هل تريد أرشفة حصة "${archiveTarget?.name}"؟ لن تظهر في جدول الحجز الجديد مع بقاء السجلات القديمة.`}
        confirmLabel="أرشفة"
        onConfirm={() => {
          if (archiveTarget) {
            repo.saveClass(
              gym.id,
              {
                name: archiveTarget.name,
                dayOfWeek: archiveTarget.dayOfWeek,
                time: archiveTarget.time,
                capacity: archiveTarget.capacity,
                archived: true,
              },
              archiveTarget.id,
            );
            showToast('تمت أرشفة الحصة');
          }
        }}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
