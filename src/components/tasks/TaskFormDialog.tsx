import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Info } from 'lucide-react';
import { z } from 'zod';
import { toast } from 'sonner';
import { useTaskMutations } from '@/src/hooks/useProductivityQueries';
import type { Task } from '@/src/types';
import { toDateTimeLocalValue } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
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
import { Textarea } from '@/src/components/ui/textarea';

const taskFormSchema = z.object({
  title: z.string().min(1, 'Task title is required').max(160),
  description: z.string().max(2000).optional(),
  category: z.string().min(1, 'Category is required').max(60),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  estimatedDuration: z.coerce
    .number()
    .int()
    .min(5, 'Minimum 5 minutes')
    .max(720, 'Maximum 720 minutes'),
  deadline: z.string().optional(),
});

type TaskFormValues = z.infer<typeof taskFormSchema>;

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTask?: Task | null;
}

export function TaskFormDialog({
  open,
  onOpenChange,
  editingTask,
}: TaskFormDialogProps) {
  const { createTask, updateTask } = useTaskMutations();

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema) as never,
    defaultValues: {
      title: '',
      description: '',
      category: 'Study',
      priority: 'MEDIUM',
      estimatedDuration: 60,
      deadline: '',
    },
  });

  useEffect(() => {
    if (open) {
      if (editingTask) {
        form.reset({
          title: editingTask.title,
          description: editingTask.description || '',
          category: editingTask.category || 'Study',
          priority: editingTask.priority,
          estimatedDuration: editingTask.estimatedDuration,
          deadline: editingTask.deadline
            ? toDateTimeLocalValue(editingTask.deadline)
            : '',
        });
      } else {
        form.reset({
          title: '',
          description: '',
          category: 'Study',
          priority: 'MEDIUM',
          estimatedDuration: 60,
          deadline: '',
        });
      }
    }
  }, [open, editingTask, form]);

  async function onSubmit(values: TaskFormValues) {
    try {
      const payload = {
        title: values.title.trim(),
        description: values.description?.trim() || '',
        category: values.category.trim(),
        priority: values.priority,
        estimatedDuration: Number(values.estimatedDuration),
        deadline: values.deadline
          ? new Date(values.deadline).toISOString()
          : null,
      };

      if (editingTask) {
        await updateTask.mutateAsync({ id: editingTask._id, ...payload });
        toast.success('Task updated');
      } else {
        await createTask.mutateAsync(payload);
        toast.success('Task created');
      }
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message || 'Could not save task');
    }
  }

  const isSaving = createTask.isPending || updateTask.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingTask ? 'Edit Task' : 'New Task'}</DialogTitle>
          <DialogDescription>
            Define priority, estimated focus duration, and an optional deadline.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              placeholder="Finish DBMS Assignment"
              {...form.register('title')}
            />
            {form.formState.errors.title && (
              <p className="text-xs text-red-600">
                {form.formState.errors.title.message}
              </p>
            )}
            <p className="flex items-start gap-1.5 text-[11px] text-zinc-500/75 leading-relaxed">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
              <span>
                Keep the title concise — deadlines, priority, and duration are
                tracked separately.
              </span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="task-category">Category</Label>
              <Input
                id="task-category"
                placeholder="DSA, DBMS, Personal"
                {...form.register('category')}
              />
            </div>

            <div className="space-y-2">
              <Label>Priority</Label>
              <Controller
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Task priority">
                      <SelectValue placeholder="Priority" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="LOW">Low</SelectItem>
                      <SelectItem value="MEDIUM">Medium</SelectItem>
                      <SelectItem value="HIGH">High</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              <p className="flex items-start gap-1.5 text-[11px] text-zinc-500/75 leading-relaxed">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
                <span>
                  {form.watch('priority') === 'HIGH'
                    ? 'High priority: prioritized first when AI Coach suggests focus blocks.'
                    : form.watch('priority') === 'LOW'
                      ? 'Low priority: flexible backlog item for open recovery windows.'
                      : 'Medium priority: scheduled around fixed events and urgent deadlines.'}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="task-duration">Estimated minutes</Label>
              <Input
                id="task-duration"
                type="number"
                min={5}
                max={720}
                {...form.register('estimatedDuration')}
              />
              {form.formState.errors.estimatedDuration && (
                <p className="text-xs text-red-600">
                  {form.formState.errors.estimatedDuration.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="task-deadline">Deadline (optional)</Label>
              <Input
                id="task-deadline"
                type="datetime-local"
                {...form.register('deadline')}
              />
            </div>
          </div>
          <p className="flex items-start gap-1.5 text-[11px] text-zinc-500/75 leading-relaxed -mt-1">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 opacity-70" />
            <span>
              Estimated duration helps fit focus sessions into open calendar
              slots; past deadlines trigger Overdue indicators.
            </span>
          </p>

          <div className="space-y-2">
            <Label htmlFor="task-desc">Notes (optional)</Label>
            <Textarea
              id="task-desc"
              placeholder="Scope, key deliverables, or chapters..."
              {...form.register('description')}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? 'Saving…'
                : editingTask
                  ? 'Save Changes'
                  : 'Create Task'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
