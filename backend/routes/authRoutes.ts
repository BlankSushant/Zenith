import { Router } from 'express';
import { z } from 'zod';
import { demoLogin, login, me, register } from '../controllers/authController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  dailyFocusCapacityMinutes: z.number().int().min(60).max(960).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new user account with Bcrypt password hashing and JWT
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name: { type: string }
 *               email: { type: string }
 *               password: { type: string }
 *     responses:
 *       201: { description: Account created and JWT issued }
 */
router.post('/register', validateBody(registerSchema), register);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Authenticate user and issue JWT token
 *     security: []
 *     responses:
 *       200: { description: Authenticated successfully }
 */
router.post('/login', validateBody(loginSchema), login);

/**
 * @openapi
 * /api/auth/demo:
 *   post:
 *     tags: [Auth]
 *     summary: Sign into the seeded demo workspace
 *     security: []
 *     responses:
 *       200: { description: Demo JWT issued }
 */
router.post('/demo', demoLogin);

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Fetch currently authenticated user profile
 *     responses:
 *       200: { description: User profile }
 */
router.get('/me', protect, me);

export default router;
