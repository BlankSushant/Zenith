import { GEMINI_MODELS, generateContentWithFallback } from './geminiClient';

export function normalizeAudioMimeType(rawMime?: string): string {
  const cleaned = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  const allowed = new Set([
    'audio/webm',
    'audio/wav',
    'audio/x-wav',
    'audio/mp3',
    'audio/mpeg',
    'audio/ogg',
    'audio/mp4',
    'audio/aac',
    'audio/flac',
  ]);
  if (cleaned === 'audio/x-wav') return 'audio/wav';
  if (allowed.has(cleaned)) return cleaned;
  return 'audio/webm';
}

/**
 * Transcribes spoken user audio into clean text using the shared Gemini client
 * with automatic quota/model fallback.
 */
export async function transcribeSpokenAudio(params: {
  audioBase64: string;
  mimeType?: string;
}): Promise<string> {
  const cleanBase64 = params.audioBase64
    .replace(/^data:[^;]+;base64,/, '')
    .trim();

  if (!cleanBase64) {
    throw new Error('Audio recording was empty. Please speak and try again.');
  }

  const mimeType = normalizeAudioMimeType(params.mimeType);
  const contents = {
    parts: [
      {
        inlineData: {
          mimeType,
          data: cleanBase64,
        },
      },
      {
        text: 'Transcribe the spoken audio accurately into plain English text. Return only the spoken words with natural punctuation. If there is no intelligible speech (only silence or pure tones), return an empty string.',
      },
    ],
  };

  const response = await generateContentWithFallback({
    model: GEMINI_MODELS.transcribe,
    contents,
  });
  return (response.text ?? '').trim();
}
