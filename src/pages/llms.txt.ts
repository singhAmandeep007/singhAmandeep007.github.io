/** Serves /llms.txt: a plain-Markdown profile for language models and AI search. */
import type { APIRoute } from "astro";

import { buildLlmsText } from "@/lib/llms";

export const GET: APIRoute = async () =>
  new Response(await buildLlmsText({ full: false }), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
