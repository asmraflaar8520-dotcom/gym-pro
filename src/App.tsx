import { useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  CreditCard,
  LayoutDashboard,
  QrCode,
  Settings,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { AppProvider, useApp } from '@/app/AppContext';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { CheckinView } from '@/features/checkin/CheckinView';
import { ClassesView } from '@/features/classes/ClassesView';
import { DashboardView } from '@/features/dashboard/DashboardView';
import { FinanceView } from '@/features/finance/FinanceView';
import { MemberPortalView } from '@/features/member-portal/MemberPortalView';
import { MembersView } from '@/features/members/MembersView';
import { PlansAndSettingsView } from '@/features/plans/PlansAndSettingsView';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { ResponsiveShell, type NavItem } from '@/shared/components/ResponsiveShell';
import { ToastProvider } from '@/shared/components/Toast';

function MainRouter() {
  const { loadingAuth, user, gym, isDemoMode, logout } = useApp();
  const [tab, setTab] = useState<string>('');

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        جاري التحقق من الجلسة...
      </div>
    );
  }

  if (!user || !user.gymId || !user.role) {
    return <AuthScreen />;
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

  return (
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
