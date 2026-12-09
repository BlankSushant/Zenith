import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useHabitMutations,
  useHabitsQuery,
} from '@/src/hooks/useProductivityQueries';
import { formatDateShort, formatDuration } from '@/src/lib/utils';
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

const habitFormSchema = z.object({
  title: z.string().min(1, 'Habit title is required').max(120),
  description: z.string().max(500).optional(),
  category: z.string().min(1).max(60),
  frequency: z.enum(['DAILY', 'WEEKDAYS', 'CUSTOM_DAYS']),
  targetDuration: z.coerce.number().int().min(5).max(480),
  preferredTime: z.string().optional(),
});

type HabitFormValues = z.infer<typeof habitFormSchema>;

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function HabitsPage() {
  const { data: habits = [], isLoading } = useHabitsQuery();
  const { createHabit, toggleHabitComplete, deleteHabit } = useHabitMutations();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [customDays, setCustomDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);

  const form = useForm<HabitFormValues>({
    resolver: zodResolver(habitFormSchema) as never,
    defaultValues: {
      title: '',
      description: '',
      category: 'Personal',
      frequency: 'DAILY',
      targetDuration: 30,
      preferredTime: '08:00',
    },
  });

  async function onSubmit(values: HabitFormValues) {
    try {
      const daysOfWeek =
        values.frequency === 'DAILY'
          ? [0, 1, 2, 3, 4, 5, 6]
          : values.frequency === 'WEEKDAYS'
            ? [1, 2, 3, 4, 5]
            : customDays.length > 0
              ? customDays
              : [1, 2, 3, 4, 5];

      await createHabit.mutateAsync({
        title: values.title.trim(),
        description: values.description?.trim() || '',
        category: values.category.trim(),
        frequency: values.frequency,
        daysOfWeek,
        targetDuration: Number(values.targetDuration),
        preferredTime: values.preferredTime || '',
      });
      toast.success('Habit created');
      form.reset();
      setDialogOpen(false);
    } catch (err) {
      toast.error((err as Error).message || 'Could not create habit');
    }
  }

  function toggleCustomDay(dayIdx: number) {
    setCustomDays((prev) =>
      prev.includes(dayIdx)
        ? prev.filter((d) => d !== dayIdx)
        : [...prev, dayIdx].sort()
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-zinc-500">
          Streaks and completion rates are calculated deterministically from
          your logged check-ins.
        </p>
        <Button type="button" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>New Habit</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-48 rounded-xl border border-zinc-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : habits.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-zinc-900">No habits yet</p>
            <p className="text-sm text-zinc-500">
              Track recurring routines such as daily exercise, language study,
              or DSA practice.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(true)}
            >
              Add First Habit
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {habits.map((habit) => (
            <Card key={habit._id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="truncate">{habit.title}</CardTitle>
                  <p className="text-xs text-zinc-500">
                    {habit.category} ·{' '}
                    {habit.frequency === 'DAILY'
                      ? 'Every day'
                      : habit.frequency === 'WEEKDAYS'
                        ? 'Mon–Fri'
                        : habit.daysOfWeek
                            .map((d) => WEEKDAY_LABELS[d])
                            .join(', ')}{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatDuration(habit.targetDuration)}
                    </span>
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete "${habit.title}"`}
                  onClick={async () => {
                    await deleteHabit.mutateAsync(habit._id);
                    toast.success(`Removed "${habit.title}"`);
                  }}
                >
                  <Trash2 className="h-4 w-4 text-zinc-400 hover:text-red-600" />
                </Button>
              </CardHeader>

              <CardContent className="space-y-5">
                {habit.description && (
                  <p className="text-xs text-zinc-600">{habit.description}</p>
                )}

                <div className="grid grid-cols-3 gap-4 border-y border-zinc-100 py-3">
                  <div>
                    <p className="text-[11px] text-zinc-500">Current streak</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-zinc-900">
                      {habit.stats.currentStreak}d
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Longest</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-zinc-900">
                      {habit.stats.longestStreak}d
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Completion</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-zinc-900">
                      {habit.stats.completionRate}%
                    </p>
                  </div>
                </div>

                {/* 7-day history row */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    {habit.stats.recent7Days.map((day) => (
                      <button
                        key={day.date}
                        type="button"
                        title={`${formatDateShort(day.date)}: ${day.completed ? 'Completed' : 'Not logged'}`}
                        aria-label={`Toggle "${habit.title}" on ${day.date}`}
                        onClick={() =>
                          toggleHabitComplete.mutate({
                            id: habit._id,
                            date: day.date,
                          })
                        }
                        className={`h-8 w-8 rounded-md text-[11px] font-mono tabular-nums flex items-center justify-center border transition-colors cursor-pointer ${
                          day.completed
                            ? 'bg-zinc-900 border-zinc-900 text-white'
                            : day.scheduled
                              ? 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-400'
                              : 'bg-zinc-50 border-zinc-100 text-zinc-400'
                        }`}
                      >
                        {day.completed ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          day.date.slice(-2)
                        )}
                      </button>
                    ))}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={habit.stats.completedToday ? 'secondary' : 'default'}
                    onClick={() =>
                      toggleHabitComplete.mutate({ id: habit._id })
                    }
                  >
                    {habit.stats.completedToday ? 'Logged Today' : 'Check In'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Recurring Habit</DialogTitle>
            <DialogDescription>
              Define cadence and daily target duration.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-2">
              <Label htmlFor="habit-title">Title</Label>
              <Input
                id="habit-title"
                placeholder="Japanese Reading"
                {...form.register('title')}
              />
              {form.formState.errors.title && (
                <p className="text-xs text-red-600">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="habit-category">Category</Label>
                <Input id="habit-category" {...form.register('category')} />
              </div>

              <div className="space-y-2">
                <Label>Frequency</Label>
                <Controller
                  control={form.control}
                  name="frequency"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label="Habit frequency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DAILY">Every Day</SelectItem>
                        <SelectItem value="WEEKDAYS">
                          Weekdays (Mon–Fri)
                        </SelectItem>
                        <SelectItem value="CUSTOM_DAYS">Custom Days</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            {form.watch('frequency') === 'CUSTOM_DAYS' && (
              <div className="space-y-2">
                <Label>Select active days</Label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_LABELS.map((lbl, idx) => {
                    const active = customDays.includes(idx);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleCustomDay(idx)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-600 border-zinc-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="habit-duration">Target minutes</Label>
                <Input
                  id="habit-duration"
                  type="number"
                  min={5}
                  max={480}
                  {...form.register('targetDuration')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="habit-time">Preferred time</Label>
                <Input
                  id="habit-time"
                  type="time"
                  {...form.register('preferredTime')}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createHabit.isPending}>
                Create Habit
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
