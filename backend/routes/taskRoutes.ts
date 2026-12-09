import { Router } from 'express';
import { z } from 'zod';
import {
  completeTask,
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from '../controllers/taskController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(protect);

const createTaskSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  category: z.string().max(60).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  deadline: z.string().nullable().optional(),
  estimatedDuration: z.number().int().min(5).max(720).optional(),
});

const updateTaskSchema = createTaskSchema.partial().extend({
  status: z.enum(['PENDING', 'COMPLETED', 'OVERDUE', 'CANCELLED']).optional(),
});

/**
 * @openapi
 * /api/tasks:
 *   get:
 *     tags: [Tasks]
 *     summary: List all tasks for the authenticated user
 *     responses:
 *       200: { description: List of tasks }
 *   post:
 *     tags: [Tasks]
 *     summary: Create a new task
 *     responses:
 *       201: { description: Task created }
 */
router.get('/', listTasks);
router.post('/', validateBody(createTaskSchema), createTask);

/**
 * @openapi
 * /api/tasks/{id}:
 *   patch:
 *     tags: [Tasks]
 *     summary: Update task fields or status
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Task updated }
 *   delete:
 *     tags: [Tasks]
 *     summary: Delete a task
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Task deleted }
 */
router.patch('/:id', validateBody(updateTaskSchema), updateTask);
router.delete('/:id', deleteTask);

/**
 * @openapi
 * /api/tasks/{id}/complete:
 *   post:
 *     tags: [Tasks]
 *     summary: Mark task completed and log TaskActivity
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Task marked complete }
 */
router.post('/:id/complete', completeTask);

export default router;
