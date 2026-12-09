import { useCallback, useEffect, useRef, useState } from 'react';

export interface RecordedAudioPayload {
  audioBase64: string;
  mimeType: string;
  transcriptHint?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [livePreview, setLivePreview] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptHintRef = useRef<string>('');
  const resolveStopRef = useRef<((payload: RecordedAudioPayload | null) => void) | null>(
    null
  );

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (speechRef.current) {
      try {
        speechRef.current.stop();
      } catch {
        // ignore speech stop errors
      }
      speechRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const startRecording = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new Error(
        'Microphone capture is not supported in this browser environment.'
      );
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error(
          'Microphone permission denied. Allow microphone access in your browser to use voice input.'
        );
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error('No microphone was detected on this device.');
      }
      throw new Error('Could not access microphone.');
    }

    streamRef.current = stream;
    chunksRef.current = [];
    transcriptHintRef.current = '';
    setLivePreview('');
    setElapsedSeconds(0);

    const mimeType = pickSupportedMimeType();
    const recorder = new MediaRecorder(stream, { mimeType });
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = async () => {
      const capturedChunks = [...chunksRef.current];
      const finalMime = recorder.mimeType || mimeType || 'audio/webm';
      const hint = transcriptHintRef.current.trim() || undefined;
      cleanup();
      setIsRecording(false);

      const resolver = resolveStopRef.current;
      resolveStopRef.current = null;
      if (!resolver) return;

      if (capturedChunks.length === 0) {
        resolver(hint ? { audioBase64: '', mimeType: finalMime, transcriptHint: hint } : null);
        return;
      }

      try {
        const blob = new Blob(capturedChunks, { type: finalMime });
        const base64 = await blobToBase64(blob);
        resolver({
          audioBase64: base64,
          mimeType: finalMime,
          transcriptHint: hint,
        });
      } catch {
        resolver(null);
      }
    };

    // Optional live captioning hint when Web Speech API is available
    const speechWin = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor =
      speechWin.SpeechRecognition || speechWin.webkitSpeechRecognition;
    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = 'en-US';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event) => {
          if (!event.results) return;
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const txt = event.results[i]?.[0]?.transcript;
            if (txt) parts.push(txt);
          }
          const combined = parts.join(' ').trim();
          transcriptHintRef.current = combined;
          setLivePreview(combined);
        };
        recognition.onerror = () => {
          // Ignore Web Speech errors; primary transcription uses Gemini audio API
        };
        recognition.start();
        speechRef.current = recognition;
      } catch {
        // Ignore if SpeechRecognition cannot start
      }
    }

    recorder.start(250);
    setIsRecording(true);
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
  }, [cleanup]);

  const stopRecording = useCallback((): Promise<RecordedAudioPayload | null> => {
    return new Promise((resolve) => {
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        cleanup();
        setIsRecording(false);
        resolve(null);
        return;
      }
      resolveStopRef.current = resolve;
      recorder.stop();
    });
  }, [cleanup]);

  const cancelRecording = useCallback(() => {
    resolveStopRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      cleanup();
      setIsRecording(false);
    }
    setLivePreview('');
    setElapsedSeconds(0);
  }, [cleanup]);

  return {
    isRecording,
    elapsedSeconds,
    livePreview,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
