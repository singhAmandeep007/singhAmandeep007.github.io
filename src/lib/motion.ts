/**
 * Shared motion preference. The head script sets `<html data-motion>` from localStorage or
 * the OS reduced-motion setting; the theme panel flips it. Animated components read it here
 * and subscribe to changes so they can pause or resume without a reload.
 *
 * @example
 *   if (isMotionOn()) start();
 *   onMotionChange((on) => (on ? start() : stop()));
 */

const EVENT = "motionchange";

/** True when animations should run. */
export function isMotionOn(): boolean {
  return document.documentElement.dataset.motion !== "off";
}

/** Sets the preference, remembers it, and notifies subscribers. */
export function setMotion(on: boolean): void {
  document.documentElement.dataset.motion = on ? "on" : "off";
  try {
    localStorage.setItem("motion", on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new CustomEvent<boolean>(EVENT, { detail: on }));
}

/** Calls `listener` whenever the preference changes. Returns an unsubscribe function. */
export function onMotionChange(listener: (on: boolean) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<boolean>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
