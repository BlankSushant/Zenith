import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useScheduleMutations,
  useScheduleQuery,
  useTasksQuery,
} from '@/src/hooks/useProductivityQueries';
import type { FreeSlot, ScheduleItem, Task } from '@/src/types';
import {
  formatDateShort,
  formatDuration,
  formatTimeShort,
  toLocalDateKey,
} from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/src/components/ui/select';

const blockFormSchema = z.object({
  title: z.string().min(1, 'Title is required').max(160),
  itemType: z.enum(['TASK_SESSION', 'EVENT', 'HABIT_SESSION']),
  category: z.string().min(1).max(60),
  notes: z.string().max(400).optional(),
  startTimeStr: z.string().min(1, 'Start time required'),
  endTimeStr: z.string().min(1, 'End time required'),
  refId: z.string().optional(),
});

type BlockFormValues = z.infer<typeof blockFormSchema>;

const TYPE_HINTS: Record<BlockFormValues['itemType'], string> = {
  EVENT:
    'Event / Commitment: Fixed-time classes, meetings, or social plans that lock this window on your calendar.',
  TASK_SESSION:
    'Task Focus Session: Dedicated work block tied to a task; logging Complete or Missed updates planned vs actual metrics.',
  HABIT_SESSION:
    'Habit Session: Individual habit block for this day. Recurring habits also carry forward automatically onto future dates.',
};

interface SchedulePageProps {
  preselectedTask?: Task | null;
  onClearPreselectedTask?: () => void;
}

function toHHMM(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '19:00';
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function combineDateAndTime(dateKey: string, hhmm: string): string | null {
  const safeDateKey = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : toLocalDateKey(new Date());
  const timeMatch = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!timeMatch) return null;
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const [y, m, d] = safeDateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh, mm, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

function getBlockBoxStyles(item: ScheduleItem): string {
  if (item.status === 'COMPLETED') {
    return 'border-l-emerald-500 bg-emerald-50/25';
  }
  if (item.status === 'MISSED') {
    return 'border-l-red-500 bg-red-50/25';
  }
  if (item.isOverdue) {
    return 'border-l-rose-500 bg-rose-50/25';
  }
  if (item.isRescheduled) {
    return 'border-l-sky-500 bg-sky-50/25';
  }
  if (item.itemType === 'HABIT_SESSION') {
    return 'border-l-teal-500 bg-teal-50/20';
  }
  return 'border-l-zinc-900 bg-white';
}

function getPriorityBadgeStyles(priority: 'LOW' | 'MEDIUM' | 'HIGH'): string {
  if (priority === 'HIGH') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  if (priority === 'MEDIUM') {
    return 'border-slate-200 bg-slate-50 text-slate-700';
  }
  return 'border-zinc-200 bg-zinc-50 text-zinc-600';
}

export function SchedulePage({
  preselectedTask,
  onClearPreselectedTask,
}: SchedulePageProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    toLocalDateKey(new Date())
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduleItem | null>(
    null
  );
  const [rescheduleDate, setRescheduleDate] = useState<string>(selectedDate);
  const [rescheduleStart, setRescheduleStart] = useState<string>('19:00');
  const [rescheduleEnd, setRescheduleEnd] = useState<string>('20:00');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const { data, isLoading } = useScheduleQuery(selectedDate);
  const { data: tasks = [] } = useTasksQuery();
  const {
    createScheduleItem,
    createEvent,
    updateScheduleItem,
    deleteScheduleItem,
  } = useScheduleMutations();

  const form = useForm<BlockFormValues>({
    resolver: zodResolver(blockFormSchema),
    defaultValues: {
      title: '',
      itemType: 'TASK_SESSION',
      category: 'Study',
      notes: '',
      startTimeStr: '19:00',
      endTimeStr: '20:00',
      refId: '',
    },
  });

  useEffect(() => {
    if (preselectedTask) {
      const free = data?.availability?.freeSlots?.[0];
      const start = free ? toHHMM(free.startTime) : '19:30';
      const startIso =
        combineDateAndTime(selectedDate, start) || new Date().toISOString();
      const startDate = new Date(startIso);
      const endDate = new Date(
        startDate.getTime() + (preselectedTask.estimatedDuration || 60) * 60000
      );
      form.reset({
        title: preselectedTask.title,
        itemType: 'TASK_SESSION',
        category: preselectedTask.category || 'Study',
        notes: preselectedTask.description || '',
        startTimeStr: start,
        endTimeStr: toHHMM(endDate),
        refId: preselectedTask._id,
      });
      setConflictMessage(null);
      setDialogOpen(true);
      onClearPreselectedTask?.();
    }
  }, [preselectedTask, data, selectedDate, form, onClearPreselectedTask]);

  function shiftDate(days: number) {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    setSelectedDate(toLocalDateKey(dt));
  }

  function openNewDialog(slot?: FreeSlot) {
    setConflictMessage(null);
    if (slot) {
      const sDate = new Date(slot.startTime);
      const maxEnd = new Date(
        Math.min(
          new Date(slot.endTime).getTime(),
          sDate.getTime() + 60 * 60000
        )
      );
      form.reset({
        title: '',
        itemType: 'TASK_SESSION',
        category: 'Study',
        notes: '',
        startTimeStr: toHHMM(sDate),
        endTimeStr: toHHMM(maxEnd),
        refId: '',
      });
    } else {
      form.reset({
        title: '',
        itemType: 'EVENT',
        category: 'Commitment',
        notes: '',
        startTimeStr: '19:30',
        endTimeStr: '20:30',
        refId: '',
      });
    }
    setDialogOpen(true);
  }

  function openRescheduleDialog(item: ScheduleItem) {
    setRescheduleTarget(item);
    setRescheduleDate(item.date || selectedDate);
    setRescheduleStart(toHHMM(item.startTime));
    setRescheduleEnd(toHHMM(item.endTime));
    setRescheduleError(null);
  }

  async function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setRescheduleError(null);

    const startIso = combineDateAndTime(rescheduleDate, rescheduleStart);
    const endIso = combineDateAndTime(rescheduleDate, rescheduleEnd);
    if (!startIso || !endIso) {
      setRescheduleError('Please enter valid start and end times (HH:MM).');
      return;
    }
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setRescheduleError('End time must be after start time.');
      return;
    }

    try {
      await updateScheduleItem.mutateAsync({
        id: rescheduleTarget._id,
        startTime: startIso,
        endTime: endIso,
        status: 'SCHEDULED',
      });
      toast.success(`Rescheduled "${rescheduleTarget.title}"`);
      setSelectedDate(rescheduleDate);
      setRescheduleTarget(null);
    } catch (err) {
      setRescheduleError((err as Error).message || 'Time slot conflict');
    }
  }

  async function onSubmit(values: BlockFormValues) {
    setConflictMessage(null);
    const startIso = combineDateAndTime(selectedDate, values.startTimeStr);
    const endIso = combineDateAndTime(selectedDate, values.endTimeStr);
    if (!startIso || !endIso) {
      setConflictMessage('Please enter valid start and end times (HH:MM).');
      return;
    }
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setConflictMessage('End time must be after start time.');
      return;
    }

    try {
      if (values.itemType === 'EVENT') {
        await createEvent.mutateAsync({
          title: values.title.trim(),
          category: values.category.trim(),
          description: values.notes?.trim() || '',
          startTime: startIso,
          endTime: endIso,
        });
      } else {
        await createScheduleItem.mutateAsync({
          title: values.title.trim(),
          itemType: values.itemType,
          refId: values.refId || null,
          category: values.category.trim(),
          notes: values.notes?.trim() || '',
          startTime: startIso,
          endTime: endIso,
        });
      }
      toast.success('Added to schedule');
      setDialogOpen(false);
    } catch (err) {
      const msg = (err as Error).message || 'Time slot conflict';
      setConflictMessage(msg);
    }
  }

  const availability = data?.availability;
  const items = data?.items || [];
  const pendingTasks = tasks.filter(
    (t) => t.status === 'PENDING' || t.status === 'OVERDUE'
  );
  const selectedBlockType = form.watch('itemType');

  return (
    <div className="space-y-6">
      {/* Date Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Previous day"
            onClick={() => shiftDate(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                setSelectedDate(e.target.value);
              }
            }}
            aria-label="Schedule date"
            className="w-44 font-mono tabular-nums"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Next day"
            onClick={() => shiftDate(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSelectedDate(toLocalDateKey(new Date()))}
          >
            Today
          </Button>
        </div>

        <Button type="button" onClick={() => openNewDialog()}>
          <Plus className="h-4 w-4" />
          <span>Add Block / Event</span>
        </Button>
      </div>

      {availability?.isOverscheduled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-6 py-4 text-sm text-amber-900">
          Over-scheduled warning: {availability.overscheduledReason}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Timeline (7 cols) */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Committed Schedule</CardTitle>
            <p className="text-xs text-zinc-500">
              {availability
                ? `${formatDuration(availability.totalBusyMinutes)} committed · ${formatDuration(availability.totalFreeMinutes)} open`
                : 'Loading timeline…'}
            </p>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-xl bg-zinc-100 animate-pulse"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-zinc-500">
                  Your schedule for {selectedDate} is completely open.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openNewDialog()}
                >
                  Schedule a Session
                </Button>
              </div>
            ) : (
              <ul className="space-y-3">
                {items.map((item) => {
                  const typeLabel =
                    item.itemType === 'EVENT'
                      ? 'Event'
                      : item.itemType === 'HABIT_SESSION'
                        ? item.habitFrequency === 'DAILY'
                          ? 'Daily Habit'
                          : 'Habit Session'
                        : 'Task Session';

                  return (
                    <li
                      key={item._id}
                      className={`rounded-xl border border-zinc-200 border-l-4 ${getBlockBoxStyles(
                        item
                      )} p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors`}
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        {/* Active timing + faded strikethrough previous timing */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-xs font-mono tabular-nums font-medium text-zinc-800 whitespace-nowrap">
                            {formatTimeShort(item.startTime)} –{' '}
                            {formatTimeShort(item.endTime)}
                          </span>
                          {item.isRescheduled &&
                            item.previousStartTime &&
                            item.previousEndTime && (
                              <>
                                <span
                                  aria-label="Previous scheduled time"
                                  className="text-xs font-mono tabular-nums line-through opacity-45 text-zinc-500 whitespace-nowrap"
                                >
                                  {formatTimeShort(item.previousStartTime)} –{' '}
                                  {formatTimeShort(item.previousEndTime)}
                                </span>
                                <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                                  Rescheduled
                                </span>
                              </>
                            )}
                        </div>

                        {/* Clean Block Title (zero DB IDs or crammed metadata) */}
                        <p
                          className={`text-sm font-semibold leading-snug ${
                            item.status === 'COMPLETED'
                              ? 'line-through text-zinc-400'
                              : 'text-zinc-900'
                          }`}
                        >
                          {item.title}
                        </p>

                        {/* Separated color-coded indicators with explicit gap/margin */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {item.isOverdue && (
                            <span className="inline-flex items-center whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                              Overdue
                              {item.taskDeadline
                                ? ` · Due ${formatDateShort(item.taskDeadline)} ${formatTimeShort(item.taskDeadline)}`
                                : ''}
                            </span>
                          )}

                          <span
                            className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              item.itemType === 'HABIT_SESSION'
                                ? 'border-teal-200 bg-teal-50 text-teal-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            {formatDuration(item.plannedDuration)} · {typeLabel}
                          </span>

                          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                            {item.category}
                          </span>

                          {item.priority && (
                            <span
                              className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${getPriorityBadgeStyles(
                                item.priority
                              )}`}
                            >
                              {item.priority} priority
                            </span>
                          )}

                          {item.status !== 'SCHEDULED' && (
                            <span
                              className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                item.status === 'COMPLETED'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : item.status === 'MISSED'
                                    ? 'border-red-200 bg-red-50 text-red-700'
                                    : 'border-amber-200 bg-amber-50 text-amber-700'
                              }`}
                            >
                              {item.status.charAt(0) +
                                item.status.slice(1).toLowerCase()}
                            </span>
                          )}
                        </div>

                        {/* Guidance note separated cleanly below */}
                        {item.notes && (
                          <p className="text-xs text-zinc-600 pt-2 border-t border-zinc-100 leading-relaxed">
                            {item.notes}
                          </p>
                        )}
                      </div>

                      {/* Row Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.status === 'SCHEDULED' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Mark "${item.title}" completed`}
                            onClick={async () => {
                              await updateScheduleItem.mutateAsync({
                                id: item._id,
                                status: 'COMPLETED',
                                actualDuration: item.plannedDuration,
                              });
                              toast.success('Logged session as completed');
                            }}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Complete</span>
                          </Button>
                        )}
                        {(item.status === 'SCHEDULED' ||
                          item.status === 'MISSED') && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Reschedule "${item.title}"`}
                            onClick={() => openRescheduleDialog(item)}
                          >
                            <CalendarClock className="h-3.5 w-3.5 text-zinc-600" />
                            <span>Reschedule</span>
                          </Button>
                        )}
                        {item.status === 'SCHEDULED' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Mark "${item.title}" missed`}
                            onClick={async () => {
                              await updateScheduleItem.mutateAsync({
                                id: item._id,
                                status: 'MISSED',
                              });
                              toast.info(
                                'Session marked missed (parent task stays pending)'
                              );
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5 text-zinc-500" />
                            <span>Missed</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove "${item.title}"`}
                          onClick={async () => {
                            await deleteScheduleItem.mutateAsync(item._id);
                            toast.success('Removed from schedule');
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-zinc-500 hover:text-red-600" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Color Conventions Legend */}
            <div className="mt-6 pt-4 border-t border-zinc-200">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-2.5">
                Color conventions
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-zinc-900" />
                  <span>Scheduled</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                  <span>Rescheduled (old time struck through)</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                  <span>Overdue deadline</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                  <span>High priority</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />
                  <span>Daily / recurring habit</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  <span>Completed</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
                  <span>Missed</span>
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Deterministic Free Slots (5 cols) */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Deterministic Free Windows</CardTitle>
            <p className="text-xs text-zinc-500">
              Calculated from 6:00 AM to 11:00 PM excluding active blocks
            </p>
          </CardHeader>
          <CardContent>
            {!availability || availability.freeSlots.length === 0 ? (
              <p className="text-sm text-zinc-500 py-4">
                No free windows available on this day.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {availability.freeSlots.map((slot) => (
                  <li
                    key={slot.startTime}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium font-mono tabular-nums text-zinc-900">
                        {slot.label}
                      </p>
                      <p className="text-xs text-zinc-500 flex items-center gap-1.5">
                        <Clock className="h-3 w-3" />
                        <span className="font-mono tabular-nums">
                          {formatDuration(slot.durationMinutes)} available
                        </span>
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openNewDialog(slot)}
                    >
                      Fill Slot
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add Schedule / Event Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Time Block</DialogTitle>
            <DialogDescription>
              Schedule a focus session or event on {selectedDate}. Conflicts are
              checked automatically.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            {conflictMessage && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {conflictMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Type</Label>
                <Controller
                  control={form.control}
                  name="itemType"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label="Block type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="TASK_SESSION">
                          Task Focus Session
                        </SelectItem>
                        <SelectItem value="EVENT">
                          Event / Commitment
                        </SelectItem>
                        <SelectItem value="HABIT_SESSION">
                          Habit Session
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              {selectedBlockType === 'TASK_SESSION' &&
                pendingTasks.length > 0 && (
                  <div className="space-y-2">
                    <Label>Pick from pending tasks</Label>
                    <Select
                      value={form.watch('refId') || 'custom'}
                      onValueChange={(val) => {
                        if (val === 'custom') {
                          form.setValue('refId', '');
                          return;
                        }
                        const chosen = pendingTasks.find((t) => t._id === val);
                        if (chosen) {
                          form.setValue('refId', chosen._id);
                          form.setValue('title', chosen.title);
                          form.setValue('category', chosen.category);
                          if (chosen.description) {
                            form.setValue('notes', chosen.description);
                          }
                        }
                      }}
                    >
                      <SelectTrigger aria-label="Select task">
                        <SelectValue placeholder="Choose task…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="custom">Custom session</SelectItem>
                        {pendingTasks.map((t) => (
                          <SelectItem key={t._id} value={t._id}>
                            {t.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
            </div>

            {/* Dynamic Low-Opacity Type Explanation Hint */}
            <p className="flex items-start gap-1.5 text-[11px] text-zinc-500/75 leading-relaxed -mt-1">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
              <span>{TYPE_HINTS[selectedBlockType]}</span>
            </p>

            <div className="space-y-2">
              <Label htmlFor="block-title">Title</Label>
              <Input
                id="block-title"
                placeholder="Hangout with Friends / Study DSA"
                {...form.register('title')}
              />
              {form.formState.errors.title && (
                <p className="text-xs text-red-600">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="block-category">Category</Label>
                <Input id="block-category" {...form.register('category')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="block-start">Start</Label>
                <Input
                  id="block-start"
                  type="time"
                  {...form.register('startTimeStr')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="block-end">End</Label>
                <Input
                  id="block-end"
                  type="time"
                  {...form.register('endTimeStr')}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="block-notes">Notes (optional)</Label>
              <Input
                id="block-notes"
                placeholder="e.g., Complete before evening plans"
                {...form.register('notes')}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createScheduleItem.isPending || createEvent.isPending
                }
              >
                Save to Schedule
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reschedule Block Dialog */}
      <Dialog
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule Time Block</DialogTitle>
            <DialogDescription>
              Move &ldquo;{rescheduleTarget?.title}&rdquo; to a new window. The
              previous time will remain visible with a strikethrough for
              reference.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRescheduleSubmit} className="space-y-4">
            {rescheduleError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {rescheduleError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="reschedule-date">Date</Label>
              <Input
                id="reschedule-date"
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="reschedule-start">New Start</Label>
                <Input
                  id="reschedule-start"
                  type="time"
                  value={rescheduleStart}
                  onChange={(e) => setRescheduleStart(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reschedule-end">New End</Label>
                <Input
                  id="reschedule-end"
                  type="time"
                  value={rescheduleEnd}
                  onChange={(e) => setRescheduleEnd(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateScheduleItem.isPending}>
                {updateScheduleItem.isPending
                  ? 'Rescheduling…'
                  : 'Confirm Reschedule'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
