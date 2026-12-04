import { useState } from 'react';
import { AlertCircle, ArrowUpDown, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import { ACCENT_OPTIONS, INITIAL_DIALOGUE_TURNS, LANGUAGE_OPTIONS, VOICE_CATALOG } from '../data/voices';
import type { DialogueTurn, SavedTake } from '../types/studio';
import { generateDialogueSpeech } from '../utils/ttsApi';

interface DialogueWorkspaceProps {
  onTakeCreated: (take: SavedTake) => void;
}

const DIALOGUE_CUES = [
  { label: '|yeah|', token: ' |yeah| ' },
  { label: '|mhm|', token: ' |mhm| ' },
  { label: '<laugh>', token: ' <laugh> ' },
  { label: '<breath>', token: ' <breath> ' },
  { label: '<gasp>', token: ' <gasp> ' },
];

export function DialogueWorkspace({ onTakeCreated }: DialogueWorkspaceProps) {
  const [title, setTitle] = useState('Studio Craft Podcast — Episode Intro');
  const [languageId, setLanguageId] = useState('en');
  const [speakerAName, setSpeakerAName] = useState('Alex');
  const [speakerAVoiceId, setSpeakerAVoiceId] = useState('puck');
  const [speakerAAccentId, setSpeakerAAccentId] = useState('us-general');
  const [speakerAStyle, setSpeakerAStyle] = useState('Enthusiastic, bright podcast host');

  const [speakerBName, setSpeakerBName] = useState('Clara');
  const [speakerBVoiceId, setSpeakerBVoiceId] = useState('aoede');
  const [speakerBAccentId, setSpeakerBAccentId] = useState('uk-rp');
  const [speakerBStyle, setSpeakerBStyle] = useState('Warm, witty, articulate co-host');

  const [turns, setTurns] = useState<DialogueTurn[]>(INITIAL_DIALOGUE_TURNS);
  const [focusedTurnId, setFocusedTurnId] = useState<string | null>(INITIAL_DIALOGUE_TURNS[0].id);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addTurn = (speaker?: 'A' | 'B') => {
    const lastSpeaker = turns[turns.length - 1]?.speaker;
    const nextSpeaker = speaker ?? (lastSpeaker === 'A' ? 'B' : 'A');
    const id = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTurns((prev) => [...prev, { id, speaker: nextSpeaker, text: '' }]);
    setFocusedTurnId(id);
  };

  const updateTurn = (id: string, patch: Partial<DialogueTurn>) => {
    setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const removeTurn = (id: string) => {
    setTurns((prev) => (prev.length > 1 ? prev.filter((t) => t.id !== id) : prev));
  };

  const swapSpeakers = () => {
    setSpeakerAName(speakerBName);
    setSpeakerBName(speakerAName);
    setSpeakerAVoiceId(speakerBVoiceId);
    setSpeakerBVoiceId(speakerAVoiceId);
    setSpeakerAAccentId(speakerBAccentId);
    setSpeakerBAccentId(speakerAAccentId);
    setSpeakerAStyle(speakerBStyle);
    setSpeakerBStyle(speakerAStyle);
  };

  const insertCueIntoFocused = (token: string) => {
    const targetId = focusedTurnId || turns[turns.length - 1]?.id;
    if (!targetId) return;
    setTurns((prev) =>
      prev.map((t) => (t.id === targetId ? { ...t, text: `${t.text}${token}` } : t))
    );
  };

  const handleGenerate = async () => {
    const nonEmpty = turns.filter((t) => t.text.trim().length > 0);
    if (nonEmpty.length === 0) {
      setError('Add at least one spoken dialogue line before generating.');
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const vA = VOICE_CATALOG.find((v) => v.id === speakerAVoiceId) ?? VOICE_CATALOG[10];
      const vB = VOICE_CATALOG.find((v) => v.id === speakerBVoiceId) ?? VOICE_CATALOG[0];
      const lang = LANGUAGE_OPTIONS.find((l) => l.id === languageId) ?? LANGUAGE_OPTIONS[0];
      const accA = ACCENT_OPTIONS.find((a) => a.id === speakerAAccentId) ?? ACCENT_OPTIONS[0];
      const accB = ACCENT_OPTIONS.find((a) => a.id === speakerBAccentId) ?? ACCENT_OPTIONS[0];

      const fullStyleA = [lang.stylePrompt, speakerAStyle, accA.stylePrompt, vA.timbreDirection].filter(Boolean).join('; ');
      const fullStyleB = [lang.stylePrompt, speakerBStyle, accB.stylePrompt, vB.timbreDirection].filter(Boolean).join('; ');

      const result = await generateDialogueSpeech({
        speakerA: {
          name: speakerAName.trim() || 'Alex',
          voiceName: vA.geminiVoice,
          fallbackVoiceName: vA.fallbackCoreVoice,
          style: fullStyleA,
        },
        speakerB: {
          name: speakerBName.trim() || 'Clara',
          voiceName: vB.geminiVoice,
          fallbackVoiceName: vB.fallbackCoreVoice,
          style: fullStyleB,
        },
        lines: nonEmpty.map((t) => ({
          speaker: t.speaker,
          text: t.text.trim(),
          styleOverride: t.cue?.trim() || undefined,
        })),
      });

      const fullScript = nonEmpty
        .map((t) => `${t.speaker === 'A' ? speakerAName || 'Alex' : speakerBName || 'Clara'}: ${t.text.trim()}`)
        .join('\n');

      const take: SavedTake = {
        id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim() || 'Dual-Speaker Dialogue',
        mode: 'dialogue',
        scriptPreview: fullScript.slice(0, 140),
        fullScript,
        voiceSummary: `${vA.displayName.split(' ')[0]} & ${vB.displayName.split(' ')[0]}`,
        accentLabel: `${lang.label} · ${accA.label.split(' ')[0]} / ${accB.label.split(' ')[0]}`,
        styleSummary: `${nonEmpty.length} turns · Dual-Speaker Podcast`,
        modelUsed: result.modelUsed,
        durationSec: result.durationSec,
        createdAt: Date.now(),
        audioBlob: result.audioBlob,
      };

      onTakeCreated(take);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dialogue generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-50 dark:bg-[#0B0D11]">
      {/* Top Bar */}
      <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#11141B] flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[220px] flex-1">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Dialogue project title"
            className="w-full bg-transparent text-base font-semibold text-neutral-900 dark:text-white focus:outline-none"
          />
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Dual-speaker podcast &amp; screenplay mode with natural backchanneling (|yeah|, |mhm|) and vocal cues
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={languageId}
            onChange={(e) => setLanguageId(e.target.value)}
            aria-label="Dialogue language"
            className="px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label === l.nativeName ? l.label : `${l.label} (${l.nativeName})`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={swapSpeakers}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262C3A] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1A1F2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Swap Cast</span>
          </button>
        </div>
      </div>

      {/* Scrollable Workspace Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Two-Speaker Casting Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Speaker A */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Speaker A</span>
              <input
                type="text"
                value={speakerAName}
                onChange={(e) => setSpeakerAName(e.target.value)}
                aria-label="Speaker A name"
                className="w-40 text-right text-sm font-semibold bg-transparent border-b border-neutral-200 dark:border-[#2A3040] text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500 pb-0.5"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">Voice</label>
                <select
                  value={speakerAVoiceId}
                  onChange={(e) => setSpeakerAVoiceId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  <optgroup label="Male Voices">
                    {VOICE_CATALOG.filter((v) => v.gender === 'male').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} — {v.timbre}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Female Voices">
                    {VOICE_CATALOG.filter((v) => v.gender === 'female').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} — {v.timbre}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Child Voices">
                    {VOICE_CATALOG.filter((v) => v.gender === 'child').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} — {v.timbre}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">Accent</label>
                <select
                  value={speakerAAccentId}
                  onChange={(e) => setSpeakerAAccentId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {ACCENT_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">Persona Style</label>
              <input
                type="text"
                value={speakerAStyle}
                onChange={(e) => setSpeakerAStyle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Speaker B */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-400">Speaker B</span>
              <input
                type="text"
                value={speakerBName}
                onChange={(e) => setSpeakerBName(e.target.value)}
                aria-label="Speaker B name"
                className="w-40 text-right text-sm font-semibold bg-transparent border-b border-neutral-200 dark:border-[#2A3040] text-neutral-900 dark:text-white focus:outline-none focus:border-sky-500 pb-0.5"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">Voice</label>
                <select
                  value={speakerBVoiceId}
                  onChange={(e) => setSpeakerBVoiceId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  <optgroup label="Female Voices">
                    {VOICE_CATALOG.filter((v) => v.gender === 'female').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} — {v.timbre}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Male Voices">
                    {VOICE_CATALOG.filter((v) => v.gender === 'male').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} — {v.timbre}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Child Voices">
                    {VOICE_CATALOG.filter((v) => v.gender === 'child').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.displayName} — {v.timbre}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">Accent</label>
                <select
                  value={speakerBAccentId}
                  onChange={(e) => setSpeakerBAccentId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {ACCENT_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">Persona Style</label>
              <input
                type="text"
                value={speakerBStyle}
                onChange={(e) => setSpeakerBStyle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </div>

        {/* Backchannel & Cue Insert Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-1">Insert into active line:</span>
            {DIALOGUE_CUES.map((cue) => (
              <button
                key={cue.label}
                type="button"
                onClick={() => insertCueIntoFocused(cue.token)}
                className="px-2.5 py-1 text-xs font-mono rounded-md border border-neutral-200 dark:border-[#262C3A] bg-white dark:bg-[#151923] text-neutral-700 dark:text-neutral-300 hover:border-amber-500 transition-colors cursor-pointer"
              >
                {cue.label}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {turns.length} lines
          </span>
        </div>

        {/* Screenplay Dialogue Rows */}
        <div className="space-y-2.5">
          {turns.map((turn, idx) => {
            const isA = turn.speaker === 'A';
            return (
              <div
                key={turn.id}
                className="flex flex-col sm:flex-row sm:items-start gap-3 p-3.5 rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F]"
              >
                <div className="flex items-center gap-2 sm:w-40 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-neutral-400 w-5">{idx + 1}.</span>
                  <button
                    type="button"
                    onClick={() => updateTurn(turn.id, { speaker: isA ? 'B' : 'A' })}
                    title="Click to switch speaker"
                    className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border text-left truncate transition-colors cursor-pointer ${
                      isA
                        ? 'border-amber-600/40 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
                        : 'border-sky-600/40 bg-sky-50 dark:bg-sky-500/10 text-sky-800 dark:text-sky-300'
                    }`}
                  >
                    {isA ? speakerAName || 'Speaker A' : speakerBName || 'Speaker B'}
                  </button>
                </div>

                <div className="flex-1 space-y-2 min-w-0">
                  <textarea
                    rows={2}
                    value={turn.text}
                    onFocus={() => setFocusedTurnId(turn.id)}
                    onChange={(e) => updateTurn(turn.id, { text: e.target.value })}
                    placeholder="Enter spoken dialogue line..."
                    className="w-full resize-none bg-transparent text-sm leading-6 text-neutral-900 dark:text-[#ECEEF2] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={turn.cue || ''}
                    onChange={(e) => updateTurn(turn.id, { cue: e.target.value })}
                    placeholder="Optional line direction (e.g., amused, leaning in, surprised)"
                    className="w-full text-xs bg-transparent text-neutral-500 dark:text-neutral-400 placeholder:text-neutral-400/70 dark:placeholder:text-neutral-600 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => removeTurn(turn.id)}
                  disabled={turns.length <= 1}
                  aria-label="Remove line"
                  className="self-end sm:self-start p-2 rounded-lg text-neutral-400 hover:text-red-500 dark:hover:text-red-400 disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => addTurn()}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-dashed border-neutral-300 dark:border-[#2F3647] text-neutral-700 dark:text-neutral-300 hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Dialogue Turn</span>
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-red-500/35 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#10131A] flex items-center justify-between gap-3">
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          Renders a unified dual-speaker studio WAV track
        </span>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Synthesizing Dialogue...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Generate Dialogue</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
