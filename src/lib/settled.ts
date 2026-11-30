/**
 * Waiting for the right moment to start decorative work (the 3D scene, the particle
 * background), so it never competes with loading and painting the page itself.
 *
 * @example
 *   await whenSettled();
 *   const { mountParticles } = await import("@/scripts/particles");
 */

/**
 * Resolves once the page has loaded, painted, and has a quiet moment. Starting WebGL or a
 * canvas animation any earlier makes the browser compile shaders and decode images while it
 * should be painting the page, which delays the first paint itself.
 */
export async function whenSettled(): Promise<void> {
  if (document.readyState !== "complete")
    await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await new Promise<void>((resolve) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 1000 });
    else setTimeout(resolve, 200);
  });
}
