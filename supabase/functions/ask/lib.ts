// Logique pure de l'agent : aucune entrée/sortie, testée par lib_test.ts.

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_SESSION_ID_LENGTH = 100;
export const SESSION_LIMIT = 30; // messages par session sur 24 h
export const GLOBAL_LIMIT = 300; // messages au total sur 1 h

export type Input = { sessionId: string; message: string };
export type Parsed = { ok: true; value: Input } | { ok: false; error: string };

/** Valide le corps brut d'une requête POST /ask. */
export function parseInput(raw: string): Parsed {
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { ok: false, error: "JSON invalide" };
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "Le corps doit être un objet JSON" };
  }
  const { session_id, message } = body as Record<string, unknown>;
  if (typeof session_id !== "string" || typeof message !== "string") {
    return { ok: false, error: "session_id et message requis" };
  }
  const sessionId = session_id.trim();
  if (!sessionId || sessionId.length > MAX_SESSION_ID_LENGTH || !/^[\w-]+$/.test(sessionId)) {
    return { ok: false, error: "session_id invalide (lettres, chiffres, - et _, 100 caractères max)" };
  }
  const text = message.trim();
  if (!text) return { ok: false, error: "Message vide" };
  if (text.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, error: `Message trop long (${MAX_MESSAGE_LENGTH} caractères max)` };
  }
  return { ok: true, value: { sessionId, message: text } };
}

/** Lit ALLOWED_ORIGINS : une liste d'origines séparées par des virgules. */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/** En-têtes CORS : l'origine n'est renvoyée que si elle fait partie de la liste. */
export function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

/** Décide si une nouvelle question dépasse les limites d'usage. Renvoie le message de refus, ou null. */
export function limitExceeded(counts: { session: number; global: number }): string | null {
  if (counts.session >= SESSION_LIMIT) {
    return "Merci pour cette conversation ! Vous avez atteint la limite de messages pour aujourd'hui. " +
      "Pour aller plus loin, écrivez directement à contact@fandresena.com.";
  }
  if (counts.global >= GLOBAL_LIMIT) {
    return "L'assistant reçoit beaucoup de questions en ce moment. " +
      "Merci de réessayer dans une heure, ou d'écrire à contact@fandresena.com.";
  }
  return null;
}

/** 429 (trop de requêtes) et 529 (API surchargée) valent un nouvel essai. */
export function isRetryable(status: number): boolean {
  return status === 429 || status === 529;
}

/** Appelle `request`, et réessaie une seule fois après `delayMs` si le statut le justifie. */
export async function withRetry(
  request: () => Promise<Response>,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  delayMs = 2000,
): Promise<Response> {
  const first = await request();
  if (!isRetryable(first.status)) return first;
  await first.body?.cancel();
  await wait(delayMs);
  return await request();
}

/** Retire la typographie interdite dans les réponses : tiret cadratin et guillemets français. */
export function cleanAnswer(text: string): string {
  return text
    .replace(/\s*—\s*/g, ", ")
    .replace(/«\s*/g, '"')
    .replace(/\s*»/g, '"')
    .trim();
}

export type Lead = { name: string; email: string; need: string };

/** Nettoie et valide les informations d'un prospect. Renvoie null si elles sont incomplètes. */
export function normalizeLead(input: Record<string, unknown>): Lead | null {
  const lead = {
    name: String(input.name ?? "").trim().slice(0, 200),
    email: String(input.email ?? "").trim().toLowerCase().slice(0, 200),
    need: String(input.need ?? "").trim().slice(0, 2000),
  };
  if (!lead.name || !lead.need || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return null;
  return lead;
}
