// Ingestion : reçoit les sections découpées par scripts/ingest.ts, calcule leurs embeddings gte-small
// et remplace le contenu de la table documents. Réservé au rôle service_role.
// POST { "chunks": [{ "source": "projets.md", "title": "...", "content": "..." }] } -> { "indexed": 23 }

import { createClient } from "npm:@supabase/supabase-js@2";
import { embed } from "../_shared/embed.ts";
import { jwtRole } from "../_shared/jwt.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

type Chunk = { source: string; title: string; content: string };

function isChunk(c: unknown): c is Chunk {
  const o = c as Record<string, unknown>;
  return typeof o?.source === "string" && typeof o?.title === "string" && typeof o?.content === "string" &&
    o.content.length > 0 && o.content.length <= 4000;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST uniquement" }, 405);
  if (jwtRole(req.headers.get("authorization")) !== "service_role") {
    return json({ error: "Réservé à la clé service role" }, 403);
  }

  let chunks: unknown;
  try {
    chunks = (await req.json()).chunks;
  } catch {
    return json({ error: "JSON invalide" }, 400);
  }
  if (!Array.isArray(chunks) || chunks.length === 0 || chunks.length > 500 || !chunks.every(isChunk)) {
    return json({ error: "chunks doit être une liste de { source, title, content }" }, 400);
  }

  try {
    const rows = [];
    for (const c of chunks) rows.push({ ...c, embedding: await embed(c.content) });

    // On remplace tout, dans une seule transaction : la base reflète exactement les fichiers markdown.
    const { data, error } = await supabase.rpc("replace_documents", { rows });
    if (error) throw new Error(error.message);

    return json({ indexed: data });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
