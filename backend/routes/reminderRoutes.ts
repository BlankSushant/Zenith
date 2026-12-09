import { Router } from 'express';
import { z } from 'zod';
import {
  createReminder,
  deleteReminder,
  listReminders,
  updateReminder,
} from '../controllers/reminderController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(protect);

const createReminderSchema = z.object({
  title: z.string().min(1).max(160),
  notes: z.string().max(500).optional(),
  remindAt: z.string().min(1),
});

const updateReminderSchema = createReminderSchema.partial().extend({
  status: z.enum(['PENDING', 'DONE', 'DISMISSED']).optional(),
});

/**
 * @openapi
 * /api/reminders:
 *   get:
 *     tags: [Reminders]
 *     summary: List user reminders
 *     responses:
 *       200: { description: Reminders list }
 *   post:
 *     tags: [Reminders]
 *     summary: Create a reminder
 *     responses:
 *       201: { description: Reminder created }
 */
router.get('/', listReminders);
router.post('/', validateBody(createReminderSchema), createReminder);
router.patch('/:id', validateBody(updateReminderSchema), updateReminder);
router.delete('/:id', deleteReminder);

export default router;
