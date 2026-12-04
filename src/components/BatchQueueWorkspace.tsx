import { useState } from 'react';
import { AlertCircle, CheckCircle2, Layers, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import { ACCENT_OPTIONS, buildVoiceStylePrompt, DELIVERY_PRESETS, LANGUAGE_OPTIONS, VOICE_CATALOG } from '../data/voices';
import type { BatchScene, SavedTake } from '../types/studio';
import { formatTimecode, stitchAudioBlobsOffline } from '../utils/audioExport';
import { generateSingleSpeech } from '../utils/ttsApi';

interface BatchQueueWorkspaceProps {
  onLoadTake: (take: SavedTake) => void;
  onTakeCreated: (take: SavedTake) => void;
}

const INITIAL_SCENES: BatchScene[] = [
  {
    id: 'scene-1',
    title: 'Scene 01 — Opening Hook',
    text: 'Every studio workflow breaks down at the same bottleneck: turning written scripts into natural, broadcast-ready narration without losing an afternoon to retakes.',
    voiceId: 'charon',
    languageId: 'en',
    accentId: 'uk-rp',
    presetId: 'documentary',
    status: 'idle',
  },
  {
    id: 'scene-2',
    title: 'Scene 02 — Gaming & Commentary Switch',
    text: 'Now switch instantly into high-energy esports casting, live sports commentary, or playful child storytelling—all inside the exact same multi-scene timeline.',
    voiceId: 'puck',
    languageId: 'en',
    accentId: 'us-general',
    presetId: 'esports-caster',
    status: 'idle',
  },
  {
    id: 'scene-3',
    title: 'Scene 03 — Closing Callout',
    text: 'Once every scene is rendered, stitch the complete sequence offline and export a single forty-eight kilohertz WAV master directly to your Windows editing folder.',
    voiceId: 'kore',
    languageId: 'en',
    accentId: 'australian',
    presetId: 'corporate',
    status: 'idle',
  },
];

export function BatchQueueWorkspace({ onLoadTake, onTakeCreated }: BatchQueueWorkspaceProps) {
  const [projectTitle, setProjectTitle] = useState('Multi-Scene Master Sequence');
  const [scenes, setScenes] = useState<BatchScene[]>(INITIAL_SCENES);
  const [gapMs, setGapMs] = useState(450);
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [isStitching, setIsStitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addScene = () => {
    const nextNum = String(scenes.length + 1).padStart(2, '0');
    setScenes((prev) => [
      ...prev,
      {
        id: `scene-${Date.now()}`,
        title: `Scene ${nextNum} — Untitled`,
        text: '',
        voiceId: 'kore',
        languageId: 'en',
        accentId: 'us-general',
        presetId: 'natural-conversational',
        status: 'idle',
      },
    ]);
  };

  const updateScene = (id: string, patch: Partial<BatchScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeScene = (id: string) => {
    setScenes((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== id) : prev));
  };

  const renderSingleScene = async (scene: BatchScene): Promise<BatchScene> => {
    if (!scene.text.trim()) {
      return { ...scene, status: 'error', error: 'Scene script is empty.' };
    }
    updateScene(scene.id, { status: 'generating', error: undefined });
    try {
      const voice = VOICE_CATALOG.find((v) => v.id === scene.voiceId) ?? VOICE_CATALOG[0];
      const preset = DELIVERY_PRESETS.find((p) => p.id === scene.presetId) ?? DELIVERY_PRESETS[0];
      const style = buildVoiceStylePrompt({
        voice,
        languageId: scene.languageId || 'en',
        accentId: scene.accentId,
        accentStrength: 'Natural',
        presetId: scene.presetId,
        emotionId: 'balanced',
        paceId: 'natural',
      });

      const res = await generateSingleSpeech({
        text: scene.text.trim(),
        voiceName: voice.geminiVoice,
        fallbackVoiceName: voice.fallbackCoreVoice,
        style,
        modelTier: voice.gender === 'child' ? 'studio' : preset.recommendedModel,
      });

      const updated: BatchScene = {
        ...scene,
        status: 'ready',
        audioBlob: res.audioBlob,
        durationSec: res.durationSec,
        error: undefined,
      };
      updateScene(scene.id, updated);
      return updated;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to render scene.';
      const failed: BatchScene = { ...scene, status: 'error', error: msg };
      updateScene(scene.id, failed);
      return failed;
    }
  };

  const handleRenderAll = async () => {
    setIsRunningBatch(true);
    setError(null);
    for (const scene of scenes) {
      if (!scene.text.trim()) continue;
      await renderSingleScene(scene);
    }
    setIsRunningBatch(false);
  };

  const previewScene = (scene: BatchScene) => {
    if (!scene.audioBlob) return;
    const voice = VOICE_CATALOG.find((v) => v.id === scene.voiceId) ?? VOICE_CATALOG[0];
    const accent = ACCENT_OPTIONS.find((a) => a.id === scene.accentId) ?? ACCENT_OPTIONS[0];
    onLoadTake({
      id: `preview-${scene.id}`,
      title: scene.title,
      mode: 'batch',
      scriptPreview: scene.text.slice(0, 120),
      fullScript: scene.text,
      voiceSummary: voice.displayName,
      accentLabel: accent.label,
      styleSummary: 'Batch Scene Clip',
      modelUsed: 'gemini-3.8-flash-lite-tts',
      durationSec: scene.durationSec || 0,
      createdAt: Date.now(),
      audioBlob: scene.audioBlob,
    });
  };

  const readyScenes = scenes.filter((s) => s.status === 'ready' && s.audioBlob);

  const handleStitchMaster = async () => {
    if (readyScenes.length === 0) return;
    setIsStitching(true);
    setError(null);
    try {
      const blobs = readyScenes.map((s) => s.audioBlob!);
      const { blob, durationSec } = await stitchAudioBlobsOffline(blobs, gapMs);
      const fullScript = readyScenes.map((s) => `${s.title}\n${s.text.trim()}`).join('\n\n');

      onTakeCreated({
        id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: projectTitle.trim() || 'Stitched Batch Master',
        mode: 'batch',
        scriptPreview: `${readyScenes.length} stitched scenes · ${fullScript.slice(0, 100)}`,
        fullScript,
        voiceSummary: `${readyScenes.length} Scenes Combined`,
        accentLabel: 'Multi-Accent',
        styleSummary: `Offline Master Stitch (${gapMs}ms gap)`,
        modelUsed: 'offline-stitch',
        durationSec,
        createdAt: Date.now(),
        audioBlob: blob,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stitch scenes offline.');
    } finally {
      setIsStitching(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-50 dark:bg-[#0B0D11]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#11141B] flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[220px] flex-1">
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Batch project title"
            className="w-full bg-transparent text-base font-semibold text-neutral-900 dark:text-white focus:outline-none"
          />
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Assign distinct voices, accents, and modes per scene, then stitch into one offline master WAV
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
            <label htmlFor="scene-gap-select" className="whitespace-nowrap">
              Scene Gap:
            </label>
            <select
              id="scene-gap-select"
              value={gapMs}
              onChange={(e) => setGapMs(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
            >
              <option value={0}>0 ms</option>
              <option value={250}>250 ms</option>
              <option value={450}>450 ms</option>
              <option value={750}>750 ms</option>
              <option value={1200}>1200 ms</option>
            </select>
          </div>

          <button
            type="button"
            onClick={addScene}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262C3A] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-[#1A1F2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Scene</span>
          </button>
        </div>
      </div>

      {/* Scenes List */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {scenes.map((scene) => (
          <div
            key={scene.id}
            className="p-4 rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={scene.title}
                onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                className="text-sm font-semibold bg-transparent text-neutral-900 dark:text-white focus:outline-none min-w-[200px] flex-1"
              />

              <div className="flex items-center gap-2 shrink-0">
                {scene.status === 'ready' && scene.durationSec !== undefined && (
                  <span className="flex items-center gap-1 text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{formatTimecode(scene.durationSec)}</span>
                  </span>
                )}
                {scene.status === 'generating' && (
                  <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Rendering...</span>
                  </span>
                )}

                {scene.audioBlob && (
                  <button
                    type="button"
                    onClick={() => previewScene(scene)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-200 hover:border-amber-500 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => renderSingleScene(scene)}
                  disabled={scene.status === 'generating' || isRunningBatch || !scene.text.trim()}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-200 hover:border-amber-500 disabled:opacity-40 cursor-pointer"
                >
                  {scene.audioBlob ? 'Re-render' : 'Render'}
                </button>

                <button
                  type="button"
                  onClick={() => removeScene(scene.id)}
                  disabled={scenes.length <= 1 || isRunningBatch}
                  aria-label="Delete scene"
                  className="p-1.5 rounded-md text-neutral-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select
                value={scene.voiceId}
                onChange={(e) => updateScene(scene.id, { voiceId: e.target.value })}
                aria-label="Scene voice"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                <optgroup label="Female Voices">
                  {VOICE_CATALOG.filter((v) => v.gender === 'female').map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Male Voices">
                  {VOICE_CATALOG.filter((v) => v.gender === 'male').map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Child Voices">
                  {VOICE_CATALOG.filter((v) => v.gender === 'child').map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayName}
                    </option>
                  ))}
                </optgroup>
              </select>

              <select
                value={scene.languageId}
                onChange={(e) => updateScene(scene.id, { languageId: e.target.value })}
                aria-label="Scene language"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label === l.nativeName ? l.label : `${l.label} (${l.nativeName})`}
                  </option>
                ))}
              </select>

              <select
                value={scene.accentId}
                onChange={(e) => updateScene(scene.id, { accentId: e.target.value })}
                aria-label="Scene accent"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                {ACCENT_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>

              <select
                value={scene.presetId}
                onChange={(e) => updateScene(scene.id, { presetId: e.target.value })}
                aria-label="Scene delivery mode"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                {DELIVERY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.category})
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              value={scene.text}
              onChange={(e) => updateScene(scene.id, { text: e.target.value })}
              placeholder="Write narration text for this scene..."
              className="w-full px-3 py-2 text-sm leading-6 rounded-lg border border-neutral-200 dark:border-[#232836] bg-neutral-50 dark:bg-[#0E1118] text-neutral-900 dark:text-[#ECEEF2] focus:outline-none focus:border-amber-500 resize-none"
            />

            {scene.error && (
              <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{scene.error}</span>
              </div>
            )}
          </div>
        ))}

        {error && (
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-red-500/35 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Bottom Action Footer */}
      <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#10131A] flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
          {readyScenes.length} of {scenes.length} scenes rendered
        </span>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleRenderAll}
            disabled={isRunningBatch}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-[#2E3545] bg-neutral-50 dark:bg-[#181C26] text-neutral-900 dark:text-white hover:border-amber-500 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isRunningBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isRunningBatch ? 'Rendering Queue...' : 'Render All Scenes'}</span>
          </button>

          <button
            type="button"
            onClick={handleStitchMaster}
            disabled={readyScenes.length === 0 || isStitching || isRunningBatch}
            className="flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isStitching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
            <span>Stitch Master Offline</span>
          </button>
        </div>
      </div>
    </div>
  );
}
