import React, { useEffect, useState } from 'react';
import {
  Building2,
  ChevronDown,
  Crown,
  Dumbbell,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import type { Member } from '@/domain/models/types';
import { useToast } from '@/shared/components/Toast';

export function AuthScreen() {
  const { isDemoMode, loginFirebase, registerOwnerFirebase, loginDemoAs, repo, platformRepo } =
    useApp();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [gymName, setGymName] = useState('');
  const [busy, setBusy] = useState(false);

  const [demoMembers, setDemoMembers] = useState<Member[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState('');

  const [regGymName, setRegGymName] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  const [showMoreDemo, setShowMoreDemo] = useState(false);
  const [showDemoRegister, setShowDemoRegister] = useState(false);

  useEffect(() => {
    if (!isDemoMode) return;
    return repo.subscribeMembers('demo-gym', (list) => {
      setDemoMembers(list);
      if (list[0] && !selectedMemberId) setSelectedMemberId(list[0].id);
    });
  }, [isDemoMode, repo, selectedMemberId]);

  const handleRegisterDemoGym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regGymName.trim() || !regOwnerName.trim()) {
      showToast('أدخل اسم الجيم واسم المالك', 'error');
      return;
    }
    setRegBusy(true);
    try {
      await platformRepo.registerDemoGym(regGymName.trim(), regOwnerName.trim());
      showToast('تم استلام طلب الجيم — بانتظار تفعيل مشرف المنصة', 'success');
      setRegGymName('');
      setRegOwnerName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تسجيل الجيم', 'error');
    } finally {
      setRegBusy(false);
    }
  };

  const handleFirebaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginFirebase(email.trim(), password);
      } else {
        if (!name.trim() || !gymName.trim()) {
          showToast('أدخل اسمك واسم الجيم', 'error');
          setBusy(false);
          return;
        }
        await registerOwnerFirebase(email.trim(), password, name.trim(), gymName.trim());
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تسجيل الدخول', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20">
            <Dumbbell className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-100">جيم برو</h1>
            <p className="text-xs text-slate-400">نظام إدارة الجيم والعضويات السحابي</p>
          </div>
        </div>

        {isDemoMode ? (
          <div className="space-y-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              وضع التجربة المحلي
            </p>

            <button
              type="button"
              onClick={() => loginDemoAs('owner')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-amber-400"
            >
              <ShieldCheck className="h-5 w-5" />
              <span>دخول كصاحب الجيم (Owner)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMoreDemo((v) => !v)}
              aria-expanded={showMoreDemo}
              className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-bold text-slate-400 transition hover:text-slate-200"
            >
              <span>خيارات تجربة أخرى</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showMoreDemo ? 'rotate-180' : ''}`}
              />
            </button>

            {showMoreDemo && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => loginDemoAs('receptionist')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 transition hover:bg-slate-700"
                >
                  <UserCheck className="h-5 w-5 text-emerald-400" />
                  <span>دخول كموظف استقبال (Receptionist)</span>
                </button>

                <button
                  type="button"
                  onClick={() => loginDemoAs('super_admin')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 transition hover:bg-slate-700"
                >
                  <Crown className="h-5 w-5 text-sky-400" />
                  <span>دخول كمشرف المنصة (Super Admin)</span>
                </button>

                <div className="border-t border-slate-800 pt-4">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-400">
                    أو ادخل كمتدرب (Member Portal)
                  </label>
                  <select
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="mb-2.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100"
                  >
                    {demoMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.planName})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedMemberId}
                    onClick={() => loginDemoAs('member', selectedMemberId)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Users className="h-4 w-4 text-amber-400" />
                    <span>دخول بوابة المتدرب</span>
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setShowDemoRegister((v) => !v)}
                aria-expanded={showDemoRegister}
                className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-bold text-slate-400 transition hover:text-slate-200"
              >
                <Building2 className="h-4 w-4 text-amber-400" />
                <span>تسجيل جيم جديد على المنصة (تجريبي)</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showDemoRegister ? 'rotate-180' : ''}`}
                />
              </button>

              {showDemoRegister && (
                <form onSubmit={handleRegisterDemoGym} className="space-y-2.5 pt-3">
                  <input
                    value={regGymName}
                    onChange={(e) => setRegGymName(e.target.value)}
                    placeholder="اسم الجيم"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100"
                  />
                  <input
                    value={regOwnerName}
                    onChange={(e) => setRegOwnerName(e.target.value)}
                    placeholder="اسم صاحب الجيم"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={regBusy}
                    className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-bold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    {regBusy ? 'جاري الإرسال...' : 'إرسال طلب التسجيل'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleFirebaseSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`rounded-lg py-2 text-xs font-bold ${
                  mode === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`rounded-lg py-2 text-xs font-bold ${
                  mode === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                تسجيل جيم جديد
              </button>
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">اسم صاحب الجيم</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">اسم الجيم</label>
                  <input
                    required
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-400">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">كلمة المرور</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {busy ? 'جاري التنفيذ...' : mode === 'login' ? 'دخول' : 'إنشاء الجيم والبدء'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
