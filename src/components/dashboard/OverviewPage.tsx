import { useState } from 'react';
import { ArrowRight, Check, Mic, Square } from 'lucide-react';
import { toast } from 'sonner';
import { useAudioRecorder } from '@/src/hooks/useAudioRecorder';
import {
  useAiMutations,
  useAnalyticsSummaryQuery,
  useHabitMutations,
  useHabitsQuery,
  useRemindersQuery,
  useScheduleQuery,
  useTaskMutations,
  useTasksQuery,
} from '@/src/hooks/useProductivityQueries';
import {
  formatDateShort,
  formatDuration,
  formatTimeShort,
  toLocalDateKey,
} from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import type { NavView } from '@/src/components/layout/AppShell';

interface OverviewPageProps {
  onNavigate: (view: NavView) => void;
  onAskCoachPrompt: (prompt: string) => void;
  onOpenCoachThread?: (conversationId: string) => void;
}

export function OverviewPage({
  onNavigate,
  onAskCoachPrompt,
  onOpenCoachThread,
}: OverviewPageProps) {
  const todayStr = toLocalDateKey(new Date());
  const [coachInput, setCoachInput] = useState('');
  const { sendVoice } = useAiMutations();
  const {
    isRecording,
    elapsedSeconds,
    startRecording,
    stopRecording,
  } = useAudioRecorder();

  const { data: tasks = [], isLoading: tasksLoading } = useTasksQuery();
  const { data: habits = [], isLoading: habitsLoading } = useHabitsQuery();
  const { data: scheduleData, isLoading: scheduleLoading } =
    useScheduleQuery(todayStr);
  const { data: reminders = [] } = useRemindersQuery();
  const { data: analyticsData, isLoading: analyticsLoading } =
    useAnalyticsSummaryQuery();

  const { completeTask } = useTaskMutations();
  const { toggleHabitComplete } = useHabitMutations();

  const pendingTasks = tasks
    .filter((t) => t.status === 'PENDING' || t.status === 'OVERDUE')
    .slice(0, 5);
  const activeReminders = reminders
    .filter((r) => r.status === 'PENDING')
    .slice(0, 4);
  const summary = analyticsData?.summary;
  const availability = scheduleData?.availability;
  const scheduleItems = scheduleData?.items || [];

  function handleQuickCoach(e: React.FormEvent) {
    e.preventDefault();
    const q = coachInput.trim();
    if (!q) return;
    setCoachInput('');
    onAskCoachPrompt(q);
  }

  async function handleQuickVoice() {
    if (!isRecording) {
      try {
        await startRecording();
      } catch (err) {
        toast.error((err as Error).message || 'Could not start voice recording');
      }
      return;
    }

    const recorded = await stopRecording();
    if (!recorded || (!recorded.audioBase64 && !recorded.transcriptHint)) {
      toast.info('No audio was captured.');
      return;
    }

    try {
      const res = await sendVoice.mutateAsync({
        audioBase64: recorded.audioBase64,
        mimeType: recorded.mimeType,
        transcript: recorded.transcriptHint,
      });
      toast.success(`Heard: "${res.transcript}"`);
      if (onOpenCoachThread) {
        onOpenCoachThread(res.conversationId);
      } else {
        onNavigate('coach');
      }
    } catch (err) {
      toast.error((err as Error).message || 'Voice interpretation failed');
    }
  }

  return (
    <div className="space-y-6">
      {/* Quick AI Coach Bar */}
      <Card>
        <CardContent className="p-6">
          <form
            onSubmit={handleQuickCoach}
            className="flex flex-col sm:flex-row sm:items-center gap-4"
          >
            <div className="flex-1 min-w-0">
              <label
                htmlFor="overview-coach-input"
                className="block text-xs font-medium text-zinc-500 mb-1.5"
              >
                Ask Zenith Coach
              </label>
              <Input
                id="overview-coach-input"
                value={coachInput}
                onChange={(e) => setCoachInput(e.target.value)}
                disabled={isRecording || sendVoice.isPending}
                placeholder={
                  isRecording
                    ? `Listening (${elapsedSeconds}s)… Tap Stop to interpret`
                    : sendVoice.isPending
                      ? 'Interpreting voice request…'
                      : 'e.g., When am I free tomorrow evening? or Why do I keep postponing DSA?'
                }
              />
            </div>
            <div className="flex items-end gap-2 sm:pt-5 shrink-0">
              <Button
                type="button"
                variant={isRecording ? 'destructive' : 'outline'}
                size="icon"
                onClick={() => void handleQuickVoice()}
                disabled={sendVoice.isPending}
                aria-label={isRecording ? 'Stop voice recording' : 'Voice command'}
                title={isRecording ? 'Stop & interpret' : 'Speak to Coach'}
              >
                {isRecording ? (
                  <Square className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </Button>
              <Button type="submit" disabled={isRecording || sendVoice.isPending}>
                Ask Coach
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigate('coach')}
              >
                Open Studio
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 4 Crisp KPI Stat Blocks (Tabular Numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">Free Time Today</p>
            {scheduleLoading ? (
              <div className="h-8 w-24 rounded bg-zinc-100 animate-pulse" />
            ) : (
              <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
                {availability
                  ? formatDuration(availability.totalFreeMinutes)
                  : '0m'}
              </p>
            )}
            <p className="text-xs text-zinc-500">
              {availability
                ? `${availability.freeSlots.length} open windows`
                : 'Calculating slots'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">Open Tasks</p>
            {analyticsLoading ? (
              <div className="h-8 w-16 rounded bg-zinc-100 animate-pulse" />
            ) : (
              <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
                {summary ? summary.pendingTasks + summary.overdueTasks : 0}
              </p>
            )}
            <p className="text-xs text-zinc-500">
              {summary && summary.overdueTasks > 0 ? (
                <span className="text-red-600 font-medium">
                  {summary.overdueTasks} overdue
                </span>
              ) : (
                'All deadlines on track'
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              14-Day Completion
            </p>
            {analyticsLoading ? (
              <div className="h-8 w-16 rounded bg-zinc-100 animate-pulse" />
            ) : (
              <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
                {summary ? `${summary.sessionCompletionRate}%` : '0%'}
              </p>
            )}
            <p className="text-xs text-zinc-500">
              {summary
                ? `${summary.completedSessions} of ${summary.plannedSessions} sessions`
                : 'Loading sessions'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-1">
            <p className="text-xs font-medium text-zinc-500">Top Habit Streak</p>
            {analyticsLoading ? (
              <div className="h-8 w-16 rounded bg-zinc-100 animate-pulse" />
            ) : (
              <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
                {summary ? `${summary.topHabitStreak}d` : '0d'}
              </p>
            )}
            <p className="text-xs text-zinc-500">
              {summary
                ? `${summary.avgHabitCompletionRate}% avg consistency`
                : 'Loading habits'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Today's Timeline (7 cols) */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Today&apos;s Schedule</CardTitle>
              <p className="text-xs text-zinc-500 mt-1">
                {availability?.isOverscheduled ? (
                  <span className="text-amber-700">
                    {availability.overscheduledReason}
                  </span>
                ) : (
                  'Committed blocks and open windows'
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('schedule')}
            >
              <span>Manage</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            {scheduleLoading ? (
              <div className="space-y-3 py-2">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-12 rounded-lg bg-zinc-100 animate-pulse"
                  />
                ))}
              </div>
            ) : scheduleItems.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-zinc-500">
                  No blocks scheduled for today yet.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('schedule')}
                >
                  Plan Today
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {scheduleItems.map((item) => {
                  const accentBorder =
                    item.status === 'COMPLETED'
                      ? 'border-l-emerald-500'
                      : item.status === 'MISSED'
                        ? 'border-l-red-500'
                        : item.isOverdue
                          ? 'border-l-rose-500'
                          : item.isRescheduled
                            ? 'border-l-sky-500'
                            : item.itemType === 'HABIT_SESSION'
                              ? 'border-l-teal-500'
                              : 'border-l-zinc-900';

                  return (
                    <li
                      key={item._id}
                      className={`rounded-lg border border-zinc-200 border-l-4 ${accentBorder} px-3.5 py-3 flex items-start justify-between gap-4`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`text-sm font-medium truncate ${
                              item.status === 'COMPLETED'
                                ? 'line-through text-zinc-400'
                                : 'text-zinc-900'
                            }`}
                          >
                            {item.title}
                          </p>
                          {item.isRescheduled && (
                            <span className="inline-flex items-center rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                              Rescheduled
                            </span>
                          )}
                          {item.isOverdue && (
                            <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                              Overdue
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500">
                          {item.category} ·{' '}
                          {item.itemType === 'EVENT'
                            ? 'Event'
                            : item.itemType === 'HABIT_SESSION'
                              ? 'Daily Habit'
                              : 'Focus block'}{' '}
                          ·{' '}
                          <span
                            className={
                              item.status === 'COMPLETED'
                                ? 'text-emerald-700 font-medium'
                                : item.status === 'MISSED'
                                  ? 'text-red-600 font-medium'
                                  : ''
                            }
                          >
                            {item.status.charAt(0) +
                              item.status.slice(1).toLowerCase()}
                          </span>
                        </p>
                        {item.notes && (
                          <p className="text-[11px] text-zinc-500 truncate">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <span className="block text-xs font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                          {formatTimeShort(item.startTime)} –{' '}
                          {formatTimeShort(item.endTime)}
                        </span>
                        {item.isRescheduled &&
                          item.previousStartTime &&
                          item.previousEndTime && (
                            <span className="block text-[11px] font-mono tabular-nums line-through opacity-45 text-zinc-500 whitespace-nowrap">
                              {formatTimeShort(item.previousStartTime)} –{' '}
                              {formatTimeShort(item.previousEndTime)}
                            </span>
                          )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {availability && availability.freeSlots.length > 0 && (
              <div className="mt-4 pt-4 border-t border-zinc-100">
                <p className="text-xs font-medium text-zinc-500 mb-2">
                  Available windows today
                </p>
                <div className="space-y-1.5">
                  {availability.freeSlots.slice(0, 3).map((slot) => (
                    <div
                      key={slot.startTime}
                      className="flex items-center justify-between text-xs text-zinc-600"
                    >
                      <span className="font-mono tabular-nums">
                        {slot.label}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500">
                        {formatDuration(slot.durationMinutes)} open
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Priority Tasks + Habits + Reminders (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Priority Tasks</CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('tasks')}
              >
                <span>All Tasks</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent>
              {tasksLoading ? (
                <div className="space-y-3 py-2">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-10 rounded-lg bg-zinc-100 animate-pulse"
                    />
                  ))}
                </div>
              ) : pendingTasks.length === 0 ? (
                <p className="text-sm text-zinc-500 py-4">
                  All tasks are complete.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {pendingTasks.map((t) => (
                    <li
                      key={t._id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await completeTask.mutateAsync({ id: t._id });
                            toast.success(`Completed "${t.title}"`);
                          }}
                          aria-label={`Complete "${t.title}"`}
                          className="mt-0.5 h-4 w-4 rounded border border-zinc-300 hover:border-zinc-700 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-zinc-900 truncate">
                            {t.title}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {t.category} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatDuration(t.estimatedDuration)}
                            </span>
                            {t.status === 'OVERDUE' && (
                              <span className="text-red-600 font-medium">
                                {' '}
                                · Overdue
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Today&apos;s Habits</CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('habits')}
              >
                <span>Streaks</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent>
              {habitsLoading ? (
                <div className="space-y-3 py-2">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-10 rounded-lg bg-zinc-100 animate-pulse"
                    />
                  ))}
                </div>
              ) : habits.length === 0 ? (
                <p className="text-sm text-zinc-500 py-4">
                  No habits configured yet.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {habits.map((h) => (
                    <li
                      key={h._id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 truncate">
                          {h.title}
                        </p>
                        <p className="text-xs text-zinc-500 font-mono tabular-nums">
                          {h.stats.currentStreak}d streak ·{' '}
                          {h.stats.completionRate}% rate
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={h.stats.completedToday ? 'default' : 'outline'}
                        aria-label={`Check in "${h.title}"`}
                        onClick={async () => {
                          await toggleHabitComplete.mutateAsync({ id: h._id });
                        }}
                      >
                        {h.stats.completedToday ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Done</span>
                          </>
                        ) : (
                          <span>Check in</span>
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {activeReminders.length > 0 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle>Upcoming Reminders</CardTitle>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate('reminders')}
                >
                  <span>View all</span>
                </Button>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-zinc-100">
                  {activeReminders.map((r) => (
                    <li
                      key={r._id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-zinc-800 truncate">
                        {r.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                        {formatDateShort(r.remindAt)} ·{' '}
                        {formatTimeShort(r.remindAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
