import { deepStrictEqual as assertEquals } from "node:assert";
import {
  cleanAnswer,
  corsHeaders,
  GLOBAL_LIMIT,
  isRetryable,
  limitExceeded,
  normalizeLead,
  parseInput,
  parseOrigins,
  SESSION_LIMIT,
  withRetry,
} from "./lib.ts";

Deno.test("parseInput accepte une requête valide et nettoie les espaces", () => {
  assertEquals(parseInput('{"session_id":" abc-1 ","message":"  Bonjour  "}'), {
    ok: true,
    value: { sessionId: "abc-1", message: "Bonjour" },
  });
});

Deno.test("parseInput refuse le JSON cassé, les types incorrects et les champs vides", () => {
  assertEquals(parseInput("{pas du json").ok, false);
  assertEquals(parseInput("[1,2]").ok, false);
  assertEquals(parseInput("null").ok, false);
  assertEquals(parseInput('{"session_id":1,"message":"x"}').ok, false);
  assertEquals(parseInput('{"session_id":"a","message":"   "}'), { ok: false, error: "Message vide" });
  assertEquals(parseInput('{"session_id":"","message":"x"}').ok, false);
  assertEquals(parseInput('{"session_id":"a b","message":"x"}').ok, false);
});

Deno.test("parseInput refuse un message de plus de 1 000 caractères", () => {
  assertEquals(parseInput(JSON.stringify({ session_id: "a", message: "x".repeat(1000) })).ok, true);
  assertEquals(parseInput(JSON.stringify({ session_id: "a", message: "x".repeat(1001) })).ok, false);
});

Deno.test("parseOrigins découpe la liste et retire les barres finales", () => {
  assertEquals(parseOrigins(" https://a.github.io/, https://fandresena.com ,,"), [
    "https://a.github.io",
    "https://fandresena.com",
  ]);
  assertEquals(parseOrigins(undefined), []);
});

Deno.test("corsHeaders ne renvoie que les origines autorisées", () => {
  const allowed = ["https://fandresena.com"];
  assertEquals(corsHeaders("https://fandresena.com", allowed)["Access-Control-Allow-Origin"], "https://fandresena.com");
  assertEquals(corsHeaders("https://evil.example", allowed)["Access-Control-Allow-Origin"], undefined);
  assertEquals(corsHeaders(null, allowed)["Access-Control-Allow-Origin"], undefined);
  assertEquals(corsHeaders("https://fandresena.com", allowed)["Vary"], "Origin");
});

Deno.test("limitExceeded applique la limite par session puis la limite globale", () => {
  assertEquals(limitExceeded({ session: SESSION_LIMIT - 1, global: GLOBAL_LIMIT - 1 }), null);
  assertEquals(typeof limitExceeded({ session: SESSION_LIMIT, global: 0 }), "string");
  assertEquals(typeof limitExceeded({ session: 0, global: GLOBAL_LIMIT }), "string");
});

Deno.test("isRetryable ne réessaie que sur 429 et 529", () => {
  assertEquals([200, 400, 429, 500, 529].map(isRetryable), [false, false, true, false, true]);
});

Deno.test("withRetry réessaie une seule fois après le délai", async () => {
  const statuses = [529, 529, 200];
  let calls = 0;
  const waits: number[] = [];
  const res = await withRetry(
    () => Promise.resolve(new Response(null, { status: statuses[calls++] })),
    (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  );
  assertEquals([res.status, calls, waits], [529, 2, [2000]]);
});

Deno.test("withRetry ne réessaie pas une réponse réussie", async () => {
  let calls = 0;
  const res = await withRetry(() => {
    calls++;
    return Promise.resolve(new Response("ok"));
  }, () => Promise.reject(new Error("ne doit pas attendre")));
  assertEquals([res.status, calls], [200, 1]);
});

Deno.test("cleanAnswer retire tirets cadratins et guillemets français", () => {
  assertEquals(cleanAnswer("Autelixo — un SaaS « WhatsApp » "), 'Autelixo, un SaaS "WhatsApp"');
});

Deno.test("normalizeLead valide nom, email et besoin", () => {
  assertEquals(normalizeLead({ name: " Ana ", email: "Ana@Test.fr", need: "Un agent" }), {
    name: "Ana",
    email: "ana@test.fr",
    need: "Un agent",
  });
  assertEquals(normalizeLead({ name: "Ana", email: "pas-un-email", need: "x" }), null);
  assertEquals(normalizeLead({ name: "", email: "a@b.fr", need: "x" }), null);
});
