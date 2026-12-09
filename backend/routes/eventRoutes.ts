import { Router } from 'express';
import { z } from 'zod';
import {
  createEvent,
  deleteEvent,
  listEvents,
  updateEvent,
} from '../controllers/eventController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(protect);

const createEventSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  category: z.string().max(60).optional(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  location: z.string().max(160).optional(),
  allowOverlap: z.boolean().optional(),
});

/**
 * @openapi
 * /api/events:
 *   get:
 *     tags: [Events]
 *     summary: List time-bound events
 *     responses:
 *       200: { description: Events list }
 *   post:
 *     tags: [Events]
 *     summary: Create an event and reserve its time slot
 *     responses:
 *       201: { description: Event created }
 *       409: { description: Time conflict detected }
 */
router.get('/', listEvents);
router.post('/', validateBody(createEventSchema), createEvent);
router.patch('/:id', validateBody(createEventSchema.partial()), updateEvent);
router.delete('/:id', deleteEvent);

export default router;
