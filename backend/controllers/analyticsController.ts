import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';
import {
  calculateHabitStats,
  computeProductivitySummary,
  type HabitCompletionInput,
  type HabitInput,
  type TaskActivityInput,
  type TaskInput,
} from '../services/analyticsService';
import { formatDateKey } from '../services/schedulingEngine';

async function buildAnalytics(userId: string, windowDays: number) {
  const todayStr = formatDateKey(new Date());
  const [tasks, activities, habits, completions] = await Promise.all([
    dbStore.find<TaskInput>('tasks', { userId }),
    dbStore.find<TaskActivityInput>('taskActivities', { userId }),
    dbStore.find<HabitInput>('habits', { userId }),
    dbStore.find<HabitCompletionInput>('habitCompletions', { userId }),
  ]);

  const habitsWithStats = habits.map((h) => ({
    _id: h._id,
    title: h.title,
    category: h.category,
    stats: calculateHabitStats(h, completions, todayStr),
  }));

  const summary = computeProductivitySummary(
    tasks,
    activities,
    habitsWithStats,
    todayStr,
    windowDays
  );

  return { summary, habits: habitsWithStats };
}

export async function getSummary(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await buildAnalytics(req.user!.id, 14);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function getWeekly(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await buildAnalytics(req.user!.id, 7);
    res.json({
      weeklyTrends: data.summary.dailyTrends,
      categoryBreakdown: data.summary.categoryBreakdown,
      summary: data.summary,
    });
  } catch (err) {
    next(err);
  }
}
