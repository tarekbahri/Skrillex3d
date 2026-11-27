import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Film,
  Hexagon,
  Mic,
  Music,
  Palette,
  Pause,
  Play,
  Power,
  Sliders,
  Sparkles,
  Square,
  Type,
  Upload,
  Zap,
} from 'lucide-react';
import {
  CATALOG_ITEMS,
  COLOR_PALETTES,
  isProLaserType,
  type AudioMetrics,
  type AudioStatus,
  type ColorPaletteId,
  type ConsoleState,
  type LaserGroupOverride,
  type LaserPattern,
  type LedMediaState,
  type LedWallConfig,
  type MovementPreset,
  type ProLaserModelId,
  type VoxelBlock,
} from '../types/stage';

interface LiveConsoleDeckProps {
  blocks: VoxelBlock[];
  consoleState: ConsoleState;
  audioStatus: AudioStatus;
  audioMetrics: AudioMetrics;
  ledConfig: LedWallConfig;
  ledMediaState: LedMediaState;
  onChangeConsole: (patch: Partial<ConsoleState>) => void;
  onUpdateLaserGroup: (modelId: ProLaserModelId, patch: Partial<LaserGroupOverride>) => void;
  onTogglePower: () => void;
  onChangeLedConfig: (patch: Partial<LedWallConfig>) => void;
  onUploadLedMedia: (file: File) => void;
  onUploadAudioFile: (file: File) => void;
  onStartMic: () => void;
  onStartSynth: () => void;
  onTogglePlayPause: () => void;
  onStopAudio: () => void;
  fullScreenController?: boolean;
}

const LASER_PATTERNS: Array<{ id: LaserPattern; label: string }> = [
  { id: 'fan', label: 'Flat Fan' },
  { id: 'tunnel', label: 'Tunnel' },
  { id: 'wave', label: 'Wave' },
  { id: 'cone', label: 'Cone' },
  { id: 'matrix', label: 'Matrix' },
  { id: 'liquid_sky', label: 'Liquid Sky' },
  { id: 'grid_3d', label: '3D Grid' },
  { id: 'spiral', label: 'Spiral' },
  { id: 'prism_split', label: 'Prism Split' },
  { id: 'blackout', label: 'Blackout' },
];

const MOVEMENT_PRESETS: Array<{ id: MovementPreset; label: string }> = [
  { id: 'sweep', label: 'Sweep' },
  { id: 'circle', label: 'Circle' },
  { id: 'tilt_wave', label: 'Tilt Wave' },
  { id: 'strobe_blast', label: 'Strobe' },
  { id: 'center_focus', label: 'Focus' },
];

const PRESET_SWATCHES: Array<Exclude<ColorPaletteId, 'custom'>> = [
  'cyan',
  'red',
  'green',
  'purple',
  'gold',
  'rainbow',
];

type MobileTab = 'lasers' | 'movers' | 'audio';
type DeckView = 'master' | 'groups';

export const LiveConsoleDeck: React.FC<LiveConsoleDeckProps> = ({
  blocks,
  consoleState,
  audioStatus,
  audioMetrics,
  ledConfig,
  ledMediaState,
  onChangeConsole,
  onUpdateLaserGroup,
  onTogglePower,
  onChangeLedConfig,
  onUploadLedMedia,
  onUploadAudioFile,
  onStartMic,
  onStartSynth,
  onTogglePlayPause,
  onStopAudio,
  fullScreenController = false,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [deckView, setDeckView] = useState<DeckView>('master');
  const [mobileTab, setMobileTab] = useState<MobileTab>('lasers');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ledMediaInputRef = useRef<HTMLInputElement | null>(null);

  const placedLaserGroups = useMemo(() => {
    const counts = new Map<ProLaserModelId, number>();
    for (const b of blocks) {
      if (isProLaserType(b.type)) {
        counts.set(b.type, (counts.get(b.type) ?? 0) + 1);
      }
    }
    const result: Array<{ modelId: ProLaserModelId; label: string; count: number }> = [];
    for (const item of CATALOG_ITEMS) {
      if (isProLaserType(item.type)) {
        const count = counts.get(item.type) ?? 0;
        if (count > 0) {
          result.push({ modelId: item.type, label: item.label, count });
        }
      }
    }
    return result;
  }, [blocks]);

  const totalLaserFixtures = useMemo(
    () => placedLaserGroups.reduce((sum, g) => sum + g.count, 0),
    [placedLaserGroups]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadAudioFile(file);
    e.target.value = '';
  };

  const handleLedFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadLedMedia(file);
    e.target.value = '';
  };

  const isAudioActive = audioStatus.source !== 'none' && audioStatus.isPlaying;

  const showDeckBody = fullScreenController || !collapsed;

  return (
    <div
      className={
        fullScreenController
          ? 'w-full max-w-5xl mx-auto px-2 sm:px-4 pb-3 flex flex-col items-center pointer-events-auto safe-area-bottom'
          : 'fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 w-[min(1040px,95vw)] flex flex-col items-center pointer-events-none safe-area-bottom'
      }
    >
      {/* Top Pills: Blackout CTA + Deck View Switcher + Collapse */}
      <div className="pointer-events-auto mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
        {!consoleState.masterPower && (
          <button
            type="button"
            onClick={onTogglePower}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-[10px] font-bold shadow-lg cursor-pointer"
          >
            <Zap className="w-3 h-3 fill-current" />
            <span>BLACKOUT ACTIVE · TAP TO POWER ON</span>
          </button>
        )}

        <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-black/60 backdrop-blur-md border border-white/15 shadow-lg">
          <button
            type="button"
            onClick={() => {
              setDeckView('master');
              setCollapsed(false);
            }}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
              deckView === 'master'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sliders className="w-3 h-3" />
            <span>Show Deck</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDeckView('groups');
              setCollapsed(false);
            }}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
              deckView === 'groups'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Zap className="w-3 h-3" />
            <span>Pro Lasers ({totalLaserFixtures})</span>
          </button>
        </div>

        {!fullScreenController && (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex items-center gap-1 px-3 py-0.5 rounded-md bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-slate-200 hover:text-white shadow-lg cursor-pointer"
          >
            {collapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
                <span>Console</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                <span>Hide</span>
              </>
            )}
          </button>
        )}
      </div>

      {showDeckBody && (
        <section
          aria-label="Mobile-First Compact Live Console"
          className={`pointer-events-auto w-full border border-white/15 rounded-xl shadow-2xl p-2.5 sm:p-3 ${
            fullScreenController
              ? 'bg-[#0b0e16]/95'
              : 'bg-black/50 backdrop-blur-md'
          }`}
        >
          {deckView === 'groups' ? (
            /* PER-MODEL PRO LASER GROUPING VIEW */
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-display text-[11px] font-semibold tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" />
                  Laser Fixture Groups (Grouped by Model Name)
                </span>
                <span className="text-[10px] text-slate-400 font-mono-tabular">
                  {placedLaserGroups.length} model{placedLaserGroups.length === 1 ? '' : 's'} active
                </span>
              </div>

              {placedLaserGroups.length === 0 ? (
                <div className="py-4 px-3 text-center rounded-lg bg-black/35 border border-white/10 text-xs text-slate-300">
                  No Pro Laser fixtures placed yet. Switch to <strong className="text-cyan-300">1. BUILDER</strong> and place lasers from the <strong className="text-cyan-300">Pro Lasers</strong> category.
                </div>
              ) : (
                <div className="max-h-[190px] overflow-y-auto console-scroll grid grid-cols-1 md:grid-cols-2 gap-2 pr-0.5">
                  {placedLaserGroups.map(({ modelId, label, count }) => {
                    const ov: LaserGroupOverride = consoleState.laserGroups[modelId] ?? {
                      enabled: true,
                      colorPalette: 'inherit',
                      customColor: '#00f0ff',
                      pattern: 'inherit',
                    };

                    return (
                      <div
                        key={modelId}
                        className={`rounded-lg border p-2 transition-colors ${
                          ov.enabled
                            ? 'bg-white/6 border-white/15'
                            : 'bg-black/40 border-white/8 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11px] font-bold text-white truncate">
                              {label}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/35 text-[9px] font-mono-tabular text-cyan-200 shrink-0">
                              ×{count}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateLaserGroup(modelId, { enabled: !ov.enabled })
                            }
                            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer shrink-0 ${
                              ov.enabled
                                ? 'bg-emerald-500/90 border-emerald-300 text-slate-950'
                                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                            }`}
                          >
                            <Power className="w-2.5 h-2.5" />
                            <span>{ov.enabled ? 'ON' : 'OFF'}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          {/* Per-group Color Override */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateLaserGroup(modelId, { colorPalette: 'inherit' })
                              }
                              className={`px-1.5 h-5 rounded text-[9px] font-semibold border cursor-pointer ${
                                ov.colorPalette === 'inherit'
                                  ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                                  : 'bg-white/8 border-white/15 text-slate-300'
                              }`}
                            >
                              Sync
                            </button>
                            {PRESET_SWATCHES.map((pid) => {
                              const pal = COLOR_PALETTES[pid];
                              const active = ov.colorPalette === pid;
                              return (
                                <button
                                  key={pid}
                                  type="button"
                                  title={pal.label}
                                  onClick={() =>
                                    onUpdateLaserGroup(modelId, { colorPalette: pid })
                                  }
                                  className={`w-4 h-4 rounded border cursor-pointer ${
                                    active
                                      ? 'border-white scale-110'
                                      : 'border-white/25 opacity-80 hover:opacity-100'
                                  }`}
                                  style={{ background: pal.swatch }}
                                />
                              );
                            })}
                            <label
                              title="Custom Group Color"
                              className={`w-5 h-4 rounded border flex items-center justify-center cursor-pointer ${
                                ov.colorPalette === 'custom'
                                  ? 'border-white bg-white/25'
                                  : 'border-white/20 bg-white/8'
                              }`}
                            >
                              <Palette className="w-2.5 h-2.5 text-white pointer-events-none" />
                              <input
                                type="color"
                                value={ov.customColor}
                                onChange={(e) =>
                                  onUpdateLaserGroup(modelId, {
                                    colorPalette: 'custom',
                                    customColor: e.target.value,
                                  })
                                }
                                className="sr-only"
                              />
                            </label>
                          </div>

                          {/* Per-group Pattern Override */}
                          <select
                            aria-label={`${label} Pattern`}
                            value={ov.pattern}
                            onChange={(e) =>
                              onUpdateLaserGroup(modelId, {
                                pattern: e.target.value as LaserPattern | 'inherit',
                              })
                            }
                            className="h-5 px-1.5 rounded bg-black/60 border border-white/15 text-[10px] text-slate-200 outline-none cursor-pointer"
                          >
                            <option value="inherit">Sync Pattern</option>
                            {LASER_PATTERNS.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Contextual Model Controls */}
                        {modelId === 'ivl_photon' && (
                          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center gap-2">
                            <span className="text-[9px] text-cyan-300 font-semibold flex items-center gap-1 whitespace-nowrap">
                              <Hexagon className="w-3 h-3" />
                              Curtain Tilt
                            </span>
                            <input
                              type="range"
                              min={-0.75}
                              max={0.75}
                              step={0.02}
                              value={consoleState.ivlCurtainTilt}
                              onChange={(e) =>
                                onChangeConsole({
                                  ivlCurtainTilt: parseFloat(e.target.value),
                                })
                              }
                              className="w-full console-slider !h-4"
                            />
                            <span className="text-[9px] font-mono-tabular text-slate-300 w-9 text-right">
                              {Math.round((consoleState.ivlCurtainTilt * 180) / Math.PI)}°
                            </span>
                          </div>
                        )}

                        {modelId === 'kvant_logolas' && (
                          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center gap-2">
                            <span className="text-[9px] text-amber-300 font-semibold flex items-center gap-1 whitespace-nowrap">
                              <Type className="w-3 h-3" />
                              Logo Text
                            </span>
                            <input
                              type="text"
                              maxLength={22}
                              value={consoleState.logoLasText}
                              onChange={(e) =>
                                onChangeConsole({ logoLasText: e.target.value })
                              }
                              placeholder="BEYOND3D"
                              className="flex-1 h-5 px-2 rounded bg-black/60 border border-white/20 text-[10px] font-bold tracking-wider text-white outline-none focus:border-amber-400"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* MASTER CONSOLE VIEW */
            <>
              {/* Mobile Compact Tabs */}
              <div className="flex lg:hidden items-center gap-1 mb-2 p-0.5 bg-black/40 rounded-lg border border-white/10">
                {(
                  [
                    { id: 'lasers', label: 'Lasers & RGB' },
                    { id: 'movers', label: 'Movers & FX' },
                    { id: 'audio', label: 'Audio & LED' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMobileTab(t.id)}
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mobileTab === t.id
                        ? 'bg-cyan-500/90 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
                {/* 1. Laser Pattern Pads + RGB Selector */}
                <div
                  className={`lg:col-span-5 space-y-1.5 ${
                    mobileTab === 'lasers' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-display text-[11px] font-semibold tracking-wider text-cyan-300 flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      Laser Patterns
                    </span>

                    <div className="flex items-center gap-1">
                      {PRESET_SWATCHES.map((pid) => {
                        const pal = COLOR_PALETTES[pid];
                        const active = consoleState.colorPalette === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onChangeConsole({ colorPalette: pid })}
                            title={pal.label}
                            className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer ${
                              active ? 'border-white scale-110' : 'border-white/20 opacity-80 hover:opacity-100'
                            }`}
                            style={{ background: pal.swatch }}
                          />
                        );
                      })}
                      <label
                        title="Custom RGB Picker"
                        className={`w-6 h-5 rounded border flex items-center justify-center cursor-pointer ${
                          consoleState.colorPalette === 'custom'
                            ? 'border-white bg-white/20'
                            : 'border-white/20 bg-white/5'
                        }`}
                      >
                        <Palette className="w-3 h-3 text-white pointer-events-none" />
                        <input
                          type="color"
                          value={consoleState.customColor}
                          onChange={(e) =>
                            onChangeConsole({
                              colorPalette: 'custom',
                              customColor: e.target.value,
                            })
                          }
                          className="sr-only"
                          aria-label="Custom RGB Color"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    {LASER_PATTERNS.map((pat) => {
                      const isActive = consoleState.laserPattern === pat.id;
                      const isBlackout = pat.id === 'blackout';
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() => onChangeConsole({ laserPattern: pat.id })}
                          className={`h-7 px-1 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap truncate ${
                            isActive
                              ? isBlackout
                                ? 'bg-rose-600/90 border-rose-400 text-white'
                                : 'bg-cyan-400/90 border-cyan-200 text-slate-950'
                              : isBlackout
                              ? 'bg-rose-950/35 border-rose-500/30 text-rose-300'
                              : 'bg-white/6 border-white/10 text-slate-200 hover:border-cyan-400/60'
                          }`}
                        >
                          {pat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Moving Head Macros & Faders */}
                <div
                  className={`lg:col-span-4 space-y-1.5 ${
                    mobileTab === 'movers' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-display text-[11px] font-semibold tracking-wider text-amber-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Movers &amp; Faders
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        ref={ledMediaInputRef}
                        type="file"
                        accept="video/*,image/*"
                        onChange={handleLedFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => ledMediaInputRef.current?.click()}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/30 hover:bg-indigo-500/50 border border-indigo-400/40 text-[9px] font-semibold text-indigo-200 cursor-pointer"
                        title="Upload MP4/WebM Video or Image to LED Walls"
                      >
                        <Film className="w-2.5 h-2.5" />
                        <span>LED Video</span>
                      </button>
                      {ledMediaState.kind !== 'none' && (
                        <button
                          type="button"
                          onClick={() => onChangeLedConfig({ useMedia: !ledConfig.useMedia })}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border cursor-pointer ${
                            ledConfig.useMedia
                              ? 'bg-emerald-500/80 border-emerald-300 text-slate-950'
                              : 'bg-white/10 border-white/15 text-slate-300'
                          }`}
                        >
                          {ledConfig.useMedia ? 'Media' : 'VJ'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    {MOVEMENT_PRESETS.map((preset) => {
                      const isActive = consoleState.movementPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onChangeConsole({ movementPreset: preset.id })}
                          className={`h-7 px-1 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap truncate ${
                            isActive
                              ? 'bg-amber-400/90 border-amber-200 text-slate-950'
                              : 'bg-white/6 border-white/10 text-slate-200 hover:border-amber-400/60'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-300">Dim</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={consoleState.masterDimmer}
                        onChange={(e) =>
                          onChangeConsole({ masterDimmer: parseFloat(e.target.value) })
                        }
                        className="w-full console-slider !h-4"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-300">BPM</span>
                      <input
                        type="range"
                        min={60}
                        max={180}
                        step={1}
                        value={consoleState.bpm}
                        onChange={(e) =>
                          onChangeConsole({ bpm: parseInt(e.target.value, 10) })
                        }
                        className="w-full console-slider !h-4"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-300">Glow</span>
                      <input
                        type="range"
                        min={0}
                        max={2.6}
                        step={0.05}
                        value={consoleState.bloomStrength}
                        onChange={(e) =>
                          onChangeConsole({ bloomStrength: parseFloat(e.target.value) })
                        }
                        className="w-full console-slider !h-4"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Audio Sync */}
                <div
                  className={`lg:col-span-3 space-y-1.5 ${
                    mobileTab === 'audio' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-display text-[11px] font-semibold tracking-wider text-emerald-300 flex items-center gap-1">
                      <Music className="w-3 h-3" />
                      Audio Sync
                    </span>
                    <span className="text-[9px] text-slate-300 truncate max-w-[110px]">
                      {isAudioActive ? audioStatus.trackName : 'Idle'}
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`h-7 px-1 rounded-md text-[10px] font-semibold border flex items-center justify-center gap-1 cursor-pointer ${
                        audioStatus.source === 'file'
                          ? 'bg-cyan-500/85 border-cyan-300 text-slate-950'
                          : 'bg-white/6 border-white/12 text-slate-200 hover:border-cyan-400/50'
                      }`}
                    >
                      <Upload className="w-3 h-3 shrink-0" />
                      <span>MP3</span>
                    </button>

                    <button
                      type="button"
                      onClick={onStartMic}
                      className={`h-7 px-1 rounded-md text-[10px] font-semibold border flex items-center justify-center gap-1 cursor-pointer ${
                        audioStatus.source === 'mic'
                          ? 'bg-emerald-400/90 border-emerald-200 text-slate-950'
                          : 'bg-white/6 border-white/12 text-slate-200 hover:border-emerald-400/50'
                      }`}
                    >
                      <Mic className="w-3 h-3 shrink-0" />
                      <span>Mic</span>
                    </button>

                    {audioStatus.source !== 'none' ? (
                      <div className="flex gap-1">
                        {audioStatus.source !== 'mic' && (
                          <button
                            type="button"
                            onClick={onTogglePlayPause}
                            className="flex-1 h-7 rounded-md bg-white/10 border border-white/15 flex items-center justify-center text-white cursor-pointer"
                            aria-label={audioStatus.isPlaying ? 'Pause' : 'Play'}
                          >
                            {audioStatus.isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onStopAudio}
                          className="flex-1 h-7 rounded-md bg-rose-500/25 border border-rose-400/40 flex items-center justify-center text-rose-200 cursor-pointer"
                          aria-label="Stop"
                        >
                          <Square className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartSynth}
                        className="h-7 px-1 rounded-md text-[10px] font-semibold border bg-white/6 border-white/12 text-slate-200 hover:border-amber-400/50 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 shrink-0" />
                        <span>Beat</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    {[
                      { label: 'Bass', val: audioMetrics.bass, color: 'bg-cyan-400' },
                      { label: 'Mid', val: audioMetrics.mid, color: 'bg-amber-400' },
                      { label: 'High', val: audioMetrics.high, color: 'bg-rose-400' },
                    ].map((band) => (
                      <div key={band.label} className="space-y-0.5">
                        <div className="flex justify-between text-[9px] text-slate-300 font-mono-tabular">
                          <span>{band.label}</span>
                          <span>{Math.round(band.val * 100)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/12 overflow-hidden">
                          <div
                            className={`h-full ${band.color} transition-all duration-75`}
                            style={{ width: `${Math.round(band.val * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
