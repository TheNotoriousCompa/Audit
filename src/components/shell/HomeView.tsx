"use client";
import React from 'react';
import { ArrowRight, Download, Library, Palette, Search, Sparkles } from 'lucide-react';
import type { AppView } from './AppSidebar';

interface HomeViewProps {
  onView: (view: AppView) => void;
  themeName: string;
  libraryTrackCount?: number;
}

const ACTIONS: { id: AppView; title: string; body: string; Icon: typeof Library }[] = [
  {
    id: 'search',
    title: 'Search online',
    body: 'Find something new, then download it into your library.',
    Icon: Search,
  },
  {
    id: 'library',
    title: 'Open library',
    body: 'Songs, albums, artists, folders, playlists and the player.',
    Icon: Library,
  },
  {
    id: 'downloads',
    title: 'Downloads',
    body: 'Paste a link or import a list. Keep everything offline.',
    Icon: Download,
  },
  {
    id: 'settings',
    title: 'Make it yours',
    body: 'Themes, colors, EQ, storage and update preferences.',
    Icon: Palette,
  },
];

export default function HomeView({ onView, themeName, libraryTrackCount }: HomeViewProps) {
  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <div className="max-w-5xl mx-auto glass-base rounded-3xl min-h-[calc(100vh-6rem)] px-6 py-10 sm:py-14">
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-gray-500">
          <Sparkles className="w-3.5 h-3.5 acc-text" />
          <span>Audit workspace</span>
        </div>
        <h1 className="mt-4 text-4xl sm:text-5xl font-semibold tracking-[-0.03em] text-gray-100">
          Your music.
          <br />
          <span className="text-gray-500">One place.</span>
        </h1>
        <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-gray-400">
          Search, download and play your library without leaving the app. Online when you want it,
          local when you need it.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
          <span className="glass-inset rounded-full px-3 py-1.5">Theme: {themeName}</span>
          {typeof libraryTrackCount === 'number' && (
            <span className="glass-inset rounded-full px-3 py-1.5">
              {libraryTrackCount.toLocaleString()} tracks
            </span>
          )}
          <span className="glass-inset rounded-full px-3 py-1.5">Local-first</span>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ACTIONS.map(({ id, title, body, Icon }) => (
            <button
              key={id}
              onClick={() => onView(id)}
              className="group text-left glass-base rounded-2xl p-5 border border-white/5 hover:border-white/15 transition-colors"
            >
              <span className="flex items-center justify-between">
                <span className="w-10 h-10 rounded-xl glass-inset flex items-center justify-center">
                  <Icon className="w-5 h-5 acc-text" />
                </span>
                <ArrowRight className="w-4 h-4 text-gray-600 group-hover:text-gray-300 transition-colors" />
              </span>
              <span className="mt-5 block text-sm font-semibold text-gray-100">{title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-gray-500">{body}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
