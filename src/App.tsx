import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { AudioTransportBar } from './components/AudioTransportBar';
import { BatchQueueWorkspace } from './components/BatchQueueWorkspace';
import { DialogueWorkspace } from './components/DialogueWorkspace';
import { ExportModal } from './components/ExportModal';
import { LibraryWorkspace } from './components/LibraryWorkspace';
import { NarrationWorkspace } from './components/NarrationWorkspace';
import { VoiceDesignWorkspace } from './components/VoiceDesignWorkspace';
import { VoiceSelectorPanel } from './components/VoiceSelectorPanel';
import {
  ACCENT_OPTIONS,
  buildVoiceStylePrompt,
  DELIVERY_PRESETS,
  LANGUAGE_OPTIONS,
  SAMPLE_NARRATION_SCRIPTS,
  VOICE_CATALOG,
} from './data/voices';
import type { SavedTake, StudioSection, VoiceProfile } from './types/studio';
import { clearAllTakesLocally, deleteTakeLocally, loadAllTakes, saveTakeLocally } from './utils/localLibrary';
import { generateSingleSpeech } from './utils/ttsApi';

const NAV_ITEMS: Array<{ id: StudioSection; label: string }> = [
  { id: 'narration', label: 'Narration' },
  { id: 'dialogue', label: 'Dialogue' },
  { id: 'voice-design', label: 'Voice Design' },
  { id: 'batch', label: 'Batch Queue' },
  { id: 'library', label: 'Library' },
];

export default function App() {
  const [section, setSection] = useState<StudioSection>('narration');

  // Theme state (defaults to dark for extended editing sessions)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voxforge-theme') !== 'light';
    } catch {
      return true;
    }
  });

  // Narration Studio state
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('kore');
  const [title, setTitle] = useState<string>('Documentary Opening — Take 1');
  const [script, setScript] = useState<string>(SAMPLE_NARRATION_SCRIPTS[0].text);
  const [presetId, setPresetId] = useState<string>('documentary');
  const [languageId, setLanguageId] = useState<string>('en');
  const [accentId, setAccentId] = useState<string>('uk-rp');
  const [accentStrength, setAccentStrength] = useState<'Subtle' | 'Natural' | 'Pronounced'>('Natural');
  const [emotionId, setEmotionId] = useState<string>('balanced');
  const [paceId, setPaceId] = useState<string>('natural');
  const [modelTier, setModelTier] = useState<'lite' | 'studio'>('lite');
  const [customDirection, setCustomDirection] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [narrationError, setNarrationError] = useState<string | null>(null);

  // Voice Audition state
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);
  const auditionCacheRef = useRef<Map<string, string>>(new Map());
  const [auditioningVoiceId, setAuditioningVoiceId] = useState<string | null>(null);
  const [playingAuditionVoiceId, setPlayingAuditionVoiceId] = useState<string | null>(null);

  // Saved Takes & Active Transport Take
  const [takes, setTakes] = useState<SavedTake[]>([]);
  const [activeTake, setActiveTake] = useState<SavedTake | null>(null);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  const selectedVoice = useMemo(
    () => VOICE_CATALOG.find((v) => v.id === selectedVoiceId) ?? VOICE_CATALOG[0],
    [selectedVoiceId]
  );

  // Sync theme with <html> class and localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('voxforge-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Load locally saved offline takes from IndexedDB
  useEffect(() => {
    let mounted = true;
    loadAllTakes().then((saved) => {
      if (!mounted) return;
      setTakes(saved);
      if (saved.length > 0) {
        setActiveTake(saved[0]);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Cleanup audition object URLs on unmount
  useEffect(() => {
    const cache = auditionCacheRef.current;
    return () => {
      auditionAudioRef.current?.pause();
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, []);

  // Windows desktop keyboard shortcuts: Ctrl+Shift+D (theme), Ctrl+E (export)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setIsDark((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'e') {
        if (activeTake) {
          e.preventDefault();
          setIsExportOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTake]);

  const stopAudition = useCallback(() => {
    if (auditionAudioRef.current) {
      auditionAudioRef.current.pause();
      auditionAudioRef.current.currentTime = 0;
    }
    setPlayingAuditionVoiceId(null);
  }, []);

  const handleAuditionVoice = useCallback(
    async (voice: VoiceProfile) => {
      stopAudition();
      const cacheKey = `${voice.id}:${accentId}`;
      const cachedUrl = auditionCacheRef.current.get(cacheKey);

      const playUrl = (url: string) => {
        const audio = new Audio(url);
        auditionAudioRef.current = audio;
        setPlayingAuditionVoiceId(voice.id);
        audio.onended = () => setPlayingAuditionVoiceId(null);
        audio.onerror = () => setPlayingAuditionVoiceId(null);
        audio.play().catch(() => setPlayingAuditionVoiceId(null));
      };

      if (cachedUrl) {
        playUrl(cachedUrl);
        return;
      }

      setAuditioningVoiceId(voice.id);
      setNarrationError(null);
      try {
        const accent = ACCENT_OPTIONS.find((a) => a.id === accentId) ?? ACCENT_OPTIONS[0];
        const result = await generateSingleSpeech({
          text: voice.auditionLine,
          voiceName: voice.geminiVoice,
          fallbackVoiceName: voice.fallbackCoreVoice,
          style: `${voice.timbreDirection}; ${accent.stylePrompt}; natural studio voice sample`,
          modelTier: voice.gender === 'child' ? 'studio' : 'lite',
        });
        const url = URL.createObjectURL(result.audioBlob);
        auditionCacheRef.current.set(cacheKey, url);
        playUrl(url);
      } catch (err) {
        setNarrationError(err instanceof Error ? err.message : 'Unable to preview voice.');
      } finally {
        setAuditioningVoiceId(null);
      }
    },
    [accentId, stopAudition]
  );

  const handleTakeCreated = useCallback((take: SavedTake) => {
    setActiveTake(take);
    setTakes((prev) => [take, ...prev]);
    saveTakeLocally(take);
  }, []);

  const handleGenerateNarration = useCallback(async () => {
    if (!script.trim() || isGenerating) return;
    stopAudition();
    setIsGenerating(true);
    setNarrationError(null);

    try {
      const style = buildVoiceStylePrompt({
        voice: selectedVoice,
        languageId,
        accentId,
        accentStrength,
        presetId,
        emotionId,
        paceId,
        customDirection,
      });

      const hasExpressiveTags = /<(breath|laugh|gasp)>/i.test(script);
      const effectiveTier = hasExpressiveTags || selectedVoice.gender === 'child' ? 'studio' : modelTier;

      const result = await generateSingleSpeech({
        text: script.trim(),
        voiceName: selectedVoice.geminiVoice,
        fallbackVoiceName: selectedVoice.fallbackCoreVoice,
        style,
        modelTier: effectiveTier,
      });

      const language = LANGUAGE_OPTIONS.find((l) => l.id === languageId) ?? LANGUAGE_OPTIONS[0];
      const accent = ACCENT_OPTIONS.find((a) => a.id === accentId) ?? ACCENT_OPTIONS[0];
      const preset = DELIVERY_PRESETS.find((p) => p.id === presetId) ?? DELIVERY_PRESETS[0];

      const newTake: SavedTake = {
        id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim() || `${selectedVoice.displayName.split(' ')[0]} — ${preset.label}`,
        mode: 'narration',
        scriptPreview: script.trim().slice(0, 140),
        fullScript: script.trim(),
        voiceSummary: selectedVoice.displayName,
        accentLabel: `${language.label} · ${accent.label}`,
        styleSummary: preset.label,
        modelUsed: result.modelUsed,
        durationSec: result.durationSec,
        createdAt: Date.now(),
        audioBlob: result.audioBlob,
      };

      handleTakeCreated(newTake);
    } catch (err) {
      setNarrationError(err instanceof Error ? err.message : 'Voiceover synthesis failed.');
    } finally {
      setIsGenerating(false);
    }
  }, [
    script,
    isGenerating,
    stopAudition,
    selectedVoice,
    languageId,
    accentId,
    accentStrength,
    presetId,
    emotionId,
    paceId,
    customDirection,
    modelTier,
    title,
    handleTakeCreated,
  ]);

  const handleApplySample = useCallback((sample: (typeof SAMPLE_NARRATION_SCRIPTS)[number]) => {
    setTitle(sample.label);
    setScript(sample.text);
    setPresetId(sample.presetId);
    setLanguageId(sample.languageId);
    setAccentId(sample.accentId);
    setSelectedVoiceId(sample.voiceId);
    const preset = DELIVERY_PRESETS.find((p) => p.id === sample.presetId);
    if (preset) setModelTier(preset.recommendedModel);
  }, []);

  const handleDeleteTake = useCallback(
    (id: string) => {
      setTakes((prev) => prev.filter((t) => t.id !== id));
      if (activeTake?.id === id) {
        setActiveTake(null);
      }
      deleteTakeLocally(id);
    },
    [activeTake]
  );

  const handleClearLibrary = useCallback(() => {
    setTakes([]);
    setActiveTake(null);
    clearAllTakesLocally();
  }, []);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-neutral-50 dark:bg-[#0B0D11] text-neutral-900 dark:text-[#ECEEF2]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-5 sm:px-6 border-b border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#11141B]">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setSection('narration')}
          className="font-display text-lg font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
        >
          VoxForge
        </button>

        {/* Zone 2: 5 clean single-line navigation links */}
        <nav
          aria-label="Studio modes"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar h-full"
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`relative h-full flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-neutral-900 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <span>
                  {item.label}
                  {item.id === 'library' && takes.length > 0 ? ` (${takes.length})` : ''}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-amber-600 dark:bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme switch + Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsDark((prev) => !prev)}
            title={isDark ? 'Switch to Light Mode (Ctrl+Shift+D)' : 'Switch to Dark Mode (Ctrl+Shift+D)'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 rounded-lg flex items-center justify-center border border-neutral-200 dark:border-[#262C3A] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1B202C] transition-colors shrink-0 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            disabled={!activeTake}
            className="hidden sm:flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-neutral-900 hover:bg-neutral-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export WAV</span>
          </button>
        </div>
      </header>

      {/* Active Studio Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {section === 'narration' && (
          <>
            <VoiceSelectorPanel
              selectedVoiceId={selectedVoiceId}
              onSelectVoice={setSelectedVoiceId}
              auditioningVoiceId={auditioningVoiceId}
              playingAuditionVoiceId={playingAuditionVoiceId}
              onAuditionVoice={handleAuditionVoice}
              onStopAudition={stopAudition}
            />
            <NarrationWorkspace
              selectedVoice={selectedVoice}
              title={title}
              onChangeTitle={setTitle}
              script={script}
              onChangeScript={setScript}
              presetId={presetId}
              onChangePresetId={(id) => {
                setPresetId(id);
                const found = DELIVERY_PRESETS.find((p) => p.id === id);
                if (found) setModelTier(found.recommendedModel);
              }}
              languageId={languageId}
              onChangeLanguageId={(id) => {
                setLanguageId(id);
                if (id !== 'en' && accentId !== 'native-default') {
                  setAccentId('native-default');
                }
              }}
              accentId={accentId}
              onChangeAccentId={setAccentId}
              accentStrength={accentStrength}
              onChangeAccentStrength={setAccentStrength}
              emotionId={emotionId}
              onChangeEmotionId={setEmotionId}
              paceId={paceId}
              onChangePaceId={setPaceId}
              modelTier={modelTier}
              onChangeModelTier={setModelTier}
              customDirection={customDirection}
              onChangeCustomDirection={setCustomDirection}
              isGenerating={isGenerating}
              error={narrationError}
              onGenerate={handleGenerateNarration}
              onApplySample={handleApplySample}
            />
          </>
        )}

        {section === 'dialogue' && <DialogueWorkspace onTakeCreated={handleTakeCreated} />}

        {section === 'voice-design' && <VoiceDesignWorkspace onTakeCreated={handleTakeCreated} />}

        {section === 'batch' && (
          <BatchQueueWorkspace
            onLoadTake={(take) => setActiveTake(take)}
            onTakeCreated={(take) => {
              handleTakeCreated(take);
              setIsExportOpen(true);
            }}
          />
        )}

        {section === 'library' && (
          <LibraryWorkspace
            takes={takes}
            activeTakeId={activeTake?.id ?? null}
            onSelectTake={(take) => setActiveTake(take)}
            onExportTake={(take) => {
              setActiveTake(take);
              setIsExportOpen(true);
            }}
            onDeleteTake={handleDeleteTake}
            onClearAll={handleClearLibrary}
            onGoToNarration={() => setSection('narration')}
          />
        )}
      </main>

      {/* Bottom Interactive Waveform & Transport Deck */}
      <AudioTransportBar
        activeTake={activeTake}
        isDark={isDark}
        onOpenExport={() => setIsExportOpen(true)}
      />

      {/* Offline Mastering & Export Modal */}
      <ExportModal
        take={activeTake}
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />
    </div>
  );
}
