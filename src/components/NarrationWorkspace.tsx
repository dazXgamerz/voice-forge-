import { useEffect, useRef } from 'react';
import { AlertCircle, Eraser, Loader2, Play, Sparkles } from 'lucide-react';
import {
  ACCENT_OPTIONS,
  DELIVERY_PRESETS,
  EMOTION_OPTIONS,
  LANGUAGE_OPTIONS,
  PACE_OPTIONS,
  SAMPLE_NARRATION_SCRIPTS,
} from '../data/voices';
import type { VoiceProfile } from '../types/studio';

interface NarrationWorkspaceProps {
  selectedVoice: VoiceProfile;
  title: string;
  onChangeTitle: (val: string) => void;
  script: string;
  onChangeScript: (val: string) => void;
  presetId: string;
  onChangePresetId: (id: string) => void;
  languageId: string;
  onChangeLanguageId: (id: string) => void;
  accentId: string;
  onChangeAccentId: (id: string) => void;
  accentStrength: 'Subtle' | 'Natural' | 'Pronounced';
  onChangeAccentStrength: (val: 'Subtle' | 'Natural' | 'Pronounced') => void;
  emotionId: string;
  onChangeEmotionId: (id: string) => void;
  paceId: string;
  onChangePaceId: (id: string) => void;
  modelTier: 'lite' | 'studio';
  onChangeModelTier: (tier: 'lite' | 'studio') => void;
  customDirection: string;
  onChangeCustomDirection: (val: string) => void;
  isGenerating: boolean;
  error: string | null;
  onGenerate: () => void;
  onApplySample: (sample: (typeof SAMPLE_NARRATION_SCRIPTS)[number]) => void;
}

const EXPRESSIVE_CUES = [
  { label: 'Breath', token: ' <breath> ' },
  { label: 'Short Pause', token: '... ' },
  { label: 'Laugh', token: ' <laugh> ' },
  { label: 'Gasp', token: ' <gasp> ' },
];

export function NarrationWorkspace({
  selectedVoice,
  title,
  onChangeTitle,
  script,
  onChangeScript,
  presetId,
  onChangePresetId,
  languageId,
  onChangeLanguageId,
  accentId,
  onChangeAccentId,
  accentStrength,
  onChangeAccentStrength,
  emotionId,
  onChangeEmotionId,
  paceId,
  onChangePaceId,
  modelTier,
  onChangeModelTier,
  customDirection,
  onChangeCustomDirection,
  isGenerating,
  error,
  onGenerate,
  onApplySample,
}: NarrationWorkspaceProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activePreset = DELIVERY_PRESETS.find((p) => p.id === presetId) ?? DELIVERY_PRESETS[0];
  const activeLanguage = LANGUAGE_OPTIONS.find((l) => l.id === languageId) ?? LANGUAGE_OPTIONS[0];
  const activeAccent = ACCENT_OPTIONS.find((a) => a.id === accentId) ?? ACCENT_OPTIONS[0];
  const presetCategories = Array.from(new Set(DELIVERY_PRESETS.map((p) => p.category)));

  const charCount = script.length;
  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
  const estSeconds = Math.max(0, Math.round((wordCount / 145) * 60));

  // Ctrl+Enter / Cmd+Enter to synthesize immediately
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isGenerating && script.trim()) {
        e.preventDefault();
        onGenerate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isGenerating, script, onGenerate]);

  const insertCue = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChangeScript(script + token);
      return;
    }
    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const next = script.slice(0, start) + token + script.slice(end);
    onChangeScript(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
      {/* Main Script Editor Column */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-neutral-50 dark:bg-[#0B0D11]">
        {/* Top Script Meta Bar */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#1E232F] flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              value={title}
              onChange={(e) => onChangeTitle(e.target.value)}
              placeholder="Untitled Voiceover Take"
              aria-label="Take title"
              className="w-full bg-transparent text-base font-semibold text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none"
            />
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="text-neutral-700 dark:text-neutral-300 font-medium">{selectedVoice.displayName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeLanguage.label}</span>
              <span aria-hidden="true">·</span>
              <span>{activeAccent.label}</span>
              <span aria-hidden="true">·</span>
              <span>{activePreset.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="sample-script-select" className="sr-only">
              Load sample script
            </label>
            <select
              id="sample-script-select"
              defaultValue=""
              onChange={(e) => {
                const chosen = SAMPLE_NARRATION_SCRIPTS.find((s) => s.label === e.target.value);
                if (chosen) onApplySample(chosen);
                e.currentTarget.value = '';
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-white dark:bg-[#141821] text-neutral-700 dark:text-neutral-300 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 cursor-pointer"
            >
              <option value="" disabled>
                Load sample script...
              </option>
              {SAMPLE_NARRATION_SCRIPTS.map((s) => (
                <option key={s.label} value={s.label}>
                  {s.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onChangeScript('')}
              disabled={!script}
              title="Clear script"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Expressive Cue Insertion Strip */}
        <div className="px-6 py-2.5 border-b border-neutral-200/70 dark:border-[#1A1E29] flex flex-wrap items-center justify-between gap-2 bg-white/60 dark:bg-[#0F1218]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-1">Insert cue:</span>
            {EXPRESSIVE_CUES.map((cue) => (
              <button
                key={cue.label}
                type="button"
                onClick={() => insertCue(cue.token)}
                className="px-2.5 py-1 text-xs rounded-md border border-neutral-200 dark:border-[#262C3A] bg-white dark:bg-[#161A24] text-neutral-700 dark:text-neutral-300 hover:border-amber-600 dark:hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {cue.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            Ctrl + Enter to render
          </span>
        </div>

        {/* Script Textarea */}
        <div className="flex-1 min-h-[240px] flex flex-col p-6">
          <textarea
            ref={textareaRef}
            value={script}
            onChange={(e) => onChangeScript(e.target.value)}
            placeholder="Write or paste your voiceover script here. Use natural punctuation for phrasing, or insert cues like <breath> and <laugh> for expressive studio reads..."
            aria-label="Voiceover script"
            className="flex-1 w-full resize-none bg-transparent text-[15px] leading-7 text-neutral-900 dark:text-[#ECEEF2] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none"
          />

          {error && (
            <div className="mt-4 flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-red-500/35 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Bottom Action Strip */}
        <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#10131A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            <span>{wordCount} words</span>
            <span aria-hidden="true">·</span>
            <span>{charCount.toLocaleString()} / 6,000 chars</span>
            <span aria-hidden="true">·</span>
            <span>Est. {estSeconds}s</span>
          </div>

          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !script.trim()}
            className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Synthesizing Voiceover...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Generate Voiceover</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Right Voice Direction & Accent Inspector */}
      <aside className="w-full xl:w-[356px] shrink-0 border-t xl:border-t-0 xl:border-l border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#11141B] overflow-y-auto p-5 space-y-6">
        {/* Voiceover Mode */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <label htmlFor="delivery-mode-select" className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Voiceover Mode
            </label>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">{activePreset.category}</span>
          </div>
          <select
            id="delivery-mode-select"
            value={presetId}
            onChange={(e) => onChangePresetId(e.target.value)}
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 cursor-pointer"
          >
            {presetCategories.map((cat) => (
              <optgroup key={cat} label={cat}>
                {DELIVERY_PRESETS.filter((p) => p.category === cat).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">{activePreset.description}</p>
        </div>

        <hr className="border-neutral-200 dark:border-[#202532]" />

        {/* Language & Accent Settings */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor="language-select" className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Language
              </label>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">{activeLanguage.region}</span>
            </div>
            <select
              id="language-select"
              value={languageId}
              onChange={(e) => onChangeLanguageId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label === lang.nativeName ? lang.label : `${lang.label} (${lang.nativeName})`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor="accent-select" className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Accent &amp; Dialect
              </label>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">{activeAccent.region}</span>
            </div>
            <select
              id="accent-select"
              value={accentId}
              onChange={(e) => onChangeAccentId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 cursor-pointer"
            >
              {ACCENT_OPTIONS.map((accent) => (
                <option key={accent.id} value={accent.id}>
                  {accent.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs text-neutral-600 dark:text-neutral-400">Accent Strength</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#191D27] border border-neutral-200 dark:border-[#262C3A]">
              {(['Subtle', 'Natural', 'Pronounced'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => onChangeAccentStrength(level)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    accentStrength === level
                      ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-neutral-200 dark:border-[#202532]" />

        {/* Emotion & Speaking Pace */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="emotion-select" className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Emotional Tone
            </label>
            <select
              id="emotion-select"
              value={emotionId}
              onChange={(e) => onChangeEmotionId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 cursor-pointer"
            >
              {EMOTION_OPTIONS.map((em) => (
                <option key={em.id} value={em.id}>
                  {em.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pace-select" className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Speaking Pace
            </label>
            <select
              id="pace-select"
              value={paceId}
              onChange={(e) => onChangePaceId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 cursor-pointer"
            >
              {PACE_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <hr className="border-neutral-200 dark:border-[#202532]" />

        {/* Synthesis Engine Tier */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            Synthesis Profile
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#191D27] border border-neutral-200 dark:border-[#262C3A]">
            <button
              type="button"
              onClick={() => onChangeModelTier('lite')}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                modelTier === 'lite'
                  ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              Standard Fast
            </button>
            <button
              type="button"
              onClick={() => onChangeModelTier('studio')}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                modelTier === 'studio'
                  ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Expressive Pro</span>
            </button>
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {modelTier === 'studio'
              ? 'Best for nuanced acting, whispered reads, and scripted vocal cues like <breath> or <laugh>.'
              : 'Fast, low-latency studio synthesis ideal for narration, articles, tutorials, and promos.'}
          </p>
        </div>

        {/* Custom Performance Notes */}
        <div className="space-y-1.5">
          <label htmlFor="custom-direction" className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            Custom Director Notes
          </label>
          <textarea
            id="custom-direction"
            rows={3}
            value={customDirection}
            onChange={(e) => onChangeCustomDirection(e.target.value)}
            placeholder="Optional: e.g. Soft smile on the opening line, emphasize the final sentence..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 resize-none"
          />
        </div>
      </aside>
    </div>
  );
}
