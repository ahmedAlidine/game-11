import React, { useEffect, useRef, useState } from 'react';
import { JoystickInput } from '../types/controls';
import { evaluateJoystickDrag } from '../utils/joystickSprint';
import {
  getLiveClientToLogical,
  getLiveLogicalRectCenter,
  getLiveLogicalScaleFactor,
} from '../utils/landscapeOrientation';
import { safeSetPointerCapture } from '../utils/multiTouch';

interface MobileJoystickProps {
  onChange: (input: JoystickInput) => void;
  size?: number | string;
  onSprintLockChange?: (sprinting: boolean) => void;
  sprintCancelNonce?: number;
}

/**
 * 135x135 Glassmorphism Virtual Analog Joystick (Bottom-Left):
 * - Deadzone = 0.12
 * - Forward pull > 85% triggers sprint while held
 */
export const MobileJoystick: React.FC<MobileJoystickProps> = ({
  onChange,
  size = 'var(--joy-size)',
  onSprintLockChange,
  sprintCancelNonce = 0,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSprintRef = useRef(onSprintLockChange);
  onSprintRef.current = onSprintLockChange;

  const wasSprintActiveRef = useRef(false);

  const [baseOffset, setBaseOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [magnitude, setMagnitude] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [sprintActive, setSprintActive] = useState(false);

  const fallbackDiameter = typeof size === 'number' ? size : 135;

  useEffect(() => {
    if (sprintCancelNonce > 0 && wasSprintActiveRef.current) {
      wasSprintActiveRef.current = false;
      setSprintActive(false);
      onSprintRef.current?.(false);
    }
  }, [sprintCancelNonce]);

  useEffect(() => {
    const handleInterrupt = () => {
      if (activePointerIdRef.current !== null || wasSprintActiveRef.current) {
        activePointerIdRef.current = null;
        wasSprintActiveRef.current = false;
        setIsActive(false);
        setSprintActive(false);
        setBaseOffset({ x: 0, y: 0 });
        setKnobOffset({ x: 0, y: 0 });
        setMagnitude(0);
        onSprintRef.current?.(false);
        onChangeRef.current({
          x: 0,
          y: 0,
          active: false,
          sprint: false,
          sprintLocked: false,
        });
      }
    };
    const onVis = () => {
      if (document.hidden) handleInterrupt();
    };
    window.addEventListener('blur', handleInterrupt);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', handleInterrupt);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    const rect = pad ? pad.getBoundingClientRect() : null;
    const baseWidth =
      pad && pad.offsetWidth > 0
        ? pad.offsetWidth
        : rect
          ? Math.max(rect.width, rect.height)
          : fallbackDiameter;
    const scaleFactor =
      pad && rect && rect.width > 0 && rect.height > 0
        ? getLiveLogicalScaleFactor(rect, baseWidth)
        : 1;
    const pt = getLiveClientToLogical(clientX, clientY);
    const dx = (pt.x - originRef.current.x) / scaleFactor;
    const dy = (pt.y - originRef.current.y) / scaleFactor;

    const drag = evaluateJoystickDrag(
      dx,
      dy,
      baseWidth * 0.4,
      wasSprintActiveRef.current
    );

    setKnobOffset({ x: drag.visualX, y: drag.visualY });
    setMagnitude(drag.magnitude);

    if (drag.sprintActive !== wasSprintActiveRef.current) {
      wasSprintActiveRef.current = drag.sprintActive;
      setSprintActive(drag.sprintActive);
      onSprintRef.current?.(drag.sprintActive);
    }

    onChangeRef.current({
      x: drag.x,
      y: drag.y,
      active: true,
      sprint: drag.sprintActive,
      sprintLocked: false,
    });
  };

  const beginAtClient = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;

    const rect = pad.getBoundingClientRect();
    const baseWidth =
      pad.offsetWidth > 0
        ? pad.offsetWidth
        : Math.max(rect.width, rect.height) || fallbackDiameter;
    const scaleFactor = getLiveLogicalScaleFactor(rect, baseWidth);
    const restCenter = getLiveLogicalRectCenter(rect);
    const pt = getLiveClientToLogical(clientX, clientY);

    const maxShift = 18;
    const shiftX = Math.max(-maxShift, Math.min(maxShift, (pt.x - restCenter.x) / scaleFactor));
    const shiftY = Math.max(-maxShift, Math.min(maxShift, (pt.y - restCenter.y) / scaleFactor));

    originRef.current = {
      x: restCenter.x + shiftX * scaleFactor,
      y: restCenter.y + shiftY * scaleFactor,
    };

    setBaseOffset({ x: shiftX, y: shiftY });
    setKnobOffset({ x: 0, y: 0 });
    setMagnitude(0);
    setIsActive(true);
    onChangeRef.current({
      x: 0,
      y: 0,
      active: true,
      sprint: false,
      sprintLocked: false,
    });
  };

  const resetStick = () => {
    activePointerIdRef.current = null;
    setIsActive(false);
    if (wasSprintActiveRef.current) {
      wasSprintActiveRef.current = false;
      setSprintActive(false);
      onSprintRef.current?.(false);
    }
    setBaseOffset({ x: 0, y: 0 });
    setKnobOffset({ x: 0, y: 0 });
    setMagnitude(0);
    onChangeRef.current({
      x: 0,
      y: 0,
      active: false,
      sprint: false,
      sprintLocked: false,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = e.currentTarget;
    if (activePointerIdRef.current !== null) {
      try {
        if (el.hasPointerCapture(activePointerIdRef.current)) return;
      } catch {
        // Recover stale pointer ID
      }
    }
    activePointerIdRef.current = e.pointerId;
    safeSetPointerCapture(el, e.pointerId);
    beginAtClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  return (
    <div
      style={{ width: size, height: size }}
      className="pointer-events-none relative flex items-center justify-center"
    >

      {/* 135x135 Circular Glassmorphism Joystick Pad */}
      <div
        ref={padRef}
        role="application"
        data-testid="mobile-joystick-pad"
        aria-label="عصا التحكم بالحركة"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onLostPointerCapture={handlePointerUpOrCancel}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          width: size,
          height: size,
          transform: `translate3d(${baseOffset.x}px, ${baseOffset.y}px, 0)`,
          background: 'rgba(15, 23, 42, 0.72)',
          boxShadow:
            sprintActive
              ? '0 0 24px rgba(245, 158, 11, 0.45), inset 0 0 20px rgba(245, 158, 11, 0.16)'
              : isActive
                ? '0 0 18px rgba(249, 115, 22, 0.25), inset 0 0 18px rgba(255, 255, 255, 0.08)'
                : '0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
          transition: isActive
            ? 'border-color 120ms ease, box-shadow 120ms ease'
            : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms ease',
        }}
        className={`pointer-events-auto relative rounded-full touch-none select-none cursor-grab active:cursor-grabbing flex items-center justify-center ${
          sprintActive
            ? 'border-2 border-amber-400'
            : isActive
              ? 'border-2 border-orange-300/80'
              : 'border-[1.5px] border-white/25'
        }`}
      >
        {/* Subtle inner ring & 4-axis crosshair ticks matching tactical mockup */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-full border border-white/12"
        />
        <div aria-hidden="true" className="pointer-events-none absolute w-[1.5px] h-3.5 top-2.5 bg-white/45 rounded-full" />
        <div aria-hidden="true" className="pointer-events-none absolute w-[1.5px] h-3.5 bottom-2.5 bg-white/35 rounded-full" />
        <div aria-hidden="true" className="pointer-events-none absolute h-[1.5px] w-3.5 left-2.5 bg-white/35 rounded-full" />
        <div aria-hidden="true" className="pointer-events-none absolute h-[1.5px] w-3.5 right-2.5 bg-white/35 rounded-full" />

        {/* Subtle pull glow */}
        {isActive && magnitude > 0.05 && (
          <div
            aria-hidden="true"
            style={{
              opacity: Math.min(0.42, magnitude * 0.42),
              transform: `scale(${0.65 + magnitude * 0.35})`,
            }}
            className="pointer-events-none absolute inset-2 rounded-full bg-orange-400/20"
          />
        )}

        {/* 52x52 Glowing Orange Movable Thumb Knob */}
        <div
          aria-hidden="true"
          style={{
            width: 52,
            height: 52,
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0) scale(${
              isActive ? 1.06 : 1
            })`,
            background: 'radial-gradient(circle at 38% 32%, #fdba74 0%, #f97316 55%, #ea580c 100%)',
            boxShadow:
              sprintActive
                ? '0 0 22px rgba(249, 115, 22, 0.85), inset 0 2px 5px rgba(255, 255, 255, 0.65)'
                : isActive
                  ? '0 0 18px rgba(249, 115, 22, 0.65), inset 0 2px 4px rgba(255, 255, 255, 0.55)'
                  : '0 4px 16px rgba(249, 115, 22, 0.48), inset 0 2px 4px rgba(255, 255, 255, 0.55)',
            transition: isActive ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="pointer-events-none rounded-full border-2 border-amber-100/90 flex items-center justify-center"
        >
          <div className="w-6 h-6 rounded-full border border-white/35 bg-white/10" />
        </div>
      </div>
    </div>
  );
};
