import React, { useRef, useState } from 'react';
import {
  Archive,
  Download,
  Hammer,
  Loader2,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Power,
  Sliders,
  Smartphone,
  Square,
  Upload,
  Zap,
} from 'lucide-react';
import type { AppMode, AudioMetrics, AudioStatus } from '../types/stage';
import type { DualConnectionStatus, DualScreenRole } from '../sync/DualScreenPeer';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  mode: AppMode;
  masterPower: boolean;
  onTogglePower: () => void;
  onChangeMode: (mode: AppMode) => void;
  audioStatus: AudioStatus;
  audioMetrics: AudioMetrics;
  dualRole: DualScreenRole;
  dualStatus: DualConnectionStatus;
  dualRoomCode: string;
  onOpenDualScreen: () => void;
  onUploadAudioFile: (file: File) => void;
  onStartMic: () => void;
  onStartSynth: () => void;
  onTogglePlayPause: () => void;
  onStopAudio: () => void;
  onDownloadSingleHtml: () => void;
  isPackagingZip: boolean;
  onDownloadSourceZip: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  masterPower,
  onTogglePower,
  onChangeMode,
  audioStatus,
  audioMetrics,
  dualRole,
  dualStatus,
  dualRoomCode,
  onOpenDualScreen,
  onUploadAudioFile,
  onStartMic,
  onStartSynth,
  onTogglePlayPause,
  onStopAudio,
  onDownloadSingleHtml,
  isPackagingZip,
  onDownloadSourceZip,
}) => {
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadAudioFile(file);
      setAudioMenuOpen(false);
    }
    e.target.value = '';
  };

  const isAudioActive = audioStatus.source !== 'none' && audioStatus.isPlaying;
  const isDualActive = dualRole !== 'none';

  return (
    <header className="relative z-30 min-h-13 py-1 bg-[#08090d] border-b border-white/10 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-3 shrink-0 safe-area-header">
      {/* Brand Wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-display text-sm sm:text-lg font-bold tracking-wider text-white whitespace-nowrap">
          BEYOND<span className="text-cyan-400">3D</span>
        </span>
      </div>

      {/* Mode Switch + Master Power Button */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <nav
          aria-label="Workspace Mode"
          className="flex items-center p-1 bg-[#111319] border border-white/10 rounded-lg shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeMode('builder')}
            className={`flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'builder'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span>1. BUILDER</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeMode('console')}
            className={`flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'console'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>2. CONSOLE</span>
          </button>
        </nav>

        {/* Master Power Switch (POWER ON / BLACKOUT) */}
        <button
          type="button"
          onClick={onTogglePower}
          title={
            masterPower
              ? 'Show Power ON — Click for instant BLACKOUT'
              : 'BLACKOUT — Click to turn Show Power ON'
          }
          className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold tracking-wider border transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
            masterPower
              ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.45)]'
              : 'bg-[#171115] border-rose-500/50 text-rose-300 hover:border-emerald-400/70 hover:text-emerald-300'
          }`}
        >
          {masterPower ? (
            <Zap className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Power className="w-3.5 h-3.5" />
          )}
          <span>{masterPower ? 'POWER ON' : 'BLACKOUT'}</span>
        </button>
      </div>

      {/* Dual-Screen, Audio Trigger, PWA Install & Standalone HTML Export */}
      <div className="flex items-center gap-1.5 shrink-0 relative">
        <button
          type="button"
          onClick={onOpenDualScreen}
          title="Dual-Screen Link (iPhone Stage Display + Remote Controller)"
          className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
            isDualActive && dualStatus === 'connected'
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
              : isDualActive
              ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
              : 'bg-[#12141b] border-white/15 text-slate-200 hover:border-cyan-400/50'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0 text-cyan-300" />
          <span className="hidden sm:inline">
            {isDualActive && dualRoomCode ? `Link: ${dualRoomCode}` : 'Dual-Screen'}
          </span>
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={() => setAudioMenuOpen((v) => !v)}
          className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
            isAudioActive
              ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-300'
              : 'bg-[#12141b] border-white/15 text-slate-200 hover:border-cyan-400/50'
          }`}
        >
          <Music className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">
            {isAudioActive ? audioStatus.trackName : 'Audio / Mic'}
          </span>
        </button>

        <button
          type="button"
          onClick={onDownloadSingleHtml}
          title="Download standalone single-file HTML version"
          className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#111319] border border-white/10 text-slate-300 hover:text-white cursor-pointer min-h-[34px]"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">.HTML</span>
        </button>

        <button
          type="button"
          onClick={onDownloadSourceZip}
          disabled={isPackagingZip}
          title="Export entire BEYOND3D project source code as beyond3d-stage-app.zip"
          className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
            isPackagingZip
              ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 cursor-wait'
              : 'bg-[#12141b] border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/15 hover:border-cyan-400/70 cursor-pointer'
          }`}
        >
          {isPackagingZip ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Archive className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{isPackagingZip ? 'Packaging ZIP...' : 'Source ZIP'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {audioMenuOpen && (
          <div className="absolute right-0 top-12 w-76 bg-[#0d0f15] border border-white/15 rounded-xl shadow-2xl p-3.5 z-50">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-display text-sm font-semibold text-white">
                Audio Sync Source
              </h3>
              <button
                type="button"
                onClick={() => setAudioMenuOpen(false)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
              >
                Close
              </button>
            </div>

            {audioStatus.error && (
              <div className="mb-2.5 p-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                {audioStatus.error}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#151821] hover:bg-[#1c202c] border border-white/10 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Upload className="w-4 h-4 text-cyan-400" />
                  Upload MP3 / WAV
                </span>
                <span className="text-[11px] text-slate-400">File</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onStartMic();
                  setAudioMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#151821] hover:bg-[#1c202c] border border-white/10 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {audioStatus.source === 'mic' ? (
                    <MicOff className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Mic className="w-4 h-4 text-emerald-400" />
                  )}
                  Microphone Input
                </span>
                <span className="text-[11px] text-slate-400">Live</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onStartSynth();
                  setAudioMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#151821] hover:bg-[#1c202c] border border-white/10 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Music className="w-4 h-4 text-amber-400" />
                  Built-in Synth Beat
                </span>
                <span className="text-[11px] text-slate-400">Demo</span>
              </button>
            </div>

            {audioStatus.source !== 'none' && (
              <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                <div className="text-[11px] text-slate-300 font-mono-tabular">
                  Bass {Math.round(audioMetrics.bass * 100)}% · Mid {Math.round(audioMetrics.mid * 100)}% · High {Math.round(audioMetrics.high * 100)}%
                </div>
                <div className="flex items-center gap-1">
                  {audioStatus.source !== 'mic' && (
                    <button
                      type="button"
                      onClick={onTogglePlayPause}
                      className="p-1.5 rounded bg-[#1a2233] text-white cursor-pointer"
                    >
                      {audioStatus.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onStopAudio}
                    className="p-1.5 rounded bg-rose-500/20 text-rose-300 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
