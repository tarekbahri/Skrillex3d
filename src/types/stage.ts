export type AppMode = 'builder' | 'console';

export type ProLaserModelId =
  | 'ivl_photon'
  | 'kvant_architect'
  | 'kvant_spectrum'
  | 'tarm_20'
  | 'kvant_logolas'
  | 'pl_10000'
  | 'skywriter_m20'
  | 'beambar_10r'
  | 'scorpion_dual'
  | 'ds_1000rgb';

export type TrussSubType =
  | 'truss_vertical'
  | 'truss_horizontal'
  | 'truss_corner'
  | 'truss_arch'
  | 'truss_gable'
  | 'truss_flybar';

export type TrussSpanLength = 1 | 2 | 4;

export interface TrussConfig {
  subType: TrussSubType;
  spanLength: TrussSpanLength;
  whiteCanopy: boolean;
}

export type BlockType =
  // Stage & LED
  | 'stage_block'
  | 'led_wall'
  // Rigging (6 Open-Frame Box Truss Types + Hoist/Roof)
  | TrussSubType
  | 'chain_hoist'
  | 'stage_roof'
  // Pro Audio
  | 'line_array'
  | 'subwoofer'
  | 'monitor_wedge'
  | 'dj_deck'
  // Pro Laser Hardware Lineup
  | ProLaserModelId
  // Pro Lighting & FX
  | 'beam_mover'
  | 'wash_mover'
  | 'blinder'
  | 'cryo_jet'
  | 'spark_fountain'
  | 'haze_machine';

export type BuilderCategory =
  | 'Stage & LED'
  | 'Rigging'
  | 'Pro Audio'
  | 'Pro Lasers'
  | 'Lighting & FX';

export const TRUSS_TYPES: TrussSubType[] = [
  'truss_vertical',
  'truss_horizontal',
  'truss_corner',
  'truss_arch',
  'truss_gable',
  'truss_flybar',
];

const TRUSS_SET = new Set<string>(TRUSS_TYPES);

export function isTrussType(type: string): type is TrussSubType {
  return TRUSS_SET.has(type);
}

export interface TrussSubMenuOption {
  type: TrussSubType;
  label: string;
  shortLabel: string;
  description: string;
}

export const TRUSS_SUBMENU_ITEMS: TrussSubMenuOption[] = [
  {
    type: 'truss_vertical',
    label: 'Vertical Tower Pillar',
    shortLabel: 'Tower Pillar',
    description: '4-chord tower with steel baseplate & outriggers',
  },
  {
    type: 'truss_horizontal',
    label: 'Horizontal Span Beam',
    shortLabel: 'Span Beam',
    description: 'Open-frame horizontal span (1x, 2x, 4x lengths)',
  },
  {
    type: 'truss_corner',
    label: '6-Way Corner Junction Cube',
    shortLabel: '6-Way Cube',
    description: 'Open-frame 6-way coupler junction block',
  },
  {
    type: 'truss_arch',
    label: 'Curved Circular Arch',
    shortLabel: 'Arch / Goal',
    description: 'Curved goalpost truss for DJ booths & stage fronts',
  },
  {
    type: 'truss_gable',
    label: 'Pitched Gable Roof Truss',
    shortLabel: 'Gable Roof',
    description: 'Peaked festival roof truss with white canopy option',
  },
  {
    type: 'truss_flybar',
    label: 'Speaker Fly-Bar / PA Wing',
    shortLabel: 'PA Fly-Bar',
    description: 'Side extension outrigger arm for Line Arrays',
  },
];

export type StageShape = 'cube' | 'wedge' | 'ramp' | 'cylinder' | 'triangle';
export type StageWidthScale = 1 | 2 | 4;
export type StageHeightScale = 0.5 | 1 | 2;

export interface StageBlockConfig {
  shape: StageShape;
  scaleW: StageWidthScale;
  scaleH: StageHeightScale;
}

export interface LedWallConfig {
  width: number;  // 1..12m
  height: number; // 1..8m
  useMedia: boolean;
}

export interface LedMediaState {
  kind: 'none' | 'video' | 'image';
  name: string;
  useMedia: boolean;
  error: string | null;
}

export interface CatalogItem {
  type: BlockType;
  label: string;
  shortLabel: string;
  category: BuilderCategory;
  description: string;
}

export const PRO_LASER_MODELS: ProLaserModelId[] = [
  'ivl_photon',
  'kvant_architect',
  'kvant_spectrum',
  'tarm_20',
  'kvant_logolas',
  'pl_10000',
  'skywriter_m20',
  'beambar_10r',
  'scorpion_dual',
  'ds_1000rgb',
];

export const PRO_LASER_SET = new Set<string>(PRO_LASER_MODELS);

export function isProLaserType(type: string): type is ProLaserModelId {
  return PRO_LASER_SET.has(type);
}

export const CATALOG_ITEMS: CatalogItem[] = [
  // Stage & LED
  {
    type: 'stage_block',
    label: 'Stage Deck / Block',
    shortLabel: 'Stage',
    category: 'Stage & LED',
    description: 'Customizable stage shape (Cube, Wedge, Ramp, Cylinder, Triangle)',
  },
  {
    type: 'led_wall',
    label: 'LED Video Wall',
    shortLabel: 'LED Wall',
    category: 'Stage & LED',
    description: 'Resizable LED screen with VJ visuals or MP4/Image upload',
  },
  // Rigging (Unified Truss Sub-Menu Entry + Chain Hoist)
  {
    type: 'truss_vertical',
    label: 'Aluminum Box Truss',
    shortLabel: 'Truss',
    category: 'Rigging',
    description: 'Select from 6 open-frame silver aluminum box-truss types',
  },
  {
    type: 'chain_hoist',
    label: 'Chain Hoist Motor',
    shortLabel: 'Hoist',
    category: 'Rigging',
    description: '1-ton motorized rigging hoist with steel load chain',
  },
  // Pro Audio
  {
    type: 'line_array',
    label: 'Line Array Hang',
    shortLabel: 'Line Array',
    category: 'Pro Audio',
    description: 'Curved J-array concert PA cluster with rigging bumper',
  },
  {
    type: 'subwoofer',
    label: 'Dual 18" Subwoofer',
    shortLabel: 'Dual 18"',
    category: 'Pro Audio',
    description: 'Touring dual 18-inch bass cabinet with excursion',
  },
  {
    type: 'monitor_wedge',
    label: 'Stage Monitor Wedge',
    shortLabel: 'Wedge',
    category: 'Pro Audio',
    description: 'Angled performer floor monitor wedge',
  },
  {
    type: 'dj_deck',
    label: 'Pro DJ Booth',
    shortLabel: 'DJ Booth',
    category: 'Pro Audio',
    description: 'Dual CDJs + 4-channel club mixer console',
  },
  // Pro Laser Hardware Lineup (10 Real-World Models)
  {
    type: 'ivl_photon',
    label: 'Minuit Une IVL Photon',
    shortLabel: 'IVL Photon',
    category: 'Pro Lasers',
    description: 'Circular futuristic housing projecting 3D volumetric light curtains & geometric sheets',
  },
  {
    type: 'kvant_architect',
    label: 'KVANT Architect W500B',
    shortLabel: 'Architect',
    category: 'Pro Lasers',
    description: 'Massive sky laser projecting ultra-thick vertical columns',
  },
  {
    type: 'kvant_spectrum',
    label: 'KVANT Spectrum 33',
    shortLabel: 'Spectrum 33',
    category: 'Pro Lasers',
    description: 'Stadium-grade RGB laser with razor-sharp long-throw beams',
  },
  {
    type: 'tarm_20',
    label: 'Laserworld tarm 20',
    shortLabel: 'tarm 20',
    category: 'Pro Lasers',
    description: 'High-speed graphics laser projecting crisp 3D wireframes',
  },
  {
    type: 'kvant_logolas',
    label: 'KVANT LogoLas 24',
    shortLabel: 'LogoLas 24',
    category: 'Pro Lasers',
    description: 'Architectural projector casting glowing custom text/logos',
  },
  {
    type: 'pl_10000',
    label: 'Laserworld PL-10.000RGB MK3',
    shortLabel: 'PL-10000',
    category: 'Pro Lasers',
    description: 'Festival laser for wide-angle liquid cones & beam fountains',
  },
  {
    type: 'skywriter_m20',
    label: 'X-Laser Skywriter HPX M-20',
    shortLabel: 'Skywriter',
    category: 'Pro Lasers',
    description: 'Audience scanning laser sweeping soft wide diffused sheets',
  },
  {
    type: 'beambar_10r',
    label: 'Laserworld BeamBar 10R-638',
    shortLabel: 'BeamBar 10',
    category: 'Pro Lasers',
    description: '10-aperture 638nm red bar creating a wall of parallel beams',
  },
  {
    type: 'scorpion_dual',
    label: 'Chauvet DJ Scorpion Dual RGB',
    shortLabel: 'Scorpion Dual',
    category: 'Pro Lasers',
    description: 'Dual-aperture laser shooting crisscrossing RGB patterns',
  },
  {
    type: 'ds_1000rgb',
    label: 'Laserworld DS-1000RGB MK4',
    shortLabel: 'DS-1000',
    category: 'Pro Lasers',
    description: 'Compact diode laser for tight truss angles & sharp beams',
  },
  // Pro Lighting & FX
  {
    type: 'beam_mover',
    label: 'Beam Moving Head',
    shortLabel: 'Beam MH',
    category: 'Lighting & FX',
    description: 'Sharp narrow aerial volumetric beam fixture',
  },
  {
    type: 'wash_mover',
    label: 'Wash Moving Head',
    shortLabel: 'Wash MH',
    category: 'Lighting & FX',
    description: 'Wide-angle soft LED stage wash mover',
  },
  {
    type: 'blinder',
    label: 'Audience Blinder',
    shortLabel: 'Blinder',
    category: 'Lighting & FX',
    description: '4-cell warm tungsten crowd blinder array',
  },
  {
    type: 'cryo_jet',
    label: 'CO2 Cryo Jet',
    shortLabel: 'Cryo Jet',
    category: 'Lighting & FX',
    description: 'Pressurized cryogenic plume cannon',
  },
  {
    type: 'spark_fountain',
    label: 'Cold Spark Fountain',
    shortLabel: 'Sparks',
    category: 'Lighting & FX',
    description: 'Upward golden cold-spark pyrotechnic unit',
  },
  {
    type: 'haze_machine',
    label: 'Haze Machine',
    shortLabel: 'Haze',
    category: 'Lighting & FX',
    description: 'Touring atmospheric haze generator',
  },
];

export interface VoxelBlock {
  id: string;
  type: BlockType;
  gx: number;
  gy: number;
  gz: number;
  rotY: number;
  shape?: StageShape;
  scaleW?: StageWidthScale;
  scaleH?: StageHeightScale;
  ledW?: number;
  ledH?: number;
  trussLen?: TrussSpanLength;
  whiteCanopy?: boolean;
}

export type LaserPattern =
  | 'fan'
  | 'tunnel'
  | 'wave'
  | 'cone'
  | 'matrix'
  | 'liquid_sky'
  | 'grid_3d'
  | 'spiral'
  | 'prism_split'
  | 'blackout';

export type MovementPreset =
  | 'sweep'
  | 'circle'
  | 'tilt_wave'
  | 'strobe_blast'
  | 'center_focus';

export type ColorPaletteId =
  | 'cyan'
  | 'red'
  | 'green'
  | 'purple'
  | 'gold'
  | 'rainbow'
  | 'custom';

export type CameraPresetId = 'front' | 'top' | 'dj' | 'crowd';

export interface LaserGroupOverride {
  enabled: boolean;
  colorPalette: ColorPaletteId | 'inherit';
  customColor: string;
  pattern: LaserPattern | 'inherit';
}

export interface ConsoleState {
  masterPower: boolean;
  laserPattern: LaserPattern;
  movementPreset: MovementPreset;
  masterDimmer: number;
  bpm: number;
  bloomStrength: number;
  colorPalette: ColorPaletteId;
  customColor: string;
  ivlCurtainTilt: number; // -0.75 to 0.75 rad
  logoLasText: string;
  laserGroups: Partial<Record<ProLaserModelId, LaserGroupOverride>>;
}

export type AudioSourceType = 'none' | 'synth' | 'file' | 'mic';

export interface AudioMetrics {
  bass: number;
  mid: number;
  high: number;
  energy: number;
  beatPulse: number;
}

export interface AudioStatus {
  source: AudioSourceType;
  isPlaying: boolean;
  trackName: string;
  error: string | null;
}

export const COLOR_PALETTES: Record<
  Exclude<ColorPaletteId, 'custom'>,
  { label: string; primary: string; secondary: string; swatch: string }
> = {
  cyan: {
    label: 'Cyan',
    primary: '#00f0ff',
    secondary: '#0066ff',
    swatch: '#00f0ff',
  },
  red: {
    label: 'Red',
    primary: '#ff1e3c',
    secondary: '#ff6a00',
    swatch: '#ff1e3c',
  },
  green: {
    label: 'Acid',
    primary: '#39ff14',
    secondary: '#00d4aa',
    swatch: '#39ff14',
  },
  purple: {
    label: 'UV',
    primary: '#b829ff',
    secondary: '#ff1ead',
    swatch: '#b829ff',
  },
  gold: {
    label: 'Gold',
    primary: '#ffb800',
    secondary: '#ff5500',
    swatch: '#ffb800',
  },
  rainbow: {
    label: 'RGB',
    primary: '#00f0ff',
    secondary: '#ff1ead',
    swatch: 'conic-gradient(#ff1e3c, #ffb800, #39ff14, #00f0ff, #b829ff, #ff1e3c)',
  },
};

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  front: {
    label: 'Front',
    position: [0, 7.5, 14.5],
    target: [0, 2.0, 0],
  },
  top: {
    label: 'Top',
    position: [0, 20.0, 2.5],
    target: [0, 0, 0],
  },
  dj: {
    label: 'Stage View',
    position: [0, 3.4, -5.5],
    target: [0, 2.2, 6.5],
  },
  crowd: {
    label: 'Angle',
    position: [10.5, 5.5, 11.5],
    target: [0, 2.0, 0],
  },
};

export const GRID_HALF_EXTENT = 19;
export const STAGE_STORAGE_KEY = 'beyond3d_pro_stage_v2';
