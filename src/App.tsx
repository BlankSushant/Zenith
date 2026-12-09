import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/src/hooks/useAuth';
import type { Task } from '@/src/types';
import { AuthScreen } from '@/src/components/auth/AuthScreen';
import { AppShell, type NavView } from '@/src/components/layout/AppShell';
import { OverviewPage } from '@/src/components/dashboard/OverviewPage';
import { TasksPage } from '@/src/components/tasks/TasksPage';
import { TaskFormDialog } from '@/src/components/tasks/TaskFormDialog';
import { SchedulePage } from '@/src/components/schedule/SchedulePage';
import { HabitsPage } from '@/src/components/habits/HabitsPage';
import { RemindersPage } from '@/src/components/reminders/RemindersPage';
import { AnalyticsPage } from '@/src/components/analytics/AnalyticsPage';
import { AiCoachPage } from '@/src/components/coach/AiCoachPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function WorkspaceRouter() {
  const { user, loading } = useAuth();
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [taskToSchedule, setTaskToSchedule] = useState<Task | null>(null);
  const [pendingCoachPrompt, setPendingCoachPrompt] = useState<string | null>(
    null
  );
  const [pendingCoachConversationId, setPendingCoachConversationId] = useState<
    string | null
  >(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <p className="text-sm text-zinc-500">Loading Zenith workspace…</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <>
      <AppShell
        activeView={activeView}
        onNavigate={setActiveView}
        onQuickCreateTask={() => setQuickTaskOpen(true)}
      >
        {activeView === 'overview' && (
          <OverviewPage
            onNavigate={setActiveView}
            onAskCoachPrompt={(prompt) => {
              setPendingCoachPrompt(prompt);
              setActiveView('coach');
            }}
            onOpenCoachThread={(conversationId) => {
              setPendingCoachConversationId(conversationId);
              setActiveView('coach');
            }}
          />
        )}

        {activeView === 'tasks' && (
          <TasksPage
            onScheduleTask={(task) => {
              setTaskToSchedule(task);
              setActiveView('schedule');
            }}
          />
        )}

        {activeView === 'schedule' && (
          <SchedulePage
            preselectedTask={taskToSchedule}
            onClearPreselectedTask={() => setTaskToSchedule(null)}
          />
        )}

        {activeView === 'habits' && <HabitsPage />}
        {activeView === 'reminders' && <RemindersPage />}
        {activeView === 'analytics' && <AnalyticsPage />}

        {activeView === 'coach' && (
          <AiCoachPage
            pendingPrompt={pendingCoachPrompt}
            onClearPendingPrompt={() => setPendingCoachPrompt(null)}
            initialConversationId={pendingCoachConversationId}
            onClearInitialConversationId={() =>
              setPendingCoachConversationId(null)
            }
          />
        )}
      </AppShell>

      <TaskFormDialog open={quickTaskOpen} onOpenChange={setQuickTaskOpen} />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <WorkspaceRouter />
        <Toaster position="bottom-right" richColors />
      </AuthProvider>
    </QueryClientProvider>
  );
}
