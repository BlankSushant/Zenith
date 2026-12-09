import { Router } from 'express';
import { z } from 'zod';
import {
  createScheduleItem,
  deleteScheduleItem,
  getAvailability,
  listSchedule,
  updateScheduleItem,
} from '../controllers/scheduleController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(protect);

const createScheduleSchema = z.object({
  title: z.string().min(1).max(160),
  itemType: z.enum(['TASK_SESSION', 'HABIT_SESSION', 'EVENT']),
  refId: z.string().nullable().optional(),
  category: z.string().max(60).optional(),
  notes: z.string().max(500).optional(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  allowOverlap: z.boolean().optional(),
});

const updateScheduleSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  notes: z.string().max(500).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  status: z
    .enum(['SCHEDULED', 'COMPLETED', 'MISSED', 'POSTPONED'])
    .optional(),
  actualDuration: z.number().int().min(0).max(720).optional(),
  allowOverlap: z.boolean().optional(),
});

/**
 * @openapi
 * /api/schedule:
 *   get:
 *     tags: [Schedule]
 *     summary: Get daily schedule items and deterministic availability
 *     parameters:
 *       - in: query
 *         name: date
 *         schema: { type: string, example: "2026-11-15" }
 *     responses:
 *       200: { description: Schedule items and availability }
 *   post:
 *     tags: [Schedule]
 *     summary: Schedule a task session, habit session, or event
 *     responses:
 *       201: { description: Schedule item created }
 *       409: { description: Conflict detected }
 */
router.get('/', listSchedule);

/**
 * @openapi
 * /api/schedule/availability:
 *   get:
 *     tags: [Schedule]
 *     summary: Calculate free and busy slots deterministically for a date
 *     parameters:
 *       - in: query
 *         name: date
 *         schema: { type: string }
 *     responses:
 *       200: { description: Availability object }
 */
router.get('/availability', getAvailability);
router.post('/', validateBody(createScheduleSchema), createScheduleItem);
router.patch('/:id', validateBody(updateScheduleSchema), updateScheduleItem);
router.delete('/:id', deleteScheduleItem);

export default router;
