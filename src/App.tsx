import React, { useState } from 'react';
import {
  Ban,
  Calendar,
  CalendarCheck,
  CreditCard,
  Eye,
  Hourglass,
  LayoutDashboard,
  LogOut,
  QrCode,
  Settings,
  Sparkles,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { AppProvider, useApp } from '@/app/AppContext';
import { gymAccess, gymStatus } from '@/domain/services/platformService';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { CheckinView } from '@/features/checkin/CheckinView';
import { ClassesView } from '@/features/classes/ClassesView';
import { DashboardView } from '@/features/dashboard/DashboardView';
import { FinanceView } from '@/features/finance/FinanceView';
import { MemberPortalView } from '@/features/member-portal/MemberPortalView';
import { MembersView } from '@/features/members/MembersView';
import { PlansAndSettingsView } from '@/features/plans/PlansAndSettingsView';
import { SuperAdminView } from '@/features/platform/SuperAdminView';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { ResponsiveShell, type NavItem } from '@/shared/components/ResponsiveShell';
import { ToastProvider } from '@/shared/components/Toast';

/** Full-screen gate shown instead of the app when platform access is blocked. */
function AccessGateScreen({
  icon,
  title,
  message,
  onLogout,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  onLogout: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          {icon}
        </div>
        <h1 className="mb-2 text-xl font-extrabold text-slate-100">{title}</h1>
        <p className="mb-6 text-sm leading-relaxed text-slate-400">{message}</p>
        <div className="space-y-2">
          {children}
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    </div>
  );
}

const MS_PER_DAY = 86_400_000;

function MainRouter() {
  const { loadingAuth, user, gym, isDemoMode, logout, readOnly, setReadOnly } = useApp();
  const [tab, setTab] = useState<string>('');
  // Access gates are evaluated against the moment the session screen loads.
  const [now] = useState(() => new Date());

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        جاري التحقق من الجلسة...
      </div>
    );
  }

  if (!user || !user.role) {
    return <AuthScreen />;
  }

  if (user.role === 'super_admin') {
    return <SuperAdminView />;
  }

  if (!user.gymId) {
    return <AuthScreen />;
  }

  // Platform lifecycle gates (pending activation, suspension, read-only).
  const access = gym ? gymAccess(gym, now) : null;
  if (access === 'pending') {
    return (
      <AccessGateScreen
        icon={<Hourglass className="h-6 w-6" />}
        title="بانتظار التفعيل"
        message="الجيم بانتظار تفعيل مشرف المنصة. بمجرد التفعيل تبدأ فترتك التجريبية ويمكنك استخدام النظام مباشرة."
        onLogout={logout}
      />
    );
  }
  if (access === 'suspended') {
    return (
      <AccessGateScreen
        icon={<Ban className="h-6 w-6" />}
        title="الجيم موقوف مؤقتًا"
        message="تم إيقاف هذا الجيم مؤقتًا من إدارة المنصة. تواصل مع إدارة المنصة لمزيد من التفاصيل."
        onLogout={logout}
      />
    );
  }
  if (access === 'readonly' && !readOnly) {
    return (
      <AccessGateScreen
        icon={<Eye className="h-6 w-6" />}
        title="انتهت فترة الاشتراك"
        message="انتهت فترة اشتراك الجيم (بما فيها فترة السماح). يمكنك تصفح بياناتك بوضع القراءة فقط، ولن تتمكن من إضافة أو تعديل أي بيانات حتى يتم التجديد."
        onLogout={logout}
      >
        <button
          type="button"
          onClick={() => setReadOnly(true)}
          className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-amber-400"
        >
          تصفح بوضع القراءة فقط
        </button>
      </AccessGateScreen>
    );
  }

  const navItems: NavItem[] =
    user.role === 'member'
      ? [
          { id: 'sub', label: 'اشتراكي', icon: <User className="h-5 w-5" /> },
          { id: 'book', label: 'احجز', icon: <Calendar className="h-5 w-5" /> },
          { id: 'mine', label: 'حجوزاتي', icon: <CalendarCheck className="h-5 w-5" /> },
        ]
      : user.role === 'receptionist'
        ? [
            { id: 'checkin', label: 'البوابة QR', icon: <QrCode className="h-5 w-5" /> },
            { id: 'members', label: 'المشتركين', icon: <Users className="h-5 w-5" /> },
            { id: 'finance', label: 'الخزينة', icon: <Wallet className="h-5 w-5" /> },
            { id: 'classes', label: 'الحصص', icon: <Calendar className="h-5 w-5" /> },
          ]
        : [
            { id: 'dash', label: 'الرئيسية', icon: <LayoutDashboard className="h-5 w-5" /> },
            { id: 'checkin', label: 'البوابة QR', icon: <QrCode className="h-5 w-5" /> },
            { id: 'members', label: 'المشتركين', icon: <Users className="h-5 w-5" /> },
            { id: 'finance', label: 'الخزينة', icon: <Wallet className="h-5 w-5" /> },
            { id: 'classes', label: 'الحصص', icon: <Calendar className="h-5 w-5" /> },
            { id: 'plans', label: 'الباقات', icon: <Settings className="h-5 w-5" /> },
          ];

  const activeTab = navItems.some((n) => n.id === tab) ? tab : navItems[0]!.id;

  const renderView = () => {
    if (user.role === 'member') {
      return <MemberPortalView tab={activeTab as 'sub' | 'book' | 'mine'} />;
    }
    switch (activeTab) {
      case 'dash':
        return <DashboardView />;
      case 'checkin':
        return <CheckinView />;
      case 'members':
        return <MembersView />;
      case 'finance':
        return <FinanceView />;
      case 'classes':
        return <ClassesView />;
      case 'plans':
        return <PlansAndSettingsView />;
      default:
        return <CreditCard />;
    }
  };

  const trialDaysLeft =
    gym && gym.trialEndsAt
      ? Math.max(0, Math.ceil((new Date(gym.trialEndsAt).getTime() - now.getTime()) / MS_PER_DAY))
      : 0;
  const showTrialBanner = access === 'full' && gym !== null && gymStatus(gym) === 'trial';

  return (
    <div>
      {showTrialBanner && (
        <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>أنت في الفترة التجريبية — تبقى {trialDaysLeft} يوم</span>
        </div>
      )}
      <ResponsiveShell
        gymName={gym?.name ?? 'جيم برو'}
        userName={user.displayName}
        role={user.role}
        isDemoMode={isDemoMode}
        navItems={navItems}
        activeTab={activeTab}
        onTabChange={setTab}
        onLogout={logout}
      >
        {renderView()}
      </ResponsiveShell>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppProvider>
          <MainRouter />
        </AppProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
