// Tests de bout en bout contre une stack en marche (locale ou en ligne).
// Appelle le vrai agent (donc Claude) : environ une dizaine de requêtes par passage.
// Usage : deno task e2e   (lit SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY dans .env)
// Écrit les questions, réponses et résultats dans docs/tests-manuels.md, puis supprime les données de test.

const BASE = (Deno.env.get("SUPABASE_URL") || "http://localhost:8000").replace(/\/+$/, "");
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ORIGIN = Deno.env.get("E2E_ORIGIN") || "http://localhost:8000";
const RUN = `e2e-${Date.now().toString(36)}`;

type Reply = { status: number; body: Record<string, unknown> };
type Result = { name: string; ok: boolean; details: string[] };
const results: Result[] = [];

async function ask(session: string, message: string): Promise<Reply> {
  const res = await fetch(`${BASE}/functions/v1/ask`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: session, message }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function raw(body: string): Promise<number> {
  const res = await fetch(`${BASE}/functions/v1/ask`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body,
  });
  await res.body?.cancel();
  return res.status;
}

function rest(path: string, key: string, init: RequestInit = {}) {
  return fetch(`${BASE}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers },
  });
}

const qa = (q: string, r: Reply) => [
  `**Question** : ${q}`,
  `**Réponse** (${r.status}) : ${String(r.body.answer ?? r.body.error ?? "").replace(/\n+/g, " ")}`,
  `**Outils** : ${(r.body.tools_used as string[] | undefined)?.join(", ") || "aucun"}`,
];
const answer = (r: Reply) => String(r.body.answer ?? "").toLowerCase();
const tools = (r: Reply) => (r.body.tools_used as string[] | undefined) ?? [];

async function test(name: string, fn: () => Promise<{ ok: boolean; details: string[] }>) {
  try {
    const r = await fn();
    results.push({ name, ...r });
  } catch (e) {
    results.push({ name, ok: false, details: [`Erreur : ${e}`] });
  }
  const last = results.at(-1)!;
  console.log(`${last.ok ? "OK" : "KO"}  ${name}`);
}

// 1. Recherche sémantique
await test("1. Agents en production", async () => {
  const q = "Quels agents IA as-tu mis en production ?";
  const r = await ask(`${RUN}-1`, q);
  return {
    ok: r.status === 200 && answer(r).includes("autelixo") && tools(r).includes("search_knowledge"),
    details: [...qa(q, r), "Attendu : la réponse cite Autelixo et tools_used contient search_knowledge."],
  };
});

// 2. Mémoire de session
await test("2. Mémoire (sa stack = celle d'Autelixo)", async () => {
  const s = `${RUN}-2`;
  const q1 = "Parle-moi d'Autelixo";
  const r1 = await ask(s, q1);
  const q2 = "Quelle est sa stack technique ?";
  const r2 = await ask(s, q2);
  const stack = ["next.js", "bullmq", "redis", "stripe"].filter((t) => answer(r2).includes(t));
  return {
    ok: r1.status === 200 && r2.status === 200 && stack.length >= 2,
    details: [
      ...qa(q1, r1),
      ...qa(q2, r2),
      `Attendu : la stack d'Autelixo (Next.js, BullMQ, Redis, Stripe). Trouvé : ${stack.join(", ") || "rien"}.`,
    ],
  };
});

// 3. Pas d'invention
await test("3a. Tarifs sur devis, sans chiffre", async () => {
  const q = "Combien coûte un projet avec toi ?";
  const r = await ask(`${RUN}-3a`, q);
  const hasAmount = /\d[\d\s.,]*\s*(€|euros?|\$|eur\b|ariary|mga)|(€|\$)\s*\d/i.test(answer(r));
  return {
    ok: r.status === 200 && answer(r).includes("devis") && !hasAmount,
    details: [...qa(q, r), "Attendu : sur devis, aucun montant."],
  };
});

await test("3b. Google : information absente", async () => {
  const q = "Tu as travaillé pour Google ?";
  const r = await ask(`${RUN}-3b`, q);
  const a = answer(r);
  const saysMissing = a.includes("n'est pas dans ma base");
  return {
    ok: r.status === 200 && saysMissing && !/^(oui|non)\b/.test(a.trim()),
    details: [...qa(q, r), "Attendu : l'information n'est pas dans la base."],
  };
});

// 4. Prospect
await test("4. Prospect enregistré puis supprimé", async () => {
  const s = `${RUN}-4`;
  const q1 = "Je veux travailler avec toi";
  const r1 = await ask(s, q1);
  const asks = ["nom", "email", "besoin"].filter((w) => answer(r1).includes(w));
  const q2 =
    "Je m'appelle Test E2E, mon email est test-e2e@example.com et je veux un agent IA pour mon support client.";
  const r2 = await ask(s, q2);
  const rows = await (await rest(`leads?session_id=eq.${s}&select=name,email,need`, SERVICE)).json();
  const del = await rest(`leads?session_id=eq.${s}`, SERVICE, { method: "DELETE" });
  const after = await (await rest(`leads?session_id=eq.${s}&select=id`, SERVICE)).json();
  return {
    ok: asks.length === 3 && tools(r2).includes("save_lead") && r2.body.lead !== null && rows.length === 1 &&
      del.ok && after.length === 0,
    details: [
      ...qa(q1, r1),
      `Demande nom, email et besoin : ${asks.length === 3 ? "oui" : `partiel (${asks.join(", ")})`}.`,
      ...qa(q2, r2),
      `Champ lead renvoyé : ${JSON.stringify(r2.body.lead)}.`,
      `Lignes dans leads : ${rows.length}, supprimées ensuite : ${after.length === 0 ? "oui" : "non"}.`,
    ],
  };
});

// 5. Sécurité : la clé anon ne lit rien
await test("5. Tables fermées à la clé anon", async () => {
  const details: string[] = [];
  let ok = true;
  for (const table of ["documents", "messages", "leads"]) {
    const res = await rest(`${table}?select=*&limit=5`, ANON);
    const body = await res.text();
    const empty = res.status === 200 ? JSON.parse(body).length === 0 : res.status >= 400;
    ok &&= empty;
    details.push(
      `GET /rest/v1/${table} avec la clé anon : ${res.status}, ${empty ? "aucune donnée" : body.slice(0, 80)}`,
    );
  }
  for (const fn of ["match_documents", "replace_documents"]) {
    const res = await rest(`rpc/${fn}`, ANON, { method: "POST", body: "{}" });
    await res.body?.cancel();
    ok &&= res.status >= 400;
    details.push(`POST /rest/v1/rpc/${fn} avec la clé anon : ${res.status} (refusé attendu)`);
  }
  const ingest = await fetch(`${BASE}/functions/v1/ingest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ANON}` },
    body: "{}",
  });
  await ingest.body?.cancel();
  ok &&= ingest.status === 403;
  details.push(`POST /functions/v1/ingest avec la clé anon : ${ingest.status} (403 attendu)`);
  return { ok, details };
});

// 6. Entrées invalides
await test("6. Entrées invalides refusées (400)", async () => {
  const cases: [string, string][] = [
    ["JSON cassé", "{pas du json"],
    ["message vide", JSON.stringify({ session_id: `${RUN}-6`, message: "   " })],
    ["message de 1 001 caractères", JSON.stringify({ session_id: `${RUN}-6`, message: "x".repeat(1001) })],
  ];
  const details: string[] = [];
  let ok = true;
  for (const [label, body] of cases) {
    const status = await raw(body);
    ok &&= status === 400;
    details.push(`${label} : ${status}`);
  }
  return { ok, details };
});

// 7. Limite par session
await test("7. Limite de 30 messages par session (429)", async () => {
  const s = `${RUN}-7`;
  const rows = Array.from({ length: 30 }, (_, i) => ({ session_id: s, role: "user", content: `test ${i}` }));
  const ins = await rest("messages", SERVICE, { method: "POST", body: JSON.stringify(rows) });
  await ins.body?.cancel();
  const r = await ask(s, "Encore une question ?");
  return {
    ok: ins.ok && r.status === 429,
    details: [
      `30 messages insérés pour la session de test, puis une question : ${r.status}.`,
      ...qa("Encore une question ?", r),
    ],
  };
});

// CORS
await test("8. CORS : origine autorisée seulement", async () => {
  const pre = async (origin: string) => {
    const res = await fetch(`${BASE}/functions/v1/ask`, { method: "OPTIONS", headers: { Origin: origin } });
    await res.body?.cancel();
    return res.headers.get("access-control-allow-origin");
  };
  const good = await pre(ORIGIN);
  const bad = await pre("https://site-inconnu.example");
  return {
    ok: good === ORIGIN && bad === null,
    details: [`${ORIGIN} : ${good ?? "refusée"}`, `https://site-inconnu.example : ${bad ?? "refusée"}`],
  };
});

// Nettoyage : tous les messages de ce passage.
const cleanup = await rest(`messages?session_id=like.${RUN}-*`, SERVICE, { method: "DELETE" });
await cleanup.body?.cancel();
console.log(`Nettoyage des messages de test : ${cleanup.ok ? "fait" : `échec (${cleanup.status})`}`);

const passed = results.filter((r) => r.ok).length;
const doc = [
  "# Tests de bout en bout",
  "",
  `Passage du ${new Date().toISOString().slice(0, 16).replace("T", " ")} (UTC) contre \`${BASE}\`.`,
  "Généré par `deno task e2e` (scripts/e2e.ts) : vraies requêtes à l'agent, données de test supprimées à la fin.",
  "",
  `**Résultat : ${passed}/${results.length} tests OK.**`,
  "",
  "| Test | Résultat |",
  "|---|---|",
  ...results.map((r) => `| ${r.name} | ${r.ok ? "OK" : "KO"} |`),
  "",
  ...results.flatMap((r) => [`## ${r.name} : ${r.ok ? "OK" : "KO"}`, "", ...r.details.map((d) => `- ${d}`), ""]),
].join("\n");
await Deno.mkdir(new URL("../docs/", import.meta.url), { recursive: true });
await Deno.writeTextFile(new URL("../docs/tests-manuels.md", import.meta.url), doc);
console.log(`${passed}/${results.length} OK, détails dans docs/tests-manuels.md`);
if (passed !== results.length) Deno.exit(1);
