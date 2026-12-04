import type { ExportPresetId, MasteringOptions } from '../types/studio';

export interface ExportPresetMeta {
  id: ExportPresetId;
  label: string;
  subtitle: string;
  sampleRate: number;
  bitDepth: 16 | 24 | 32;
  extension: 'wav';
}

export const EXPORT_PRESETS: ExportPresetMeta[] = [
  {
    id: 'wav-48-24',
    label: 'Broadcast WAV · 48 kHz / 24-bit',
    subtitle: 'Studio standard for Premiere Pro, DaVinci Resolve, and Audition on Windows',
    sampleRate: 48000,
    bitDepth: 24,
    extension: 'wav',
  },
  {
    id: 'wav-44-16',
    label: 'CD / Podcast WAV · 44.1 kHz / 16-bit',
    subtitle: 'Universal uncompressed compatibility for Windows Media Player and podcasts',
    sampleRate: 44100,
    bitDepth: 16,
    extension: 'wav',
  },
  {
    id: 'wav-48-32f',
    label: 'Mastering WAV · 48 kHz / 32-bit Float',
    subtitle: 'Maximum headroom for post-production DAW mixing chains',
    sampleRate: 48000,
    bitDepth: 32,
    extension: 'wav',
  },
  {
    id: 'wav-24-16',
    label: 'Native Compact WAV · 24 kHz / 16-bit',
    subtitle: 'Lightweight lossless output matching raw synthesis sample rate',
    sampleRate: 24000,
    bitDepth: 16,
    extension: 'wav',
  },
];

export const DEFAULT_MASTERING: MasteringOptions = {
  format: 'wav-48-24',
  channels: 'stereo',
  normalizePeak: true,
  highPassFilter: true,
  vocalPresence: false,
  gentleCompression: true,
  fadeInMs: 15,
  fadeOutMs: 60,
  speedMultiplier: 1.0,
};

export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close();
  }
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bars; i++) {
    const start = i * step;
    const end = Math.min(data.length, start + step);
    let peak = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(data[j]);
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return peaks.map((p) => Math.max(0.06, p / maxPeak));
}

export async function masterAndExportOffline(
  sourceBlob: Blob,
  options: MasteringOptions
): Promise<{ blob: Blob; durationSec: number; sizeBytes: number; preset: ExportPresetMeta }> {
  const preset = EXPORT_PRESETS.find((p) => p.id === options.format) ?? EXPORT_PRESETS[0];
  const decoded = await decodeAudioBlob(sourceBlob);

  const speed = Math.min(1.5, Math.max(0.75, options.speedMultiplier || 1.0));
  const targetChannels = options.channels === 'stereo' ? 2 : 1;
  const targetRate = preset.sampleRate;
  const outputDuration = decoded.duration / speed;
  const totalFrames = Math.max(1, Math.ceil(outputDuration * targetRate));

  const offlineCtx = new OfflineAudioContext(targetChannels, totalFrames, targetRate);

  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = speed;

  let currentNode: AudioNode = source;

  // 80 Hz high-pass rumble cleanup
  if (options.highPassFilter) {
    const hp = offlineCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 80;
    hp.Q.value = 0.707;
    currentNode.connect(hp);
    currentNode = hp;
  }

  // Subtle vocal clarity presence boost
  if (options.vocalPresence) {
    const eq = offlineCtx.createBiquadFilter();
    eq.type = 'peaking';
    eq.frequency.value = 3200;
    eq.Q.value = 1.1;
    eq.gain.value = 2.4;
    currentNode.connect(eq);
    currentNode = eq;
  }

  // Gentle studio voiceover dynamics
  if (options.gentleCompression) {
    const comp = offlineCtx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 16;
    comp.ratio.value = 2.6;
    comp.attack.value = 0.008;
    comp.release.value = 0.14;
    currentNode.connect(comp);
    currentNode = comp;
  }

  // Fade in / fade out envelope
  const gainNode = offlineCtx.createGain();
  const fadeInSec = Math.min(outputDuration * 0.25, Math.max(0, options.fadeInMs) / 1000);
  const fadeOutSec = Math.min(outputDuration * 0.25, Math.max(0, options.fadeOutMs) / 1000);

  if (fadeInSec > 0.001) {
    gainNode.gain.setValueAtTime(0.0001, 0);
    gainNode.gain.linearRampToValueAtTime(1.0, fadeInSec);
  } else {
    gainNode.gain.setValueAtTime(1.0, 0);
  }

  if (fadeOutSec > 0.001 && outputDuration > fadeOutSec) {
    gainNode.gain.setValueAtTime(1.0, Math.max(fadeInSec, outputDuration - fadeOutSec));
    gainNode.gain.linearRampToValueAtTime(0.0001, outputDuration);
  }

  currentNode.connect(gainNode);
  gainNode.connect(offlineCtx.destination);
  source.start(0);

  const rendered = await offlineCtx.startRendering();

  // Optional -1.0 dBTP peak normalization
  if (options.normalizePeak) {
    let maxAbs = 0;
    for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
      const chData = rendered.getChannelData(ch);
      for (let i = 0; i < chData.length; i++) {
        const a = Math.abs(chData[i]);
        if (a > maxAbs) maxAbs = a;
      }
    }
    const ceiling = 0.89125; // -1.0 dBFS
    if (maxAbs > 0.0001) {
      const scale = ceiling / maxAbs;
      for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
        const chData = rendered.getChannelData(ch);
        for (let i = 0; i < chData.length; i++) {
          chData[i] = Math.max(-1, Math.min(1, chData[i] * scale));
        }
      }
    }
  }

  const wavBlob = encodeAudioBufferToWav(rendered, preset.bitDepth);
  return {
    blob: wavBlob,
    durationSec: rendered.duration,
    sizeBytes: wavBlob.size,
    preset,
  };
}

export function encodeAudioBufferToWav(buffer: AudioBuffer, bitDepth: 16 | 24 | 32): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const isFloat = bitDepth === 32;

  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, isFloat ? 3 : 1, true); // 3 = IEEE float, 1 = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      if (bitDepth === 16) {
        const s = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        view.setInt16(offset, Math.round(s), true);
        offset += 2;
      } else if (bitDepth === 24) {
        const s = Math.round(sample < 0 ? sample * 0x800000 : sample * 0x7fffff);
        view.setUint8(offset, s & 0xff);
        view.setUint8(offset + 1, (s >> 8) & 0xff);
        view.setUint8(offset + 2, (s >> 16) & 0xff);
        offset += 3;
      } else {
        view.setFloat32(offset, sample, true);
        offset += 4;
      }
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function stitchAudioBlobsOffline(blobs: Blob[], gapMs = 450): Promise<{ blob: Blob; durationSec: number }> {
  const decodedBuffers = await Promise.all(blobs.map((b) => decodeAudioBlob(b)));
  const sampleRate = 24000;
  const gapFrames = Math.floor((Math.max(0, gapMs) / 1000) * sampleRate);

  // Resample each buffer if needed via OfflineAudioContext
  const normalizedBuffers = await Promise.all(
    decodedBuffers.map(async (buf) => {
      if (buf.sampleRate === sampleRate && buf.numberOfChannels === 1) return buf;
      const frames = Math.max(1, Math.ceil(buf.duration * sampleRate));
      const ctx = new OfflineAudioContext(1, frames, sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      return ctx.startRendering();
    })
  );

  const totalFrames =
    normalizedBuffers.reduce((sum, b) => sum + b.length, 0) +
    Math.max(0, normalizedBuffers.length - 1) * gapFrames;

  const outCtx = new OfflineAudioContext(1, Math.max(1, totalFrames), sampleRate);
  const combined = outCtx.createBuffer(1, Math.max(1, totalFrames), sampleRate);
  const outData = combined.getChannelData(0);

  let writeOffset = 0;
  normalizedBuffers.forEach((buf, idx) => {
    outData.set(buf.getChannelData(0), writeOffset);
    writeOffset += buf.length;
    if (idx < normalizedBuffers.length - 1) {
      writeOffset += gapFrames;
    }
  });

  const wavBlob = encodeAudioBufferToWav(combined, 16);
  return { blob: wavBlob, durationSec: combined.duration };
}

export function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'voxforge-voiceover';
}

export async function saveBlobOffline(blob: Blob, filename: string, mimeType = 'audio/wav'): Promise<'picker' | 'download'> {
  const win = window as unknown as {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{ description: string; accept: Record<string, string[]> }>;
    }) => Promise<{
      createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
    }>;
  };

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const ext = filename.includes('.') ? `.${filename.split('.').pop()}` : '.wav';
      const handle = await win.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: ext === '.srt' ? 'SubRip Subtitles' : ext === '.txt' ? 'Script Text' : 'WAV Audio File',
            accept: { [mimeType]: [ext] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'picker';
    } catch (err) {
      // User cancelled Save As dialog — do not force fallback download
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'picker';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'download';
}

function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.floor((clamped - Math.floor(clamped)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function generateSrtContent(script: string, totalDurationSec: number): string {
  const cleaned = script.replace(/<[^>]+>/g, '').replace(/\|[^|]+\|/g, '').trim();
  const sentences = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return '';
  const totalChars = sentences.reduce((sum, s) => sum + s.length, 0) || 1;

  let cursor = 0;
  return sentences
    .map((sentence, idx) => {
      const sliceDur = (sentence.length / totalChars) * Math.max(1, totalDurationSec);
      const start = cursor;
      const end = idx === sentences.length - 1 ? totalDurationSec : cursor + sliceDur;
      cursor = end;
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${sentence}\n`;
    })
    .join('\n');
}

export function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
