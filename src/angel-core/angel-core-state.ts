export type CoreState = "idle" | "listening" | "processing" | "speaking" | "error";

export type CoreProfile = {
  /** overall activity 0..1 */
  energy: number;
  /** internal turbulence 0..1 */
  turbulence: number;
  /** multiplicative colour tint applied to orb + reflection */
  tint: [number, number, number];
};

const PROFILES: Record<CoreState, CoreProfile> = {
  idle: { energy: 0.0, turbulence: 0.05, tint: [1.0, 1.0, 1.0] },
  listening: { energy: 0.35, turbulence: 0.2, tint: [0.85, 1.0, 1.15] },
  processing: { energy: 0.55, turbulence: 0.9, tint: [0.9, 0.9, 1.2] },
  speaking: { energy: 0.75, turbulence: 0.35, tint: [1.1, 0.92, 1.1] },
  error: { energy: 0.5, turbulence: 0.7, tint: [1.25, 0.6, 0.75] },
};

type Listener = (state: CoreState) => void;

let current: CoreState = "idle";
let amplitude = 0;
const listeners = new Set<Listener>();

/** Ripple requests are drained by the renderer. */
let pendingRipple: { x: number; y: number; strength: number } | null = null;

export function getCoreState(): CoreState {
  return current;
}

export function setCoreState(state: CoreState) {
  if (state === current) return;
  current = state;
  listeners.forEach((l) => l(state));
}

export function subscribeCoreState(l: Listener) {
  listeners.add(l);
  l(current);
  return () => listeners.delete(l);
}

/** value 0.0 (silence) .. 1.0 (max voice activity) */
export function setVoiceAmplitude(value: number) {
  amplitude = Math.min(1, Math.max(0, value));
}

export function getVoiceAmplitude() {
  return amplitude;
}

export function getProfile(state: CoreState = current): CoreProfile {
  return PROFILES[state];
}

export function requestRipple(x: number, y: number, strength = 1) {
  pendingRipple = { x, y, strength };
}

export function drainRipple() {
  const r = pendingRipple;
  pendingRipple = null;
  return r;
}

/** Exposed on window so the rest of Angel (voice, backend events) can drive the core. */
export function exposeCoreApi() {
  if (typeof window === "undefined") return () => {};
  const api = { setCoreState, getCoreState, setVoiceAmplitude, requestRipple };
  (window as unknown as { angelCore?: typeof api }).angelCore = api;
  return () => {
    delete (window as unknown as { angelCore?: typeof api }).angelCore;
  };
}
