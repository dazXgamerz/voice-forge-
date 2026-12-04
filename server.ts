import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CORE_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata & speechConfig require v1beta on SDK >= 3.0)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function getErrorInfo(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; code?: number; message?: string };
    const rawMsg = anyErr.message || 'Voice synthesis request failed.';
    const status = typeof anyErr.status === 'number' ? anyErr.status : typeof anyErr.code === 'number' ? anyErr.code : 500;

    if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || status === 403) {
      return {
        status: 403,
        message: 'Gemini API key is missing or unauthorized. Please check Settings > Secrets.',
      };
    }
    if (rawMsg.includes('RESOURCE_EXHAUSTED') || status === 429) {
      return {
        status: 429,
        message: 'Rate limit reached for voice synthesis. Please wait a moment and try again.',
      };
    }
    return {
      status: status >= 400 && status < 600 ? status : 500,
      message: rawMsg,
    };
  }
  return { status: 500, message: 'Unexpected server error during voice synthesis.' };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const { status } = getErrorInfo(err);
      const isRetryable = status === 429 || status === 503 || status === 500;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function sanitizeVoiceName(name: unknown, fallback = 'Kore'): string {
  if (typeof name !== 'string') return fallback;
  const cleaned = name.trim();
  return /^[A-Za-z]{2,32}$/.test(cleaned) ? cleaned : fallback;
}

function sanitizeCoreFallback(name: unknown): string {
  if (typeof name === 'string' && CORE_VOICES.has(name.trim())) {
    return name.trim();
  }
  return 'Kore';
}

interface SingleTtsBody {
  text?: string;
  voiceName?: string;
  fallbackVoiceName?: string;
  style?: string;
  modelTier?: 'lite' | 'studio';
}

interface DialogueSpeaker {
  name?: string;
  voiceName?: string;
  fallbackVoiceName?: string;
  style?: string;
}

interface DialogueLine {
  speaker?: 'A' | 'B';
  text?: string;
  styleOverride?: string;
}

interface DialogueTtsBody {
  speakerA?: DialogueSpeaker;
  speakerB?: DialogueSpeaker;
  lines?: DialogueLine[];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/tts/single', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as SingleTtsBody;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Please enter script text before generating audio.' });
        return;
      }
      if (text.length > 6000) {
        res.status(400).json({ error: 'Script exceeds the 6,000-character single-take limit. Use Batch Queue for longer scripts.' });
        return;
      }

      const requestedVoice = sanitizeVoiceName(body.voiceName, 'Kore');
      const fallbackVoice = sanitizeCoreFallback(body.fallbackVoiceName);
      const style = typeof body.style === 'string' ? body.style.trim().slice(0, 500) : 'Natural, clear studio narration';
      const model = body.modelTier === 'studio' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

      const invoke = async (voiceToUse: string) => {
        return withRetry(() =>
          ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text,
                    speechMetadata: {
                      style,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voiceToUse },
                },
              },
            },
          })
        );
      };

      let voiceUsed = requestedVoice;
      let response;
      try {
        response = await invoke(requestedVoice);
      } catch (firstErr) {
        const info = getErrorInfo(firstErr);
        const maybeVoiceRejected = info.status === 400 && requestedVoice !== fallbackVoice;
        if (maybeVoiceRejected) {
          voiceUsed = fallbackVoice;
          response = await invoke(fallbackVoice);
        } else {
          throw firstErr;
        }
      }

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'The speech model did not return audio data. Please try adjusting the script or style.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: inlineData?.mimeType || 'audio/wav',
        voiceUsed,
        modelUsed: model,
      });
    } catch (err) {
      console.error('Single TTS error:', err);
      const { status, message } = getErrorInfo(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/tts/dialogue', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as DialogueTtsBody;
      const lines = Array.isArray(body.lines)
        ? body.lines.filter((l) => l && typeof l.text === 'string' && l.text.trim().length > 0)
        : [];

      if (lines.length === 0) {
        res.status(400).json({ error: 'Add at least one dialogue line before generating.' });
        return;
      }
      if (lines.length > 40) {
        res.status(400).json({ error: 'Dialogue scripts are limited to 40 turns per take.' });
        return;
      }

      const nameA = (body.speakerA?.name?.trim() || 'Alex').replace(/[:\r\n]/g, '').slice(0, 32) || 'Alex';
      let nameB = (body.speakerB?.name?.trim() || 'Sam').replace(/[:\r\n]/g, '').slice(0, 32) || 'Sam';
      if (nameA.toLowerCase() === nameB.toLowerCase()) {
        nameB = `${nameB} 2`;
      }

      const voiceA = sanitizeVoiceName(body.speakerA?.voiceName, 'Puck');
      const fallbackA = sanitizeCoreFallback(body.speakerA?.fallbackVoiceName || 'Puck');
      const styleA = (body.speakerA?.style?.trim() || 'Natural conversational podcast host').slice(0, 300);

      const voiceB = sanitizeVoiceName(body.speakerB?.voiceName, 'Kore');
      const fallbackB = sanitizeCoreFallback(body.speakerB?.fallbackVoiceName || 'Kore');
      const styleB = (body.speakerB?.style?.trim() || 'Warm, articulate co-host').slice(0, 300);

      const parts = lines.map((line) => {
        const isA = line.speaker !== 'B';
        const speakerName = isA ? nameA : nameB;
        const baseStyle = isA ? styleA : styleB;
        const effectiveStyle = line.styleOverride?.trim()
          ? `${baseStyle}; ${line.styleOverride.trim()}`
          : baseStyle;

        return {
          text: `${speakerName}: ${line.text!.trim()}`,
          speechMetadata: {
            speaker: speakerName,
            style: effectiveStyle.slice(0, 400),
          },
        };
      });

      const invokeDialogue = async (vA: string, vB: string) => {
        return withRetry(() =>
          ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-tts',
            contents: [
              {
                role: 'user',
                parts,
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                multiSpeakerVoiceConfig: {
                  speakerVoiceConfigs: [
                    {
                      speaker: nameA,
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: vA },
                      },
                    },
                    {
                      speaker: nameB,
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: vB },
                      },
                    },
                  ],
                },
              },
            },
          })
        );
      };

      let response;
      try {
        response = await invokeDialogue(voiceA, voiceB);
      } catch (firstErr) {
        const info = getErrorInfo(firstErr);
        const canFallback = info.status === 400 && (voiceA !== fallbackA || voiceB !== fallbackB);
        if (canFallback) {
          response = await invokeDialogue(fallbackA, fallbackB);
        } else {
          throw firstErr;
        }
      }

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'The dialogue speech model did not return audio data.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: inlineData?.mimeType || 'audio/wav',
        modelUsed: 'gemini-3.8-flash-tts',
      });
    } catch (err) {
      console.error('Dialogue TTS error:', err);
      const { status, message } = getErrorInfo(err);
      res.status(status).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VoxForge Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
