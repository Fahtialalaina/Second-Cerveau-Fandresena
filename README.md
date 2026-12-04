# Second cerveau Fandresena

Un agent IA qui répond aux questions sur mon parcours, mes projets et ma façon de travailler, à partir d'une base de connaissances que je maintiens en Markdown.

C'est une démo de ce que je construis pour mes clients : **une mémoire exploitable par l'IA** (documents, recherche sémantique, historique de conversation) et **un agent qui choisit ses outils et enchaîne les tâches**.

## Ce qu'il fait

- **Recherche sémantique** : la question est transformée en vecteur et comparée aux sections de la base de connaissances (Supabase + pgvector).
- **Mémoire** : chaque conversation est enregistrée par session. L'agent se souvient de ce qui a été dit plus tôt.
- **Outils** : l'agent décide seul quand chercher dans la base (`search_knowledge`), donner mes coordonnées (`get_contact`) ou enregistrer un prospect (`save_lead`).
- **Garde-fous** : il répond uniquement à partir de la base, n'invente ni chiffre ni prix, et n'enregistre un prospect que si le visiteur a donné son nom, son email et son besoin.
- **Orchestration n8n** : un workflow reçoit la question, appelle l'agent, répond, et déclenche une notification quand un prospect est enregistré.

## Architecture

```
Visiteur ──> web/chat.html ──┐
                             ├──> Edge Function Supabase "ask" (TypeScript)
Webhook n8n ─────────────────┘        │
                                      ├── Claude (boucle agent + outils)
                                      ├── search_knowledge ──> OpenAI embeddings ──> match_documents (pgvector)
                                      ├── get_contact
                                      ├── save_lead ──> table leads
                                      └── mémoire ──> table messages

knowledge/*.md ──> scripts/ingest.ts ──> table documents
```

| Dossier | Contenu |
|---|---|
| `knowledge/` | La base de connaissances, en Markdown, une section `##` par sujet |
| `supabase/migrations/` | Tables `documents`, `messages`, `leads`, index HNSW et fonction `match_documents` |
| `supabase/functions/ask/` | L'agent : mémoire, boucle d'outils, enregistrement des échanges |
| `scripts/ingest.ts` | Découpe les fichiers, calcule les embeddings, remplace le contenu en base |
| `n8n/` | Workflow à importer dans n8n |
| `web/chat.html` | Une page de chat autonome, à intégrer sur un site |

## Installation

Prérequis : un projet Supabase, la [CLI Supabase](https://supabase.com/docs/guides/cli), [Deno](https://deno.com), une clé API Anthropic et une clé API OpenAI (pour les embeddings).

```bash
# 1. Lier le projet et créer les tables
supabase link --project-ref VOTRE_PROJECT_REF
supabase db push

# 2. Secrets de l'Edge Function
supabase secrets set ANTHROPIC_API_KEY=... OPENAI_API_KEY=...
# Optionnel : ANTHROPIC_MODEL (par défaut claude-sonnet-4-5), ALLOWED_ORIGIN=https://fandresena.com

# 3. Déployer l'agent
supabase functions deploy ask

# 4. Indexer la base de connaissances
cp .env.example .env   # puis remplir les valeurs
set -a; source .env; set +a
deno run --allow-read --allow-env --allow-net scripts/ingest.ts
```

Ensuite :

- **Page de chat** : dans `web/chat.html`, renseigner `ENDPOINT` et `ANON_KEY` (la clé anon est publique, les tables restent fermées par RLS).
- **n8n** : importer `n8n/second-cerveau.workflow.json`, remplacer l'URL et la clé anon dans le nœud « Agent second cerveau », puis brancher le nœud « Me prévenir » sur l'email, WhatsApp ou Slack.

## Tester

```bash
curl -X POST https://VOTRE-PROJET.supabase.co/functions/v1/ask \
  -H "Authorization: Bearer VOTRE_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"session_id":"test-1","message":"Quels agents IA as-tu mis en production ?"}'
```

Réponse attendue : `{ "answer": "...", "tools_used": ["search_knowledge"] }`.

## Mettre à jour la mémoire

Modifier ou ajouter un fichier dans `knowledge/`, puis relancer `scripts/ingest.ts`. La base est remplacée par le contenu exact des fichiers.

## Sécurité

- Les trois tables ont la RLS activée sans politique publique : seule l'Edge Function, avec la clé service role, y accède.
- Les messages sont limités à 1 000 caractères et la boucle d'outils à 5 tours par question.
- Aucune donnée sensible dans `knowledge/` : tout ce qui y figure peut être lu par un visiteur.

---

Fandresena TIALALAINA · [fandresena.com](https://fandresena.com) · contact@fandresena.com
