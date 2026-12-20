export interface VirtualCursorSnapshot {
  active: boolean;
  x: number;
  y: number;
}

const state: VirtualCursorSnapshot = {
  active: false,
  x: 0,
  y: 0,
};

export function setVirtualCursorState(active: boolean, x: number, y: number): void {
  state.active = active;
  state.x = x;
  state.y = y;
}

export function isVirtualCursorActive(): boolean {
  return state.active;
}

export function getVirtualCursorCoords(): { x: number; y: number } | null {
  if (!state.active) return null;
  return { x: state.x, y: state.y };
}

export function isMouseOrPenPointer(pointerType?: string): boolean {
  return pointerType === 'mouse' || pointerType === 'pen';
}

export function resolvePointerClientCoords(
  pointerType: string | undefined,
  rawClientX: number,
  rawClientY: number
): { clientX: number; clientY: number } {
  if (state.active && isMouseOrPenPointer(pointerType)) {
    return { clientX: state.x, clientY: state.y };
  }
  return { clientX: rawClientX, clientY: rawClientY };
}
