import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';
import {
  calculateHabitStats,
  type HabitCompletionInput,
  type HabitInput,
} from '../services/analyticsService';
import { formatDateKey } from '../services/schedulingEngine';

interface HabitRecord extends HabitInput {
  userId: string;
  description: string;
  preferredTime: string;
}

interface CompletionRecord extends HabitCompletionInput {
  _id: string;
  userId: string;
}

export async function listHabits(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const todayStr = formatDateKey(new Date());
    const [habits, completions] = await Promise.all([
      dbStore.find<HabitRecord>('habits', { userId: req.user!.id }, { createdAt: -1 }),
      dbStore.find<CompletionRecord>('habitCompletions', { userId: req.user!.id }),
    ]);

    const enriched = habits.map((h) => ({
      ...h,
      stats: calculateHabitStats(h, completions, todayStr),
    }));

    res.json({ habits: enriched });
  } catch (err) {
    next(err);
  }
}

export async function createHabit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as {
      title: string;
      description?: string;
      category?: string;
      frequency?: 'DAILY' | 'WEEKDAYS' | 'CUSTOM_DAYS';
      daysOfWeek?: number[];
      targetDuration?: number;
      preferredTime?: string;
      startDate?: string;
      endDate?: string | null;
    };

    const frequency = body.frequency || 'DAILY';
    const daysOfWeek =
      body.daysOfWeek && body.daysOfWeek.length > 0
        ? body.daysOfWeek
        : frequency === 'WEEKDAYS'
          ? [1, 2, 3, 4, 5]
          : [0, 1, 2, 3, 4, 5, 6];

    const todayStr = formatDateKey(new Date());
    const created = await dbStore.create<HabitRecord>('habits', {
      userId: req.user!.id,
      title: body.title,
      description: body.description || '',
      category: body.category || 'Personal',
      frequency,
      daysOfWeek,
      targetDuration: body.targetDuration ?? 30,
      preferredTime: body.preferredTime || '',
      startDate: body.startDate || todayStr,
      endDate: body.endDate || null,
      isActive: true,
    });

    res.status(201).json({
      habit: {
        ...created,
        stats: calculateHabitStats(created, [], todayStr),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateHabit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<HabitRecord>('habits', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }

    const updated = await dbStore.updateById<HabitRecord>('habits', id, req.body);
    if (!updated) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }

    const completions = await dbStore.find<CompletionRecord>('habitCompletions', {
      userId: req.user!.id,
      habitId: id,
    });
    const todayStr = formatDateKey(new Date());

    res.json({
      habit: {
        ...updated,
        stats: calculateHabitStats(updated, completions, todayStr),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function completeHabit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const habit = await dbStore.findById<HabitRecord>('habits', id);
    if (!habit || String(habit.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }

    const todayStr = formatDateKey(new Date());
    const dateStr = (req.body?.date as string | undefined) || todayStr;
    const durationMinutes =
      (req.body?.durationMinutes as number | undefined) || habit.targetDuration;

    const existingCompletion = await dbStore.findOne<CompletionRecord>(
      'habitCompletions',
      {
        userId: req.user!.id,
        habitId: id,
        date: dateStr,
      }
    );

    let completed = true;
    if (existingCompletion) {
      await dbStore.deleteById('habitCompletions', existingCompletion._id);
      completed = false;
    } else {
      await dbStore.create('habitCompletions', {
        userId: req.user!.id,
        habitId: id,
        date: dateStr,
        durationMinutes,
        notes: req.body?.notes || '',
      });
    }

    const completions = await dbStore.find<CompletionRecord>('habitCompletions', {
      userId: req.user!.id,
      habitId: id,
    });

    res.json({
      completed,
      habit: {
        ...habit,
        stats: calculateHabitStats(habit, completions, todayStr),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteHabit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<HabitRecord>('habits', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }
    await Promise.all([
      dbStore.deleteById('habits', id),
      dbStore.deleteMany('habitCompletions', { userId: req.user!.id, habitId: id }),
    ]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
