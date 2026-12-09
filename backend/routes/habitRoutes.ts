import { Router } from 'express';
import { z } from 'zod';
import {
  completeHabit,
  createHabit,
  deleteHabit,
  listHabits,
  updateHabit,
} from '../controllers/habitController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(protect);

const createHabitSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  category: z.string().max(60).optional(),
  frequency: z.enum(['DAILY', 'WEEKDAYS', 'CUSTOM_DAYS']).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  targetDuration: z.number().int().min(5).max(480).optional(),
  preferredTime: z.string().max(10).optional(),
  startDate: z.string().optional(),
  endDate: z.string().nullable().optional(),
});

const updateHabitSchema = createHabitSchema.partial().extend({
  isActive: z.boolean().optional(),
});

/**
 * @openapi
 * /api/habits:
 *   get:
 *     tags: [Habits]
 *     summary: List habits with deterministic streaks and completion rates
 *     responses:
 *       200: { description: Habits with stats }
 *   post:
 *     tags: [Habits]
 *     summary: Create a recurring habit
 *     responses:
 *       201: { description: Habit created }
 */
router.get('/', listHabits);
router.post('/', validateBody(createHabitSchema), createHabit);
router.patch('/:id', validateBody(updateHabitSchema), updateHabit);
router.delete('/:id', deleteHabit);

/**
 * @openapi
 * /api/habits/{id}/complete:
 *   post:
 *     tags: [Habits]
 *     summary: Toggle habit completion for today or a specified date
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Updated habit with recalculated streaks }
 */
router.post('/:id/complete', completeHabit);

export default router;
