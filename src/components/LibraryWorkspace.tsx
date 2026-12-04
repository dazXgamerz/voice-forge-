import { useMemo, useState } from 'react';
import { Copy, Check, Download, Play, Search, Trash2, FolderOpen } from 'lucide-react';
import type { SavedTake } from '../types/studio';
import { formatBytes, formatTimecode } from '../utils/audioExport';

interface LibraryWorkspaceProps {
  takes: SavedTake[];
  activeTakeId: string | null;
  onSelectTake: (take: SavedTake) => void;
  onExportTake: (take: SavedTake) => void;
  onDeleteTake: (id: string) => void;
  onClearAll: () => void;
  onGoToNarration: () => void;
}

const MODE_LABELS: Record<SavedTake['mode'], string> = {
  narration: 'Narration',
  dialogue: 'Dialogue',
  'voice-design': 'Voice Design',
  batch: 'Batch Master',
};

export function LibraryWorkspace({
  takes,
  activeTakeId,
  onSelectTake,
  onExportTake,
  onDeleteTake,
  onClearAll,
  onGoToNarration,
}: LibraryWorkspaceProps) {
  const [modeFilter, setModeFilter] = useState<'all' | SavedTake['mode']>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return takes.filter((t) => {
      if (modeFilter !== 'all' && t.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.voiceSummary.toLowerCase().includes(q) ||
        t.accentLabel.toLowerCase().includes(q) ||
        t.fullScript.toLowerCase().includes(q)
      );
    });
  }, [takes, modeFilter, query]);

  const totalBytes = useMemo(() => takes.reduce((sum, t) => sum + t.audioBlob.size, 0), [takes]);

  const copyScript = async (take: SavedTake) => {
    try {
      await navigator.clipboard.writeText(take.fullScript);
      setCopiedId(take.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-50 dark:bg-[#0B0D11]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#1E232F] bg-white dark:bg-[#11141B] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">Offline Local Library</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 font-mono tabular-nums">
            {takes.length} saved takes · {formatBytes(totalBytes)} cached locally for offline playback &amp; export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search takes or scripts..."
              aria-label="Search saved takes"
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#171B24] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500 w-52"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#191D27] border border-neutral-200 dark:border-[#262C3A]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'narration', label: 'Narration' },
                { id: 'dialogue', label: 'Dialogue' },
                { id: 'voice-design', label: 'Voice Design' },
                { id: 'batch', label: 'Batch' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  modeFilter === tab.id
                    ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {takes.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262C3A] text-neutral-600 dark:text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear Library
            </button>
          )}
        </div>
      </div>

      {/* Table / Empty State */}
      <div className="flex-1 overflow-y-auto p-6">
        {takes.length === 0 ? (
          <div className="max-w-md mx-auto mt-16 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl border border-neutral-200 dark:border-[#252B39] bg-white dark:bg-[#141821] flex items-center justify-center mx-auto text-neutral-400">
              <FolderOpen className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-neutral-900 dark:text-white">No saved voiceovers yet</h3>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Every narration, dialogue, custom voice, and stitched batch master is stored locally on your machine so you can replay and export WAV files offline anytime.
            </p>
            <button
              type="button"
              onClick={onGoToNarration}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 transition-colors cursor-pointer"
            >
              Create First Voiceover
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-sm text-neutral-500 dark:text-neutral-400">
            No saved takes match your current filter.
          </div>
        ) : (
          <div className="rounded-xl border border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#12161F] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#222733] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-4">Take</th>
                  <th className="py-3 px-4">Mode &amp; Voice</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Raw Size</th>
                  <th className="py-3 px-4 text-right">Saved</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1D222E] text-sm">
                {filtered.map((take) => {
                  const isActive = take.id === activeTakeId;
                  const savedDate = new Date(take.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <tr
                      key={take.id}
                      onClick={() => onSelectTake(take)}
                      className={`transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-amber-50/60 dark:bg-[#1A202D]'
                          : 'hover:bg-neutral-50 dark:hover:bg-[#161B25]'
                      }`}
                    >
                      <td className="py-3 px-4 max-w-[300px]">
                        <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {take.title}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                          {take.scriptPreview}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                        <div>{MODE_LABELS[take.mode]} · {take.voiceSummary}</div>
                        <div className="text-neutral-400 dark:text-neutral-500 mt-0.5">{take.accentLabel}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                        {formatTimecode(take.durationSec)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                        {formatBytes(take.audioBlob.size)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                        {savedDate}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectTake(take)}
                            title="Load in player"
                            aria-label={`Play ${take.title}`}
                            className="p-2 rounded-lg border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-200 hover:border-amber-500 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportTake(take)}
                            title="Master & Export Offline"
                            aria-label={`Export ${take.title}`}
                            className="p-2 rounded-lg border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-200 hover:border-amber-500 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => copyScript(take)}
                            title="Copy script"
                            aria-label={`Copy script for ${take.title}`}
                            className="p-2 rounded-lg border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-200 hover:border-amber-500 cursor-pointer"
                          >
                            {copiedId === take.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTake(take.id)}
                            title="Delete take"
                            aria-label={`Delete ${take.title}`}
                            className="p-2 rounded-lg border border-neutral-200 dark:border-[#2A3040] text-neutral-500 hover:text-red-500 hover:border-red-500/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
