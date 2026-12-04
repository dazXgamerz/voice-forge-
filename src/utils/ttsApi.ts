import { base64ToBlob, decodeAudioBlob } from './audioExport';

export interface SingleTtsParams {
  text: string;
  voiceName: string;
  fallbackVoiceName: string;
  style: string;
  modelTier: 'lite' | 'studio';
}

export interface DialogueTtsParams {
  speakerA: {
    name: string;
    voiceName: string;
    fallbackVoiceName: string;
    style: string;
  };
  speakerB: {
    name: string;
    voiceName: string;
    fallbackVoiceName: string;
    style: string;
  };
  lines: Array<{
    speaker: 'A' | 'B';
    text: string;
    styleOverride?: string;
  }>;
}

export interface TtsResult {
  audioBlob: Blob;
  durationSec: number;
  voiceUsed?: string;
  modelUsed: string;
}

export async function generateSingleSpeech(params: SingleTtsParams): Promise<TtsResult> {
  const res = await fetch('/api/tts/single', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Speech synthesis failed (${res.status}).`);
  }

  const audioBlob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
  let durationSec = 0;
  try {
    const decoded = await decodeAudioBlob(audioBlob);
    durationSec = decoded.duration;
  } catch {
    durationSec = 0;
  }

  return {
    audioBlob,
    durationSec,
    voiceUsed: data.voiceUsed,
    modelUsed: data.modelUsed || 'gemini-3.8-flash-lite-tts',
  };
}

export async function generateDialogueSpeech(params: DialogueTtsParams): Promise<TtsResult> {
  const res = await fetch('/api/tts/dialogue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Dialogue synthesis failed (${res.status}).`);
  }

  const audioBlob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
  let durationSec = 0;
  try {
    const decoded = await decodeAudioBlob(audioBlob);
    durationSec = decoded.duration;
  } catch {
    durationSec = 0;
  }

  return {
    audioBlob,
    durationSec,
    modelUsed: data.modelUsed || 'gemini-3.8-flash-tts',
  };
}
