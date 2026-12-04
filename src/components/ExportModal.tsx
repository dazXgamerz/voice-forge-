import { useEffect, useMemo, useState } from 'react';
import { Check, Download, FileText, Loader2, Sliders, Subtitles, X } from 'lucide-react';
import type { MasteringOptions, SavedTake } from '../types/studio';
import {
  DEFAULT_MASTERING,
  EXPORT_PRESETS,
  formatBytes,
  formatTimecode,
  generateSrtContent,
  masterAndExportOffline,
  sanitizeFilename,
  saveBlobOffline,
} from '../utils/audioExport';

interface ExportModalProps {
  take: SavedTake | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ExportModal({ take, isOpen, onClose }: ExportModalProps) {
  const [options, setOptions] = useState<MasteringOptions>(DEFAULT_MASTERING);
  const [filename, setFilename] = useState('voxforge-master');
  const [isExporting, setIsExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (take) {
      setFilename(sanitizeFilename(take.title));
      setStatusMessage(null);
      setErrorMessage(null);
    }
  }, [take, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const selectedPreset = useMemo(
    () => EXPORT_PRESETS.find((p) => p.id === options.format) ?? EXPORT_PRESETS[0],
    [options.format]
  );

  const estimatedBytes = useMemo(() => {
    if (!take) return 0;
    const dur = Math.max(0.5, take.durationSec / (options.speedMultiplier || 1));
    const ch = options.channels === 'stereo' ? 2 : 1;
    const bytesPerSample = selectedPreset.bitDepth / 8;
    return Math.round(44 + dur * selectedPreset.sampleRate * ch * bytesPerSample);
  }, [take, options.channels, options.speedMultiplier, selectedPreset]);

  if (!isOpen || !take) return null;

  const handleExportAudio = async () => {
    setIsExporting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await masterAndExportOffline(take.audioBlob, options);
      const safeName = `${sanitizeFilename(filename)}_${result.preset.sampleRate / 1000}khz_${result.preset.bitDepth}bit.wav`;
      await saveBlobOffline(result.blob, safeName, 'audio/wav');
      setStatusMessage(
        `Saved ${safeName} (${formatBytes(result.sizeBytes)} · ${formatTimecode(result.durationSec)}) locally.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Offline audio export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSrt = async () => {
    const srt = generateSrtContent(take.fullScript, take.durationSec / (options.speedMultiplier || 1));
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const name = `${sanitizeFilename(filename)}.srt`;
    await saveBlobOffline(blob, name, 'text/plain');
    setStatusMessage(`Exported subtitle file ${name} offline.`);
  };

  const handleExportTxt = async () => {
    const blob = new Blob([take.fullScript], { type: 'text/plain;charset=utf-8' });
    const name = `${sanitizeFilename(filename)}_script.txt`;
    await saveBlobOffline(blob, name, 'text/plain');
    setStatusMessage(`Exported script text ${name} offline.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-[#272D3B] bg-white dark:bg-[#131720] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-neutral-200 dark:border-[#232836]">
          <div>
            <h2 id="export-dialog-title" className="text-base font-semibold text-neutral-900 dark:text-white">
              Offline Audio Mastering &amp; Export
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Processed 100% locally in your browser for Windows &amp; studio DAWs · Zero cloud upload
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1D222F] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Take summary line */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-neutral-200 dark:border-[#232836] text-xs text-neutral-600 dark:text-neutral-300">
            <span className="font-medium text-neutral-900 dark:text-white">{take.title}</span>
            <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              {take.voiceSummary} · {formatTimecode(take.durationSec)} · Est. {formatBytes(estimatedBytes)}
            </span>
          </div>

          {/* Format Selection */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              WAV Output Quality
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {EXPORT_PRESETS.map((preset) => {
                const active = options.format === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, format: preset.id }))}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-600 dark:border-amber-500 bg-amber-50/70 dark:bg-amber-500/10'
                        : 'border-neutral-200 dark:border-[#262C3A] bg-neutral-50/60 dark:bg-[#171B25] hover:border-neutral-300 dark:hover:border-[#343C4F]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white">{preset.label}</div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Channel Layout & File Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Channel Configuration
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#191D27] border border-neutral-200 dark:border-[#262C3A]">
                {(
                  [
                    { id: 'stereo', label: 'Stereo (2 ch)' },
                    { id: 'mono', label: 'Mono (1 ch)' },
                  ] as const
                ).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, channels: ch.id }))}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      options.channels === ch.id
                        ? 'bg-white dark:bg-[#252B39] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="export-filename" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                File Name
              </label>
              <input
                id="export-filename"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-neutral-50 dark:bg-[#171B25] border border-neutral-200 dark:border-[#262C3A] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500"
              />
            </div>
          </div>

          {/* Offline Studio DSP Chain */}
          <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-[#232836]">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <Sliders className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Offline Mastering Chain</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'normalizePeak',
                    label: 'Broadcast Peak Normalize (-1 dBTP)',
                    hint: 'Consistent loudness without clipping',
                  },
                  {
                    key: 'highPassFilter',
                    label: '80 Hz High-Pass Filter',
                    hint: 'Removes sub-bass rumble cleanly',
                  },
                  {
                    key: 'gentleCompression',
                    label: 'Gentle Vocal Compressor',
                    hint: 'Smooths dynamic peaks for voiceover',
                  },
                  {
                    key: 'vocalPresence',
                    label: 'Vocal Presence EQ (+2.4 dB)',
                    hint: 'Adds crispness around 3.2 kHz',
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 p-2.5 rounded-lg border border-neutral-200 dark:border-[#232836] bg-neutral-50/50 dark:bg-[#161A23] cursor-pointer hover:border-neutral-300 dark:hover:border-[#313849] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={options[item.key]}
                    onChange={(e) => setOptions((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    className="mt-0.5 rounded accent-amber-600 dark:accent-amber-500 w-4 h-4 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">{item.label}</div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{item.hint}</div>
                  </div>
                </label>
              ))}
            </div>

            {/* Sliders: Speed, Fade In, Fade Out */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-600 dark:text-neutral-400">Tempo</span>
                  <span className="font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {options.speedMultiplier.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.4}
                  step={0.05}
                  value={options.speedMultiplier}
                  onChange={(e) => setOptions((prev) => ({ ...prev, speedMultiplier: Number(e.target.value) }))}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-600 dark:text-neutral-400">Fade In</span>
                  <span className="font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {options.fadeInMs} ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500}
                  step={10}
                  value={options.fadeInMs}
                  onChange={(e) => setOptions((prev) => ({ ...prev, fadeInMs: Number(e.target.value) }))}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-600 dark:text-neutral-400">Fade Out</span>
                  <span className="font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {options.fadeOutMs} ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={800}
                  step={10}
                  value={options.fadeOutMs}
                  onChange={(e) => setOptions((prev) => ({ ...prev, fadeOutMs: Number(e.target.value) }))}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Feedback banner */}
          {statusMessage && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-emerald-600/30 bg-emerald-500/10 text-xs text-emerald-800 dark:text-emerald-300">
              <Check className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-600/30 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
              {errorMessage}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-neutral-200 dark:border-[#232836]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportSrt}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1B202C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span>Export .SRT</span>
              </button>
              <button
                type="button"
                onClick={handleExportTxt}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#2A3040] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1B202C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export Script</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportAudio}
              disabled={isExporting}
              className="flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{isExporting ? 'Mastering WAV...' : 'Render & Save WAV Offline'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
