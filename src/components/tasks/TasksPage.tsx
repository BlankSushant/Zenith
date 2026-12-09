import { useMemo, useState } from 'react';
import { CalendarPlus, Check, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useTaskMutations,
  useTasksQuery,
} from '@/src/hooks/useProductivityQueries';
import type { Task } from '@/src/types';
import { formatDateShort, formatDuration } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { TaskFormDialog } from './TaskFormDialog';

interface TasksPageProps {
  onScheduleTask: (task: Task) => void;
}

type StatusFilter = 'ALL' | 'PENDING' | 'OVERDUE' | 'COMPLETED';

export function TasksPage({ onScheduleTask }: TasksPageProps) {
  const { data: tasks = [], isLoading, error } = useTasksQuery();
  const { completeTask, updateTask, deleteTask } = useTaskMutations();
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const counts = useMemo(() => {
    return {
      ALL: tasks.length,
      PENDING: tasks.filter((t) => t.status === 'PENDING').length,
      OVERDUE: tasks.filter((t) => t.status === 'OVERDUE').length,
      COMPLETED: tasks.filter((t) => t.status === 'COMPLETED').length,
    };
  }, [tasks]);

  const filtered = useMemo(() => {
    return tasks.filter((task) => {
      if (filter !== 'ALL' && task.status !== filter) return false;
      if (
        search.trim() &&
        !task.title.toLowerCase().includes(search.toLowerCase()) &&
        !task.category.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, filter, search]);

  async function handleToggleComplete(task: Task) {
    try {
      if (task.status === 'COMPLETED') {
        await updateTask.mutateAsync({ id: task._id, status: 'PENDING' });
        toast.success(`Reopened "${task.title}"`);
      } else {
        await completeTask.mutateAsync({ id: task._id });
        toast.success(`Completed "${task.title}"`);
      }
    } catch (err) {
      toast.error((err as Error).message || 'Action failed');
    }
  }

  async function handleDelete(task: Task) {
    try {
      await deleteTask.mutateAsync(task._id);
      toast.success(`Deleted "${task.title}"`);
    } catch (err) {
      toast.error((err as Error).message || 'Could not delete task');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 self-start"
          role="tablist"
          aria-label="Filter tasks by status"
        >
          {(
            [
              { id: 'ALL', label: `All (${counts.ALL})` },
              { id: 'PENDING', label: `Pending (${counts.PENDING})` },
              { id: 'OVERDUE', label: `Overdue (${counts.OVERDUE})` },
              { id: 'COMPLETED', label: `Completed (${counts.COMPLETED})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
              className="pl-9"
            />
          </div>
          <Button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Task</span>
          </Button>
        </div>
      </div>

      {/* Task List Card */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-lg bg-zinc-100 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 text-sm text-red-600">
              {(error as Error).message || 'Failed to load tasks.'}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm font-medium text-zinc-900">
                No tasks match this view
              </p>
              <p className="text-sm text-zinc-500">
                Create a task with a priority and estimated duration to plan
                focused sessions.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingTask(null);
                  setDialogOpen(true);
                }}
              >
                Create First Task
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200">
              {filtered.map((task) => {
                const isDone = task.status === 'COMPLETED';
                const isOverdue = task.status === 'OVERDUE';
                return (
                  <li
                    key={task._id}
                    className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggleComplete(task)}
                        aria-label={
                          isDone
                            ? `Mark "${task.title}" pending`
                            : `Complete "${task.title}"`
                        }
                        className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isDone
                            ? 'bg-zinc-900 border-zinc-900 text-white'
                            : 'border-zinc-300 bg-white hover:border-zinc-500'
                        }`}
                      >
                        {isDone && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <div className="min-w-0 space-y-1">
                        <p
                          className={`text-sm font-medium ${
                            isDone
                              ? 'line-through text-zinc-400'
                              : 'text-zinc-900'
                          }`}
                        >
                          {task.title}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                          <span>{task.category}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'HIGH'
                                ? 'text-amber-700 font-medium'
                                : ''
                            }
                          >
                            {task.priority.charAt(0) +
                              task.priority.slice(1).toLowerCase()}{' '}
                            priority
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDuration(task.estimatedDuration)}
                          </span>
                          {task.deadline && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  isOverdue
                                    ? 'text-red-600 font-medium'
                                    : 'text-zinc-500'
                                }
                              >
                                {isOverdue ? 'Overdue: ' : 'Due '}
                                {formatDateShort(task.deadline)}
                              </span>
                            </>
                          )}
                        </div>

                        {task.description && (
                          <p className="text-xs text-zinc-500 line-clamp-1 pt-0.5">
                            {task.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pl-9 sm:pl-0">
                      {!isDone && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onScheduleTask(task)}
                          aria-label={`Schedule "${task.title}"`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>Schedule</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit "${task.title}"`}
                        onClick={() => {
                          setEditingTask(task);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete "${task.title}"`}
                        onClick={() => handleDelete(task)}
                      >
                        <Trash2 className="h-4 w-4 text-zinc-500 hover:text-red-600" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <TaskFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingTask={editingTask}
      />
    </div>
  );
}
