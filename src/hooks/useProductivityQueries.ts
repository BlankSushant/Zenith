import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/src/lib/api';
import type {
  AiConversation,
  AiMessage,
  CalendarEvent,
  DayAvailability,
  Habit,
  ProductivitySummary,
  Reminder,
  ScheduleItem,
  Task,
} from '@/src/types';

export function useTasksQuery() {
  return useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const data = await apiRequest<{ tasks: Task[] }>('/api/tasks');
      return data.tasks;
    },
  });
}

export function useTaskMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['tasks'] });
    void qc.invalidateQueries({ queryKey: ['analytics'] });
  };

  const createTask = useMutation({
    mutationFn: (payload: {
      title: string;
      description?: string;
      category?: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
      deadline?: string | null;
      estimatedDuration?: number;
    }) =>
      apiRequest<{ task: Task }>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const updateTask = useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Record<string, unknown>) =>
      apiRequest<{ task: Task }>(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const completeTask = useMutation({
    mutationFn: ({ id, actualMinutes }: { id: string; actualMinutes?: number }) =>
      apiRequest<{ task: Task }>(`/api/tasks/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ actualMinutes }),
      }),
    onSuccess: invalidate,
  });

  const deleteTask = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/tasks/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  return { createTask, updateTask, completeTask, deleteTask };
}

export function useHabitsQuery() {
  return useQuery({
    queryKey: ['habits'],
    queryFn: async () => {
      const data = await apiRequest<{ habits: Habit[] }>('/api/habits');
      return data.habits;
    },
  });
}

export function useHabitMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['habits'] });
    void qc.invalidateQueries({ queryKey: ['analytics'] });
  };

  const createHabit = useMutation({
    mutationFn: (payload: {
      title: string;
      description?: string;
      category?: string;
      frequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM_DAYS';
      daysOfWeek?: number[];
      targetDuration: number;
      preferredTime?: string;
    }) =>
      apiRequest<{ habit: Habit }>('/api/habits', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const toggleHabitComplete = useMutation({
    mutationFn: ({ id, date }: { id: string; date?: string }) =>
      apiRequest<{ completed: boolean; habit: Habit }>(
        `/api/habits/${id}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({ date }),
        }
      ),
    onSuccess: invalidate,
  });

  const deleteHabit = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/habits/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  return { createHabit, toggleHabitComplete, deleteHabit };
}

export function useScheduleQuery(dateStr: string) {
  return useQuery({
    queryKey: ['schedule', dateStr],
    queryFn: async () => {
      return apiRequest<{
        date: string;
        items: ScheduleItem[];
        availability: DayAvailability;
      }>(`/api/schedule?date=${encodeURIComponent(dateStr)}`);
    },
  });
}

export function useEventsQuery() {
  return useQuery({
    queryKey: ['events'],
    queryFn: async () => {
      const data = await apiRequest<{ events: CalendarEvent[] }>('/api/events');
      return data.events;
    },
  });
}

export function useScheduleMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['schedule'] });
    void qc.invalidateQueries({ queryKey: ['events'] });
    void qc.invalidateQueries({ queryKey: ['analytics'] });
  };

  const createScheduleItem = useMutation({
    mutationFn: (payload: {
      title: string;
      itemType: 'TASK_SESSION' | 'HABIT_SESSION' | 'EVENT';
      refId?: string | null;
      category?: string;
      notes?: string;
      startTime: string;
      endTime: string;
    }) =>
      apiRequest<{ item: ScheduleItem }>('/api/schedule', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const updateScheduleItem = useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Record<string, unknown>) =>
      apiRequest<{ item: ScheduleItem }>(`/api/schedule/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const deleteScheduleItem = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/schedule/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  const createEvent = useMutation({
    mutationFn: (payload: {
      title: string;
      description?: string;
      category?: string;
      startTime: string;
      endTime: string;
      location?: string;
    }) =>
      apiRequest<{ event: CalendarEvent }>('/api/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const deleteEvent = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/events/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  return {
    createScheduleItem,
    updateScheduleItem,
    deleteScheduleItem,
    createEvent,
    deleteEvent,
  };
}

export function useRemindersQuery() {
  return useQuery({
    queryKey: ['reminders'],
    queryFn: async () => {
      const data = await apiRequest<{ reminders: Reminder[] }>('/api/reminders');
      return data.reminders;
    },
  });
}

export function useReminderMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['reminders'] });
  };

  const createReminder = useMutation({
    mutationFn: (payload: {
      title: string;
      notes?: string;
      remindAt: string;
    }) =>
      apiRequest<{ reminder: Reminder }>('/api/reminders', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const updateReminder = useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Record<string, unknown>) =>
      apiRequest<{ reminder: Reminder }>(`/api/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const deleteReminder = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/reminders/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  return { createReminder, updateReminder, deleteReminder };
}

export function useAnalyticsSummaryQuery() {
  return useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: () =>
      apiRequest<{ summary: ProductivitySummary; habits: Habit[] }>(
        '/api/analytics/summary'
      ),
  });
}

export function useAiConversationsQuery() {
  return useQuery({
    queryKey: ['ai', 'conversations'],
    queryFn: async () => {
      const data = await apiRequest<{ conversations: AiConversation[] }>(
        '/api/ai/conversations'
      );
      return data.conversations;
    },
  });
}

export function useAiMessagesQuery(conversationId: string | null) {
  return useQuery({
    queryKey: ['ai', 'messages', conversationId],
    enabled: Boolean(conversationId),
    queryFn: async () => {
      const data = await apiRequest<{
        conversation: AiConversation;
        messages: AiMessage[];
      }>(`/api/ai/conversations/${conversationId}`);
      return data.messages;
    },
  });
}

export function useAiMutations() {
  const qc = useQueryClient();

  const sendMessage = useMutation({
    mutationFn: (payload: { message: string; conversationId?: string }) =>
      apiRequest<{
        conversationId: string;
        userMessage: AiMessage;
        assistantMessage: AiMessage;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['ai', 'conversations'] });
      void qc.invalidateQueries({
        queryKey: ['ai', 'messages', data.conversationId],
      });
    },
  });

  const sendVoice = useMutation({
    mutationFn: (payload: {
      audioBase64?: string;
      mimeType?: string;
      transcript?: string;
      conversationId?: string;
    }) =>
      apiRequest<{
        conversationId: string;
        transcript: string;
        userMessage: AiMessage;
        assistantMessage: AiMessage;
      }>('/api/ai/voice', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['ai', 'conversations'] });
      void qc.invalidateQueries({
        queryKey: ['ai', 'messages', data.conversationId],
      });
    },
  });

  const createConversation = useMutation({
    mutationFn: (title?: string) =>
      apiRequest<{ conversation: AiConversation }>('/api/ai/conversations', {
        method: 'POST',
        body: JSON.stringify({ title }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    },
  });

  const applyAction = useMutation({
    mutationFn: (payload: {
      messageId: string;
      actionId: string;
      dismiss?: boolean;
    }) =>
      apiRequest<{ applied?: boolean; dismissed?: boolean; message: AiMessage }>(
        '/api/ai/apply-action',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ai', 'messages'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['schedule'] });
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: ['reminders'] });
      void qc.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const applyAllActions = useMutation({
    mutationFn: (payload: { messageId: string }) =>
      apiRequest<{
        appliedCount: number;
        errors: string[];
        message: AiMessage;
      }>('/api/ai/apply-actions-batch', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ai', 'messages'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['schedule'] });
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: ['reminders'] });
      void qc.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  return {
    sendMessage,
    sendVoice,
    createConversation,
    applyAction,
    applyAllActions,
  };
}
