// Lecture du rôle porté par un JWT Supabase.
// La signature est déjà vérifiée par le routeur des Edge Functions (docker/functions-main) :
// ici on lit seulement la charge utile pour réserver certaines fonctions au rôle service_role.

export function jwtRole(authorization: string | null): string | null {
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const payload = token?.split(".")[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const role = (JSON.parse(json) as { role?: unknown }).role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}
