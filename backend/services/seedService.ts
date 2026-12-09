import bcrypt from 'bcryptjs';
import { dbStore } from './dbStore';
import { formatDateKey, sanitizeScheduleTitle } from './schedulingEngine';

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function atTime(base: Date, hour: number, minute = 0): Date {
  const d = new Date(base);
  d.setHours(hour, minute, 0, 0);
  return d;
}

let seedInFlight: Promise<void> | null = null;

export const DEMO_USER_EMAIL = 'sushant@zenith.edu';
export const DEMO_USER_NAME = 'Sushant';

export async function ensureDemoUserAndSeed(): Promise<void> {
  if (seedInFlight) {
    await seedInFlight;
    return;
  }

  seedInFlight = (async () => {
    let demoUser = await dbStore.findOne<{
      _id: string;
      name: string;
      email: string;
      isDemo?: boolean;
    }>('users', {
      email: DEMO_USER_EMAIL,
    });

    if (!demoUser) {
      const legacyDemo = await dbStore.findOne<{
        _id: string;
        name: string;
        email: string;
        isDemo?: boolean;
      }>('users', {
        email: 'alex@zenith.edu',
      });

      if (legacyDemo) {
        demoUser =
          (await dbStore.updateById<{
            _id: string;
            name: string;
            email: string;
            isDemo?: boolean;
          }>('users', legacyDemo._id, {
            name: DEMO_USER_NAME,
            email: DEMO_USER_EMAIL,
            isDemo: true,
          })) || legacyDemo;
      }
    }

    if (!demoUser) {
      const passwordHash = await bcrypt.hash('demo1234', 10);
      demoUser = await dbStore.create<{
        _id: string;
        name: string;
        email: string;
        isDemo?: boolean;
      }>('users', {
        name: DEMO_USER_NAME,
        email: DEMO_USER_EMAIL,
        passwordHash,
        dailyFocusCapacityMinutes: 420,
        isDemo: true,
      });
      await seedWorkspaceForUser(demoUser._id);
      return;
    }

    if (demoUser.name !== DEMO_USER_NAME) {
      await dbStore.updateById('users', demoUser._id, {
        name: DEMO_USER_NAME,
        isDemo: true,
      });
    }

    const [taskCount, activityCount, reminderCount, conversationCount] =
      await Promise.all([
        dbStore.count('tasks', { userId: demoUser._id }),
        dbStore.count('taskActivities', { userId: demoUser._id }),
        dbStore.count('reminders', { userId: demoUser._id }),
        dbStore.count('conversations', { userId: demoUser._id }),
      ]);

    if (taskCount === 0) {
      await seedWorkspaceForUser(demoUser._id);
      return;
    }

    if (activityCount === 0) {
      await seedDemoActivities(demoUser._id);
    }
    if (reminderCount === 0) {
      await seedDemoReminders(demoUser._id);
    }
    if (conversationCount === 0) {
      await seedDemoConversation(demoUser._id);
    } else {
      const existingMsgs = await dbStore.find<{
        _id: string;
        role: string;
        content: string;
      }>('messages', { userId: demoUser._id });
      for (const m of existingMsgs) {
        if (m.role === 'ASSISTANT' && m.content.includes('Welcome back, Alex.')) {
          await dbStore.updateById('messages', m._id, {
            content: m.content.replace('Welcome back, Alex.', 'Welcome back, Sushant.'),
          });
        }
      }
    }

    // Clean up any legacy AI-stuffed scheduleItem titles (embedded IDs / inline metadata)
    const [demoItems, demoTasks] = await Promise.all([
      dbStore.find<{
        _id: string;
        title: string;
        category?: string;
        refId?: string | null;
        notes?: string;
      }>('scheduleItems', { userId: demoUser._id }),
      dbStore.find<{ _id: string; title: string; category?: string }>('tasks', {
        userId: demoUser._id,
      }),
    ]);

    for (const item of demoItems) {
      const cleanTitle = sanitizeScheduleTitle(item.title, item.title);
      if (cleanTitle !== item.title) {
        const matchedTask = demoTasks.find(
          (t) =>
            t.title.toLowerCase() === cleanTitle.toLowerCase() ||
            item.title.includes(String(t._id))
        );
        const extractedNoteMatch = item.title.match(
          /:\s*([^;]+?)(?:;\s*id\b|$)/i
        );
        const extractedNote = extractedNoteMatch
          ? extractedNoteMatch[1].trim()
          : item.notes || '';
        const formattedNote = extractedNote
          ? extractedNote.charAt(0).toUpperCase() + extractedNote.slice(1)
          : '';
        await dbStore.updateById('scheduleItems', item._id, {
          title: cleanTitle,
          category: matchedTask?.category || item.category || 'Math',
          refId: matchedTask?._id || item.refId || null,
          notes: formattedNote,
        });
      }
    }
  })();

  try {
    await seedInFlight;
  } finally {
    seedInFlight = null;
  }
}

export async function seedWorkspaceForUser(userId: string): Promise<void> {
  const now = new Date();
  const todayStr = formatDateKey(now);
  const tomorrow = addDays(now, 1);
  const tomorrowStr = formatDateKey(tomorrow);

  // Tasks
  const dsaTask = await dbStore.create<{ _id: string }>('tasks', {
    userId,
    title: 'Solve 4 Graph Traversal Problems (BFS/DFS)',
    description: 'Focus on topological sort and shortest path edge cases.',
    category: 'DSA',
    priority: 'HIGH',
    status: 'PENDING',
    deadline: atTime(addDays(now, 2), 21, 0),
    estimatedDuration: 90,
  });

  const dbmsTask = await dbStore.create<{ _id: string }>('tasks', {
    userId,
    title: 'Finish DBMS Normalization Lab Report',
    description: 'Complete BCNF decomposition proofs and ER schema export.',
    category: 'DBMS',
    priority: 'HIGH',
    status: 'PENDING',
    deadline: atTime(addDays(now, 1), 18, 0),
    estimatedDuration: 120,
  });

  await dbStore.create('tasks', {
    userId,
    title: 'Read Operating Systems Chapter 6 (Deadlocks)',
    description: 'Summarize Banker algorithm notes for seminar.',
    category: 'Study',
    priority: 'MEDIUM',
    status: 'PENDING',
    deadline: atTime(addDays(now, 4), 20, 0),
    estimatedDuration: 60,
  });

  await dbStore.create('tasks', {
    userId,
    title: 'Submit Linear Algebra Problem Set 4',
    description: 'Eigenvalue proofs — deadline passed yesterday.',
    category: 'Math',
    priority: 'HIGH',
    status: 'PENDING',
    deadline: atTime(addDays(now, -1), 17, 0),
    estimatedDuration: 75,
  });

  await dbStore.create('tasks', {
    userId,
    title: 'Refactor REST API Validation Schemas',
    description: 'Completed Zod schema definitions for user endpoints.',
    category: 'Project',
    priority: 'MEDIUM',
    status: 'COMPLETED',
    deadline: atTime(addDays(now, -2), 18, 0),
    estimatedDuration: 60,
    completedAt: atTime(addDays(now, -2), 16, 30),
  });

  // Habits + Completion history
  const habitStart = formatDateKey(addDays(now, -13));
  const exerciseHabit = await dbStore.create<{ _id: string }>('habits', {
    userId,
    title: 'Evening Mobility & Strength',
    description: '30 minutes bodyweight + stretching away from desk.',
    category: 'Health',
    frequency: 'DAILY',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    targetDuration: 30,
    preferredTime: '20:30',
    startDate: habitStart,
    isActive: true,
  });

  const japaneseHabit = await dbStore.create<{ _id: string }>('habits', {
    userId,
    title: 'Japanese Kanji & Listening',
    description: 'Anki review + 15m NHK Easy audio.',
    category: 'Language',
    frequency: 'WEEKDAYS',
    daysOfWeek: [1, 2, 3, 4, 5],
    targetDuration: 25,
    preferredTime: '08:00',
    startDate: habitStart,
    isActive: true,
  });

  const dsaHabit = await dbStore.create<{ _id: string }>('habits', {
    userId,
    title: 'Daily DSA Warmup',
    description: 'One timed medium problem before heavy coursework.',
    category: 'DSA',
    frequency: 'CUSTOM_DAYS',
    daysOfWeek: [1, 2, 3, 4, 5, 6],
    targetDuration: 45,
    preferredTime: '18:00',
    startDate: habitStart,
    isActive: true,
  });

  for (let offset = -10; offset <= -1; offset += 1) {
    const dStr = formatDateKey(addDays(now, offset));
    if (offset !== -4) {
      await dbStore.create('habitCompletions', {
        userId,
        habitId: exerciseHabit._id,
        date: dStr,
        durationMinutes: 30,
      });
    }
    const day = addDays(now, offset).getDay();
    if (day >= 1 && day <= 5 && offset !== -6) {
      await dbStore.create('habitCompletions', {
        userId,
        habitId: japaneseHabit._id,
        date: dStr,
        durationMinutes: 25,
      });
    }
    if (day >= 1 && day <= 6 && offset % 3 !== 0) {
      await dbStore.create('habitCompletions', {
        userId,
        habitId: dsaHabit._id,
        date: dStr,
        durationMinutes: 45,
      });
    }
  }

  // Events & Schedule Items for Today and Tomorrow
  const morningLecture = await dbStore.create<{ _id: string }>('events', {
    userId,
    title: 'Computer Networks Lecture',
    description: 'Room 304 — TCP congestion control',
    category: 'College',
    startTime: atTime(now, 9, 30),
    endTime: atTime(now, 11, 0),
    location: 'Hall B-304',
  });

  await dbStore.create('scheduleItems', {
    userId,
    title: 'Computer Networks Lecture',
    itemType: 'EVENT',
    refId: morningLecture._id,
    category: 'College',
    date: todayStr,
    startTime: atTime(now, 9, 30),
    endTime: atTime(now, 11, 0),
    plannedDuration: 90,
    status: 'SCHEDULED',
  });

  await dbStore.create('scheduleItems', {
    userId,
    title: 'Finish DBMS Normalization Lab Report',
    itemType: 'TASK_SESSION',
    refId: dbmsTask._id,
    category: 'DBMS',
    date: todayStr,
    startTime: atTime(now, 14, 0),
    endTime: atTime(now, 16, 0),
    plannedDuration: 120,
    status: 'SCHEDULED',
  });

  await dbStore.create('scheduleItems', {
    userId,
    title: 'Solve 4 Graph Traversal Problems (BFS/DFS)',
    itemType: 'TASK_SESSION',
    refId: dsaTask._id,
    category: 'DSA',
    date: todayStr,
    startTime: atTime(now, 18, 0),
    endTime: atTime(now, 19, 30),
    plannedDuration: 90,
    status: 'SCHEDULED',
  });

  await dbStore.create('scheduleItems', {
    userId,
    title: 'Evening Mobility & Strength',
    itemType: 'HABIT_SESSION',
    refId: exerciseHabit._id,
    category: 'Health',
    date: todayStr,
    startTime: atTime(now, 20, 30),
    endTime: atTime(now, 21, 0),
    plannedDuration: 30,
    status: 'SCHEDULED',
  });

  const studyGroup = await dbStore.create<{ _id: string }>('events', {
    userId,
    title: 'Capstone Sync with Team',
    description: 'Sprint review and API contract check.',
    category: 'Meeting',
    startTime: atTime(tomorrow, 16, 0),
    endTime: atTime(tomorrow, 17, 30),
    location: 'Library Study Room 2',
  });

  await dbStore.create('scheduleItems', {
    userId,
    title: 'Capstone Sync with Team',
    itemType: 'EVENT',
    refId: studyGroup._id,
    category: 'Meeting',
    date: tomorrowStr,
    startTime: atTime(tomorrow, 16, 0),
    endTime: atTime(tomorrow, 17, 30),
    plannedDuration: 90,
    status: 'SCHEDULED',
  });

  await seedDemoActivities(userId);
  await seedDemoReminders(userId);
  await seedDemoConversation(userId);
}

async function seedDemoActivities(userId: string): Promise<void> {
  const now = new Date();
  // Historical TaskActivity (Planned vs Actual over last 6 days)
  const historyRows: Array<{
    offset: number;
    title: string;
    category: string;
    plannedMinutes: number;
    actualMinutes: number;
    outcome: 'COMPLETED' | 'MISSED' | 'POSTPONED';
  }> = [
    {
      offset: -6,
      title: 'Dynamic Programming Practice',
      category: 'DSA',
      plannedMinutes: 120,
      actualMinutes: 0,
      outcome: 'MISSED',
    },
    {
      offset: -6,
      title: 'SQL Indexing Notes',
      category: 'DBMS',
      plannedMinutes: 60,
      actualMinutes: 55,
      outcome: 'COMPLETED',
    },
    {
      offset: -5,
      title: 'Tree & Trie Revision',
      category: 'DSA',
      plannedMinutes: 120,
      actualMinutes: 65,
      outcome: 'COMPLETED',
    },
    {
      offset: -4,
      title: 'OS Virtual Memory Lab',
      category: 'Study',
      plannedMinutes: 90,
      actualMinutes: 75,
      outcome: 'COMPLETED',
    },
    {
      offset: -4,
      title: 'Graph Algorithms Marathon',
      category: 'DSA',
      plannedMinutes: 150,
      actualMinutes: 0,
      outcome: 'MISSED',
    },
    {
      offset: -3,
      title: 'DBMS Transaction Isolation',
      category: 'DBMS',
      plannedMinutes: 90,
      actualMinutes: 80,
      outcome: 'COMPLETED',
    },
    {
      offset: -3,
      title: 'Backtracking Set',
      category: 'DSA',
      plannedMinutes: 120,
      actualMinutes: 0,
      outcome: 'POSTPONED',
    },
    {
      offset: -2,
      title: 'REST API Validation Schemas',
      category: 'Project',
      plannedMinutes: 60,
      actualMinutes: 60,
      outcome: 'COMPLETED',
    },
    {
      offset: -1,
      title: 'Greedy & Intervals Review',
      category: 'DSA',
      plannedMinutes: 90,
      actualMinutes: 60,
      outcome: 'COMPLETED',
    },
    {
      offset: -1,
      title: 'Linear Algebra Set 4',
      category: 'Math',
      plannedMinutes: 120,
      actualMinutes: 0,
      outcome: 'POSTPONED',
    },
  ];

  for (const row of historyRows) {
    await dbStore.create('taskActivities', {
      userId,
      title: row.title,
      category: row.category,
      plannedMinutes: row.plannedMinutes,
      actualMinutes: row.actualMinutes,
      outcome: row.outcome,
      date: formatDateKey(addDays(now, row.offset)),
    });
  }
}

async function seedDemoReminders(userId: string): Promise<void> {
  const now = new Date();
  const tomorrow = addDays(now, 1);

  await dbStore.create('reminders', {
    userId,
    title: 'Call Mom after evening mobility session',
    notes: 'Check in about weekend travel.',
    remindAt: atTime(now, 21, 15),
    status: 'PENDING',
  });

  await dbStore.create('reminders', {
    userId,
    title: 'Upload DBMS Lab PDF before 6 PM',
    notes: 'Verify ER diagram export is legible.',
    remindAt: atTime(tomorrow, 17, 15),
    status: 'PENDING',
  });
}

async function seedDemoConversation(userId: string): Promise<void> {
  const conv = await dbStore.create<{ _id: string }>('conversations', {
    userId,
    title: 'Weekly Focus & Pacing',
  });

  await dbStore.create('messages', {
    userId,
    conversationId: conv._id,
    role: 'ASSISTANT',
    responseType: 'coaching',
    intent: 'COACHING',
    content:
      'Welcome back, Sushant. Looking at your last 14 days, you complete 60–75 minute blocks consistently, while 2-hour DSA blocks have been your most frequently missed sessions. Ask or speak to me to plan your evening, find free time, or rebalance your schedule whenever you are ready.',
    actions: [],
  });
}
