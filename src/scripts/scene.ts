/**
 * Starts the glyph scene on the current page, if the page has one. The layout (Base.astro)
 * puts the canvas and the compiled scene in the page; this finds both, loads the runtime
 * once the page has loaded and painted, and keeps it in step with the look and Animations
 * settings. If the scene cannot start, the page simply has no scene.
 *
 * @example
 *   const field = await startScene({ anchor: document.querySelector("[data-scene-anchor]") });
 *   field?.next();
 */
import { getHeroStyle, onHeroStyleChange } from "@/lib/heroStyle";
import { isMotionOn, onMotionChange } from "@/lib/motion";
import { whenSettled } from "@/lib/settled";
import type { CompiledScene } from "@/lib/shapes/compile";
import type { SignalField, SignalFieldOptions } from "@/scripts/signal-field";

/**
 * Mounts the scene and resolves with its handle, or with null when the page has no scene
 * or WebGL2 is unavailable (the page then simply has no scene).
 *
 * @example const field = await startScene({ onShape: (shape) => (label.textContent = shape.label) });
 */
export async function startScene(
  options: Pick<SignalFieldOptions, "anchor" | "stage" | "onShape"> = {}
): Promise<SignalField | null> {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-signal-field]");
  const data = document.querySelector("[data-scene]")?.textContent;
  if (!canvas || !data) return null;
  await whenSettled();
  try {
    const scene = JSON.parse(data) as CompiledScene;
    const { mountSignalField } = await import("@/scripts/signal-field");
    const field = await mountSignalField(canvas, { ...options, scene, motion: isMotionOn(), style: getHeroStyle() });
    if (!field) return null;
    document.documentElement.classList.add("field-ready");
    onHeroStyleChange((style) => field.setStyle(style));
    onMotionChange((on) => field.setMotion(on));
    return field;
  } catch (error) {
    console.warn("3D scene disabled:", error);
    return null;
  }
}
