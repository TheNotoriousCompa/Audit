"use client";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Footer from '@/components/sections/Footer';
import Background from "@/components/background";
import { Minus, Square, X, ArrowDownToLine, AlertTriangle, RefreshCw } from "lucide-react";
import Personalize from '@/components/sections/Personalize';
import PlayerSection from '@/components/player/PlayerSection';
import MiniView from '@/components/player/MiniView';
import Info from '@/components/sections/Info';
import AppSidebar, { type AppView } from '@/components/shell/AppSidebar';
import HomeView from '@/components/shell/HomeView';
import NotchPlayer from '@/components/shell/NotchPlayer';
import useOnlineStatus from '@/components/shell/useOnlineStatus';
import OnlineView from '@/components/online/OnlineView';
import DownloadPanel from '@/components/download/DownloadPanel';
import { DEFAULT_THEME_ID, themeClasses, themeFromColors, themeStyle } from '@/components/theme';
import type { AuditTheme, DownloadProgress, DownloadResult, DownloadStatus, FfmpegStatus, PlayerMiniState, UpdateState } from '@/types/electron';

const defaultProgress = (overrides?: Partial<DownloadProgress>): DownloadProgress => ({
    percentage: 0,
    downloaded: 0,
    total: 0,
    speed: 0,
    speed_str: '0 B/s',
    eta: 0,
    status: 'ready',
    message: '',
    _percent_str: '0%',
    _speed_str: '0 B/s',
    _eta_str: '--:--',
    downloaded_bytes: 0,
    total_bytes: 0,
    currentItem: 0,
    totalItems: 0,
    currentFile: '',
    isPlaylist: false,
    filename: '',
    speed_raw: 0,
    timestamp: Date.now(),
    ...overrides
});

function hasPlaylistParams(str: string): boolean {
    try {
        const urlObj = new URL(str);
        return urlObj.searchParams.has('list') || urlObj.pathname.includes('/playlist');
    } catch {
        return false;
    }
}

function accentContrast(hex: string): string {
  const raw = (hex || '').replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#ffffff';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.6 ? '#0b0b0d' : '#ffffff';
}

export default function Home() {
    const [url, setUrl] = useState("");
    const [outputFolder, setOutputFolder] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [activeDownloadUrl, setActiveDownloadUrl] = useState<string | null>(null);
    const [result, setResult] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [quality, setQuality] = useState("320");
    const [format, setFormat] = useState('mp3');
    const [fps, setFps] = useState<number | null>(null);
    const skipExisting = true;
    const timeout = 300;
    const [view, setView] = useState<AppView>('library');
    const [settingsTab, setSettingsTab] = useState<'themes' | 'download' | 'about'>('themes');
    const online = useOnlineStatus();
    const [showUpdate, setShowUpdate] = useState(false);
    const [updateState, setUpdateState] = useState<UpdateState | null>(null);
    const [dismissedUpdate, setDismissedUpdate] = useState<string | null>(null);

    // Server and client must render the same first paint: reading
    // localStorage in a useState initializer caused a hydration mismatch
    // ("This won't be patched up"), which froze tab/color updates. Defaults
    // are rendered, the saved values are applied after mount instead.
    const DEFAULT_COLORS = { lineColor: '#ffffff', backgroundColor: '#000000' };
    type ColorOverride = { lineColor?: string; backgroundColor?: string };
    const [colors, setColors] = useState(DEFAULT_COLORS);
    const [colorOverrides, setColorOverrides] = useState<Record<string, ColorOverride>>({});
    const colorsLoaded = useRef(false);
    const colorOverridesLoaded = useRef(false);

    // Apply saved colors once, right after hydration.
    useEffect(() => {
        try {
            const savedColors = localStorage.getItem('waveColors_v2');
            if (savedColors) {
                const parsed = JSON.parse(savedColors) as { lineColor?: unknown; backgroundColor?: unknown };
                if (parsed && typeof parsed.lineColor === 'string') {
                    // Migrate the previous default accent to the new white one.
                    const lineColor = parsed.lineColor.toLowerCase() === '#50c878' ? '#ffffff' : parsed.lineColor;
                    setColors({
                        lineColor,
                        backgroundColor: typeof parsed.backgroundColor === 'string' ? parsed.backgroundColor : '#000000'
                    });
                }
            }
        } catch {
            // keep defaults
        } finally {
            colorsLoaded.current = true;
        }
    }, []);

    // Save colors to localStorage whenever they change (after the load above).
    useEffect(() => {
        if (!colorsLoaded.current) return;
        try {
            localStorage.setItem('waveColors_v2', JSON.stringify(colors));
        } catch {
            // session-only
        }
    }, [colors]);

    // Per-theme color overrides: changing Accent/Background in a theme must
    // affect that theme only, while "Reset" returns to the theme's own tokens.
    useEffect(() => {
        try {
            const raw = localStorage.getItem('audit-theme-color-overrides');
            if (raw) {
                const parsed = JSON.parse(raw) as unknown;
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    const next: Record<string, ColorOverride> = {};
                    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
                        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
                        const entry = value as Record<string, unknown>;
                        const override: ColorOverride = {};
                        if (typeof entry.lineColor === 'string') override.lineColor = entry.lineColor;
                        if (typeof entry.backgroundColor === 'string') override.backgroundColor = entry.backgroundColor;
                        if (Object.keys(override).length > 0) next[id] = override;
                    }
                    setColorOverrides(next);
                }
            }
        } catch {
            // theme colors remain authoritative
        } finally {
            colorOverridesLoaded.current = true;
        }
    }, []);

    useEffect(() => {
        if (!colorOverridesLoaded.current) return;
        try {
            localStorage.setItem('audit-theme-color-overrides', JSON.stringify(colorOverrides));
        } catch {
            // session-only
        }
    }, [colorOverrides]);

    const [themes, setThemes] = useState<AuditTheme[]>([]);
    const [activeThemeId, setActiveThemeId] = useState(DEFAULT_THEME_ID);
    const [themeMessage, setThemeMessage] = useState<string | null>(null);
    const [backgroundOverrides, setBackgroundOverrides] = useState<Record<string, string>>({});
    const themesLoaded = useRef(false);
    const backgroundsLoaded = useRef(false);

    useEffect(() => {
        let live = true;
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        const saved = (() => {
            try { return localStorage.getItem('audit-theme-id'); } catch { return null; }
        })();
        Promise.resolve(api?.listThemes?.())
            .then((list) => {
                if (!live) return;
                const next = Array.isArray(list) ? list : [];
                setThemes(next);
                setActiveThemeId(saved && next.some((theme) => theme.id === saved) ? saved : DEFAULT_THEME_ID);
            })
            .catch(() => {
                if (live) setThemes([]);
            })
            .finally(() => {
                if (live) themesLoaded.current = true;
            });
        return () => { live = false; };
    }, []);

    useEffect(() => {
        if (!themesLoaded.current) return;
        try {
            localStorage.setItem('audit-theme-id', activeThemeId);
        } catch {
            // session-only
        }
    }, [activeThemeId]);

    useEffect(() => {
        try {
            const saved = localStorage.getItem('audit-theme-backgrounds');
            if (saved) {
                const parsed = JSON.parse(saved) as unknown;
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    const next: Record<string, string> = {};
                    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
                        if (typeof value === 'string' && value.startsWith('data:image/')) next[id] = value;
                    }
                    setBackgroundOverrides(next);
                }
            }
        } catch {
            // use theme defaults
        } finally {
            backgroundsLoaded.current = true;
        }
    }, []);

    useEffect(() => {
        if (!backgroundsLoaded.current) return;
        try {
            localStorage.setItem('audit-theme-backgrounds', JSON.stringify(backgroundOverrides));
        } catch {
            // session-only
        }
    }, [backgroundOverrides]);

    const activeTheme = themes.find((theme) => theme.id === activeThemeId) || null;
    const activeColorOverride = colorOverrides[activeThemeId] || {};
    const activeBackgroundImage = backgroundOverrides[activeThemeId] || activeTheme?.tokens.backgroundImage || null;
    const effectiveAccent = activeColorOverride.lineColor || activeTheme?.tokens.accent || colors.lineColor;
    const effectiveBackground = activeColorOverride.backgroundColor || activeTheme?.tokens.background || colors.backgroundColor;
    const effectiveAccentContrast = activeColorOverride.lineColor
        ? accentContrast(effectiveAccent)
        : (activeTheme?.tokens.accentContrast || accentContrast(effectiveAccent));
    // The mini window and the shell both need the effective theme, not the
    // raw JSON theme, so a per-theme color override reaches them too.
    const effectiveTheme = useMemo(
        () => (activeTheme
            ? {
                ...activeTheme,
                tokens: {
                    ...activeTheme.tokens,
                    accent: effectiveAccent,
                    accentContrast: effectiveAccentContrast,
                    background: effectiveBackground,
                },
            }
            : null),
        [activeTheme, effectiveAccent, effectiveBackground, effectiveAccentContrast]
    );
    const hasColorOverrides = Boolean(activeColorOverride.lineColor || activeColorOverride.backgroundColor);
    const activeThemeStyle = effectiveTheme
        ? {
            ...themeStyle(effectiveTheme),
            '--audit-accent': effectiveAccent,
            '--audit-accent-contrast': effectiveAccentContrast,
        } as React.CSSProperties
        : {
            '--audit-accent': effectiveAccent,
            '--audit-accent-contrast': effectiveAccentContrast,
            '--theme-bg': effectiveBackground,
        } as React.CSSProperties;

    // The main and mini windows share an origin, so the mini player can read
    // the active theme without sending the (potentially large) wallpaper over
    // IPC on every state tick.
    useEffect(() => {
        try {
            if (effectiveTheme) {
                localStorage.setItem('audit-active-theme', JSON.stringify(effectiveTheme));
            } else {
                localStorage.removeItem('audit-active-theme');
            }
        } catch {
            // theme snapshot is best-effort
        }
    }, [effectiveTheme]);

    const handleSelectTheme = useCallback((id: string) => {
        setActiveThemeId(id);
        setThemeMessage(null);
    }, []);

    const handleColorChange = useCallback((type: 'lineColor' | 'backgroundColor', value: string) => {
        setColors((prev) => ({ ...prev, [type]: value }));
        setColorOverrides((prev) => ({
            ...prev,
            [activeThemeId]: { ...prev[activeThemeId], [type]: value },
        }));
    }, [activeThemeId]);

    const handleResetColors = useCallback(() => {
        setColorOverrides((prev) => {
            const next = { ...prev };
            delete next[activeThemeId];
            return next;
        });
        if (activeThemeId === DEFAULT_THEME_ID) {
            setColors({ lineColor: '#ffffff', backgroundColor: '#000000' });
        }
    }, [activeThemeId]);

    const handleImportTheme = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.importTheme) {
            setThemeMessage('Theme import is unavailable in this build.');
            return;
        }
        const result = await api.importTheme();
        if (result?.success) {
            setThemes(result.themes || []);
            if (result.imported) {
                setActiveThemeId(result.imported.id);
                setThemeMessage(`Imported ${result.imported.name}`);
            }
        } else if (result?.error) {
            setThemeMessage(result.error);
        }
    }, []);

    const handleExportTheme = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.exportTheme) {
            setThemeMessage('Theme export is unavailable in this build.');
            return;
        }
        const theme = effectiveTheme
            ? {
                ...effectiveTheme,
                tokens: { ...effectiveTheme.tokens, backgroundImage: activeBackgroundImage || undefined },
            }
            : themeFromColors(
                { lineColor: effectiveAccent, backgroundColor: effectiveBackground },
                activeBackgroundImage
            );
        const ok = await api.exportTheme(theme);
        setThemeMessage(ok ? 'Theme exported.' : 'Theme export canceled.');
    }, [effectiveTheme, activeBackgroundImage, effectiveAccent, effectiveBackground]);

    const handleDeleteTheme = useCallback(async (id: string) => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.deleteTheme) return;
        const next = await api.deleteTheme(id);
        setThemes(next || []);
        if (activeThemeId === id) setActiveThemeId(DEFAULT_THEME_ID);
        setThemeMessage('Theme removed.');
    }, [activeThemeId]);

    const handleOpenThemesFolder = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (api?.openThemesFolder) await api.openThemesFolder();
    }, []);

    useEffect(() => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.getUpdateState) return;
        void api.getUpdateState().then(setUpdateState).catch(() => undefined);
        api.onUpdateState?.(setUpdateState);
    }, []);

    useEffect(() => {
        try {
            setDismissedUpdate(localStorage.getItem('audit-update-dismissed'));
        } catch {
            // no dismissal memory
        }
    }, []);

    useEffect(() => {
        if (!updateState) return;
        if (
            updateState.status === 'available'
            && updateState.availableVersion
            && dismissedUpdate !== updateState.availableVersion
        ) {
            setShowUpdate(true);
            return;
        }
        if (
            updateState.status === 'available'
            || updateState.status === 'downloading'
            || updateState.status === 'ready'
            || updateState.status === 'error'
        ) return;
        setShowUpdate(false);
    }, [updateState, dismissedUpdate]);

    const dismissUpdate = useCallback(() => {
        if (updateState?.availableVersion) {
            try {
                localStorage.setItem('audit-update-dismissed', updateState.availableVersion);
            } catch {
                // session-only
            }
            setDismissedUpdate(updateState.availableVersion);
        }
        setShowUpdate(false);
    }, [updateState?.availableVersion]);

    const handleUpdateDownload = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.downloadUpdate) return;
        setUpdateState(await api.downloadUpdate());
    }, []);

    const handleUpdateRestart = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (api?.restartForUpdate) await api.restartForUpdate();
    }, []);

    const handleUpdateCheck = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.checkForUpdates) return;
        setUpdateState(await api.checkForUpdates());
    }, []);

    const handlePickBackground = useCallback(async () => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.pickThemeBackground) {
            setThemeMessage('Background image selection is unavailable in this build.');
            return;
        }
        const result = await api.pickThemeBackground();
        if (result?.success && result.dataUrl) {
            setBackgroundOverrides((prev) => ({ ...prev, [activeThemeId]: result.dataUrl as string }));
            setThemeMessage('Background image applied. Export the theme to keep it.');
        } else if (result?.error) {
            setThemeMessage(result.error);
        }
    }, [activeThemeId]);

    const handleClearBackground = useCallback(() => {
        setBackgroundOverrides((prev) => {
            const next = { ...prev };
            delete next[activeThemeId];
            return next;
        });
        setThemeMessage(activeTheme?.tokens.backgroundImage ? 'Using the theme background.' : 'Background image cleared.');
    }, [activeThemeId, activeTheme]);

    const [progress, setProgress] = useState<DownloadProgress>(defaultProgress());
    const [ffmpeg, setFfmpeg] = useState<FfmpegStatus | null>(null);
    const [ffmpegChecking, setFfmpegChecking] = useState(false);

    const checkFfmpeg = useCallback(async (force = false) => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        if (!api?.ffmpegStatus) return;
        setFfmpegChecking(true);
        try {
            const status = await api.ffmpegStatus(force);
            setFfmpeg(status);
        } catch (err) {
            console.error('FFmpeg status check failed:', err);
        } finally {
            setFfmpegChecking(false);
        }
    }, []);

    useEffect(() => {
        void checkFfmpeg(false);
    }, [checkFfmpeg]);

    const [processPlaylist, setProcessPlaylist] = useState(false);
    const [isPlaylist, setIsPlaylist] = useState(false);
    // Restore the last workspace after hydration (deterministic first paint).
    useEffect(() => {
        try {
            const saved = localStorage.getItem('audit-view');
            if (saved === 'home' || saved === 'search' || saved === 'library' || saved === 'downloads' || saved === 'settings') {
                setView(saved);
            }
        } catch {
            // keep default
        }
    }, []);
    useEffect(() => {
        try {
            localStorage.setItem('audit-view', view);
        } catch {
            // session-only
        }
    }, [view]);
    const [harvest, setHarvest] = useState<{ since: number; autoplay: boolean } | null>(null);
    const clearHarvest = useCallback(() => setHarvest(null), []);
    const [playerState, setPlayerState] = useState<PlayerMiniState | null>(null);
    const [isMini, setIsMini] = useState(false);
    const [miniOpen, setMiniOpen] = useState(false);

    useEffect(() => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        api?.onPlayerState?.((state) => setPlayerState(state));
    }, []);

    // Track whether the floating mini player is on screen (toggle button state).
    useEffect(() => {
        const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
        api?.onMiniState?.((open) => setMiniOpen(open));
        api?.queryMini?.();
    }, []);

    // Floating mini-player window shows ONLY the player. The packaged renderer
    // is served from app:// without a hash, so the preload-provided
    // `isMiniWindow` flag is the source of truth; hash and IPC stay as fallbacks.
    useEffect(() => {
        if (typeof window !== 'undefined') {
            if (window.electronAPI?.isMiniWindow) {
                setIsMini(true);
                return;
            }
            if (window.location.hash === '#mini') {
                setIsMini(true);
                return;
            }
            if (window.electronAPI?.onMiniMode) {
                window.electronAPI.onMiniMode(() => setIsMini(true));
            }
        }
    }, []);

    // Cancellation ref
    const isCancelled = useRef(false);

    // Reset to ready state after 3 seconds of completion (single files and playlists)
    useEffect(() => {
        if (progress.status === 'finished' || progress.status === 'error') {
            const timer = setTimeout(() => {
                // Clear only the transient progress. Results and errors stay
                // visible until the next action, especially on the Online tab.
                setProgress(defaultProgress());
                setLoading(false);
            }, 3000);

            return () => clearTimeout(timer);
        }
    }, [progress.status, progress.isPlaylist]);

    // Register progress listener from Python script
    useEffect(() => {
        if (typeof window !== 'undefined' && window.electronAPI?.onDownloadProgress) {
            const handleProgress = (_event: unknown, data: Partial<DownloadProgress> & Record<string, unknown>) => {
                try {
                    console.log('[Frontend] Progress received:', data);

                    // Extract and calculate values
                    const percentage = typeof data.percentage === 'number' ? data.percentage :
                        (data._percent_str ? parseFloat(String(data._percent_str).replace(/[^\d.]/g, '')) || 0 : 0);

                    const downloaded = Number(data.downloaded_bytes || data.downloaded || 0);
                    const total = Number(data.total_bytes || data.total || 0);

                    // Calculate speed
                    let speed = 0;
                    const speed_str = String(data.speed_str || data._speed_str || '0 B/s');
                    if (typeof data.speed === 'number') {
                        speed = data.speed;
                    } else if (data._speed_str) {
                        const speedMatch = String(data._speed_str).match(/([\d.]+)\s*([KMG]?B)\/s/);
                        if (speedMatch) {
                            const value = parseFloat(speedMatch[1]);
                            const unit = speedMatch[2];
                            const multiplier =
                                unit === 'KB' ? 1024 :
                                    unit === 'MB' ? 1024 * 1024 :
                                        unit === 'GB' ? 1024 * 1024 * 1024 : 1;
                            speed = value * multiplier;
                        }
                    }

                    // Parse ETA
                    let eta = 0;
                    if (typeof data.eta === 'number') {
                        eta = data.eta;
                    } else if (data._eta_str && data._eta_str !== '--:--') {
                        const parts = String(data._eta_str).split(':').map(Number);
                        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                            eta = (parts[0] * 60) + parts[1];
                        }
                    }

                    // Map Python playlist fields to frontend fields
                    const currentItem = typeof data.currentItem === 'number' ? data.currentItem :
                        typeof data.playlist_index === 'number' ? data.playlist_index : 0;

                    const totalItems = typeof data.totalItems === 'number' ? data.totalItems :
                        typeof data.playlist_count === 'number' ? data.playlist_count : 0;

                    const playlistName = typeof data.playlist_name === 'string' ? data.playlist_name :
                        typeof data.playlistName === 'string' ? data.playlistName : undefined;

                    // Build the normalized progress object
                    const newProgress: DownloadProgress = {
                        percentage: Math.min(100, Math.max(0, percentage)),
                        downloaded,
                        total,
                        speed,
                        speed_str: typeof data.speed_str === 'string' ? data.speed_str :
                            typeof data._speed_str === 'string' ? data._speed_str : '0 B/s',
                        eta,
                        status: (typeof data.status === 'string' ? data.status : 'downloading') as DownloadStatus,
                        message: typeof data.message === 'string' ? data.message : '',
                        _percent_str: typeof data._percent_str === 'string' ? data._percent_str : `${percentage}%`,
                        _speed_str: typeof data._speed_str === 'string' ? data._speed_str : speed_str,
                        _eta_str: typeof data._eta_str === 'string' ? data._eta_str : '--:--',
                        downloaded_bytes: downloaded,
                        total_bytes: total,
                        currentItem,
                        totalItems,
                        currentFile: typeof data.currentFile === 'string' ? data.currentFile :
                            typeof data.filename === 'string' ? data.filename : '',
                        isPlaylist: Boolean(data.isPlaylist || totalItems > 1),
                        playlistName: playlistName,
                        filename: typeof data.filename === 'string' ? data.filename :
                            typeof data.currentFile === 'string' ? data.currentFile : '',
                        speed_raw: speed,
                        timestamp: Date.now(),
                        total_playlist_eta: Number(data.total_playlist_eta || 0),

                        // New explicit percentage fields
                        file_percent: typeof data.file_percent === 'number' ? data.file_percent : 0,
                        playlist_percent: typeof data.playlist_percent === 'number' ? data.playlist_percent : 0
                    };

                    console.log('[Frontend] Setting progress:', newProgress);
                    setProgress(newProgress);

                } catch (error) {
                    console.error('[Frontend] Error processing progress update:', error, 'Data:', data);
                }
            };

            console.log('[Frontend] Registering progress listener');
            window.electronAPI.onDownloadProgress(handleProgress);

            // Cleanup listener
            return () => {
                if (window.electronAPI?.removeProgressListener) {
                    window.electronAPI.removeProgressListener(handleProgress);
                }
            };
        }
    }, []);

    // Load the last used output folder on component mount
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const lastFolder = localStorage.getItem('lastOutputFolder');
            if (lastFolder) {
                setOutputFolder(lastFolder);
                console.log('Loaded last used folder:', lastFolder);
            }
        }
    }, []);

    // Detect playlist URLs when URL changes
    useEffect(() => {
        if (url.trim()) {
            const playlistDetected = hasPlaylistParams(url);
            setIsPlaylist(playlistDetected);
            // Auto-enable playlist processing if a playlist is detected
            if (playlistDetected) {
                setProcessPlaylist(true);
            }
        } else {
            setIsPlaylist(false);
            setProcessPlaylist(false);
        }
    }, [url]);

    const handleSelectFolder = async () => {
        try {
            // Check if we're running in Electron
            if (typeof window !== 'undefined' && window.electronAPI?.selectFolder) {
                const folder = await window.electronAPI.selectFolder();
                if (folder) {
                    setOutputFolder(folder);
                    console.log('Selected folder:', folder);
                    // Save the selected folder to local storage
                    localStorage.setItem('lastOutputFolder', folder);
                }
            } else {
                console.warn('Electron API not available - running in browser mode');
                // Fallback for browser testing
                if (process.env.NODE_ENV === 'development') {
                    const mockFolder = 'C:/Users/Public/Downloads';
                    console.log('Using mock folder for development:', mockFolder);
                    setOutputFolder(mockFolder);
                } else {
                    alert("Folder selection is only available in the desktop app.");
                }
            }
        } catch (err) {
            console.error('Error selecting folder:', err);
            alert('Error selecting folder: Unknown error');
        }
    };

    // Handle file import (CSV/TXT)
    const handleImportFile = async (file: File) => {
        setLoading(true);
        setResult(null);
        setError(null);
        setProgress(defaultProgress({ status: 'downloading', message: 'Starting batch download...' }));
        const batchStartedAt = Date.now();

        try {
            const text = await file.text();
            const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
            
            if (lines.length === 0) {
                throw new Error("File is empty or contains no valid lines.");
            }

            let successCount = 0;
            let failCount = 0;
            
            isCancelled.current = false;

            for (let i = 0; i < lines.length; i++) {
                if (isCancelled.current) {
                    setResult(`Batch cancelled. Success: ${successCount}, Failed: ${failCount}`);
                    break;
                }

                const query = lines[i];
                
                // Update progress message for the overall batch
                setProgress(prev => ({
                    ...prev,
                    status: 'downloading',
                    message: `Batch: Processing item ${i + 1} of ${lines.length}...`,
                }));

                const options: {
                    outputDir?: string;
                    quality: string;
                    fps?: number;
                    timeout: number;
                    skipExisting: boolean;
                    processPlaylist: boolean;
                    format: 'mp3' | 'm4a' | 'flac' | 'wav' | 'opus' | 'best';
                } = {
                    outputDir: outputFolder || undefined,
                    quality,
                    fps: fps || undefined,
                    timeout,
                    skipExisting,
                    processPlaylist: false,
                    format: format as 'mp3' | 'm4a' | 'flac' | 'wav' | 'opus' | 'best'
                };

                try {
                    const result = await window.electronAPI.convertYoutube(query, options);

                    if (result.success) {
                        successCount++;
                    } else {
                        failCount++;
                        console.error(`Failed to download ${query}:`, result.error);
                    }
                } catch (e) {
                    failCount++;
                    console.error(`Error downloading ${query}:`, e);
                }
            }

            if (!isCancelled.current) {
                setResult(`Batch completed. Success: ${successCount}, Failed: ${failCount}`);
                if (successCount > 0) setHarvest({ since: batchStartedAt, autoplay: false });
                setProgress(prev => ({
                    ...prev,
                    status: 'finished',
                    percentage: 100,
                    message: 'Batch completed'
                }));
            }
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error processing file';
            setError(errorMessage);
            setProgress(prev => ({
                ...prev,
                status: 'error',
                message: errorMessage
            }));
        } finally {
            setLoading(false);
        }
    };

    // Handle download
    const handleDownload = async (targetUrl?: string, autoplay = false) => {
        const rawQuery = (targetUrl ?? url).trim();
        if (!rawQuery) {
            setError('Please enter a YouTube URL or search query');
            return;
        }
        if (!targetUrl) setUrl(rawQuery);

        if (!outputFolder) {
            setError('Please select an output folder');
            return;
        }

        setLoading(true);
        setActiveDownloadUrl(rawQuery);
        setError(null);
        setResult(null);

        setProgress(defaultProgress({ status: 'downloading', message: 'Initializing download...' }));
        const downloadStartedAt = Date.now();

        try {
            // Prepare the query string
            let query = rawQuery;
            const isYoutubeUrl = query.match(/(youtube\.com|youtu\.be)/i);
            if (!isYoutubeUrl) {
                query = `ytsearch1:${query}`;
            }

            // Prepare options object with proper typing
            const options: {
                outputDir?: string;
                quality: string;
                fps?: number;
                timeout: number;
                skipExisting: boolean;
                processPlaylist: boolean;
                format: 'mp3' | 'm4a' | 'flac' | 'wav' | 'opus' | 'best';
            } = {
                outputDir: outputFolder || undefined,
                quality,
                fps: fps || undefined,
                timeout,
                skipExisting,
                processPlaylist,
                format: format as 'mp3' | 'm4a' | 'flac' | 'wav' | 'opus' | 'best'
            };

            console.log('[Frontend] Starting download with options:', options);

            // Reset cancellation status
            isCancelled.current = false;

            // Call Electron API with proper type assertion
            if (typeof window !== 'undefined' && window.electronAPI?.convertYoutube) {
                const result: DownloadResult = await window.electronAPI.convertYoutube(query, options);

                // Check if cancelled
                if (isCancelled.current) {
                    console.log('Download processing cancelled by user');
                    return;
                }

                if (result.success) {
                    const savedPath = result.outputPath || result.message || outputFolder;
                    setResult(`Downloaded successfully to: ${savedPath}`);
                    setHarvest({ since: downloadStartedAt, autoplay });
                    if (autoplay) setView('library');
                    setProgress(prev => ({ ...prev, status: 'finished', percentage: 100 }));
                } else {
                    const failure = result.error || result.message || 'Failed to download';
                    setError(failure);
                    setProgress(prev => ({ ...prev, status: 'error', message: failure }));
                    void checkFfmpeg(true);
                }
            } else {
                setError('Electron API not available');
                setProgress(prev => ({ ...prev, status: 'error', message: 'Electron API not available' }));
            }
        } catch (err) {
            console.error('Error during download:', err);
            const errorMsg = err instanceof Error ? err.message : 'An unknown error occurred during download';
            setError(errorMsg);
            setProgress(prev => ({ ...prev, status: 'error', message: errorMsg }));
        } finally {
            setLoading(false);
            setActiveDownloadUrl(null);
        }
    };

    const downloadActive = loading || progress.status === 'downloading' || progress.status === 'starting';
    const viewLabel: Record<AppView, string> = {
        home: 'Home',
        search: 'Online',
        library: 'Library',
        downloads: 'Downloads',
        settings: 'Settings',
    };
    const themeName = activeTheme?.name || 'Default';
    const appVersion = '1.5.1';

    return (
        <main
            data-audit-theme={activeTheme?.id}
            className={`relative h-screen overflow-hidden ${effectiveTheme ? themeClasses(effectiveTheme) : ''}`}
            style={activeThemeStyle}
        >
            {isMini ? (
                <MiniView />
            ) : (
            <>
            <div className={`absolute inset-0 ${activeBackgroundImage ? '' : 'opacity-25'}`}>
                <Background
                    waves={activeTheme?.tokens.waves !== false}
                    image={activeBackgroundImage || undefined}
                    lineColor={effectiveAccent}
                    backgroundColor={effectiveBackground}
                />
            </div>
            <div className="app-shell-scrim" />

            <NotchPlayer
                state={playerState}
                onOpenLibrary={() => setView('library')}
            />

            <div className="relative z-10 flex h-screen">
                <AppSidebar
                    view={view}
                    onView={setView}
                    downloadActive={downloadActive}
                    miniOpen={miniOpen}
                    onToggleMini={() => window.electronAPI?.toggleMini?.()}
                    themeName={themeName}
                    version={appVersion}
                />

                <section className="flex-1 min-w-0 flex flex-col">
                    <header
                        className="app-shell-topbar h-12 shrink-0 flex items-center justify-between gap-3 px-4"
                        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] uppercase tracking-[0.18em] text-gray-600">Audit</span>
                            <span className="text-gray-700">/</span>
                            <span className="text-sm font-medium text-gray-200 truncate">{viewLabel[view]}</span>
                            {view === 'library' && (
                                <span className="hidden sm:inline text-[10px] text-gray-600">local player</span>
                            )}
                        </div>

                        <div
                            className="flex items-center gap-2 shrink-0"
                            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                        >
                            {updateState && updateState.canAutoUpdate && (
                                updateState.status === 'available'
                                || updateState.status === 'downloading'
                                || updateState.status === 'ready'
                                || (updateState.status === 'error' && showUpdate)
                            ) && (
                                <button
                                    onClick={() => setShowUpdate((open) => !open)}
                                    className={`relative p-1 transition-colors ${updateState.status === 'ready' ? 'acc-text' : 'text-gray-300 acc-hover-text'}`}
                                    title={
                                        updateState.status === 'ready'
                                            ? `Update ${updateState.availableVersion || ''} ready`
                                            : updateState.status === 'downloading'
                                                ? 'Downloading update'
                                                : updateState.status === 'error'
                                                    ? 'Update error'
                                                    : `Update ${updateState.availableVersion || ''} available`
                                    }
                                >
                                    {updateState.status === 'downloading'
                                        ? <RefreshCw className="w-4 h-4 animate-spin" />
                                        : updateState.status === 'error'
                                            ? <AlertTriangle className="w-4 h-4" />
                                            : <ArrowDownToLine className="w-4 h-4" />}
                                    {updateState.status === 'ready' && (
                                        <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                    )}
                                </button>
                            )}
                            <button
                                onClick={() => window.electronAPI?.windowMinimize?.()}
                                className="p-1 text-gray-300 acc-hover-text transition-colors"
                                title="Minimize"
                            >
                                <Minus className="w-4 h-4" />
                            </button>
                            <button
                                onClick={() => window.electronAPI?.windowMaximize?.()}
                                className="p-1 text-gray-300 acc-hover-text transition-colors"
                                title="Maximize"
                            >
                                <Square className="w-3.5 h-3.5" />
                            </button>
                            <button
                                onClick={() => window.electronAPI?.windowClose?.()}
                                className="p-1 text-gray-300 acc-hover-text transition-colors"
                                title="Close"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </header>

                    {!online && (
                        <div className="shrink-0 flex items-center gap-2 px-4 py-2 border-b border-amber-400/10 bg-amber-400/[0.06] text-[11px] text-amber-200/90">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
                            <span className="flex-1">
                                Offline — your local library, downloads and player remain available.
                            </span>
                            <button
                                onClick={() => setView('library')}
                                className="px-2 py-0.5 rounded-lg border border-amber-300/20 hover:bg-amber-300/10 transition-colors"
                            >
                                Library
                            </button>
                        </div>
                    )}

                    {showUpdate && updateState && (
                        <div
                            className="absolute top-14 right-4 z-50 w-[300px] max-w-[calc(100vw-1rem)] rounded-2xl glass-popover p-3 flex flex-col gap-2"
                            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                        >
                            <div className="flex items-center gap-2 px-1 min-w-0">
                                <span className="w-1.5 h-1.5 rounded-full acc-bg shrink-0" />
                                <h2 className="text-sm font-semibold text-white">
                                    {updateState.status === 'ready'
                                        ? 'Update ready'
                                        : updateState.status === 'error'
                                            ? 'Update error'
                                            : 'Update available'}
                                </h2>
                                <button
                                    onClick={dismissUpdate}
                                    className="ml-auto p-1 rounded-lg text-gray-500 acc-hover-text transition-colors"
                                    title="Close"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            {updateState.status === 'available' && (
                                <>
                                    <div className="px-1 text-[11px] text-gray-300">
                                        Audit {updateState.availableVersion} is available. Nothing is downloaded until you choose it.
                                    </div>
                                    {updateState.releaseNotes && (
                                        <div className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/5 bg-white/[0.03] p-2 text-[10px] text-gray-400">
                                            {updateState.releaseNotes}
                                        </div>
                                    )}
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleUpdateDownload}
                                            className="flex-1 px-2 py-1.5 rounded-lg acc-soft-30 acc-text text-[11px] font-medium transition-colors"
                                        >
                                            Download update
                                        </button>
                                        <button
                                            onClick={dismissUpdate}
                                            className="px-2 py-1.5 rounded-lg text-[11px] text-gray-400 hover:text-white transition-colors"
                                        >
                                            Later
                                        </button>
                                    </div>
                                </>
                            )}

                            {updateState.status === 'downloading' && (
                                <div className="flex items-center gap-2 px-1 py-1 text-[11px] text-gray-300">
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin acc-text" />
                                    Downloading update in the background. You can keep using Audit.
                                </div>
                            )}

                            {updateState.status === 'ready' && (
                                <>
                                    <div className="px-1 text-[11px] text-gray-300">
                                        Audit {updateState.availableVersion || ''} has been downloaded. Restart to apply it.
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleUpdateRestart}
                                            className="flex-1 px-2 py-1.5 rounded-lg acc-soft-30 acc-text text-[11px] font-medium transition-colors"
                                        >
                                            Restart and install
                                        </button>
                                        <button
                                            onClick={dismissUpdate}
                                            className="px-2 py-1.5 rounded-lg text-[11px] text-gray-400 hover:text-white transition-colors"
                                        >
                                            Later
                                        </button>
                                    </div>
                                </>
                            )}

                            {updateState.status === 'error' && (
                                <>
                                    <div className="px-1 text-[11px] text-red-300 break-words">
                                        {updateState.error || 'Update check failed.'}
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleUpdateCheck}
                                            className="flex-1 px-2 py-1.5 rounded-lg acc-soft-30 acc-text text-[11px] font-medium transition-colors"
                                        >
                                            Try again
                                        </button>
                                        <button
                                            onClick={dismissUpdate}
                                            className="px-2 py-1.5 rounded-lg text-[11px] text-gray-400 hover:text-white transition-colors"
                                        >
                                            Close
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    <div className="relative flex-1 min-h-0">
                        {view === 'home' && (
                            <HomeView
                                onView={setView}
                                themeName={themeName}
                            />
                        )}

                        <div className={view === 'search' ? 'h-full' : 'hidden'}>
                            <OnlineView
                                onDownload={handleDownload}
                                activeUrl={loading ? activeDownloadUrl : null}
                                downloadMessage={loading ? 'Downloading…' : result ? 'Download complete. It will appear in your library.' : null}
                                downloadError={error}
                                onOpenDownloads={() => setView('downloads')}
                                online={online}
                            />
                        </div>

                        <div className={view === 'library' ? 'h-full overflow-y-auto px-4 py-4' : 'hidden'}>
                            <div className="max-w-6xl mx-auto glass-base rounded-2xl p-4 min-h-[calc(100vh-6rem)]">
                                <PlayerSection
                                    outputFolder={outputFolder}
                                    lineColor={effectiveAccent}
                                    harvest={harvest}
                                    onHarvestDone={clearHarvest}
                                />
                            </div>
                        </div>

                        <div className={view === 'downloads' ? 'h-full overflow-y-auto px-4 py-6' : 'hidden'}>
                            <DownloadPanel
                                url={url}
                                onUrlChange={setUrl}
                                loading={loading}
                                isPlaylist={isPlaylist}
                                processPlaylist={processPlaylist}
                                onProcessPlaylistChange={setProcessPlaylist}
                                outputFolder={outputFolder}
                                onSelectFolder={handleSelectFolder}
                                onImportFile={handleImportFile}
                                onDownload={handleDownload}
                                onStop={() => {
                                    if (typeof window !== 'undefined' && window.electronAPI?.stopDownload) {
                                        isCancelled.current = true;
                                        window.electronAPI.stopDownload();
                                        setLoading(false);
                                        setProgress(prev => ({
                                            ...prev,
                                            status: 'info',
                                            message: 'Download Stopped',
                                        }));
                                    }
                                }}
                                progress={progress}
                                result={result}
                                error={error}
                                harvest={Boolean(harvest)}
                                onOpenLibrary={() => setView('library')}
                                onPlayNow={() => {
                                    setHarvest((h) => (h ? { ...h, autoplay: true } : h));
                                    setView('library');
                                }}
                                ffmpeg={ffmpeg}
                                ffmpegChecking={ffmpegChecking}
                                onCheckFfmpeg={checkFfmpeg}
                                format={format}
                                quality={quality}
                            />
                        </div>

                        {view === 'settings' && (
                            <div className="h-full overflow-y-auto px-4 py-4">
                                <div className="max-w-4xl mx-auto glass-base rounded-3xl p-5 sm:p-6 min-h-[calc(100vh-6rem)]">
                                    <div className="flex items-end justify-between gap-4">
                                        <div>
                                            <h1 className="text-2xl font-semibold text-gray-100">Settings</h1>
                                            <p className="text-sm text-gray-500 mt-1">
                                                Themes, download defaults, EQ and app information.
                                            </p>
                                        </div>
                                        <span className="hidden sm:inline text-[11px] text-gray-500">{themeName}</span>
                                    </div>

                                    <div className="mt-5 grid grid-cols-3 gap-1 p-1 rounded-2xl glass-inset">
                                        {([
                                            ['themes', 'Themes'],
                                            ['download', 'Download'],
                                            ['about', 'About'],
                                        ] as const).map(([id, label]) => (
                                            <button
                                                key={id}
                                                onClick={() => setSettingsTab(id)}
                                                className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                                                    settingsTab === id
                                                        ? 'acc-soft-20 acc-text border acc-border'
                                                        : 'text-gray-400 acc-hover-text border border-transparent'
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="mt-4 glass-base rounded-2xl p-4 sm:p-5">
                                        {settingsTab === 'themes' && (
                                            <Personalize
                                                show
                                                onColorChange={handleColorChange}
                                                currentColors={{ lineColor: effectiveAccent, backgroundColor: effectiveBackground }}
                                                themeName={activeTheme?.name || 'Default'}
                                                hasColorOverrides={hasColorOverrides}
                                                onResetColors={handleResetColors}
                                                themes={themes}
                                                activeThemeId={activeThemeId}
                                                onSelectTheme={handleSelectTheme}
                                                onImportTheme={handleImportTheme}
                                                onExportTheme={handleExportTheme}
                                                onDeleteTheme={handleDeleteTheme}
                                                onOpenThemesFolder={handleOpenThemesFolder}
                                                onPickBackground={handlePickBackground}
                                                onClearBackground={handleClearBackground}
                                                hasBackgroundImage={Boolean(activeBackgroundImage)}
                                                message={themeMessage}
                                            />
                                        )}

                                        {settingsTab === 'download' && (
                                            <div className="w-full">
                                                <div className="flex items-center justify-between px-1 pb-3">
                                                    <div>
                                                        <h2 className="text-sm font-semibold text-white">Download defaults</h2>
                                                        <p className="text-[11px] text-gray-500 mt-0.5">
                                                            Used for every new download. Per-item overrides can still be added.
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="rounded-xl border border-white/5 divide-y divide-white/5">
                                                    <div className="flex items-center justify-between gap-3 px-3 py-3">
                                                        <span className="text-[11px] text-gray-400">Format</span>
                                                        <div className="flex gap-1">
                                                            {(['mp3', 'mp4'] as const).map((f) => (
                                                                <button key={f}
                                                                    onClick={() => {
                                                                        setFormat(f);
                                                                        setQuality(f === 'mp4' ? '1080p' : '320');
                                                                        setFps(null);
                                                                    }}
                                                                    className={`px-2.5 py-1 rounded-lg text-[10px] uppercase tracking-wider border transition-colors ${format === f ? 'acc-soft-20 acc-text acc-border' : 'border-transparent text-gray-400 hover:bg-white/5'}`}>
                                                                    {f}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between gap-3 px-3 py-3">
                                                        <span className="text-[11px] text-gray-400">{format === 'mp4' ? 'Resolution' : 'Bitrate'}</span>
                                                        <div className="flex gap-1 flex-wrap justify-end">
                                                            {(format === 'mp4' ? ['1080p', '720p', '480p', '360p'] : ['320', '256', '192', '128']).map((q) => (
                                                                <button key={q} onClick={() => setQuality(q)}
                                                                    className={`px-2 py-1 rounded-lg text-[10px] tabular-nums border transition-colors ${quality === q ? 'acc-soft-20 acc-text acc-border' : 'border-transparent text-gray-400 hover:bg-white/5'}`}>
                                                                    {format === 'mp4' ? q : `${q}k`}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {format === 'mp4' && (
                                                        <div className="flex items-center justify-between gap-3 px-3 py-3">
                                                            <span className="text-[11px] text-gray-400">Framerate</span>
                                                            <div className="flex gap-1">
                                                                {[{ v: null as number | null, l: 'Auto' }, { v: 30, l: '30' }, { v: 60, l: '60' }].map(({ v, l }) => (
                                                                    <button key={l} onClick={() => setFps(v)}
                                                                        className={`px-2 py-1 rounded-lg text-[10px] border transition-colors ${fps === v ? 'acc-soft-20 acc-text acc-border' : 'border-transparent text-gray-400 hover:bg-white/5'}`}>
                                                                        {l}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center justify-between gap-3 px-3 py-3">
                                                        <span className="text-[11px] text-gray-400">Output folder</span>
                                                        <button
                                                            onClick={handleSelectFolder}
                                                            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-[10px] text-gray-200 transition-colors max-w-[220px]"
                                                        >
                                                            <span className="truncate">
                                                                {outputFolder
                                                                    ? outputFolder.split('\\').pop()?.split('/').pop() || 'Selected'
                                                                    : 'Choose folder'}
                                                            </span>
                                                        </button>
                                                    </div>
                                                </div>

                                                <p className="mt-3 text-[10px] leading-relaxed text-gray-500">
                                                    Downloads are written to the selected folder. The library can scan the same folder.
                                                </p>
                                            </div>
                                        )}

                                        {settingsTab === 'about' && (
                                            <Info show onClose={() => setSettingsTab('themes')} />
                                        )}
                                    </div>

                                    <div className="mt-8 pb-4">
                                        <Footer />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                </section>
            </div>
            </>
            )}
        </main>
    );
}
