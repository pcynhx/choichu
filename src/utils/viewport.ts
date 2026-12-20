let stageRotated = false;
let stageWidth = 960;
let stageHeight = 640;

export function setStageMetrics(rotated: boolean, width: number, height: number): void {
  stageRotated = rotated;
  stageWidth = Math.max(1, width);
  stageHeight = Math.max(1, height);
}

export function isStageRotated(): boolean {
  return stageRotated;
}

export function getStageSize(): { width: number; height: number } {
  return { width: stageWidth, height: stageHeight };
}

/**
 * Convert viewport clientX/clientY into an element's unrotated local CSS pixel coordinates.
 * Works accurately both normally and when the root stage is rotated 90deg clockwise.
 */
export function clientToElementLocal(
  el: HTMLElement,
  clientX: number,
  clientY: number
): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  if (!stageRotated) {
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }
  const localW = el.clientWidth || rect.height;
  const localH = el.clientHeight || rect.width;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const sdx = clientX - cx;
  const sdy = clientY - cy;
  return {
    x: localW / 2 + sdy,
    y: localH / 2 - sdx,
  };
}
