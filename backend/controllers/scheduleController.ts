import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';
import {
  calculateDayAvailability,
  formatDateKey,
  projectRecurringHabitsForDate,
  resolveScheduleRange,
  sanitizeScheduleTitle,
  validateProposedSchedule,
  type RecurringHabitInput,
} from '../services/schedulingEngine';
import { resolveEffectiveTaskStatus, type TaskInput } from '../services/analyticsService';
import { getOccupiedBlocksForDate } from '../services/geminiCoachService';

interface ScheduleItemRecord {
  _id: string;
  userId: string;
  title: string;
  itemType: 'TASK_SESSION' | 'HABIT_SESSION' | 'EVENT';
  refId?: string | null;
  category: string;
  notes?: string;
  date: string;
  startTime: string;
  endTime: string;
  plannedDuration: number;
  actualDuration?: number | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'MISSED' | 'POSTPONED';
  isRescheduled?: boolean;
  previousStartTime?: string | null;
  previousEndTime?: string | null;
  previousDate?: string | null;
  rescheduledAt?: string | null;
  isHabitSkipped?: boolean;
}

function parseProjectedHabitId(
  id: string
): { habitId: string; dateStr: string } | null {
  if (!id.startsWith('habit-proj:')) return null;
  const parts = id.split(':');
  if (parts.length !== 3) return null;
  return { habitId: parts[1], dateStr: parts[2] };
}

export async function listSchedule(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const todayStr = formatDateKey(new Date());
    const dateStr = (req.query.date as string | undefined) || todayStr;

    const [rawItems, habits, completions, tasks] = await Promise.all([
      dbStore.find<ScheduleItemRecord>(
        'scheduleItems',
        { userId: req.user!.id, date: dateStr },
        { startTime: 1 }
      ),
      dbStore.find<RecurringHabitInput>('habits', { userId: req.user!.id }),
      dbStore.find<{ habitId: string; date: string }>('habitCompletions', {
        userId: req.user!.id,
        date: dateStr,
      }),
      dbStore.find<TaskInput & { _id: string; description?: string }>('tasks', {
        userId: req.user!.id,
      }),
    ]);

    const taskById = new Map(tasks.map((t) => [String(t._id), t]));
    const habitById = new Map(habits.map((h) => [String(h._id), h]));

    const visibleDbItems = rawItems
      .filter((item) => !item.isHabitSkipped)
      .map((item) => {
        const cleanTitle = sanitizeScheduleTitle(item.title, item.title);
        const linkedTask = item.refId
          ? taskById.get(String(item.refId))
          : item.itemType === 'TASK_SESSION'
            ? tasks.find(
                (t) => t.title.toLowerCase() === cleanTitle.toLowerCase()
              )
            : undefined;
        const linkedHabit =
          item.itemType === 'HABIT_SESSION'
            ? (item.refId
                ? habitById.get(String(item.refId))
                : undefined) ||
              habits.find(
                (h) => h.title.toLowerCase() === cleanTitle.toLowerCase()
              )
            : undefined;

        const effectiveStatus = linkedTask
          ? resolveEffectiveTaskStatus(linkedTask)
          : null;

        return {
          ...item,
          title: cleanTitle,
          priority: linkedTask?.priority || null,
          isOverdue: effectiveStatus === 'OVERDUE',
          taskDeadline: linkedTask?.deadline || null,
          habitFrequency: linkedHabit?.frequency || null,
        };
      });

    const projectedHabits = projectRecurringHabitsForDate(
      dateStr,
      todayStr,
      habits,
      rawItems,
      completions
    );

    const mergedItems = [...visibleDbItems, ...projectedHabits].sort(
      (a, b) =>
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );

    const blocks = await getOccupiedBlocksForDate(req.user!.id, dateStr);
    const availability = calculateDayAvailability(dateStr, blocks);

    res.json({
      date: dateStr,
      items: mergedItems,
      availability,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAvailability(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const dateStr =
      (req.query.date as string | undefined) || formatDateKey(new Date());
    const blocks = await getOccupiedBlocksForDate(req.user!.id, dateStr);
    const availability = calculateDayAvailability(dateStr, blocks);
    res.json({ availability });
  } catch (err) {
    next(err);
  }
}

export async function createScheduleItem(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const {
      title,
      itemType,
      refId,
      category,
      notes,
      startTime,
      endTime,
      allowOverlap,
    } = req.body as {
      title: string;
      itemType: 'TASK_SESSION' | 'HABIT_SESSION' | 'EVENT';
      refId?: string | null;
      category?: string;
      notes?: string;
      startTime: string;
      endTime: string;
      allowOverlap?: boolean;
    };

    const range = resolveScheduleRange(startTime, endTime);
    if (!range.start || !range.end || range.error) {
      res.status(400).json({ error: range.error || 'Invalid start or end time.' });
      return;
    }
    const start = range.start;
    const end = range.end;
    const dateStr = formatDateKey(start);

    const occupied = await getOccupiedBlocksForDate(req.user!.id, dateStr);
    const check = validateProposedSchedule(start, end, occupied);
    if (!check.valid && !allowOverlap) {
      res.status(409).json({
        error: check.error,
        conflicts: check.conflicts,
      });
      return;
    }

    const plannedDuration = Math.max(
      5,
      Math.round((end.getTime() - start.getTime()) / 60000)
    );

    const created = await dbStore.create<ScheduleItemRecord>('scheduleItems', {
      userId: req.user!.id,
      title: sanitizeScheduleTitle(title, 'Focus Session', 150),
      itemType,
      refId: refId || null,
      category: category || 'General',
      notes: notes || '',
      date: dateStr,
      startTime: start,
      endTime: end,
      plannedDuration,
      status: 'SCHEDULED',
    });

    res.status(201).json({ item: created });
  } catch (err) {
    next(err);
  }
}

export async function updateScheduleItem(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = String(req.params.id);
    const projectedRef = parseProjectedHabitId(rawId);
    let id = rawId;
    let existing: ScheduleItemRecord | null = null;

    if (projectedRef) {
      const habit = await dbStore.findById<RecurringHabitInput>(
        'habits',
        projectedRef.habitId
      );
      if (!habit || String(habit.userId) !== req.user!.id) {
        res.status(404).json({ error: 'Habit not found.' });
        return;
      }
      const timeStr =
        habit.preferredTime && /^\d{1,2}:\d{2}/.test(habit.preferredTime.trim())
          ? habit.preferredTime.trim()
          : '09:00';
      const duration = Math.max(5, Number(habit.targetDuration || 30));
      const baseRange = resolveScheduleRange(timeStr, undefined, {
        fallbackDateStr: projectedRef.dateStr,
        durationMinutes: duration,
      });
      if (!baseRange.start || !baseRange.end) {
        res.status(400).json({ error: 'Invalid habit schedule time.' });
        return;
      }

      const existingOverride = await dbStore.findOne<ScheduleItemRecord>(
        'scheduleItems',
        {
          userId: req.user!.id,
          itemType: 'HABIT_SESSION',
          refId: habit._id,
          date: projectedRef.dateStr,
        }
      );

      if (existingOverride) {
        existing = existingOverride;
        id = existingOverride._id;
      } else {
        existing = await dbStore.create<ScheduleItemRecord>('scheduleItems', {
          userId: req.user!.id,
          title: habit.title,
          itemType: 'HABIT_SESSION',
          refId: habit._id,
          category: habit.category || 'Habit',
          notes: '',
          date: projectedRef.dateStr,
          startTime: baseRange.start,
          endTime: baseRange.end,
          plannedDuration: duration,
          status: 'SCHEDULED',
        });
        id = existing._id;
      }
    } else {
      existing = await dbStore.findById<ScheduleItemRecord>('scheduleItems', id);
      if (!existing || String(existing.userId) !== req.user!.id) {
        res.status(404).json({ error: 'Schedule item not found.' });
        return;
      }
    }

    const updates = { ...req.body } as Record<string, unknown>;
    if (typeof updates.title === 'string') {
      updates.title = sanitizeScheduleTitle(updates.title, existing.title, 150);
    }

    if (updates.startTime || updates.endTime) {
      const range = resolveScheduleRange(
        updates.startTime ?? existing.startTime,
        updates.endTime ?? existing.endTime,
        { fallbackDateStr: existing.date }
      );
      if (!range.start || !range.end || range.error) {
        res.status(400).json({ error: range.error || 'Invalid start or end time.' });
        return;
      }
      const start = range.start;
      const end = range.end;
      const dateStr = formatDateKey(start);
      const occupied = await getOccupiedBlocksForDate(req.user!.id, dateStr);
      const check = validateProposedSchedule(start, end, occupied, id);
      if (!check.valid && !updates.allowOverlap) {
        res.status(409).json({
          error: check.error,
          conflicts: check.conflicts,
        });
        return;
      }

      const oldStartMs = new Date(existing.startTime).getTime();
      const oldEndMs = new Date(existing.endTime).getTime();
      if (start.getTime() !== oldStartMs || end.getTime() !== oldEndMs) {
        updates.isRescheduled = true;
        updates.previousStartTime = existing.startTime;
        updates.previousEndTime = existing.endTime;
        updates.previousDate = existing.date;
        updates.rescheduledAt = new Date();
        if (!updates.status) {
          updates.status = 'SCHEDULED';
        }
      }

      updates.startTime = start;
      updates.endTime = end;
      updates.date = dateStr;
      updates.plannedDuration = Math.max(
        5,
        Math.round((end.getTime() - start.getTime()) / 60000)
      );
    }

    delete updates.allowOverlap;

    const updated = await dbStore.updateById<ScheduleItemRecord>(
      'scheduleItems',
      id,
      updates
    );

    // Log Planned vs Actual TaskActivity when session reaches COMPLETED, MISSED, or POSTPONED
    if (
      updated &&
      updates.status &&
      updates.status !== existing.status &&
      (updates.status === 'COMPLETED' ||
        updates.status === 'MISSED' ||
        updates.status === 'POSTPONED')
    ) {
      const outcome = updates.status as 'COMPLETED' | 'MISSED' | 'POSTPONED';
      const actualMinutes =
        outcome === 'COMPLETED'
          ? Number(updates.actualDuration ?? existing.plannedDuration)
          : 0;

      await dbStore.create('taskActivities', {
        userId: req.user!.id,
        taskId: existing.itemType === 'TASK_SESSION' ? existing.refId : null,
        scheduleItemId: existing._id,
        title: existing.title,
        category: existing.category || 'General',
        plannedMinutes: existing.plannedDuration,
        actualMinutes,
        outcome,
        date: updated.date,
      });

      // Also record habitCompletion if a habit session is marked COMPLETED
      if (
        outcome === 'COMPLETED' &&
        existing.itemType === 'HABIT_SESSION' &&
        existing.refId
      ) {
        const alreadyLogged = await dbStore.findOne('habitCompletions', {
          userId: req.user!.id,
          habitId: existing.refId,
          date: updated.date,
        });
        if (!alreadyLogged) {
          await dbStore.create('habitCompletions', {
            userId: req.user!.id,
            habitId: existing.refId,
            date: updated.date,
            durationMinutes: actualMinutes || existing.plannedDuration,
          });
        }
      }
    }

    res.json({ item: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteScheduleItem(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const projectedRef = parseProjectedHabitId(id);

    if (projectedRef) {
      const habit = await dbStore.findById<RecurringHabitInput>(
        'habits',
        projectedRef.habitId
      );
      if (!habit || String(habit.userId) !== req.user!.id) {
        res.status(404).json({ error: 'Habit not found.' });
        return;
      }
      const timeStr =
        habit.preferredTime && /^\d{1,2}:\d{2}/.test(habit.preferredTime.trim())
          ? habit.preferredTime.trim()
          : '09:00';
      const duration = Math.max(5, Number(habit.targetDuration || 30));
      const range = resolveScheduleRange(timeStr, undefined, {
        fallbackDateStr: projectedRef.dateStr,
        durationMinutes: duration,
      });
      if (range.start && range.end) {
        await dbStore.create('scheduleItems', {
          userId: req.user!.id,
          title: habit.title,
          itemType: 'HABIT_SESSION',
          refId: habit._id,
          category: habit.category || 'Habit',
          date: projectedRef.dateStr,
          startTime: range.start,
          endTime: range.end,
          plannedDuration: duration,
          status: 'POSTPONED',
          isHabitSkipped: true,
        });
      }
      res.json({ deleted: true });
      return;
    }

    const existing = await dbStore.findById<ScheduleItemRecord>(
      'scheduleItems',
      id
    );
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Schedule item not found.' });
      return;
    }

    if (existing.itemType === 'HABIT_SESSION' && existing.refId) {
      await dbStore.updateById('scheduleItems', id, {
        status: 'POSTPONED',
        isHabitSkipped: true,
      });
    } else {
      await dbStore.deleteById('scheduleItems', id);
    }

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
