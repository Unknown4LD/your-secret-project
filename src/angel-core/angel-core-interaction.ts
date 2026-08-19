import { requestRipple } from "./angel-core-state";

export type PointerState = {
  /** smoothed, roughly -1..1 across the viewport */
  x: number;
  y: number;
};

/**
 * Pointer tracking with easing — the core leans toward the cursor and settles
 * back on its own. Clicks push a ripple into the water.
 */
export function createInteraction(canvas: HTMLCanvasElement) {
  const target = { x: 0, y: 0 };
  const smooth: PointerState = { x: 0, y: 0 };

  const toNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const m = Math.min(r.width, r.height);
    return {
      x: (e.clientX - r.left - r.width / 2) / m,
      y: -(e.clientY - r.top - r.height / 2) / m,
    };
  };

  const onMove = (e: PointerEvent) => {
    const p = toNdc(e);
    target.x = Math.max(-1, Math.min(1, p.x * 2.4));
    target.y = Math.max(-1, Math.min(1, p.y * 2.4));
  };

  const onLeave = () => {
    target.x = 0;
    target.y = 0;
  };

  const onDown = (e: PointerEvent) => {
    const p = toNdc(e);
    // ripple origin in the water's plane space, biased under the core
    requestRipple(p.x * 0.9, 0.0, 1);
  };

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerdown", onDown);

  return {
    pointer: smooth,
    /** call once per frame with dt in seconds */
    update(dt: number) {
      const k = 1 - Math.exp(-dt * 2.6);
      smooth.x += (target.x - smooth.x) * k;
      smooth.y += (target.y - smooth.y) * k;
    },
    dispose() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerdown", onDown);
    },
  };
}
