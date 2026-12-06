"use client";
import React, { useState } from 'react';
import { Download, Loader2, Music2, Play, Search } from 'lucide-react';
import type { OnlineSearchResult } from '@/types/electron';

interface OnlineViewProps {
  onDownload: (url: string, autoplay: boolean) => void | Promise<void>;
  activeUrl: string | null;
  downloadMessage?: string | null;
  downloadError?: string | null;
  onOpenDownloads?: () => void;
  online?: boolean;
}

function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function OnlineView({
  onDownload,
  activeUrl,
  downloadMessage,
  downloadError,
  onOpenDownloads,
  online = true,
}: OnlineViewProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OnlineSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const search = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const q = query.trim();
    if (!q || loading) return;
    if (!online) {
      setError('You are offline. Reconnect to search online.');
      return;
    }
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
      if (!api?.searchYouTube) {
        setError('Online search is unavailable in this build.');
        setResults([]);
        return;
      }
      const res = await api.searchYouTube(q, 16);
      if (!res.success) {
        setError(res.error || 'Search failed');
        setResults([]);
        return;
      }
      setResults(res.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <div className="max-w-5xl mx-auto glass-base rounded-3xl min-h-[calc(100vh-6rem)] px-6 py-8 sm:py-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-100">Online</h1>
            <p className="text-sm text-gray-500 mt-1">
              Search, then download into your library. No web view, no second app.
            </p>
          </div>
        </div>

        <form onSubmit={search} className="mt-6 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search YouTube, or paste a link..."
              className="glass-inset w-full pl-10 pr-4 py-3 rounded-xl text-sm text-gray-100 placeholder-gray-500 outline-none focus:ring-2 focus:ring-white/10 disabled:opacity-60"
              autoFocus
              disabled={!online}
            />
          </div>
          <button
            type="submit"
            disabled={!online || !query.trim() || loading}
            className="px-4 py-3 rounded-xl acc-soft-30 acc-text text-sm font-medium border acc-border disabled:opacity-40 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
          </button>
        </form>

        {!online && (
          <div className="mt-4 rounded-xl border border-amber-400/15 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-200/90">
            Offline — server-side search is paused. Your local library and downloads are still available.
          </div>
        )}

        {(downloadError || downloadMessage) && (
          <div className={`mt-4 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
            downloadError
              ? 'border-red-500/20 bg-red-500/10 text-red-300'
              : 'border-white/10 bg-white/[0.04] text-gray-300'
          }`}>
            <span className="flex-1 min-w-0 break-words">{downloadError || downloadMessage}</span>
            {downloadError && onOpenDownloads && (
              <button
                onClick={onOpenDownloads}
                className="shrink-0 px-2 py-1 rounded-lg border border-red-400/20 hover:bg-red-400/10 transition-colors"
              >
                Downloads
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {!searched && !loading && (
          <div className="mt-12 flex flex-col items-center text-center">
            <span className="w-14 h-14 rounded-2xl glass-inset flex items-center justify-center">
              <Music2 className="w-6 h-6 text-gray-500" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-gray-200">Find something to keep</h2>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-gray-500">
              Search by track, artist or paste a YouTube link. Press play to download and queue it,
              or download it for later.
            </p>
          </div>
        )}

        {loading && (
          <div className="mt-8 flex items-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin acc-text" />
            Searching…
          </div>
        )}

        {searched && !loading && !error && results.length === 0 && (
          <div className="mt-8 text-sm text-gray-500">No results. Try a different search.</div>
        )}

        {results.length > 0 && (
          <div className="mt-6 glass-base rounded-2xl overflow-hidden divide-y divide-white/5">
            {results.map((result) => {
              const active = activeUrl === result.url;
              return (
                <div
                  key={result.id}
                  className="group flex items-center gap-3 px-3 py-2.5 hover:bg-white/[0.04] transition-colors"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-black/40 shrink-0">
                    {result.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={result.thumbnail}
                        alt=""
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="w-full h-full flex items-center justify-center">
                        <Music2 className="w-4 h-4 text-gray-600" />
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-gray-100 truncate">{result.title}</p>
                      {result.isPlaylist && (
                        <span className="text-[9px] uppercase tracking-wider text-gray-500 border border-white/10 rounded px-1 py-0.5 shrink-0">
                          playlist
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500 truncate">
                      {result.artist || 'Unknown artist'}
                      {result.album ? ` · ${result.album}` : ''}
                    </p>
                  </div>
                  <span className="hidden sm:block text-[11px] tabular-nums text-gray-500 w-10 text-right">
                    {fmtDuration(result.duration)}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => void onDownload(result.url, true)}
                      disabled={active}
                      title="Download and play"
                      className="p-2 rounded-lg text-gray-400 acc-hover-text hover:bg-white/5 disabled:opacity-40 transition-colors"
                    >
                      {active ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => void onDownload(result.url, false)}
                      disabled={active}
                      title="Download"
                      className="p-2 rounded-lg text-gray-400 acc-hover-text hover:bg-white/5 disabled:opacity-40 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
