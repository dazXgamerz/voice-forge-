import { useMemo, useState } from 'react';
import { Loader2, Play, Search, Square, Volume2 } from 'lucide-react';
import { VOICE_CATALOG } from '../data/voices';
import type { VoiceGender, VoiceProfile } from '../types/studio';

interface VoiceSelectorPanelProps {
  selectedVoiceId: string;
  onSelectVoice: (voiceId: string) => void;
  auditioningVoiceId: string | null;
  playingAuditionVoiceId: string | null;
  onAuditionVoice: (voice: VoiceProfile) => void;
  onStopAudition: () => void;
}

export function VoiceSelectorPanel({
  selectedVoiceId,
  onSelectVoice,
  auditioningVoiceId,
  playingAuditionVoiceId,
  onAuditionVoice,
  onStopAudition,
}: VoiceSelectorPanelProps) {
  const [genderFilter, setGenderFilter] = useState<'all' | VoiceGender>('all');
  const [query, setQuery] = useState('');

  const filteredVoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VOICE_CATALOG.filter((v) => {
      if (genderFilter !== 'all' && v.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        v.displayName.toLowerCase().includes(q) ||
        v.timbre.toLowerCase().includes(q) ||
        v.primaryUse.toLowerCase().includes(q)
      );
    });
  }, [genderFilter, query]);

  const femaleCount = VOICE_CATALOG.filter((v) => v.gender === 'female').length;
  const maleCount = VOICE_CATALOG.filter((v) => v.gender === 'male').length;
  const childCount = VOICE_CATALOG.filter((v) => v.gender === 'child').length;

  return (
    <aside className="flex flex-col h-full w-full lg:w-[292px] xl:w-[316px] shrink-0 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#11141B]">
      <div className="p-4 border-b border-neutral-200 dark:border-[#222733] space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-[#F2F4F8]">Voice Roster</h2>
          <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {filteredVoices.length} of {VOICE_CATALOG.length}
          </span>
        </div>

        {/* Segmented gender filter */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#191D27] border border-neutral-200/80 dark:border-[#262C3A]">
          {(
            [
              { id: 'all', label: `All (${VOICE_CATALOG.length})` },
              { id: 'female', label: `Female` },
              { id: 'male', label: `Male` },
              { id: 'child', label: `Child (${childCount})` },
            ] as const
          ).map((tab) => {
            const active = genderFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGenderFilter(tab.id)}
                title={
                  tab.id === 'female'
                    ? `${femaleCount} female voices`
                    : tab.id === 'male'
                      ? `${maleCount} male voices`
                      : tab.id === 'child'
                        ? `${childCount} child voices`
                        : `${VOICE_CATALOG.length} total voices`
                }
                className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, tone, or use..."
            aria-label="Filter voices"
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg bg-neutral-50 dark:bg-[#171B24] border border-neutral-200 dark:border-[#262C3A] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500 transition-colors"
          />
        </div>
      </div>

      {/* Scrollable voice list */}
      <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-[#1C202B]">
        {filteredVoices.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">No voices match "{query}".</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setGenderFilter('all');
              }}
              className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Reset voice filters
            </button>
          </div>
        ) : (
          filteredVoices.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isLoading = auditioningVoiceId === voice.id;
            const isPlaying = playingAuditionVoiceId === voice.id;

            return (
              <div
                key={voice.id}
                onClick={() => onSelectVoice(voice.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectVoice(voice.id);
                  }
                }}
                className={`group flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 ${
                  isSelected
                    ? 'bg-amber-50/75 dark:bg-[#1B202C]'
                    : 'hover:bg-neutral-50 dark:hover:bg-[#161A23]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-medium truncate ${
                        isSelected
                          ? 'text-amber-900 dark:text-amber-300'
                          : 'text-neutral-900 dark:text-[#EAECEF]'
                      }`}
                    >
                      {voice.displayName}
                    </span>
                    {isSelected && (
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 truncate">
                    <span className="capitalize">{voice.gender}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{voice.timbre}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                    {voice.primaryUse} · {voice.ageRange}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isPlaying) {
                      onStopAudition();
                    } else {
                      onAuditionVoice(voice);
                    }
                  }}
                  disabled={isLoading}
                  title={isPlaying ? 'Stop preview' : `Preview ${voice.displayName}`}
                  aria-label={isPlaying ? `Stop preview of ${voice.displayName}` : `Preview ${voice.displayName}`}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                    isPlaying
                      ? 'bg-amber-600 dark:bg-amber-500 border-amber-600 dark:border-amber-500 text-white dark:text-neutral-950'
                      : 'bg-neutral-50 dark:bg-[#181C26] border-neutral-200 dark:border-[#2A3040] text-neutral-600 dark:text-neutral-300 hover:border-amber-500 dark:hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isPlaying ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-neutral-200 dark:border-[#222733] flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
        <Volume2 className="w-3.5 h-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
        <span className="truncate">Previews use your selected accent setting</span>
      </div>
    </aside>
  );
}
