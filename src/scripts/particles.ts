/**
 * Particle background, ported from v1's tsparticles setup: stars drifting right, plus a
 * second group of faint tech logos drifting a little faster. Colours follow the theme.
 *
 * @example
 *   const instance = await mountParticles(document.querySelector("[data-particles]")!);
 *   instance?.setMotion(false); // freeze in place
 */
import { tsParticles, type Container, type ISourceOptions } from "@tsparticles/engine";
import { loadBasic } from "@tsparticles/basic";
import { loadImageShape } from "@tsparticles/shape-image";

import { backgroundLogoFiles } from "@/data/techLogos";
import { isMotionOn } from "@/lib/motion";

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

function buildOptions(moving: boolean): ISourceOptions {
  const styles = getComputedStyle(document.documentElement);
  const text = styles.getPropertyValue("--text").trim() || "#eceae3";
  const small = window.matchMedia("(max-width: 720px)").matches;

  return {
    fullScreen: { enable: false },
    detectRetina: true,
    fpsLimit: 60,
    particles: {
      number: { value: small ? 70 : 160, density: { enable: true } },
      color: { value: text },
      shape: { type: "circle" },
      opacity: { value: { min: 0.08, max: 0.45 } },
      size: { value: { min: 0.5, max: 1.4 } },
      move: { enable: moving, speed: 1.4, direction: "right", straight: true, outModes: "out" },
      groups: {
        logos: {
          number: { value: small ? 10 : 24 },
          shape: {
            type: "image",
            options: {
              image: backgroundLogoFiles.map((file) => ({ src: `/logos/${file}.svg`, width: 64, height: 64 })),
            },
          },
          opacity: { value: { min: 0.08, max: 0.26 } },
          size: { value: { min: 4, max: 7 } },
          move: { enable: moving, speed: 2.4, direction: "right", straight: true, outModes: "out" },
        },
      },
    },
  } as ISourceOptions;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

let enginePromise: Promise<void> | null = null;

/** Mounts the background into `host`. Re-renders on theme changes. */
export async function mountParticles(host: HTMLElement) {
  enginePromise ??= Promise.all([loadBasic(tsParticles), loadImageShape(tsParticles as never)]).then(() => undefined);
  await enginePromise;

  let container: Container | undefined;
  const load = async () => {
    container?.destroy();
    container = await tsParticles.load({ element: host, options: buildOptions(isMotionOn()) });
  };
  await load();

  // Theme colours are read once per load, so reload when the theme changes.
  new MutationObserver(() => void load()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  return {
    /** Reloads with movement on or off (the flag is read from <html data-motion>). */
    setMotion: (_on: boolean) => void load(),
  };
}
