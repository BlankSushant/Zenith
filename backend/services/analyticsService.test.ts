import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHabitStats,
  computeProductivitySummary,
  resolveEffectiveTaskStatus,
  type HabitCompletionInput,
  type HabitInput,
  type TaskActivityInput,
  type TaskInput,
} from './analyticsService';

test('calculateHabitStats computes currentStreak, longestStreak, and completionRate deterministically', () => {
  const habit: HabitInput = {
    _id: 'h1',
    title: 'Daily Reading',
    category: 'Personal',
    frequency: 'DAILY',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    targetDuration: 30,
    startDate: '2026-11-10',
    isActive: true,
  };

  // Scheduled days from Nov 10 to Nov 15 = 6 days (10,11,12,13,14,15)
  // Completed: 10, 11 (streak 2), missed 12, completed 13, 14 (streak 2, today 15 pending)
  const completions: HabitCompletionInput[] = [
    { habitId: 'h1', date: '2026-11-10', durationMinutes: 30 },
    { habitId: 'h1', date: '2026-11-11', durationMinutes: 30 },
    { habitId: 'h1', date: '2026-11-13', durationMinutes: 30 },
    { habitId: 'h1', date: '2026-11-14', durationMinutes: 30 },
  ];

  const stats = calculateHabitStats(habit, completions, '2026-11-15');
  assert.equal(stats.completedToday, false);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.longestStreak, 2);
  assert.equal(stats.completionRate, 67); // 4 / 6 = 66.67 -> 67

  // Completing today increments currentStreak and longestStreak to 3
  const updatedStats = calculateHabitStats(
    habit,
    [...completions, { habitId: 'h1', date: '2026-11-15', durationMinutes: 30 }],
    '2026-11-15'
  );
  assert.equal(updatedStats.completedToday, true);
  assert.equal(updatedStats.currentStreak, 3);
  assert.equal(updatedStats.longestStreak, 3);
  assert.equal(updatedStats.completionRate, 83); // 5 / 6 = 83
});

test('resolveEffectiveTaskStatus distinguishes overdue deadline from pending tasks', () => {
  const now = new Date('2026-11-15T12:00:00.000Z');
  const overdueTask: TaskInput = {
    _id: 't1',
    title: 'Past deadline',
    category: 'Study',
    priority: 'HIGH',
    status: 'PENDING',
    deadline: '2026-11-14T12:00:00.000Z',
    estimatedDuration: 60,
  };
  const futureTask: TaskInput = {
    _id: 't2',
    title: 'Future deadline',
    category: 'Study',
    priority: 'MEDIUM',
    status: 'PENDING',
    deadline: '2026-11-18T12:00:00.000Z',
    estimatedDuration: 60,
  };

  assert.equal(resolveEffectiveTaskStatus(overdueTask, now), 'OVERDUE');
  assert.equal(resolveEffectiveTaskStatus(futureTask, now), 'PENDING');
});

test('computeProductivitySummary aggregates planned vs actual minutes and most missed category', () => {
  const tasks: TaskInput[] = [
    {
      _id: 't1',
      title: 'Done',
      category: 'DBMS',
      priority: 'HIGH',
      status: 'COMPLETED',
      estimatedDuration: 60,
    },
    {
      _id: 't2',
      title: 'Pending',
      category: 'DSA',
      priority: 'HIGH',
      status: 'PENDING',
      estimatedDuration: 90,
    },
  ];

  const activities: TaskActivityInput[] = [
    {
      title: 'DSA A',
      category: 'DSA',
      plannedMinutes: 120,
      actualMinutes: 0,
      outcome: 'MISSED',
      date: '2026-11-13',
    },
    {
      title: 'DSA B',
      category: 'DSA',
      plannedMinutes: 120,
      actualMinutes: 0,
      outcome: 'MISSED',
      date: '2026-11-14',
    },
    {
      title: 'DBMS A',
      category: 'DBMS',
      plannedMinutes: 60,
      actualMinutes: 50,
      outcome: 'COMPLETED',
      date: '2026-11-15',
    },
  ];

  const summary = computeProductivitySummary(
    tasks,
    activities,
    [],
    '2026-11-15',
    14
  );

  assert.equal(summary.plannedSessions, 3);
  assert.equal(summary.completedSessions, 1);
  assert.equal(summary.missedSessions, 2);
  assert.equal(summary.plannedMinutes, 300);
  assert.equal(summary.actualCompletedMinutes, 50);
  assert.equal(summary.avgPlannedSessionMinutes, 100);
  assert.equal(summary.avgCompletedSessionMinutes, 50);
  assert.equal(summary.mostMissedCategory, 'DSA');
});
