// Configuration de la page publiée (GitHub Pages). La clé anon est publique par conception :
// elle ne donne accès qu'à l'agent, les tables restent fermées par RLS.
window.SECOND_CERVEAU = {
  endpoint: "https://VOTRE-DOMAINE/functions/v1/ask",
  anonKey: "VOTRE_SUPABASE_ANON_KEY",
};
