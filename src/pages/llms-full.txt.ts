/** Serves /llms-full.txt: /llms.txt plus the full text of every case study. */
import type { APIRoute } from "astro";

import { buildLlmsText } from "@/lib/llms";

export const GET: APIRoute = async () =>
  new Response(await buildLlmsText({ full: true }), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
