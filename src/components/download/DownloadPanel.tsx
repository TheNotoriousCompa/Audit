"use client";
import React, { useRef } from 'react';
import {
  AlertTriangle, ExternalLink, FileSpreadsheet, FileText, FolderOpen, RefreshCw,
} from 'lucide-react';
import DownloadButton from '@/components/DownloadButton';
import DownloadProgressComponent from '@/components/DownloadProgress';
import StatusMessage from '@/components/StatusMessage';
import type { DownloadProgress, FfmpegStatus } from '@/types/electron';

interface DownloadPanelProps {
  url: string;
  onUrlChange: (value: string) => void;
  loading: boolean;
  isPlaylist: boolean;
  processPlaylist: boolean;
  onProcessPlaylistChange: (value: boolean) => void;
  outputFolder: string | null;
  onSelectFolder: () => void;
  onImportFile: (file: File) => void;
  onDownload: () => void;
  onStop: () => void;
  progress: DownloadProgress;
  result: string | null;
  error: string | null;
  harvest: boolean;
  onOpenLibrary: () => void;
  onPlayNow: () => void;
  ffmpeg: FfmpegStatus | null;
  ffmpegChecking: boolean;
  onCheckFfmpeg: (force?: boolean) => void;
  format: string;
  quality: string;
}

export default function DownloadPanel({
  url,
  onUrlChange,
  loading,
  isPlaylist,
  processPlaylist,
  onProcessPlaylistChange,
  outputFolder,
  onSelectFolder,
  onImportFile,
  onDownload,
  onStop,
  progress,
  result,
  error,
  harvest,
  onOpenLibrary,
  onPlayNow,
  ffmpeg,
  ffmpegChecking,
  onCheckFfmpeg,
  format,
  quality,
}: DownloadPanelProps) {
  const csvInputRef = useRef<HTMLInputElement>(null);
  const txtInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="w-full max-w-4xl mx-auto glass-base rounded-3xl p-5 sm:p-6 flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-100">Downloads</h1>
          <p className="text-sm text-gray-500 mt-1">
            Paste a link or import a list. Downloads are saved into your library.
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-gray-300">
          <span className="uppercase tracking-wider text-gray-500">{format}</span>
          <span className="text-gray-600">/</span>
          <span className="tabular-nums">{format === 'mp4' ? quality : `${quality}k`}</span>
        </div>
      </div>

      <div className="glass-base rounded-2xl p-4 sm:p-6 flex flex-col gap-5">
        {ffmpeg && !ffmpeg.found && (
          <div
            className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
            title={ffmpeg.error}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            <span className="flex-1 min-w-[180px]">
              FFmpeg was not found. Downloads that need conversion will fail.
            </span>
            <button
              onClick={() => void onCheckFfmpeg(true)}
              disabled={ffmpegChecking}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-400/30 hover:bg-amber-400/10 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${ffmpegChecking ? 'animate-spin' : ''}`} />
              {ffmpegChecking ? 'Checking' : 'Recheck'}
            </button>
            <button
              onClick={() => void window.electronAPI?.openFfmpegHelp?.()}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-400/30 hover:bg-amber-400/10 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              How to fix
            </button>
          </div>
        )}

        <div className="flex gap-2 w-full">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Paste YouTube link or 'Artist - Song Name'..."
              value={url}
              onChange={(e) => onUrlChange(e.target.value)}
              className="glass-inset w-full px-4 py-3 sm:px-5 sm:py-4 text-sm sm:text-base rounded-xl focus:ring-2 focus:ring-blue-500/50 focus:border-transparent outline-none text-gray-100 placeholder-gray-400 transition-all duration-200"
              disabled={loading}
            />
          </div>
          {isPlaylist && (
            <div className="glass-inset flex items-center rounded-xl px-4">
              <input
                type="checkbox"
                id="processPlaylist"
                checked={processPlaylist}
                onChange={(e) => onProcessPlaylistChange(e.target.checked)}
                className="h-5 w-5 text-purple-500 rounded border-gray-600 bg-gray-700 focus:ring-purple-500"
              />
              <label htmlFor="processPlaylist" className="ml-2 text-sm font-medium text-white whitespace-nowrap">
                Download Playlist
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={onSelectFolder}
            className="glass-inset glass-hover flex-1 flex items-center justify-center gap-2 px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl text-gray-200 acc-hover-text transition-colors duration-200 font-medium text-xs sm:text-sm"
          >
            <FolderOpen className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="truncate">
              {outputFolder
                ? `Output: ${outputFolder.split('\\').pop()?.split('/').pop() || 'Selected'}`
                : 'Choose Folder'}
            </span>
          </button>
          <button
            onClick={() => csvInputRef.current?.click()}
            className="glass-inset glass-hover flex-1 flex items-center justify-center gap-2 px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl text-gray-200 acc-hover-text transition-colors duration-200 font-medium text-xs sm:text-sm"
            disabled={loading}
          >
            <FileSpreadsheet className="w-4 h-4 sm:w-5 sm:h-5 acc-text" />
            <span className="hidden xs:inline">Import from</span> CSV
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) onImportFile(e.target.files[0]);
              }}
            />
          </button>
          <button
            onClick={() => txtInputRef.current?.click()}
            className="glass-inset glass-hover flex-1 flex items-center justify-center gap-2 px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl text-gray-200 acc-hover-text transition-colors duration-200 font-medium text-xs sm:text-sm"
            disabled={loading}
          >
            <FileText className="w-4 h-4 sm:w-5 sm:h-5 acc-text" />
            <span className="hidden xs:inline">Import from</span> TXT
            <input
              ref={txtInputRef}
              type="file"
              accept=".txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) onImportFile(e.target.files[0]);
              }}
            />
          </button>
        </div>

        <DownloadButton loading={loading} url={url} onDownload={onDownload} onStop={onStop} />
        <DownloadProgressComponent progress={progress} />
        <StatusMessage result={result || ''} error={error || ''} />

        {result && harvest && (
          <div className="flex gap-2">
            <button
              onClick={onOpenLibrary}
              className="glass-inset glass-hover flex-1 px-3 py-2.5 text-xs sm:text-sm font-medium rounded-xl text-gray-200 acc-hover-text transition-colors"
            >
              Open in Library
            </button>
            <button
              onClick={onPlayNow}
              className="flex-1 px-3 py-2.5 text-xs sm:text-sm font-medium acc-soft-40 acc-hover-60 border acc-border rounded-xl acc-on-accent transition-colors"
            >
              Play now
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
