import React from 'react';
import { ArrowDown, ArrowUp, Battery, Flame, Radio, Wifi, X } from 'lucide-react';
import { QuadDroneHudSnapshot } from '../types/controls';

interface QuadDroneHudOverlayProps {
  hud: QuadDroneHudSnapshot;
  onExit: () => void;
  onDetonate: () => void;
  onAltChange: (altDir: -1 | 0 | 1) => void;
}

/**
 * Transparent tactical FPV overlay shown ONLY while `isDroneActive === true`.
 * Features phosphor green (#00ff66) frame, scanlines, tilted horizon, SIGNAL/BAT/ALT/SPD,
 * static interference below 25% signal, EXIT DRONE, DETONATE, and ALT ▲/▼ controls.
 */
export const QuadDroneHudOverlay: React.FC<QuadDroneHudOverlayProps> = ({
  hud,
  onExit,
  onDetonate,
  onAltChange,
}) => {
  if (!hud.active) return null;

  const signalLow = hud.signalPct < 25;
  const staticOpacity = Math.max(0, Math.min(0.85, hud.staticLevel));
  const rollDeg = Math.max(-35, Math.min(35, hud.rollDeg));
  const pitchPx = Math.max(-42, Math.min(42, hud.pitchDeg * 1.4));

  return (
    <div
      data-testid="quad-drone-fpv-overlay"
      dir="ltr"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none font-mono"
    >
      {/* Subtle FPV Horizontal Scanlines */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(0,255,102,0.08) 0px, rgba(0,255,102,0.08) 1px, transparent 1px, transparent 4px)',
        }}
      />

      {/* Edge Phosphor Green Vignette Frame */}
      <div
        aria-hidden="true"
        className="absolute inset-3 sm:inset-5 border border-[#00ff66]/45 rounded-sm"
        style={{
          boxShadow: 'inset 0 0 36px rgba(0, 255, 102, 0.14)',
        }}
      >
        {/* Four bright corner brackets */}
        <span className="absolute -top-[2px] -left-[2px] w-6 h-6 border-t-[3px] border-l-[3px] border-[#00ff66]" />
        <span className="absolute -top-[2px] -right-[2px] w-6 h-6 border-t-[3px] border-r-[3px] border-[#00ff66]" />
        <span className="absolute -bottom-[2px] -left-[2px] w-6 h-6 border-b-[3px] border-l-[3px] border-[#00ff66]" />
        <span className="absolute -bottom-[2px] -right-[2px] w-6 h-6 border-b-[3px] border-r-[3px] border-[#00ff66]" />
      </div>

      {/* Visual Static Noise Interference when Signal < 25% */}
      {staticOpacity > 0.02 && (
        <div
          aria-hidden="true"
          data-testid="quad-drone-static-interference"
          className="absolute inset-0"
          style={{
            opacity: staticOpacity * 0.65,
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.45) 0px, rgba(0,0,0,0.8) 2px, rgba(0,255,102,0.22) 3px, transparent 5px)',
          }}
        />
      )}

      {/* Top Live Telemetry Strip: SIGNAL | BAT | ALT | SPD */}
      <div className="absolute top-4 sm:top-6 left-1/2 -translate-x-1/2 flex items-center gap-2 sm:gap-4 px-3 sm:px-5 py-1.5 rounded bg-black/72 border border-[#00ff66]/55 text-[#00ff66] text-[11px] sm:text-xs font-bold tracking-wider tabular-nums shadow-lg">
        <span
          data-testid="quad-drone-signal"
          className={`flex items-center gap-1 ${signalLow ? 'text-red-400' : 'text-[#00ff66]'}`}
        >
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          SIGNAL {hud.signalPct}%
        </span>
        <span aria-hidden="true" className="text-[#00ff66]/35">|</span>
        <span
          data-testid="quad-drone-bat"
          className={`flex items-center gap-1 ${hud.batteryPct < 20 ? 'text-amber-400' : 'text-[#00ff66]'}`}
        >
          <Battery className="w-3.5 h-3.5 shrink-0" />
          BAT {hud.batteryPct}%
        </span>
        <span aria-hidden="true" className="text-[#00ff66]/35">|</span>
        <span data-testid="quad-drone-alt" className="flex items-center gap-1">
          ALT {hud.altitudeM.toFixed(1)}m
        </span>
        <span aria-hidden="true" className="text-[#00ff66]/35">|</span>
        <span data-testid="quad-drone-spd" className="flex items-center gap-1">
          SPD {Math.round(hud.speedKmh)}
        </span>
      </div>

      {/* Low Signal Warning Banner */}
      {signalLow && (
        <div className="absolute top-14 sm:top-16 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1 rounded bg-red-950/90 border border-red-400 text-red-200 text-[10px] sm:text-xs font-extrabold tracking-widest">
          <Radio className="w-3.5 h-3.5" />
          <span>WEAK SIGNAL — STATIC</span>
        </div>
      )}

      {/* Red EXIT DRONE Button (Top-Right) */}
      <button
        type="button"
        data-testid="quad-drone-exit-btn"
        onClick={onExit}
        aria-label="EXIT DRONE"
        className="pointer-events-auto absolute top-4 sm:top-6 right-5 sm:right-8 px-3.5 sm:px-4 py-2 rounded-lg bg-[#991b1b]/95 hover:bg-[#b91c1c] border-2 border-red-300 text-white text-[11px] sm:text-xs font-extrabold tracking-wider flex items-center gap-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer"
      >
        <X className="w-4 h-4 shrink-0" />
        <span>EXIT DRONE</span>
      </button>

      {/* Center Reticle & Tilted Artificial Horizon */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center"
      >
        {/* Tilted horizon bars synced to live drone roll/pitch */}
        <div
          className="absolute flex items-center justify-between w-52 sm:w-72"
          style={{
            transform: `translateY(${pitchPx}px) rotate(${rollDeg}deg)`,
          }}
        >
          <span className="w-16 sm:w-20 h-[2px] bg-[#00ff66]/75" />
          <span className="w-16 sm:w-20 h-[2px] bg-[#00ff66]/75" />
        </div>

        {/* Center Crosshair */}
        <svg
          viewBox="0 0 120 120"
          className="w-28 h-28 sm:w-36 sm:h-36 drop-shadow-[0_0_6px_rgba(0,255,102,0.55)]"
        >
          <circle
            cx="60"
            cy="60"
            r="18"
            fill="none"
            stroke="#00ff66"
            strokeWidth="1.4"
            strokeOpacity="0.8"
          />
          <line x1="16" y1="60" x2="40" y2="60" stroke="#00ff66" strokeWidth="1.6" />
          <line x1="80" y1="60" x2="104" y2="60" stroke="#00ff66" strokeWidth="1.6" />
          <line x1="60" y1="18" x2="60" y2="40" stroke="#00ff66" strokeWidth="1.6" />
          <line x1="60" y1="80" x2="60" y2="102" stroke="#00ff66" strokeWidth="1.6" />
          <circle cx="60" cy="60" r="2.2" fill="#00ff66" />
        </svg>

        {/* Bottom-center label for slung RPG warhead */}
        <div className="absolute bottom-6 sm:bottom-9 px-2.5 py-0.5 rounded bg-black/72 border border-[#00ff66]/45 text-[10px] font-bold text-[#00ff66] tracking-widest">
          RPG-7 WARHEAD ARMED
        </div>
      </div>

      {/* Right Flank Climb/Descend Controls (ALT ▲ / ▼) */}
      <div className="pointer-events-auto absolute right-5 sm:right-8 bottom-[118px] sm:bottom-[132px] flex flex-col gap-2.5">
        <button
          type="button"
          data-testid="quad-drone-alt-up"
          aria-label="ALT UP"
          onPointerDown={(e) => {
            e.stopPropagation();
            onAltChange(1);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onAltChange(0);
          }}
          onPointerCancel={() => onAltChange(0)}
          onPointerLeave={() => onAltChange(0)}
          className="w-14 h-12 sm:w-16 sm:h-14 rounded-xl bg-black/78 hover:bg-[#063a1f]/90 border-2 border-[#00ff66]/80 text-[#00ff66] flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-90 touch-none cursor-pointer"
        >
          <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="text-[9px] sm:text-[10px] font-extrabold leading-none">ALT ▲</span>
        </button>

        <button
          type="button"
          data-testid="quad-drone-alt-down"
          aria-label="ALT DOWN"
          onPointerDown={(e) => {
            e.stopPropagation();
            onAltChange(-1);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onAltChange(0);
          }}
          onPointerCancel={() => onAltChange(0)}
          onPointerLeave={() => onAltChange(0)}
          className="w-14 h-12 sm:w-16 sm:h-14 rounded-xl bg-black/78 hover:bg-[#063a1f]/90 border-2 border-[#00ff66]/80 text-[#00ff66] flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-90 touch-none cursor-pointer"
        >
          <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="text-[9px] sm:text-[10px] font-extrabold leading-none">ALT ▼</span>
        </button>
      </div>

      {/* Bottom-Right Instant DETONATE Button */}
      <button
        type="button"
        data-testid="quad-drone-detonate-btn"
        onClick={onDetonate}
        aria-label="DETONATE"
        className="pointer-events-auto absolute bottom-5 sm:bottom-7 right-5 sm:right-8 w-24 h-20 sm:w-28 sm:h-22 rounded-2xl bg-[#b91c1c]/95 hover:bg-[#dc2626] border-2 border-amber-300 text-white flex flex-col items-center justify-center gap-1 shadow-[0_0_24px_rgba(239,68,68,0.6)] active:scale-90 transition-transform cursor-pointer"
      >
        <Flame className="w-6 h-6 sm:w-7 sm:h-7 text-amber-200" />
        <span className="text-[11px] sm:text-xs font-black tracking-wider">DETONATE</span>
      </button>
    </div>
  );
};
