import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';

export const GEMINI_MODELS = {
  coach: env.GEMINI_COACH_MODEL,
  transcribe: env.GEMINI_TRANSCRIBE_MODEL,
} as const;

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

export function isGeminiConfigured(): boolean {
  return Boolean(
    env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
}

/**
 * Shared server-side GoogleGenAI client reused across all AI services
 * (AI Coach reasoning, voice transcription, and spoken intent interpretation).
 */
export function getGenAIClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) {
    return null;
  }
  if (!cachedClient || cachedApiKey !== env.GEMINI_API_KEY) {
    cachedApiKey = env.GEMINI_API_KEY;
    cachedClient = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export function requireGenAIClient(): GoogleGenAI {
  const client = getGenAIClient();
  if (!client) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in .env or Settings > Secrets to enable AI Coach and Voice features.'
    );
  }
  return client;
}

export async function generateContentWithFallback(
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const ai = requireGenAIClient();
  const candidates = Array.from(
    new Set([params.model, 'gemini-2.5-flash'].filter(Boolean))
  );

  let lastErr: unknown = null;
  for (const model of candidates) {
    try {
      return await ai.models.generateContent({
        ...params,
        model,
      });
    } catch (err: unknown) {
      lastErr = err;
      const e = err as { status?: number; message?: string };
      const msg = String(e?.message || '');
      const isQuotaOrNotFound =
        e?.status === 429 ||
        e?.status === 404 ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('NOT_FOUND');
      if (!isQuotaOrNotFound) {
        throw err;
      }
    }
  }

  const finalErr = new Error(
    'Gemini API quota limit reached. Please retry in a moment or check your GEMINI_API_KEY.'
  ) as Error & { statusCode?: number };
  finalErr.statusCode = 429;
  throw lastErr ? Object.assign(finalErr, { cause: lastErr }) : finalErr;
}
