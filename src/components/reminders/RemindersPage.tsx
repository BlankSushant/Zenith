import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useReminderMutations,
  useRemindersQuery,
} from '@/src/hooks/useProductivityQueries';
import {
  formatDateShort,
  formatTimeShort,
  toDateTimeLocalValue,
} from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Textarea } from '@/src/components/ui/textarea';

const reminderSchema = z.object({
  title: z.string().min(1, 'Reminder title is required').max(160),
  notes: z.string().max(500).optional(),
  remindAt: z.string().min(1, 'Date and time required'),
});

type ReminderFormValues = z.infer<typeof reminderSchema>;

export function RemindersPage() {
  const { data: reminders = [], isLoading } = useRemindersQuery();
  const { createReminder, updateReminder, deleteReminder } =
    useReminderMutations();
  const [dialogOpen, setDialogOpen] = useState(false);

  const defaultRemindAt = () => {
    const d = new Date();
    d.setHours(d.getHours() + 2, 0, 0, 0);
    return toDateTimeLocalValue(d);
  };

  const form = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderSchema),
    defaultValues: {
      title: '',
      notes: '',
      remindAt: defaultRemindAt(),
    },
  });

  async function onSubmit(values: ReminderFormValues) {
    try {
      await createReminder.mutateAsync({
        title: values.title.trim(),
        notes: values.notes?.trim() || '',
        remindAt: new Date(values.remindAt).toISOString(),
      });
      toast.success('Reminder saved');
      form.reset({ title: '', notes: '', remindAt: defaultRemindAt() });
      setDialogOpen(false);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to save reminder');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-zinc-500">
          Time-specific reminders without requiring a full schedule block or
          task duration.
        </p>
        <Button type="button" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>New Reminder</span>
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-lg bg-zinc-100 animate-pulse"
                />
              ))}
            </div>
          ) : reminders.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm font-medium text-zinc-900">
                No reminders set
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(true)}
              >
                Create Reminder
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200">
              {reminders.map((rem) => {
                const isDone = rem.status === 'DONE';
                return (
                  <li
                    key={rem._id}
                    className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p
                        className={`text-sm font-medium ${
                          isDone
                            ? 'line-through text-zinc-400'
                            : 'text-zinc-900'
                        }`}
                      >
                        {rem.title}
                      </p>
                      <p className="text-xs text-zinc-500 font-mono tabular-nums">
                        {formatDateShort(rem.remindAt)} ·{' '}
                        {formatTimeShort(rem.remindAt)}
                        {rem.notes ? ` · ${rem.notes}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant={isDone ? 'secondary' : 'outline'}
                        onClick={async () => {
                          await updateReminder.mutateAsync({
                            id: rem._id,
                            status: isDone ? 'PENDING' : 'DONE',
                          });
                        }}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isDone ? 'Done' : 'Mark Done'}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete "${rem.title}"`}
                        onClick={async () => {
                          await deleteReminder.mutateAsync(rem._id);
                          toast.success('Reminder deleted');
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-zinc-400 hover:text-red-600" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Reminder</DialogTitle>
            <DialogDescription>
              Set a specific time to be reminded in your workspace.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-2">
              <Label htmlFor="rem-title">What to remember</Label>
              <Input
                id="rem-title"
                placeholder="Call Mom at 6 PM"
                {...form.register('title')}
              />
              {form.formState.errors.title && (
                <p className="text-xs text-red-600">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="rem-at">Remind at</Label>
              <Input
                id="rem-at"
                type="datetime-local"
                {...form.register('remindAt')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="rem-notes">Notes (optional)</Label>
              <Textarea
                id="rem-notes"
                placeholder="Any extra detail…"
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
              <Button type="submit" disabled={createReminder.isPending}>
                Save Reminder
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
