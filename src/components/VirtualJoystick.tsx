import React, { useEffect, useRef, useState } from 'react';
import { useLineBoilFrame } from '../utils/lineBoil';
import { clientToElementLocal } from '../utils/viewport';

interface VirtualJoystickProps {
  onChange: (vec: { x: number; y: number }) => void;
  onRelease?: (vec: { x: number; y: number }) => void;
  mode?: 'move' | 'aim';
  ariaLabel?: string;
  size?: number;
}

const BASE_RING_PATHS = [
  'M 50 4 C 76 3, 97 23, 96 50 C 95 77, 77 97, 50 96 C 23 95, 4 76, 4 50 C 4 24, 24 5, 50 4 Z',
  'M 49 6 C 78 2, 95 25, 94 51 C 97 75, 74 96, 48 94 C 22 97, 6 73, 5 49 C 2 22, 26 4, 49 6 Z',
  'M 52 5 C 75 5, 96 22, 97 49 C 94 78, 76 94, 51 97 C 24 94, 3 78, 6 51 C 5 25, 23 2, 52 5 Z',
];

const KNOB_RING_PATHS = [
  'M 22 3 C 34 2, 42 11, 41 22 C 42 33, 33 42, 22 41 C 11 42, 3 33, 3 22 C 3 11, 11 3, 22 3 Z',
  'M 21 4 C 35 1, 40 12, 42 23 C 40 34, 32 40, 21 42 C 10 40, 2 32, 4 21 C 2 10, 12 2, 21 4 Z',
  'M 23 2 C 33 4, 43 10, 40 21 C 43 32, 34 43, 23 40 C 12 43, 4 34, 2 23 C 4 12, 10 4, 23 2 Z',
];

/**
 * Monochrome hand-drawn virtual joystick for mobile mode steering (and aim/shoot in hardcore split mode).
 */
export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onChange,
  onRelease,
  mode = 'move',
  ariaLabel = 'cần điều khiển di chuyển',
  size = 124,
}) => {
  const boilFrame = useLineBoilFrame();
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const lastVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const maxRadius = size * 0.34;
  const isAim = mode === 'aim';

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const local = clientToElementLocal(el, clientX, clientY);
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    let dx = local.x - cx;
    let dy = local.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    const vec = {
      x: maxRadius > 0 ? dx / maxRadius : 0,
      y: maxRadius > 0 ? dy / maxRadius : 0,
    };
    lastVecRef.current = vec;
    setKnobOffset({ x: dx, y: dy });
    onChange(vec);
  };

  const resetStick = (triggerRelease: boolean) => {
    const finalVec = lastVecRef.current;
    pointerIdRef.current = null;
    lastVecRef.current = { x: 0, y: 0 };
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onChange({ x: 0, y: 0 });
    if (triggerRelease && onRelease && Math.hypot(finalVec.x, finalVec.y) > 0.12) {
      onRelease(finalVec);
    }
  };

  useEffect(() => {
    const handleBlur = () => {
      if (pointerIdRef.current !== null) {
        resetStick(false);
      }
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      onChange({ x: 0, y: 0 });
    };
  }, [onChange]);

  const knobSize = Math.round(size * 0.44);

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pointerIdRef.current = e.pointerId;
        setActive(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        resetStick(true);
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        resetStick(false);
      }}
      onLostPointerCapture={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        resetStick(false);
      }}
      style={{ width: size, height: size, touchAction: 'none' }}
      className="fixed bottom-6 left-6 z-30 flex items-center justify-center select-none cursor-grab active:cursor-grabbing"
    >
      {/* Hand-drawn outer ring */}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
      >
        <path
          d={BASE_RING_PATHS[boilFrame]}
          fill={isAim ? 'rgba(42, 6, 10, 0.88)' : 'rgba(255, 254, 248, 0.78)'}
          stroke={isAim ? '#ff2a3a' : '#261810'}
          strokeWidth={isAim ? '3' : '2.4'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="50" r="3" fill={isAim ? 'rgba(255, 42, 58, 0.55)' : 'rgba(38, 24, 16, 0.25)'} />
        <line x1="50" y1="12" x2="50" y2="18" stroke={isAim ? 'rgba(255, 42, 58, 0.75)' : 'rgba(38, 24, 16, 0.35)'} strokeWidth="2" strokeLinecap="round" />
        <line x1="50" y1="82" x2="50" y2="88" stroke={isAim ? 'rgba(255, 42, 58, 0.75)' : 'rgba(38, 24, 16, 0.35)'} strokeWidth="2" strokeLinecap="round" />
        <line x1="12" y1="50" x2="18" y2="50" stroke={isAim ? 'rgba(255, 42, 58, 0.75)' : 'rgba(38, 24, 16, 0.35)'} strokeWidth="2" strokeLinecap="round" />
        <line x1="82" y1="50" x2="88" y2="50" stroke={isAim ? 'rgba(255, 42, 58, 0.75)' : 'rgba(38, 24, 16, 0.35)'} strokeWidth="2" strokeLinecap="round" />
      </svg>

      {/* Hand-drawn inner draggable knob */}
      <div
        style={{
          width: knobSize,
          height: knobSize,
          transform: `translate3d(${knobOffset.x.toFixed(1)}px, ${knobOffset.y.toFixed(1)}px, 0) scale(${active ? 0.94 : 1})`,
          transition: active ? 'none' : 'transform 140ms ease-out',
        }}
        className="relative pointer-events-none"
      >
        <svg viewBox="0 0 44 44" aria-hidden="true" className="w-full h-full overflow-visible">
          <circle cx="24" cy="24.5" r="18" fill={isAim ? 'rgba(255, 28, 44, 0.38)' : 'rgba(38, 24, 16, 0.22)'} />
          <path
            d={KNOB_RING_PATHS[boilFrame]}
            fill={isAim ? (active ? '#ff2a3a' : '#2a060a') : active ? '#261810' : '#fffef8'}
            stroke={isAim ? '#ff2a3a' : '#261810'}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="22" r="4" fill={isAim ? (active ? '#fff2f2' : '#ff2a3a') : active ? '#fffef8' : '#261810'} />
        </svg>
      </div>
    </div>
  );
};
