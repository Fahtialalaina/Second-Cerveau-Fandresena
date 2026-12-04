// Ingestion : découpe knowledge/*.md par section "##" et envoie les sections à l'Edge Function "ingest",
// qui calcule les embeddings (gte-small) et remplace le contenu de la table documents.
// Usage : deno task ingest   (lit SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans .env)

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
};

const KNOWLEDGE_DIR = new URL("../knowledge/", import.meta.url);

export type Chunk = { source: string; title: string; content: string };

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
  const url = Deno.env.get("SUPABASE_URL") || "http://localhost:8000";
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const chunks: Chunk[] = [];
  for await (const entry of Deno.readDir(KNOWLEDGE_DIR)) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue;
    const text = await Deno.readTextFile(new URL(entry.name, KNOWLEDGE_DIR));
    chunks.push(...splitSections(entry.name, text));
  }
  chunks.sort((a, b) => a.source.localeCompare(b.source));
  console.log(`${chunks.length} sections trouvées, envoi à ${url}/functions/v1/ingest`);

  // Les embeddings gte-small se calculent dans l'Edge Function "ingest" (runtime Supabase).
  const res = await fetch(`${url}/functions/v1/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
    body: JSON.stringify({ chunks }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Ingestion échouée (${res.status}) : ${body}`);
  console.log(`${JSON.parse(body).indexed} sections indexées dans Supabase.`);
}
