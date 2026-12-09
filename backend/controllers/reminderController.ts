import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';

interface ReminderRecord {
  _id: string;
  userId: string;
  title: string;
  notes: string;
  remindAt: string;
  status: 'PENDING' | 'DONE' | 'DISMISSED';
}

export async function listReminders(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reminders = await dbStore.find<ReminderRecord>(
      'reminders',
      { userId: req.user!.id },
      { remindAt: 1 }
    );
    res.json({ reminders });
  } catch (err) {
    next(err);
  }
}

export async function createReminder(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { title, notes, remindAt } = req.body as {
      title: string;
      notes?: string;
      remindAt: string;
    };

    const created = await dbStore.create<ReminderRecord>('reminders', {
      userId: req.user!.id,
      title,
      notes: notes || '',
      remindAt: new Date(remindAt),
      status: 'PENDING',
    });

    res.status(201).json({ reminder: created });
  } catch (err) {
    next(err);
  }
}

export async function updateReminder(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<ReminderRecord>('reminders', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }

    const updates: Record<string, unknown> = { ...req.body };
    if (updates.remindAt) {
      updates.remindAt = new Date(String(updates.remindAt));
    }

    const updated = await dbStore.updateById<ReminderRecord>(
      'reminders',
      id,
      updates
    );
    res.json({ reminder: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteReminder(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<ReminderRecord>('reminders', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    await dbStore.deleteById('reminders', id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
