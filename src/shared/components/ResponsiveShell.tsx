import React from 'react';
import { Dumbbell, LogOut, ShieldAlert } from 'lucide-react';
import type { UserRole } from '@/domain/models/types';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface ResponsiveShellProps {
  gymName: string;
  userName: string;
  role: UserRole;
  isDemoMode: boolean;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'صاحب الجيم',
  receptionist: 'موظف الاستقبال',
  coach: 'كابتن / مدرب',
  member: 'متدرب',
  super_admin: 'مشرف المنصة',
};

export function ResponsiveShell({
  gymName,
  userName,
  role,
  isDemoMode,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  children,
}: ResponsiveShellProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 md:flex">
      {/* Desktop / Laptop / Tablet Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-e md:border-slate-800/80 md:bg-slate-900/70">
        <div className="flex items-center gap-3 border-b border-slate-800/80 p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold text-slate-100">{gymName}</h1>
            <p className="truncate text-xs text-slate-400">
              {userName} · {ROLE_LABELS[role]}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3">
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {isDemoMode && (
          <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>وضع التجربة المحلي نشط — أضف مفاتيح Firebase في ملف .env للتشغيل السحابي</span>
          </div>
        )}

        {/* Mobile Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/90 px-4 py-3 backdrop-blur-md md:hidden">
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold text-slate-100">{gymName}</h1>
            <p className="truncate text-xs text-slate-400">
              {userName} · {ROLE_LABELS[role]}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-xl border border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            خروج
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 md:p-6 md:pb-8">{children}</main>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed right-0 bottom-0 left-0 z-20 flex border-t border-slate-800 bg-slate-900/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md md:hidden">
          {navItems.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold ${
                  active ? 'text-amber-400' : 'text-slate-400'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
