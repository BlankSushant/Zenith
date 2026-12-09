import { formatDateKey } from './schedulingEngine';

export interface HabitInput {
  _id: string;
  title: string;
  category: string;
  frequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM_DAYS';
  daysOfWeek: number[];
  targetDuration: number;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
}

export interface HabitCompletionInput {
  habitId: string;
  date: string;
  durationMinutes: number;
}

export interface HabitStats {
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
  completedToday: boolean;
  totalCompletions: number;
  recent7Days: Array<{ date: string; completed: boolean; scheduled: boolean }>;
}

export interface TaskInput {
  _id: string;
  title: string;
  category: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'PENDING' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';
  deadline?: string | null;
  estimatedDuration: number;
}

export interface TaskActivityInput {
  title: string;
  category: string;
  plannedMinutes: number;
  actualMinutes: number;
  outcome: 'COMPLETED' | 'MISSED' | 'POSTPONED';
  date: string;
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function shiftDateKey(dateStr: string, deltaDays: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

export function isHabitScheduledOnDate(
  habit: HabitInput,
  dateStr: string
): boolean {
  if (dateStr < habit.startDate) return false;
  if (habit.endDate && dateStr > habit.endDate) return false;
  const day = parseLocalDate(dateStr).getDay();
  if (habit.frequency === 'DAILY') return true;
  if (habit.frequency === 'WEEKDAYS') return day >= 1 && day <= 5;
  return (habit.daysOfWeek || []).includes(day);
}

/**
 * Deterministic habit streak and completion-rate calculation.
 */
export function calculateHabitStats(
  habit: HabitInput,
  completions: HabitCompletionInput[],
  todayStr: string
): HabitStats {
  const completedDates = new Set(
    completions
      .filter((c) => String(c.habitId) === String(habit._id))
      .map((c) => c.date)
  );

  const completedToday = completedDates.has(todayStr);

  // Build scheduled dates from startDate up to todayStr (cap at 365 days for safety)
  const start = habit.startDate <= todayStr ? habit.startDate : todayStr;
  const scheduledDays: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= todayStr && guard < 365) {
    if (isHabitScheduledOnDate(habit, cursor)) {
      scheduledDays.push(cursor);
    }
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }

  // Longest streak over scheduled days
  let longestStreak = 0;
  let running = 0;
  for (const d of scheduledDays) {
    if (completedDates.has(d)) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  // Current streak walking backwards from todayStr.
  // If today is scheduled and not yet completed, don't break yesterday's streak yet.
  let currentStreak = 0;
  for (let i = scheduledDays.length - 1; i >= 0; i -= 1) {
    const d = scheduledDays[i];
    if (d === todayStr && !completedDates.has(d)) {
      continue;
    }
    if (completedDates.has(d)) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  const totalScheduled = scheduledDays.length;
  const totalCompletedScheduled = scheduledDays.filter((d) =>
    completedDates.has(d)
  ).length;
  const completionRate =
    totalScheduled > 0
      ? Math.round((totalCompletedScheduled / totalScheduled) * 100)
      : 0;

  const recent7Days: Array<{
    date: string;
    completed: boolean;
    scheduled: boolean;
  }> = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const d = shiftDateKey(todayStr, offset);
    recent7Days.push({
      date: d,
      completed: completedDates.has(d),
      scheduled: isHabitScheduledOnDate(habit, d),
    });
  }

  return {
    currentStreak,
    longestStreak,
    completionRate,
    completedToday,
    totalCompletions: completedDates.size,
    recent7Days,
  };
}

/**
 * Keeps Overdue (task deadline passed) distinct from Missed (scheduled session missed).
 */
export function resolveEffectiveTaskStatus(
  task: TaskInput,
  now: Date = new Date()
): TaskInput['status'] {
  if (task.status === 'PENDING' && task.deadline) {
    const dl = new Date(task.deadline);
    if (!Number.isNaN(dl.getTime()) && dl.getTime() < now.getTime()) {
      return 'OVERDUE';
    }
  }
  return task.status;
}

export interface ProductivitySummary {
  windowDays: number;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  taskCompletionRate: number;
  plannedSessions: number;
  completedSessions: number;
  missedSessions: number;
  postponedSessions: number;
  sessionCompletionRate: number;
  plannedMinutes: number;
  actualCompletedMinutes: number;
  avgPlannedSessionMinutes: number;
  avgCompletedSessionMinutes: number;
  mostMissedCategory: string | null;
  mostPostponedCategory: string | null;
  avgHabitCompletionRate: number;
  topHabitStreak: number;
  dailyTrends: Array<{
    date: string;
    label: string;
    plannedMinutes: number;
    actualMinutes: number;
    completedCount: number;
    missedCount: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    plannedMinutes: number;
    actualMinutes: number;
    completed: number;
    missed: number;
  }>;
}

export function computeProductivitySummary(
  tasks: TaskInput[],
  activities: TaskActivityInput[],
  habitsWithStats: Array<{ title: string; stats: HabitStats }>,
  todayStr: string,
  windowDays = 14
): ProductivitySummary {
  const effectiveTasks = tasks.map((t) => ({
    ...t,
    effectiveStatus: resolveEffectiveTaskStatus(t),
  }));

  const completedTasks = effectiveTasks.filter(
    (t) => t.effectiveStatus === 'COMPLETED'
  ).length;
  const overdueTasks = effectiveTasks.filter(
    (t) => t.effectiveStatus === 'OVERDUE'
  ).length;
  const pendingTasks = effectiveTasks.filter(
    (t) => t.effectiveStatus === 'PENDING'
  ).length;
  const activeTaskDenominator =
    completedTasks + pendingTasks + overdueTasks;
  const taskCompletionRate =
    activeTaskDenominator > 0
      ? Math.round((completedTasks / activeTaskDenominator) * 100)
      : 0;

  const startWindowDate = shiftDateKey(todayStr, -(windowDays - 1));
  const recentActivities = activities.filter(
    (a) => a.date >= startWindowDate && a.date <= todayStr
  );

  const plannedSessions = recentActivities.length;
  const completedList = recentActivities.filter(
    (a) => a.outcome === 'COMPLETED'
  );
  const missedList = recentActivities.filter((a) => a.outcome === 'MISSED');
  const postponedList = recentActivities.filter(
    (a) => a.outcome === 'POSTPONED'
  );

  const plannedMinutes = recentActivities.reduce(
    (s, a) => s + (a.plannedMinutes || 0),
    0
  );
  const actualCompletedMinutes = completedList.reduce(
    (s, a) => s + (a.actualMinutes || 0),
    0
  );

  const avgPlannedSessionMinutes =
    plannedSessions > 0 ? Math.round(plannedMinutes / plannedSessions) : 0;
  const avgCompletedSessionMinutes =
    completedList.length > 0
      ? Math.round(actualCompletedMinutes / completedList.length)
      : 0;

  const sessionCompletionRate =
    plannedSessions > 0
      ? Math.round((completedList.length / plannedSessions) * 100)
      : 0;

  const countByCategory = (list: TaskActivityInput[]): string | null => {
    if (list.length === 0) return null;
    const map = new Map<string, number>();
    for (const item of list) {
      const cat = item.category || 'General';
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    let top: string | null = null;
    let max = 0;
    for (const [cat, cnt] of map.entries()) {
      if (cnt > max) {
        max = cnt;
        top = cat;
      }
    }
    return top;
  };

  // 7-day trend
  const dailyTrends: ProductivitySummary['dailyTrends'] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const d = shiftDateKey(todayStr, offset);
    const dayActs = recentActivities.filter((a) => a.date === d);
    const dt = parseLocalDate(d);
    dailyTrends.push({
      date: d,
      label: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      plannedMinutes: dayActs.reduce((s, a) => s + (a.plannedMinutes || 0), 0),
      actualMinutes: dayActs
        .filter((a) => a.outcome === 'COMPLETED')
        .reduce((s, a) => s + (a.actualMinutes || 0), 0),
      completedCount: dayActs.filter((a) => a.outcome === 'COMPLETED').length,
      missedCount: dayActs.filter((a) => a.outcome === 'MISSED').length,
    });
  }

  // Category breakdown
  const catMap = new Map<
    string,
    {
      category: string;
      plannedMinutes: number;
      actualMinutes: number;
      completed: number;
      missed: number;
    }
  >();
  for (const act of recentActivities) {
    const cat = act.category || 'General';
    const entry = catMap.get(cat) || {
      category: cat,
      plannedMinutes: 0,
      actualMinutes: 0,
      completed: 0,
      missed: 0,
    };
    entry.plannedMinutes += act.plannedMinutes || 0;
    if (act.outcome === 'COMPLETED') {
      entry.actualMinutes += act.actualMinutes || 0;
      entry.completed += 1;
    } else if (act.outcome === 'MISSED') {
      entry.missed += 1;
    }
    catMap.set(cat, entry);
  }

  const avgHabitCompletionRate =
    habitsWithStats.length > 0
      ? Math.round(
          habitsWithStats.reduce((s, h) => s + h.stats.completionRate, 0) /
            habitsWithStats.length
        )
      : 0;
  const topHabitStreak = habitsWithStats.reduce(
    (max, h) => Math.max(max, h.stats.currentStreak),
    0
  );

  return {
    windowDays,
    totalTasks: tasks.length,
    completedTasks,
    pendingTasks,
    overdueTasks,
    taskCompletionRate,
    plannedSessions,
    completedSessions: completedList.length,
    missedSessions: missedList.length,
    postponedSessions: postponedList.length,
    sessionCompletionRate,
    plannedMinutes,
    actualCompletedMinutes,
    avgPlannedSessionMinutes,
    avgCompletedSessionMinutes,
    mostMissedCategory: countByCategory(missedList),
    mostPostponedCategory: countByCategory(postponedList),
    avgHabitCompletionRate,
    topHabitStreak,
    dailyTrends,
    categoryBreakdown: Array.from(catMap.values()),
  };
}
