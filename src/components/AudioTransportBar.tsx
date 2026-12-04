import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Repeat, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { SavedTake } from '../types/studio';
import { decodeAudioBlob, extractWaveformPeaks, formatTimecode } from '../utils/audioExport';

interface AudioTransportBarProps {
  activeTake: SavedTake | null;
  isDark: boolean;
  onOpenExport: () => void;
}

const SPEED_STEPS = [0.75, 0.9, 1.0, 1.15, 1.25, 1.5];

export function AudioTransportBar({ activeTake, isDark, onOpenExport }: AudioTransportBarProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2); // 1.0x
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const playbackRate = SPEED_STEPS[speedIdx];

  // Prepare audio blob URL and waveform peaks whenever activeTake changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);

    if (!activeTake) {
      setObjectUrl(null);
      setPeaks([]);
      setDuration(0);
      return;
    }

    const url = URL.createObjectURL(activeTake.audioBlob);
    setObjectUrl(url);
    setDuration(activeTake.durationSec || 0);

    let cancelled = false;
    decodeAudioBlob(activeTake.audioBlob)
      .then((buf) => {
        if (cancelled) return;
        setDuration(buf.duration);
        setPeaks(extractWaveformPeaks(buf, 110));
      })
      .catch(() => {
        if (!cancelled) setPeaks([]);
      });

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [activeTake]);

  // Sync audio element settings
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
    audio.loop = loop;
    audio.playbackRate = playbackRate;
  }, [volume, muted, loop, playbackRate, objectUrl]);

  // Keyboard shortcut: Space to play/pause when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
        return;
      }
      if (e.code === 'Space' && activeTake) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const barData = peaks.length > 0 ? peaks : Array.from({ length: 84 }, () => 0.14);
    const gap = 2;
    const barWidth = Math.max(2, (width - gap * (barData.length - 1)) / barData.length);
    const centerY = height / 2;

    const activeColor = isDark ? '#F59E0B' : '#B45309';
    const inactiveColor = isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(100, 116, 139, 0.26)';
    const hoverColor = isDark ? 'rgba(245, 158, 11, 0.45)' : 'rgba(180, 83, 9, 0.35)';

    barData.forEach((amp, idx) => {
      const x = idx * (barWidth + gap);
      const ratio = idx / barData.length;
      const barH = Math.max(3, amp * (height - 8));
      const y = centerY - barH / 2;

      if (!activeTake) {
        ctx.fillStyle = inactiveColor;
      } else if (ratio <= progress) {
        ctx.fillStyle = activeColor;
      } else if (hoverRatio !== null && ratio <= hoverRatio) {
        ctx.fillStyle = hoverColor;
      } else {
        ctx.fillStyle = inactiveColor;
      }

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barH, 1.5);
      ctx.fill();
    });
  }, [peaks, currentTime, duration, isDark, activeTake, hoverRatio]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !objectUrl) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const skipBack = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, audio.currentTime - 5);
    setCurrentTime(audio.currentTime);
  };

  const handleSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const cycleSpeed = () => {
    setSpeedIdx((prev) => (prev + 1) % SPEED_STEPS.length);
  };

  return (
    <div className="shrink-0 border-t border-neutral-200 dark:border-[#222733] bg-white dark:bg-[#11141B] px-4 sm:px-6 py-3">
      {objectUrl && (
        <audio
          ref={audioRef}
          src={objectUrl}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
        />
      )}

      <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5">
        {/* Transport buttons + Track meta */}
        <div className="flex items-center gap-3 min-w-0 md:w-[270px] shrink-0">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!activeTake}
            aria-label={isPlaying ? 'Pause playback' : 'Play audio'}
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-neutral-950 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={skipBack}
            disabled={!activeTake}
            title="Rewind 5 seconds"
            aria-label="Rewind 5 seconds"
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border border-neutral-200 dark:border-[#262C3A] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="min-w-0 flex-1">
            {activeTake ? (
              <>
                <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                  {activeTake.title}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                  {activeTake.voiceSummary} · {activeTake.accentLabel}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  No take loaded
                </p>
                <p className="text-xs text-neutral-400 dark:text-neutral-500 truncate">
                  Generate a voiceover or open a saved take
                </p>
              </>
            )}
          </div>
        </div>

        {/* Interactive Waveform Canvas & Timecode */}
        <div className="flex-1 flex items-center gap-3 min-w-0">
          <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-300 w-[56px] text-right shrink-0">
            {formatTimecode(currentTime)}
          </span>

          <div className="relative flex-1 h-10 min-w-[120px]">
            <canvas
              ref={canvasRef}
              onClick={handleSeek}
              onMouseMove={(e) => {
                if (!activeTake) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setHoverRatio(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
              }}
              onMouseLeave={() => setHoverRatio(null)}
              className={`w-full h-full block ${activeTake ? 'cursor-pointer' : 'cursor-default'}`}
              aria-label="Audio waveform scrubber"
            />
          </div>

          <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400 w-[56px] shrink-0">
            {formatTimecode(duration)}
          </span>
        </div>

        {/* Speed, Loop, Volume, Offline Export */}
        <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={cycleSpeed}
            disabled={!activeTake}
            title="Cycle playback speed"
            className="px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-neutral-200 dark:border-[#262C3A] text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600 disabled:opacity-35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {playbackRate.toFixed(2)}×
          </button>

          <button
            type="button"
            onClick={() => setLoop((v) => !v)}
            disabled={!activeTake}
            title="Loop playback"
            aria-label="Toggle loop playback"
            className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-35 ${
              loop
                ? 'border-amber-600 dark:border-amber-500 text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10'
                : 'border-neutral-200 dark:border-[#262C3A] text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <div className="hidden xl:flex items-center gap-2 w-28">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              aria-label="Playback volume"
              className="studio-slider w-full"
            />
          </div>

          <button
            type="button"
            onClick={onOpenExport}
            disabled={!activeTake}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-neutral-300 dark:border-[#2E3545] bg-neutral-50 dark:bg-[#191E2A] text-neutral-900 dark:text-neutral-100 hover:border-amber-600 dark:hover:border-amber-500 disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Master &amp; Export</span>
          </button>
        </div>
      </div>
    </div>
  );
}
