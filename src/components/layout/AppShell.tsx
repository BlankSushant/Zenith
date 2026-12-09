import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarClock,
  CheckSquare,
  Compass,
  ExternalLink,
  Flame,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  X,
} from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { Button } from '@/src/components/ui/button';
import { cn } from '@/src/lib/utils';

export type NavView =
  | 'overview'
  | 'tasks'
  | 'schedule'
  | 'habits'
  | 'reminders'
  | 'analytics'
  | 'coach';

interface AppShellProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  onQuickCreateTask: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Today', icon: Compass },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'schedule', label: 'Schedule', icon: CalendarClock },
  { id: 'habits', label: 'Habits', icon: Flame },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'coach', label: 'AI Coach', icon: MessageSquare },
];

const VIEW_TITLES: Record<NavView, string> = {
  overview: 'Today Overview',
  tasks: 'Tasks & Deadlines',
  schedule: 'Schedule & Availability',
  habits: 'Habits & Streaks',
  reminders: 'Reminders',
  analytics: 'Productivity Analytics',
  coach: 'AI Coach',
};

export function AppShell({
  activeView,
  onNavigate,
  onQuickCreateTask,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: NavView) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 flex">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-200 bg-white">
        <div className="h-16 px-6 flex items-center border-b border-zinc-200">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="text-lg font-semibold tracking-tight text-zinc-900 whitespace-nowrap cursor-pointer"
          >
            Zenith
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={cn(
                  'w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer',
                  isActive
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-200 space-y-3">
          <a
            href="/api-docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors"
          >
            <span>API Docs (Swagger)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <div className="px-3 pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-900 truncate">
                {user?.name}
              </p>
              <p className="text-[11px] text-zinc-500 truncate">
                {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-950/35"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-zinc-200 flex flex-col z-10">
            <div className="h-16 px-6 flex items-center justify-between border-b border-zinc-200">
              <span className="text-lg font-semibold tracking-tight">Zenith</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'bg-zinc-900 text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-zinc-200 flex items-center justify-between">
              <span className="text-xs text-zinc-600 truncate">
                {user?.name}
              </span>
              <Button variant="ghost" size="sm" onClick={logout}>
                Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-zinc-200 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-400 hidden sm:inline whitespace-nowrap">
                Workspace
              </span>
              <span className="text-zinc-300 hidden sm:inline">/</span>
              <h2 className="text-base font-semibold text-zinc-900 truncate">
                {VIEW_TITLES[activeView]}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={onQuickCreateTask}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>New Task</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
