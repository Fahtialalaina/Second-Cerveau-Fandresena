# Second cerveau Fandresena

[![CI](https://github.com/Fahtialalaina/Second-Cerveau-Fandresena/actions/workflows/ci.yml/badge.svg)](https://github.com/Fahtialalaina/Second-Cerveau-Fandresena/actions/workflows/ci.yml)
[![Pages](https://github.com/Fahtialalaina/Second-Cerveau-Fandresena/actions/workflows/pages.yml/badge.svg)](https://github.com/Fahtialalaina/Second-Cerveau-Fandresena/actions/workflows/pages.yml)

**[Démo en ligne](https://fahtialalaina.github.io/Second-Cerveau-Fandresena/)** · [Résultats des tests](docs/tests-manuels.md)

![Conversation avec le second cerveau](docs/demo.png)

Un agent IA qui répond aux questions sur mon parcours, mes projets et ma façon de travailler, à partir d'une base de connaissances que je maintiens en Markdown.

C'est une démo de ce que je construis pour mes clients : **une mémoire exploitable par l'IA** (documents, recherche hybride, historique de conversation) et **un agent qui choisit ses outils et enchaîne les tâches**, le tout sur un Supabase auto-hébergé qui démarre en une commande.

## Ce qu'il fait

- **Recherche hybride** : la question est comparée aux sections de la base par le sens (embeddings gte-small + pgvector) et par les mots (plein texte Postgres en français), puis les deux classements sont fusionnés.
- **Mémoire** : chaque conversation est enregistrée par session. L'agent se souvient de ce qui a été dit plus tôt ("sa stack" après une question sur Autelixo).
- **Outils** : l'agent décide seul quand chercher dans la base (`search_knowledge`), donner mes coordonnées (`get_contact`) ou enregistrer un prospect (`save_lead`).
- **Garde-fous** : réponses uniquement à partir de la base, aucun prix ni chiffre inventé, prospect enregistré seulement avec nom, email et besoin, limites d'usage, tables fermées au public.
- **Orchestration n8n** : un workflow reçoit la question, appelle l'agent, répond, et m'envoie un email quand un prospect est enregistré.

## Architecture

```mermaid
flowchart LR
    V[Visiteur] --> P["Page de chat<br/>GitHub Pages ou /"]
    W[Webhook n8n] --> G
    P --> G["Caddy<br/>passerelle HTTPS"]
    G -->|/functions/v1| F["Edge Function ask<br/>TypeScript, Deno"]
    G -->|/rest/v1| R[PostgREST]
    F -->|boucle d'outils| C[Claude Sonnet 5.5]
    F -->|embedding| E[gte-small<br/>dans le runtime]
    F --> R
    R --> D[("Postgres + pgvector<br/>documents · messages · leads")]
    W -->|lead détecté| M[Email prospect]
    K["knowledge/*.md"] -->|scripts/ingest.ts| I[Edge Function ingest] --> D
```

| Dossier | Contenu |
|---|---|
| `knowledge/` | La base de connaissances, en Markdown, une section `##` par sujet |
| `supabase/migrations/` | Tables, index HNSW et plein texte, fonctions `hybrid_search` et `replace_documents` |
| `supabase/functions/ask/` | L'agent : mémoire, boucle d'outils, limites, CORS. La logique pure est dans `lib.ts`, testée |
| `supabase/functions/ingest/` | Calcule les embeddings et remplace la base, réservé à la clé service role |
| `docker-compose.yml`, `docker/` | Supabase auto-hébergé : Postgres, PostgREST, runtime Edge Functions, Caddy, Studio en option |
| `scripts/` | `setup.ts` (secrets), `ingest.ts` (indexation), `e2e.ts` (tests de bout en bout) |
| `n8n/` | Workflow à importer dans n8n |
| `web/` | La page de chat, publiée sur GitHub Pages |

## Démarrer en local

Prérequis : Docker, [Deno](https://deno.com) 2 et une clé API Anthropic.

```bash
deno task setup                  # crée .env et génère les secrets locaux (Postgres, JWT, clés anon et service role)
# puis renseigner ANTHROPIC_API_KEY dans .env
docker compose up -d             # base, migrations, API, Edge Functions, passerelle sur http://localhost:8000
docker compose run --rm ingest   # indexe knowledge/*.md
open http://localhost:8000       # la page de chat
```

Supabase Studio est disponible avec `docker compose --profile studio up -d` sur http://localhost:3000.

Pour mettre à jour la mémoire : modifier un fichier de `knowledge/`, puis relancer `docker compose run --rm ingest`. La base est remplacée, en une transaction, par le contenu exact des fichiers.

## Mise en ligne

La même stack tourne sur un VPS, déployée avec Dokploy : `docker-compose.prod.yml` retire le port publié et place la passerelle derrière le Traefik de Dokploy, qui gère le HTTPS sur `API_DOMAIN` (ici https://api.fandresena.com). Les secrets de production sont générés par `deno task setup` puis collés dans les variables d'environnement du service.

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

`ALLOWED_ORIGINS` liste les sites autorisés à appeler l'agent depuis un navigateur (la page GitHub Pages et fandresena.com). La page publiée lit l'adresse de l'agent et la clé anon dans `web/config.js`. La page de chat est aussi servie directement par la passerelle sur https://api.fandresena.com.

Dans n8n : importer `n8n/second-cerveau.workflow.json`, créer une credential Header Auth (`Authorization: Bearer <clé anon>`) et associer une credential SMTP au nœud email. Le webhook de production reçoit `{ "session_id", "message" }` en POST et renvoie la réponse de l'agent.

## Résultats des tests

- **Tests unitaires** (`deno task test`, lancés par la CI) : validation des entrées, CORS, limites d'usage, nouvel essai, génération des clés.
- **Tests de bout en bout** (`deno task e2e`) : neuf scénarios joués contre l'agent réel (recherche, mémoire, refus d'inventer, prospect, sécurité des tables, entrées invalides, limite, CORS). Questions, réponses et résultats dans **[docs/tests-manuels.md](docs/tests-manuels.md)**.

```bash
curl -X POST https://api.fandresena.com/functions/v1/ask \
  -H "Authorization: Bearer <SUPABASE_ANON_KEY>" -H "Content-Type: application/json" \
  -d '{"session_id":"test-1","message":"Quels agents IA as-tu mis en production ?"}'
# { "answer": "...", "tools_used": ["search_knowledge"], "lead": null }
```

## Choix techniques

- **pgvector et HNSW** : les vecteurs vivent dans la même base que les conversations et les prospects, avec la même sécurité (RLS) et une seule sauvegarde. L'index HNSW reste rapide et précis sans réglage, là où IVFFlat demande de choisir un nombre de listes et de réindexer.
- **Recherche hybride** : gte-small est gratuit et tourne dans le runtime, sans clé ni appel externe, mais il comprend moins bien le français qu'un modèle multilingue (scores resserrés entre 0,80 et 0,92). Le plein texte Postgres en français rattrape les mots exacts, et la fusion des classements (Reciprocal Rank Fusion) donne de bons résultats sans dépendance de plus. Le seuil de similarité (0,83) a été mesuré sur des questions pertinentes et hors sujet.
- **Edge Function** : l'agent tourne au plus près des données, dans un worker isolé, avec la clé service role qui ne quitte jamais le serveur. Le code est du TypeScript standard (Deno), testable hors du runtime.
- **Supabase auto-hébergé** : une version allégée de la stack officielle (sans Auth, Realtime ni Storage, inutiles ici). Un `docker compose up` suffit, en local comme sur un VPS, et les secrets sont générés par `deno task setup`.
- **n8n pour l'orchestration** : l'agent reste centré sur la conversation, et tout ce qui touche aux outils de l'entreprise (email, CRM, WhatsApp, Slack) se branche visuellement dans n8n, sans redéployer le code. Le champ `lead` de la réponse sert de signal.
- **Mémoire** : chaque échange est enregistré dans `messages` par `session_id`. À chaque question, les 10 derniers messages de la session sont rechargés et envoyés à Claude, qui résout ainsi "sa stack" ou "ce projet".
- **Limites et garde-fous** :
  - 30 messages par session sur 24 h et 300 messages par heure au total (réponse 429), messages de 1 000 caractères au plus, 5 tours d'outils au plus par question ;
  - un nouvel essai après 2 secondes si l'API Claude renvoie 429 ou 529 ;
  - CORS limité aux origines listées ;
  - RLS sur les trois tables sans politique publique, fonctions SQL réservées à `service_role`, ingestion refusée à la clé anon ;
  - réponses fondées uniquement sur la base, tarifs sur devis, formulation fixe quand l'information manque.
- **Limites connues** : gte-small reste moins fin qu'un modèle d'embedding multilingue payant, et l'inférence ONNX intégrée au runtime est signalée par Supabase comme pouvant être retirée un jour (la version du runtime est figée). La mémoire est par navigateur : effacer le stockage local démarre une nouvelle session.

## Coût

Une question consomme en moyenne environ 2 600 tokens en entrée et 350 en sortie sur Claude Sonnet 5.5 (2 $ et 10 $ par million de tokens), soit **un peu moins d'un centime par question**. Les embeddings et l'hébergement de la base ne coûtent rien de plus que le VPS.

## Licence

[MIT](LICENSE)

---

Fandresena TIALALAINA · [fandresena.com](https://fandresena.com) · contact@fandresena.com
