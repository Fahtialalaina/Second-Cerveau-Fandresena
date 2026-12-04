// Embedding partagé entre l'ingestion et l'agent : un seul modèle, une seule dimension.
// gte-small tourne dans le runtime des Edge Functions Supabase : gratuit, sans clé API, sans appel externe.

// API du runtime (déclarée dans @supabase/functions-js/src/edge-runtime.d.ts), réduite à ce qui sert ici.
declare const Supabase: {
  ai: {
    Session: new (model: string) => {
      run(input: string, options: { mean_pool?: boolean; normalize?: boolean }): Promise<unknown>;
    };
  };
};

export const EMBEDDING_MODEL = "gte-small"; // 384 dimensions, 512 tokens max par texte
export const EMBEDDING_DIMENSIONS = 384;

const session = new Supabase.ai.Session(EMBEDDING_MODEL);

export async function embed(text: string): Promise<number[]> {
  // mean_pool + normalize : un vecteur unitaire, adapté à la distance cosinus de pgvector.
  const vector = await session.run(text, { mean_pool: true, normalize: true }) as number[];
  if (vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Embedding inattendu : ${vector.length} dimensions au lieu de ${EMBEDDING_DIMENSIONS}`);
  }
  return Array.from(vector);
}
