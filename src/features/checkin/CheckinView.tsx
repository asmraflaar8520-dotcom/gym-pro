import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle2, QrCode, Search, XCircle } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Member } from '@/domain/models/types';
import { formatMoney, todayIso } from '@/domain/services/dateUtils';
import { canMemberAccessGym, getMemberStatus } from '@/domain/services/subscriptionService';
import { matchesMemberSearch } from '@/domain/validators/inputValidators';
import { useToast } from '@/shared/components/Toast';

interface ScanResult {
  ok: boolean;
  member?: Member;
  message: string;
}

export function CheckinView() {
  const { gym, user, members, todayAttendance, repo } = useApp();
  const { showToast } = useToast();

  const [scanning, setScanning] = useState(false);
  const [search, setSearch] = useState('');
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const today = todayIso();

  const processToken = async (tokenOrId: string) => {
    if (!gym || !user) return;
    const member = members.find(
      (m) => !m.archived && (m.qrToken === tokenOrId || m.id === tokenOrId),
    );
    if (!member) {
      setLastResult({ ok: false, message: 'كود QR غير معروف أو غير مسجل' });
      return;
    }

    const allowed = canMemberAccessGym(member, gym.settings, today);
    if (!allowed) {
      const st = getMemberStatus(member, gym.settings, today);
      setLastResult({
        ok: false,
        member,
        message: `مرفوض: اشتراك ${member.name} (${st.label})`,
      });
      return;
    }

    await repo.recordAttendance(gym.id, member, 'qr', user.uid);
    setLastResult({
      ok: true,
      member,
      message: `دخول مسموح: ${member.name}`,
    });
    showToast(`تم تسجيل حضور ${member.name}`, 'success');
  };

  useEffect(() => {
    if (!scanning) return;
    const qr = new Html5Qrcode('qr-reader-box');
    scannerRef.current = qr;
    let stopped = false;

    qr.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      (decodedText) => {
        if (stopped) return;
        stopped = true;
        processToken(decodedText);
        qr.stop().catch(() => {});
        setScanning(false);
      },
      () => {},
    ).catch(() => {
      showToast('تعذر تشغيل الكاميرا — تأكد من صلاحية المتصفح', 'error');
      setScanning(false);
    });

    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  if (!gym || !user) return null;

  const manualCandidates = members
    .filter((m) => !m.archived && matchesMemberSearch(m, search))
    .slice(0, 8);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-amber-400" />
              <h2 className="text-base font-bold text-slate-100">ماسح QR للبوابة</h2>
            </div>
            <button
              type="button"
              onClick={() => setScanning((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                scanning
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              {scanning ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              <span>{scanning ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}</span>
            </button>
          </div>

          <div
            id="qr-reader-box"
            className={`overflow-hidden rounded-xl border border-dashed border-slate-700 bg-slate-950 ${
              scanning ? 'min-h-64' : 'flex h-40 items-center justify-center'
            }`}
          >
            {!scanning && (
              <p className="text-xs text-slate-500">اضغط «تشغيل الكاميرا» لمسح كارت العضو</p>
            )}
          </div>

          {lastResult && (
            <div
              className={`mt-4 flex items-start gap-3 rounded-xl border p-3.5 ${
                lastResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              {lastResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              )}
              <div>
                <p className="text-sm font-bold">{lastResult.message}</p>
                {lastResult.member && lastResult.member.debtAmount > 0 && (
                  <p className="mt-1 text-xs font-semibold text-amber-300">
                    تنبيه: عليه متأخرات بقيمة{' '}
                    {formatMoney(lastResult.member.debtAmount, gym.settings.currency)}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-200">تسجيل حضور يدوي سريع</h3>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="اكتب اسم المشترك أو رقمه..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pr-9 pl-3 text-sm"
            />
          </div>
          <div className="space-y-2">
            {manualCandidates.map((m) => {
              const ok = canMemberAccessGym(m, gym.settings, today);
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-100">{m.name}</p>
                    <p className="text-xs text-slate-400">{m.planName}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!ok}
                    onClick={async () => {
                      await repo.recordAttendance(gym.id, m, 'manual', user.uid);
                      showToast(`تم تسجيل حضور ${m.name}`, 'success');
                    }}
                    className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-35"
                  >
                    {ok ? 'تسجيل' : 'غير ساري'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-3 text-base font-bold text-slate-100">
          سجل حضور اليوم ({todayAttendance.length})
        </h2>
        <div className="space-y-2">
          {todayAttendance.length === 0 ? (
            <p className="text-sm text-slate-400">لم يتم تسجيل حضور اليوم بعد.</p>
          ) : (
            todayAttendance.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
              >
                <div>
                  <p className="text-sm font-bold text-slate-100">{a.memberName}</p>
                  <p className="text-xs text-slate-400">
                    {new Date(a.timestamp).toLocaleTimeString('ar-EG', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <span className="rounded-full border border-slate-700 px-2.5 py-0.5 text-[11px] text-slate-300">
                  {a.method === 'qr' ? 'QR' : 'يدوي'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
