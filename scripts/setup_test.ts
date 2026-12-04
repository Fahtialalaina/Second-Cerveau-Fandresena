import { deepStrictEqual as assertEquals } from "node:assert";
import { generateSecrets, mergeEnv, parseEnv, signJwt } from "./setup.ts";
import { jwtRole } from "../supabase/functions/_shared/jwt.ts";

Deno.test("signJwt produit un HS256 vérifiable avec le secret", async () => {
  const token = await signJwt({ role: "anon" }, "secret-de-test");
  const [header, payload, signature] = token.split(".");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode("secret-de-test"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const sig = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  assertEquals(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(`${header}.${payload}`)), true);
  assertEquals(jwtRole(`Bearer ${token}`), "anon");
});

Deno.test("jwtRole refuse les en-têtes absents ou mal formés", () => {
  assertEquals(jwtRole(null), null);
  assertEquals(jwtRole("Bearer pas-un-jwt"), null);
  assertEquals(jwtRole("Basic abc.def.ghi"), null);
});

Deno.test("mergeEnv garde les valeurs remplies, complète les vides et conserve les variables inconnues", () => {
  const template = "# commentaire\nA=\nB=defaut\nC=\n";
  const merged = mergeEnv(template, { A: "garde", OLD: "x", VIDE: "" }, { C: "genere" });
  assertEquals(merged, "# commentaire\nA=garde\nB=defaut\nC=genere\n\n# Autres variables conservées\nOLD=x\n");
  assertEquals(parseEnv(merged).C, "genere");
});

Deno.test("generateSecrets signe à nouveau les deux clés quand le secret JWT est nouveau", async () => {
  const fresh = await generateSecrets({ SUPABASE_ANON_KEY: "ancienne" });
  assertEquals(Object.keys(fresh).sort(), [
    "JWT_SECRET",
    "PG_META_CRYPTO_KEY",
    "POSTGRES_PASSWORD",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ]);
  assertEquals(jwtRole(`Bearer ${fresh.SUPABASE_SERVICE_ROLE_KEY}`), "service_role");

  const kept = await generateSecrets({ ...fresh });
  assertEquals(kept, {});
});
