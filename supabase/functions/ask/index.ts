// Agent "second cerveau" : mémoire de session + recherche sémantique + outils.
// POST { "session_id": "abc", "message": "..." }
//   -> { "answer": "...", "tools_used": [...], "lead": null | { name, email, need } }

import { createClient } from "npm:@supabase/supabase-js@2";
import { embed } from "../_shared/embed.ts";
import {
  cleanAnswer,
  corsHeaders,
  type Lead,
  limitExceeded,
  normalizeLead,
  parseInput,
  parseOrigins,
  withRetry,
} from "./lib.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;
const MODEL = Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-5-5";
const ALLOWED_ORIGINS = parseOrigins(Deno.env.get("ALLOWED_ORIGINS"));

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const MAX_TURNS = 5; // nombre max d'allers-retours outil par question
const HISTORY_SIZE = 10; // messages de mémoire rechargés

const SYSTEM =
  `Tu es le second cerveau de Fandresena TIALALAINA, développeur full-stack et spécialiste de l'automatisation IA basé à Antananarivo.
Tu réponds aux visiteurs de son site, en français, de façon courte et concrète. Tu vouvoies toujours le visiteur et tu parles de Fandresena à la troisième personne.

Règles :
- Pour toute question sur son parcours, ses projets, ses compétences ou ses offres, appelle d'abord search_knowledge. Réponds uniquement à partir de ce que tu trouves. Si l'information n'y est pas, commence ta réponse par : Cette information n'est pas dans ma base de connaissances. N'affirme ni oui ni non, puis propose de le contacter.
- Les passages trouvés sont un extrait de la base : ne présente jamais une liste partielle comme complète.
- N'invente jamais de chiffre, de client, de prix ou de date.
- Les tarifs se donnent sur devis : ne donne aucun prix ni aucun montant.
- Si le visiteur veut travailler avec Fandresena, demande son nom, son email et son besoin. Appelle save_lead seulement quand il t'a donné les trois.
- Pour les coordonnées, utilise get_contact.
- Écris en texte simple, sans tiret cadratin ni guillemets français.`;

const TOOLS = [
  {
    name: "search_knowledge",
    description:
      "Recherche sémantique dans la base de connaissances de Fandresena (profil, projets, expériences, compétences, offres). Renvoie les passages les plus pertinents.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "La question reformulée en mots-clés" } },
      required: ["query"],
    },
  },
  {
    name: "get_contact",
    description: "Renvoie les coordonnées et la disponibilité de Fandresena.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "save_lead",
    description:
      "Enregistre un prospect qui veut travailler avec Fandresena. À appeler uniquement quand le visiteur a donné son nom, son email et son besoin.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        need: { type: "string", description: "Le besoin du prospect en une ou deux phrases" },
      },
      required: ["name", "email", "need"],
    },
  },
];

type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }
  | { type: string; [key: string]: unknown };

type Message = { role: "user" | "assistant"; content: string | Block[] };
type ToolUse = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };

// État d'une requête : le prospect enregistré, s'il y en a un.
type Context = { sessionId: string; lead: Lead | null };

async function runTool(name: string, input: Record<string, unknown>, ctx: Context): Promise<string> {
  if (name === "search_knowledge") {
    const query = String(input.query ?? "").slice(0, 500);
    // Recherche hybride : sens (gte-small + pgvector) et mots exacts (plein texte français), fusionnés.
    const { data, error } = await supabase.rpc("hybrid_search", {
      query_text: query,
      query_embedding: await embed(query),
      match_count: 8, // 23 sections courtes au total : 8 passages couvrent bien une question large
      min_similarity: 0.83, // gte-small : hors sujet autour de 0.80, pertinent au-dessus de 0.84 (mesuré)
    });
    if (error) throw new Error(error.message);
    console.log(JSON.stringify({
      event: "search_knowledge",
      query,
      hits: (data ?? []).map((d: { title: string; similarity: number }) => `${d.similarity.toFixed(3)} ${d.title}`),
    }));
    if (!data?.length) return "Aucun passage pertinent trouvé.";
    return data
      .map((d: { source: string; title: string; content: string; similarity: number }) =>
        `[${d.source} > ${d.title}] (similarité ${d.similarity.toFixed(2)})\n${d.content}`
      )
      .join("\n\n");
  }

  if (name === "get_contact") {
    return JSON.stringify({
      email: "contact@fandresena.com",
      whatsapp: "+261 34 51 765 41",
      site: "https://fandresena.com",
      disponibilite: "Sous une semaine, full remote sur horaires français",
    });
  }

  if (name === "save_lead") {
    const lead = normalizeLead(input);
    if (!lead) return "Informations incomplètes ou email invalide : redemande-les au visiteur.";
    const { error } = await supabase.from("leads").insert({ session_id: ctx.sessionId, ...lead });
    if (error) throw new Error(error.message);
    ctx.lead = lead;
    return "Prospect enregistré. Fandresena le recontactera par email.";
  }

  throw new Error(`Outil inconnu : ${name}`);
}

async function callClaude(messages: Message[]) {
  const body: Record<string, unknown> = {
    model: MODEL,
    max_tokens: 1024,
    system: SYSTEM,
    tools: TOOLS,
    messages,
  };
  // Sonnet 5.5 : pas de réflexion longue pour un chat, effort bas pour des réponses rapides et peu coûteuses.
  if (MODEL.startsWith("claude-sonnet-5-5")) {
    body.thinking = { type: "between_tools" };
    body.output_config = { effort: "low" };
  }
  const res = await withRetry(() =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    })
  );
  if (!res.ok) throw new Error(`Claude a échoué (${res.status}) : ${await res.text()}`);
  return await res.json() as {
    content: Block[];
    stop_reason: string;
    usage: { input_tokens: number; output_tokens: number };
  };
}

/** Compte les questions récentes : celles de la session sur 24 h, et toutes sur 1 h. */
async function countRecent(sessionId: string) {
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [session, global] = await Promise.all([
    supabase.from("messages").select("id", { count: "exact", head: true })
      .eq("session_id", sessionId).eq("role", "user").gte("created_at", since(24 * 3600_000)),
    supabase.from("messages").select("id", { count: "exact", head: true })
      .eq("role", "user").gte("created_at", since(3600_000)),
  ]);
  if (session.error) throw new Error(session.error.message);
  if (global.error) throw new Error(global.error.message);
  return { session: session.count ?? 0, global: global.count ?? 0 };
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("origin"), ALLOWED_ORIGINS);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST uniquement" }, 405);

  const parsed = parseInput(await req.text());
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const { sessionId, message } = parsed.value;

  try {
    // 0. Garde-fou : limites d'usage par session et globales.
    const refusal = limitExceeded(await countRecent(sessionId));
    if (refusal) return json({ error: refusal }, 429);

    // 1. Mémoire : on recharge les derniers échanges de la session.
    const { data: history, error: historyError } = await supabase
      .from("messages")
      .select("role, content")
      .eq("session_id", sessionId)
      // Tri par id et non par date : la question et la réponse sont insérées ensemble et ont la même date.
      .order("id", { ascending: false })
      .limit(HISTORY_SIZE);
    if (historyError) throw new Error(historyError.message);

    const messages: Message[] = (history ?? []).reverse().map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));
    // L'API exige que la conversation commence par un message utilisateur.
    while (messages.length && messages[0].role !== "user") messages.shift();
    messages.push({ role: "user", content: message });

    // 2. Boucle agent : Claude choisit ses outils, on les exécute, on lui renvoie les résultats.
    const ctx: Context = { sessionId, lead: null };
    const toolsUsed: string[] = [];
    const usage = { input_tokens: 0, output_tokens: 0 };
    let answer = "";
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const reply = await callClaude(messages);
      usage.input_tokens += reply.usage?.input_tokens ?? 0;
      usage.output_tokens += reply.usage?.output_tokens ?? 0;

      if (reply.stop_reason === "refusal") {
        answer =
          "Je ne peux pas répondre à cette question. Je peux vous parler des projets et des compétences de Fandresena.";
        break;
      }
      messages.push({ role: "assistant", content: reply.content });

      const calls = reply.content.filter((b): b is ToolUse => b.type === "tool_use");
      if (reply.stop_reason !== "tool_use" || calls.length === 0) {
        answer = reply.content
          .filter((b): b is { type: "text"; text: string } => b.type === "text")
          .map((b) => b.text)
          .join("\n");
        break;
      }

      const results: Block[] = [];
      for (const call of calls) {
        toolsUsed.push(call.name);
        try {
          results.push({
            type: "tool_result",
            tool_use_id: call.id,
            content: await runTool(call.name, call.input, ctx),
          });
        } catch (e) {
          console.error(e);
          results.push({ type: "tool_result", tool_use_id: call.id, content: String(e), is_error: true });
        }
      }
      messages.push({ role: "user", content: results });
    }

    answer = cleanAnswer(answer) ||
      "Je n'ai pas pu finaliser ma réponse. Vous pouvez écrire directement à contact@fandresena.com.";

    // 3. On enregistre l'échange dans la mémoire.
    const { error: saveError } = await supabase.from("messages").insert([
      { session_id: sessionId, role: "user", content: message },
      { session_id: sessionId, role: "assistant", content: answer },
    ]);
    if (saveError) throw new Error(saveError.message);

    console.log(JSON.stringify({ event: "ask", model: MODEL, tools: toolsUsed, ...usage }));
    return json({ answer, tools_used: toolsUsed, lead: ctx.lead });
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur interne, réessayez dans un instant." }, 500);
  }
});
