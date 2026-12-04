// Embedding partagé entre l'ingestion et l'agent : un seul modèle, une seule dimension.
export const EMBEDDING_MODEL = "text-embedding-3-small"; // 1536 dimensions

export async function embed(texts: string[], apiKey: string): Promise<number[][]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
  });
  if (!res.ok) {
    throw new Error(`Embedding échoué (${res.status}) : ${await res.text()}`);
  }
  const json = await res.json() as { data: { index: number; embedding: number[] }[] };
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}
