import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';
import {
  resolveEffectiveTaskStatus,
  type TaskInput,
} from '../services/analyticsService';
import { formatDateKey } from '../services/schedulingEngine';

interface TaskRecord extends TaskInput {
  userId: string;
  description: string;
  completedAt?: string | null;
  createdAt?: string;
}

export async function listTasks(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tasks = await dbStore.find<TaskRecord>(
      'tasks',
      { userId: req.user!.id },
      { createdAt: -1 }
    );
    const now = new Date();
    const enriched = tasks.map((t) => ({
      ...t,
      status: resolveEffectiveTaskStatus(t, now),
    }));
    res.json({ tasks: enriched });
  } catch (err) {
    next(err);
  }
}

export async function createTask(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as {
      title: string;
      description?: string;
      category?: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
      deadline?: string | null;
      estimatedDuration?: number;
    };

    const created = await dbStore.create<TaskRecord>('tasks', {
      userId: req.user!.id,
      title: body.title,
      description: body.description || '',
      category: body.category || 'General',
      priority: body.priority || 'MEDIUM',
      status: 'PENDING',
      deadline: body.deadline ? new Date(body.deadline) : null,
      estimatedDuration: body.estimatedDuration ?? 60,
    });

    res.status(201).json({
      task: {
        ...created,
        status: resolveEffectiveTaskStatus(created),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<TaskRecord>('tasks', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const updates: Record<string, unknown> = { ...req.body };
    if ('deadline' in updates) {
      updates.deadline = updates.deadline ? new Date(String(updates.deadline)) : null;
    }
    if (updates.status === 'COMPLETED' && !existing.completedAt) {
      updates.completedAt = new Date();
    } else if (updates.status === 'PENDING') {
      updates.completedAt = null;
    }

    const updated = await dbStore.updateById<TaskRecord>('tasks', id, updates);
    res.json({
      task: updated
        ? { ...updated, status: resolveEffectiveTaskStatus(updated) }
        : null,
    });
  } catch (err) {
    next(err);
  }
}

export async function completeTask(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<TaskRecord>('tasks', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const { actualMinutes } = (req.body || {}) as { actualMinutes?: number };
    const updated = await dbStore.updateById<TaskRecord>('tasks', id, {
      status: 'COMPLETED',
      completedAt: new Date(),
    });

    await dbStore.create('taskActivities', {
      userId: req.user!.id,
      taskId: id,
      title: existing.title,
      category: existing.category || 'General',
      plannedMinutes: existing.estimatedDuration || 60,
      actualMinutes: actualMinutes ?? existing.estimatedDuration ?? 60,
      outcome: 'COMPLETED',
      date: formatDateKey(new Date()),
    });

    res.json({ task: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const existing = await dbStore.findById<TaskRecord>('tasks', id);
    if (!existing || String(existing.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    await dbStore.deleteById('tasks', id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
