import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';
import {
  formatDateKey,
  parseFlexibleDateTime,
  resolveScheduleRange,
  validateProposedSchedule,
} from '../services/schedulingEngine';
import { getOccupiedBlocksForDate } from '../services/geminiCoachService';

interface EventRecord {
  _id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  startTime: string;
  endTime: string;
  location: string;
}

export async function listEvents(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const events = await dbStore.find<EventRecord>(
      'events',
      { userId: req.user!.id },
      { startTime: 1 }
    );
    res.json({ events });
  } catch (err) {
    next(err);
  }
}

export async function createEvent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const {
      title,
      description,
      category,
      startTime,
      endTime,
      location,
      allowOverlap,
    } = req.body as {
      title: string;
      description?: string;
      category?: string;
      startTime: string;
      endTime: string;
      location?: string;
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

    const created = await dbStore.create<EventRecord>('events', {
      userId: req.user!.id,
      title,
      description: description || '',
      category: category || 'Commitment',
      startTime: start,
      endTime: end,
      location: location || '',
    });

    const duration = Math.max(
      5,
      Math.round((end.getTime() - start.getTime()) / 60000)
    );
    await dbStore.create('scheduleItems', {
      userId: req.user!.id,
      title,
      itemType: 'EVENT',
      refId: created._id,
      category: category || 'Commitment',
      date: dateStr,
      startTime: start,
      endTime: end,
      plannedDuration: duration,
      status: 'SCHEDULED',
    });

    res.status(201).json({ event: created });
  } catch (err) {
    next(err);
  }
}

export async function updateEvent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<EventRecord>('events', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const updates: Record<string, unknown> = { ...req.body };
    if (updates.startTime || updates.endTime) {
      const range = resolveScheduleRange(
        updates.startTime ?? existing.startTime,
        updates.endTime ?? existing.endTime,
        { fallbackDateStr: formatDateKey(existing.startTime) }
      );
      if (!range.start || !range.end || range.error) {
        res.status(400).json({ error: range.error || 'Invalid start or end time.' });
        return;
      }
      updates.startTime = range.start;
      updates.endTime = range.end;
    } else {
      if (updates.startTime) {
        const s = parseFlexibleDateTime(updates.startTime);
        if (s) updates.startTime = s;
      }
      if (updates.endTime) {
        const e = parseFlexibleDateTime(updates.endTime);
        if (e) updates.endTime = e;
      }
    }

    const updated = await dbStore.updateById<EventRecord>('events', id, updates);
    res.json({ event: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteEvent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<EventRecord>('events', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    await Promise.all([
      dbStore.deleteById('events', id),
      dbStore.deleteMany('scheduleItems', {
        userId: req.user!.id,
        itemType: 'EVENT',
        refId: id,
      }),
    ]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
