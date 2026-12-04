// Agent "second cerveau" : mémoire de session + recherche sémantique + outils.
// POST { "session_id": "abc", "message": "..." } -> { "answer": "...", "tools_used": [...] }

import { createClient } from "npm:@supabase/supabase-js@2";
import { embed } from "../_shared/embed.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY")!;
const MODEL = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-4-5";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? "*";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_TURNS = 5; // nombre max d'allers-retours outil par question
const HISTORY_SIZE = 10; // messages de mémoire rechargés
const MAX_MESSAGE_LENGTH = 1000;

const SYSTEM =
  `Tu es le second cerveau de Fandresena TIALALAINA, développeur full-stack et spécialiste de l'automatisation IA basé à Antananarivo.
Tu réponds aux visiteurs de son site, en français, de façon courte et concrète.

Règles :
- Pour toute question sur son parcours, ses projets, ses compétences ou ses offres, appelle d'abord search_knowledge. Réponds uniquement à partir de ce que tu trouves. Si l'information n'y est pas, dis-le simplement et propose de le contacter.
- N'invente jamais de chiffre, de client, de prix ou de date.
- Les tarifs se donnent sur devis : ne donne pas de prix.
- Si le visiteur veut travailler avec Fandresena, demande son nom, son email et son besoin. Appelle save_lead seulement quand il t'a donné les trois.
- Pour les coordonnées, utilise get_contact.`;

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
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

type Message = { role: "user" | "assistant"; content: string | Block[] };

async function runTool(name: string, input: Record<string, unknown>, sessionId: string): Promise<string> {
  if (name === "search_knowledge") {
    const query = String(input.query ?? "").slice(0, 500);
    const [vector] = await embed([query], OPENAI_API_KEY);
    const { data, error } = await supabase.rpc("match_documents", {
      query_embedding: vector,
      match_count: 5,
      min_similarity: 0.3,
    });
    if (error) throw new Error(error.message);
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
    const lead = {
      name: String(input.name ?? "").trim().slice(0, 200),
      email: String(input.email ?? "").trim().slice(0, 200),
      need: String(input.need ?? "").trim().slice(0, 2000),
    };
    if (!lead.name || !lead.need || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
      return "Informations incomplètes ou email invalide : redemande-les au visiteur.";
    }
    const { error } = await supabase.from("leads").insert({ session_id: sessionId, ...lead });
    if (error) throw new Error(error.message);
    return "Prospect enregistré. Fandresena le recontactera par email.";
  }

  throw new Error(`Outil inconnu : ${name}`);
}

async function callClaude(messages: Message[]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 1024, system: SYSTEM, tools: TOOLS, messages }),
  });
  if (!res.ok) throw new Error(`Claude a échoué (${res.status}) : ${await res.text()}`);
  return await res.json() as { content: Block[]; stop_reason: string };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST uniquement" }, 405);

  let sessionId: string, message: string;
  try {
    const body = await req.json();
    sessionId = String(body.session_id ?? "").slice(0, 100);
    message = String(body.message ?? "").trim();
  } catch {
    return json({ error: "JSON invalide" }, 400);
  }
  if (!sessionId || !message) return json({ error: "session_id et message requis" }, 400);
  if (message.length > MAX_MESSAGE_LENGTH) return json({ error: "Message trop long" }, 400);

  try {
    // 1. Mémoire : on recharge les derniers échanges de la session.
    const { data: history, error: historyError } = await supabase
      .from("messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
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
    const toolsUsed: string[] = [];
    let answer = "";
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const reply = await callClaude(messages);
      messages.push({ role: "assistant", content: reply.content });

      const calls = reply.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
      if (reply.stop_reason !== "tool_use" || calls.length === 0) {
        answer = reply.content
          .filter((b): b is Extract<Block, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        break;
      }

      const results: Block[] = [];
      for (const call of calls) {
        toolsUsed.push(call.name);
        try {
          results.push({
            type: "tool_result",
            tool_use_id: call.id,
            content: await runTool(call.name, call.input, sessionId),
          });
        } catch (e) {
          results.push({ type: "tool_result", tool_use_id: call.id, content: String(e), is_error: true });
        }
      }
      messages.push({ role: "user", content: results });
    }

    if (!answer) {
      answer = "Je n'ai pas pu finaliser ma réponse. Vous pouvez écrire directement à contact@fandresena.com.";
    }

    // 3. On enregistre l'échange dans la mémoire.
    const { error: saveError } = await supabase.from("messages").insert([
      { session_id: sessionId, role: "user", content: message },
      { session_id: sessionId, role: "assistant", content: answer },
    ]);
    if (saveError) throw new Error(saveError.message);

    return json({ answer, tools_used: toolsUsed });
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur interne, réessayez dans un instant." }, 500);
  }
});
