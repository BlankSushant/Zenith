import { Router } from 'express';
import { getSummary, getWeekly } from '../controllers/analyticsController';
import { protect } from '../middleware/auth';

const router = Router();
router.use(protect);

/**
 * @openapi
 * /api/analytics/summary:
 *   get:
 *     tags: [Analytics]
 *     summary: Retrieve 14-day deterministic productivity summary
 *     responses:
 *       200: { description: Summary metrics and habit breakdown }
 */
router.get('/summary', getSummary);

/**
 * @openapi
 * /api/analytics/weekly:
 *   get:
 *     tags: [Analytics]
 *     summary: Retrieve 7-day planned vs actual productivity trends
 *     responses:
 *       200: { description: Weekly trends }
 */
router.get('/weekly', getWeekly);

export default router;
