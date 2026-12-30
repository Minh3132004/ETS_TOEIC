import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { resolveMediaUrl } from '@/config/shared';

interface AudioPlayerProps {
  audioFullUrl?: string | null;
  audioPartUrls?: Record<string, string>;
  activePart?: number;
  allowSeek?: boolean;
}

function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AudioPlayer({
  audioFullUrl,
  audioPartUrls = {},
  activePart,
  allowSeek = true,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [selectedSource, setSelectedSource] = useState<'full' | string>('full');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);

  const partKeys = Object.keys(audioPartUrls || {}).sort();

  // Auto-select part audio if full audio absent or user picks part source
  useEffect(() => {
    if (!audioFullUrl && partKeys.length > 0) {
      if (activePart && audioPartUrls[String(activePart)]) {
        setSelectedSource(String(activePart));
      } else {
        setSelectedSource(partKeys[0]);
      }
    }
  }, [audioFullUrl, activePart, partKeys.length]);

  const rawUrl = selectedSource === 'full' ? audioFullUrl : audioPartUrls[selectedSource];
  const srcUrl = resolveMediaUrl(rawUrl);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate, srcUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !srcUrl) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const skip = (delta: number) => {
    const el = audioRef.current;
    if (!el || !allowSeek) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
  };

  if (!srcUrl) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
        <div>
          <span className="font-semibold">Đề thi này chưa có file Audio Listening.</span>{' '}
          <span className="text-amber-800">
            Bạn vẫn có thể luyện toàn bộ phần Reading (Part 5–7), đọc transcript trong chế độ Review, hoặc Admin có thể tải bù MP3 tại trang Quản trị.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm flex flex-col gap-2.5">
      <audio
        ref={audioRef}
        src={srcUrl}
        preload="metadata"
        muted={muted}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'Tạm dừng' : 'Phát audio'}
          className="w-10 h-10 rounded-full bg-blue-700 hover:bg-blue-800 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-sm"
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        {allowSeek && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => skip(-5)}
              title="Lùi 5 giây"
              className="px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> -5s
            </button>
            <button
              type="button"
              onClick={() => skip(10)}
              title="Tua 10 giây"
              className="px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
            >
              +10s <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Scrubber */}
        <div className="flex-1 min-w-[160px] flex items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-600 tabular-nums w-11 text-right">
            {fmtTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            disabled={!allowSeek}
            onChange={(e) => {
              const val = Number(e.target.value);
              setCurrentTime(val);
              if (audioRef.current) audioRef.current.currentTime = val;
            }}
            aria-label="Tiến độ âm thanh"
            className="w-full accent-blue-700 cursor-pointer disabled:cursor-not-allowed"
          />
          <span className="text-xs font-semibold text-slate-500 tabular-nums w-11">
            {fmtTime(duration)}
          </span>
        </div>

        {/* Speed & Mute */}
        <div className="flex items-center gap-1.5">
          <select
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            aria-label="Tốc độ phát"
            className="text-xs font-semibold bg-slate-100 border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 cursor-pointer"
          >
            {[0.75, 0.9, 1, 1.15, 1.25, 1.5].map((r) => (
              <option key={r} value={r}>
                {r}x
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setMuted((v) => !v)}
            aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-red-500" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Track selector if per-part audio exists (e.g. TOEIC 2026) */}
      {partKeys.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium mr-1">Nguồn nghe:</span>
          {audioFullUrl && (
            <button
              type="button"
              onClick={() => {
                setSelectedSource('full');
                setPlaying(false);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                selectedSource === 'full' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Full Listening
            </button>
          )}
          {partKeys.map((pk) => (
            <button
              key={pk}
              type="button"
              onClick={() => {
                setSelectedSource(pk);
                setPlaying(false);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                selectedSource === pk ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Part {pk}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
