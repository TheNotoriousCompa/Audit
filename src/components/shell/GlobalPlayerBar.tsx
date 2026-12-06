"use client";
import React from 'react';
import { Maximize2, Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import type { PlayerMiniState } from '@/types/electron';

interface GlobalPlayerBarProps {
  state: PlayerMiniState | null;
  onOpenLibrary: () => void;
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function GlobalPlayerBar({ state, onOpenLibrary }: GlobalPlayerBarProps) {
  if (!state?.title) return null;

  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  const pct = state.dur > 0 ? Math.min(100, (state.pos / state.dur) * 100) : 0;

  return (
    <div className="shrink-0 h-[72px] px-3 pb-2">
      <div className="glass-base h-full rounded-2xl px-3 flex items-center gap-3">
        <button
          onClick={onOpenLibrary}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
          title="Open library"
        >
          <span className="w-10 h-10 rounded-lg overflow-hidden bg-black/40 shrink-0 border border-white/10">
            {state.art ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.art} alt="" className="w-full h-full object-cover" />
            ) : (
              <span
                className="w-full h-full block"
                style={{ background: `radial-gradient(circle at 35% 35%, ${state.accent || '#fff'}44, #0b0b0d 70%)` }}
              />
            )}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-medium text-gray-100 truncate">{state.title}</span>
            <span className="block text-[10px] text-gray-500 truncate">{state.artist || 'Unknown artist'}</span>
          </span>
        </button>

        <div className="hidden md:flex items-center gap-2 w-[38%] min-w-[240px]">
          <span className="text-[10px] tabular-nums text-gray-500 w-9 text-right">{fmt(state.pos)}</span>
          <div className="relative flex-1 h-5 flex items-center">
            <div className="absolute left-0 right-0 h-[3px] rounded-full bg-white/10 overflow-hidden">
              <div className="h-full acc-bg" style={{ width: `${pct}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={state.dur || 0}
              step={0.1}
              value={Math.min(state.pos, state.dur || 0)}
              onChange={(e) => api?.miniControl?.({ type: 'seek', pos: Number(e.target.value) })}
              aria-label="Seek"
              className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
            />
          </div>
          <span className="text-[10px] tabular-nums text-gray-500 w-9">{fmt(state.dur)}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => api?.miniControl?.('prev')}
            className="p-2 rounded-lg text-gray-300 acc-hover-text hover:bg-white/5 transition-colors"
            title="Previous"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={() => api?.miniControl?.('toggle')}
            className="p-2 rounded-full acc-soft-40 acc-hover-60 border acc-border acc-on-accent transition-colors"
            title={state.playing ? 'Pause' : 'Play'}
          >
            {state.playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            onClick={() => api?.miniControl?.('next')}
            className="p-2 rounded-lg text-gray-300 acc-hover-text hover:bg-white/5 transition-colors"
            title="Next"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenLibrary}
            className="hidden sm:inline-flex p-2 rounded-lg text-gray-400 acc-hover-text hover:bg-white/5 transition-colors"
            title="Open library"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <span className="hidden lg:flex items-center gap-1.5 ml-1 text-gray-500">
            <Volume2 className="w-3.5 h-3.5" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={state.vol}
              onChange={(e) => api?.miniControl?.({ type: 'volume', vol: Number(e.target.value) })}
              aria-label="Volume"
              className="w-16 acc-range"
            />
          </span>
        </div>
      </div>
    </div>
  );
}
