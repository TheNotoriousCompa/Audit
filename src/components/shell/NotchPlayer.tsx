"use client";
import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import type { PlayerMiniState } from '@/types/electron';

interface NotchPlayerProps {
  state: PlayerMiniState | null;
  onOpenLibrary: () => void;
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function NotchPlayer({ state, onOpenLibrary }: NotchPlayerProps) {
  const [expanded, setExpanded] = useState(false);
  if (!state?.title) return null;

  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  const pct = state.dur > 0 ? Math.min(100, (state.pos / state.dur) * 100) : 0;

  return (
    <div className="audit-notch-host">
      <div className={`audit-notch ${expanded ? 'is-expanded' : ''}`}>
        <div className="audit-notch__bar">
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            className="audit-notch__info"
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse player' : 'Expand player'}
          >
            <span className="audit-notch__art">
              {state.art ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={state.art} alt="" className="w-full h-full object-cover" />
              ) : (
                <span
                  className="w-full h-full block"
                  style={{ background: `radial-gradient(circle at 35% 35%, ${state.accent || '#f3eee4'}55, #0b0b0d 72%)` }}
                />
              )}
            </span>
            <span className="min-w-0">
              <span className="audit-notch__title block">{state.title}</span>
              <span className="audit-notch__artist block">{state.artist || 'Unknown artist'}</span>
            </span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5 text-gray-500 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-gray-600 shrink-0" />}
          </button>

          <div className="audit-notch__controls">
            <button
              type="button"
              onClick={() => api?.miniControl?.('prev')}
              className="audit-notch__button"
              title="Previous"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => api?.miniControl?.('toggle')}
              className="audit-notch__button audit-notch__button--play"
              title={state.playing ? 'Pause' : 'Play'}
            >
              {state.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => api?.miniControl?.('next')}
              className="audit-notch__button"
              title="Next"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="audit-notch__panel">
            <div className="flex items-start gap-3">
              <span className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-black/40">
                {state.art ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={state.art} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span
                    className="w-full h-full block"
                    style={{ background: `radial-gradient(circle at 35% 35%, ${state.accent || '#f3eee4'}55, #0b0b0d 72%)` }}
                  />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="audit-notch__panel-title truncate">{state.title}</p>
                <p className="audit-notch__panel-meta truncate">{state.artist || 'Unknown artist'}</p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-[11px] tabular-nums text-gray-500 w-9 text-right">{fmt(state.pos)}</span>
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
                  <span className="text-[11px] tabular-nums text-gray-500 w-9">{fmt(state.dur)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenLibrary}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-[11px] text-gray-200 hover:bg-white/10 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Open library
              </button>
              <span className="flex-1" />
              <span className="flex items-center gap-1.5 text-gray-500">
                <Volume2 className="w-3.5 h-3.5" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={state.vol}
                  onChange={(e) => api?.miniControl?.({ type: 'volume', vol: Number(e.target.value) })}
                  aria-label="Volume"
                  className="w-20 acc-range"
                />
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
