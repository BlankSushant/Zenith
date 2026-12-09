import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth';
import { dbStore } from '../services/dbStore';
import {
  generateCoachReply,
  getOccupiedBlocksForDate,
  type ProposedAction,
} from '../services/geminiCoachService';
import {
  calculateDayAvailability,
  extractDateTimeFromText,
  formatDateKey,
  parseFlexibleDateTime,
  resolveScheduleRange,
  sanitizeScheduleTitle,
  validateProposedSchedule,
  type RecurringHabitInput,
} from '../services/schedulingEngine';
import { transcribeSpokenAudio } from '../services/voiceService';

async function resolveActionTimeRange(
  userId: string,
  data: Record<string, unknown>,
  actionSummary?: string
): Promise<{ start: Date; end: Date } | { error: string }> {
  const duration = Math.max(15, Number(data.estimatedDuration || 60));
  let range = resolveScheduleRange(data.startTime, data.endTime, {
    durationMinutes: duration,
  });

  if ((!range.start || !range.end || range.error) && actionSummary && !data.startTime) {
    const inferred = extractDateTimeFromText(actionSummary);
    if (inferred) {
      range = resolveScheduleRange(inferred, data.endTime, {
        durationMinutes: duration,
      });
    }
  }

  if (!range.start || !range.end || range.error) {
    // Fallback for older Coach actions that omitted explicit start/end timestamps
    if (!data.startTime && !data.endTime) {
      const todayKey = formatDateKey(new Date());
      const blocks = await getOccupiedBlocksForDate(userId, todayKey);
      const avail = calculateDayAvailability(todayKey, blocks);
      const slot =
        avail.freeSlots.find((s) => s.durationMinutes >= duration) ||
        avail.freeSlots[0];
      if (slot) {
        const slotStart = new Date(slot.startTime);
        const slotEnd = new Date(
          Math.min(
            new Date(slot.endTime).getTime(),
            slotStart.getTime() + duration * 60000
          )
        );
        return { start: slotStart, end: slotEnd };
      }
    }
    return { error: range.error || 'Invalid start or end time.' };
  }

  return { start: range.start, end: range.end };
}

function clampText(val: unknown, fallback: string, maxLen = 150): string {
  const cleaned = String(val || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

interface ConversationRecord {
  _id: string;
  userId: string;
  title: string;
  updatedAt?: string;
}

interface MessageRecord {
  _id: string;
  userId: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  responseType: string;
  intent: string;
  actions: ProposedAction[];
  createdAt?: string;
}

export async function listConversations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversations = await dbStore.find<ConversationRecord>(
      'conversations',
      { userId: req.user!.id },
      { updatedAt: -1 }
    );
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
}

export async function createConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const title = (req.body?.title as string | undefined) || 'New Coaching Session';
    const conversation = await dbStore.create<ConversationRecord>(
      'conversations',
      {
        userId: req.user!.id,
        title,
      }
    );
    res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
}

export async function getConversationMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const conv = await dbStore.findById<ConversationRecord>('conversations', id);
    if (!conv || String(conv.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const messages = await dbStore.find<MessageRecord>(
      'messages',
      { userId: req.user!.id, conversationId: id },
      { createdAt: 1 }
    );
    res.json({ conversation: conv, messages });
  } catch (err) {
    next(err);
  }
}

export async function chatWithCoach(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { message, conversationId } = req.body as {
      message: string;
      conversationId?: string;
    };

    let convId = conversationId;
    if (convId) {
      const existingConv = await dbStore.findById<ConversationRecord>(
        'conversations',
        convId
      );
      if (!existingConv || String(existingConv.userId) !== req.user!.id) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
    } else {
      const shortTitle =
        message.trim().slice(0, 46) + (message.trim().length > 46 ? '…' : '');
      const createdConv = await dbStore.create<ConversationRecord>(
        'conversations',
        {
          userId: req.user!.id,
          title: shortTitle || 'Coaching Session',
        }
      );
      convId = createdConv._id;
    }

    const userMsg = await dbStore.create<MessageRecord>('messages', {
      userId: req.user!.id,
      conversationId: convId,
      role: 'USER',
      content: message.trim(),
      responseType: 'user',
      intent: 'USER',
      actions: [],
    });

    const aiReply = await generateCoachReply({
      userId: req.user!.id,
      conversationId: convId,
      userMessage: message.trim(),
    });

    const assistantMsg = await dbStore.create<MessageRecord>('messages', {
      userId: req.user!.id,
      conversationId: convId,
      role: 'ASSISTANT',
      content: aiReply.message,
      responseType: aiReply.type,
      intent: aiReply.intent,
      actions: aiReply.actions,
    });

    await dbStore.updateById('conversations', convId, {
      updatedAt: new Date().toISOString(),
    });

    res.json({
      conversationId: convId,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    next(err);
  }
}

export async function voiceCoach(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { audioBase64, mimeType, transcript: clientTranscript, conversationId } =
      req.body as {
        audioBase64?: string;
        mimeType?: string;
        transcript?: string;
        conversationId?: string;
      };

    let spokenText = (clientTranscript || '').trim();
    if (audioBase64 && audioBase64.trim()) {
      try {
        const transcribed = await transcribeSpokenAudio({
          audioBase64,
          mimeType,
        });
        if (transcribed) {
          spokenText = transcribed;
        }
      } catch (err) {
        if (!spokenText) {
          throw err;
        }
      }
    }

    if (!spokenText) {
      res.status(422).json({
        error:
          'Could not hear clear speech in the recording. Please try speaking again.',
      });
      return;
    }

    let convId = conversationId;
    if (convId) {
      const existingConv = await dbStore.findById<ConversationRecord>(
        'conversations',
        convId
      );
      if (!existingConv || String(existingConv.userId) !== req.user!.id) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
    } else {
      const shortTitle =
        spokenText.slice(0, 46) + (spokenText.length > 46 ? '…' : '');
      const createdConv = await dbStore.create<ConversationRecord>(
        'conversations',
        {
          userId: req.user!.id,
          title: shortTitle || 'Voice Coaching Session',
        }
      );
      convId = createdConv._id;
    }

    const userMsg = await dbStore.create<MessageRecord>('messages', {
      userId: req.user!.id,
      conversationId: convId,
      role: 'USER',
      content: spokenText,
      responseType: 'user',
      intent: 'VOICE',
      actions: [],
    });

    const aiReply = await generateCoachReply({
      userId: req.user!.id,
      conversationId: convId,
      userMessage: spokenText,
    });

    const assistantMsg = await dbStore.create<MessageRecord>('messages', {
      userId: req.user!.id,
      conversationId: convId,
      role: 'ASSISTANT',
      content: aiReply.message,
      responseType: aiReply.type,
      intent: aiReply.intent,
      actions: aiReply.actions,
    });

    await dbStore.updateById('conversations', convId, {
      updatedAt: new Date().toISOString(),
    });

    res.json({
      conversationId: convId,
      transcript: spokenText,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    next(err);
  }
}

type ExecutionOutcome =
  | { ok: true; result: unknown }
  | { ok: false; status: number; error: string; conflicts?: unknown };

async function executeProposedAction(
  userId: string,
  actionItem: ProposedAction
): Promise<ExecutionOutcome> {
  const data = actionItem.data || {};
  let createdResult: unknown = null;

  if (actionItem.action === 'CREATE_TASK') {
    createdResult = await dbStore.create('tasks', {
      userId,
      title: sanitizeScheduleTitle(data.title, 'New Task', 150),
      description: String(data.description || ''),
      category: clampText(data.category, 'General', 50),
      priority: ['LOW', 'MEDIUM', 'HIGH'].includes(String(data.priority))
        ? String(data.priority)
        : 'MEDIUM',
      status: 'PENDING',
      deadline: data.deadline ? new Date(String(data.deadline)) : null,
      estimatedDuration: Number(data.estimatedDuration || 60),
    });
  } else if (actionItem.action === 'CREATE_TASKS_BATCH') {
    const batch = Array.isArray(data.tasks) ? data.tasks : [];
    const createdList = [];
    for (const t of batch) {
      const taskData = t as Record<string, unknown>;
      const item = await dbStore.create('tasks', {
        userId,
        title: sanitizeScheduleTitle(taskData.title, 'Subtask', 150),
        description: '',
        category: clampText(taskData.category || data.category, 'Study', 50),
        priority: ['LOW', 'MEDIUM', 'HIGH'].includes(String(taskData.priority))
          ? String(taskData.priority)
          : 'MEDIUM',
        status: 'PENDING',
        estimatedDuration: Number(taskData.estimatedDuration || 60),
      });
      createdList.push(item);
    }
    createdResult = createdList;
  } else if (actionItem.action === 'CREATE_EVENT') {
    const resolved = await resolveActionTimeRange(
      userId,
      data,
      actionItem.summary
    );
    if ('error' in resolved) {
      return { ok: false, status: 400, error: resolved.error };
    }
    const { start, end } = resolved;
    const dateStr = formatDateKey(start);
    const occupied = await getOccupiedBlocksForDate(userId, dateStr);
    const check = validateProposedSchedule(start, end, occupied);
    if (!check.valid) {
      return {
        ok: false,
        status: 409,
        error: check.error || 'Time slot conflict.',
        conflicts: check.conflicts,
      };
    }
    const safeTitle = sanitizeScheduleTitle(data.title, 'Event', 150);
    const safeCategory = clampText(data.category, 'Commitment', 50);
    const safeNotes = String(data.description || '').trim();
    const ev = await dbStore.create<{ _id: string }>('events', {
      userId,
      title: safeTitle,
      description: safeNotes,
      category: safeCategory,
      startTime: start,
      endTime: end,
    });
    await dbStore.create('scheduleItems', {
      userId,
      title: safeTitle,
      itemType: 'EVENT',
      refId: ev._id,
      category: safeCategory,
      notes: safeNotes,
      date: dateStr,
      startTime: start,
      endTime: end,
      plannedDuration: Math.max(
        5,
        Math.round((end.getTime() - start.getTime()) / 60000)
      ),
      status: 'SCHEDULED',
    });
    createdResult = ev;
  } else if (actionItem.action === 'CREATE_SCHEDULE_ITEM') {
    const resolved = await resolveActionTimeRange(
      userId,
      data,
      actionItem.summary
    );
    if ('error' in resolved) {
      return { ok: false, status: 400, error: resolved.error };
    }
    const { start, end } = resolved;
    const dateStr = formatDateKey(start);
    const occupied = await getOccupiedBlocksForDate(userId, dateStr);
    const check = validateProposedSchedule(start, end, occupied);
    if (!check.valid) {
      return {
        ok: false,
        status: 409,
        error: check.error || 'Time slot conflict.',
        conflicts: check.conflicts,
      };
    }
    createdResult = await dbStore.create('scheduleItems', {
      userId,
      title: sanitizeScheduleTitle(data.title, 'Focus Session', 150),
      itemType: 'TASK_SESSION',
      refId: data.refId ? String(data.refId) : null,
      category: clampText(data.category, 'Study', 50),
      notes: String(data.description || data.notes || '').trim(),
      date: dateStr,
      startTime: start,
      endTime: end,
      plannedDuration: Math.max(
        5,
        Math.round((end.getTime() - start.getTime()) / 60000)
      ),
      status: 'SCHEDULED',
    });
  } else if (actionItem.action === 'RESCHEDULE_ITEM') {
    const rawTargetId = String(data.scheduleItemId || '');
    const resolved = await resolveActionTimeRange(
      userId,
      data,
      actionItem.summary
    );
    if ('error' in resolved) {
      return { ok: false, status: 400, error: resolved.error };
    }
    const { start, end } = resolved;
    const dateStr = formatDateKey(start);

    let resolvedTargetId = rawTargetId;
    let existingBlock: {
      _id: string;
      userId: string;
      date: string;
      startTime: string;
      endTime: string;
    } | null = null;

    if (rawTargetId.startsWith('habit-proj:')) {
      const parts = rawTargetId.split(':');
      const habitId = parts[1];
      const projDate = parts[2] || dateStr;
      const habit = habitId
        ? await dbStore.findById<RecurringHabitInput>('habits', habitId)
        : null;
      if (!habit || String(habit.userId) !== userId) {
        return {
          ok: false,
          status: 404,
          error: 'Habit schedule item not found.',
        };
      }
      const existingOverride = await dbStore.findOne<{
        _id: string;
        userId: string;
        date: string;
        startTime: string;
        endTime: string;
      }>('scheduleItems', {
        userId,
        itemType: 'HABIT_SESSION',
        refId: habit._id,
        date: projDate,
      });
      if (existingOverride) {
        existingBlock = existingOverride;
      } else {
        const timeStr =
          habit.preferredTime && /^\d{1,2}:\d{2}/.test(habit.preferredTime.trim())
            ? habit.preferredTime.trim()
            : '09:00';
        const baseRange = resolveScheduleRange(timeStr, undefined, {
          fallbackDateStr: projDate,
          durationMinutes: Math.max(5, Number(habit.targetDuration || 30)),
        });
        if (!baseRange.start || !baseRange.end) {
          return {
            ok: false,
            status: 400,
            error: 'Invalid habit schedule time.',
          };
        }
        existingBlock = await dbStore.create<{
          _id: string;
          userId: string;
          date: string;
          startTime: string;
          endTime: string;
        }>('scheduleItems', {
          userId,
          title: habit.title,
          itemType: 'HABIT_SESSION',
          refId: habit._id,
          category: habit.category || 'Habit',
          notes: '',
          date: projDate,
          startTime: baseRange.start,
          endTime: baseRange.end,
          plannedDuration: Math.max(5, Number(habit.targetDuration || 30)),
          status: 'SCHEDULED',
        });
      }
    } else {
      existingBlock = await dbStore.findById('scheduleItems', rawTargetId);
    }

    if (!existingBlock || String(existingBlock.userId) !== userId) {
      return { ok: false, status: 404, error: 'Schedule item not found.' };
    }

    resolvedTargetId = existingBlock._id;
    const occupied = await getOccupiedBlocksForDate(userId, dateStr);
    const check = validateProposedSchedule(start, end, occupied, resolvedTargetId);
    if (!check.valid) {
      return {
        ok: false,
        status: 409,
        error: check.error || 'Time slot conflict.',
        conflicts: check.conflicts,
      };
    }

    const oldStartMs = new Date(existingBlock.startTime).getTime();
    const oldEndMs = new Date(existingBlock.endTime).getTime();
    const actuallyChanged =
      start.getTime() !== oldStartMs || end.getTime() !== oldEndMs;

    createdResult = await dbStore.updateById('scheduleItems', resolvedTargetId, {
      date: dateStr,
      startTime: start,
      endTime: end,
      plannedDuration: Math.max(
        5,
        Math.round((end.getTime() - start.getTime()) / 60000)
      ),
      status: 'SCHEDULED',
      ...(actuallyChanged
        ? {
            isRescheduled: true,
            previousStartTime: existingBlock.startTime,
            previousEndTime: existingBlock.endTime,
            previousDate: existingBlock.date,
            rescheduledAt: new Date(),
          }
        : {}),
    });
  } else if (actionItem.action === 'CREATE_REMINDER') {
    const remDate =
      parseFlexibleDateTime(data.remindAt || data.startTime || data.deadline) ||
      extractDateTimeFromText(actionItem.summary);
    if (!remDate) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid reminder date or time.',
      };
    }
    createdResult = await dbStore.create('reminders', {
      userId,
      title: sanitizeScheduleTitle(data.title, 'Reminder', 150),
      notes: String(data.description || ''),
      remindAt: remDate,
      status: 'PENDING',
    });
  }

  return { ok: true, result: createdResult };
}

export async function applyProposedAction(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { messageId, actionId, dismiss } = req.body as {
      messageId: string;
      actionId: string;
      dismiss?: boolean;
    };

    const msg = await dbStore.findById<MessageRecord>('messages', messageId);
    if (!msg || String(msg.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    const actionItem = msg.actions.find((a) => a.actionId === actionId);
    if (!actionItem) {
      res.status(404).json({ error: 'Proposed action not found.' });
      return;
    }
    if (actionItem.applied) {
      res.status(400).json({ error: 'This action has already been applied.' });
      return;
    }

    if (dismiss) {
      const updatedActions = msg.actions.map((a) =>
        a.actionId === actionId ? { ...a, dismissed: true } : a
      );
      const updatedMsg = await dbStore.updateById<MessageRecord>(
        'messages',
        messageId,
        { actions: updatedActions }
      );
      res.json({ dismissed: true, message: updatedMsg });
      return;
    }

    const outcome = await executeProposedAction(req.user!.id, actionItem);
    if (!outcome.ok) {
      res.status(outcome.status).json({
        error: outcome.error,
        conflicts: outcome.conflicts,
      });
      return;
    }

    const updatedActions = msg.actions.map((a) =>
      a.actionId === actionId ? { ...a, applied: true } : a
    );
    const updatedMsg = await dbStore.updateById<MessageRecord>(
      'messages',
      messageId,
      { actions: updatedActions }
    );

    res.json({
      applied: true,
      result: outcome.result,
      message: updatedMsg,
    });
  } catch (err) {
    next(err);
  }
}

export async function applyAllProposedActions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { messageId } = req.body as { messageId: string };
    const msg = await dbStore.findById<MessageRecord>('messages', messageId);
    if (!msg || String(msg.userId) !== req.user!.id) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    const pending = msg.actions
      .filter((a) => !a.applied && !a.dismissed)
      .sort((a, b) => {
        const aOrder = a.action === 'RESCHEDULE_ITEM' ? 0 : 1;
        const bOrder = b.action === 'RESCHEDULE_ITEM' ? 0 : 1;
        return aOrder - bOrder;
      });

    if (pending.length === 0) {
      res.status(400).json({ error: 'No pending actions to apply.' });
      return;
    }

    const appliedIds = new Set<string>();
    const errors: string[] = [];

    for (const actionItem of pending) {
      const outcome = await executeProposedAction(req.user!.id, actionItem);
      if (outcome.ok) {
        appliedIds.add(actionItem.actionId);
      } else {
        errors.push(`${actionItem.summary}: ${outcome.error}`);
      }
    }

    const updatedActions = msg.actions.map((a) =>
      appliedIds.has(a.actionId) ? { ...a, applied: true } : a
    );
    const updatedMsg = await dbStore.updateById<MessageRecord>(
      'messages',
      messageId,
      { actions: updatedActions }
    );

    if (appliedIds.size === 0) {
      res.status(409).json({
        error: errors[0] || 'Could not apply proposed actions.',
        errors,
        message: updatedMsg,
      });
      return;
    }

    res.json({
      appliedCount: appliedIds.size,
      errors,
      message: updatedMsg,
    });
  } catch (err) {
    next(err);
  }
}
