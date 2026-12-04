// Service principal du runtime Edge Functions (supabase/edge-runtime) en auto-hébergement.
// Rôle : vérifier le JWT (clé anon ou service role), puis exécuter la fonction demandée
// (supabase/functions/<nom>) dans un worker isolé. Version courte du routeur officiel de Supabase.

import * as jose from "jsr:@panva/jose@6";

// API du runtime, absente des types Deno standard.
declare const EdgeRuntime: {
  userWorkers: {
    create(options: {
      servicePath: string;
      memoryLimitMb: number;
      workerTimeoutMs: number;
      noModuleCache: boolean;
      cpuTimeSoftLimitMs: number;
      cpuTimeHardLimitMs: number;
      envVars: string[][];
      forceCreate: boolean;
    }): Promise<{ fetch(req: Request): Promise<Response> }>;
  };
};

const FUNCTIONS_DIR = "/home/deno/functions";
const JWT_SECRET = new TextEncoder().encode(Deno.env.get("JWT_SECRET") ?? "");
// Seules les variables utiles aux fonctions leur sont transmises (pas JWT_SECRET ni le mot de passe Postgres).
const FUNCTION_ENV = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "ALLOWED_ORIGINS",
];

function error(status: number, message: string) {
  return Response.json({ error: message }, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    },
  });
}

async function isValidJwt(req: Request): Promise<boolean> {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return false;
  try {
    await jose.jwtVerify(token, JWT_SECRET, { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const name = new URL(req.url).pathname.split("/")[1] ?? "";
  // Les dossiers commençant par "_" (code partagé) ne sont pas des fonctions.
  if (!/^[a-z][a-z0-9-]*$/.test(name)) return error(404, "Fonction introuvable");
  if (req.method !== "OPTIONS" && !(await isValidJwt(req))) return error(401, "JWT absent ou invalide");

  const servicePath = `${FUNCTIONS_DIR}/${name}`;
  try {
    if (!(await Deno.stat(servicePath)).isDirectory) return error(404, "Fonction introuvable");
  } catch {
    return error(404, "Fonction introuvable");
  }

  try {
    const worker = await EdgeRuntime.userWorkers.create({
      servicePath,
      memoryLimitMb: 256,
      workerTimeoutMs: 5 * 60_000,
      noModuleCache: false,
      // gte-small calcule les embeddings sur le CPU : l'ingestion de toute la base demande quelques secondes.
      cpuTimeSoftLimitMs: 20_000,
      cpuTimeHardLimitMs: 30_000,
      envVars: FUNCTION_ENV.flatMap((k) => {
        const v = Deno.env.get(k);
        return v ? [[k, v]] : [];
      }),
      forceCreate: false,
    });
    return await worker.fetch(req);
  } catch (e) {
    console.error(`Fonction ${name} :`, e);
    return error(500, "La fonction a échoué");
  }
});
