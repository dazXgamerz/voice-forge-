export type StudioSection = 'narration' | 'dialogue' | 'voice-design' | 'batch' | 'library';

export type VoiceGender = 'female' | 'male' | 'child';

export interface LanguageOption {
  id: string;
  label: string;
  nativeName: string;
  region: string;
  stylePrompt: string;
}

export interface VoiceProfile {
  id: string;
  displayName: string;
  geminiVoice: string;
  fallbackCoreVoice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  gender: VoiceGender;
  timbre: string;
  ageRange: string;
  primaryUse: string;
  timbreDirection: string;
  auditionLine: string;
}

export interface AccentOption {
  id: string;
  label: string;
  region: string;
  stylePrompt: string;
}

export interface DeliveryPreset {
  id: string;
  label: string;
  category: string;
  description: string;
  stylePrompt: string;
  recommendedModel: 'lite' | 'studio';
}

export interface DialogueTurn {
  id: string;
  speaker: 'A' | 'B';
  text: string;
  cue?: string;
}

export interface BatchScene {
  id: string;
  title: string;
  text: string;
  voiceId: string;
  languageId: string;
  accentId: string;
  presetId: string;
  status: 'idle' | 'generating' | 'ready' | 'error';
  error?: string;
  audioBlob?: Blob;
  durationSec?: number;
}

export interface VoiceDesignConfig {
  baseVoiceId: string;
  genderLabel: VoiceGender;
  languageId: string;
  ageTimbre: string;
  vocalTexture: string;
  accentId: string;
  accentStrength: 'Subtle' | 'Natural' | 'Pronounced';
  pacing: string;
  emotion: string;
  personaPrompt: string;
}

export type ExportPresetId =
  | 'wav-48-24'
  | 'wav-44-16'
  | 'wav-48-32f'
  | 'wav-24-16';

export interface MasteringOptions {
  format: ExportPresetId;
  channels: 'mono' | 'stereo';
  normalizePeak: boolean;
  highPassFilter: boolean;
  vocalPresence: boolean;
  gentleCompression: boolean;
  fadeInMs: number;
  fadeOutMs: number;
  speedMultiplier: number;
}

export interface SavedTake {
  id: string;
  title: string;
  mode: 'narration' | 'dialogue' | 'voice-design' | 'batch';
  scriptPreview: string;
  fullScript: string;
  voiceSummary: string;
  accentLabel: string;
  styleSummary: string;
  modelUsed: string;
  durationSec: number;
  createdAt: number;
  audioBlob: Blob;
}
