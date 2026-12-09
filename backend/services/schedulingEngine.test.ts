import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDayBoundary,
  calculateDayAvailability,
  detectConflicts,
  extractDateTimeFromText,
  extractTimeRangeFromText,
  parseFlexibleDateTime,
  projectRecurringHabitsForDate,
  resolveScheduleRange,
  sanitizeScheduleTitle,
  validateProposedSchedule,
  type OccupiedBlock,
  type RecurringHabitInput,
} from './schedulingEngine';

test('calculateDayAvailability extracts free slots between merged busy blocks', () => {
  const dateStr = '2026-11-15';
  const blocks: OccupiedBlock[] = [
    {
      id: 'b1',
      title: 'Lecture',
      kind: 'EVENT',
      startTime: buildDayBoundary(dateStr, 9, 0).toISOString(),
      endTime: buildDayBoundary(dateStr, 11, 0).toISOString(),
      status: 'SCHEDULED',
    },
    {
      id: 'b2',
      title: 'Overlapping Study',
      kind: 'TASK_SESSION',
      startTime: buildDayBoundary(dateStr, 10, 30).toISOString(),
      endTime: buildDayBoundary(dateStr, 12, 0).toISOString(),
      status: 'SCHEDULED',
    },
    {
      id: 'b3',
      title: 'Evening Gym',
      kind: 'HABIT_SESSION',
      startTime: buildDayBoundary(dateStr, 18, 0).toISOString(),
      endTime: buildDayBoundary(dateStr, 19, 0).toISOString(),
      status: 'SCHEDULED',
    },
  ];

  const result = calculateDayAvailability(dateStr, blocks, {
    dayStartHour: 6,
    dayEndHour: 23,
  });

  // Busy: 9:00-12:00 (180m) + 18:00-19:00 (60m) = 240m
  assert.equal(result.totalBusyMinutes, 240);
  // Window: 6:00-23:00 = 1020m -> free = 780m
  assert.equal(result.totalFreeMinutes, 780);
  assert.equal(result.freeSlots.length, 3);
  assert.equal(result.freeSlots[0].durationMinutes, 180); // 6-9
  assert.equal(result.freeSlots[1].durationMinutes, 360); // 12-18
  assert.equal(result.freeSlots[2].durationMinutes, 240); // 19-23
  assert.equal(result.isOverscheduled, false);
});

test('calculateDayAvailability ignores postponed and missed blocks and detects over-scheduling', () => {
  const dateStr = '2026-11-15';
  const blocks: OccupiedBlock[] = [
    {
      id: 'm1',
      title: 'Missed DSA',
      kind: 'TASK_SESSION',
      startTime: buildDayBoundary(dateStr, 7, 0).toISOString(),
      endTime: buildDayBoundary(dateStr, 8, 0).toISOString(),
      status: 'MISSED',
    },
    {
      id: 'w1',
      title: 'Marathon Study',
      kind: 'TASK_SESSION',
      startTime: buildDayBoundary(dateStr, 9, 0).toISOString(),
      endTime: buildDayBoundary(dateStr, 18, 0).toISOString(),
      status: 'SCHEDULED',
    },
  ];

  const result = calculateDayAvailability(dateStr, blocks, {
    dailyFocusCapacityMinutes: 480,
  });

  assert.equal(result.busyBlocks.length, 1);
  assert.equal(result.totalBusyMinutes, 540);
  assert.equal(result.isOverscheduled, true);
  assert.ok(result.overscheduledReason);
});

test('detectConflicts catches overlaps and permits adjacent back-to-back slots', () => {
  const dateStr = '2026-11-15';
  const existing: OccupiedBlock[] = [
    {
      id: 's1',
      title: 'DBMS Lab',
      kind: 'TASK_SESSION',
      startTime: buildDayBoundary(dateStr, 14, 0).toISOString(),
      endTime: buildDayBoundary(dateStr, 16, 0).toISOString(),
      status: 'SCHEDULED',
    },
  ];

  // Adjacent 16:00-17:00 is valid
  const adjacent = validateProposedSchedule(
    buildDayBoundary(dateStr, 16, 0),
    buildDayBoundary(dateStr, 17, 0),
    existing
  );
  assert.equal(adjacent.valid, true);
  assert.equal(adjacent.conflicts.length, 0);

  // Overlapping 15:30-16:30 conflicts
  const overlap = detectConflicts(
    buildDayBoundary(dateStr, 15, 30),
    buildDayBoundary(dateStr, 16, 30),
    existing
  );
  assert.equal(overlap.length, 1);
  assert.equal(overlap[0].id, 's1');

  // Self-update excluded by excludeId
  const selfUpdate = validateProposedSchedule(
    buildDayBoundary(dateStr, 14, 30),
    buildDayBoundary(dateStr, 16, 30),
    existing,
    's1'
  );
  assert.equal(selfUpdate.valid, true);
});

test('parseFlexibleDateTime and resolveScheduleRange handle time-only and duration-inferred ranges', () => {
  const t1 = parseFlexibleDateTime('19:30', '2026-11-15');
  assert.ok(t1);
  assert.equal(t1.getHours(), 19);
  assert.equal(t1.getMinutes(), 30);

  const t2 = parseFlexibleDateTime('7:15 PM', '2026-11-15');
  assert.ok(t2);
  assert.equal(t2.getHours(), 19);
  assert.equal(t2.getMinutes(), 15);

  const inferred = resolveScheduleRange('18:00', undefined, {
    fallbackDateStr: '2026-11-15',
    durationMinutes: 90,
  });
  assert.equal(inferred.error, undefined);
  assert.ok(inferred.start && inferred.end);
  assert.equal(
    Math.round((inferred.end.getTime() - inferred.start.getTime()) / 60000),
    90
  );

  const extracted = extractDateTimeFromText(
    'Remind at 8:00 PM on 2026-11-17 to submit DBMS lab'
  );
  assert.ok(extracted);
  assert.equal(extracted.getFullYear(), 2026);
  assert.equal(extracted.getMonth(), 10);
  assert.equal(extracted.getDate(), 17);
  assert.equal(extracted.getHours(), 20);
  assert.equal(extracted.getMinutes(), 0);
});

test('sanitizeScheduleTitle strips database IDs, parenthetical metadata, and trailing coaching notes', () => {
  const dirty =
    'Submit Linear Algebra Problem Set 4 (Overdue - 75m Task Session, Math, HIGH priority): complete before evening plans; id 6afa754377ee1a99f0e1ca00';
  assert.equal(
    sanitizeScheduleTitle(dirty),
    'Submit Linear Algebra Problem Set 4'
  );
  assert.equal(
    sanitizeScheduleTitle('Solve 3 Graph DSA Problems (id: 6afa754377ee1a99f0e1ca01)'),
    'Solve 3 Graph DSA Problems'
  );
});

test('projectRecurringHabitsForDate carries active habits into future calendar dates and respects overrides', () => {
  const todayStr = '2026-11-15'; // Sunday
  const tomorrowStr = '2026-11-16'; // Monday
  const nextSundayStr = '2026-11-22'; // Sunday

  const habits: RecurringHabitInput[] = [
    {
      _id: 'h-daily',
      userId: 'u1',
      title: 'Daily Reading',
      category: 'Learning',
      frequency: 'DAILY',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      targetDuration: 30,
      preferredTime: '08:00',
      startDate: '2026-11-01',
      isActive: true,
    },
    {
      _id: 'h-weekdays',
      userId: 'u1',
      title: 'Weekday DSA Warmup',
      category: 'DSA',
      frequency: 'WEEKDAYS',
      daysOfWeek: [1, 2, 3, 4, 5],
      targetDuration: 45,
      preferredTime: '09:00',
      startDate: '2026-11-01',
      isActive: true,
    },
  ];

  // Tomorrow (Monday): both DAILY and WEEKDAYS appear
  const tomorrowProjected = projectRecurringHabitsForDate(
    tomorrowStr,
    todayStr,
    habits,
    []
  );
  assert.equal(tomorrowProjected.length, 2);
  assert.equal(tomorrowProjected[0]._id, 'habit-proj:h-daily:2026-11-16');

  // Next Sunday: only DAILY appears, WEEKDAYS skipped
  const sundayProjected = projectRecurringHabitsForDate(
    nextSundayStr,
    todayStr,
    habits,
    []
  );
  assert.equal(sundayProjected.length, 1);
  assert.equal(sundayProjected[0].title, 'Daily Reading');

  // If explicit override exists for h-daily on tomorrowStr, do not double-project it
  const withOverride = projectRecurringHabitsForDate(
    tomorrowStr,
    todayStr,
    habits,
    [
      {
        _id: 'override-1',
        itemType: 'HABIT_SESSION',
        refId: 'h-daily',
        startTime: buildDayBoundary(tomorrowStr, 10, 0).toISOString(),
        endTime: buildDayBoundary(tomorrowStr, 10, 30).toISOString(),
        status: 'SCHEDULED',
      },
    ]
  );
  assert.equal(withOverride.length, 1);
  assert.equal(withOverride[0].title, 'Weekday DSA Warmup');
});

test('extractTimeRangeFromText parses explicit 12h/24h ranges and selects target range in from-to summaries', () => {
  const r1 = extractTimeRangeFromText(
    'Shorten Graph Traversal study block to 6:00 PM - 6:30 PM',
    '2026-11-16'
  );
  assert.ok(r1);
  assert.equal(r1.start.getHours(), 18);
  assert.equal(r1.start.getMinutes(), 0);
  assert.equal(r1.end.getHours(), 18);
  assert.equal(r1.end.getMinutes(), 30);

  const r2 = extractTimeRangeFromText(
    'Shorten study from 6:00 PM - 7:00 PM to 6:00 PM - 6:30 PM',
    '2026-11-16'
  );
  assert.ok(r2);
  assert.equal(r2.start.getHours(), 18);
  assert.equal(r2.end.getHours(), 18);
  assert.equal(r2.end.getMinutes(), 30);

  const r3 = extractTimeRangeFromText(
    'Schedule gaming 18:30 to 19:30 tomorrow',
    '2026-11-16'
  );
  assert.ok(r3);
  assert.equal(r3.start.getHours(), 18);
  assert.equal(r3.start.getMinutes(), 30);
  assert.equal(r3.end.getHours(), 19);
  assert.equal(r3.end.getMinutes(), 30);
});
