export interface OccupiedBlock {
  id: string;
  title: string;
  kind: 'TASK_SESSION' | 'HABIT_SESSION' | 'EVENT';
  category?: string;
  startTime: string; // ISO string
  endTime: string; // ISO string
  status?: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  durationMinutes: number;
  label: string;
}

export interface DayAvailabilityResult {
  date: string;
  dayStart: string;
  dayEnd: string;
  busyBlocks: OccupiedBlock[];
  freeSlots: TimeSlot[];
  totalBusyMinutes: number;
  totalFreeMinutes: number;
  isOverscheduled: boolean;
  overscheduledReason: string | null;
}

export function formatDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildDayBoundary(dateStr: string, hour: number, minute = 0): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hour, minute, 0, 0);
}

export function formatSlotLabel(start: Date, end: Date): string {
  const fmt = (dt: Date) =>
    dt.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  return `${fmt(start)} – ${fmt(end)}`;
}

/**
 * Deterministic scheduling engine: computes busy intervals, merges overlaps,
 * extracts free slots within [dayStartHour, dayEndHour], and checks over-scheduling.
 */
export function calculateDayAvailability(
  dateStr: string,
  blocks: OccupiedBlock[],
  options: {
    dayStartHour?: number;
    dayEndHour?: number;
    minFreeSlotMinutes?: number;
    dailyFocusCapacityMinutes?: number;
  } = {}
): DayAvailabilityResult {
  const dayStartHour = options.dayStartHour ?? 6;
  const dayEndHour = options.dayEndHour ?? 23;
  const minFreeSlotMinutes = options.minFreeSlotMinutes ?? 15;
  const dailyCapacity = options.dailyFocusCapacityMinutes ?? 480;

  const dayStart = buildDayBoundary(dateStr, dayStartHour, 0);
  const dayEnd = buildDayBoundary(dateStr, dayEndHour, 0);
  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayEnd.getTime();

  // Filter out postponed/missed blocks that no longer occupy active planned time
  const activeBlocks = blocks
    .filter((b) => b.status !== 'POSTPONED' && b.status !== 'MISSED')
    .map((b) => ({
      ...b,
      startMs: Math.max(dayStartMs, new Date(b.startTime).getTime()),
      endMs: Math.min(dayEndMs, new Date(b.endTime).getTime()),
    }))
    .filter((b) => b.endMs > b.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  // Merge overlapping busy intervals
  const merged: Array<{ startMs: number; endMs: number }> = [];
  for (const b of activeBlocks) {
    if (merged.length === 0) {
      merged.push({ startMs: b.startMs, endMs: b.endMs });
    } else {
      const last = merged[merged.length - 1];
      if (b.startMs <= last.endMs) {
        last.endMs = Math.max(last.endMs, b.endMs);
      } else {
        merged.push({ startMs: b.startMs, endMs: b.endMs });
      }
    }
  }

  // Extract free slots between merged busy intervals
  const freeSlots: TimeSlot[] = [];
  let cursor = dayStartMs;

  for (const interval of merged) {
    if (interval.startMs > cursor) {
      const durationMinutes = Math.round((interval.startMs - cursor) / 60000);
      if (durationMinutes >= minFreeSlotMinutes) {
        const s = new Date(cursor);
        const e = new Date(interval.startMs);
        freeSlots.push({
          startTime: s.toISOString(),
          endTime: e.toISOString(),
          durationMinutes,
          label: formatSlotLabel(s, e),
        });
      }
    }
    cursor = Math.max(cursor, interval.endMs);
  }

  if (dayEndMs > cursor) {
    const durationMinutes = Math.round((dayEndMs - cursor) / 60000);
    if (durationMinutes >= minFreeSlotMinutes) {
      const s = new Date(cursor);
      const e = new Date(dayEndMs);
      freeSlots.push({
        startTime: s.toISOString(),
        endTime: e.toISOString(),
        durationMinutes,
        label: formatSlotLabel(s, e),
      });
    }
  }

  const totalBusyMinutes = merged.reduce(
    (sum, m) => sum + Math.round((m.endMs - m.startMs) / 60000),
    0
  );
  const totalWindowMinutes = Math.round((dayEndMs - dayStartMs) / 60000);
  const totalFreeMinutes = Math.max(0, totalWindowMinutes - totalBusyMinutes);

  const plannedWorkMinutes = activeBlocks
    .filter((b) => b.kind !== 'EVENT')
    .reduce((sum, b) => sum + Math.round((b.endMs - b.startMs) / 60000), 0);

  const isOverscheduled =
    plannedWorkMinutes > dailyCapacity || totalBusyMinutes > 720;
  let overscheduledReason: string | null = null;
  if (plannedWorkMinutes > dailyCapacity) {
    overscheduledReason = `Planned focus work (${Math.round(plannedWorkMinutes / 60)}h ${plannedWorkMinutes % 60}m) exceeds your ${Math.round(dailyCapacity / 60)}h daily capacity.`;
  } else if (totalBusyMinutes > 720) {
    overscheduledReason = `Total committed time (${Math.round(totalBusyMinutes / 60)}h) leaves very little recovery margin today.`;
  }

  return {
    date: dateStr,
    dayStart: dayStart.toISOString(),
    dayEnd: dayEnd.toISOString(),
    busyBlocks: activeBlocks.map(({ startMs: _s, endMs: _e, ...rest }) => rest),
    freeSlots,
    totalBusyMinutes,
    totalFreeMinutes,
    isOverscheduled,
    overscheduledReason,
  };
}

/**
 * Parses ISO timestamps, YYYY-MM-DD HH:mm strings, or time-only strings ("19:00", "7:30 PM")
 * against a local fallback date key (YYYY-MM-DD).
 */
export function parseFlexibleDateTime(
  input: unknown,
  fallbackDateStr?: string
): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input !== 'string') return null;

  const raw = input.trim();
  if (!raw || raw === 'undefined' || raw === 'null') return null;

  const dateKey =
    fallbackDateStr && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateStr)
      ? fallbackDateStr
      : formatDateKey(new Date());

  // Time-only 24-hour ("19:30", "9:05", "19:30:00")
  const time24Match = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (time24Match) {
    const hour = Number(time24Match[1]);
    const minute = Number(time24Match[2]);
    const second = Number(time24Match[3] || 0);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const [y, m, d] = dateKey.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1, hour, minute, second, 0);
    }
    return null;
  }

  // Time-only 12-hour ("7:30 PM", "9 am")
  const time12Match = raw.match(
    /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i
  );
  if (time12Match) {
    let hour = Number(time12Match[1]);
    const minute = Number(time12Match[2] || 0);
    const meridiem = time12Match[3].toLowerCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      if (meridiem === 'pm' && hour < 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;
      const [y, m, d] = dateKey.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1, hour, minute, 0, 0);
    }
    return null;
  }

  // Local ISO without timezone ("2026-11-15T19:30" or "2026-11-15 19:30:00")
  const localIsoMatch = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?$/
  );
  if (localIsoMatch) {
    const y = Number(localIsoMatch[1]);
    const m = Number(localIsoMatch[2]);
    const d = Number(localIsoMatch[3]);
    const hh = Number(localIsoMatch[4]);
    const mm = Number(localIsoMatch[5]);
    const ss = Number(localIsoMatch[6] || 0);
    const dt = new Date(y, m - 1, d, hh, mm, ss, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Standard ISO or RFC date string
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Extracts a date/time mention (e.g., "Remind at 8:00 PM on 2026-11-17")
 * from natural-language text such as an AI action summary or user prompt.
 */
export function extractDateTimeFromText(
  text: string,
  fallbackDateStr?: string
): Date | null {
  if (!text || typeof text !== 'string') return null;

  let dateKey =
    fallbackDateStr && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateStr)
      ? fallbackDateStr
      : formatDateKey(new Date());

  const isoDateMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoDateMatch) {
    dateKey = isoDateMatch[1];
  } else if (/\btomorrow\b/i.test(text)) {
    const tmr = new Date();
    tmr.setDate(tmr.getDate() + 1);
    dateKey = formatDateKey(tmr);
  }

  const time12Match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (time12Match) {
    return parseFlexibleDateTime(
      `${time12Match[1]}:${time12Match[2] || '00'} ${time12Match[3]}`,
      dateKey
    );
  }

  const time24Match = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (time24Match) {
    return parseFlexibleDateTime(`${time24Match[1]}:${time24Match[2]}`, dateKey);
  }

  if (isoDateMatch) {
    return parseFlexibleDateTime('09:00', dateKey);
  }

  return null;
}

/**
 * Extracts an explicit start–end time range (e.g. "6:00 PM - 6:30 PM",
 * "18:00 to 18:45") from natural-language action summaries or messages.
 */
export function extractTimeRangeFromText(
  text: string,
  fallbackDateStr?: string
): { start: Date; end: Date } | null {
  if (!text || typeof text !== 'string') return null;

  let dateKey =
    fallbackDateStr && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateStr)
      ? fallbackDateStr
      : formatDateKey(new Date());

  const isoDateMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoDateMatch) {
    dateKey = isoDateMatch[1];
  } else if (/\btomorrow\b/i.test(text)) {
    const tmr = new Date();
    tmr.setDate(tmr.getDate() + 1);
    dateKey = formatDateKey(tmr);
  }

  // Match 12-hour ranges (pick last match so "from 6-7pm to 6-6:30pm" resolves target range)
  const matches12 = Array.from(
    text.matchAll(
      /\b(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*(?:-|–|—|\bto\b)\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)\b/gi
    )
  );
  if (matches12.length > 0) {
    const range12 = matches12[matches12.length - 1];
    const endMeridiem = range12[4].toLowerCase();
    const startMeridiem = (range12[2] || endMeridiem).toLowerCase();
    const start = parseFlexibleDateTime(`${range12[1]} ${startMeridiem}`, dateKey);
    const end = parseFlexibleDateTime(`${range12[3]} ${endMeridiem}`, dateKey);
    if (start && end && end.getTime() > start.getTime()) {
      return { start, end };
    }
  }

  // Match 24-hour ranges: "18:00 - 18:30", "09:00 to 10:15"
  const matches24 = Array.from(
    text.matchAll(
      /\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|–|—|\bto\b)\s*([01]?\d|2[0-3]):([0-5]\d)\b/gi
    )
  );
  if (matches24.length > 0) {
    const range24 = matches24[matches24.length - 1];
    const start = parseFlexibleDateTime(`${range24[1]}:${range24[2]}`, dateKey);
    const end = parseFlexibleDateTime(`${range24[3]}:${range24[4]}`, dateKey);
    if (start && end && end.getTime() > start.getTime()) {
      return { start, end };
    }
  }

  return null;
}

export function resolveScheduleRange(
  startInput: unknown,
  endInput: unknown,
  options: { fallbackDateStr?: string; durationMinutes?: number } = {}
): { start: Date | null; end: Date | null; error?: string } {
  const start = parseFlexibleDateTime(startInput, options.fallbackDateStr);
  if (!start) {
    return {
      start: null,
      end: null,
      error: 'Invalid start time. Please provide a valid date and time.',
    };
  }

  const startDateKey = formatDateKey(start);
  let end = parseFlexibleDateTime(endInput, startDateKey);

  if (!end && options.durationMinutes && options.durationMinutes > 0) {
    end = new Date(start.getTime() + options.durationMinutes * 60000);
  }

  if (!end) {
    return {
      start,
      end: null,
      error: 'Invalid end time. Please provide a valid end time.',
    };
  }

  if (end.getTime() <= start.getTime()) {
    return {
      start,
      end,
      error: 'End time must be after start time.',
    };
  }

  return { start, end };
}

/**
 * Checks whether a proposed [startTime, endTime] conflicts with any existing active blocks.
 */
export function detectConflicts(
  proposedStart: string | Date,
  proposedEnd: string | Date,
  occupiedBlocks: OccupiedBlock[],
  excludeId?: string
): OccupiedBlock[] {
  const start = parseFlexibleDateTime(proposedStart);
  const end = parseFlexibleDateTime(proposedEnd);
  if (!start || !end) return [];

  const startMs = start.getTime();
  const endMs = end.getTime();

  if (endMs <= startMs) {
    return [];
  }

  return occupiedBlocks.filter((block) => {
    if (excludeId && block.id === excludeId) return false;
    if (block.status === 'POSTPONED' || block.status === 'MISSED') return false;
    const bStart = new Date(block.startTime).getTime();
    const bEnd = new Date(block.endTime).getTime();
    return startMs < bEnd && endMs > bStart;
  });
}

export function validateProposedSchedule(
  proposedStart: string | Date,
  proposedEnd: string | Date,
  occupiedBlocks: OccupiedBlock[],
  excludeId?: string
): { valid: boolean; error?: string; conflicts: OccupiedBlock[] } {
  const start = parseFlexibleDateTime(proposedStart);
  const end = parseFlexibleDateTime(proposedEnd);

  if (!start || !end) {
    return { valid: false, error: 'Invalid start or end time.', conflicts: [] };
  }
  const startMs = start.getTime();
  const endMs = end.getTime();
  if (endMs <= startMs) {
    return {
      valid: false,
      error: 'End time must be after start time.',
      conflicts: [],
    };
  }

  const conflicts = detectConflicts(start, end, occupiedBlocks, excludeId);
  if (conflicts.length > 0) {
    return {
      valid: false,
      error: `Time slot conflicts with "${conflicts[0].title}".`,
      conflicts,
    };
  }
  return { valid: true, conflicts: [] };
}

/**
 * Strips accidental MongoDB ObjectIds, inline priority/duration tags, and
 * trailing coaching notes from schedule or task titles.
 */
export function sanitizeScheduleTitle(
  raw: unknown,
  fallback = 'Focus Session',
  maxLen = 150
): string {
  let cleaned = String(raw || '')
    // Strip "; id <24-hex>" or "(id: <24-hex>)" or bare 24-hex ObjectId tokens
    .replace(/[;,\s]*\b(?:id|refId|taskId)\s*[:=]?\s*[a-f0-9]{24}\b/gi, '')
    .replace(/\b[a-f0-9]{24}\b/gi, '')
    // Strip parenthetical metadata dumps like "(Overdue - 75m Task Session, Math, HIGH priority)"
    .replace(
      /\s*\((?:[^)]*(?:Task Session|Habit Session|priority|Overdue\s*-|\d+m\s+(?:Task|Focus|Study))[^)]*)\)/gi,
      ''
    )
    // Strip any empty parentheses left behind (e.g. after ID removal)
    .replace(/\s*\(\s*[:;\-–,\s]*\)/g, '')
    // Strip trailing ": complete before ..." coaching notes appended to titles
    .replace(/\s*:\s*complete before\b.*$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[:;\-–,\s]+$/, '')
    .trim();

  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

export interface RecurringHabitInput {
  _id: string;
  userId: string;
  title: string;
  category: string;
  frequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM_DAYS';
  daysOfWeek: number[];
  targetDuration: number;
  preferredTime?: string;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
}

export interface ProjectedScheduleHabitItem {
  _id: string;
  userId: string;
  title: string;
  itemType: 'HABIT_SESSION';
  refId: string;
  category: string;
  notes: string;
  date: string;
  startTime: string;
  endTime: string;
  plannedDuration: number;
  actualDuration: number | null;
  status: 'SCHEDULED' | 'COMPLETED';
  isRecurringHabit: true;
  habitFrequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM_DAYS';
}

export function isHabitScheduledForDate(
  habit: Pick<
    RecurringHabitInput,
    'frequency' | 'daysOfWeek' | 'startDate' | 'endDate' | 'isActive'
  >,
  dateStr: string
): boolean {
  if (!habit.isActive) return false;
  if (habit.startDate && dateStr < habit.startDate) return false;
  if (habit.endDate && dateStr > habit.endDate) return false;

  const [y, m, d] = dateStr.split('-').map(Number);
  const dayIdx = new Date(y, (m || 1) - 1, d || 1).getDay();

  if (habit.frequency === 'DAILY') return true;
  if (habit.frequency === 'WEEKDAYS') return dayIdx >= 1 && dayIdx <= 5;
  return Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.includes(dayIdx);
}

/**
 * Projects active recurring habits onto today and future calendar dates
 * unless an explicit ScheduleItem override already exists for that habit & date.
 */
export function projectRecurringHabitsForDate(
  dateStr: string,
  todayStr: string,
  habits: RecurringHabitInput[],
  existingScheduleItems: Array<{
    _id: string;
    itemType: string;
    refId?: string | null;
    startTime: string;
    endTime: string;
    status: string;
  }>,
  completions: Array<{ habitId: string; date: string }> = []
): ProjectedScheduleHabitItem[] {
  if (dateStr < todayStr) return [];

  const projected: ProjectedScheduleHabitItem[] = [];

  for (const habit of habits) {
    if (!isHabitScheduledForDate(habit, dateStr)) continue;

    // If a ScheduleItem already exists for this habit on dateStr (scheduled, completed, or skipped), skip projection
    const hasExplicitItem = existingScheduleItems.some(
      (item) =>
        item.itemType === 'HABIT_SESSION' &&
        item.refId &&
        String(item.refId) === String(habit._id)
    );
    if (hasExplicitItem) continue;

    const timeStr =
      habit.preferredTime && /^\d{1,2}:\d{2}/.test(habit.preferredTime.trim())
        ? habit.preferredTime.trim()
        : '09:00';
    const duration = Math.max(5, Number(habit.targetDuration || 30));
    const range = resolveScheduleRange(timeStr, undefined, {
      fallbackDateStr: dateStr,
      durationMinutes: duration,
    });
    if (!range.start || !range.end || range.error) continue;

    // On today's view, avoid projecting over an already-committed non-habit block (e.g. an ad-hoc evening session)
    if (dateStr === todayStr) {
      const sMs = range.start.getTime();
      const eMs = range.end.getTime();
      const overlapsToday = existingScheduleItems.some((item) => {
        if (item.status === 'POSTPONED' || item.status === 'MISSED') return false;
        const bs = new Date(item.startTime).getTime();
        const be = new Date(item.endTime).getTime();
        return sMs < be && eMs > bs;
      });
      if (overlapsToday) continue;
    }

    const isCompleted = completions.some(
      (c) => String(c.habitId) === String(habit._id) && c.date === dateStr
    );

    projected.push({
      _id: `habit-proj:${habit._id}:${dateStr}`,
      userId: String(habit.userId),
      title: habit.title,
      itemType: 'HABIT_SESSION',
      refId: String(habit._id),
      category: habit.category || 'Habit',
      notes: '',
      date: dateStr,
      startTime: range.start.toISOString(),
      endTime: range.end.toISOString(),
      plannedDuration: duration,
      actualDuration: isCompleted ? duration : null,
      status: isCompleted ? 'COMPLETED' : 'SCHEDULED',
      isRecurringHabit: true,
      habitFrequency: habit.frequency,
    });
  }

  return projected;
}
