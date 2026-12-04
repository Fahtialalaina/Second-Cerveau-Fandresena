// Prépare .env pour la stack Docker : copie .env.example, garde les valeurs déjà remplies
// et génère les secrets locaux (mot de passe Postgres, secret JWT, clés anon et service role).
// Usage : deno task setup   (n'affiche aucun secret)

const TEN_YEARS = 10 * 365 * 24 * 3600;

function base64url(bytes: Uint8Array | string): string {
  const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  return btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomSecret(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Signe un JWT HS256, le format des clés anon et service role de Supabase. */
export async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${base64url(new Uint8Array(signature))}`;
}

export function parseEnv(text: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

/** Remplit le modèle : valeur existante non vide, sinon valeur générée, sinon valeur par défaut du modèle. */
export function mergeEnv(template: string, existing: Record<string, string>, generated: Record<string, string>) {
  const known = new Set<string>();
  const lines = template.split("\n").map((line) => {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) return line;
    known.add(m[1]);
    return `${m[1]}=${existing[m[1]] || generated[m[1]] || m[2]}`;
  });
  const extra = Object.entries(existing).filter(([k, v]) => !known.has(k) && v);
  if (extra.length) lines.push("# Autres variables conservées", ...extra.map(([k, v]) => `${k}=${v}`), "");
  return lines.join("\n");
}

/** Secrets à générer. Si le secret JWT change, les deux clés sont signées à nouveau. */
export async function generateSecrets(existing: Record<string, string>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const jwtSecret = existing.JWT_SECRET || randomSecret(40);
  const rotate = !existing.JWT_SECRET;
  if (rotate) out.JWT_SECRET = jwtSecret;
  if (!existing.POSTGRES_PASSWORD) out.POSTGRES_PASSWORD = randomSecret(24).replace(/[-_]/g, "x");
  if (!existing.PG_META_CRYPTO_KEY) out.PG_META_CRYPTO_KEY = randomSecret(32);
  const iat = Math.floor(Date.now() / 1000);
  for (const [name, role] of [["SUPABASE_ANON_KEY", "anon"], ["SUPABASE_SERVICE_ROLE_KEY", "service_role"]]) {
    if (rotate || !existing[name]) {
      out[name] = await signJwt({ role, iss: "supabase", iat, exp: iat + TEN_YEARS }, jwtSecret);
    }
  }
  return out;
}

if (import.meta.main) {
  const root = new URL("../", import.meta.url);
  const template = await Deno.readTextFile(new URL(".env.example", root));
  let existing: Record<string, string> = {};
  try {
    existing = parseEnv(await Deno.readTextFile(new URL(".env", root)));
  } catch (e) {
    if (!(e instanceof Deno.errors.NotFound)) throw e;
  }
  const generated = await generateSecrets(existing);
  // Les clés si le secret JWT a été régénéré, sinon les valeurs existantes.
  const merged = mergeEnv(template, { ...existing, ...generated }, {});
  await Deno.writeTextFile(new URL(".env", root), merged, { mode: 0o600 });
  console.log(`.env prêt. Secrets générés : ${Object.keys(generated).join(", ") || "aucun"}.`);
  if (!parseEnv(merged).ANTHROPIC_API_KEY) console.log("Il reste à remplir ANTHROPIC_API_KEY dans .env.");
}
