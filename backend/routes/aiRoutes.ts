import { Router } from 'express';
import { z } from 'zod';
import {
  applyAllProposedActions,
  applyProposedAction,
  chatWithCoach,
  createConversation,
  getConversationMessages,
  listConversations,
  voiceCoach,
} from '../controllers/aiController';
import { protect } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(protect);

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  conversationId: z.string().optional(),
});

const voiceSchema = z
  .object({
    audioBase64: z.string().optional(),
    mimeType: z.string().max(120).optional(),
    transcript: z.string().max(2000).optional(),
    conversationId: z.string().optional(),
  })
  .refine(
    (v) =>
      Boolean(v.audioBase64 && v.audioBase64.trim()) ||
      Boolean(v.transcript && v.transcript.trim()),
    { message: 'Provide audio recording data or transcript text.' }
  );

const applySchema = z.object({
  messageId: z.string().min(1),
  actionId: z.string().min(1),
  dismiss: z.boolean().optional(),
});

const applyAllSchema = z.object({
  messageId: z.string().min(1),
});

/**
 * @openapi
 * /api/ai/conversations:
 *   get:
 *     tags: [AI Coach]
 *     summary: List AI coaching conversation threads
 *     responses:
 *       200: { description: Conversations list }
 *   post:
 *     tags: [AI Coach]
 *     summary: Start a new coaching conversation thread
 *     responses:
 *       201: { description: Conversation created }
 */
router.get('/conversations', listConversations);
router.post('/conversations', createConversation);
router.get('/conversations/:id', getConversationMessages);

/**
 * @openapi
 * /api/ai/chat:
 *   post:
 *     tags: [AI Coach]
 *     summary: Send a message to the context-aware Gemini AI Coach
 *     responses:
 *       200: { description: Structured AI response and proposed actions }
 */
router.post('/chat', validateBody(chatSchema), chatWithCoach);

/**
 * @openapi
 * /api/ai/voice:
 *   post:
 *     tags: [AI Coach]
 *     summary: Transcribe spoken audio via Gemini and interpret user intent with AI Coach
 *     responses:
 *       200: { description: Spoken transcript, structured AI response, and proposed actions }
 */
router.post('/voice', validateBody(voiceSchema), voiceCoach);

/**
 * @openapi
 * /api/ai/apply-action:
 *   post:
 *     tags: [AI Coach]
 *     summary: Validate and apply (or dismiss) a user-confirmed AI action proposal
 *     responses:
 *       200: { description: Action applied or dismissed }
 */
router.post('/apply-action', validateBody(applySchema), applyProposedAction);
router.post(
  '/apply-actions-batch',
  validateBody(applyAllSchema),
  applyAllProposedActions
);

export default router;
