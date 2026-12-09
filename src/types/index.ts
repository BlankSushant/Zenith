export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskStatus = 'PENDING' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';

export interface Task {
  _id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string | null;
  estimatedDuration: number;
  completedAt: string | null;
  createdAt: string;
}

export type HabitFrequency = 'DAILY' | 'WEEKDAYS' | 'CUSTOM_DAYS';

export interface HabitStats {
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
  completedToday: boolean;
  totalCompletions: number;
  recent7Days: Array<{
    date: string;
    completed: boolean;
    scheduled: boolean;
  }>;
}

export interface Habit {
  _id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  frequency: HabitFrequency;
  daysOfWeek: number[];
  targetDuration: number;
  preferredTime: string;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  stats: HabitStats;
}

export interface CalendarEvent {
  _id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  startTime: string;
  endTime: string;
  location: string;
}

export type ScheduleItemType = 'TASK_SESSION' | 'HABIT_SESSION' | 'EVENT';
export type ScheduleItemStatus =
  | 'SCHEDULED'
  | 'COMPLETED'
  | 'MISSED'
  | 'POSTPONED';

export interface ScheduleItem {
  _id: string;
  userId: string;
  title: string;
  itemType: ScheduleItemType;
  refId?: string | null;
  category: string;
  notes?: string;
  date: string;
  startTime: string;
  endTime: string;
  plannedDuration: number;
  actualDuration?: number | null;
  status: ScheduleItemStatus;
  isRescheduled?: boolean;
  previousStartTime?: string | null;
  previousEndTime?: string | null;
  previousDate?: string | null;
  rescheduledAt?: string | null;
  priority?: TaskPriority | null;
  isOverdue?: boolean;
  taskDeadline?: string | null;
  isRecurringHabit?: boolean;
  habitFrequency?: HabitFrequency | null;
}

export interface FreeSlot {
  startTime: string;
  endTime: string;
  durationMinutes: number;
  label: string;
}

export interface DayAvailability {
  date: string;
  dayStart: string;
  dayEnd: string;
  busyBlocks: Array<{
    id: string;
    title: string;
    kind: ScheduleItemType;
    category?: string;
    startTime: string;
    endTime: string;
    status?: string;
  }>;
  freeSlots: FreeSlot[];
  totalBusyMinutes: number;
  totalFreeMinutes: number;
  isOverscheduled: boolean;
  overscheduledReason: string | null;
}

export interface Reminder {
  _id: string;
  userId: string;
  title: string;
  notes: string;
  remindAt: string;
  status: 'PENDING' | 'DONE' | 'DISMISSED';
}

export interface ProductivitySummary {
  windowDays: number;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  taskCompletionRate: number;
  plannedSessions: number;
  completedSessions: number;
  missedSessions: number;
  postponedSessions: number;
  sessionCompletionRate: number;
  plannedMinutes: number;
  actualCompletedMinutes: number;
  avgPlannedSessionMinutes: number;
  avgCompletedSessionMinutes: number;
  mostMissedCategory: string | null;
  mostPostponedCategory: string | null;
  avgHabitCompletionRate: number;
  topHabitStreak: number;
  dailyTrends: Array<{
    date: string;
    label: string;
    plannedMinutes: number;
    actualMinutes: number;
    completedCount: number;
    missedCount: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    plannedMinutes: number;
    actualMinutes: number;
    completed: number;
    missed: number;
  }>;
}

export interface ProposedAiAction {
  actionId: string;
  action:
    | 'CREATE_TASK'
    | 'CREATE_TASKS_BATCH'
    | 'CREATE_EVENT'
    | 'CREATE_SCHEDULE_ITEM'
    | 'RESCHEDULE_ITEM'
    | 'CREATE_REMINDER';
  requiresConfirmation: boolean;
  summary: string;
  applied: boolean;
  dismissed: boolean;
  data: Record<string, unknown>;
}

export interface AiConversation {
  _id: string;
  title: string;
  updatedAt: string;
}

export interface AiMessage {
  _id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  responseType: string;
  intent: string;
  actions: ProposedAiAction[];
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  dailyFocusCapacityMinutes: number;
  isDemo?: boolean;
}
