import crypto from 'node:crypto';
import { Type } from '@google/genai';
import { dbStore } from './dbStore';
import {
  GEMINI_MODELS,
  generateContentWithFallback,
} from './geminiClient';
import {
  calculateDayAvailability,
  extractDateTimeFromText,
  extractTimeRangeFromText,
  formatDateKey,
  parseFlexibleDateTime,
  projectRecurringHabitsForDate,
  resolveScheduleRange,
  sanitizeScheduleTitle,
  type OccupiedBlock,
  type RecurringHabitInput,
} from './schedulingEngine';
import {
  calculateHabitStats,
  computeProductivitySummary,
  resolveEffectiveTaskStatus,
  type HabitCompletionInput,
  type HabitInput,
  type TaskActivityInput,
  type TaskInput,
} from './analyticsService';

export type CoachIntent =
  | 'AVAILABILITY'
  | 'PLANNING'
  | 'RESCHEDULING'
  | 'COACHING'
  | 'ANALYTICS'
  | 'DECOMPOSITION'
  | 'GENERAL';

export type ProposedActionType =
  | 'CREATE_TASK'
  | 'CREATE_TASKS_BATCH'
  | 'CREATE_EVENT'
  | 'CREATE_SCHEDULE_ITEM'
  | 'RESCHEDULE_ITEM'
  | 'CREATE_REMINDER';

export interface ProposedAction {
  actionId: string;
  action: ProposedActionType;
  requiresConfirmation: boolean;
  summary: string;
  applied: boolean;
  dismissed: boolean;
  data: Record<string, unknown>;
}

export interface CoachStructuredResponse {
  type:
    | 'coaching'
    | 'availability'
    | 'plan'
    | 'reschedule'
    | 'analysis'
    | 'decomposition'
    | 'action_proposal'
    | 'general';
  intent: CoachIntent;
  message: string;
  actions: ProposedAction[];
}

// Shared Gemini client imported from ./geminiClient

export function classifyCoachIntent(message: string): CoachIntent {
  const lower = message.toLowerCase();

  if (
    /(free|available|availability|open slot|when can i|what time am i free)/.test(
      lower
    )
  ) {
    return 'AVAILABILITY';
  }
  if (/(reschedule|move |shift |conflict|rearrange|postpone)/.test(lower)) {
    return 'RESCHEDULING';
  }
  if (
    /(break down|decompose|split|subtasks|roadmap|steps to learn|how do i learn)/.test(
      lower
    )
  ) {
    return 'DECOMPOSITION';
  }
  if (
    /(procrastinat|consistent|overwhelmed|burnout|burn out|advice|why do i keep|routine|motivat|focus better)/.test(
      lower
    )
  ) {
    return 'COACHING';
  }
  if (
    /\b(analytic|productive|productivity|14[- ]?day|last \d+ days|doing badly|completion rate|stats|patterns|this week|streak|habits doing)\b/i.test(
      lower
    )
  ) {
    return 'ANALYTICS';
  }
  if (
    /(plan|what should i do|schedule|tonight|today|tomorrow|add a |remind me|hangout|study)/.test(
      lower
    )
  ) {
    return 'PLANNING';
  }
  return 'GENERAL';
}

function inferTargetDate(message: string, fallbackDate: string): string {
  const lower = message.toLowerCase();
  const base = new Date();
  if (lower.includes('tomorrow')) {
    base.setDate(base.getDate() + 1);
    return formatDateKey(base);
  }
  const weekdays = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];
  for (let i = 0; i < weekdays.length; i += 1) {
    if (lower.includes(weekdays[i])) {
      const diff = (i - base.getDay() + 7) % 7 || 7;
      base.setDate(base.getDate() + diff);
      return formatDateKey(base);
    }
  }
  return fallbackDate;
}

export async function getOccupiedBlocksForDate(
  userId: string,
  dateStr: string
): Promise<OccupiedBlock[]> {
  const todayStr = formatDateKey(new Date());
  const [scheduleItems, events, habits, completions] = await Promise.all([
    dbStore.find<{
      _id: string;
      title: string;
      itemType: 'TASK_SESSION' | 'HABIT_SESSION' | 'EVENT';
      refId?: string | null;
      category: string;
      date: string;
      startTime: string;
      endTime: string;
      status: string;
      isHabitSkipped?: boolean;
    }>('scheduleItems', { userId, date: dateStr }),
    dbStore.find<{
      _id: string;
      title: string;
      category: string;
      startTime: string;
      endTime: string;
    }>('events', { userId }),
    dbStore.find<RecurringHabitInput>('habits', { userId }),
    dbStore.find<{ habitId: string; date: string }>('habitCompletions', {
      userId,
      date: dateStr,
    }),
  ]);

  const activeScheduleItems = scheduleItems.filter((s) => !s.isHabitSkipped);

  const blocks: OccupiedBlock[] = activeScheduleItems.map((item) => ({
    id: item._id,
    title: sanitizeScheduleTitle(item.title, item.title),
    kind: item.itemType,
    category: item.category,
    startTime: item.startTime,
    endTime: item.endTime,
    status: item.status,
  }));

  const projectedHabits = projectRecurringHabitsForDate(
    dateStr,
    todayStr,
    habits,
    scheduleItems,
    completions
  );
  for (const h of projectedHabits) {
    blocks.push({
      id: h._id,
      title: h.title,
      kind: 'HABIT_SESSION',
      category: h.category,
      startTime: h.startTime,
      endTime: h.endTime,
      status: h.status,
    });
  }

  const eventRefIds = new Set(
    activeScheduleItems
      .filter((s) => s.itemType === 'EVENT')
      .map((s) => String(s._id))
  );

  for (const ev of events) {
    if (formatDateKey(ev.startTime) === dateStr) {
      const alreadyInSchedule = activeScheduleItems.some(
        (s) =>
          s.itemType === 'EVENT' &&
          s.title === ev.title &&
          Math.abs(
            new Date(s.startTime).getTime() - new Date(ev.startTime).getTime()
          ) < 60000
      );
      if (!alreadyInSchedule && !eventRefIds.has(ev._id)) {
        blocks.push({
          id: ev._id,
          title: ev.title,
          kind: 'EVENT',
          category: ev.category,
          startTime: ev.startTime,
          endTime: ev.endTime,
        });
      }
    }
  }

  return blocks;
}

async function buildSelectiveContext(
  userId: string,
  intent: CoachIntent,
  message: string,
  todayStr: string
): Promise<Record<string, unknown>> {
  const targetDate = inferTargetDate(message, todayStr);

  if (intent === 'GENERAL') {
    return {
      todayDate: todayStr,
      note: 'General query — no private schedule data required unless requested.',
    };
  }

  if (intent === 'AVAILABILITY') {
    const blocks = await getOccupiedBlocksForDate(userId, targetDate);
    const availability = calculateDayAvailability(targetDate, blocks);
    return {
      targetDate,
      deterministicAvailability: {
        busyBlocks: availability.busyBlocks.map((b) => ({
          id: b.id,
          title: b.title,
          kind: b.kind,
          status: b.status || 'SCHEDULED',
          startTime: b.startTime,
          endTime: b.endTime,
        })),
        freeSlots: availability.freeSlots,
        totalBusyMinutes: availability.totalBusyMinutes,
        totalFreeMinutes: availability.totalFreeMinutes,
        isOverscheduled: availability.isOverscheduled,
      },
    };
  }

  if (intent === 'PLANNING' || intent === 'RESCHEDULING') {
    const [blocksToday, blocksTarget, tasks] = await Promise.all([
      getOccupiedBlocksForDate(userId, todayStr),
      targetDate !== todayStr
        ? getOccupiedBlocksForDate(userId, targetDate)
        : Promise.resolve([]),
      dbStore.find<TaskInput & { _id: string }>('tasks', { userId }),
    ]);

    const todayAvailability = calculateDayAvailability(todayStr, blocksToday);
    const targetAvailability =
      targetDate !== todayStr
        ? calculateDayAvailability(targetDate, blocksTarget)
        : todayAvailability;

    const activeTasks = tasks
      .map((t) => ({
        id: t._id,
        title: t.title,
        category: t.category,
        priority: t.priority,
        status: resolveEffectiveTaskStatus(t),
        deadline: t.deadline,
        estimatedDuration: t.estimatedDuration,
      }))
      .filter((t) => t.status === 'PENDING' || t.status === 'OVERDUE');

    return {
      todayDate: todayStr,
      targetDate,
      pendingAndOverdueTasks: activeTasks,
      targetDateSchedule: {
        busyBlocks: targetAvailability.busyBlocks.map((b) => ({
          id: b.id,
          title: b.title,
          kind: b.kind,
          status: b.status || 'SCHEDULED',
          startTime: b.startTime,
          endTime: b.endTime,
        })),
        freeSlots: targetAvailability.freeSlots,
        isOverscheduled: targetAvailability.isOverscheduled,
      },
    };
  }

  if (intent === 'COACHING' || intent === 'ANALYTICS') {
    const [tasks, activities, habits, completions] = await Promise.all([
      dbStore.find<TaskInput>('tasks', { userId }),
      dbStore.find<TaskActivityInput>('taskActivities', { userId }),
      dbStore.find<HabitInput>('habits', { userId }),
      dbStore.find<HabitCompletionInput>('habitCompletions', { userId }),
    ]);

    const habitsWithStats = habits.map((h) => ({
      title: h.title,
      category: h.category,
      stats: calculateHabitStats(h, completions, todayStr),
    }));

    const summary = computeProductivitySummary(
      tasks,
      activities,
      habitsWithStats,
      todayStr,
      14
    );

    return {
      todayDate: todayStr,
      last14DaysSummary: {
        plannedSessions: summary.plannedSessions,
        completedSessions: summary.completedSessions,
        missedSessions: summary.missedSessions,
        postponedSessions: summary.postponedSessions,
        sessionCompletionRate: summary.sessionCompletionRate,
        avgPlannedSessionMinutes: summary.avgPlannedSessionMinutes,
        avgCompletedSessionMinutes: summary.avgCompletedSessionMinutes,
        mostMissedCategory: summary.mostMissedCategory,
        mostPostponedCategory: summary.mostPostponedCategory,
        overdueTasks: summary.overdueTasks,
        pendingTasks: summary.pendingTasks,
        avgHabitCompletionRate: summary.avgHabitCompletionRate,
        topHabitStreak: summary.topHabitStreak,
        categoryBreakdown: summary.categoryBreakdown,
      },
      habits: habitsWithStats.map((h) => ({
        title: h.title,
        currentStreak: h.stats.currentStreak,
        longestStreak: h.stats.longestStreak,
        completionRate: h.stats.completionRate,
      })),
    };
  }

  // DECOMPOSITION
  return {
    todayDate: todayStr,
    note: 'User wants to break a larger goal into smaller actionable tasks.',
  };
}

export async function generateCoachReply(params: {
  userId: string;
  conversationId: string;
  userMessage: string;
}): Promise<CoachStructuredResponse> {
  const { userId, conversationId, userMessage } = params;
  const todayStr = formatDateKey(new Date());
  const intent = classifyCoachIntent(userMessage);

  const [contextData, recentMessages] = await Promise.all([
    buildSelectiveContext(userId, intent, userMessage, todayStr),
    dbStore.find<{ role: string; content: string }>(
      'messages',
      { userId, conversationId },
      { createdAt: 1 }
    ),
  ]);

  const historySlice = recentMessages.slice(-6).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const targetDate = inferTargetDate(userMessage, todayStr);

  const systemInstruction = `You are Zenith, a calm, pragmatic, context-aware AI Time Management Coach.
Core philosophy:
- The application stores and computes deterministic truth (free slots, streaks, completion metrics). Never contradict the provided deterministic data.
- Never invent free slots that are not in deterministicAvailability.freeSlots (or the newly freed portion of a block you are shortening via RESCHEDULE_ITEM).
- Never automatically modify data; if a user asks to add a task, event, schedule session, reminder, or reschedule an item, propose structured actions with requiresConfirmation=true and explain clearly before asking to confirm.
- MULTI-STEP / COMPOUND REQUESTS (CRITICAL): Whenever the user asks for TWO or more changes in one prompt (for example: "decrease my study time and add a slot to play games", "shorten X and add Y", "move A and create a reminder for B"), you MUST return ALL required action objects in the "actions" array — one action object per change. NEVER mention proposing or adding a second item inside "message" without including its corresponding action object inside "actions"!
- EXECUTION ORDER & TIME CONSISTENCY (CRITICAL): When a compound plan modifies an existing block and adds a new block, place RESCHEDULE_ITEM FIRST in "actions", followed by CREATE_EVENT or CREATE_SCHEDULE_ITEM. For RESCHEDULE_ITEM when shortening or moving a block, ALWAYS update "endTime" to the NEW shortened/moved end time (NOT the existing block's old endTime!) so it matches your summary and does not overlap with the newly created block.
- BLOCK SELECTION: Prefer shortening/rescheduling blocks with status "SCHEDULED" rather than "COMPLETED" blocks. Use CREATE_EVENT for leisure, gaming, social plans, or commitments, and CREATE_SCHEDULE_ITEM for study/task focus blocks.
- For COACHING or ANALYTICS questions, give grounded, practical, empathetic advice citing the specific numbers from last14DaysSummary (e.g., avgPlannedSessionMinutes vs avgCompletedSessionMinutes, mostMissedCategory). No actions needed unless requested.
- For DECOMPOSITION, break the goal into 4-6 concise tasks (45-90 min each) and include a CREATE_TASKS_BATCH action proposal so the user can add them with one click if they want.
- Keep your message concise, scannable, and free of hype.
- Keep proposed action titles short and clean (2–6 words, under 60 characters). NEVER include database IDs, hex strings, duration tags, priority tags, overdue tags, or notes inside the title field — put any short guidance inside the description field instead.
- IMPORTANT for CREATE_EVENT, CREATE_SCHEDULE_ITEM, RESCHEDULE_ITEM, and CREATE_REMINDER: ALWAYS populate valid full ISO-8601 timestamps for startTime, endTime, and remindAt matching targetDate (${targetDate}).`;

  const promptPayload = JSON.stringify(
    {
      currentLocalTimeIso: new Date().toISOString(),
      localDateKey: todayStr,
      targetDate,
      detectedIntent: intent,
      recentConversation: historySlice,
      relevantContext: contextData,
      userMessage,
    },
    null,
    2
  );

  const response = await generateContentWithFallback({
    model: GEMINI_MODELS.coach,
    contents: promptPayload,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description:
              'One of: coaching, availability, plan, reschedule, analysis, decomposition, action_proposal, general',
          },
          message: {
            type: Type.STRING,
            description:
              'Clear, practical, conversational response for the user.',
          },
          actions: {
            type: Type.ARRAY,
            description:
              'Optional list of proposed database mutations requiring user confirmation.',
            items: {
              type: Type.OBJECT,
              properties: {
                action: {
                  type: Type.STRING,
                  description:
                    'One of: CREATE_TASK, CREATE_TASKS_BATCH, CREATE_EVENT, CREATE_SCHEDULE_ITEM, RESCHEDULE_ITEM, CREATE_REMINDER',
                },
                summary: {
                  type: Type.STRING,
                  description:
                    'Short 1-line human description of what this action will do.',
                },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                category: { type: Type.STRING },
                priority: { type: Type.STRING },
                estimatedDuration: { type: Type.INTEGER },
                deadline: { type: Type.STRING },
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                remindAt: { type: Type.STRING },
                scheduleItemId: { type: Type.STRING },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      category: { type: Type.STRING },
                      priority: { type: Type.STRING },
                      estimatedDuration: { type: Type.INTEGER },
                    },
                  },
                },
              },
              required: ['action', 'summary'],
            },
          },
        },
        required: ['type', 'message', 'actions'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    type?: CoachStructuredResponse['type'];
    message?: string;
    actions?: Array<Record<string, unknown>>;
  };

  let rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
  const assistantMessageText = String(parsed.message || '');

  // Guard against compound prompts where the model describes multiple changes in prose
  // (e.g. shortening study + adding a gaming slot) but only outputs 1 item in actions.
  const userLooksCompound =
    /\b(and|also|then)\b/i.test(userMessage) &&
    /\b(decrease|reduce|shorten|cut|move|reschedule|shift)\b/i.test(userMessage) &&
    /\b(add|schedule|create|book|slot|play|game|break|remind)\b/i.test(userMessage);
  const replyMentionsMultipleProposals =
    /(also|as well|second)\s+(?:proposed|added|scheduled|creating|adding)/i.test(
      assistantMessageText
    ) ||
    /\bproposed\b[\s\S]*\b(?:and|also)\s+(?:proposed|adding|scheduling|creating)\b/i.test(
      assistantMessageText
    );

  if (
    (intent === 'PLANNING' || intent === 'RESCHEDULING') &&
    rawActions.length === 1 &&
    (userLooksCompound || replyMentionsMultipleProposals)
  ) {
    try {
      const repairResponse = await generateContentWithFallback({
        model: GEMINI_MODELS.coach,
        contents: JSON.stringify(
          {
            userMessage,
            assistantReply: assistantMessageText,
            incompleteActions: rawActions,
            targetDate,
            relevantContext: contextData,
          },
          null,
          2
        ),
        config: {
          systemInstruction: `The previous Coach response described multiple schedule updates in assistantReply or responded to a compound userMessage, but incompleteActions only contained 1 action.
Return the COMPLETE "actions" array including BOTH the existing action AND every additional proposed action (such as CREATE_EVENT for gaming/leisure or CREATE_SCHEDULE_ITEM) with exact ISO-8601 startTime and endTime on ${targetDate}. Order RESCHEDULE_ITEM before CREATE_EVENT / CREATE_SCHEDULE_ITEM.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    action: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    category: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    estimatedDuration: { type: Type.INTEGER },
                    deadline: { type: Type.STRING },
                    startTime: { type: Type.STRING },
                    endTime: { type: Type.STRING },
                    remindAt: { type: Type.STRING },
                    scheduleItemId: { type: Type.STRING },
                  },
                  required: ['action', 'summary'],
                },
              },
            },
            required: ['actions'],
          },
        },
      });
      const repaired = JSON.parse((repairResponse.text ?? '{}').trim()) as {
        actions?: Array<Record<string, unknown>>;
      };
      if (Array.isArray(repaired.actions) && repaired.actions.length >= 2) {
        rawActions = repaired.actions;
      }
    } catch {
      // Keep original rawActions if repair fails
    }
  }

  // Ensure RESCHEDULE_ITEM executes before CREATE_* when batch-applied
  rawActions = [...rawActions].sort((a, b) => {
    const aOrder = String(a.action) === 'RESCHEDULE_ITEM' ? 0 : 1;
    const bOrder = String(b.action) === 'RESCHEDULE_ITEM' ? 0 : 1;
    return aOrder - bOrder;
  });

  const validActionTypes = new Set<ProposedActionType>([
    'CREATE_TASK',
    'CREATE_TASKS_BATCH',
    'CREATE_EVENT',
    'CREATE_SCHEDULE_ITEM',
    'RESCHEDULE_ITEM',
    'CREATE_REMINDER',
  ]);

  const fallbackFreeSlots =
    (
      (contextData.targetDateSchedule as { freeSlots?: Array<{ startTime: string; endTime: string; durationMinutes: number }> } | undefined)
        ?.freeSlots ||
      (contextData.deterministicAvailability as { freeSlots?: Array<{ startTime: string; endTime: string; durationMinutes: number }> } | undefined)
        ?.freeSlots ||
      []
    );

  const normalizedActions: ProposedAction[] = rawActions
    .filter((a) => validActionTypes.has(String(a.action) as ProposedActionType))
    .map((a) => {
      const { action, summary, ...rest } = a;
      const actionType = String(action) as ProposedActionType;

      if (typeof rest.title === 'string') {
        rest.title = sanitizeScheduleTitle(rest.title, 'Focus Session', 120);
      }
      if (typeof rest.category === 'string') {
        rest.category = rest.category.trim().slice(0, 50) || 'General';
      }

      if (
        actionType === 'CREATE_EVENT' ||
        actionType === 'CREATE_SCHEDULE_ITEM' ||
        actionType === 'RESCHEDULE_ITEM'
      ) {
        const duration = Number(rest.estimatedDuration || 60);
        let range = resolveScheduleRange(rest.startTime, rest.endTime, {
          fallbackDateStr: targetDate,
          durationMinutes: duration > 0 ? duration : 60,
        });
        const summaryRange = extractTimeRangeFromText(
          String(summary || ''),
          targetDate
        );
        if (summaryRange) {
          // If the model kept a stale endTime or disagreed with its own explicit summary range
          // (e.g. summary says "6:00 PM - 6:30 PM" while endTime was left at 7:00 PM), trust summaryRange.
          const mismatchesSummary =
            !range.start ||
            !range.end ||
            Boolean(range.error) ||
            Math.abs(range.start.getTime() - summaryRange.start.getTime()) >= 60000 ||
            Math.abs(range.end.getTime() - summaryRange.end.getTime()) >= 60000;
          if (mismatchesSummary) {
            range = { start: summaryRange.start, end: summaryRange.end };
          }
        }
        if (!range.start || !range.end) {
          const inferredStart = extractDateTimeFromText(
            `${String(summary || '')} ${userMessage}`,
            targetDate
          );
          if (inferredStart) {
            range = resolveScheduleRange(inferredStart, rest.endTime, {
              fallbackDateStr: targetDate,
              durationMinutes: duration > 0 ? duration : 60,
            });
          }
        }
        if ((!range.start || !range.end) && fallbackFreeSlots.length > 0) {
          const slot =
            fallbackFreeSlots.find((s) => s.durationMinutes >= duration) ||
            fallbackFreeSlots[0];
          const slotStart = new Date(slot.startTime);
          const slotEnd = new Date(
            Math.min(
              new Date(slot.endTime).getTime(),
              slotStart.getTime() + Math.max(15, duration) * 60000
            )
          );
          range = { start: slotStart, end: slotEnd };
        }
        if (range.start && range.end && !range.error) {
          rest.startTime = range.start.toISOString();
          rest.endTime = range.end.toISOString();
        }
      } else if (actionType === 'CREATE_REMINDER') {
        const remDate =
          parseFlexibleDateTime(
            rest.remindAt || rest.startTime || rest.deadline,
            targetDate
          ) ||
          extractDateTimeFromText(
            `${String(summary || '')} ${userMessage}`,
            targetDate
          ) ||
          parseFlexibleDateTime('09:00', targetDate);
        if (remDate) {
          rest.remindAt = remDate.toISOString();
        }
      }

      return {
        actionId: crypto.randomUUID(),
        action: actionType,
        requiresConfirmation: true,
        summary: String(summary || 'Proposed schedule update'),
        applied: false,
        dismissed: false,
        data: rest,
      };
    });

  // Coordinated batch pass: if a RESCHEDULE_ITEM is followed by CREATE_EVENT/CREATE_SCHEDULE_ITEM
  // and still overlaps the created slot's startTime, trim the rescheduled block endTime cleanly.
  const createdSlots = normalizedActions
    .filter(
      (a) =>
        (a.action === 'CREATE_EVENT' || a.action === 'CREATE_SCHEDULE_ITEM') &&
        typeof a.data.startTime === 'string' &&
        typeof a.data.endTime === 'string'
    )
    .map((a) => ({
      startMs: new Date(String(a.data.startTime)).getTime(),
      endMs: new Date(String(a.data.endTime)).getTime(),
    }));

  for (const act of normalizedActions) {
    if (
      act.action === 'RESCHEDULE_ITEM' &&
      typeof act.data.startTime === 'string' &&
      typeof act.data.endTime === 'string'
    ) {
      const rStart = new Date(String(act.data.startTime)).getTime();
      const rEnd = new Date(String(act.data.endTime)).getTime();
      for (const c of createdSlots) {
        if (c.startMs > rStart && c.startMs < rEnd && c.startMs - rStart >= 15 * 60000) {
          act.data.endTime = new Date(c.startMs).toISOString();
        }
      }
    }
  }

  return {
    type: parsed.type || 'general',
    intent,
    message:
      parsed.message ||
      'I reviewed your schedule context. Let me know how you would like to proceed.',
    actions: normalizedActions,
  };
}
