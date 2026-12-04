import { useState } from 'react';
import { AlertCircle, Loader2, Play, Wand2 } from 'lucide-react';
import { ACCENT_OPTIONS, EMOTION_OPTIONS, LANGUAGE_OPTIONS, PACE_OPTIONS, VOICE_CATALOG } from '../data/voices';
import type { SavedTake, VoiceDesignConfig } from '../types/studio';
import { generateSingleSpeech } from '../utils/ttsApi';

interface VoiceDesignWorkspaceProps {
  onTakeCreated: (take: SavedTake) => void;
}

const AGE_TIMBRES = [
  'Little Child (5–7 yrs)',
  'Child (8–10 yrs)',
  'Pre-Teen (11–13 yrs)',
  'Youthful (Early 20s)',
  'Young Adult (Late 20s–30s)',
  'Mature Studio (40s)',
  'Seasoned Narrator (50s)',
  'Dignified Senior (65+)',
];

const VOCAL_TEXTURES = [
  'Bright, playful high-pitched child voice',
  'Warm, resonant baritone',
  'Smooth velvet alto',
  'Crisp, bright mezzo-soprano',
  'High-energy gaming & esports caster projection',
  'Gravelly, weathered bass',
  'Soft, breathy close-mic tone',
  'Articulate, balanced broadcast tenor',
  'Energetic, crisp conversational timbre',
];

const PERSONA_TEMPLATES: Array<{
  name: string;
  config: Partial<VoiceDesignConfig>;
  sampleText: string;
}> = [
  {
    name: 'Late-Night Radio Host',
    config: {
      baseVoiceId: 'enceladus',
      genderLabel: 'male',
      ageTimbre: 'Mature Studio (40s)',
      vocalTexture: 'Soft, breathy close-mic tone',
      accentId: 'us-general',
      accentStrength: 'Natural',
      pacing: 'slow',
      emotion: 'warm',
      personaPrompt: 'Intimate midnight FM jazz radio announcer, velvety warmth, subtle reassuring smile, close microphone proximity',
    },
    sampleText: 'You are tuned to midnight sessions. Rain is tapping against the studio glass, and we have forty minutes of uninterrupted vinyl ahead.',
  },
  {
    name: 'Scottish Museum Historian',
    config: {
      baseVoiceId: 'gacrux',
      genderLabel: 'male',
      ageTimbre: 'Dignified Senior (65+)',
      vocalTexture: 'Warm, resonant baritone',
      accentId: 'uk-scottish',
      accentStrength: 'Pronounced',
      pacing: 'measured',
      emotion: 'serious',
      personaPrompt: 'Distinguished Edinburgh historian leading an audio gallery tour, crisp consonants, affectionate storytelling cadence',
    },
    sampleText: 'Step closer to the bronze astrolabe in the corner case. Crafted in sixteen forty-two, its brass rings still turn with astonishing precision.',
  },
  {
    name: 'Luxury Design Director',
    config: {
      baseVoiceId: 'despina',
      genderLabel: 'female',
      ageTimbre: 'Mature Studio (40s)',
      vocalTexture: 'Smooth velvet alto',
      accentId: 'french-en',
      accentStrength: 'Natural',
      pacing: 'measured',
      emotion: 'authoritative',
      personaPrompt: 'Poised Parisian architectural and timepiece brand director, effortless elegance, calm deliberate phrasing',
    },
    sampleText: 'True minimalism is never empty. Every curve of brushed titanium answers a quiet question of balance, light, and proportion.',
  },
  {
    name: 'Energetic Tech Educator',
    config: {
      baseVoiceId: 'leda',
      genderLabel: 'female',
      ageTimbre: 'Young Adult (Late 20s–30s)',
      vocalTexture: 'Crisp, bright mezzo-soprano',
      accentId: 'indian',
      accentStrength: 'Natural',
      pacing: 'brisk',
      emotion: 'enthusiastic',
      personaPrompt: 'Approachable, sharp engineering instructor explaining complex workflows with clarity, upbeat rhythm, and natural curiosity',
    },
    sampleText: 'Let us trace the entire offline audio pipeline in sixty seconds—from raw synthesis straight to twenty-four-bit mastered WAV output.',
  },
  {
    name: 'Animated Child Hero',
    config: {
      baseVoiceId: 'child-mia',
      genderLabel: 'child',
      languageId: 'en',
      ageTimbre: 'Child (8–10 yrs)',
      vocalTexture: 'Bright, playful high-pitched child voice',
      accentId: 'us-general',
      accentStrength: 'Natural',
      pacing: 'brisk',
      emotion: 'playful',
      personaPrompt: 'Adventurous 8-year-old cartoon protagonist, high cheerful child voice, full of curiosity and bright giggling excitement',
    },
    sampleText: 'Hold on tight! My cardboard spaceship just lit up all the dashboard buttons and I think we are about to blast off into the clouds!',
  },
  {
    name: 'Esports Hype Caster',
    config: {
      baseVoiceId: 'fenrir',
      genderLabel: 'male',
      languageId: 'en',
      ageTimbre: 'Young Adult (Late 20s–30s)',
      vocalTexture: 'High-energy gaming & esports caster projection',
      accentId: 'us-general',
      accentStrength: 'Natural',
      pacing: 'fast',
      emotion: 'hyped',
      personaPrompt: 'Championship arena esports shoutcaster, explosive vocal hype, razor-sharp play-by-play speed with electrifying crescendos',
    },
    sampleText: 'One versus four on match point! He dashes through the smoke, takes down two—flips the angle and lands the headshot to win the entire tournament!',
  },
];

export function VoiceDesignWorkspace({ onTakeCreated }: VoiceDesignWorkspaceProps) {
  const [title, setTitle] = useState('Custom Voice Design — Take 1');
  const [config, setConfig] = useState<VoiceDesignConfig>({
    baseVoiceId: 'despina',
    genderLabel: 'female',
    languageId: 'en',
    ageTimbre: 'Mature Studio (40s)',
    vocalTexture: 'Smooth velvet alto',
    accentId: 'uk-rp',
    accentStrength: 'Natural',
    pacing: 'measured',
    emotion: 'warm',
    personaPrompt:
      'Refined documentary and brand narrator with calm precision, warm chest resonance, and effortless phrasing.',
  });
  const [script, setScript] = useState(
    'Every great story begins with a voice listeners trust. Shape tone, texture, accent, and cadence from scratch, then export broadcast-grade masters offline.'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredFoundationVoices = VOICE_CATALOG.filter((v) => v.gender === config.genderLabel);

  const applyTemplate = (tpl: (typeof PERSONA_TEMPLATES)[number]) => {
    setTitle(`Custom Voice — ${tpl.name}`);
    setConfig((prev) => ({ ...prev, ...tpl.config }));
    setScript(tpl.sampleText);
  };

  const handleSynthesize = async () => {
    if (!script.trim()) {
      setError('Enter sample text to synthesize your custom voice.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    try {
      const baseVoice = VOICE_CATALOG.find((v) => v.id === config.baseVoiceId) ?? VOICE_CATALOG[0];
      const language = LANGUAGE_OPTIONS.find((l) => l.id === config.languageId) ?? LANGUAGE_OPTIONS[0];
      const accent = ACCENT_OPTIONS.find((a) => a.id === config.accentId) ?? ACCENT_OPTIONS[0];
      const pace = PACE_OPTIONS.find((p) => p.id === config.pacing);
      const emotion = EMOTION_OPTIONS.find((e) => e.id === config.emotion);

      const accentText =
        config.accentId === 'native-default'
          ? accent.stylePrompt
          : config.accentStrength === 'Pronounced'
            ? `pronounced, authentic ${accent.stylePrompt}`
            : config.accentStrength === 'Subtle'
              ? `subtle ${accent.stylePrompt}`
              : accent.stylePrompt;

      const composedStyle = [
        language.stylePrompt,
        config.genderLabel === 'child' ? 'authentic young child voice' : `${config.genderLabel} voice`,
        config.ageTimbre,
        config.vocalTexture,
        accentText,
        emotion?.prompt || '',
        pace?.prompt || '',
        config.personaPrompt.trim(),
      ]
        .filter(Boolean)
        .join('; ');

      const result = await generateSingleSpeech({
        text: script.trim(),
        voiceName: baseVoice.geminiVoice,
        fallbackVoiceName: baseVoice.fallbackCoreVoice,
        style: composedStyle,
        modelTier: 'studio',
      });

      const genderTitle =
        config.genderLabel === 'child' ? 'Child' : config.genderLabel === 'female' ? 'Female' : 'Male';

      onTakeCreated({
        id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim() || 'Custom Designed Voice',
        mode: 'voice-design',
        scriptPreview: script.trim().slice(0, 140),
        fullScript: script.trim(),
        voiceSummary: `Custom ${genderTitle} (${baseVoice.displayName.split(' ')[0]})`,
        accentLabel: `${language.label} · ${accent.label}`,
        styleSummary: `${config.vocalTexture} · ${config.ageTimbre}`,
        modelUsed: result.modelUsed,
        durationSec: result.durationSec,
        createdAt: Date.now(),
        audioBlob: result.audioBlob,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Custom voice synthesis failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-50 dark:bg-[#0B0D11]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#11141B] flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[200px] flex-1">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Custom voice project title"
            className="w-full bg-transparent text-base font-semibold text-neutral-900 dark:text-white focus:outline-none"
          />
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Prompt bespoke male or female voice personas from scratch by combining timbre, age, accent, and vocal direction
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {PERSONA_TEMPLATES.map((tpl) => (
            <button
              key={tpl.name}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#161A24] text-neutral-700 dark:text-neutral-300 hover:border-amber-600 dark:hover:border-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tpl.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Voice Sculpting Controls */}
          <div className="lg:col-span-6 space-y-5 p-5 rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F]">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-white">
              <Wand2 className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Voice Architecture</span>
            </div>

            {/* Gender Base */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Voice Type</span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#191D27] border border-neutral-200 dark:border-[#262C3A]">
                  {(['female', 'male', 'child'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        const firstMatch = VOICE_CATALOG.find((v) => v.gender === g);
                        setConfig((prev) => ({
                          ...prev,
                          genderLabel: g,
                          baseVoiceId: firstMatch?.id ?? prev.baseVoiceId,
                          ageTimbre: g === 'child' ? 'Child (8–10 yrs)' : prev.ageTimbre,
                        }));
                      }}
                      className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                        config.genderLabel === g
                          ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Foundation Voice
                </label>
                <select
                  value={config.baseVoiceId}
                  onChange={(e) => setConfig((prev) => ({ ...prev, baseVoiceId: e.target.value }))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {filteredFoundationVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Language */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Language</label>
              <select
                value={config.languageId}
                onChange={(e) => setConfig((prev) => ({ ...prev, languageId: e.target.value }))}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label === l.nativeName ? l.label : `${l.label} (${l.nativeName})`}
                  </option>
                ))}
              </select>
            </div>

            {/* Age & Texture */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Age Timbre</label>
                <select
                  value={config.ageTimbre}
                  onChange={(e) => setConfig((prev) => ({ ...prev, ageTimbre: e.target.value }))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {AGE_TIMBRES.map((age) => (
                    <option key={age} value={age}>
                      {age}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Vocal Texture</label>
                <select
                  value={config.vocalTexture}
                  onChange={(e) => setConfig((prev) => ({ ...prev, vocalTexture: e.target.value }))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {VOCAL_TEXTURES.map((tex) => (
                    <option key={tex} value={tex}>
                      {tex}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Accent & Strength */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Accent</label>
                <select
                  value={config.accentId}
                  onChange={(e) => setConfig((prev) => ({ ...prev, accentId: e.target.value }))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {ACCENT_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Accent Strength</label>
                <select
                  value={config.accentStrength}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      accentStrength: e.target.value as VoiceDesignConfig['accentStrength'],
                    }))
                  }
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  <option value="Subtle">Subtle</option>
                  <option value="Natural">Natural</option>
                  <option value="Pronounced">Pronounced</option>
                </select>
              </div>
            </div>

            {/* Emotion & Pacing */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Emotion</label>
                <select
                  value={config.emotion}
                  onChange={(e) => setConfig((prev) => ({ ...prev, emotion: e.target.value }))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {EMOTION_OPTIONS.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Pacing</label>
                <select
                  value={config.pacing}
                  onChange={(e) => setConfig((prev) => ({ ...prev, pacing: e.target.value }))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {PACE_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Freeform Persona Brief */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Custom Persona Description
              </label>
              <textarea
                rows={4}
                value={config.personaPrompt}
                onChange={(e) => setConfig((prev) => ({ ...prev, personaPrompt: e.target.value }))}
                placeholder="Describe vocal personality, microphone proximity, resonance, and speaking character..."
                className="w-full px-3 py-2 text-xs leading-5 rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500 resize-none"
              />
            </div>
          </div>

          {/* Right: Test Script Canvas */}
          <div className="lg:col-span-6 flex flex-col p-5 rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">Audition &amp; Render Script</h3>
              <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                {script.length} chars
              </span>
            </div>

            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={10}
              placeholder="Write the script you want your designed voice persona to perform..."
              className="flex-1 w-full p-3.5 rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0E1118] text-[15px] leading-7 text-neutral-900 dark:text-[#ECEEF2] focus:outline-none focus:border-amber-500 resize-none"
            />

            {error && (
              <div className="mt-4 flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-red-500/35 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-[#222733] flex items-center justify-between gap-3">
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                Uses Expressive Studio Voice Design
              </span>
              <button
                type="button"
                onClick={handleSynthesize}
                disabled={isGenerating || !script.trim()}
                className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Designing Voice...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Synthesize Custom Voice</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
