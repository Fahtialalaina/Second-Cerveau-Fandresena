// Ingestion : découpe knowledge/*.md par section "##", calcule les embeddings, remplace le contenu en base.
// Usage : deno run --allow-read --allow-env --allow-net scripts/ingest.ts

import { createClient } from "npm:@supabase/supabase-js@2";
import { embed } from "../supabase/functions/_shared/embed.ts";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
};

const KNOWLEDGE_DIR = new URL("../knowledge/", import.meta.url);

type Chunk = { source: string; title: string; content: string };

export function splitSections(source: string, markdown: string): Chunk[] {
  const chunks: Chunk[] = [];
  let title = "";
  let lines: string[] = [];
  const flush = () => {
    const content = lines.join("\n").trim();
    if (title && content) chunks.push({ source, title, content: `${title}\n${content}` });
  };
  for (const line of markdown.split("\n")) {
    if (line.startsWith("## ")) {
      flush();
      title = line.slice(3).trim();
      lines = [];
    } else if (!line.startsWith("# ")) {
      lines.push(line);
    }
  }
  flush();
  return chunks;
}

if (import.meta.main) {
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const OPENAI_API_KEY = env("OPENAI_API_KEY");
  const chunks: Chunk[] = [];
  for await (const entry of Deno.readDir(KNOWLEDGE_DIR)) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue;
    const text = await Deno.readTextFile(new URL(entry.name, KNOWLEDGE_DIR));
    chunks.push(...splitSections(entry.name, text));
  }
  console.log(`${chunks.length} sections trouvées.`);

  const vectors = await embed(chunks.map((c) => c.content), OPENAI_API_KEY);

  // On remplace tout : la base reflète exactement les fichiers markdown.
  const { error: deleteError } = await supabase.from("documents").delete().gte("id", 0);
  if (deleteError) throw new Error(deleteError.message);

  const rows = chunks.map((c, i) => ({ ...c, embedding: vectors[i] }));
  const { error } = await supabase.from("documents").insert(rows);
  if (error) throw new Error(error.message);

  console.log(`${rows.length} sections indexées dans Supabase.`);
}
