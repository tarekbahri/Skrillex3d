import React from 'react';
import { Camera } from 'lucide-react';
import { CAMERA_PRESETS, type CameraPresetId } from '../types/stage';

interface CameraBarProps {
  activePreset: CameraPresetId;
  onSelectPreset: (id: CameraPresetId) => void;
}

const PRESET_ORDER: CameraPresetId[] = ['front', 'top', 'dj', 'crowd'];

export const CameraBar: React.FC<CameraBarProps> = ({
  activePreset,
  onSelectPreset,
}) => {
  return (
    <div
      className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 rounded-lg bg-[#0b0f17]/90 border border-white/12 shadow-xl"
      role="group"
      aria-label="Camera Presets"
    >
      <span className="hidden sm:flex items-center px-2 text-slate-400">
        <Camera className="w-3.5 h-3.5" />
      </span>
      {PRESET_ORDER.map((id) => {
        const isActive = activePreset === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectPreset(id)}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[34px] ${
              isActive
                ? 'bg-white/15 text-white border border-white/20'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            {CAMERA_PRESETS[id].label}
          </button>
        );
      })}
    </div>
  );
};
