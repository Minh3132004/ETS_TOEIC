import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Loader2, Pause, Play, RefreshCw, RotateCcw, Volume2 } from 'lucide-react';
import { resolveMediaUrl } from '@/config/shared';
import { MOTION } from '@/motion/tokens';

export const GLOBAL_AUDIO_EVENT = 'ets-toeic-audio-play';

export function broadcastAudioPlay(playerId: string) {
  window.dispatchEvent(new CustomEvent(GLOBAL_AUDIO_EVENT, { detail: { playerId } }));
}

interface InlineAudioPlayerProps {
  audioUrl?: string | null;
  label?: string;
  compact?: boolean;
  dark?: boolean;
}

const SPEEDS = [0.85, 1, 1.15, 1.25];

function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function InlineAudioPlayer({ audioUrl, label, compact = false, dark = false }: InlineAudioPlayerProps) {
  const playerId = useId();
  const audioRef = useRef<HTMLAudioElement>(null);
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);

  const srcUrl = resolveMediaUrl(audioUrl);

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const detail = (e as CustomEvent<{ playerId: string }>).detail;
      if (detail?.playerId !== playerId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(GLOBAL_AUDIO_EVENT, onOtherPlay);
    return () => window.removeEventListener(GLOBAL_AUDIO_EVENT, onOtherPlay);
  }, [playerId]);

  useEffect(() => {
    setPlaying(false);
    setBuffering(false);
    setAudioError(false);
    setCurrentTime(0);
    setDuration(0);
  }, [srcUrl]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, srcUrl]);

  if (!srcUrl) return null;

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      setAudioError(false);
      broadcastAudioPlay(playerId);
      el.play().catch(() => {
        setBuffering(false);
        setPlaying(false);
      });
    } else {
      el.pause();
    }
  };

  const retryAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    setAudioError(false);
    setBuffering(true);
    el.load();
    broadcastAudioPlay(playerId);
    el.play().catch(() => {
      setBuffering(false);
      setAudioError(true);
    });
  };

  const replay = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    broadcastAudioPlay(playerId);
    el.play().catch(() => {});
  };

  const cycleRate = () => {
    setRate((prev) => SPEEDS[(SPEEDS.indexOf(prev) + 1) % SPEEDS.length]);
  };

  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl border transition-colors ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      } ${
        dark
          ? 'bg-slate-800/90 border-slate-700 text-slate-100'
          : playing
          ? 'bg-[#eef4ff] border-[#b7cefd] text-[#14161a]'
          : 'bg-[#fafafa] border-[#e6e7eb] text-[#14161a]'
      }`}
    >
      <audio
        ref={audioRef}
        src={srcUrl}
        preload="none"
        onPlay={() => {
          setPlaying(true);
          setAudioError(false);
        }}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onEnded={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onError={() => {
          setPlaying(false);
          setBuffering(false);
          setAudioError(true);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />

      <motion.button
        type="button"
        onClick={audioError ? retryAudio : togglePlay}
        whileTap={
          reduce
            ? undefined
            : { scale: 0.92, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
        }
        aria-label={audioError ? 'Thử tải lại audio' : playing ? `Tạm dừng ${label || 'audio'}` : `Phát ${label || 'audio'}`}
        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
          audioError
            ? 'bg-[#c4332b] text-white'
            : dark
            ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
            : playing
            ? 'bg-[#1849a9] text-white'
            : 'bg-[#14161a] hover:bg-[#272b33] text-white'
        }`}
      >
        {buffering ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : audioError ? (
          <RefreshCw className="w-3.5 h-3.5" />
        ) : playing ? (
          <Pause className="w-3.5 h-3.5" />
        ) : (
          <Play className="w-3.5 h-3.5 ml-0.5" />
        )}
      </motion.button>

      {audioError && (
        <button
          type="button"
          onClick={retryAudio}
          className={`text-[11px] font-semibold cursor-pointer shrink-0 ${
            dark ? 'text-rose-300 hover:text-rose-200' : 'text-[#c4332b] hover:underline'
          }`}
        >
          Lỗi mạng · Thử lại
        </button>
      )}

      {label && (
        <span
          className={`hidden sm:inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
            dark ? 'text-sky-300' : 'text-[#1849a9]'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      )}

      <div className="flex-1 min-w-[70px] flex items-center gap-2">
        <div className="relative flex-1 h-5 flex items-center">
          <div className={`w-full h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-700' : 'bg-[#e6e7eb]'}`}>
            <div
              className={`h-full origin-left ${dark ? 'bg-sky-400' : 'bg-[#1849a9]'}`}
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.2}
            value={currentTime}
            onChange={(e) => {
              const val = Number(e.target.value);
              setCurrentTime(val);
              if (audioRef.current) audioRef.current.currentTime = val;
            }}
            aria-label="Tua đoạn nghe"
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>
        <span
          className={`text-[11px] font-mono tabular-nums shrink-0 ${
            dark ? 'text-slate-300' : 'text-[#6e7687]'
          }`}
        >
          {fmtTime(currentTime)}
          {duration > 0 ? `/${fmtTime(duration)}` : ''}
        </span>
      </div>

      <button
        type="button"
        onClick={replay}
        title="Nghe lại từ đầu"
        aria-label="Nghe lại từ đầu"
        className={`p-1 rounded-lg cursor-pointer transition-colors shrink-0 ${
          dark ? 'text-slate-300 hover:bg-slate-700 hover:text-white' : 'text-[#525866] hover:bg-[#e6e7eb] hover:text-[#14161a]'
        }`}
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={cycleRate}
        title="Đổi tốc độ phát"
        className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold tabular-nums cursor-pointer shrink-0 transition-colors ${
          dark
            ? 'bg-slate-700 hover:bg-slate-600 text-slate-100'
            : 'bg-white border border-[#e6e7eb] hover:bg-[#f2f3f5] text-[#14161a]'
        }`}
      >
        {rate}x
      </button>
    </div>
  );
}
