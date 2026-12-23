import React, { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronsLeft,
  Gamepad2,
  Home,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import {
  AimAssistStrength,
  FpsLimit,
  GraphicsQuality,
  GraphicsSettingsConfig,
  LookSensitivity,
  MobileSettingsConfig,
  PostProcessingQuality,
} from '../types/controls';
import { getInstalledGameVersion } from '../config/appVersion';
import { GAME_MAPS, GameMapId } from '../scene/desertOutpostMath';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_MOBILE_SETTINGS,
} from '../utils/playerProfile';
import {
  GRAPHICS_QUALITY_PRESETS,
  getAutoDeviceGraphicsSettings,
  resolveGraphicsQualityPreset,
  saveGraphicsQuality,
  setManualGraphicsOverride,
} from '../utils/graphicsQuality';
import modernBaseBg from '../assets/images/modern_ops_base_bg_1797349200270.jpg';

export type SettingsTabId = 'gameplay' | 'controls' | 'audio' | 'graphics';

export interface SettingsPanelProps {
  mode: 'menu' | 'pause';
  initialTab?: SettingsTabId;
  soundEnabled: boolean;
  masterVolume: number;
  lookSensitivity?: LookSensitivity;
  cameraSensitivity: number;
  graphicsQuality: GraphicsQuality;
  graphicsSettings?: GraphicsSettingsConfig;
  mobileSettings: MobileSettingsConfig;
  gyroSupported: boolean;
  isFullscreen?: boolean;
  playerName?: string;
  onSoundEnabledChange: (on: boolean) => void;
  onMasterVolumeChange: (vol: number) => void;
  onSensitivityChange?: (sens: LookSensitivity) => void;
  onCameraSensitivityChange: (sens: number) => void;
  onGraphicsQualityChange: (quality: GraphicsQuality) => void;
  onGraphicsSettingsChange?: (settings: GraphicsSettingsConfig) => void;
  onUpdateMobileSettings: (patch: Partial<MobileSettingsConfig>) => void;
  onRequestGyroPermission: () => void;
  onToggleFullscreen?: () => void;
  onOpenControlCustomizer?: () => void;
  onClose: () => void;
  onRestart?: () => void;
  onExitToMenu?: () => void;
  onResetSettings?: () => void;
  selectedMapId?: GameMapId;
  onSwitchMap?: (mapId: GameMapId) => void;
}

const QUALITY_SHORT_LABELS: Record<GraphicsQuality, string> = {
  low: '720p أداء',
  medium: '1080p متوازن',
  high: 'FHD عالي',
  ultra: 'ألترا أقصى',
};

const QUALITY_OPTIONS: ReadonlyArray<{ id: GraphicsQuality; label: string }> =
  GRAPHICS_QUALITY_PRESETS.map((p) => ({
    id: p.id,
    label: QUALITY_SHORT_LABELS[p.id] ?? p.shortLabel,
  }));

const FPS_OPTIONS: ReadonlyArray<FpsLimit> = [90, 60, 30];

const POST_PROCESS_OPTIONS: ReadonlyArray<{ id: PostProcessingQuality; label: string }> = [
  { id: 'high', label: 'عالي' },
  { id: 'medium', label: 'متوسط' },
  { id: 'low', label: 'منخفض' },
];

const SENSITIVITY_PRESETS: ReadonlyArray<{
  id: LookSensitivity;
  label: string;
  value: number;
}> = [
  { id: 'high', label: 'سريعة', value: 1.45 },
  { id: 'medium', label: 'متوازنة', value: 1.0 },
  { id: 'low', label: 'هادئة', value: 0.68 },
];

const AIM_ASSIST_OPTIONS: ReadonlyArray<{ id: AimAssistStrength; label: string }> = [
  { id: 'high', label: 'عالي' },
  { id: 'low', label: 'خفيف' },
  { id: 'off', label: 'مغلق' },
];

const VOLUME_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '100%', value: 1 },
  { label: '75%', value: 0.75 },
  { label: '50%', value: 0.5 },
  { label: '25%', value: 0.25 },
  { label: 'كتم', value: 0 },
];

const TABS: ReadonlyArray<{
  id: SettingsTabId;
  label: string;
}> = [
  { id: 'gameplay', label: 'اللعب' },
  { id: 'controls', label: 'التحكم' },
  { id: 'audio', label: 'الصوت' },
  { id: 'graphics', label: 'الرسوميات' },
];

function getSliderFill(value: number, min: number, max: number, active = true): string {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const fill = active ? '#f0b429' : '#636058';
  return `linear-gradient(to left, ${fill} 0%, ${fill} ${pct}%, rgba(255,255,255,0.16) ${pct}%, rgba(255,255,255,0.16) 100%)`;
}

interface SegmentedBtnProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId?: string;
}

const SegmentedBtn: React.FC<SegmentedBtnProps> = ({
  active,
  onClick,
  children,
  testId,
}) => (
  <button
    type="button"
    data-testid={testId}
    aria-pressed={active}
    onClick={onClick}
    className={`ui-settings-seg flex-1 min-w-0 h-[30px] sm:h-[32px] px-2 rounded border text-[11px] sm:text-[11.5px] font-bold leading-none text-center whitespace-nowrap cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0b429] flex items-center justify-center ${
      active
        ? 'bg-[#4f3d16]/85 border-[#f0b429] text-[#fff4c8] shadow-[inset_0_0_10px_rgba(240,180,41,0.16)]'
        : 'bg-[#25241f]/75 border-white/15 text-[#d8d1c0] hover:bg-[#32302a]/90 hover:border-white/30 hover:text-white'
    }`}
  >
    {children}
  </button>
);

interface AmberSwitchProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
  ariaLabel: string;
}

const AmberSwitch: React.FC<AmberSwitchProps> = ({
  id,
  checked,
  disabled = false,
  onToggle,
  ariaLabel,
}) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={onToggle}
    className={`relative flex items-center justify-start px-[3px] w-[42px] h-[22px] rounded-full border transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0b429] ${
      disabled
        ? 'bg-[#262521]/60 border-white/10 opacity-50 cursor-not-allowed'
        : checked
          ? 'bg-[#5c4617]/85 border-[#f0b429] cursor-pointer'
          : 'bg-[#262521]/90 border-white/20 hover:border-white/38 cursor-pointer'
    }`}
  >
    <span
      aria-hidden="true"
      className={`pointer-events-none block w-[15px] h-[15px] rounded-full transition-transform duration-150 ease-out shadow-sm ${
        checked
          ? 'bg-[#f6c438] -translate-x-[19px]'
          : 'bg-[#d0c9b8] translate-x-0'
      }`}
    />
  </button>
);

interface SettingRowProps {
  label: string;
  subtitle?: string;
  children: React.ReactNode;
}

const SettingRow: React.FC<SettingRowProps> = ({ label, subtitle, children }) => (
  <div className="ui-settings-row flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 py-2 lg:py-2.5">
    <div className="min-w-0 shrink-0 sm:w-[168px] lg:w-[186px]">
      <div className="text-[11.5px] sm:text-[12.5px] font-bold text-[#f2ece0] leading-snug">
        {label}
      </div>
      {subtitle && (
        <div className="mt-0.5 text-[9.5px] sm:text-[10.5px] text-[#aba493] leading-snug">
          {subtitle}
        </div>
      )}
    </div>
    <div className="flex-1 min-w-0 flex items-center justify-end gap-1.5">
      {children}
    </div>
  </div>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  mode,
  initialTab = 'graphics',
  soundEnabled,
  masterVolume,
  lookSensitivity,
  cameraSensitivity,
  graphicsQuality,
  graphicsSettings,
  mobileSettings,
  gyroSupported,
  isFullscreen = false,
  playerName,
  onSoundEnabledChange,
  onMasterVolumeChange,
  onSensitivityChange,
  onCameraSensitivityChange,
  onGraphicsQualityChange,
  onGraphicsSettingsChange,
  onUpdateMobileSettings,
  onRequestGyroPermission,
  onToggleFullscreen,
  onOpenControlCustomizer,
  onClose,
  onRestart,
  onExitToMenu,
  onResetSettings,
  selectedMapId = 'map2',
  onSwitchMap,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const resolvedGfx: GraphicsSettingsConfig = graphicsSettings ?? {
    ...DEFAULT_GRAPHICS_SETTINGS,
    quality: graphicsQuality,
  };

  const updateGfx = (patch: Partial<GraphicsSettingsConfig>) => {
    const next: GraphicsSettingsConfig = { ...resolvedGfx, ...patch };
    if (patch.quality) {
      const preset = resolveGraphicsQualityPreset(patch.quality);
      saveGraphicsQuality(patch.quality);
      next.shadowQuality = preset.shadowQuality;
      if (patch.postProcessing === undefined) {
        next.postProcessing =
          patch.quality === 'low'
            ? 'low'
            : patch.quality === 'ultra'
              ? 'high'
              : 'medium';
      }
      onGraphicsQualityChange(patch.quality);
    }
    onGraphicsSettingsChange?.(next);
  };

  const handleSaveAndClose = () => {
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 260);
  };

  const handleApplyAutoGraphics = () => {
    setManualGraphicsOverride(false);
    const autoGfx = getAutoDeviceGraphicsSettings();
    saveGraphicsQuality(autoGfx.quality);
    onGraphicsQualityChange(autoGfx.quality);
    onGraphicsSettingsChange?.(autoGfx);
    setManualGraphicsOverride(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleResetDefaults = () => {
    setManualGraphicsOverride(false);
    const autoGfx = getAutoDeviceGraphicsSettings();
    if (onResetSettings) {
      onResetSettings();
    } else {
      onGraphicsQualityChange(autoGfx.quality);
      onGraphicsSettingsChange?.(autoGfx);
      onMasterVolumeChange(0.75);
      onSoundEnabledChange(true);
      onSensitivityChange?.('medium');
      onCameraSensitivityChange(1.0);
      onUpdateMobileSettings({ ...DEFAULT_MOBILE_SETTINGS });
    }
    setManualGraphicsOverride(false);
    setConfirmingReset(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const volumePct = Math.round(masterVolume * 100);
  const effectiveSens = Number.isFinite(cameraSensitivity)
    ? Math.max(0.4, Math.min(2.2, cameraSensitivity))
    : lookSensitivity === 'low'
      ? 0.68
      : lookSensitivity === 'high'
        ? 1.45
        : 1.0;

  const isMenu = mode === 'menu';

  const sectionMeta: Record<
    SettingsTabId,
    { title: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    gameplay: { title: 'إعدادات اللعب', icon: Gamepad2 },
    controls: { title: 'إعدادات التحكم', icon: SlidersHorizontal },
    audio: { title: 'إعدادات الصوت', icon: Volume2 },
    graphics: { title: 'إعدادات الرسوميات', icon: Monitor },
  };
  const ActiveSectionIcon = sectionMeta[activeTab].icon;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="إعدادات اللعبة"
      data-testid="settings-screen"
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col justify-between overflow-hidden select-none text-[#f2ece0]"
      style={
        isMenu
          ? {
              backgroundImage: `linear-gradient(180deg, rgba(16,15,12,0.82) 0%, rgba(18,17,13,0.70) 50%, rgba(14,13,10,0.86) 100%), url(${modernBaseBg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : {
              backgroundColor: 'rgba(13, 13, 10, 0.80)',
            }
      }
    >
      {/* Subtle Tactical Grid Overlay matching reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.032) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.032) 1px, transparent 1px)',
          backgroundSize: '46px 46px',
        }}
      />

      {/* Top Header Bar: Slim single row on landscape/desktop, compact 2-row on narrow portrait */}
      <header className="ui-settings-header relative z-10 shrink-0 px-3 sm:px-5 py-1.5 sm:py-0 sm:h-[46px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-white/[0.08] bg-[#141310]/94">
        {/* Right (RTL): Gear + إعدادات اللعبة */}
        <div className="order-1 flex items-center gap-1.5 shrink-0">
          <Settings className="w-4 h-4 text-[#f0b429] shrink-0" />
          <h2 className="text-[12.5px] sm:text-[14px] font-extrabold tracking-tight text-[#f0e9d8] whitespace-nowrap">
            إعدادات اللعبة
          </h2>
        </div>

        {/* Center: Sleek Segmented Tab Strip */}
        <nav
          role="tablist"
          aria-label="أقسام الإعدادات"
          className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 sm:max-w-fit min-w-0 flex items-center justify-between sm:justify-center rounded bg-[#1d1c17]/95 border border-white/12 overflow-x-auto no-scrollbar"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`settings-tab-${tab.id}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  setConfirmingReset(false);
                }}
                className={`ui-settings-tab relative flex-1 sm:flex-none h-[30px] sm:h-[32px] px-2.5 sm:px-4 text-[11px] sm:text-[12px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-[#f8d572] bg-gradient-to-t from-[#e5a934]/22 via-[#e5a934]/6 to-transparent'
                    : 'text-[#c9c2b1] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-[#f0b429]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Left (RTL): Compact Back Button */}
        <button
          type="button"
          data-resume={!isMenu ? 'true' : undefined}
          onClick={onClose}
          className="ui-settings-back order-2 sm:order-3 h-[30px] sm:h-[32px] px-2.5 sm:px-3.5 rounded bg-[#201f1a]/90 hover:bg-[#2c2a24] border border-white/18 hover:border-white/35 text-[#efe9db] text-[11px] sm:text-[12px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <span>{isMenu ? 'عودة' : 'استئناف'}</span>
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
        </button>
      </header>

      {/* Center Stage: Sleek Tactical Panel */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
        <div className="relative w-full max-w-[680px] max-h-full flex flex-col rounded-md bg-[#1b1a16]/96 border border-white/14 shadow-[0_18px_50px_rgba(0,0,0,0.68)]">
          {/* Subtle Corner Brackets */}
          <span aria-hidden="true" className="pointer-events-none absolute -top-[1px] -left-[1px] w-2.5 h-2.5 border-t border-l border-white/55 rounded-tl" />
          <span aria-hidden="true" className="pointer-events-none absolute -top-[1px] -right-[1px] w-2.5 h-2.5 border-t border-r border-white/55 rounded-tr" />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-[1px] -left-[1px] w-2.5 h-2.5 border-b border-l border-white/55 rounded-bl" />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-[1px] -right-[1px] w-2.5 h-2.5 border-b border-r border-white/55 rounded-br" />

          {/* Card Content */}
          <div className="ui-settings-body flex-1 min-h-0 overflow-y-auto overscroll-contain tactical-scroll px-3.5 sm:px-5 py-2.5 sm:py-3.5">
            {/* Section Title Row */}
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-0.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-1.5 text-[#f0e9d8]">
                <ActiveSectionIcon className="w-3.5 h-3.5 text-[#f0b429]" />
                <h3 className="text-[12.5px] sm:text-[14px] font-extrabold">
                  {sectionMeta[activeTab].title}
                </h3>
              </div>
              {savedNotice && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#f6d068]"
                >
                  <Check className="w-3 h-3" />
                  تم الحفظ
                </span>
              )}
            </div>

            {/* 1. GRAPHICS TAB (Single-row 4-column quality bar so all 6 rows fit with ZERO scroll!) */}
            {activeTab === 'graphics' && (
              <div className="divide-y divide-white/[0.07]">
                <SettingRow
                  label="دقة وجودة الجرافيك"
                  subtitle="تُضبط تلقائياً على أفضل إعداد للجهاز"
                >
                  <div className="w-full sm:w-[410px] flex flex-col gap-1.5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {QUALITY_OPTIONS.map((opt) => (
                        <SegmentedBtn
                          key={opt.id}
                          testId={`pause-gfx-${opt.id}`}
                          active={resolvedGfx.quality === opt.id}
                          onClick={() => updateGfx({ quality: opt.id })}
                        >
                          <span className="text-[10px] sm:text-[10.5px] leading-none">
                            {opt.label}
                          </span>
                        </SegmentedBtn>
                      ))}
                    </div>
                    <button
                      type="button"
                      data-testid="settings-gfx-auto"
                      onClick={handleApplyAutoGraphics}
                      className="self-end text-[10.5px] font-bold text-[#f6c438] hover:text-[#ffe082] cursor-pointer transition-colors"
                    >
                      ضبط تلقائي لأفضل أداء للجهاز
                    </button>
                  </div>
                </SettingRow>

                <SettingRow label="معدل الإطارات (FPS)">
                  <div className="w-full sm:w-[410px] grid grid-cols-3 gap-1.5">
                    {FPS_OPTIONS.map((fps) => (
                      <SegmentedBtn
                        key={fps}
                        testId={`settings-fps-${fps}`}
                        active={resolvedGfx.fpsLimit === fps}
                        onClick={() => updateGfx({ fpsLimit: fps })}
                      >
                        <span className="tabular-nums font-mono">{fps}</span>
                      </SegmentedBtn>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow label="مدى الرؤية">
                  <div className="w-full sm:w-[410px] flex items-center gap-3">
                    <input
                      type="range"
                      dir="rtl"
                      min={40}
                      max={100}
                      step={5}
                      value={resolvedGfx.viewDistancePct}
                      onChange={(e) =>
                        updateGfx({ viewDistancePct: Number(e.target.value) })
                      }
                      aria-label="مدى الرؤية"
                      style={{
                        background: getSliderFill(resolvedGfx.viewDistancePct, 40, 100),
                      }}
                      className="tactical-range flex-1"
                    />
                    <span
                      dir="ltr"
                      data-testid="settings-view-distance-value"
                      className="w-[40px] text-left text-[11.5px] font-mono font-bold text-[#f2ece0] tabular-nums shrink-0"
                    >
                      {resolvedGfx.viewDistancePct}%
                    </span>
                  </div>
                </SettingRow>

                <SettingRow label="مجال الرؤية (FOV)">
                  <div className="w-full sm:w-[410px] flex items-center gap-3">
                    <input
                      type="range"
                      dir="rtl"
                      min={60}
                      max={110}
                      step={2}
                      value={resolvedGfx.fov}
                      onChange={(e) => updateGfx({ fov: Number(e.target.value) })}
                      aria-label="مجال الرؤية (FOV)"
                      style={{
                        background: getSliderFill(resolvedGfx.fov, 60, 110),
                      }}
                      className="tactical-range flex-1"
                    />
                    <span
                      dir="ltr"
                      data-testid="settings-fov-value"
                      className="w-[40px] text-left text-[11.5px] font-mono font-bold text-[#f2ece0] tabular-nums shrink-0"
                    >
                      {resolvedGfx.fov}
                    </span>
                  </div>
                </SettingRow>

                <SettingRow label="مؤثرات ما بعد المعالجة">
                  <div className="w-full sm:w-[410px] grid grid-cols-3 gap-1.5">
                    {POST_PROCESS_OPTIONS.map((opt) => (
                      <SegmentedBtn
                        key={opt.id}
                        testId={`settings-post-${opt.id}`}
                        active={resolvedGfx.postProcessing === opt.id}
                        onClick={() => updateGfx({ postProcessing: opt.id })}
                      >
                        {opt.label}
                      </SegmentedBtn>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow label="مزامنة عمودية (V-Sync)">
                  <AmberSwitch
                    id="settings-vsync"
                    checked={resolvedGfx.vsync}
                    onToggle={() => updateGfx({ vsync: !resolvedGfx.vsync })}
                    ariaLabel="مزامنة عمودية (V-Sync)"
                  />
                </SettingRow>
              </div>
            )}

            {/* 2. GAMEPLAY TAB */}
            {activeTab === 'gameplay' && (
              <div className="divide-y divide-white/[0.08]">
                <SettingRow
                  label="مساعدة التصويب"
                  subtitle="تساعد في تثبيت التصويب على الأهداف أثناء اللعب باللمس."
                >
                  <div className="w-full sm:w-[400px] grid grid-cols-3 gap-2">
                    {AIM_ASSIST_OPTIONS.map((opt) => (
                      <SegmentedBtn
                        key={opt.id}
                        active={mobileSettings.aimAssist === opt.id}
                        onClick={() => onUpdateMobileSettings({ aimAssist: opt.id })}
                      >
                        {opt.label}
                      </SegmentedBtn>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow
                  label="الإطلاق التلقائي"
                  subtitle="إطلاق النار تلقائياً عند توجيه التصويب نحو الهدف."
                >
                  <AmberSwitch
                    id="settings-autofire"
                    checked={mobileSettings.autoFire}
                    onToggle={() =>
                      onUpdateMobileSettings({ autoFire: !mobileSettings.autoFire })
                    }
                    ariaLabel="الإطلاق التلقائي"
                  />
                </SettingRow>

                <SettingRow
                  label="الاهتزاز اللمسي"
                  subtitle="اهتزاز خفيف عند الإطلاق أو تلقي الضرر أو الضغط على الأزرار."
                >
                  <AmberSwitch
                    id="settings-haptics"
                    checked={mobileSettings.hapticsEnabled}
                    onToggle={() =>
                      onUpdateMobileSettings({
                        hapticsEnabled: !mobileSettings.hapticsEnabled,
                      })
                    }
                    ariaLabel="الاهتزاز اللمسي"
                  />
                </SettingRow>

                {onToggleFullscreen && (
                  <SettingRow
                    label="وضع ملء الشاشة"
                    subtitle="يخفي أشرطة المتصفح لتوسيع مجال الرؤية."
                  >
                    <button
                      type="button"
                      data-fullscreen-toggle="true"
                      onClick={onToggleFullscreen}
                      className="ui-settings-seg h-[30px] sm:h-[32px] px-3.5 rounded bg-[#25241f]/85 hover:bg-[#35332d] border border-white/18 hover:border-[#f0b429]/70 text-[#f2ece0] text-[11px] sm:text-[11.5px] font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-3.5 h-3.5 text-[#f0b429]" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5 text-[#f0b429]" />
                      )}
                      <span>{isFullscreen ? 'إنهاء ملء الشاشة' : 'تفعيل ملء الشاشة'}</span>
                    </button>
                  </SettingRow>
                )}

                {playerName && (
                  <SettingRow label="اسم الجندي الحالي">
                    <span className="text-sm font-bold text-[#f6d068] whitespace-nowrap">
                      {playerName}
                    </span>
                  </SettingRow>
                )}
              </div>
            )}

            {/* 3. CONTROLS TAB */}
            {activeTab === 'controls' && (
              <div className="divide-y divide-white/[0.08]">
                <SettingRow
                  label="حساسية التصويب والكاميرا"
                  subtitle="سرعة دوران الكاميرا باللمس."
                >
                  <div className="w-full sm:w-[410px] flex items-center gap-3">
                    <input
                      type="range"
                      dir="rtl"
                      min={0.4}
                      max={2.2}
                      step={0.05}
                      value={effectiveSens}
                      onChange={(e) => onCameraSensitivityChange(Number(e.target.value))}
                      aria-label="حساسية التصويب والكاميرا"
                      style={{
                        background: getSliderFill(effectiveSens, 0.4, 2.2),
                      }}
                      className="tactical-range flex-1"
                    />
                    <span
                      dir="ltr"
                      data-testid="settings-sensitivity-value"
                      className="w-[40px] text-left text-[11.5px] font-mono font-bold text-[#f2ece0] tabular-nums shrink-0"
                    >
                      {effectiveSens.toFixed(2)}x
                    </span>
                  </div>
                </SettingRow>

                <SettingRow label="نمط الحساسية السريع">
                  <div className="w-full sm:w-[410px] grid grid-cols-3 gap-1.5">
                    {SENSITIVITY_PRESETS.map((preset) => (
                      <SegmentedBtn
                        key={preset.id}
                        active={Math.abs(effectiveSens - preset.value) < 0.04}
                        onClick={() => {
                          onSensitivityChange?.(preset.id);
                          onCameraSensitivityChange(preset.value);
                        }}
                      >
                        {preset.label}
                      </SegmentedBtn>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow
                  label="التصويب بالجيروسكوب"
                  subtitle={
                    gyroSupported
                      ? 'تحريك الجهاز لتصحيح زاوية التصويب بدقة.'
                      : 'غير مدعوم على هذا الجهاز أو المتصفح.'
                  }
                >
                  <AmberSwitch
                    id="settings-gyro"
                    checked={mobileSettings.gyroAimEnabled}
                    disabled={!gyroSupported}
                    onToggle={onRequestGyroPermission}
                    ariaLabel="التصويب بالجيروسكوب"
                  />
                </SettingRow>

                {onOpenControlCustomizer && (
                  <SettingRow
                    label="تخطيط أزرار اللمس"
                    subtitle="تعديل أماكن وأحجام وشفافية الأزرار للجندي والمركبات."
                  >
                    <button
                      type="button"
                      data-testid="settings-open-customizer"
                      onClick={onOpenControlCustomizer}
                      className="ui-settings-seg h-[30px] sm:h-[32px] px-4 rounded bg-[#4f3d16]/80 hover:bg-[#5f4a1c] border border-[#f0b429] text-[#fff2c2] text-[11px] sm:text-[11.5px] font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#f6c438]" />
                      <span>تخصيص الأزرار</span>
                    </button>
                  </SettingRow>
                )}
              </div>
            )}

            {/* 4. AUDIO TAB */}
            {activeTab === 'audio' && (
              <div className="divide-y divide-white/[0.08]">
                <SettingRow
                  label="المؤثرات الصوتية"
                  subtitle="تشغيل أو كتم أصوات الأسلحة والمركبات والانفجارات."
                >
                  <AmberSwitch
                    id="settings-sound-enabled"
                    checked={soundEnabled}
                    onToggle={() => onSoundEnabledChange(!soundEnabled)}
                    ariaLabel="تشغيل المؤثرات الصوتية"
                  />
                </SettingRow>

                <SettingRow label="مستوى الصوت الرئيسي">
                  <div className="w-full sm:w-[410px] flex items-center gap-3">
                    <input
                      type="range"
                      dir="rtl"
                      min={0}
                      max={100}
                      step={5}
                      value={volumePct}
                      onChange={(e) => {
                        const nextVol = Number(e.target.value) / 100;
                        onMasterVolumeChange(nextVol);
                        if (nextVol > 0 && !soundEnabled) {
                          onSoundEnabledChange(true);
                        }
                      }}
                      aria-label="مستوى الصوت الرئيسي"
                      style={{
                        background: getSliderFill(volumePct, 0, 100, soundEnabled),
                      }}
                      className="tactical-range flex-1"
                    />
                    <span
                      dir="ltr"
                      data-testid="settings-volume-value"
                      className="w-[40px] text-left text-[11.5px] font-mono font-bold text-[#f2ece0] tabular-nums shrink-0"
                    >
                      {soundEnabled ? `${volumePct}%` : 'مكتوم'}
                    </span>
                  </div>
                </SettingRow>

                <SettingRow label="مستوى صوت سريع">
                  <div className="w-full sm:w-[410px] grid grid-cols-5 gap-1.5">
                    {VOLUME_PRESETS.map((preset) => {
                      const isMute = preset.value === 0;
                      const active = isMute
                        ? !soundEnabled || volumePct === 0
                        : soundEnabled && volumePct === Math.round(preset.value * 100);
                      return (
                        <SegmentedBtn
                          key={preset.label}
                          active={active}
                          onClick={() => {
                            if (isMute) {
                              onSoundEnabledChange(false);
                            } else {
                              onMasterVolumeChange(preset.value);
                              if (!soundEnabled) onSoundEnabledChange(true);
                            }
                          }}
                        >
                          <span className="tabular-nums text-[10.5px]">
                            {preset.label}
                          </span>
                        </SegmentedBtn>
                      );
                    })}
                  </div>
                </SettingRow>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Footer Bar: Sleek proportional actions */}
      <footer className="ui-settings-footer relative z-10 shrink-0 px-3 sm:px-5 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#12110e]/94">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Primary Gold Save CTA */}
          <button
            type="button"
            onClick={handleSaveAndClose}
            className="ui-settings-cta h-[34px] px-4 sm:px-5 rounded bg-gradient-to-b from-[#e8b443] via-[#ce9122] to-[#a36b12] border border-[#f5d784]/80 text-[#181409] text-[12px] font-black shadow-[0_3px_12px_rgba(240,180,41,0.25)] hover:brightness-105 active:scale-[0.985] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all"
          >
            <span>{isMenu ? 'حفظ التغييرات' : 'حفظ واستئناف'}</span>
            <ChevronsLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
          </button>

          {/* Secondary Reset Defaults Button (Inline Confirm) */}
          {confirmingReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="ui-settings-cta h-[34px] px-3.5 rounded bg-[#7f1d1d] hover:bg-[#991b1b] border border-red-400/60 text-red-50 text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                تأكيد الاستعادة
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="ui-settings-cta h-[34px] px-3 rounded bg-[#24231e] border border-white/20 text-[#dfd8c7] text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                إلغاء
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="settings-reset-defaults"
              onClick={() => setConfirmingReset(true)}
              className="ui-settings-cta h-[34px] px-3.5 sm:px-4 rounded bg-[#1e1d18]/90 hover:bg-[#2b2a24] border border-white/18 hover:border-white/35 text-[#efe9db] text-[12px] font-bold whitespace-nowrap cursor-pointer transition-colors"
            >
              استعادة الافتراضي
            </button>
          )}

          {/* In-Combat Pause Quick Actions */}
          {!isMenu && onRestart && (
            <button
              type="button"
              onClick={onRestart}
              className="ui-settings-cta h-[34px] px-3 rounded bg-[#1e1d18]/90 hover:bg-[#2b2a24] border border-white/16 text-[#dfd8c7] text-[11.5px] font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#f0b429] shrink-0" />
              <span>إعادة التموضع</span>
            </button>
          )}

          {!isMenu && onExitToMenu && (
            <button
              type="button"
              data-testid="pause-exit-match-btn"
              onClick={onExitToMenu}
              className="ui-settings-cta h-[34px] px-3 rounded bg-[#4c181a]/92 hover:bg-[#641f22] border border-red-400/50 text-red-50 text-[11.5px] font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Home className="w-3.5 h-3.5 shrink-0" />
              <span>الخروج للوبي</span>
            </button>
          )}
        </div>

        {/* Left (RTL): Quiet unboxed version metadata */}
        <div
          dir="ltr"
          className="text-[10.5px] sm:text-[11px] font-mono text-[#c5beb0]/75 tabular-nums whitespace-nowrap"
        >
          Modern Ops · v{getInstalledGameVersion()}
        </div>
      </footer>
    </div>
  );
};
