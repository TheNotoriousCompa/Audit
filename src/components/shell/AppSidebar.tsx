"use client";
import React from 'react';
import {
  Disc3, Download, House, Library, PictureInPicture2, Search, Settings,
} from 'lucide-react';

export type AppView = 'home' | 'search' | 'library' | 'downloads' | 'settings';

interface AppSidebarProps {
  view: AppView;
  onView: (view: AppView) => void;
  downloadActive: boolean;
  miniOpen: boolean;
  onToggleMini: () => void;
  themeName: string;
  version: string;
}

const NAV: { id: AppView; label: string; Icon: typeof House; hint?: string }[] = [
  { id: 'home', label: 'Home', Icon: House },
  { id: 'search', label: 'Online', Icon: Search },
  { id: 'library', label: 'Library', Icon: Library },
  { id: 'downloads', label: 'Downloads', Icon: Download },
];

export default function AppSidebar({
  view,
  onView,
  downloadActive,
  miniOpen,
  onToggleMini,
  themeName,
  version,
}: AppSidebarProps) {
  return (
    <aside className="app-shell-sidebar w-[220px] shrink-0 h-full flex flex-col">
      <div
        className="h-16 shrink-0 flex items-center gap-3 px-5 border-b border-white/5"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0">
          <Disc3 className="w-5 h-5 acc-text" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold tracking-[0.18em] text-gray-100">AUDIT</span>
          <span className="block text-[10px] text-gray-500 truncate">local music workspace</span>
        </span>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-1">
        <p className="px-3 pb-2 text-[10px] uppercase tracking-[0.16em] text-gray-600">Browse</p>
        {NAV.map(({ id, label, Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              onClick={() => onView(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-colors ${
                active
                  ? 'acc-soft-20 acc-text border acc-border'
                  : 'text-gray-400 acc-hover-text hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="relative shrink-0">
                <Icon className="w-[18px] h-[18px]" />
                {id === 'downloads' && downloadActive && (
                  <span className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full acc-bg" />
                )}
              </span>
              <span className="flex-1">{label}</span>
              {id === 'downloads' && downloadActive && (
                <span className="text-[9px] uppercase tracking-wider text-gray-500">active</span>
              )}
            </button>
          );
        })}

        <p className="px-3 pt-5 pb-2 text-[10px] uppercase tracking-[0.16em] text-gray-600">Workspace</p>
        <button
          onClick={() => onView('settings')}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-colors ${
            view === 'settings'
              ? 'acc-soft-20 acc-text border acc-border'
              : 'text-gray-400 acc-hover-text hover:bg-white/5 border border-transparent'
          }`}
        >
          <Settings className="w-[18px] h-[18px] shrink-0" />
          <span className="flex-1">Settings</span>
        </button>
        <div className="px-3 pt-2 text-[10px] text-gray-600 truncate">Theme: {themeName}</div>
      </nav>

      <div className="shrink-0 border-t border-white/5 p-3 space-y-1">
        <button
          onClick={onToggleMini}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs transition-colors ${
            miniOpen ? 'acc-text acc-soft-20 border acc-border' : 'text-gray-400 acc-hover-text hover:bg-white/5 border border-transparent'
          }`}
          title={miniOpen ? 'Close mini player' : 'Open mini player'}
        >
          <PictureInPicture2 className="w-4 h-4 shrink-0" />
          <span className="flex-1 text-left">{miniOpen ? 'Close mini player' : 'Mini player'}</span>
        </button>
        <div className="flex items-center justify-between px-3 pt-1 text-[10px] text-gray-600">
          <span>Audit</span>
          <span className="tabular-nums">v{version}</span>
        </div>
      </div>
    </aside>
  );
}
