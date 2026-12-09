import dotenv from 'dotenv';

dotenv.config({ override: true });

const frontendPort = Number(process.env.PORT || 3000);
const rawBackendPort = Number(
  process.env.INTERNAL_API_PORT || process.env.BACKEND_PORT || 4000
);
const backendPort =
  !Number.isFinite(rawBackendPort) ||
  rawBackendPort <= 0 ||
  rawBackendPort === frontendPort
    ? frontendPort === 4000
      ? 4001
      : 4000
    : rawBackendPort;

const defaultGeminiModel =
  process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: frontendPort,
  BACKEND_PORT: backendPort,
  MONGODB_URI: process.env.MONGODB_URI?.trim() || '',
  JWT_SECRET:
    process.env.JWT_SECRET?.trim() || 'zenith-dev-jwt-secret-change-in-prod',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY?.trim() || '',
  GEMINI_MODEL: defaultGeminiModel,
  GEMINI_COACH_MODEL:
    process.env.GEMINI_COACH_MODEL?.trim() || defaultGeminiModel,
  GEMINI_TRANSCRIBE_MODEL:
    process.env.GEMINI_TRANSCRIBE_MODEL?.trim() || defaultGeminiModel,
};
